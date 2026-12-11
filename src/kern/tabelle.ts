// Tabelle auf der Tafel: Maße, Zellen, Zeilen und Spalten ändern. Reine Logik, kein React.
// Die Breite jeder Spalte ist gespeichert, die Höhe einer Zeile ergibt sich aus dem Text (eine Zeile mehr je
// Zeilenumbruch). Gedreht wird – wie Text und Bild – um die linke obere Ecke.
import { drehePunkt, drehungVon, ZEILENHOEHE } from './geometrie.ts'
import { namenSortiert, type Schueler } from './klassen.ts'
import { MAX_ZELLTEXT, neueId, TABELLE_MAX_SPALTEN, TABELLE_MAX_ZEILEN, type Tabelle, type Text } from './modell.ts'

/** Innenabstand einer Zelle (Anteil der Schriftgröße) */
const RAND = 0.35
/** Vorgabe beim Anlegen */
export const TABELLE_VORGABE = { zeilen: 3, spalten: 3 }

/** Breite einer neuen Spalte bei dieser Schriftgröße */
export const spaltenBreite = (groesse: number) => Math.round(groesse * 6)
/** Kleinste Spaltenbreite (beim Ziehen) */
export const minSpalte = (groesse: number) => Math.max(8, groesse * 1.5)

export const zellRand = (t: Tabelle) => t.groesse * RAND

/** Eine neue Tabelle mit der linken oberen Ecke bei (x, y) */
export function neueTabelle(x: number, y: number, zeilen: number, spalten: number, groesse: number, farbe: string): Tabelle {
  const z = Math.min(TABELLE_MAX_ZEILEN, Math.max(1, Math.round(zeilen)))
  const s = Math.min(TABELLE_MAX_SPALTEN, Math.max(1, Math.round(spalten)))
  return {
    art: 'tabelle',
    id: neueId(),
    x,
    y,
    spalten: Array.from({ length: s }, () => spaltenBreite(groesse)),
    zellen: Array.from({ length: z }, () => Array.from({ length: s }, () => '')),
    groesse,
    farbe,
    kopf: true,
  }
}

/** Anzeige eines Namens in der Tabelle: „Nachname, Vorname“ wie in „Meine Klassen“ */
const tabellenName = (s: Schueler): string => (s.nachname && s.vorname ? `${s.nachname}, ${s.vorname}` : s.nachname || s.vorname)

/**
 * Tabelle mit allen Namen der Klasse: Kopfzeile „Name“, darunter je Schüler eine Zeile (nach Nachname sortiert),
 * dazu `spalten - 1` leere Spalten zum Ausfüllen. Die Namensspalte ist so breit wie der längste Name.
 * Mehr Schüler, als Zeilen erlaubt sind, werden abgeschnitten (eine Klasse hat höchstens 60).
 */
export function namenTabelle(x: number, y: number, schueler: readonly Schueler[], spalten: number, groesse: number, farbe: string): Tabelle {
  const namen = namenSortiert([...schueler]).map(tabellenName).slice(0, TABELLE_MAX_ZEILEN - 1)
  const t = neueTabelle(x, y, namen.length + 1, spalten, groesse, farbe)
  const laengster = Math.max(4, ...namen.map((n) => n.length))
  const breite = Math.max(spaltenBreite(groesse), Math.ceil(laengster * groesse * 0.55 + 2 * groesse * RAND + groesse))
  return {
    ...t,
    spalten: t.spalten.map((b, i) => (i === 0 ? breite : b)),
    zellen: t.zellen.map((z, r) => z.map((leer, s) => (s !== 0 ? leer : r === 0 ? 'Name' : namen[r - 1].slice(0, MAX_ZELLTEXT)))),
  }
}

/**
 * Eine (lange) Tabelle aufs Blatt bringen: ist sie höher oder breiter als das Blatt (abzüglich Rand), wird die Schrift
 * kleiner (nicht unter 8), danach wird sie so verschoben, dass sie ganz auf dem Blatt liegt. Ungedrehte Tabellen.
 */
