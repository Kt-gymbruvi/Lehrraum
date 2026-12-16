// Schulvorlagen (SPEC-zeitstrahl, Etappe Z8): Jahrespläne je Fach, Jahrgang und Niveau aus den schuleigenen Curricula,
// unabhängig von einer Klasse. Kommen als Datei `lehrraum/schulvorlagen-datei` (von Claude erzeugt) und werden wie
// Jahrespläne verschlüsselt abgeglichen. Kommt eine Klasse ohne Plan dazu und passt genau eine Schulvorlage, entsteht
// ihr Plan von selbst (`automatischePlaene`); sonst steht die Vorlage in der Auswahl „Plan übernehmen von“.
import {
  gleichesFach, gleicherJahrgang, jahrgangVon, niveauAus, pruefeReihe, uebernehmeVorlage, JAHRESPLAN_SCHEMA,
  type Jahresplan, type Kalender, type KlasseFuerVorlage, type Reihe,
} from './jahresplan.ts'

export const VORLAGE_SCHEMA = 'lehrraum/schulvorlage'
export const VORLAGEN_DATEI_SCHEMA = 'lehrraum/schulvorlagen-datei'
export const VORLAGE_PRAEFIX = 'k-jpvorlage-'
export const GRENZEN_VORLAGE = { titel: 80, fach: 40, jahrgang: 10, quelle: 120, vorlagen: 60 }

export type Schulvorlage = {
  schema: typeof VORLAGE_SCHEMA
  version: 1
  /** z. B. „bio-10“ oder „bio-12-ea“ */
  id: string
  fach: string
  jahrgang: string
  niveau?: 'gA' | 'eA'
  /** z. B. „Schuleigenes Curriculum Biologie Sek. I (2015)“ */
  quelle: string
  reihen: Reihe[]
  geaendertAm: string
}
export type SchulvorlagenDatei = { schema: typeof VORLAGEN_DATEI_SCHEMA; version: 1; vorlagen: Schulvorlage[] }

const istObjekt = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const text = (x: unknown, max: number) => (typeof x === 'string' ? x.trim().replace(/\s+/g, ' ').slice(0, max) : '')
const istVorlageId = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-z-]{2,40}$/.test(x)
const istZeit = (x: unknown): x is string => typeof x === 'string' && !Number.isNaN(Date.parse(x))

export const vorlageKennung = (id: string): string | null => (istVorlageId(id) ? VORLAGE_PRAEFIX + id : null)
export const vorlageIdAus = (kennung: string): string | null => {
  const id = kennung.startsWith(VORLAGE_PRAEFIX) ? kennung.slice(VORLAGE_PRAEFIX.length) : ''
  return istVorlageId(id) ? id : null
}

/** Prüft eine Schulvorlage; Reihen wie im Jahresplan, aber ohne Haken, Bibliothek und Tage */
export function pruefeSchulvorlage(roh: unknown): Schulvorlage | null {
  if (!istObjekt(roh) || roh.schema !== VORLAGE_SCHEMA || roh.version !== 1 || !istVorlageId(roh.id)) return null
  const fach = text(roh.fach, GRENZEN_VORLAGE.fach)
  const jahrgang = text(roh.jahrgang, GRENZEN_VORLAGE.jahrgang)
  if (!fach || !jahrgang) return null
  const reihen: Reihe[] = []
  for (const r of Array.isArray(roh.reihen) ? roh.reihen : []) {
    const p = pruefeReihe(r)
    if (!p || reihen.some((x) => x.id === p.id)) continue
    const { erledigt: _e, bibliothek: _b, ab: _a, ...rest } = p
    reihen.push(rest)
    if (reihen.length >= 40) break
  }
  if (!reihen.length) return null
  return {
    schema: VORLAGE_SCHEMA, version: 1, id: roh.id, fach, jahrgang,
    ...(roh.niveau === 'gA' || roh.niveau === 'eA' ? { niveau: roh.niveau } : {}),
    quelle: text(roh.quelle, GRENZEN_VORLAGE.quelle),
    reihen,
    geaendertAm: istZeit(roh.geaendertAm) ? roh.geaendertAm : new Date(0).toISOString(),
  }
}

