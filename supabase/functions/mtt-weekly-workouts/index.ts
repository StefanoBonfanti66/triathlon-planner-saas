import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { buildWeekSkeleton, dateFromIsoWeek, WeekSkeleton, SkeletonSession, Discipline } from './periodization.ts'
import {
  REFERENCE_PROFILE,
  referenceZones,
  validateNumericalWeek,
} from './numerical-validation.ts'
import {
  buildNewsletterHtml,
  newsletterPlainText,
  getTeamRecipients,
  sendViaResend,
  NewsletterWorkoutContent,
} from './newsletter.ts'

const MTT_ADMIN_EMAILS = ['sbonfanti@hotmail.com', 'bonfantistefano4@gmail.com']
const CHOICE_GROUP_MESSAGE = '*Scegli una sola opzione per questo giorno: gruppo con Simone oppure una delle due alternative autonome.*\n\n'
// Telegram consiglia al massimo ~20 messaggi/minuto per chat di gruppo.
const TELEGRAM_SEND_INTERVAL_MS = 3100
const TELEGRAM_MAX_SEND_ATTEMPTS = 4

/** Ritardo prima del prossimo tentativo: null se l'errore non è ritentabile. */
export function telegramRetryDelayMs(status: number, retryAfterSeconds: number | null, attempt: number): number | null {
  if (status !== 429 && status < 500) return null
  if (retryAfterSeconds !== null && retryAfterSeconds > 0) return (retryAfterSeconds + 1) * 1000
  return 2 ** attempt * 1000
}

/** Sanitizza messaggi di errore per i log: troncamento e mascheramento di stringhe lunghe. */
function sanitizeErrorLocal(err: any): string {
  if (!err) return 'errore sconosciuto'
  const msg = String(err?.message ?? err)
  return msg.replace(/[A-Za-z0-9_\-]{20,}/g, '[TOKEN_REDACTED]').slice(0, 300)
}

const DISCIPLINES: Discipline[] = ['swim', 'bike', 'run', 'strength']
const DAY_ORDER = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica']
const DISCIPLINE_META: Record<Discipline, { emoji: string; label: string }> = {
  swim: { emoji: '🏊', label: 'Nuoto' },
  bike: { emoji: '🚴', label: 'Bici' },
  run: { emoji: '🏃', label: 'Corsa' },
  strength: { emoji: '💪', label: 'Forza' },
}
const DEFAULT_WARMUP: Record<Discipline, string[]> = {
  swim: ['Riscaldamento in vasca graduale (secondo le indicazioni del coach)'],
  bike: ['Riscaldamento graduale 10-15min a ritmo facile'],
  run: ['Riscaldamento graduale 10-15min a ritmo facile'],
  strength: ['Riscaldamento 5-10min: mobilità articolare e attivazione'],
}
const DEFAULT_COOLDOWN: Record<Discipline, string[]> = {
  swim: ['Defaticamento 100-200m molto facile + stretching spalle'],
  bike: ['Defaticamento 5-10min facile + stretching'],
  run: ['Defaticamento 5-10min facile + stretching'],
  strength: ['Stretching completo 5-10min'],
}

type LlmCause =
  | 'config-missing'
  | 'http-error'
  | 'rate-limit'
  | 'empty-content'
  | 'truncated'
  | 'model-refusal'
  | 'unexpected-finish-reason'
  | 'parse-failed'
  | 'validation-failed'
  | 'normalization-failed'
  | 'post-normalization-validation-failed'
  | 'ai-ok'

export type { LlmCause }
export type { LlmResult }

interface LlmTokens {
  prompt?: number
  completion?: number
  total?: number
}

interface LlmResult {
  kind: LlmCause
  content?: Record<string, unknown>
  model?: string
  status?: number | null
  message?: string
  retryAfter?: number
  finishReason?: string | null
  tokens?: LlmTokens
  parseError?: string
  validationError?: string
  normalizationError?: string
}

const baseCorsHeaders = {
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
}

export function corsHeadersFor(req: Request) {
  const origin = req.headers.get('Origin') ?? ''
  const allowed = origin === 'https://triathlon-planner-saas.vercel.app'
    || /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)
    || /^http:\/\/localhost:\d+$/.test(origin)

  return allowed ? { ...baseCorsHeaders, 'Access-Control-Allow-Origin': origin } : { ...baseCorsHeaders }
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

async function requireMttAdmin(supabaseClient: any, req: Request) {
  const authorization = req.headers.get('Authorization') ?? ''
  const token = authorization.replace(/^Bearer\s+/i, '').trim()
  if (!token) throw new Error('Autenticazione richiesta')

  const serviceRoleKeys = [
    Deno.env.get('MTT_SERVICE_ROLE_KEY'),
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
  ].filter((value): value is string => Boolean(value))

  if (serviceRoleKeys.some((key) => safeEqual(token, key))) return

  const { data, error } = await supabaseClient.auth.getClaims(token)
  if (error || !data?.claims) throw new Error('Token non valido o scaduto')

  if (data.claims.role === 'service_role') return

  const { data: profileData, error: profileError } = await supabaseClient
    .from('profiles')
    .select('team_id, is_team_admin, is_super_admin, email')
    .eq('id', data.claims.sub)
    .maybeSingle()

  const profile = profileData as any

  if (profileError) throw profileError

  const isAdmin = profile?.is_team_admin === true
    || profile?.is_super_admin === true
    || MTT_ADMIN_EMAILS.includes((profile?.email ?? '').toLowerCase())

  if (!isAdmin || profile?.team_id !== 'mtt') {
    throw new Error('Solo gli admin MTT possono eseguire questa operazione')
  }
}

function toContentBlock(s: SkeletonSession) {
  const isCoachAppointment = s.coachAppointment === true
  return {
    discipline: s.discipline,
    sessionId: s.sessionId,
    title: s.title,
    duration: s.duration,
    ...(s.day ? { day: s.day } : {}),
    ...(s.time ? { time: s.time } : {}),
    ...(isCoachAppointment ? { coachAppointment: true } : {}),
    ...(s.choiceGroup ? { choiceGroup: s.choiceGroup } : {}),
    ...(s.optional ? { optional: true } : {}),
    warmup: isCoachAppointment ? [] : (s.warmup ?? DEFAULT_WARMUP[s.discipline]),
    main: isCoachAppointment
      ? ['Appuntamento con il coach Simone. Il programma della seduta è deciso dal coach.']
      : s.mainOutline,
    cooldown: isCoachAppointment ? [] : (s.cooldown ?? DEFAULT_COOLDOWN[s.discipline]),
    tips: s.discipline === 'strength'
      ? [`Intensità: ${s.intensity}`, `Focus: ${s.focus}`, 'A corpo libero: nessuna attrezzatura, mai a cedimento']
      : [`Intensità: ${s.intensity}`, `Focus: ${s.focus}`],
    ...(s.brickRun ? { brickRun: s.brickRun } : {}),
  }
}