export function tabelleAufsBlatt(t: Tabelle, blatt: readonly [number, number], rand = 24): Tabelle {
  const [b, h] = tabellenMass(t)
  const platzB = blatt[0] - 2 * rand
  const platzH = blatt[1] - 2 * rand
  const f = Math.min(1, platzB / b, platzH / h)
  const neu = f < 1 ? mitSchrift(t, Math.max(8, Math.floor(t.groesse * f))) : t
  const [nb, nh] = tabellenMass(neu)
  const x = Math.max(rand, Math.min(neu.x, blatt[0] - rand - nb))
  const y = Math.max(rand, Math.min(neu.y, blatt[1] - rand - nh))
  return { ...neu, x: Math.floor(x), y: Math.floor(y) }
}

/** Höhe jeder Zeile: so viele Textzeilen, wie die längste Zelle der Zeile hat (mindestens eine) */
export function zeilenHoehen(t: Tabelle): number[] {
  return t.zellen.map((z) => Math.max(1, ...z.map((text) => text.split('\n').length)) * t.groesse * ZEILENHOEHE + 2 * zellRand(t))
}

/** Breite und Höhe der ungedrehten Tabelle */
export function tabellenMass(t: Tabelle): [number, number] {
  return [t.spalten.reduce((a, b) => a + b, 0), zeilenHoehen(t).reduce((a, b) => a + b, 0)]
}

/** Lage der Zellgrenzen (ungedreht, ab der linken oberen Ecke): xs hat spalten+1, ys zeilen+1 Einträge */
export function gitter(t: Tabelle): { xs: number[]; ys: number[] } {
  const xs = [0]
  for (const b of t.spalten) xs.push(xs[xs.length - 1] + b)
  const ys = [0]
  for (const h of zeilenHoehen(t)) ys.push(ys[ys.length - 1] + h)
  return { xs, ys }
}

/** Ein Tafelpunkt in den ungedrehten Koordinaten der Tabelle (0, 0 = linke obere Ecke) */
export function innen(t: Tabelle, x: number, y: number): [number, number] {
  const [px, py] = drehePunkt(x, y, t.x, t.y, -drehungVon(t))
  return [px - t.x, py - t.y]
}

/** Die Zelle an einem Tafelpunkt oder null */
export function zelleBei(t: Tabelle, x: number, y: number): [number, number] | null {
  const [ix, iy] = innen(t, x, y)
  const { xs, ys } = gitter(t)
  if (ix < 0 || iy < 0 || ix > xs[xs.length - 1] || iy > ys[ys.length - 1]) return null
  const s = Math.max(0, xs.findIndex((v) => v > ix) - 1)
  const z = Math.max(0, ys.findIndex((v) => v > iy) - 1)
  return [Math.min(z, t.zellen.length - 1), Math.min(s, t.spalten.length - 1)]
}

/** Linke obere Ecke (ungedreht, relativ zur Tabelle), Breite und Höhe einer Zelle */
export function zellLage(t: Tabelle, zeile: number, spalte: number): { x: number; y: number; b: number; h: number } {
  const { xs, ys } = gitter(t)
  return { x: xs[spalte], y: ys[zeile], b: t.spalten[spalte], h: ys[zeile + 1] - ys[zeile] }
}

/** Die Trennlinie zwischen zwei Spalten nahe einem Tafelpunkt (Index der Spalte links davon) oder null */
export function trennerBei(t: Tabelle, x: number, y: number, fang: number): number | null {
  const [ix, iy] = innen(t, x, y)
  const { xs, ys } = gitter(t)
  if (iy < -fang || iy > ys[ys.length - 1] + fang) return null
  let beste: number | null = null
  let abstand = fang
  // auch die rechte Außenkante: so wird die letzte Spalte breiter
  for (let i = 1; i < xs.length; i++) {
    const d = Math.abs(xs[i] - ix)
    if (d <= abstand) {
      abstand = d
      beste = i - 1
    }
  }
  return beste
}