/** Prüft eine Datei mit Schulvorlagen; null, wenn es keine ist */
export function pruefeSchulvorlagenDatei(roh: unknown): SchulvorlagenDatei | null {
  if (!istObjekt(roh) || roh.schema !== VORLAGEN_DATEI_SCHEMA || roh.version !== 1 || !Array.isArray(roh.vorlagen)) return null
  const vorlagen: Schulvorlage[] = []
  for (const v of roh.vorlagen) {
    const p = pruefeSchulvorlage(v)
    if (p && !vorlagen.some((x) => x.id === p.id)) vorlagen.push(p)
    if (vorlagen.length >= GRENZEN_VORLAGE.vorlagen) break
  }
  return vorlagen.length ? { schema: VORLAGEN_DATEI_SCHEMA, version: 1, vorlagen } : null
}

/** Name für die Auswahl: „Schulvorlage Biologie 12 (eA)“ */
export const vorlagenName = (v: Pick<Schulvorlage, 'fach' | 'jahrgang' | 'niveau'>): string =>
  `Schulvorlage ${v.fach} ${v.jahrgang}${v.niveau ? ` (${v.niveau})` : ''}`

/** Schulvorlagen, die zu einer Klasse passen: gleiches Fach und gleicher Jahrgang; Niveau, wenn die Klasse eins nennt */
export function passendeSchulvorlagen(klasse: KlasseFuerVorlage, vorlagen: readonly Schulvorlage[]): Schulvorlage[] {
  const jahrgang = jahrgangVon(klasse)
  const niveau = niveauAus(klasse.bezeichnung)
  if (!jahrgang || !klasse.fach.trim() || klasse.archiviert) return []
  const rang = (v: Schulvorlage) => (v.niveau === 'gA' ? 1 : v.niveau === 'eA' ? 2 : 0)
  return vorlagen
    .filter((v) => gleichesFach(v.fach, klasse.fach) && gleicherJahrgang(v.jahrgang, jahrgang) && (!niveau || !v.niveau || v.niveau === niveau))
    .sort((a, b) => a.jahrgang.localeCompare(b.jahrgang, 'de', { numeric: true }) || rang(a) - rang(b) || a.id.localeCompare(b.id))
}

/** Die Vorlage in der Form eines Jahresplans (ohne Schuljahr) – damit gilt dieselbe Übernahme wie bei Parallelklassen */
export const alsPlan = (v: Schulvorlage): Jahresplan => ({
  schema: JAHRESPLAN_SCHEMA, version: 2, id: 'sv-' + v.id, schuljahr: '', klasseId: '',
  fach: v.fach, jahrgang: v.jahrgang, ...(v.niveau ? { niveau: v.niveau } : {}),
  reihen: v.reihen, sondertermine: [], protokoll: {}, geaendertAm: v.geaendertAm,
})

/** Kennung des automatisch angelegten Plans: auf jedem Gerät dieselbe, damit der Abgleich keinen zweiten Plan erzeugt */
export function autoPlanId(klasseId: string, schuljahr: string): string {
  let h = 0x811c9dc5
  for (const z of `${klasseId}|${schuljahr}`) h = Math.imul(h ^ z.charCodeAt(0), 0x01000193) >>> 0
  return `auto-${schuljahr.replace('/', '')}-${h.toString(16).padStart(8, '0')}`
}

/** Plan aus einer Schulvorlage: ab dem heutigen Tag, wenn das Schuljahr schon läuft (Früheres hakt die Lehrkraft ab) */
export function planAusSchulvorlage(v: Schulvorlage, klasseId: string, kalender: Kalender, heute: string, jetzt = new Date().toISOString()): Jahresplan {
  const p = uebernehmeVorlage(alsPlan(v), klasseId, kalender.schuljahr, autoPlanId(klasseId, kalender.schuljahr), jetzt)
  return heute > kalender.von && heute <= kalender.bis ? { ...p, beginn: heute } : p
}

/**
 * Neue Pläne für Klassen ohne Plan im Schuljahr des Kalenders, zu denen genau eine Schulvorlage passt. Archivierte
 * Klassen und Klassen mit mehreren passenden Vorlagen (z. B. „Q1 Bio“ ohne gA/eA) bekommen keinen.
 */
export function automatischePlaene(
  klassen: readonly KlasseFuerVorlage[], plaene: readonly Jahresplan[], vorlagen: readonly Schulvorlage[], kalender: Kalender, heute: string,
  jetzt = new Date().toISOString(),
): Jahresplan[] {
  if (heute > kalender.bis) return []
  const neu: Jahresplan[] = []
  for (const k of klassen) {
    if (k.archiviert || plaene.some((p) => p.klasseId === k.id && p.schuljahr === kalender.schuljahr)) continue
    const passend = passendeSchulvorlagen(k, vorlagen)
    if (passend.length === 1) neu.push(planAusSchulvorlage(passend[0], k.id, kalender, heute, jetzt))
  }
  return neu
}
