// Einfügen aus der Zwischenablage des Systems (langes Drücken mit dem Finger, Rechtsklick, Strg + V):
// was eingefügt wird (PDF, Bild, Text oder die Kopie aus einer Lehrraum-Tafel) und wie Text auf die Tafel kommt.
import { MAX_TEXT, type Text } from './modell.ts'
import { youtubeAusText } from './video.ts'

/**
 * Steht in der Zwischenablage des Systems, wenn in einer Lehrraum-Tafel kopiert wurde. Wer ihn findet, fügt die
 * Kopie aus der Tafel ein (die Elemente selbst liegen nur auf dem Gerät, siehe kern/ablage.ts).
 */
export const KOPIE_HINWEIS = 'Aus einer Lehrraum-Tafel kopiert – einfügen lässt es sich nur in einer Lehrraum-Tafel.'

/** So lange muss ein Finger stillstehen, bis sich das Menü öffnet (ms) – kürzer als das Begradigen (600 ms) */
export const DRUCK_MS = 500
/** Weiter (Bildschirm-Pixel) darf sich der Finger dabei nicht bewegen */
export const DRUCK_TOLERANZ = 10

/** Zeilen eingefügten Texts werden nach so vielen Zeichen umbrochen (der Text auf der Tafel hat keine feste Breite) */
export const ZEILE_MAX = 60

export type Einzufuegendes = 'pdf' | 'bild' | 'text' | 'ablage'

/** Eine einzelne Adresse (z. B. beim Kopieren eines Bildes aus Safari mitgeliefert) ist kein Text zum Einfügen */
const nurAdresse = (t: string) => /^\s*(https?|file|data|blob):\S*\s*$/i.test(t)

/**
 * Was aus der Zwischenablage eingefügt wird. `typen`: die Arten darin (z. B. `image/png`, `text/plain`), `text`:
 * der reine Text, falls vorhanden. Word und Excel legen zum Text oft ein Bild der Auswahl dazu – dann gilt der Text.
 * Ein Bild mit bloßer Adresse daneben ist ein Bild. Fehlt Brauchbares, aber gibt es eine Kopie aus der Tafel: diese.
 */
export function wasEinfuegen(typen: string[], text: string | null, ablageDa: boolean): Einzufuegendes | null {
  const t = text ?? ''
  if (t.trim() === KOPIE_HINWEIS) return ablageDa ? 'ablage' : null
  if (typen.some((x) => x === 'application/pdf')) return 'pdf'
  const textDa = t.trim() !== ''
  // ein YouTube-Link wird ein Video-Knopf – auch wenn der Browser ein Vorschaubild dazulegt
  if (textDa && (!nurAdresse(t) || youtubeAusText(t))) return 'text'
  if (typen.some((x) => x.startsWith('image/'))) return 'bild'
  if (textDa) return 'text'
  return ablageDa ? 'ablage' : null
}

/** Bricht eine zu lange Zeile an Leerzeichen um (ein sehr langes Wort notfalls mitten im Wort) */
export function umbrechen(zeile: string, max = ZEILE_MAX): string[] {
  const aus: string[] = []
  let rest = zeile
  while (rest.length > max) {
    let schnitt = rest.lastIndexOf(' ', max)
    if (schnitt <= 0) schnitt = max
    aus.push(rest.slice(0, schnitt).trimEnd())
    rest = rest.slice(schnitt).replace(/^ +/, '')
  }
  aus.push(rest)
  return aus
}

/**
 * Text aus der Zwischenablage, so wie er auf die Tafel kommt: Zeilenenden vereinheitlicht, Tabulatoren (Excel) zu
 * Leerzeichen, Leerraum am Rand weg, lange Zeilen umbrochen, höchstens `MAX_TEXT` Zeichen. Leer oder der Hinweis
 * der Tafel selbst: null.
 */
export function textZumEinfuegen(roh: string): string | null {
  if (roh.trim() === KOPIE_HINWEIS) return null
  const zeilen = roh
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, '   ')
    .replace(/[   ]/g, ' ')
    .split('\n')
    .map((z) => z.trimEnd())
  while (zeilen.length && !zeilen[0].trim()) zeilen.shift()
  while (zeilen.length && !zeilen[zeilen.length - 1].trim()) zeilen.pop()
  if (!zeilen.length) return null
  return zeilen.flatMap((z) => umbrechen(z)).join('\n').slice(0, MAX_TEXT)
}

/**
 * Ein Textelement für eingefügten Text: Mit `ort` (Stelle des langen Drückens) beginnt es dort wie mit dem
 * Textwerkzeug (erste Zeile auf Höhe des Fingers), ohne `ort` liegt es mittig um `mitte`.
 */
export function eingefuegterText(text: string, groesse: number, farbe: string, id: string, ort: { x: number; y: number } | null, mitte: [number, number], mass: (t: Text) => [number, number]): Text {
  const t: Text = { art: 'text', id, x: 0, y: 0, text, groesse, farbe }
  if (ort) return { ...t, x: Math.round(ort.x), y: Math.round(ort.y - groesse * 0.6) }
  const [b, h] = mass(t)
  return { ...t, x: Math.round(mitte[0] - b / 2), y: Math.round(mitte[1] - h / 2) }
}

/** Die Stelle des Menüs auf einem Blatt fester Größe: neben dem Blatt gedrückt → an den nächsten Rand geholt */
export function aufsBlattGeholt(x: number, y: number, blatt: [number, number] | null): { x: number; y: number } {
  if (!blatt) return { x, y }
  return { x: Math.min(Math.max(x, 0), blatt[0]), y: Math.min(Math.max(y, 0), blatt[1]) }
}
