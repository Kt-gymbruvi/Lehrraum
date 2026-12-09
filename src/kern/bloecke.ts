// Whiteboard-Blöcke und Klebezettel (SPEC Whiteboard, Etappe W1): Text in geschlossenen Formen, helle Töne der
// Palette, Zettel. Reine Logik ohne Browser. Der Zeilenumbruch nimmt eine Messfunktion entgegen: Die Zeichenfläche
// misst genau (Canvas), ohne Browser wird geschätzt (mittlere Zeichenbreite 0,55 der Schriftgröße).
import { rechteckAus, ZEILENHOEHE } from './geometrie.ts'
import { FARBEN, FUELLBARE_FORMEN, MAX_BLOCKTEXT, neueId, type Form, type Zettel } from './modell.ts'

/** Breite eines Textes in Tafel-Einheiten bei Schriftgröße groesse */
export type Messung = (text: string, groesse: number) => number
export const geschaetzt: Messung = (text, groesse) => text.length * groesse * 0.55

/**
 * Bricht Text an der Breite um: an Leerzeichen, zu lange Wörter mitten im Wort. Zeilenumbrüche im Text bleiben.
 * Leere Zeilen bleiben erhalten (Absätze).
 */
export function umbrechen(text: string, breite: number, groesse: number, mass: Messung = geschaetzt): string[] {
  const zeilen: string[] = []
  for (const absatz of text.split('\n')) {
    let zeile = ''
    for (const wort of absatz.split(/ +/)) {
      const probe = zeile ? zeile + ' ' + wort : wort
      if (mass(probe, groesse) <= breite) {
        zeile = probe
        continue
      }
      if (zeile) zeilen.push(zeile)
      // Wort allein zu breit: in Stücke teilen
      let rest = wort
      while (rest.length > 1 && mass(rest, groesse) > breite) {
        let n = rest.length - 1
        while (n > 1 && mass(rest.slice(0, n), groesse) > breite) n--
        zeilen.push(rest.slice(0, n))
        rest = rest.slice(n)
      }
      zeile = rest
    }
    zeilen.push(zeile)
  }
  return zeilen
}

/** Höhe einer Anzahl Zeilen */
export const zeilenHoehe = (n: number, groesse: number) => n * groesse * ZEILENHOEHE

// ---------- Helle Töne ----------

/** Heller Ton je Farbe der Palette (Orange wird zum klassischen Zettelgelb) */
const TOENE: Record<string, string> = {
  '#0b1f4d': '#dce4f4', // Dunkelblau
  '#111111': '#ececec', // Schwarz → Grau
  '#c62828': '#fbd9d9', // Rot → Rosa
  '#1b6b43': '#d3eedc', // Grün
  '#1d4fc4': '#d6e4ff', // Blau
  '#e68a00': '#fff1a6', // Orange → Gelb
  '#6a1b9a': '#ecdff6', // Violett
}

/** Heller Ton einer Farbe: aus der Liste oder zu 18 % mit Weiß gemischt */
export function hellerTon(farbe: string): string {
  const fest = TOENE[farbe.toLowerCase()]
  if (fest) return fest
  const k = [1, 3, 5].map((i) => parseInt(farbe.slice(i, i + 2), 16))
  if (k.some((v) => !Number.isFinite(v))) return '#f3f3f3'
  return '#' + k.map((v) => Math.round(255 - (255 - v) * 0.18).toString(16).padStart(2, '0')).join('')
}

