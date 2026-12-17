// Abstimmen mit Punkten (Whiteboard-Etappe W5): Die Lehrkraft wählt Zettel an der Tafel (oder einen Abschnitt) und
// startet über „Mitmachen“ eine Abstimmung. Die Schüler bekommen nur Text und Farbe der Zettel (verschlüsselt in den
// Sitzungsdaten) und verteilen eine feste Zahl Punkte – auch mehrere auf denselben Zettel. Ihre Abgabe ist eine
// Seite mit je einem Zettel pro bepunkteter Option (Kennung der Option, Punkte im Feld `punkte`).
// Gezählt wird auf dem Gerät der Lehrkraft; gezeigt werden nur Summen, nie wer wofür gestimmt hat. Reine Logik.
import { verschoben } from './geometrie.ts'
import { einheiten, RASTER_LUECKE } from './ausrichten.ts'
import { abschnittInhalt } from './verbinder.ts'
import { MAX_PUNKTE, neueSeite, type Abschnitt, type Element, type Seite, type Zettel } from './modell.ts'
import { ZETTEL_GROESSE, ZETTEL_SCHRIFT } from './bloecke.ts'
import { MAX_FRAGE } from './sammeln.ts'

/** Eine Option der Abstimmung: Kennung des Zettels an der Tafel, sein Text und seine Farbe */
export type Option = { id: string; text: string; farbe: string }

/** Einstellungen einer Abstimmung (stehen verschlüsselt in den Sitzungsdaten) */
export type Abstimmen = {
  frage: string
  /** so viele Punkte hat jeder Schüler */
  punkte: number
  optionen: Option[]
}

/** Auswahl für die Punkte je Schüler; Vorgabe 3 */
export const PUNKTE_ANZAHLEN = [1, 3, 5] as const
export const PUNKTE_VORGABE = 3
const PUNKTE_GRENZE = 10
/** Höchstens so viele Zettel stehen zur Wahl (lesbar auf einem Handy) */
export const MAX_OPTIONEN = 40
const MAX_OPTION_TEXT = 300
const KENNUNG = /^[A-Za-z0-9_-]{1,64}$/
const FARBE = /^#[0-9a-fA-F]{6}$/

const grenze = (n: number) => (Number.isFinite(n) ? Math.min(PUNKTE_GRENZE, Math.max(1, Math.round(n))) : PUNKTE_VORGABE)

export function neuesAbstimmen(frage: string, punkte: number, optionen: Option[]): Abstimmen {
  const gesehen = new Set<string>()
  const sauber: Option[] = []
  for (const o of optionen) {
    if (!o || typeof o.id !== 'string' || !KENNUNG.test(o.id) || gesehen.has(o.id) || typeof o.text !== 'string' || !o.text.trim()) continue
    gesehen.add(o.id)
    sauber.push({ id: o.id, text: o.text.trim().slice(0, MAX_OPTION_TEXT), farbe: typeof o.farbe === 'string' && FARBE.test(o.farbe) ? o.farbe : '#e68a00' })
    if (sauber.length >= MAX_OPTIONEN) break
  }
  return { frage: frage.trim().slice(0, MAX_FRAGE), punkte: grenze(punkte), optionen: sauber }
}

/** Prüft die Einstellungen aus entschlüsselten Sitzungsdaten; null, wenn unbrauchbar oder ohne Optionen */
export function pruefeAbstimmen(roh: unknown): Abstimmen | null {
  if (typeof roh !== 'object' || roh === null) return null
  const r = roh as Record<string, unknown>
  if (typeof r.frage !== 'string' || typeof r.punkte !== 'number' || !Array.isArray(r.optionen)) return null
  const a = neuesAbstimmen(r.frage, r.punkte, r.optionen as Option[])
  return a.optionen.length ? a : null
}

/** Lesereihenfolge: von oben nach unten (grob nach Zeilen), dann von links nach rechts */
function lesefolge<T extends Element>(es: T[]): T[] {
  if (!es.length) return es
  const zeile = Math.max(1, Math.max(...es.map((e) => (e.art === 'zettel' ? e.h : ZETTEL_GROESSE))) / 2)
  return es
    .map((e, i) => ({ e, i }))
    .sort((a, b) => {
      const ya = a.e.art === 'zettel' ? a.e.y + a.e.h / 2 : 0
      const yb = b.e.art === 'zettel' ? b.e.y + b.e.h / 2 : 0
      const xa = a.e.art === 'zettel' ? a.e.x : 0
      const xb = b.e.art === 'zettel' ? b.e.x : 0
      return Math.round(ya / zeile) - Math.round(yb / zeile) || xa - xb || a.i - b.i
    })
    .map(({ e }) => e)
}