// Normalizzazione unica degli appuntamenti con Simone (coeur: percorso AI e fallback).
// Per gli appuntamenti coach impone deterministamente titolo, giorno, orario, durata 60min,
// coachAppointment, choiceGroup, optional coerente, e svuota tutti i campi tecnici.
// Non conserva titolo/durata prodotti dal modello per gli appuntamenti.
// Non consente al modello di attribuire coachAppointment a sessioni autonome.
function normalizeBlock(block: Record<string, unknown>, skeletonSession: SkeletonSession): Record<string, unknown> {
  const isCoach = skeletonSession.coachAppointment === true
  const normalized: Record<string, unknown> = {
    discipline: skeletonSession.discipline,
    sessionId: skeletonSession.sessionId,
    title: skeletonSession.title,
    day: skeletonSession.day ?? null,
    time: skeletonSession.time ?? null,
    optional: skeletonSession.optional ?? null,
    coachAppointment: skeletonSession.coachAppointment ?? null,
    choiceGroup: skeletonSession.choiceGroup ?? null,
    duration: skeletonSession.duration,
    warmup: [],
    main: [],
    cooldown: [],
    tips: [],
  }
  if (!isCoach) {
    // Per le sessioni autonome si conservano i contenuti tecnici prodotti dal modello o dallo skeleton,
    // ma si garantiscono i campi strutturali coerenti. Priorità: blocco sorgente > scheletro > default.
    normalized.warmup = Array.isArray(block.warmup) && block.warmup.length > 0
      ? block.warmup
      : Array.isArray(skeletonSession.warmup) && skeletonSession.warmup.length > 0
        ? skeletonSession.warmup
        : DEFAULT_WARMUP[skeletonSession.discipline]
    normalized.main = Array.isArray(block.main) && block.main.length > 0 ? block.main : skeletonSession.mainOutline
    normalized.cooldown = Array.isArray(block.cooldown) && block.cooldown.length > 0
      ? block.cooldown
      : Array.isArray(skeletonSession.cooldown) && skeletonSession.cooldown.length > 0
        ? skeletonSession.cooldown
        : DEFAULT_COOLDOWN[skeletonSession.discipline]
    normalized.tips = Array.isArray(block.tips) && block.tips.length > 0
      ? block.tips
      : [`Intensità: ${skeletonSession.intensity}`, `Focus: ${skeletonSession.focus}`]
  } else {
    // Appuntamento coach: una sola nota non tecnica, nessun dettaglio tecnico.
    normalized.main = [
      'Appuntamento con il coach Simone. Il programma della seduta è deciso dal coach.',
    ]
  }
  return normalized
}

function skeletonTitle(skeleton: WeekSkeleton, year: number, weekNumber: number): string {
  const recovery = skeleton.isRecovery ? ' · scarico' : ''
  return `Allenamenti MTT - Settimana ${weekNumber}/${year} · ${skeleton.phaseLabel} (sett. ${skeleton.weekInMeso}/4${recovery})`
}

export function renderStaticContent(skeleton: WeekSkeleton, year: number, weekNumber: number) {
  const pick = (d: Discipline) =>
    skeleton.sessions.filter((s) => s.discipline === d).map((s) => normalizeBlock({}, s))

  // Testo unico: la stessa intro viene mostrata in app, inviata su Telegram e nella newsletter.
  const intro = [
    `Ciao squadra, ecco il piano di questa settimana.`,
    `Nuovo formato: 3 discipline obbligatorie (nuoto, bici, corsa) + 2 di forza a corpo libero, più le facoltative per chi vuole aggiungere. Il martedì sera la corsa è la seduta di gruppo con il coach; il giovedì il nuoto è la seduta di gruppo in piscina, con un'ora a disposizione e il lavoro deciso dal coach. In questo momento siamo in fase ${skeleton.phaseLabel.toLowerCase()}: ${skeleton.mesoProgression}. ${skeleton.isRecovery ? 'Questa è una settimana di scarico: riduciamo i volumi per permettere al corpo di assorbire il lavoro delle settimane precedenti.' : 'Stiamo costruendo solide basi aerobiche e di forza: il programma è collettivo e ogni atleta applica le intensità relative (%FTP, zone CSS, ritmo T) ai propri valori soglia.'}`,
    `⚠️ Prima di iniziare: tarare i propri valori. FTP = 0,95 × potenza media dei 20 minuti al massimo sostenibile (test da ripetere ogni 6 settimane); CSS = (T400 - T200)/2 secondi per 100 m (retest ogni 4-6 settimane); ritmo T da una gara recente. Il programma è collettivo: le intensità sono percentuali e bande relative, ogni atleta applica i propri valori. Clicca il bottone "Come fare il test FTP" nella email per la guida passo passo.`,
    `Come leggere le intensità: bici in %FTP (Z1 <55%, Z2 56-75%, Z3 76-90%, Z4 91-105%), nuoto in CSS + secondi/100 m, corsa in bande E/T/I sul proprio ritmo. L'RPE (sforzo percepito 1-10: 3-4 fondo facile, 5-6 soglia, 7-8 duro) è solo un fallback dichiarato finché non si hanno i valori; gli esempi assoluti in newsletter sono dichiarati "di riferimento".`,
    'Gli allenamenti sono un punto di partenza: adatta intensità e durate alle tue sensazioni, senza forzare. Se hai dubbi, chiedi nel gruppo Telegram.',
    'Buon allenamento!',
  ].join('\n\n')

  return {
    week_number: weekNumber,
    year,
    title: skeletonTitle(skeleton, year, weekNumber),
    intro,
    swim: pick('swim'),
    bike: pick('bike'),
    run: pick('run'),
    strength: pick('strength'),
    notes: 'Ricorda: idratazione e alimentazione adatte al tuo tipo di allenamento. Le sedute di forza sono a corpo libero, mai a cedimento. In caso di dubbi o fastidi, consulta il tuo medico.',
    tips_by_discipline: {
      swim: ['Varia gli attrezzi: pull, palette, pinne, boccaglio e tavoletta, uno o più insieme, cambiando combinazione ogni serie', 'Nessun blocco ripetitivo oltre 200 m consecutivi', 'Nuoto in Z2 a CSS + 7-16”/100 m, tecnica a RPE 3-4'],
      bike: ['Mantenimento + controllo respirazione', 'Idratazione importante per uscite >1h', 'Nei blocchi in piedi non perdere la cadenza'],
      run: ['Aumenta gradualmente se riprendi', 'Scarpe adatte e terreni idonei', 'Le andature servono per la tecnica, non per la fatica'],
      strength: ['Tecnica pulita prima di tutto: meglio meno ripetizioni e ben fatte', 'Mai a cedimento, lascia 2-3 ripetizioni di margine', 'Respira sempre, senza trattenere il fiato'],
    },
    adaptation_tips: {
      ftp: 'Applica le percentuali al tuo FTP: Z2 = 56-75%, Z3 = 76-90%, con esempi di riferimento dichiarati tale. Se non hai ancora l\'FTP, usa RPE 3-4 per il fondo e 6 per la soglia: è un fallback esplicito, non il metodo. FTP = 0,95 × potenza media dei 20 minuti al massimo sostenibile; ripeti il test ogni 6 settimane. Per il nuoto applica la stessa logica al CSS e per la corsa al ritmo T.',
      vo2max: 'Per gli intervalli, se conosci i tuoi valori VO2max, rimani tra 85-92%. Altrimenti riduci l\'intensità finché non riesci a recuperare bene tra le ripetizioni.',
      pace: 'Per la corsa, usa il tuo ritmo facile (circa 1-1\'30" più lento del tuo 5K) come riferimento. Se non hai tempi di riferimento, parti dal \'comfortably hard\' molto conservativo.',
    },
    newsletter: {
      subject: `Allenamenti MTT · Settimana ${weekNumber}/${year} — ${skeleton.phaseLabel}`,
      intro,
      extra: '',
    },
  }
}


