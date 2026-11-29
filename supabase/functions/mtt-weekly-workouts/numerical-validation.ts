import type { WeekSkeleton, SkeletonSession } from './periodization.ts'

/**
 * Profilo di riferimento usato SOLO per esempi numerici: non è una prescrizione.
 * Ogni atleta applica le percentuali ai propri valori soglia (FTP, CSS, T).
 */
export const REFERENCE_PROFILE = {
  label: 'profilo di riferimento — esempio, non prescrizione',
  ftpWatts: 250, // 0,95 × potenza media dei 20 minuti al massimo sostenibile
  cssPer100m: '1:50',
  tPacePerKm: '4:30',
} as const

export interface ZoneRangeWatts {
  min: number
  max: number
}

/** Zone bici calcolate dal profilo di riferimento, coerenti con il prompt. */
export function referenceZones(
  ftpWatts: number = REFERENCE_PROFILE.ftpWatts,
): Record<'Z1' | 'Z2' | 'Z3' | 'Z4', ZoneRangeWatts> {
  return {
    Z1: { min: 0, max: Math.round(ftpWatts * 0.55) },
    Z2: { min: Math.round(ftpWatts * 0.56), max: Math.round(ftpWatts * 0.75) },
    Z3: { min: Math.round(ftpWatts * 0.76), max: Math.round(ftpWatts * 0.90) },
    Z4: { min: Math.round(ftpWatts * 0.91), max: Math.round(ftpWatts * 1.05) },
  }
}

export interface DurationRange {
  min: number
  max: number
}

/**
 * Estrae i minuti da etichette come `80min`, `2h25–3h25 outdoor / 1h45–2h25 rulli`,
 * `50-80min`. Per gli intervalli restituisce estremi min/max.
 */
export function parseDurationRange(value: string): DurationRange | null {
  const found: number[] = []
  const re = /(\d+)\s*h\s*(\d+)|(\d+)-(\d+)\s*min|(\d+)\s*min/g
  let match: RegExpExecArray | null
  while ((match = re.exec(value)) !== null) {
    if (match[1] !== undefined) {
      found.push(Number(match[1]) * 60 + Number(match[2]))
    } else if (match[3] !== undefined) {
      found.push(Number(match[3]), Number(match[4]))
    } else {
      found.push(Number(match[5]))
    }
  }
  if (found.length === 0) return null
  return { min: Math.min(...found), max: Math.max(...found) }
}

export interface NumericalIssue {
  code: string
  message: string
}

const DAY_ORDER = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica']

// Marker di intensità che rendono una seduta "dura". ESCLUSI i blocchi di forza
// in piedi dentro Z2: sono forza specifica, non qualità.
// Forme negate tipo "nessuno scatto" non devono contare come intensità dura.
const HARD_MARKERS = ['Z3', 'Z4', '100m scatto', '8x50m forti', 'RPE 6-7', 'RPE 7', 'qualità']

function sessionText(session: SkeletonSession): string {
  return [
    session.title,
    session.intensity,
    ...session.mainOutline,
    ...(session.warmup ?? []),
    ...(session.cooldown ?? []),
  ].join(' ').toLowerCase()
}

function isHardSession(session: SkeletonSession): boolean {
  const text = sessionText(session)
  return HARD_MARKERS.some((marker) => text.includes(marker.toLowerCase()))
}

function signature(skeleton: WeekSkeleton): string {
  return skeleton.sessions
    .map((s) => `${s.day}|${s.title}|${s.duration}|${s.mainOutline.join(' ')}`)
    .join('\n')
}

function midpoint(range: DurationRange): number {
  return (range.min + range.max) / 2
}

export function totalMinutes(skeleton: WeekSkeleton): number {
  return skeleton.sessions.reduce((sum, session) => {
    const range = parseDurationRange(session.duration)
    return sum + (range ? midpoint(range) : 0)
  }, 0)
}

function explicitMinutes(lines: string[]): number[] {
  return lines
    .map((line) => parseDurationRange(line))
    .filter((range): range is DurationRange => range !== null)
    .map(midpoint)
}

/**
 * Controlla la coerenza numerica dello scheletro deterministico, PRIMA del
 * rendering LLM. I numeri non sono mai inventati dal modello: lo scheletro è
 * la source of truth e l'LLM può solo espanderlo in prosa.
 */
