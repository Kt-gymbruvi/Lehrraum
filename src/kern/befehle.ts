// Rückgängig und Wiederholen: Jede Änderung an der Tafel ist ein Befehl, der sich umkehren lässt.
// Reine Funktionen – die Liste der Elemente wird nie verändert, sondern neu gebildet.
import type { Element, Hintergrund, Muster } from './modell.ts'
import { nachziehen, verbinderAn } from './verbinder.ts'

export type Befehl =
  /** stelle: an dieser Stelle der Liste einfügen (fehlt: ganz oben) – gefüllte Flächen liegen unter den Linien */
  | { art: 'hinzufuegen'; elemente: Element[]; stelle?: number }
  /** stellen: an welcher Stelle der Liste das Element lag (für das Wiederherstellen in gleicher Reihenfolge) */
  | { art: 'entfernen'; eintraege: { stelle: number; element: Element }[] }
  /** Elemente durch geänderte Fassungen mit derselben Kennung ersetzen (verschieben, umfärben, Text ändern) */
  | { art: 'ersetzen'; vorher: Element[]; nachher: Element[] }
  /** Reihenfolge ändern (was später kommt, liegt oben): Kennungen aller Elemente vorher und nachher */
  | { art: 'ordnen'; vorher: string[]; nachher: string[] }
  /**
   * Elemente an ihrer Stelle durch Teile ersetzen (Schwamm: ein Strich zerfällt in Reststücke, vielleicht keine).
   * stelle: wo das Element vorher lag – zum Wiederherstellen, auch wenn kein Teil übrig blieb.
   */
  | { art: 'zerlegen'; eintraege: { stelle: number; vorher: Element; nachher: Element[] }[] }
  /**
   * Hintergrund der Seite ändern (PDF-Seite drehen oder entfernen); beim Drehen drehen sich die Elemente mit
   * (geänderte Fassungen mit derselben Kennung). Fehlt nachher, ist der Hintergrund danach weg.
   */
  | {
      art: 'hintergrund'
      vorher?: Hintergrund
      nachher?: Hintergrund
      elementeVorher: Element[]
      elementeNachher: Element[]
      /** Elemente, die dabei von der Seite verschwinden (ein Bild wird zum Hintergrund) – mit ihrer Stelle */
      entfernt?: { stelle: number; element: Element }[]
    }
  /** Muster der Seite wechseln (liniert, kariert …); fehlt: leeres Blatt. Die Elemente bleiben, wie sie sind. */
  | { art: 'muster'; vorher?: Muster; nachher?: Muster }
  /** Mehrere Befehle als ein Schritt (z. B. Mindmap: Knoten anlegen und neu ordnen); zurück in umgekehrter Reihenfolge */
  | { art: 'mehrere'; schritte: Befehl[] }

export type Verlauf = { zurueck: Befehl[]; vor: Befehl[] }

export const leererVerlauf = (): Verlauf => ({ zurueck: [], vor: [] })

/** Höchstens so viele Schritte merken (ältere fallen weg). */
export const MAX_SCHRITTE = 200

/**
 * Baut den Befehl „diese Elemente entfernen“ mit ihren aktuellen Stellen. Unbekannte Kennungen werden übergangen.
 * Verbinder, die an einem der Elemente hängen, gehen im selben Schritt mit (ein Rückgängig holt beides zurück).
 */
export function entfernenBefehl(elemente: Element[], ids: Iterable<string>): Befehl | null {
  const menge = new Set(ids)
  for (const id of verbinderAn(elemente, menge)) menge.add(id)
  const eintraege = elemente.flatMap((element, stelle) => (menge.has(element.id) ? [{ stelle, element }] : []))
  return eintraege.length ? { art: 'entfernen', eintraege } : null
}

/**
 * Legt die Elemente ganz nach vorne (oben auf alles andere) oder ganz nach hinten; ihre Reihenfolge
 * untereinander bleibt. Liefert null, wenn sich nichts ändert.
 */
export function ordnenBefehl(elemente: Element[], ids: Iterable<string>, richtung: 'vorne' | 'hinten'): Befehl | null {
  const menge = new Set(ids)
  const gewaehlt = elemente.filter((e) => menge.has(e.id))
  const rest = elemente.filter((e) => !menge.has(e.id))
  const sortiert = richtung === 'vorne' ? [...rest, ...gewaehlt] : [...gewaehlt, ...rest]
  // Abschnitte bleiben hinten
  const neu = [...sortiert.filter((e) => e.art === 'abschnitt'), ...sortiert.filter((e) => e.art !== 'abschnitt')]
  if (!gewaehlt.length || neu.every((e, i) => e === elemente[i])) return null
  return { art: 'ordnen', vorher: elemente.map((e) => e.id), nachher: neu.map((e) => e.id) }
}