export function validateContent(c: unknown, skeleton: WeekSkeleton): string | null {
  if (!c || typeof c !== 'object') return 'non è un oggetto'
  const o = c as Record<string, unknown>
  if (typeof o.title !== 'string' || !o.title.trim()) return 'title mancante'
  if (typeof o.intro !== 'string' || !o.intro.trim()) return 'intro mancante'
  if (typeof o.notes !== 'string' || !o.notes.trim()) return 'notes mancante'

  const hasStrength = skeleton.sessions.some((s) => s.discipline === 'strength')
  const required: Discipline[] = ['swim', 'bike', 'run']
  if (hasStrength) required.push('strength')

  for (const d of required) {
    const arr = o[d]
    if (!Array.isArray(arr) || arr.length < 1) return `${d} vuoto`
  }

  for (const d of DISCIPLINES) {
    const arr = o[d]
    if (arr === undefined) continue
    if (!Array.isArray(arr)) return `${d} non è un array`
    for (const block of arr as Array<Record<string, unknown>>) {
      if (typeof block?.title !== 'string' || !block.title.trim()) return `${d}: block title mancante`
      if (!Array.isArray(block.main) || block.main.length < 1 || (block.main as unknown[]).some((x) => typeof x !== 'string')) {
        return `${d}: main non valido`
      }
      const isCoach = block.coachAppointment === true
      if (!isCoach) {
        if (!Array.isArray(block.warmup) || block.warmup.length < 1) return `${d}: warmup mancante per alternativa ${block.title}`
        if (!Array.isArray(block.cooldown) || block.cooldown.length < 1) return `${d}: cooldown mancante per alternativa ${block.title}`
      }
      if (typeof block.sessionId !== 'string' || !block.sessionId.trim()) return `${d}: sessionId mancante`
    }
  }

  // Controlli di associazione sicura: sessionId sconosciuti, duplicati, coachAppointment su sessioni autonome, sessioni mancanti.
  const byId = new Map<string, SkeletonSession>()
  for (const s of skeleton.sessions) byId.set(s.sessionId, s)
  const seenIds = new Set<string>()
  for (const d of DISCIPLINES) {
    const arr = o[d]
    if (!Array.isArray(arr)) continue
    for (const block of arr as Array<Record<string, unknown>>) {
      const sid = block.sessionId as string | undefined
      if (!sid) return `${d}: sessionId mancante`
      const skel = byId.get(sid)
      if (!skel) return `${d}: sessionId sconosciuto ${sid}`
      if (seenIds.has(sid)) return `${d}: sessionId duplicato ${sid}`
      seenIds.add(sid)
      if (block.coachAppointment === true && skel.coachAppointment !== true) return `${d}: coachAppointment non autorizzato per ${sid}`
    }
  }
  const missing = skeleton.sessions.filter((s) => !seenIds.has(s.sessionId))
  if (missing.length > 0) return `sessioni mancanti: ${missing.map((m) => m.sessionId).join(', ')}`

  const at = o.adaptation_tips as Record<string, unknown> | undefined
  if (!at || typeof at.ftp !== 'string' || typeof at.vo2max !== 'string' || typeof at.pace !== 'string') {
    return 'adaptation_tips incompleto'
  }
  const tbd = o.tips_by_discipline as Record<string, unknown> | undefined
  if (!tbd || !Array.isArray(tbd.swim) || !Array.isArray(tbd.bike) || !Array.isArray(tbd.run)) {
    return 'tips_by_discipline incompleto'
  }
  if (hasStrength && !Array.isArray(tbd.strength)) {
    return 'tips_by_discipline.strength mancante'
  }
  const nl = o.newsletter as Record<string, unknown> | undefined
  if (!nl || typeof nl.subject !== 'string' || !nl.subject.trim()) return 'newsletter.subject mancante'
  if (typeof nl.intro !== 'string' || !nl.intro.trim()) return 'newsletter.intro mancante'
  if (typeof nl.extra !== 'string') return 'newsletter.extra mancante'
  return null
}

// Il giorno e il carattere facoltativo sono decisi dallo scheletro, non dal LLM.
// L'associazione blocco-sessione avviene per sessionId (identificatore stabile), mai per indice
// né per titolo libero. Prima dell'associazione si verificano:
// identificatori sconosciuti, duplicati, sessioni mancanti, disciplina incompatibile.
// In caso di associazione non sicura viene restituito un errore e il chiamante usa il fallback.
function applySkeletonMeta(content: Record<string, unknown>, skeleton: WeekSkeleton): string | null {
  const byId = new Map<string, SkeletonSession>()
  for (const s of skeleton.sessions) {
    if (byId.has(s.sessionId)) return `sessionId duplicato nello skeleton: ${s.sessionId}`
    byId.set(s.sessionId, s)
  }

  const seenIds = new Set<string>()

  const swimAltHint = skeleton.sessions
    .find((s) => s.discipline === 'swim' && /gruppo/i.test(s.title))
    ?.mainOutline.find((line) => line.startsWith('Se non puoi venire al gruppo'))

  for (const d of DISCIPLINES) {
    const blocks = content[d]
    if (!Array.isArray(blocks)) continue
    for (const raw of blocks) {
      const block = raw as Record<string, unknown>
      const sessionId = typeof block.sessionId === 'string' ? block.sessionId : undefined
      if (!sessionId) return `${d}: blocco senza sessionId`
      const s = byId.get(sessionId)
      if (!s) return `${d}: sessionId sconosciuto ${sessionId}`
      if (seenIds.has(sessionId)) return `${d}: sessionId duplicato ${sessionId}`
      seenIds.add(sessionId)
      if (s.discipline !== d) return `${d}: disciplina incompatibile per sessionId ${sessionId} (attesa ${s.discipline})`

      const normalized = normalizeBlock(block, s)
      Object.assign(block, normalized)

      // Reintegra il rimando gruppo/alternativa per il nuoto gruppo se il modello lo ha omesso
      const isSwimGroup = d === 'swim' && s.coachAppointment === true && !!s.choiceGroup
      if (isSwimGroup && swimAltHint) {
        const main = Array.isArray(block.main) ? block.main as string[] : []
        if (!main.some((line) => typeof line === 'string' && line.includes('Tecnica e variazioni'))) {
          block.main = [...main, swimAltHint]
        }
      }
    }
  }

  const missing = skeleton.sessions.filter((s) => !seenIds.has(s.sessionId))
  if (missing.length > 0) {
    return `sessioni mancanti nel contenuto AI: ${missing.map((m) => `${m.sessionId} (${m.day} ${m.title})`).join(', ')}`
  }

  return null
}

const disciplineBlockSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'discipline', 'sessionId', 'title', 'day', 'time', 'optional', 'coachAppointment',
    'choiceGroup', 'duration', 'warmup', 'main', 'cooldown', 'tips',
  ],
  properties: {
    discipline: { type: 'string' },
    sessionId: { type: 'string' },
    title: { type: 'string' },
    day: { type: ['string', 'null'] },
    time: { type: ['string', 'null'] },
    optional: { type: ['boolean', 'null'] },
    coachAppointment: { type: ['boolean', 'null'] },
    choiceGroup: { type: ['string', 'null'] },
    duration: { type: 'string' },
    warmup: { type: 'array', items: { type: 'string' } },
    main: { type: 'array', items: { type: 'string' } },
    cooldown: { type: 'array', items: { type: 'string' } },
    tips: { type: 'array', items: { type: 'string' } },
  },
}

const workoutJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'intro', 'swim', 'bike', 'run', 'strength', 'notes', 'tips_by_discipline', 'adaptation_tips', 'newsletter'],
  properties: {
    title: { type: 'string' },
    intro: { type: 'string' },
    swim: { type: 'array', items: disciplineBlockSchema },
    bike: { type: 'array', items: disciplineBlockSchema },
    run: { type: 'array', items: disciplineBlockSchema },
    strength: { type: 'array', items: disciplineBlockSchema },
    notes: { type: 'string' },
    tips_by_discipline: {
      type: 'object',
      additionalProperties: false,
      required: ['swim', 'bike', 'run', 'strength'],
      properties: {
        swim: { type: 'array', items: { type: 'string' } },
        bike: { type: 'array', items: { type: 'string' } },
        run: { type: 'array', items: { type: 'string' } },
        strength: { type: 'array', items: { type: 'string' } },
      },
    },
    adaptation_tips: {
      type: 'object',
      additionalProperties: false,
      required: ['ftp', 'vo2max', 'pace'],
      properties: {
        ftp: { type: 'string' },
        vo2max: { type: 'string' },
        pace: { type: 'string' },
      },
    },
    newsletter: {
      type: 'object',
      additionalProperties: false,
      required: ['subject', 'intro', 'extra'],
      properties: {
        subject: { type: 'string' },
        intro: { type: 'string' },
        extra: { type: 'string' },
      },
    },
  },
}

export { workoutJsonSchema, disciplineBlockSchema, toContentBlock, skeletonTitle, CHOICE_GROUP_MESSAGE, buildTelegramDayMessages }

function llmLog(kind: LlmCause, extra: Record<string, unknown>): void {
  try {
    console.log(
      JSON.stringify({
        event: 'llm-outcome',
        kind,
        ...extra,
      }),
    )
  } catch {
    // never break the flow because of logging
  }
}