/**
 * Was zur Wahl steht: die ausgewählten Zettel und alle Zettel in ausgewählten Abschnitten – ohne Auswahl alle Zettel
 * der Seite. Nur Zettel mit Text, in Lesereihenfolge. Titel: der des einzigen beteiligten Abschnitts (für die Frage).
 */
export function optionenAus(elemente: Element[], auswahl: string[]): { optionen: Option[]; titel: string } {
  const gewaehlt = auswahl.length ? elemente.filter((e) => auswahl.includes(e.id)) : elemente
  const abschnitte = gewaehlt.filter((e): e is Abschnitt => e.art === 'abschnitt')
  const ids = new Set([...gewaehlt, ...abschnittInhalt(elemente, abschnitte)].map((e) => e.id))
  const zettel = lesefolge(elemente.filter((e): e is Zettel => e.art === 'zettel' && ids.has(e.id) && e.text.trim().length > 0))
  const titel = abschnitte.length === 1 ? abschnitte[0].titel : ''
  return { optionen: neuesAbstimmen('', PUNKTE_VORGABE, zettel.map((z) => ({ id: z.id, text: z.text, farbe: z.farbe }))).optionen, titel }
}

/**
 * Was nach „Zettel sammeln“ zur Wahl steht (SPEC-sammeln-dann-abstimmen): die in dieser Freigabe gelegten Zettel mit
 * ihrem jetzigen Text an der Tafel (auf allen Seiten gesucht; gelöschte und leere fallen weg), dazu eben gelegte
 * (`dazu`, stehen noch nicht in den Seiten). In Lesereihenfolge je Seite, eben gelegte zuletzt; höchstens 40.
 */
export function optionenAusGelegten(seiten: Seite[], ids: readonly string[], dazu: Zettel[] = []): Option[] {
  const gesucht = new Set(ids)
  const gefunden: Zettel[] = []
  for (const s of seiten) gefunden.push(...lesefolge(s.elemente.filter((e): e is Zettel => e.art === 'zettel' && gesucht.has(e.id))))
  const schon = new Set(gefunden.map((z) => z.id))
  const alle = [...gefunden, ...lesefolge(dazu.filter((z) => !schon.has(z.id)))]
  return neuesAbstimmen('', PUNKTE_VORGABE, alle.map((z) => ({ id: z.id, text: z.text, farbe: z.farbe }))).optionen
}

/** Punkte eines Schülers je Option */
export type Verteilung = Record<string, number>

/** Summe einer Verteilung */
export const vergeben = (v: Verteilung): number => Object.values(v).reduce((s, n) => s + n, 0)

/** Einen Punkt mehr (wenn noch einer frei ist) oder weniger (nicht unter null) auf eine Option */
export function setzePunkt(v: Verteilung, id: string, plus: boolean, a: Abstimmen): Verteilung {
  if (!a.optionen.some((o) => o.id === id)) return v
  const alt = v[id] ?? 0
  if (plus && vergeben(v) >= a.punkte) return v
  if (!plus && alt <= 0) return v
  const neu = { ...v, [id]: alt + (plus ? 1 : -1) }
  if (neu[id] === 0) delete neu[id]
  return neu
}

/** Die Abgabe eines Schülers: je bepunkteter Option ein Zettel mit ihrer Kennung und den Punkten (für die Vorschau untereinander) */
export function stimmSeite(id: string, a: Abstimmen, v: Verteilung): Seite {
  const zettel = a.optionen
    .filter((o) => (v[o.id] ?? 0) > 0)
    .map((o, i): Zettel => ({ art: 'zettel', id: o.id, x: 40, y: 40 + i * (ZETTEL_GROESSE + 20), b: ZETTEL_GROESSE, h: ZETTEL_GROESSE, text: o.text, groesse: ZETTEL_SCHRIFT, farbe: o.farbe, punkte: v[o.id] }))
  return { ...neueSeite(zettel), id }
}

/**
 * Die Punkte aus der Abgabe eines Schülers: nur bekannte Optionen, ganze Zahlen, zusammen höchstens die erlaubte
 * Zahl (was darüber hinausgeht, zählt nicht – ein veränderter Client kann sich keine Extrapunkte geben).
 */
