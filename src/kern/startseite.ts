// Thema der Stunde für die Startseite (SPEC-thema-startseite, Etappe T1): reine Logik ohne Browser.
// Lehrraum rechnet die Jahrespläne; die Startseite kann das nicht. Deshalb legt Lehrraum eine fertige Vorschau der
// nächsten Tage auf das Gerät (IndexedDB `lehrraum`, Lager `einstellungen`, Schlüssel `startseite:themen`), die
// `gemeinsam/themen.js` der Startseite nur liest. Darin nur Titel, Stichworte und Zahlen – keine Namen, keine Notizen.
import type { Jahresplan, Terminstatus, Zuteilung } from './jahresplan.ts'
import { planAm, type Stundenplan } from './stundenplan.ts'

export const THEMEN_SCHEMA = 'lehrraum/startseite-themen'
export const THEMEN_SCHLUESSEL = 'startseite:themen'
/** So viele Tage ab heute stehen in der Vorschau */
export const THEMEN_TAGE = 14
const HOECHSTENS = 400

export type ThemenTermin = {
  /** Kennung der Lerngruppe im Notenbuch – so findet die Startseite sie im Stundenplan */
  notenbuch: string
  datum: string
  /** Platz im Stundenplan (Index der Doppelstunde, wie in `gemeinsam/stundenplan.js`) */
  platz: number
  /** Uhrzeit der Doppelstunde laut Stundenplan an diesem Tag (HH:MM) */
  beginn?: string
  ende?: string
  status: Terminstatus
  reihe?: string
  nr?: number
  von?: number
  stichwort?: string
  farbe?: string
  /** Titel eines Sondertermins (Klausur, Ausfall) */
  sonder?: string
}
export type Themen = { schema: typeof THEMEN_SCHEMA; version: 1; stand: string; termine: ThemenTermin[] }

const plusTage = (datum: string, n: number) => {
  const [j, m, t] = datum.split('-').map(Number)
  return new Date(Date.UTC(j, m - 1, t + n)).toISOString().slice(0, 10)
}

/** Termine von heute bis `THEMEN_TAGE` Tage später aus den gerechneten Plänen, nach Datum und Platz geordnet */
export function themenAus(
  eintraege: readonly { plan: Jahresplan; notenbuch: string; zuteilung: readonly Zuteilung[] }[],
  stundenplaene: readonly Stundenplan[],
  heute: string,
  stand: string,
): Themen {
  const bis = plusTage(heute, THEMEN_TAGE)
  const termine: ThemenTermin[] = []
  for (const { plan, notenbuch, zuteilung } of eintraege) {
    for (const z of zuteilung) {
      const t = z.termin
      if (t.datum < heute || t.datum > bis) continue
      const r = z.reiheId ? plan.reihen.find((x) => x.id === z.reiheId) : undefined
      const zeit = planAm(stundenplaene, t.datum)?.stunden[t.platz]
      termine.push({
        notenbuch, datum: t.datum, platz: t.platz, ...(zeit ? { beginn: zeit.von, ende: zeit.bis } : {}), status: t.status,
        ...(r && t.status === 'gehalten' ? { reihe: r.titel, nr: z.nr, von: z.von, farbe: r.farbe, ...(z.stichwort ? { stichwort: z.stichwort } : {}) } : {}),
        ...(t.sonder ? { sonder: t.sonder } : {}),
      })
    }
  }
  termine.sort((a, b) => (a.datum !== b.datum ? (a.datum < b.datum ? -1 : 1) : a.platz - b.platz || (a.notenbuch < b.notenbuch ? -1 : 1)))
  return { schema: THEMEN_SCHEMA, version: 1, stand, termine: termine.slice(0, HOECHSTENS) }
}

const istText = (x: unknown, max: number): x is string => typeof x === 'string' && x.length > 0 && x.length <= max
const istDatum = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)
const istZahl = (x: unknown, max: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= max

/** Prüft eine gespeicherte Vorschau (gleiche Regeln wie `gemeinsam/themen.js` der Startseite) */
export function pruefeThemen(roh: unknown): Themen | null {
  if (typeof roh !== 'object' || roh === null) return null
  const o = roh as Record<string, unknown>
  if (o.schema !== THEMEN_SCHEMA || o.version !== 1 || !istText(o.stand, 40) || !Array.isArray(o.termine)) return null
  const termine: ThemenTermin[] = []
  for (const t of o.termine.slice(0, HOECHSTENS)) {
    if (typeof t !== 'object' || t === null) continue
    const x = t as Record<string, unknown>
    if (!istText(x.notenbuch, 64) || !istDatum(x.datum) || !istZahl(x.platz, 20)) continue
    if (x.status !== 'gehalten' && x.status !== 'ausgefallen' && x.status !== 'klausur') continue
    const istZeit = (z: unknown): z is string => typeof z === 'string' && /^\d{1,2}:\d{2}$/.test(z)
    termine.push({
      notenbuch: x.notenbuch, datum: x.datum, platz: x.platz,
      ...(istZeit(x.beginn) && istZeit(x.ende) ? { beginn: x.beginn, ende: x.ende } : {}),
      status: x.status,
      ...(istText(x.reihe, 80) && istZahl(x.nr, 200) && istZahl(x.von, 200) ? { reihe: x.reihe, nr: x.nr, von: x.von } : {}),
      ...(istText(x.stichwort, 120) ? { stichwort: x.stichwort } : {}),
      ...(typeof x.farbe === 'string' && /^#[0-9a-f]{6}$/i.test(x.farbe) ? { farbe: x.farbe } : {}),
      ...(istText(x.sonder, 80) ? { sonder: x.sonder } : {}),
    })
  }
  return { schema: THEMEN_SCHEMA, version: 1, stand: o.stand, termine }
}
