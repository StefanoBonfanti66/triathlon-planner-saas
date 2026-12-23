import requests
import json
import calendar
import time
import sys
from datetime import datetime

# Anno di default: corrente, overridabile via argomento CLI --year / -y
DEFAULT_YEAR = datetime.now().year

def parse_year_arg():
    for i, arg in enumerate(sys.argv):
        if arg in ("--year", "-y") and i + 1 < len(sys.argv):
            try:
                return int(sys.argv[i + 1])
            except ValueError:
                pass
    return DEFAULT_YEAR

YEAR = parse_year_arg()
OUTPUT_FILE = f"gare_{YEAR}.txt"

# Strapi ricappa pagination[limit] a 100: chiedere 500 non serve a nulla e senza
# pagination[start] un trimestre con piu' di 100 eventi perderebbe quelli in coda.
PAGE_SIZE = 100
MAX_PAGES = 50

def fetch_all_events(url, params_base):
    """Scarica tutti gli eventi del periodo, pagina per pagina."""
    events = []
    start = 0
    for _ in range(MAX_PAGES):
        params = dict(params_base)
        params["pagination[limit]"] = str(PAGE_SIZE)
        params["pagination[start]"] = str(start)

        response = requests.get(url, params=params, timeout=30)
        if response.status_code != 200:
            print(f"   ⚠️ HTTP {response.status_code} (start={start}): stop")
            break

        res_json = response.json()
        page = res_json.get("data", [])
        events.extend(page)

        pagination = res_json.get("meta", {}).get("pagination", {})
        total = pagination.get("total", len(events))
        start += PAGE_SIZE
        if len(page) < PAGE_SIZE or start >= total:
            break

    if len(events) != total:
        print(f"   ⚠️ Attesi {total} eventi, scaricati {len(events)}")
    return events

def run_api_scraper(year=YEAR):
    print(f"🚀 SCRAPER API V4.4: ENHANCED LOCATION MAPPING (anno {year})")
    all_final_races = []

    url = "https://cms.myfitri.it/api/eventi"

    ranges = [
        (f"{year}-01-01", f"{year}-03-31"),
        (f"{year}-04-01", f"{year}-06-30"),
        (f"{year}-07-01", f"{year}-09-30"),
        (f"{year}-10-01", f"{year}-12-31")
    ]

    for start_date, end_date in ranges:
        print(f"📅 Recupero periodo {start_date} -> {end_date}...")
        params = {"populate": "*", "filters[$and][0][dataInizio][$gte]": start_date, "filters[$and][1][dataInizio][$lte]": end_date, "sort[0]": "dataInizio"}

        try:
            events = fetch_all_events(url, params)
            print(f"   {len(events)} eventi ricevuti")

            for event in events:
                item = event.get('attributes') if 'attributes' in event else event
                event_id = item.get('id_evento') or event.get('id', '')
                event_title = item.get('denominazione', 'Ignoto').strip()
                region = item.get('regione', 'Italia').strip()

                # LOGICA LOCALITÀ MIGLIORATA
                comune = item.get('comune') or item.get('localita') or ""
                prov = item.get('provincia') or ""

                # Pulizia stringhe
                comune = str(comune).strip()
                prov = str(prov).strip()

                # Fix specifico per Imola e casi simili
                if "IN PISTA" in event_title.upper() and (not comune or comune == "None"):
                    comune = "Imola"

                if comune and comune != "None" and prov and prov != "None":
                    location = f"{comune} ({prov})"
                elif comune and comune != "None":
                    location = comune
                elif prov and prov != "None":
                    location = prov
                else:
                    location = "Località n.d."

                link = f"https://www.myfitri.it/evento/{event_id}"
                gare_list = item.get('Gare', [])

                if not gare_list:
                    raw_start = item.get('dataInizio', f'{year}-01-01')
                    std_date = "-".join(raw_start.split('-')[::-1]) if '-' in raw_start else f"01-01-{year}"
                    all_final_races.append(f"{event_title} | {std_date} | {location} | {region} | Gara | {link}")
                else:
                    for g in gare_list:
                        raw_data_gara = g.get('data_gara') or item.get('dataInizio', f'{year}-01-01')
                        std_date = "-".join(raw_data_gara.split('-')[::-1]) if '-' in raw_data_gara else f"01-01-{year}"      
                        spec = g.get('denominazione', '').strip()
                        if not spec:
                            t = g.get('tipoevento', '')
                            s = g.get('specializzazione', '')
                            spec = f"{t} {s}".strip() or "Gara"
                        all_final_races.append(f"{event_title} | {std_date} | {location} | {region} | {spec} | {link}")    
        except Exception as e:
            print(f"   ⚠️ Errore: {e}")
        time.sleep(0.3)

    unique_output = sorted(list(set(all_final_races)))
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        for r in unique_output: f.write(r + "\n")
    print(f"\n✨ FINISHED: {len(unique_output)} gare estratte con logica località potenziata.")

if __name__ == "__main__":
    year = parse_year_arg()
    run_api_scraper(year)