/** Relative Helligkeit 0 (schwarz) bis 1 (weiß) */
function helligkeit(farbe: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(farbe.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Dunkle Schrift auf hellem Grund */
export const DUNKEL = '#1d2433'

/** In welcher Farbe der Text einer Form steht: kräftig ausgefüllt weiß (bei hellen Farben dunkel), sonst die Farbe – zu helle Farben dunkel */
export function textFarbe(f: Pick<Form, 'farbe' | 'gefuellt'>): string {
  const h = helligkeit(f.farbe)
  if (f.gefuellt) return h > 0.45 ? DUNKEL : '#ffffff'
  return h > 0.25 ? DUNKEL : f.farbe
}

// ---------- Text in Formen ----------

/** Trägt diese Form Text? (alle geschlossenen Formen) */
export const kannText = (f: Form): boolean => FUELLBARE_FORMEN.includes(f.form)

/** Anteil von Breite und Höhe, in dem der Text einer Form steht (das Innere ohne Spitzen und Rundungen) */
function innenAnteil(f: Form): [number, number] {
  switch (f.form) {
    case 'ellipse':
    case 'wolke':
      return [0.7, 0.7]
    case 'raute':
      return [0.5, 0.5]
    case 'dreieck':
      return [0.5, 0.45]
    case 'sechseck':
      return [0.62, 0.86]
    case 'parallelogramm':
      return [0.66, 0.86]
    case 'zylinder':
      return [0.86, 0.6]
    case 'dokument':
      return [0.86, 0.72]
    case 'pille':
      return [0.78, 0.86]
    default:
      return [0.88, 0.86] // Rechteck
  }
}

/**
 * Wo der Text einer Form steht, ungedreht: Mitte (x, y), Breite und Höhe des Textfelds. Beim Dreieck rückt die
 * Mitte nach unten (dort ist es breit), beim Zylinder unter den Deckel, beim Dokument über die Welle.
 */
export function textfeld(f: Form): { x: number; y: number; b: number; h: number } {
  const [l, o, r, u] = rechteckAus(f.x1, f.y1, f.x2, f.y2)
  const [w, h] = [r - l, u - o]
  const [ab, ah] = innenAnteil(f)
  const versatz = f.form === 'dreieck' ? 0.2 : f.form === 'zylinder' ? 0.08 : f.form === 'dokument' ? -0.05 : 0
  const rand = f.staerke
  return { x: (l + r) / 2, y: (o + u) / 2 + versatz * h, b: Math.max(1, w * ab - rand), h: Math.max(1, h * ah - rand) }
}

/**
 * Schriftgröße, bei der das längste Wort in die Breite passt – höchstens groesse, nicht kleiner als die Hälfte
 * (Wörter wie „Kohlenstoffdioxid“ sollen nicht mitten im Wort umbrechen, solange es sich vermeiden lässt).
 */
export function wortPasst(text: string, breite: number, groesse: number, mass: Messung = geschaetzt): number {
  const breitestes = Math.max(0, ...text.split(/[\s]+/).map((w) => mass(w, groesse)))
  if (breitestes <= breite) return groesse
  return Math.max(groesse / 2, (groesse * breite) / breitestes)
}

/** Schriftgröße und Zeilen des Textes einer Form */
export function formSatz(f: Form, mass: Messung = geschaetzt): { groesse: number; zeilen: string[] } {
  const g0 = f.textGroesse ?? 24
  if (!f.text) return { groesse: g0, zeilen: [] }
  const feld = textfeld(f)
  const g = wortPasst(f.text, feld.b, g0, mass)
  return { groesse: g, zeilen: umbrechen(f.text, feld.b, g, mass) }
}

/**
 * Form mit neuem Text: Leerer Text entfernt ihn. Passt der Text nicht hinein, wächst die Form nach unten – nur
 * ungedreht (gedreht bliebe die Form nicht an ihrem Platz). groesse: Schriftgröße für neuen Text.
 */
export function mitFormText(f: Form, text: string, groesse: number, mass: Messung = geschaetzt): Form {
  const ohne: Form = { ...f }
  delete ohne.text
  delete ohne.textGroesse
  const t = text.replace(/\s+$/, '').slice(0, MAX_BLOCKTEXT)
  if (!t.trim() || !kannText(f)) return ohne
  const neu: Form = { ...ohne, text: t, textGroesse: f.textGroesse ?? groesse }
  if (f.drehung) return neu
  const feld = textfeld(neu)
  const satz = formSatz(neu, mass)
  const noetig = zeilenHoehe(satz.zeilen.length, satz.groesse)
  if (noetig <= feld.h) return neu
  const [, ah] = innenAnteil(neu)
  const mehr = (noetig - feld.h) / ah
  return neu.y2 >= neu.y1 ? { ...neu, y2: neu.y2 + mehr } : { ...neu, y1: neu.y1 + mehr }
}

// ---------- Klebezettel ----------

export const ZETTEL_GROESSE = 180
export const ZETTEL_SCHRIFT = 24
/** Innenrand des Zettels als Anteil seiner Breite */
const ZETTEL_RAND = 0.09

/** Neuer Zettel mit der Mitte bei (x, y) */
export function neuerZettel(x: number, y: number, farbe: string, text = ''): Zettel {
  const g = ZETTEL_GROESSE
  return { art: 'zettel', id: neueId(), x: x - g / 2, y: y - g / 2, b: g, h: g, text: text.slice(0, MAX_BLOCKTEXT), groesse: ZETTEL_SCHRIFT, farbe }
}

/** Zettel so verschoben, dass er ganz auf dem Blatt liegt (wenn er passt); ohne Blatt unverändert */
export function aufsBlatt(z: Zettel, blatt: [number, number] | null): Zettel {
  if (!blatt) return z
  const x = Math.max(0, Math.min(z.x, blatt[0] - z.b))
  const y = Math.max(0, Math.min(z.y, blatt[1] - z.h))
  return x === z.x && y === z.y ? z : { ...z, x, y }
}

/** Schriftgröße des Vornamens unten auf einem eingeschickten Zettel */
export const autorGroesse = (z: Zettel) => Math.max(10, Math.round(Math.min(z.b, z.h) * 0.075))

/** Plakette mit den Punkten einer Abstimmung oben rechts auf dem Zettel: Mitte und Halbmesser (ungedreht, relativ) */
export function punktPlakette(z: Zettel): { x: number; y: number; r: number } {
  const r = Math.max(12, Math.round(Math.min(z.b, z.h) * 0.1))
  const abstand = Math.min(z.b, z.h) * 0.04
  return { x: z.b - abstand - r, y: abstand + r, r }
}

/**
 * Textfeld eines Zettels (ungedreht, relativ zu seiner linken oberen Ecke); mit Vornamen bleibt unten Platz für ihn,
 * mit Punkten oben für die Plakette.
 */
export function zettelFeld(z: Zettel): { x: number; y: number; b: number; h: number } {
  const r = z.b * ZETTEL_RAND
  const unten = z.autor ? autorGroesse(z) * 1.3 : 0
  const p = z.punkte !== undefined ? punktPlakette(z) : null
  const oben = p ? Math.max(0, p.y + p.r - r) : 0
  return { x: r, y: r + oben, b: Math.max(1, z.b - 2 * r), h: Math.max(1, z.h - 2 * r - unten - oben) }
}

/**
 * Schriftgröße und Zeilen, mit denen der Text auf den Zettel passt: die gewünschte Größe oder kleiner, bis zu
 * einem Viertel davon (mindestens 8). Passt er auch dann nicht, wird er unten abgeschnitten.
 */
export function zettelSatz(z: Zettel, mass: Messung = geschaetzt): { groesse: number; zeilen: string[] } {
  const feld = zettelFeld(z)
  const kleinste = Math.max(8, z.groesse / 4)
  let g = Math.max(kleinste, wortPasst(z.text, feld.b, z.groesse, mass))
  for (;;) {
    const zeilen = umbrechen(z.text, feld.b, g, mass)
    if (zeilenHoehe(zeilen.length, g) <= feld.h || g <= kleinste) return { groesse: g, zeilen }
    g = Math.max(kleinste, g * 0.9)
  }
}

/** Farbe für neue Zettel, wenn die gewählte Farbe nicht aus der Palette stammt */
export const ZETTEL_FARBE = FARBEN[5].wert // Orange → Zettelgelb

