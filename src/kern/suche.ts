// Suchen auf der Tafel: findet getippten Text (Text, Text in Formen, Zettel, Beschriftungen von Verbindern, Zellen
// von Tabellen, Titel von Abschnitten) auf allen Seiten. Handschrift wird nicht gefunden (keine Schrifterkennung).
// Reine Logik.
import { rahmen } from './geometrie.ts'
import type { Element, Seite } from './modell.ts'

export type Fund = { seite: number; id: string }

/** Der getippte Text eines Elements (leer: keiner) */
export function textVon(e: Element): string {
  switch (e.art) {
    case 'text':
    case 'zettel':
      return e.text
    case 'form':
      return e.text ?? ''
    case 'verbinder':
      return e.beschriftung ?? ''
    case 'abschnitt':
    case 'start':
      return e.titel
    case 'tabelle':
      return e.zellen.map((z) => z.join('\t')).join('\n')
    default:
      return ''
  }
}

/** Für den Vergleich: klein, Zeilenumbrüche und Tabs wie Leerzeichen, mehrere Leerzeichen wie eines */
export const normiert = (s: string) => s.toLocaleLowerCase('de').replace(/\s+/g, ' ').trim()

/** Alle Funde: Seite für Seite, auf einer Seite von oben nach unten und von links nach rechts */
export function suche(seiten: Seite[], begriff: string): Fund[] {
  const b = normiert(begriff)
  if (!b) return []
  return seiten.flatMap((s, nr) =>
    s.elemente
      .filter((e) => normiert(textVon(e)).includes(b))
      .map((e) => ({ e, r: rahmen(e) }))
      .sort((a, c) => a.r[1] - c.r[1] || a.r[0] - c.r[0])
      .map(({ e }) => ({ seite: nr, id: e.id })),
  )
}
