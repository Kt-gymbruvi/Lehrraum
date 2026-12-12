// Bibliothek der Stunden (SPEC-stunden-und-startknoepfe, Etappe B): Einträge prüfen, anlegen, filtern, ordnen.
// Reine Logik – gespeichert und abgeglichen wird in `speicher/bibliothek.ts`.
import type { Klasse } from './klassen.ts'
import { FORMATE, istDateiId, neueId, pruefeTafel, TAFEL_SCHEMA, TAFEL_VERSION, type Format, type Seite } from './modell.ts'
import { stundeAus } from './stunde.ts'

export const BIB_SCHEMA = 'lehrraum/bibliothek-stunde'
export const BIB_VERSION = 1
export const BIB_GRENZEN = { titel: 200, fach: 40, jahrgang: 10 }
/** So viele Stunden zeigt die Liste höchstens auf einmal (der Rest über Filter und Suche) */
export const MAX_BIB_STUNDEN = 500

export type BibStunde = {
  schema: typeof BIB_SCHEMA
  version: typeof BIB_VERSION
  id: string
  titel: string
  fach: string
  jahrgang: string
  format: Format
  seiten: Seite[]
  erstellt: string
  geaendertAm: string
  /** nur auf diesem Gerät: wann zuletzt eingefügt (für „zuletzt benutzt zuerst“) */
  benutztAm?: string
  /** Grabstein: gelöscht – bleibt, damit andere Geräte die Stunde auch löschen */
  geloescht?: true
}

/** Kennung der Zeile auf dem Server (Tabelle `lr_tafeln`, Prüfung `k-[0-9a-z-]{4,64}`) */
export const BIB_PRAEFIX = 'k-stunde-'
export const serverKennung = (id: string) => BIB_PRAEFIX + id
export const idAusKennung = (kennung: string): string | null => {
  const id = kennung.startsWith(BIB_PRAEFIX) ? kennung.slice(BIB_PRAEFIX.length) : ''
  return istDateiId(id) ? id : null
}

const kurz = (x: unknown, n: number) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, n) : '')
const zeit = (x: unknown): string | null => (typeof x === 'string' && x.length <= 40 && !Number.isNaN(Date.parse(x)) ? x : null)

/** Prüft einen Eintrag (vom Gerät oder entschlüsselt vom Server); Seiten über `pruefeTafel` */
export function pruefeBibStunde(roh: unknown): BibStunde | null {
  if (typeof roh !== 'object' || roh === null) return null
  const r = roh as Record<string, unknown>
  if (r.schema !== BIB_SCHEMA || typeof r.version !== 'number' || r.version > BIB_VERSION) return null
  if (!istDateiId(r.id)) return null
  const geaendertAm = zeit(r.geaendertAm)
  if (!geaendertAm) return null
  const format: Format = FORMATE.includes(r.format as Format) ? (r.format as Format) : '16:9'
  const basis = {
    schema: BIB_SCHEMA,
    version: BIB_VERSION,
    id: r.id,
    titel: kurz(r.titel, BIB_GRENZEN.titel) || 'Stunde',
    fach: kurz(r.fach, BIB_GRENZEN.fach),
    jahrgang: kurz(r.jahrgang, BIB_GRENZEN.jahrgang),
    format,
    erstellt: zeit(r.erstellt) ?? geaendertAm,
    geaendertAm,
    ...(zeit(r.benutztAm) ? { benutztAm: zeit(r.benutztAm)! } : {}),
  } as const
  if (r.geloescht === true) return { ...basis, seiten: [], geloescht: true }
  const version = typeof r.tafelVersion === 'number' ? r.tafelVersion : TAFEL_VERSION
  if (version > TAFEL_VERSION || !Array.isArray(r.seiten) || !r.seiten.length) return null
  const t = pruefeTafel({ schema: TAFEL_SCHEMA, version, id: 'bibliothek', format, seiten: r.seiten })
  if (!t) return null
  return { ...basis, seiten: t.seiten }
}

/** Für das Gerät und den Server: mit der Fassung der Seiten, damit spätere Fassungen umwandeln können */
export const zumSpeichern = (s: BibStunde) => ({ ...s, tafelVersion: TAFEL_VERSION })

/** Neuer Eintrag aus Seiten der Tafel (Vornamen an Zetteln fallen weg) */
export function neueBibStunde(e: { titel: string; fach: string; jahrgang: string; format: Format; seiten: Seite[] }, jetzt = new Date().toISOString()): BibStunde {
  return {
    schema: BIB_SCHEMA,
    version: BIB_VERSION,
    id: neueId(),
    titel: kurz(e.titel, BIB_GRENZEN.titel) || 'Stunde',
    fach: kurz(e.fach, BIB_GRENZEN.fach),
    jahrgang: kurz(e.jahrgang, BIB_GRENZEN.jahrgang),
    format: e.format,
    seiten: stundeAus(e.seiten).seiten,
    erstellt: jetzt,
    geaendertAm: jetzt,
  }
}