export async function renderWithLLM(
  skeleton: WeekSkeleton,
  year: number,
  weekNumber: number,
  previousTitle?: string,
  fetchFn?: typeof fetch,
): Promise<LlmResult> {
  const apiKey = Deno.env.get('LLM_API_KEY')
  if (!apiKey) {
    llmLog('config-missing', { reason: 'LLM_API_KEY non configurata' })
    return { kind: 'config-missing' }
  }

  const fetchHttp = fetchFn ?? fetch
  const baseUrl = (Deno.env.get('LLM_BASE_URL') ?? 'https://api.groq.com/openai/v1').replace(/\/+$/, '')
  const model = Deno.env.get('LLM_MODEL') ?? 'openai/gpt-oss-120b'

  const zonesWatts = referenceZones()
  const system = [
    'Sei un coach di triathlon per atleti FITRI professionisti che preparano i campionati italiani; il programma è collettivo e ogni atleta applica le intensità relative ai propri valori soglia.',
    'Devi produrre ESCLUSIVAMENTE un oggetto JSON valido, senza markdown né commenti, che rappresenta il piano allenamenti della settimana.',
    'Regole: lingua italiana tecnica ma leggibile; prescrivi SEMPRE intensità relativa: bici in %FTP e zone (Z1 <55%, Z2 56-75%, Z3 76-90%, Z4 91-105%), nuoto in %CSS o CSS + secondi/100 m, corsa in zone E/T/I con RPE; valori assoluti solo come esempi dichiarati "di riferimento", mai come prescrizione valida per tutti;',
    'rispetta la struttura (sessioni, durate, titoli, fase, giorno) dello scheletro fornito, espandendo warmup/main/cooldown/tips in modo naturale e concreto;',
    'lo scheletro può contenere 4 discipline (nuoto, bici, corsa, forza): non eliminare le sedute di forza e non spostarle di giorno; la forza è a corpo libero, mai a cedimento;',
    'in nuoto varia gli attrezzi (pull buoy, palette, pinne, boccaglio, tavoletta): uno, più di uno o tutti assieme, ma cambia combinazione ogni serie; nessun blocco ripetitivo oltre 200 m consecutivi;',
    `Profilo di riferimento per gli esempi (NON prescrizione): FTP ${REFERENCE_PROFILE.ftpWatts} W, CSS ${REFERENCE_PROFILE.cssPer100m}/100 m, T ${REFERENCE_PROFILE.tPacePerKm}/km. Zone bici: Z1 <${zonesWatts.Z1.max} W, Z2 ${zonesWatts.Z2.min}-${zonesWatts.Z2.max} W, Z3 ${zonesWatts.Z3.min}-${zonesWatts.Z3.max} W, Z4 ${zonesWatts.Z4.min}-${zonesWatts.Z4.max} W. Ogni numero assoluto va dichiarato "di riferimento": la prescrizione resta sempre percentuale.`,
    'varia le parole rispetto alla settimana precedente se indicata; tono professionale da coach di squadra, non amatoriale e non da elite sponsorizzata; ogni block ha warmup/main/cooldown/tips come array di stringhe.',
  ].join(' ')

  const user = JSON.stringify({
    task: 'Genera il contenuto completo degli allenamenti settimanali',
    meta: {
      year,
      week_number: weekNumber,
      title_format: skeletonTitle(skeleton, year, weekNumber),
      macro_phase: skeleton.phaseLabel,
      week_in_mesocycle: skeleton.weekInMeso,
      is_recovery_week: skeleton.isRecovery,
      progression: skeleton.mesoProgression,
      previous_week_title: previousTitle ?? null,
      weekly_notes: skeleton.weeklyNotes,
    },
    skeleton: skeleton.sessions,
    required_schema: {
      title: 'string',
      intro: 'string — 3-5 paragrafi (separati da \\n\\n), testo UNICO mostrato in app, su Telegram e nella newsletter. Presenta il formato della settimana: 3 discipline obbligatorie (nuoto, bici, corsa) + 2 di forza a corpo libero, più le facoltative. Spiega che il programma è generico per tutta la squadra e che OGNI atleta applica le intensità relative ai propri valori soglia. Come PRIMA COSA invita a usare/tarare i valori: FTP = 0,95 × media dei 20 minuti al massimo sostenibile, test ogni 6 settimane; CSS = (T400 - T200)/2 secondi per 100 m, retest ogni 4-6 settimane; ritmo T da gara recente. Spiega le zone bici in %FTP (Z1 <55%, Z2 56-75%, Z3 76-90%, Z4 91-105%), il nuoto in CSS + secondi/100 m e la corsa in zone E/T/I con RPE. L\'RPE (1-10: 3-4 fondo facile, 5-6 soglia, 7-8 duro, 9-10 massimo) resta solo un fallback dichiarato finché non ci sono i valori. Ricorda la finestra gara luglio 2026 e che il taper va adattato alla gara individuale. Poi entra nel dettaglio della fase attuale e di cosa stiamo costruendo. Tono professionale da coach FITRI di squadra, non amatoriale e non da elite sponsorizzata.',
      swim: [{ discipline: 'swim', sessionId: 'string', title: 'string', day: 'string', optional: 'boolean', time: 'string|null', coachAppointment: 'boolean|null', choiceGroup: 'string|null', duration: 'string', warmup: ['string'], main: ['string'], cooldown: ['string'], tips: ['string'] }],
      bike: [{ discipline: 'bike', sessionId: 'string', title: 'string', day: 'string', optional: 'boolean', time: 'string|null', coachAppointment: 'boolean|null', choiceGroup: 'string|null', duration: 'string', warmup: ['string'], main: ['string'], cooldown: ['string'], tips: ['string'] }],
      run: [{ discipline: 'run', sessionId: 'string', title: 'string', day: 'string', optional: 'boolean', time: 'string|null', coachAppointment: 'boolean|null', choiceGroup: 'string|null', duration: 'string', warmup: ['string'], main: ['string'], cooldown: ['string'], tips: ['string'] }],
      strength: [{ discipline: 'strength', sessionId: 'string', title: 'string', day: 'string', optional: 'boolean', time: 'string|null', coachAppointment: 'boolean|null', choiceGroup: 'string|null', duration: 'string', warmup: ['string'], main: ['string'], cooldown: ['string'], tips: ['string'] }],
      notes: 'string',
      tips_by_discipline: { swim: ['string'], bike: ['string'], run: ['string'], strength: ['string'] },
      adaptation_tips: { ftp: 'string — spiega come applicare Z2/Z3 al FTP personale, con RPE come fallback dichiarato', vo2max: 'string', pace: 'string — spiega il ritmo T e le bande E/T/I, non percentuali di FTP' },
      newsletter: {
        subject: 'string — oggetto email newsletter, max 60 char, es. "Allenamenti MTT · Settimana 46 — Forza e tecnica"',
        intro: 'string — usa esattamente lo stesso testo del campo intro (verrà comunque allineato automaticamente)',
        extra: 'string — sempre stringa vuota "" (lo compila l\'admin)',
      },
    },
  })

  let res: Response
  try {
    res = await fetchHttp(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0.8,
        max_completion_tokens: 16000,
        reasoning_effort: 'low',
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: 'workout_plan',
            strict: true,
            schema: workoutJsonSchema,
          },
        },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
      signal: AbortSignal.timeout(45000),
    })
  } catch (error: any) {
    const message = error?.name === 'AbortError' ? 'timeout' : error?.message ?? String(error)
    llmLog('http-error', { model, status: null, message: `fetch-failed: ${message}` })
    return { kind: 'http-error', status: null, message: `fetch-failed: ${message}` }
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    const isRateLimit = res.status === 429
    let retryAfter: number | undefined
    const ra = res.headers.get('Retry-After')
    if (ra) retryAfter = parseInt(ra, 10) || undefined
    llmLog(isRateLimit ? 'rate-limit' : 'http-error', {
      model,
      status: res.status,
      message: errText.slice(0, 300),
      retryAfter,
    })
    return {
      kind: isRateLimit ? 'rate-limit' : 'http-error',
      status: res.status,
      message: errText.slice(0, 300),
      retryAfter,
    }
  }

  const data = await res.json().catch(() => ({}))
  const choice = data?.choices?.[0]
  const message = choice?.message
  const text: string = typeof message?.content === 'string' ? message.content : ''
  const finishReason: string | null = choice?.finish_reason ?? null
  const usage = data?.usage
  const tokens: LlmTokens = {}
  if (usage?.prompt_tokens !== undefined) tokens.prompt = usage.prompt_tokens
  if (usage?.completion_tokens !== undefined) tokens.completion = usage.completion_tokens
  if (usage?.total_tokens !== undefined) tokens.total = usage.total_tokens

  if (finishReason === 'content_filter') {
    llmLog('model-refusal', { model, status: res.status, finishReason, tokens })
    return { kind: 'model-refusal', status: res.status, finishReason, tokens }
  }

  if (!text) {
    llmLog('empty-content', { model, status: res.status, finishReason, tokens, contentLength: 0 })
    return { kind: 'empty-content', status: res.status, finishReason, tokens }
  }

  if (finishReason === 'length') {
    llmLog('truncated', { model, status: res.status, finishReason, tokens, contentLength: text.length })
    return { kind: 'truncated', status: res.status, finishReason, tokens }
  }

  if (finishReason !== 'stop') {
    llmLog('unexpected-finish-reason', {
      model, status: res.status, finishReason, tokens, contentLength: text.length,
    })
    return { kind: 'unexpected-finish-reason', status: res.status, finishReason, tokens }
  }

  try {
    const parsed = JSON.parse(text)
    const validationError = validateContent(parsed, skeleton)
    if (validationError) {
      llmLog('validation-failed', {
        model, status: res.status, finishReason, tokens, contentLength: text.length,
        validationError,
      })
      return { kind: 'validation-failed', status: res.status, finishReason, tokens, validationError }
    }
    const content = parsed as Record<string, unknown>
    const normError = applySkeletonMeta(content, skeleton)
    if (normError) {
      llmLog('normalization-failed', {
        model, status: res.status, finishReason, tokens, contentLength: text.length,
        normalizationError: normError,
      })
      return { kind: 'normalization-failed', status: res.status, finishReason, tokens, normalizationError: normError }
    }
    content.week_number = weekNumber
    content.year = year
    content.title = skeletonTitle(skeleton, year, weekNumber)
    const nl = content.newsletter as Record<string, unknown> | undefined
    if (nl) nl.intro = content.intro
    llmLog('ai-ok', { model, status: res.status, finishReason, tokens, contentLength: text.length })
    return { kind: 'ai-ok', content, model, status: res.status, finishReason, tokens }
  } catch (e: any) {
    llmLog('parse-failed', {
      model, status: res.status, finishReason, tokens, contentLength: text.length,
      parseError: e?.message ?? String(e),
    })
    return { kind: 'parse-failed', status: res.status, finishReason, tokens, parseError: e?.message ?? String(e) }
  }
}

