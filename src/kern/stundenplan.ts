// Stundenpläne aus dem Notenbuch-Auszug „namen“ (SPEC-auszug-namen-v2): Version 1 hat einen Plan (`stundenplan`),
// Version 2 mehrere mit „gültig ab“ (`stundenplaene`). Gleiche Regeln wie `gemeinsam/stundenplan.js` der Startseite:
// - Am Tag d gilt der Plan mit dem spätesten `ab` ≤ d; `ab: null` gilt ohne Anfang.
// - Im Plan: „Mo-0“ jede Woche, „Mo-0@g“/„Mo-0@u“ in gerader/ungerader ISO-Kalenderwoche (Vorrang), '__none' = frei.
// Reine Logik ohne Browser. Gespeichert oder gesendet wird hier nichts.

export const FREI = '__none'
export const MAX_STUNDENPLAENE = 6
const MAX_STUNDEN = 12
const TAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr'] as const

/** Zeiten eines Platzes (Doppelstunde); null, wenn die Angabe im Auszug nicht stimmt */
export type Platzzeit = { von: string; bis: string } | null
export type Stundenplan = { ab: string | null; stunden: Platzzeit[]; plan: Record<string, string> }

const istZeit = (x: unknown): x is string => typeof x === 'string' && /^\d{1,2}:\d{2}$/.test(x)
const istSchluessel = (k: string) => /^(Mo|Di|Mi|Do|Fr)-\d{1,2}(@[gu])?$/.test(k)

/** Echtes Kalenderdatum JJJJ-MM-TT */
export function istDatum(x: unknown): x is string {
  if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false
  const [j, m, t] = x.split('-').map(Number)
  const d = new Date(Date.UTC(j, m - 1, t))
  return d.getUTCFullYear() === j && d.getUTCMonth() === m - 1 && d.getUTCDate() === t
}

function pruefeEinen(roh: unknown, ab: string | null): Stundenplan | null {
  if (typeof roh !== 'object' || roh === null) return null
  const s = roh as Record<string, unknown>
  if (!Array.isArray(s.stunden) || typeof s.plan !== 'object' || s.plan === null || Array.isArray(s.plan)) return null
  const stunden = s.stunden.slice(0, MAX_STUNDEN).map((z): Platzzeit => {
    const p = (typeof z === 'object' && z !== null ? z : {}) as Record<string, unknown>
    return istZeit(p.von) && istZeit(p.bis) ? { von: p.von, bis: p.bis } : null
  })
  const plan: Record<string, string> = {}
  for (const [k, v] of Object.entries(s.plan as Record<string, unknown>)) {
    if (istSchluessel(k) && typeof v === 'string' && v.length > 0 && v.length <= 64) plan[k] = v
  }
  return { ab, stunden, plan }
}

/**
 * Stundenpläne aus dem entschlüsselten Auszug (Version 1 oder 2). Ungültige Einträge fallen weg; sortiert nach `ab`
 * (null zuerst), bei gleichem `ab` gilt der erste, höchstens 6. Leer, wenn der Auszug keinen Stundenplan hat.
 */
export function pruefeStundenplaene(auszug: unknown): Stundenplan[] {
  if (typeof auszug !== 'object' || auszug === null) return []
  const a = auszug as Record<string, unknown>
  if (a.schema !== 'notenbuch/namen') return []
  if (a.version === 1) {
    const p = pruefeEinen(a.stundenplan, null)
    return p ? [p] : []
  }
  if (a.version !== 2 || !Array.isArray(a.stundenplaene)) return []
  const plaene: Stundenplan[] = []
  for (const roh of a.stundenplaene) {
    const ab = typeof roh === 'object' && roh !== null ? (roh as Record<string, unknown>).ab : undefined
    if (ab !== null && !istDatum(ab)) continue
    if (plaene.some((p) => p.ab === ab)) continue
    const p = pruefeEinen(roh, ab)
    if (p) plaene.push(p)
  }
  plaene.sort((x, y) => (x.ab === y.ab ? 0 : x.ab === null ? -1 : y.ab === null ? 1 : x.ab < y.ab ? -1 : 1))
  return plaene.slice(0, MAX_STUNDENPLAENE)
}

/** Der am Tag `datum` (JJJJ-MM-TT) gültige Plan, sonst null */
export function planAm(plaene: readonly Stundenplan[], datum: string): Stundenplan | null {
  let gilt: Stundenplan | null = null
  for (const p of plaene) if (p.ab === null || p.ab <= datum) gilt = p
  return gilt
}

/** ISO-Kalenderwoche eines Datums JJJJ-MM-TT (die Schule wechselt strikt nach gerader/ungerader KW) */
export function isoWoche(datum: string): number {
  const [j, m, t] = datum.split('-').map(Number)
  const d = new Date(Date.UTC(j, m - 1, t))
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7))
  const jahresanfang = Date.UTC(d.getUTCFullYear(), 0, 1)
  return Math.ceil(((d.getTime() - jahresanfang) / 864e5 + 1) / 7)
}

/** Kennung der Notenbuch-Lerngruppe am Tag `datum` auf Platz `platz` (0 = 1./2. Stunde), sonst null */
export function lerngruppeAm(plaene: readonly Stundenplan[], datum: string, platz: number): string | null {
  const p = planAm(plaene, datum)
  if (!p || !istDatum(datum)) return null
  const [j, m, t] = datum.split('-').map(Number)
  const tag = new Date(Date.UTC(j, m - 1, t)).getUTCDay() - 1
  if (tag < 0 || tag > 4) return null
  const schluessel = `${TAGE[tag]}-${platz}`
  const besonders = p.plan[`${schluessel}@${isoWoche(datum) % 2 === 0 ? 'g' : 'u'}`]
  const id = besonders ?? p.plan[schluessel]
  return id && id !== FREI ? id : null
}