/** Neue Breite einer Spalte (nicht schmaler als minSpalte) */
export function mitSpaltenbreite(t: Tabelle, spalte: number, breite: number): Tabelle {
  const spalten = t.spalten.map((b, i) => (i === spalte ? Math.max(minSpalte(t.groesse), Math.round(breite)) : b))
  return { ...t, spalten }
}

export function mitZelle(t: Tabelle, zeile: number, spalte: number, text: string): Tabelle {
  return { ...t, zellen: t.zellen.map((z, r) => (r === zeile ? z.map((c, s) => (s === spalte ? text.slice(0, MAX_ZELLTEXT) : c)) : z)) }
}

/** Zellfarben ohne leere Einträge speichern: nur behalten, wenn mindestens eine Zelle gefärbt ist */
function mitFarben(t: Tabelle, zellFarben: (string | null)[][] | undefined): Tabelle {
  const { zellFarben: _alt, ...ohne } = t
  return zellFarben && zellFarben.some((z) => z.some((f) => f !== null)) ? { ...ohne, zellFarben } : ohne
}

/** Eine leere Zeile nach der Zeile `nach` (−1: ganz oben); null, wenn die Tabelle schon voll ist */
export function zeileDazu(t: Tabelle, nach: number): Tabelle | null {
  if (t.zellen.length >= TABELLE_MAX_ZEILEN) return null
  const zellen = [...t.zellen]
  zellen.splice(nach + 1, 0, t.spalten.map(() => ''))
  const farben = t.zellFarben ? [...t.zellFarben] : undefined
  farben?.splice(nach + 1, 0, t.spalten.map(() => null))
  return mitFarben({ ...t, zellen }, farben)
}

export function zeileWeg(t: Tabelle, zeile: number): Tabelle | null {
  if (t.zellen.length <= 1) return null
  return mitFarben({ ...t, zellen: t.zellen.filter((_, i) => i !== zeile) }, t.zellFarben?.filter((_, i) => i !== zeile))
}

/** Eine leere Spalte nach der Spalte `nach`, so breit wie diese */
export function spalteDazu(t: Tabelle, nach: number): Tabelle | null {
  if (t.spalten.length >= TABELLE_MAX_SPALTEN) return null
  const i = Math.min(Math.max(-1, nach), t.spalten.length - 1)
  const spalten = [...t.spalten]
  spalten.splice(i + 1, 0, t.spalten[Math.max(0, i)] ?? spaltenBreite(t.groesse))
  const farben = t.zellFarben?.map((z) => [...z.slice(0, i + 1), null, ...z.slice(i + 1)])
  return mitFarben({ ...t, spalten, zellen: t.zellen.map((z) => [...z.slice(0, i + 1), '', ...z.slice(i + 1)]) }, farben)
}

export function spalteWeg(t: Tabelle, spalte: number): Tabelle | null {
  if (t.spalten.length <= 1) return null
  const farben = t.zellFarben?.map((z) => z.filter((_, i) => i !== spalte))
  return mitFarben({ ...t, spalten: t.spalten.filter((_, i) => i !== spalte), zellen: t.zellen.map((z) => z.filter((_, i) => i !== spalte)) }, farben)
}

/** Farbe einer Zelle (null: keine) */
export const zellFarbe = (t: Tabelle, zeile: number, spalte: number): string | null => t.zellFarben?.[zeile]?.[spalte] ?? null

/** Eine Zelle färben (null: Farbe wegnehmen) */
export function mitZellFarbe(t: Tabelle, zeile: number, spalte: number, farbe: string | null): Tabelle {
  const farben = t.zellen.map((z, r) => z.map((_, s) => (r === zeile && s === spalte ? farbe : zellFarbe(t, r, s))))
  return mitFarben(t, farben)
}

/** Füllwerkzeug auf einer Zelle: heller Ton der Farbe; dieselbe Farbe noch einmal nimmt sie weg */
export function zelleFuellen(t: Tabelle, zeile: number, spalte: number, ton: string): Tabelle {
  return mitZellFarbe(t, zeile, spalte, zellFarbe(t, zeile, spalte) === ton ? null : ton)
}