export function validateNumericalWeek(
  current: WeekSkeleton,
  previous?: WeekSkeleton,
): NumericalIssue[] {
  const issues: NumericalIssue[] = []

  // 1. Scarico: volume 55-75% della settimana precedente (target 65%).
  if (previous && current.isRecovery && !previous.isRecovery) {
    const previousTotal = totalMinutes(previous)
    const ratio = previousTotal > 0 ? totalMinutes(current) / previousTotal : 1
    if (ratio < 0.5 || ratio > 0.8) {
      issues.push({
        code: 'recovery-ratio',
        message: `Scarico: volume ${Math.round(ratio * 100)}% della settimana precedente (target 65%, tolleranza 50-80%)`,
      })
    }
  }

  // 2. Progressione: al massimo +10% tra due settimane di carico (settimana 1
  //    dopo lo scarico è esclusa perché riparte da un volume volutamente basso).
  if (
    previous && !current.isRecovery && !previous.isRecovery &&
    current.weekInMeso >= 2 && previous.weekInMeso >= 2
  ) {
    const previousTotal = totalMinutes(previous)
    const delta = previousTotal > 0 ? (totalMinutes(current) - previousTotal) / previousTotal : 0
    if (delta > 0.10) {
      issues.push({
        code: 'progression-cap',
        message: `Progressione +${Math.round(delta * 100)}% superiore al limite +10%`,
      })
    }
  }

  // 3. Nessuna intensità Z3/Z4 o scatto in scarico.
  if (current.isRecovery) {
    const hardInRecovery = current.sessions.filter(isHardSession)
    if (hardInRecovery.length > 0) {
      issues.push({
        code: 'recovery-intensity',
        message: `Scarico con ${hardInRecovery.length} sedute dure: ${hardInRecovery.map((s) => s.title).join(', ')}`,
      })
    }
  }

  // 4. Al massimo 2 giorni duri consecutivi.
  const hardDays = new Set(
    current.sessions.filter(isHardSession)
      .map((s) => DAY_ORDER.indexOf(s.day ?? ''))
      .filter((index) => index >= 0),
  )
  let streak = 0
  let longestStreak = 0
  for (let day = 0; day < DAY_ORDER.length; day++) {
    streak = hardDays.has(day) ? streak + 1 : 0
    longestStreak = Math.max(longestStreak, streak)
  }
  if (longestStreak > 2) {
    issues.push({
      code: 'hard-days',
      message: `${longestStreak} giorni duri consecutivi (massimo 2)`,
    })
  }

  // 5. Le due sedute di forza devono essere distanti almeno 48h (2 giorni).
  const strengthDays = current.sessions
    .filter((s) => s.discipline === 'strength')
    .map((s) => DAY_ORDER.indexOf(s.day ?? ''))
    .filter((index) => index >= 0)
  if (strengthDays.length >= 2) {
    const gap = Math.abs(Math.max(...strengthDays) - Math.min(...strengthDays))
    if (gap < 2) {
      issues.push({
        code: 'strength-spacing',
        message: `Sedute di forza distanti ${gap} giorni (minimo 2)`,
      })
    }
  }

  // 6. Durata dichiarata coerente con il tempo esplicito nelle sezioni.
  for (const session of current.sessions) {
    const declared = parseDurationRange(session.duration)
    if (!declared) continue
    const parts = explicitMinutes([
      ...(session.warmup ?? []),
      ...session.mainOutline,
      ...(session.cooldown ?? []),
    ])
    if (parts.length < 2) continue
    const sum = parts.reduce((a, b) => a + b, 0)
    // Soglia ampia: molte righe sono alternative o blocchi interni alla durata
    // dichiarata. Qui si vuole solo intercettare un'incongruenza grossolana.
    if (sum > declared.max * 2) {
      issues.push({
        code: 'duration-coherence',
        message: `${session.title}: parti esplicite ${Math.round(sum)}min vs durata dichiarata ${session.duration}`,
      })
    }
  }

  // 7. Il picco del mesociclo (sett. 3) non può essere identico alla sett. 2.
  if (previous && current.weekInMeso === 3 && previous.weekInMeso === 2) {
    if (signature(current) === signature(previous)) {
      issues.push({
        code: 'peak-equals-build',
        message: 'Settimana 3 (picco) identica alla settimana 2',
      })
    }
  }

  return issues
}
