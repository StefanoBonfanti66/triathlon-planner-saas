import { assertEquals, assert } from 'jsr:@std/assert@1'
import {
  REFERENCE_PROFILE,
  parseDurationRange,
  referenceZones,
  totalMinutes,
  validateNumericalWeek,
} from './numerical-validation.ts'
import { buildWeekSkeleton, dateFromIsoWeek, type WeekSkeleton } from './periodization.ts'

const week = (n: number) => buildWeekSkeleton(dateFromIsoWeek(2026, n))

Deno.test('referenceZones: 250 W produce bande coerenti con il prompt', () => {
  const zones = referenceZones()
  assertEquals(REFERENCE_PROFILE.ftpWatts, 250)
  assertEquals(zones.Z1.max, 138)
  assertEquals(zones.Z2, { min: 140, max: 188 })
  assertEquals(zones.Z3, { min: 190, max: 225 })
  assertEquals(zones.Z4, { min: 228, max: 263 })
})

Deno.test('parseDurationRange gestisce minuti, ore e intervalli composti', () => {
  assertEquals(parseDurationRange('80min'), { min: 80, max: 80 })
  assertEquals(parseDurationRange('50-80min'), { min: 50, max: 80 })
  assertEquals(
    parseDurationRange('2h25–3h25 outdoor / 1h45–2h25 rulli'),
    { min: 105, max: 205 },
  )
  assertEquals(parseDurationRange('nessuna durata'), null)
})

Deno.test('validazione numerica: settimane 44-51 senza anomalie', () => {
  for (let n = 44; n <= 51; n++) {
    const issues = validateNumericalWeek(week(n), n > 1 ? week(n - 1) : undefined)
    assertEquals(issues, [], `settimana ${n}: ${issues.map((i) => i.code).join(', ')}`)
  }
})

Deno.test('validazione numerica: il picco di novembre differisce dalla settimana 2', () => {
  const w46 = week(46)
  const w47 = week(47)
  const issues = validateNumericalWeek(w47, w46)
  assertEquals(issues.find((i) => i.code === 'peak-equals-build'), undefined)
  assert(totalMinutes(w47) > totalMinutes(w46))
})

Deno.test('validazione numerica: rileva picco identico alla settimana 2', () => {
  const w46 = week(46)
  const clone: WeekSkeleton = { ...w46, weekInMeso: 3, isRecovery: false }
  assert(validateNumericalWeek(clone, w46).some((i) => i.code === 'peak-equals-build'))
})

Deno.test('validazione numerica: rileva Z3 in settimana di scarico', () => {
  const w48 = week(48)
  const bad: WeekSkeleton = {
    ...w48,
    sessions: w48.sessions.map((session, index) => index === 0
      ? { ...session, mainOutline: [...session.mainOutline, '4x3min Z3'] }
      : session),
  }
  assert(validateNumericalWeek(bad, week(47)).some((i) => i.code === 'recovery-intensity'))
})

Deno.test('validazione numerica: rileva progressione oltre +10%', () => {
  const w50 = week(50)
  const w51 = week(51)
  const bad: WeekSkeleton = {
    ...w51,
    sessions: w51.sessions.map((session) => {
      const range = parseDurationRange(session.duration)
      return range
        ? { ...session, duration: `${Math.round(((range.min + range.max) / 2) * 1.3)}min` }
        : session
    }),
  }
  assert(validateNumericalWeek(bad, w50).some((i) => i.code === 'progression-cap'))
})

Deno.test('validazione numerica: rileva 3 giorni duri consecutivi', () => {
  const w47 = week(47)
  const bad: WeekSkeleton = {
    ...w47,
    sessions: w47.sessions.map((session) =>
      ['Lunedì', 'Martedì', 'Mercoledì'].includes(session.day ?? '')
        ? { ...session, mainOutline: [...session.mainOutline, '8x50m forti'] }
        : session),
  }
  assert(validateNumericalWeek(bad, week(46)).some((i) => i.code === 'hard-days'))
})