const tausche = (elemente: Element[], neu: Element[]): Element[] => {
  const nach = new Map(neu.map((e) => [e.id, e]))
  return elemente.map((e) => nach.get(e.id) ?? e)
}

/** Ordnet die Elemente nach der Liste von Kennungen; was darin fehlt, kommt in alter Reihenfolge ans Ende. */
function ordne(elemente: Element[], reihenfolge: string[]): Element[] {
  const stelle = new Map(reihenfolge.map((id, i) => [id, i]))
  const bekannt = elemente.filter((e) => stelle.has(e.id)).sort((a, b) => stelle.get(a.id)! - stelle.get(b.id)!)
  return [...bekannt, ...elemente.filter((e) => !stelle.has(e.id))]
}

/**
 * Befehl anwenden. Danach laufen Verbinder ihren Enden nach und Abschnitte liegen hinten (kern/verbinder.ts) – so
 * stimmt der Verlauf auch nach Rückgängig und Wiederholen, ohne dass jeder Befehl ihn mitführen muss.
 */
export const anwenden = (elemente: Element[], b: Befehl): Element[] => nachziehen(anwendenRoh(elemente, b))

function anwendenRoh(elemente: Element[], b: Befehl): Element[] {
  if (b.art === 'mehrere') return b.schritte.reduce(anwendenRoh, elemente)
  if (b.art === 'hinzufuegen') {
    if (b.stelle === undefined) return [...elemente, ...b.elemente]
    const stelle = Math.min(Math.max(0, b.stelle), elemente.length)
    return [...elemente.slice(0, stelle), ...b.elemente, ...elemente.slice(stelle)]
  }
  if (b.art === 'ersetzen') return tausche(elemente, b.nachher)
  if (b.art === 'hintergrund') {
    const weg = new Set((b.entfernt ?? []).map((e) => e.element.id))
    const rest = weg.size ? elemente.filter((e) => !weg.has(e.id)) : elemente
    return b.elementeNachher.length ? tausche(rest, b.elementeNachher) : rest
  }
  if (b.art === 'ordnen') return ordne(elemente, b.nachher)
  if (b.art === 'muster') return elemente
  if (b.art === 'zerlegen') {
    const teile = new Map(b.eintraege.map((e) => [e.vorher.id, e.nachher]))
    return elemente.flatMap((e) => teile.get(e.id) ?? [e])
  }
  const weg = new Set(b.eintraege.map((e) => e.element.id))
  return elemente.filter((e) => !weg.has(e.id))
}

/** Setzt Elemente wieder an ihre alte Stelle (aufsteigend, damit die Stellen stimmen) */
function einsetzen(elemente: Element[], eintraege: { stelle: number; element: Element }[]): Element[] {
  const neu = [...elemente]
  for (const { stelle, element } of [...eintraege].sort((a, c) => a.stelle - c.stelle)) {
    neu.splice(Math.min(stelle, neu.length), 0, element)
  }
  return neu
}

export const zuruecknehmen = (elemente: Element[], b: Befehl): Element[] => nachziehen(zuruecknehmenRoh(elemente, b))

function zuruecknehmenRoh(elemente: Element[], b: Befehl): Element[] {
  if (b.art === 'mehrere') return b.schritte.reduceRight(zuruecknehmenRoh, elemente)
  if (b.art === 'hinzufuegen') {
    const weg = new Set(b.elemente.map((e) => e.id))
    return elemente.filter((e) => !weg.has(e.id))
  }
  if (b.art === 'ersetzen') return tausche(elemente, b.vorher)
  if (b.art === 'hintergrund') {
    const zurueck = b.elementeVorher.length ? tausche(elemente, b.elementeVorher) : elemente
    return b.entfernt?.length ? einsetzen(zurueck, b.entfernt) : zurueck
  }
  if (b.art === 'ordnen') return ordne(elemente, b.vorher)
  if (b.art === 'muster') return elemente
  if (b.art === 'zerlegen') {
    // Teile weg, dann die ursprünglichen Elemente wieder an ihre Stelle
    const weg = new Set(b.eintraege.flatMap((e) => e.nachher.map((t) => t.id)))
    return einsetzen(
      elemente.filter((e) => !weg.has(e.id)),
      b.eintraege.map((e) => ({ stelle: e.stelle, element: e.vorher })),
    )
  }
  return einsetzen(elemente, b.eintraege)
}