async function dispatchNewsletter(
  supabaseClient: any,
  workout: Record<string, any>,
  testEmail: string | null,
): Promise<Record<string, unknown>> {
  const content = workout.content as NewsletterWorkoutContent
  const html = buildNewsletterHtml(content, workout.week, workout.year)
  const text = newsletterPlainText(content, workout.week, workout.year)
  const subject = content.newsletter?.subject?.trim() || `Allenamenti MTT — Settimana ${workout.week}/${workout.year}`

  const recipients = testEmail
    ? [{ email: testEmail, name: null }]
    : await getTeamRecipients(supabaseClient)
  if (!recipients.length) throw new Error('Nessun destinatario trovato')

  let sent = 0
  const failures: Array<{ email: string; error: string }> = []
  for (const r of recipients) {
    try {
      await sendViaResend(r, subject, html, text)
      sent++
    } catch (e) {
      failures.push({ email: r.email, error: e instanceof Error ? e.message : String(e) })
    }
    // piccola pausa per non saturare il rate limit Resend
    await new Promise((res) => setTimeout(res, 120))
  }

  if (!testEmail) {
    await supabaseClient
      .from('team_workouts')
      .update({ newsletter_sent_at: new Date().toISOString() })
      .eq('id', workout.id)
  }

  return {
    total: recipients.length,
    sent,
    failed: failures.length,
    failures: failures.slice(0, 5),
    test: !!testEmail,
  }
}

export interface RenderBlock {
  title?: string
  duration?: string
  day?: string
  time?: string
  optional?: boolean
  coachAppointment?: boolean
  choiceGroup?: string
  warmup?: string[]
  main?: string[]
  cooldown?: string[]
  tips?: string[]
  brickRun?: { title?: string; duration?: string; main?: string[] }
}

function renderBlockMessage(block: RenderBlock, discipline: Discipline, includeDay: boolean): string {
  const meta = DISCIPLINE_META[discipline] ?? DISCIPLINE_META.run
  const dayPrefix = includeDay && block.day ? `${block.day} · ` : ''
  const timePrefix = block.time ? ` alle ${block.time}` : ''
  const optional = block.optional ? ' · _facoltativo_' : ''
  const coach = block.coachAppointment ? ' · _coach Simone_' : ''
  let msg = `*${meta.emoji} ${dayPrefix}${block.title ?? meta.label}*${timePrefix}${block.duration ? ` (${block.duration})` : ''}${optional}${coach}\n\n`
  if (block.warmup?.length) {
    msg += `*Riscaldamento:*\n${block.warmup.map((x) => `• ${x}`).join('\n')}\n\n`
  }
  msg += `*Parte principale:*\n${(block.main ?? []).map((x) => `• ${x}`).join('\n')}\n\n`
  if (block.cooldown?.length) {
    msg += `*Defaticamento:*\n${block.cooldown.map((x) => `• ${x}`).join('\n')}\n\n`
  }
  if (block.tips?.length) {
    msg += `*Consigli:*\n${block.tips.map((x) => `💡 ${x}`).join('\n')}\n`
  }
  return msg
}

// Costruisce i messaggi Telegram per un singolo giorno: avviso di scelta
// una sola volta per gruppo di alternative, poi un messaggio per blocco.
function buildTelegramDayMessages(
  todays: Array<{ block: RenderBlock; discipline: Discipline }>,
): string[] {
  const messages: string[] = []
  const seenGroups = new Set<string>()
  for (const { block, discipline } of todays) {
    if (block.choiceGroup && !seenGroups.has(block.choiceGroup)) {
      const groupBlocks = todays.filter(({ block: b }) => b.choiceGroup === block.choiceGroup)
      if (groupBlocks.length > 1) {
        messages.push(CHOICE_GROUP_MESSAGE)
        seenGroups.add(block.choiceGroup)
      }
    }
    messages.push(renderBlockMessage(block, discipline, false))
    if (block.brickRun) messages.push(renderBrickMessage(block))
  }
  return messages
}

function renderBrickMessage(block: RenderBlock): string {
  const brick = block.brickRun
  if (!brick) return ''
  let msg = `*🏃 CORSA (dopo bici)*\n\n*Corsa dopo bici*${brick.duration ? ` (${brick.duration})` : ''}\n\n`
  msg += `*Parte principale:*\n${(brick.main ?? []).map((x) => `• ${x}`).join('\n')}\n`
  return msg
}

export async function handleGenerate(
  supabaseClient: any,
  year: number,
  week_number: number,
  fetchFn?: typeof fetch,
): Promise<{ data: any }> {
  if (!Number.isInteger(year) || year < 2020 || year > 2100) throw new Error('Anno non valido')
  if (!Number.isInteger(week_number) || week_number < 1 || week_number > 53) throw new Error('Settimana non valida')

  const { data: existing } = await supabaseClient
    .from('team_workouts')
    .select('status')
    .eq('team_id', 'mtt')
    .eq('year', year)
    .eq('week_number', week_number)
    .maybeSingle()
  if (existing && existing.status !== 'draft') {
    throw new Error(`Allenamento settimana ${week_number} già in stato «${existing.status}»: rigenerazione consentita solo su bozze`)
  }

  const targetDate = dateFromIsoWeek(year, week_number)
  const skeleton = buildWeekSkeleton(targetDate)

  // I numeri sono proprietà dello scheletro deterministico: validarli PRIMA
  // del rendering LLM, così il modello può solo espanderli in prosa e non
  // può introdurre progressioni o scarichi non coerenti col metodo.
  const previousSkeleton = week_number > 1
    ? buildWeekSkeleton(dateFromIsoWeek(year, week_number - 1))
    : undefined
  const numericalIssues = validateNumericalWeek(skeleton, previousSkeleton)
  if (numericalIssues.length > 0) {
    console.warn(
      '[mtt-weekly-workouts] validazione numerica:',
      numericalIssues.map((issue) => `${issue.code}: ${issue.message}`).join(' | '),
    )
  }

  const { data: prevWorkout } = await supabaseClient
    .from('team_workouts')
    .select('content')
    .eq('team_id', 'mtt')
    .eq('year', year)
    .eq('week_number', week_number - 1)
    .maybeSingle()
  const prevContent = prevWorkout?.content as { title?: unknown } | null
  const previousTitle = typeof prevContent?.title === 'string' ? prevContent.title : undefined

  const llmResult = await renderWithLLM(skeleton, year, week_number, previousTitle, fetchFn)
  const useAI = llmResult?.kind === 'ai-ok'
  let workoutContent: Record<string, unknown>

  if (useAI) {
    const rawContent = llmResult.content as Record<string, unknown>
    // Validazione finale sul contenuto NORMALIZZATO (dopo applySkeletonMeta),
    // prima di qualsiasi persistenza. I metadati autorevoli provengono dallo
    // skeleton; i flag del modello (coachAppointment, sessionId, time, ecc.)
    // non sono mai accettati acriticamente.
    const postNormError = validateContent(rawContent, skeleton)
    if (postNormError) {
      llmLog('post-normalization-validation-failed', {
        model: llmResult.model,
        status: llmResult.status,
        validationError: postNormError,
      })
      workoutContent = renderStaticContent(skeleton, year, week_number)
    } else {
      workoutContent = rawContent
    }
  } else {
    workoutContent = renderStaticContent(skeleton, year, week_number)
  }

  // Intro unica: app, Telegram e newsletter leggono lo stesso testo.
  const newsletterContent = workoutContent.newsletter as Record<string, unknown> | undefined
  if (newsletterContent) newsletterContent.intro = workoutContent.intro

  // Validazione finale del contenuto per persistenza: sia AI che fallback
  // devono passare validateContent prima di qualsiasi scrittura. Se il
  // fallback non è valido, errore e nessuna scrittura.
  const finalValidationError = validateContent(workoutContent, skeleton)
  if (finalValidationError) {
    throw new Error(`Contenuto finale non valido prima della persistenza: ${finalValidationError}`)
  }

  const { data, error } = await supabaseClient
    .from('team_workouts')
    .upsert({
      team_id: 'mtt',
      year,
      week_number,
      status: 'draft',
      generated_by: useAI ? 'ai' : 'rules',
      generated_at: new Date().toISOString(),
      approved_by: null,
      approved_at: null,
      sent_at: null,
      telegram_message_ids: [],
      content: workoutContent,
      images: [],
      ai_prompt_used: `periodization=${skeleton.macroPhase}/meso${skeleton.weekInMeso}/recovery=${skeleton.isRecovery}; llm=${useAI ? llmResult!.model : `none (${llmResult?.kind ?? 'config-missing'})`}; numerical=${numericalIssues.length === 0 ? 'ok' : `${numericalIssues.length}-issues`}`,
      sources: [
        'Periodizzazione a regole: macro-fase stagionale + mesociclo 4 settimane',
        useAI
          ? `Rendering LLM: ${llmResult!.model}`
          : `Rendering statico di fallback (causa: ${llmResult?.kind ?? 'config-missing'}${llmResult && 'status' in llmResult && llmResult.status != null ? `; HTTP ${llmResult.status}` : ''}${llmResult && 'message' in llmResult && llmResult.message ? `; ${String(llmResult.message).slice(0, 300)}` : ''})`,
        `Validazione numerica prima del rendering: ${numericalIssues.length === 0 ? 'OK' : `${numericalIssues.length} anomalie (${numericalIssues.map((issue) => issue.code).join(', ')})`}`,
      ],
    }, { onConflict: 'team_id,year,week_number' })
    .select()
    .single()

  if (error) throw error
  return { data }
}