/** Wärmebild der Reihe nach: aus → je Spalte → je Zeile → aus */
export function naechstesWaermebild(t: Tabelle): Tabelle {
  const { waerme: _alt, ...ohne } = t
  if (!t.waerme) return { ...ohne, waerme: 'spalten' }
  if (t.waerme === 'spalten') return { ...ohne, waerme: 'zeilen' }
  return ohne
}

/** Eine Zahl aus dem Text einer Zelle („3,5“, „-12“, „1.200,5“, „42 %“, „12 cm“); sonst null */
export function zahlIn(text: string): number | null {
  let s = text.trim().replace(/\s*(%|°C|°|€|kg|g|cm|mm|m|s|min|h|ml|l)$/i, '').replace(/\s/g, '')
  if (!s) return null
  if (/^[-+−]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '') // 1.200,5
  s = s.replace(',', '.').replace('−', '-')
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(s)) return null
  const z = Number(s)
  return Number.isFinite(z) ? z : null
}

/** Farbskala des Wärmebilds: hellgelb (klein) über orange zu rot (groß) */
const SKALA: [number, number, number][] = [[0xff, 0xf4, 0xc2], [0xff, 0xc9, 0x7a], [0xf2, 0x8b, 0x6b]]

export function waermeFarbe(anteil: number): string {
  const a = Math.min(1, Math.max(0, anteil)) * (SKALA.length - 1)
  const i = Math.min(SKALA.length - 2, Math.floor(a))
  const f = a - i
  return '#' + SKALA[i].map((v, k) => Math.round(v + (SKALA[i + 1][k] - v) * f).toString(16).padStart(2, '0')).join('')
}

/**
 * Hintergrund jeder Zelle: eigene Zellfarbe vor Wärmebild. Beim Wärmebild zählen nur Zellen mit einer Zahl;
 * die Kopfzeile (und bei „zeilen“ die erste Spalte, wenn sie keine Zahlen hat) bleibt außen vor.
 */
export function zellHintergruende(t: Tabelle): (string | null)[][] {
  const zahlen = t.zellen.map((z, r) => z.map((c) => (t.kopf && r === 0 ? null : zahlIn(c))))
  const waerme: (string | null)[][] = t.zellen.map((z) => z.map(() => null))
  if (t.waerme) {
    const gruppen: [number, number][][] = t.waerme === 'spalten'
      ? t.spalten.map((_, s) => t.zellen.map((_, r): [number, number] => [r, s]))
      : t.zellen.map((z, r) => z.map((_, s): [number, number] => [r, s]))
    for (const g of gruppen) {
      const werte = g.map(([r, s]) => zahlen[r][s]).filter((z): z is number => z !== null)
      if (werte.length < 2) continue
      const min = Math.min(...werte)
      const max = Math.max(...werte)
      for (const [r, s] of g) {
        const z = zahlen[r][s]
        if (z !== null) waerme[r][s] = waermeFarbe(max > min ? (z - min) / (max - min) : 0.5)
      }
    }
  }
  return t.zellen.map((z, r) => z.map((_, s) => zellFarbe(t, r, s) ?? waerme[r][s]))
}

/** Nächste (richtung 1) oder vorige (−1) Zelle in Lesereihenfolge; null am Anfang bzw. Ende */
export function naechsteZelle(t: Tabelle, zeile: number, spalte: number, richtung: 1 | -1): [number, number] | null {
  const n = t.spalten.length
  const i = zeile * n + spalte + richtung
  if (i < 0 || i >= t.zellen.length * n) return null
  return [Math.floor(i / n), i % n]
}

/** Andere Schriftgröße für Text oder Tabelle (bei der Tabelle wachsen die Spalten mit) */
export function mitSchrift<T extends Text | Tabelle>(e: T, groesse: number): T {
  if (e.art === 'text') return { ...e, groesse }
  const f = groesse / e.groesse
  return { ...e, groesse, spalten: (e as Tabelle).spalten.map((b) => Math.round(b * f)) }
}