/** Führt einen neuen Befehl aus. Damit verfällt alles, was man „wiederholen“ könnte. */
export function ausfuehren(elemente: Element[], verlauf: Verlauf, b: Befehl): { elemente: Element[]; verlauf: Verlauf } {
  return {
    elemente: anwenden(elemente, b),
    verlauf: { zurueck: [...verlauf.zurueck, b].slice(-MAX_SCHRITTE), vor: [] },
  }
}

export function rueckgaengig(elemente: Element[], verlauf: Verlauf): { elemente: Element[]; verlauf: Verlauf } {
  const b = verlauf.zurueck[verlauf.zurueck.length - 1]
  if (!b) return { elemente, verlauf }
  return {
    elemente: zuruecknehmen(elemente, b),
    verlauf: { zurueck: verlauf.zurueck.slice(0, -1), vor: [...verlauf.vor, b] },
  }
}

export function wiederholen(elemente: Element[], verlauf: Verlauf): { elemente: Element[]; verlauf: Verlauf } {
  const b = verlauf.vor[verlauf.vor.length - 1]
  if (!b) return { elemente, verlauf }
  return {
    elemente: anwenden(elemente, b),
    verlauf: { zurueck: [...verlauf.zurueck, b], vor: verlauf.vor.slice(0, -1) },
  }
}

// ---------- Für die ganze Seite: Elemente und Hintergrund ----------
/** Was ein Befehl an einer Seite ändern kann */
export type Inhalt = { elemente: Element[]; hintergrund?: Hintergrund; muster?: Muster }

/** Hintergrund nach dem Ausführen (vor = true) oder Zurücknehmen des Befehls; andere Befehle lassen ihn, wie er ist */
function neuerHintergrund(i: Inhalt, b: Befehl | undefined, vor: boolean): Hintergrund | undefined {
  if (b?.art !== 'hintergrund') return i.hintergrund
  return vor ? b.nachher : b.vorher
}
/** Muster nach dem Ausführen (vor = true) oder Zurücknehmen des Befehls */
function neuesMuster(i: Inhalt, b: Befehl | undefined, vor: boolean): Muster | undefined {
  if (b?.art !== 'muster') return i.muster
  return vor ? b.nachher : b.vorher
}
const mit = (elemente: Element[], h: Hintergrund | undefined, m: Muster | undefined): Inhalt => ({ elemente, ...(h ? { hintergrund: h } : {}), ...(m ? { muster: m } : {}) })
/** Inhalt einer Seite (ohne Kennung) – so, wie ihn die Befehle bekommen */
export const inhaltVon = (s: Inhalt): Inhalt => mit(s.elemente, s.hintergrund, s.muster)

export function ausfuehrenAuf(i: Inhalt, verlauf: Verlauf, b: Befehl): { inhalt: Inhalt; verlauf: Verlauf } {
  const r = ausfuehren(i.elemente, verlauf, b)
  return { inhalt: mit(r.elemente, neuerHintergrund(i, b, true), neuesMuster(i, b, true)), verlauf: r.verlauf }
}
export function rueckgaengigAuf(i: Inhalt, verlauf: Verlauf): { inhalt: Inhalt; verlauf: Verlauf } {
  const b = verlauf.zurueck[verlauf.zurueck.length - 1]
  if (!b) return { inhalt: i, verlauf }
  const r = rueckgaengig(i.elemente, verlauf)
  return { inhalt: mit(r.elemente, neuerHintergrund(i, b, false), neuesMuster(i, b, false)), verlauf: r.verlauf }
}
export function wiederholenAuf(i: Inhalt, verlauf: Verlauf): { inhalt: Inhalt; verlauf: Verlauf } {
  const b = verlauf.vor[verlauf.vor.length - 1]
  if (!b) return { inhalt: i, verlauf }
  const r = wiederholen(i.elemente, verlauf)
  return { inhalt: mit(r.elemente, neuerHintergrund(i, b, true), neuesMuster(i, b, true)), verlauf: r.verlauf }
}