if (import.meta.main) {
  serve(async (req) => {
    const headers = corsHeadersFor(req)

    if (req.method === 'OPTIONS') {
      return new Response('ok', { headers })
    }

    if (req.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Metodo non consentito' }), {
        headers: { ...headers, 'Content-Type': 'application/json' },
        status: 405,
      })
    }

      let action: string | undefined
      let year: number | undefined
      let week_number: number | undefined
      let workout_id: string | undefined
      let chat_id: string | undefined
      let test_email: string | undefined

    try {
      const supabaseClient = createClient(
        Deno.env.get('SUPABASE_URL') ?? '',
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
        { auth: { persistSession: false } }
      )

      await requireMttAdmin(supabaseClient, req)

      ;({ action, year, week_number, workout_id, chat_id, test_email } = await req.json())

      if (action === 'generate') {
        const { data } = await handleGenerate(supabaseClient, year!, week_number!)
        return new Response(JSON.stringify({ success: true, workout: data }), {
          headers: { ...headers, 'Content-Type': 'application/json' },
        })
      }

    if (action === 'send') {
      const { data: workout, error: wError } = await supabaseClient
        .from('team_workouts')
        .select('*')
        .eq('id', workout_id)
        .eq('team_id', 'mtt')
        .maybeSingle()

      if (wError) throw wError
      if (!workout) throw new Error('Allenamento non trovato')
      if (workout.status === 'sent') throw new Error('Allenamento gia inviato')
      if (!['approved', 'scheduled', 'sending'].includes(workout.status)) {
        throw new Error('Solo gli allenamenti approvati, schedulati o in invio possono essere inviati')
      }

      const { data: team, error: teamError } = await supabaseClient
        .from('teams')
        .select('telegram_chat_id')
        .eq('id', workout.team_id)
        .maybeSingle()

      if (teamError) throw teamError

      const overrideChatId = typeof chat_id === 'string' && /^-?\d+$/.test(chat_id.trim())
        ? chat_id.trim()
        : null

      const chatId = overrideChatId || team?.telegram_chat_id

      if (!chatId) throw new Error('chat_id non configurato per il team')

      const token = Deno.env.get('TELEGRAM_BOT_TOKEN')

      if (!token) throw new Error('TELEGRAM_BOT_TOKEN non configurato')

      const messageIds: number[] = [...(workout.telegram_message_ids ?? [])]
      const content = workout.content
      const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

      // Gli ID vengono salvati dopo ogni messaggio: se l'invio si interrompe (429,
      // timeout, errore di rete) i messaggi già consegnati restano noti e non
      // devono essere reinviati.
      const persistMessageIds = async () => {
        const { error } = await supabaseClient
          .from('team_workouts')
          .update({ telegram_message_ids: messageIds })
          .eq('id', workout_id)
        if (error) throw error
      }

      const sendMsg = async (text: string) => {
        for (let attempt = 1; attempt <= TELEGRAM_MAX_SEND_ATTEMPTS; attempt++) {
          if (messageIds.length > 0 || attempt > 1) await sleep(TELEGRAM_SEND_INTERVAL_MS)
          const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: chatId,
              text,
              parse_mode: 'Markdown',
              disable_web_page_preview: true
            })
          })
          const data = await res.json().catch(() => ({}))
          if (res.ok && data.ok && typeof data.result?.message_id === 'number') {
            messageIds.push(data.result.message_id)
            await persistMessageIds()
            return data
          }
          const rawRetryAfter = typeof data?.parameters?.retry_after === 'number'
            ? data.parameters.retry_after
            : Number(res.headers.get('Retry-After'))
          const retryAfterSeconds = Number.isFinite(rawRetryAfter) ? rawRetryAfter : null
          const delay = telegramRetryDelayMs(res.status, retryAfterSeconds, attempt)
          if (delay !== null && attempt < TELEGRAM_MAX_SEND_ATTEMPTS) {
            await sleep(delay)
            continue
          }
          throw new Error(data.description || `Errore Telegram (${res.status})`)
        }
        throw new Error('Invio Telegram non riuscito dopo tutti i tentativi')
      }

      // Costruisce i messaggi Telegram per un singolo giorno: avviso di scelta
      // una sola volta per gruppo di alternative, poi un messaggio per blocco.
      function buildTelegramDayMessages(
        todays: Array<{ block: RenderBlock; discipline: Discipline }>,
      ): string[] {
        const messages: string[] = []
        const seenGroups = new Set<string>()
        for (const { block, discipline } of todays) {
          if (block.choiceGroup && !seenGroups.has(block.choiceGroup)) {
            const groupBlocks = todays.filter(({ block: b }) => b.choiceGroup === block.choiceGroup)
            if (groupBlocks.length > 1) {
              messages.push(CHOICE_GROUP_MESSAGE)
              seenGroups.add(block.choiceGroup)
            }
          }
          messages.push(renderBlockMessage(block, discipline, false))
          if (block.brickRun) messages.push(renderBrickMessage(block))
        }
        return messages
      }

      try {
        let header = `*🏊🚴🏃💪 ${content.title}*\n\n`
        header += `${content.intro}\n\n`
        await sendMsg(header)

        const allBlocks: Array<{ block: RenderBlock; discipline: Discipline }> = []
        for (const d of DISCIPLINES) {
          const arr = content?.[d]
          if (!Array.isArray(arr)) continue
          for (const raw of arr) {
            const block = raw as RenderBlock & { discipline?: Discipline }
            allBlocks.push({ block, discipline: block.discipline ?? d })
          }
        }

        const hasDays = allBlocks.some(({ block }) => block.day && DAY_ORDER.includes(block.day))

        if (hasDays) {
          // Formato agenda: una sezione per giorno, come i piani di Luca.
          for (const day of DAY_ORDER) {
            const todays = allBlocks.filter(({ block }) => block.day === day)
            if (!todays.length) continue
            await sendMsg(`*📅 ${day.toUpperCase()}*\n\n`)
            for (const msg of buildTelegramDayMessages(todays)) {
              await sendMsg(msg)
            }
          }
        } else {
          // Fallback per contenuti storici senza giorno: sezioni per disciplina.
          for (const d of DISCIPLINES) {
            const blocks = allBlocks.filter((item) => item.discipline === d)
            if (!blocks.length) continue
            const meta = DISCIPLINE_META[d]
            await sendMsg(`*${meta.emoji} ${meta.label.toUpperCase()}*\n\n`)
            const seenGroups = new Set<string>()
            for (const { block } of blocks) {
              if (block.choiceGroup && !seenGroups.has(block.choiceGroup)) {
                const groupBlocks = blocks.filter(({ block: b }) => b.choiceGroup === block.choiceGroup)
                if (groupBlocks.length > 1) {
                  await sendMsg(CHOICE_GROUP_MESSAGE)
                  seenGroups.add(block.choiceGroup)
                }
              }
              await sendMsg(renderBlockMessage(block, d, true))
              if (block.brickRun) await sendMsg(renderBrickMessage(block))
            }
          }
        }

        let tips = `*💡 COME ADATTARE GLI ALLENAMENTI*\n\n`
        tips += `*FTP:* ${content.adaptation_tips.ftp}\n\n`
        tips += `*VO2max:* ${content.adaptation_tips.vo2max}\n\n`
        tips += `*Andature/Velocita:* ${content.adaptation_tips.pace}\n\n`
        for (const d of DISCIPLINES) {
          const list = content.tips_by_discipline?.[d]
          if (!Array.isArray(list) || !list.length) continue
          tips += `*${DISCIPLINE_META[d].label}:* ${list.join(' · ')}\n\n`
        }
        tips += `_${content.notes}_`
        await sendMsg(tips)
      } catch (sendError) {
        await supabaseClient
          .from('team_workouts')
          .update({
            status: 'error',
            last_error: sanitizeErrorLocal(sendError),
            last_attempt_at: new Date().toISOString(),
          })
          .eq('id', workout_id)
        throw sendError
      }

      // Finalizzazione Telegram: status='sending' (in attesa newsletter), nessun sent_at ancora
      const { data: updatedRows, error: updateError } = await supabaseClient
        .from('team_workouts')
        .update({
          status: 'sending',
          retry_count: 0,
          last_error: null,
          last_attempt_at: new Date().toISOString(),
          telegram_message_ids: messageIds
        })
        .eq('id', workout_id)
        .eq('status', 'sending')
        .select()

      if (updateError) throw updateError
      if (!updatedRows || updatedRows.length === 0) {
        throw new Error('Finalizzazione fallita: workout non in stato sending (già elaborato da un\'altra run)')
      }

      // Newsletter: se fallisce, non impostare sent_at e restituire errore per retry separato
      let newsletterError: string | null = null
      if (workout.content?.newsletter && !workout.newsletter_sent_at) {
        try {
          await dispatchNewsletter(supabaseClient, workout, null)
        } catch (e) {
          console.error(e)
          newsletterError = 'Errore invio newsletter'
        }
      }

      // Se newsletter OK (o non prevista), conferma invio completo con sent_at
      if (!newsletterError) {
        await supabaseClient
          .from('team_workouts')
          .update({
            status: 'sent',
            sent_at: new Date().toISOString(),
          })
          .eq('id', workout_id)
          .eq('status', 'sending')
      }

      return new Response(JSON.stringify({ 
        success: true, 
        message_count: messageIds.length, 
        newsletter_error: newsletterError 
      }), {
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    if (action === 'send-newsletter') {
      if (!workout_id) throw new Error('workout_id mancante')
      const testEmail = typeof test_email === 'string' && test_email.includes('@')
        ? test_email
        : null

      const { data: workout, error: findError } = await supabaseClient
        .from('team_workouts')
        .select('*')
        .eq('id', workout_id)
        .single()
      if (findError || !workout) throw new Error('Allenamento non trovato')

      if (!['approved', 'sent', 'sending'].includes(workout.status)) {
        throw new Error('Approvare la settimana prima di inviare la newsletter')
      }
      if (!workout.content?.newsletter) {
        throw new Error('Contenuto newsletter mancante: rigenerare la settimana')
      }
      if (workout.newsletter_sent_at && !testEmail) {
        throw new Error('Newsletter già inviata per questa settimana')
      }

      const result = await dispatchNewsletter(supabaseClient, workout, testEmail)
      await supabaseClient
        .from('team_workouts')
        .update({
          status: 'sent',
          sent_at: new Date().toISOString(),
          newsletter_sent_at: new Date().toISOString(),
        })
        .eq('id', workout_id)
      return new Response(JSON.stringify({ success: true, ...result }), {
        headers: { ...headers, 'Content-Type': 'application/json' },
      })
    }

    throw new Error('Azione non supportata')
  } catch (error: any) {
    // Notifica di errore su Telegram (best-effort, non blocca la risposta).
    // La chat di destinazione deve essere configurata come secret dell'Edge Function
    // (TELEGRAM_ERROR_CHAT_ID); nessun chat ID è hardcoded.
    try {
      const token = Deno.env.get('TELEGRAM_BOT_TOKEN')
      const errorChatId = Deno.env.get('TELEGRAM_ERROR_CHAT_ID')
      if (token && errorChatId) {
        const actionName = typeof action === 'string' ? action : 'sconosciuta'
        const yearInfo = typeof year === 'number' ? ` (${year})` : ''
        const weekInfo = typeof week_number === 'number' ? ` settimana ${week_number}` : ''
        await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: errorChatId,
            text: `⚠️ *Errore Edge Function mtt-weekly-workouts*\nAzione: \`${actionName}\`${weekInfo}${yearInfo}\nErrore: ${sanitizeErrorLocal(error)}`,
            parse_mode: 'Markdown',
            disable_web_page_preview: true,
          }),
        })
      }
    } catch {
      // non bloccare se nemmeno la notifica Telegram riesce
    }
    console.error(sanitizeErrorLocal(error))
    return new Response(JSON.stringify({ error: 'Errore interno' }), {
      headers: { ...headers, 'Content-Type': 'application/json' },
      status: 400,
    })
  }
})
}
