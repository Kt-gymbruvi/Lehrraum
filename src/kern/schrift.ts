// Schriftgröße an der Auswahl ändern („Schrift kleiner“ / „Schrift größer“): für Text, Tabelle, Zettel, Text in
// Formen, Beschriftung von Verbindern und Titel von Abschnitten. Reine Funktionen.
import { mitFormText } from './bloecke.ts'
import { beschriftungsGroesse, titelGroesse } from './geometrie.ts'
import type { Element } from './modell.ts'
import { mitSchrift } from './tabelle.ts'

/** Stufen der Schriftgröße (Tafel-Einheiten) */
export const SCHRIFTSTUFEN = [12, 16, 20, 24, 30, 36, 44, 56, 72, 96, 128] as const

/** Schriftgröße eines Elements – null, wenn es keinen Text trägt */
export function schriftVon(e: Element): number | null {
  if (e.art === 'text' || e.art === 'tabelle' || e.art === 'zettel') return e.groesse
  if (e.art === 'form') return e.text ? (e.textGroesse ?? 24) : null
  if (e.art === 'verbinder') return e.beschriftung ? beschriftungsGroesse(e) : null
  if (e.art === 'abschnitt') return e.titel ? titelGroesse(e) : null
  return null
}

/** Die nächste Stufe über (richtung 1) oder unter (−1) der Größe g; am Ende bleibt es bei g */
export function naechsteStufe(g: number, richtung: 1 | -1): number {
  if (richtung === 1) return SCHRIFTSTUFEN.find((s) => s > g + 0.5) ?? g
  return [...SCHRIFTSTUFEN].reverse().find((s) => s < g - 0.5) ?? g
}

/** Dasselbe Element mit Schriftgröße g (Formen wachsen, wenn der Text nicht mehr hineinpasst) */
export function mitSchriftgroesse(e: Element, g: number): Element {
  if (e.art === 'text' || e.art === 'tabelle') return mitSchrift(e, g)
  if (e.art === 'zettel') return { ...e, groesse: g }
  if (e.art === 'form' && e.text) return mitFormText({ ...e, textGroesse: g }, e.text, g)
  if (e.art === 'verbinder') return { ...e, textGroesse: g }
  if (e.art === 'abschnitt') return { ...e, titelGroesse: g }
  return e
}

/** Alle Elemente mit Text eine Stufe größer oder kleiner – jedes von seiner eigenen Größe aus */
export function schriftStufe(elemente: Element[], richtung: 1 | -1): { vorher: Element[]; nachher: Element[] } {
  const vorher: Element[] = []
  const nachher: Element[] = []
  for (const e of elemente) {
    const g = schriftVon(e)
    if (g === null) continue
    const neu = naechsteStufe(g, richtung)
    if (neu === g) continue
    vorher.push(e)
    nachher.push(mitSchriftgroesse(e, neu))
  }
  return { vorher, nachher }
}