export function stimmenAus(seite: Seite, a: Abstimmen): Verteilung {
  const bekannt = new Set(a.optionen.map((o) => o.id))
  const v: Verteilung = {}
  let rest = a.punkte
  for (const e of seite.elemente) {
    if (e.art !== 'zettel' || !bekannt.has(e.id) || e.punkte === undefined || rest <= 0) continue
    const n = Math.min(rest, Math.max(0, Math.floor(e.punkte)))
    if (!n) continue
    v[e.id] = (v[e.id] ?? 0) + n
    rest -= n
  }
  return v
}

/** Summen aller Abgaben je Option (jede Option mit 0, auch ohne Punkte) */
export function zaehle(verteilungen: Verteilung[], a: Abstimmen): Map<string, number> {
  const summen = new Map(a.optionen.map((o) => [o.id, 0]))
  for (const v of verteilungen) for (const [id, n] of Object.entries(v)) if (summen.has(id)) summen.set(id, Math.min(MAX_PUNKTE, summen.get(id)! + n))
  return summen
}

/** Optionen nach Punkten (meiste zuerst, bei Gleichstand in der Reihenfolge der Abstimmung) */
export const rangliste = (a: Abstimmen, summen: Map<string, number>): (Option & { punkte: number })[] =>
  a.optionen.map((o) => ({ ...o, punkte: summen.get(o.id) ?? 0 })).sort((x, y) => y.punkte - x.punkte)

/** Punkte an die Zettel der Seite schreiben (vorher/nachher für den Befehl „ersetzen“); nur, was sich ändert */
export function mitPunkten(elemente: Element[], summen: Map<string, number>): { vorher: Element[]; nachher: Element[] } {
  const vorher: Element[] = []
  const nachher: Element[] = []
  for (const e of elemente) {
    if (e.art !== 'zettel' || !summen.has(e.id)) continue
    const p = summen.get(e.id)!
    if (e.punkte === p) continue
    vorher.push(e)
    nachher.push({ ...e, punkte: p })
  }
  return { vorher, nachher }
}

/** Punkte von den Zetteln nehmen */
export function ohnePunkte(gewaehlt: Element[]): { vorher: Element[]; nachher: Element[] } {
  const vorher = gewaehlt.filter((e): e is Zettel => e.art === 'zettel' && e.punkte !== undefined)
  return { vorher, nachher: vorher.map(({ punkte: _p, ...z }) => z) }
}

/** Zettel mit Punkten in der Auswahl (einzeln, nicht in einer Gruppe) – ab zwei lässt sich nach Punkten ordnen */
const bepunktet = (gewaehlt: Element[]): Zettel[] => gewaehlt.filter((e): e is Zettel => e.art === 'zettel' && !e.gruppe && e.punkte !== undefined)
export const kannNachPunktenOrdnen = (gewaehlt: Element[]): boolean => bepunktet(gewaehlt).length >= 2

/**
 * Ordnet die Zettel mit Punkten als Raster nach Punkten: die meisten oben links, Lesereihenfolge. Spalten wie beim
 * Raster (aufgerundete Wurzel der Anzahl), Beginn an der linken oberen Ecke der bisherigen Zettel.
 */
export function nachPunktenOrdnen(gewaehlt: Element[]): { vorher: Element[]; nachher: Element[] } {
  const zettel = bepunktet(gewaehlt)
  if (zettel.length < 2) return { vorher: [], nachher: [] }
  const es = einheiten(zettel)
  const l = Math.min(...es.map((e) => e.r[0]))
  const o = Math.min(...es.map((e) => e.r[1]))
  const fb = Math.max(...es.map((e) => e.r[2] - e.r[0]))
  const fh = Math.max(...es.map((e) => e.r[3] - e.r[1]))
  const spalten = Math.ceil(Math.sqrt(es.length))
  const folge = lesefolge(zettel).map((z) => es.find((e) => e.glieder[0].id === z.id)!)
  const sortiert = folge.map((e, i) => ({ e, i })).sort((a, b) => ((b.e.glieder[0] as Zettel).punkte ?? 0) - ((a.e.glieder[0] as Zettel).punkte ?? 0) || a.i - b.i)
  const vorher: Element[] = []
  const nachher: Element[] = []
  sortiert.forEach(({ e }, k) => {
    const zx = l + (k % spalten) * (fb + RASTER_LUECKE)
    const zy = o + Math.floor(k / spalten) * (fh + RASTER_LUECKE)
    const dx = zx - e.r[0]
    const dy = zy - e.r[1]
    if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return
    vorher.push(e.glieder[0])
    nachher.push(verschoben(e.glieder[0], dx, dy))
  })
  return { vorher, nachher }
}