/** Titel, Fach, Jahrgang ändern */
export function bearbeitet(s: BibStunde, e: { titel: string; fach: string; jahrgang: string }, jetzt = new Date().toISOString()): BibStunde {
  return { ...s, titel: kurz(e.titel, BIB_GRENZEN.titel) || s.titel, fach: kurz(e.fach, BIB_GRENZEN.fach), jahrgang: kurz(e.jahrgang, BIB_GRENZEN.jahrgang), geaendertAm: jetzt }
}

/** Grabstein: ohne Seiten, mit neuem Zeitpunkt */
export function geloescht(s: BibStunde, jetzt = new Date().toISOString()): BibStunde {
  const { benutztAm: _b, ...rest } = s
  return { ...rest, seiten: [], geloescht: true, geaendertAm: jetzt }
}

/** Fach und Jahrgang aus der Klasse (für die Klassentafel); Jahrgang notfalls aus der Bezeichnung („7b“ → „7“) */
export function vorschlagAusKlasse(k: Pick<Klasse, 'fach' | 'jahrgang' | 'bezeichnung'> | null | undefined): { fach: string; jahrgang: string } {
  if (!k) return { fach: '', jahrgang: '' }
  const z = /^\s*(\d{1,2})/.exec(k.bezeichnung)
  const ausName = /^\s*q[12]/i.test(k.bezeichnung) ? k.bezeichnung.trim().slice(0, 2).toUpperCase() : z ? z[1] : ''
  return { fach: kurz(k.fach, BIB_GRENZEN.fach), jahrgang: kurz(k.jahrgang, BIB_GRENZEN.jahrgang) || ausName }
}

const sortierwert = (s: BibStunde) => s.benutztAm && s.benutztAm > s.geaendertAm ? s.benutztAm : s.geaendertAm
const deutsch = new Intl.Collator('de', { numeric: true, sensitivity: 'base' })

/** Sichtbare Stunden (ohne Grabsteine), zuletzt benutzte bzw. geänderte zuerst */
export function geordnet(liste: readonly BibStunde[]): BibStunde[] {
  return liste.filter((s) => !s.geloescht).sort((a, b) => (sortierwert(a) < sortierwert(b) ? 1 : sortierwert(a) > sortierwert(b) ? -1 : 0))
}

export type BibFilter = { fach: string; jahrgang: string; suche: string }

/** Filter nach Fach und Jahrgang (genau, ohne Groß/klein), Suche in Titel, Fach und Jahrgang */
export function gefiltert(liste: readonly BibStunde[], f: BibFilter): BibStunde[] {
  const gleich = (a: string, b: string) => deutsch.compare(a, b) === 0
  const woerter = f.suche.toLocaleLowerCase('de').split(/\s+/).filter(Boolean)
  return geordnet(liste).filter((s) => {
    if (f.fach && !gleich(s.fach, f.fach)) return false
    if (f.jahrgang && !gleich(s.jahrgang, f.jahrgang)) return false
    const text = `${s.titel} ${s.fach} ${s.jahrgang}`.toLocaleLowerCase('de')
    return woerter.every((w) => text.includes(w))
  })
}

/** Werte für die Filter: alle vorkommenden Fächer bzw. Jahrgänge, ohne Doppelte, sortiert */
export function filterwerte(liste: readonly BibStunde[], feld: 'fach' | 'jahrgang'): string[] {
  const gesehen = new Map<string, string>()
  for (const s of geordnet(liste)) {
    const w = s[feld]
    if (w && !gesehen.has(w.toLocaleLowerCase('de'))) gesehen.set(w.toLocaleLowerCase('de'), w)
  }
  return [...gesehen.values()].sort(deutsch.compare)
}

/** Zeile unter dem Titel: „Biologie · 7 · 5 Seiten · 12.12.2026“ */
export function bibZeile(s: BibStunde): string {
  const n = s.seiten.length
  return [s.fach, s.jahrgang && (/^\d/.test(s.jahrgang) ? `Jg. ${s.jahrgang}` : s.jahrgang), n === 1 ? '1 Seite' : `${n} Seiten`, new Date(s.geaendertAm).toLocaleDateString('de-DE')]
    .filter(Boolean)
    .join(' · ')
}
