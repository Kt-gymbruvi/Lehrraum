// Geometrie der Tafel: Kamera (Verschieben, Zoomen), Treffer des Radierers, Umriss eines Strichs als Pfad.
import { getStroke } from 'perfect-freehand'
import { DREHBARE_FORMEN, hintergrundMass, istBlockform, MARKER_FAKTOR, normiereWinkel, ZOOM_MAX, ZOOM_MIN, type Bild, type Element, type Form, type Kamera, type Punkt, type Seite, type Strich, type Tabelle, type Text, type Zettel, type Formart, type Verbinder, type Abschnitt, type Startknopf } from './modell.ts'
import { tabellenMass } from './tabelle.ts'

/** Bildschirmpunkt (Pixel in der Zeichenfläche) → Tafel-Koordinaten */
export function zuTafel(k: Kamera, sx: number, sy: number): [number, number] {
  return [(sx - k.x) / k.zoom, (sy - k.y) / k.zoom]
}

/** Zoomt so, dass der Bildschirmpunkt (sx, sy) an seiner Stelle bleibt. */
export function zoomeUm(k: Kamera, sx: number, sy: number, faktor: number): Kamera {
  const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, k.zoom * faktor))
  const [tx, ty] = zuTafel(k, sx, sy)
  return { zoom, x: sx - tx * zoom, y: sy - ty * zoom }
}

export const verschiebe = (k: Kamera, dx: number, dy: number): Kamera => ({ ...k, x: k.x + dx, y: k.y + dy })

/** Tatsächliche Breite eines Strichs auf der Tafel */
export const breite = (s: Strich): number => (s.werkzeug === 'marker' ? s.staerke * MARKER_FAKTOR : s.staerke)

/** Abstand des Punktes p zur Strecke a–b */
export function abstandZurStrecke(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax
  const dy = by - ay
  const laenge2 = dx * dx + dy * dy
  const t = laenge2 === 0 ? 0 : Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / laenge2))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

/** Berührt ein Kreis (Radierer) mit Mittelpunkt (x, y) und Radius r den Strich? */
export function trifftStrich(s: Strich, x: number, y: number, r: number): boolean {
  if (s.flaeche && imVieleck(s, x, y)) return true // gefüllte Fläche: auch das Innere (ohne die Löcher)
  const grenze = r + breite(s) / 2
  const p = s.punkte
  if (p.length === 1) return Math.hypot(x - p[0][0], y - p[0][1]) <= grenze
  for (let i = 1; i < p.length; i++) {
    if (abstandZurStrecke(x, y, p[i - 1][0], p[i - 1][1], p[i][0], p[i][1]) <= grenze) return true
  }
  return false
}

/** Liegt (x, y) in einem Punkt-Ring? (Strahlverfahren) */
function imRing(ring: readonly (readonly number[])[], x: number, y: number): boolean {
  let innen = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) innen = !innen
  }
  return innen
}

/** Liegt (x, y) in der gefüllten Fläche – im äußeren Umriss, aber in keinem Loch? */
export const imVieleck = (s: Strich, x: number, y: number): boolean => imRing(s.punkte, x, y) && !(s.loecher ?? []).some((l) => imRing(l, x, y))

/** Umriss eines Stiftstrichs (Vieleck) – dicker bei mehr Druck. */
export function stiftUmriss(s: Strich): number[][] {
  return getStroke(s.punkte, {
    size: s.staerke * 1.6,
    thinning: s.druckEcht ? 0.6 : 0.4,
    smoothing: 0.5,
    streamline: 0.4,
    simulatePressure: !s.druckEcht,
    last: true,
  })
}

const r2 = (n: number) => Math.round(n * 100) / 100

/** Vieleck → SVG-Pfad mit weichen Übergängen (für Path2D) */
export function pfadAusUmriss(umriss: number[][]): string {
  if (umriss.length < 2) return ''
  const teile: (string | number)[] = ['M', r2(umriss[0][0]), r2(umriss[0][1]), 'Q']
  for (let i = 0; i < umriss.length; i++) {
    const [x0, y0] = umriss[i]
    const [x1, y1] = umriss[(i + 1) % umriss.length]
    teile.push(r2(x0), r2(y0), r2((x0 + x1) / 2), r2((y0 + y1) / 2))
  }
  teile.push('Z')
  return teile.join(' ')
}

/** Mittellinie eines Strichs als SVG-Pfad (für den Textmarker: eine gleichmäßig breite Linie) */
export function pfadAusPunkten(s: Strich): string {
  const p = s.punkte
  if (p.length === 1) return `M ${r2(p[0][0])} ${r2(p[0][1])} l 0.01 0`
  let d = `M ${r2(p[0][0])} ${r2(p[0][1])}`
  for (let i = 1; i < p.length - 1; i++) {
    d += ` Q ${r2(p[i][0])} ${r2(p[i][1])} ${r2((p[i][0] + p[i + 1][0]) / 2)} ${r2((p[i][1] + p[i + 1][1]) / 2)}`
  }
  const l = p[p.length - 1]
  return d + ` L ${r2(l[0])} ${r2(l[1])}`
}

// ---------- Text und Formen ----------

/** Zeilenabstand eines Textes als Vielfaches der Schriftgröße */
export const ZEILENHOEHE = 1.25

/**
 * Geschätzte Größe eines Textes (Breite, Höhe) – ohne Browser berechenbar. Die Zeichenfläche misst beim
 * Zeichnen genau; für Auswahl und Radierer genügt die Schätzung (mittlere Zeichenbreite 0,55 der Schriftgröße).
 */
export function textMass(t: Text): [number, number] {
  const zeilen = t.text.split('\n')
  const laengste = Math.max(1, ...zeilen.map((z) => z.length))
  return [laengste * t.groesse * 0.55, zeilen.length * t.groesse * ZEILENHOEHE]
}

// ---------- Drehung ----------

const RAD = Math.PI / 180

/** Punkt (x, y) um (cx, cy) gedreht; Winkel in Grad, positiv im Uhrzeigersinn (die y-Achse zeigt nach unten) */
export function drehePunkt(x: number, y: number, cx: number, cy: number, grad: number): [number, number] {
  if (!grad) return [x, y]
  const c = Math.cos(grad * RAD)
  const s = Math.sin(grad * RAD)
  const dx = x - cx
  const dy = y - cy
  return [cx + dx * c - dy * s, cy + dx * s + dy * c]
}

/** Eigene Drehung eines Elements in Grad (Striche, Linien und Pfeile haben keine – sie werden über ihre Punkte gedreht) */
export function drehungVon(e: Element): number {
  if (e.art === 'strich' || e.art === 'verbinder' || e.art === 'abschnitt' || e.art === 'start') return 0
  if (e.art === 'form' && !DREHBARE_FORMEN.includes(e.form)) return 0
  return e.drehung ?? 0
}

/** Mitte des ungedrehten Rahmens einer Form – um sie wirkt ihre Drehung */
const formMitte = (f: Form): [number, number] => [(f.x1 + f.x2) / 2, (f.y1 + f.y2) / 2]

/** Text, Bild, Tabelle, Zettel, Abschnitt und Start-Knopf: ein Kasten ab der linken oberen Ecke, gedreht um diese Ecke (Abschnitte und Start-Knöpfe nie) */
type Kasten = Text | Bild | Tabelle | Zettel | Abschnitt | Startknopf
const istKasten = (e: Element): e is Kasten => e.art === 'text' || e.art === 'bild' || e.art === 'tabelle' || e.art === 'zettel' || e.art === 'abschnitt' || e.art === 'start'

/** Ungedrehter Rahmen von Text, Bild, Tabelle und Zettel; ihre Drehung wirkt um die linke obere Ecke */
function grundRahmen(e: Kasten): Rechteck {
  const [b, h] = e.art === 'text' ? textMass(e) : e.art === 'tabelle' ? tabellenMass(e) : [e.b, e.h]
  return [e.x, e.y, e.x + b, e.y + h]
}

const eckenVon = ([l, o, r, u]: Rechteck): [number, number][] => [[l, o], [r, o], [r, u], [l, u]]

/** Die vier Ecken von Text oder Bild, so wie sie zu sehen sind */
function sichtbareEcken(e: Kasten): [number, number][] {
  const w = drehungVon(e)
  return eckenVon(grundRahmen(e)).map(([x, y]) => drehePunkt(x, y, e.x, e.y, w))
}

/** Die Ecken eines Rechtecks (Form), so wie sie zu sehen sind */
export function rechteckEcken(f: Form): [number, number][] {
  const [mx, my] = formMitte(f)
  return eckenVon(rechteckAus(f.x1, f.y1, f.x2, f.y2)).map(([x, y]) => drehePunkt(x, y, mx, my, drehungVon(f)))
}

/** Die drei Ecken eines Dreiecks, so wie sie zu sehen sind: Grundseite unten, Spitze oben */
export function dreieckPunkte(f: Form): [number, number][] {
  const [l, o, r, u] = rechteckAus(f.x1, f.y1, f.x2, f.y2)
  const [mx, my] = formMitte(f)
  const t = f.spitze ?? 0.5
  const punkte: [number, number][] = [[l, u], [r, u], [l + (r - l) * t, o]]
  return punkte.map(([x, y]) => drehePunkt(x, y, mx, my, drehungVon(f)))
}

/**
 * Umriss einer Blockform (Raute, Sechseck, Pille …) im ungedrehten Rahmen [l, o, r, u] als Vieleck; Rundungen
 * werden durch genügend Punkte angenähert. Der Umriss füllt den Rahmen aus.
 */
export function blockUmrissIn(form: Formart, l: number, o: number, r: number, u: number): [number, number][] {
  const [w, h] = [r - l, u - o]
  const [mx, my] = [(l + r) / 2, (o + u) / 2]
  const bogen = (cx: number, cy: number, rx: number, ry: number, von: number, bis: number, n: number): [number, number][] =>
    Array.from({ length: n + 1 }, (_, i) => {
      const t = von + ((bis - von) * i) / n
      return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)] as [number, number]
    })
  switch (form) {
    case 'raute':
      return [[mx, o], [r, my], [mx, u], [l, my]]
    case 'sechseck': {
      const k = Math.min(w * 0.25, h * 0.5)
      return [[l + k, o], [r - k, o], [r, my], [r - k, u], [l + k, u], [l, my]]
    }
    case 'parallelogramm': {
      const k = Math.min(w * 0.2, h * 0.6)
      return [[l + k, o], [r, o], [r - k, u], [l, u]]
    }
    case 'pille': {
      const q = Math.min(w, h) / 2
      const P = Math.PI
      return [...bogen(r - q, o + q, q, q, -P / 2, 0, 8), ...bogen(r - q, u - q, q, q, 0, P / 2, 8), ...bogen(l + q, u - q, q, q, P / 2, P, 8), ...bogen(l + q, o + q, q, q, P, (3 * P) / 2, 8)]
    }
    case 'zylinder': {
      const ry = Math.min(h * 0.15, w * 0.25)
      return [...bogen(mx, o + ry, w / 2, ry, Math.PI, 2 * Math.PI, 16), ...bogen(mx, u - ry, w / 2, ry, 0, Math.PI, 16)]
    }
    case 'dokument': {
      const welle = h * 0.08
      const n = 16
      const unten = Array.from({ length: n + 1 }, (_, i): [number, number] => [r - (w * i) / n, u - welle - welle * Math.sin((2 * Math.PI * i) / n)])
      return [[l, o], [r, o], ...unten]
    }
    case 'wolke': {
      // Ausgebeulte Ellipse: fünf Bögen je Halbseite, so gestaucht, dass die Beulen bis an den Rahmen reichen
      const n = 80
      const roh = Array.from({ length: n }, (_, i): [number, number] => {
        const t = (2 * Math.PI * i) / n
        const f = 0.88 + 0.12 * Math.abs(Math.sin(5 * t + Math.PI / 2))
        return [f * Math.cos(t), f * Math.sin(t)]
      })
      // auf den Rahmen strecken, damit die Wolke ihn genau ausfüllt
      const [ax, ay] = [Math.max(...roh.map((p) => Math.abs(p[0]))), Math.max(...roh.map((p) => Math.abs(p[1])))]
      return roh.map(([x, y]): [number, number] => [mx + ((w / 2) * x) / ax, my + ((h / 2) * y) / ay])
    }
    default:
      return [[l, o], [r, o], [r, u], [l, u]]
  }
}

/** Umriss einer Blockform, so wie sie zu sehen ist (gedreht um ihre Mitte) */
export function blockUmriss(f: Form): [number, number][] {
  const [l, o, r, u] = rechteckAus(f.x1, f.y1, f.x2, f.y2)
  const [mx, my] = formMitte(f)
  return blockUmrissIn(f.form, l, o, r, u).map(([x, y]) => drehePunkt(x, y, mx, my, drehungVon(f)))
}

/** Zusätzliche Linie im Inneren einer Form (der vordere Rand des Deckels beim Zylinder), so wie sie zu sehen ist – sonst leer */
export function blockZusatzlinie(f: Form): [number, number][] {
  if (f.form !== 'zylinder') return []
  const [l, o, r, u] = rechteckAus(f.x1, f.y1, f.x2, f.y2)
  const [w, h] = [r - l, u - o]
  const ry = Math.min(h * 0.15, w * 0.25)
  const [mx, my] = formMitte(f)
  return Array.from({ length: 17 }, (_, i): [number, number] => {
    const t = (Math.PI * i) / 16
    return drehePunkt(mx + (w / 2) * Math.cos(t), o + ry + ry * Math.sin(t), mx, my, drehungVon(f))
  })
}

/** Zählt bei einer Form das Innere als getroffen? (ausgefüllt, hell gefüllt oder mit Text – ein Block) */
export const innenVoll = (f: Form): boolean => !!(f.gefuellt || f.hell || f.text)

/** Liegt (x, y) im Vieleck p? */
const imVieleckPunkte = (x: number, y: number, p: [number, number][]): boolean => imRing(p, x, y)

/** Umschließendes Rechteck von Punkten, um rand erweitert */
function huelle(punkte: [number, number][], rand = 0): Rechteck {
  const xs = punkte.map((p) => p[0])
  const ys = punkte.map((p) => p[1])
  return [Math.min(...xs) - rand, Math.min(...ys) - rand, Math.max(...xs) + rand, Math.max(...ys) + rand]
}

/**
 * Dasselbe Element, um (cx, cy) gedreht. Striche, Linien und Pfeile drehen ihre Punkte; Text, Bild, Rechteck,
 * Ellipse und Dreieck verschieben ihren Drehpunkt und merken sich den Winkel (0 wird nicht gespeichert).
 */
export function gedreht<T extends Element>(e: T, cx: number, cy: number, grad: number): T {
  if (e.art === 'strich') return { ...e, punkte: e.punkte.map(([x, y, d]) => [...drehePunkt(x, y, cx, cy, grad), d]), ...(e.loecher ? { loecher: e.loecher.map((l) => l.map(([x, y, d]): Punkt => [...drehePunkt(x, y, cx, cy, grad), d])) } : {}) }
  if (e.art === 'verbinder') return { ...e, punkte: e.punkte.map(([x, y]) => drehePunkt(x, y, cx, cy, grad)) }
  if (e.art === 'abschnitt' || e.art === 'start') {
    // Abschnitte und Start-Knöpfe drehen sich nicht – ihre Mitte wandert mit
    const [mx, my] = [e.x + e.b / 2, e.y + e.h / 2]
    const [nx, ny] = drehePunkt(mx, my, cx, cy, grad)
    return { ...e, x: e.x + nx - mx, y: e.y + ny - my }
  }
  if (e.art === 'form' && !DREHBARE_FORMEN.includes(e.form)) {
    const [x1, y1] = drehePunkt(e.x1, e.y1, cx, cy, grad)
    const [x2, y2] = drehePunkt(e.x2, e.y2, cx, cy, grad)
    return { ...e, x1, y1, x2, y2, ...(e.bogen ? { bogen: drehePunkt(e.bogen[0], e.bogen[1], cx, cy, grad) } : {}) }
  }
  const winkel = normiereWinkel(drehungVon(e) + grad)
  const ohne: Record<string, unknown> = { ...e }
  delete ohne.drehung
  if (Math.abs(winkel) > 1e-9) ohne.drehung = winkel
  if (e.art === 'form') {
    const [mx, my] = formMitte(e)
    const [nx, ny] = drehePunkt(mx, my, cx, cy, grad)
    return { ...ohne, x1: e.x1 + nx - mx, y1: e.y1 + ny - my, x2: e.x2 + nx - mx, y2: e.y2 + ny - my } as T
  }
  const t = e as Kasten
  const [x, y] = drehePunkt(t.x, t.y, cx, cy, grad)
  return { ...ohne, x, y } as T
}

/** Umschließendes Rechteck [links, oben, rechts, unten] eines Elements, so wie es zu sehen ist, einschließlich Strichbreite */
export function rahmen(e: Element): [number, number, number, number] {
  if (e.art === 'verbinder') return verbinderRahmen(e)
  if (istKasten(e)) return drehungVon(e) ? huelle(sichtbareEcken(e)) : grundRahmen(e)
  if (e.art === 'form') {
    const r = e.staerke / 2
    const w = drehungVon(e)
    if (e.form === 'dreieck') return huelle(dreieckPunkte(e), r)
    if (istBlockform(e.form)) return huelle(blockUmriss(e), r)
    // Pfeil: die Spitzen ragen seitlich über die Linie hinaus
    if (e.form === 'pfeil' || e.bogen) return huelle(formStrecken(e).flatMap(([ax, ay, bx, by]): [number, number][] => [[ax, ay], [bx, by]]), r)
    if (w && e.form === 'rechteck') return huelle(rechteckEcken(e), r)
    if (w && e.form === 'ellipse') {
      const [mx, my] = formMitte(e)
      const [a, b] = [Math.abs(e.x2 - e.x1) / 2, Math.abs(e.y2 - e.y1) / 2]
      const [c, s] = [Math.cos(w * RAD), Math.sin(w * RAD)]
      const hx = Math.hypot(a * c, b * s)
      const hy = Math.hypot(a * s, b * c)
      return [mx - hx - r, my - hy - r, mx + hx + r, my + hy + r]
    }
    return [Math.min(e.x1, e.x2) - r, Math.min(e.y1, e.y2) - r, Math.max(e.x1, e.x2) + r, Math.max(e.y1, e.y2) + r]
  }
  const r = breite(e) / 2
  let [l, o, re, u] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, y] of e.punkte) {
    l = Math.min(l, x)
    o = Math.min(o, y)
    re = Math.max(re, x)
    u = Math.max(u, y)
  }
  return [l - r, o - r, re + r, u + r]
}

/** Gemeinsamer Rahmen mehrerer Elemente oder null, wenn es keine gibt */
export function gesamtRahmen(elemente: Element[]): [number, number, number, number] | null {
  if (!elemente.length) return null
  const alle = elemente.map(rahmen)
  return [Math.min(...alle.map((r) => r[0])), Math.min(...alle.map((r) => r[1])), Math.max(...alle.map((r) => r[2])), Math.max(...alle.map((r) => r[3]))]
}

function trifftForm(f: Form, qx: number, qy: number, r: number): boolean {
  const grenze = r + f.staerke / 2
  if (f.form === 'linie' || f.form === 'pfeil') {
    if (!f.bogen) return abstandZurStrecke(qx, qy, f.x1, f.y1, f.x2, f.y2) <= grenze
    return formStrecken(f).some(([ax, ay, bx, by]) => abstandZurStrecke(qx, qy, ax, ay, bx, by) <= grenze)
  }
  // Den Punkt in die ungedrehte Lage der Form zurückdrehen
  const [fx, fy] = formMitte(f)
  const [x, y] = drehePunkt(qx, qy, fx, fy, -drehungVon(f))
  if (f.form === 'dreieck') {
    const p = dreieckPunkte({ ...f, drehung: 0 })
    if (innenVoll(f) && imDreieck(x, y, p)) return true
    return [0, 1, 2].some((i) => abstandZurStrecke(x, y, p[i][0], p[i][1], p[(i + 1) % 3][0], p[(i + 1) % 3][1]) <= grenze)
  }
  if (istBlockform(f.form)) {
    const p = blockUmriss({ ...f, drehung: 0 })
    if (innenVoll(f) && imVieleckPunkte(x, y, p)) return true
    return p.some((a, i) => abstandZurStrecke(x, y, a[0], a[1], p[(i + 1) % p.length][0], p[(i + 1) % p.length][1]) <= grenze)
  }
  const [l, o, re, u] = [Math.min(f.x1, f.x2), Math.min(f.y1, f.y2), Math.max(f.x1, f.x2), Math.max(f.y1, f.y2)]
  if (f.form === 'rechteck') {
    // nur der Rand zählt – das Innere bleibt frei, damit man hineinschreiben und dort radieren kann
    const aussen = x >= l - grenze && x <= re + grenze && y >= o - grenze && y <= u + grenze
    const innen = x > l + grenze && x < re - grenze && y > o + grenze && y < u - grenze
    return aussen && (!innen || innenVoll(f)) // ausgefüllt oder mit Text: auch das Innere
  }
  // Ellipse: Abstand vom Rand näherungsweise über den normierten Radius
  const [mx, my, a, b] = [(l + re) / 2, (o + u) / 2, Math.max(1e-6, (re - l) / 2), Math.max(1e-6, (u - o) / 2)]
  const n = Math.hypot((x - mx) / a, (y - my) / b)
  return (innenVoll(f) && n <= 1) || Math.abs(n - 1) * Math.min(a, b) <= grenze
}

/** Liegt (x, y) im Inneren (oder auf dem Rand) einer Fläche – Rechteck, Ellipse, Dreieck –, egal ob sie ausgefüllt ist? Für das Füllwerkzeug. */
export function imInnern(f: Form, qx: number, qy: number): boolean {
  if (f.form === 'linie' || f.form === 'pfeil') return false
  const [fx, fy] = formMitte(f)
  const [x, y] = drehePunkt(qx, qy, fx, fy, -drehungVon(f))
  if (f.form === 'dreieck') return imDreieck(x, y, dreieckPunkte({ ...f, drehung: 0 }))
  if (istBlockform(f.form)) return imVieleckPunkte(x, y, blockUmriss({ ...f, drehung: 0 }))
  const [l, o, re, u] = [Math.min(f.x1, f.x2), Math.min(f.y1, f.y2), Math.max(f.x1, f.x2), Math.max(f.y1, f.y2)]
  if (f.form === 'rechteck') return x >= l && x <= re && y >= o && y <= u
  const [mx, my, a, b] = [(l + re) / 2, (o + u) / 2, Math.max(1e-6, (re - l) / 2), Math.max(1e-6, (u - o) / 2)]
  return Math.hypot((x - mx) / a, (y - my) / b) <= 1
}

/** Liegt (x, y) im Dreieck p? (Vorzeichen der drei Kreuzprodukte) */
function imDreieck(x: number, y: number, p: [number, number][]): boolean {
  const k = [0, 1, 2].map((i) => (p[(i + 1) % 3][0] - p[i][0]) * (y - p[i][1]) - (p[(i + 1) % 3][1] - p[i][1]) * (x - p[i][0]))
  return k.every((v) => v >= 0) || k.every((v) => v <= 0)
}

/** Berührt ein Kreis mit Mittelpunkt (x, y) und Radius r das Element? (Radierer und Auswahl) */
export function trifft(e: Element, x: number, y: number, r: number): boolean {
  if (e.art === 'strich') return trifftStrich(e, x, y, r)
  if (e.art === 'form') return trifftForm(e, x, y, r)
  if (e.art === 'verbinder') return trifftVerbinder(e, x, y, r)
  if (e.art === 'abschnitt') return trifftAbschnitt(e, x, y, r)
  const [px, py] = drehePunkt(x, y, e.x, e.y, -drehungVon(e))
  const [l, o, re, u] = grundRahmen(e)
  return px >= l - r && px <= re + r && py >= o - r && py <= u + r
}

/** Das oberste Element an dieser Stelle (zuletzt gezeichnete liegen oben) oder null */
export function oberstesBei(elemente: Element[], x: number, y: number, r: number): Element | null {
  for (let i = elemente.length - 1; i >= 0; i--) if (trifft(elemente[i], x, y, r)) return elemente[i]
  return null
}

/** Rechteck [links, oben, rechts, unten] */
export type Rechteck = [number, number, number, number]

/** Rechteck aus zwei beliebigen Ecken */
export const rechteckAus = (x1: number, y1: number, x2: number, y2: number): Rechteck => [Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)]

const imRechteck = (x: number, y: number, [l, o, r, u]: Rechteck) => x >= l && x <= r && y >= o && y <= u
const erweitert = ([l, o, r, u]: Rechteck, d: number): Rechteck => [l - d, o - d, r + d, u + d]

/** Berührt die Strecke a–b das Rechteck? (Abschneiden nach Liang und Barsky) */
export function streckeBeruehrt(ax: number, ay: number, bx: number, by: number, r: Rechteck): boolean {
  if (imRechteck(ax, ay, r) || imRechteck(bx, by, r)) return true
  const dx = bx - ax
  const dy = by - ay
  const p = [-dx, dx, -dy, dy]
  const q = [ax - r[0], r[2] - ax, ay - r[1], r[3] - ay]
  let t0 = 0
  let t1 = 1
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) {
      if (q[i] < 0) return false
      continue
    }
    const t = q[i] / p[i]
    if (p[i] < 0) t0 = Math.max(t0, t)
    else t1 = Math.min(t1, t)
    if (t0 > t1) return false
  }
  return true
}

/** Die sichtbaren Linien einer Form als Strecken [x1, y1, x2, y2] (die Ellipse als Vieleck) */
function formStrecken(f: Form): [number, number, number, number][] {
  const linie = (): [number, number, number, number][] => {
    if (!f.bogen) return [[f.x1, f.y1, f.x2, f.y2]]
    const p = bogenPunkte(f)
    return p.slice(1).map((q, i) => [p[i][0], p[i][1], q[0], q[1]])
  }
  if (f.form === 'linie') return linie()
  if (f.form === 'pfeil') {
    const [a, b] = pfeilspitze(f)
    const spitzen: [number, number, number, number][] = [[a[0], a[1], f.x2, f.y2], [b[0], b[1], f.x2, f.y2]]
    if (f.beidseitig) {
      const [c, d] = pfeilspitze(f, true)
      spitzen.push([c[0], c[1], f.x1, f.y1], [d[0], d[1], f.x1, f.y1])
    }
    return [...linie(), ...spitzen]
  }
  const ring = (p: [number, number][]) => p.map((a, i) => [...a, ...p[(i + 1) % p.length]] as [number, number, number, number])
  if (f.form === 'rechteck') return ring(rechteckEcken(f))
  if (f.form === 'dreieck') return ring(dreieckPunkte(f))
  if (istBlockform(f.form)) {
    const z = blockZusatzlinie(f)
    return [...ring(blockUmriss(f)), ...z.slice(1).map((q, i) => [z[i][0], z[i][1], q[0], q[1]] as [number, number, number, number])]
  }
  const [l, o, r, u] = rechteckAus(f.x1, f.y1, f.x2, f.y2)
  const [mx, my, a, b] = [(l + r) / 2, (o + u) / 2, (r - l) / 2, (u - o) / 2]
  const n = 32
  const w = drehungVon(f)
  return ring(Array.from({ length: n }, (_, i) => drehePunkt(mx + a * Math.cos((i / n) * 2 * Math.PI), my + b * Math.sin((i / n) * 2 * Math.PI), mx, my, w)))
}

/**
 * Punkte, an denen man ein Element erkennt – für das Lasso: bei Strichen ihre Punkte, bei Formen Enden und Mitten
 * der sichtbaren Linien, bei Text, Bild und Tabelle die vier Ecken und die Mitte.
 */
export function stichpunkte(e: Element): [number, number][] {
  if (istKasten(e)) {
    const ecken = sichtbareEcken(e)
    return [...ecken, [(ecken[0][0] + ecken[2][0]) / 2, (ecken[0][1] + ecken[2][1]) / 2]]
  }
  if (e.art === 'form') return formStrecken(e).flatMap(([ax, ay, bx, by]): [number, number][] => [[ax, ay], [(ax + bx) / 2, (ay + by) / 2], [bx, by]])
  if (e.art === 'verbinder') return verbinderPfad(e)
  return e.punkte.map((p): [number, number] => [p[0], p[1]])
}

/**
 * Berührt das Element das Rechteck (Auswahlrahmen)? Es muss nicht ganz darin liegen. Bei Strichen und Formen
 * zählt die sichtbare Linie – ein Rahmen im leeren Inneren eines Rechtecks berührt es nicht.
 */
export function beruehrtRechteck(e: Element, r: Rechteck): boolean {
  const [l, o, re, u] = rahmen(e)
  if (re < r[0] || l > r[2] || u < r[1] || o > r[3]) return false
  // Ein Abschnitt zählt nur, wenn er ganz im Rahmen liegt – sonst wählte jeder Rahmen um seinen Inhalt ihn mit
  if (e.art === 'abschnitt') return l >= r[0] && o >= r[1] && re <= r[2] && u <= r[3]
  if (e.art === 'verbinder') {
    const g = erweitert(r, e.staerke / 2)
    const p = verbinderPfad(e)
    return p.slice(1).some((q, i) => streckeBeruehrt(p[i][0], p[i][1], q[0], q[1], g))
  }
  if (istKasten(e)) {
    const w = drehungVon(e)
    if (!w) return true
    // Gedreht: eine Kante liegt im Rahmen – oder der Rahmen liegt ganz im Text bzw. Bild
    const ecken = sichtbareEcken(e)
    if (ecken.some((p, i) => streckeBeruehrt(p[0], p[1], ecken[(i + 1) % 4][0], ecken[(i + 1) % 4][1], r))) return true
    const [px, py] = drehePunkt(r[0], r[1], e.x, e.y, -w)
    const g = grundRahmen(e)
    return px >= g[0] && px <= g[2] && py >= g[1] && py <= g[3]
  }
  if (e.art === 'form') {
    const g = erweitert(r, e.staerke / 2)
    // Ausgefüllt: auch ein Rahmen ganz im Inneren berührt die Form
    if (innenVoll(e) && trifftForm(e, (r[0] + r[2]) / 2, (r[1] + r[3]) / 2, 0)) return true
    return formStrecken(e).some(([ax, ay, bx, by]) => streckeBeruehrt(ax, ay, bx, by, g))
  }
  const g = erweitert(r, breite(e) / 2)
  const p = e.punkte
  if (p.length === 1) return imRechteck(p[0][0], p[0][1], g)
  for (let i = 1; i < p.length; i++) if (streckeBeruehrt(p[i - 1][0], p[i - 1][1], p[i][0], p[i][1], g)) return true
  return false
}

const klemme = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x))

/**
 * Dasselbe Element, gestreckt um den festen Punkt (ax, ay): waagrecht um sx, senkrecht um sy.
 * mitStaerke: Strich- und Linienbreite wachsen mit (beim gleichmäßigen Vergrößern am Eckgriff).
 * Text und Bilder werden nur gleichmäßig verändert (sx gilt dann für beide Richtungen).
 */
export function skaliert<T extends Element>(e: T, ax: number, ay: number, sx: number, sy: number, mitStaerke: boolean): T {
  const x = (v: number) => ax + (v - ax) * sx
  const y = (v: number) => ay + (v - ay) * sy
  if (e.art === 'text') return { ...e, x: x(e.x), y: ay + (e.y - ay) * sx, groesse: klemme(e.groesse * sx, 6, 400) }
  if (e.art === 'bild') return { ...e, x: x(e.x), y: ay + (e.y - ay) * sx, b: e.b * sx, h: e.h * sx }
  if (e.art === 'start') {
    const f = klemme(e.b * sx, 20, 2000) / e.b // gleichmäßig, damit der Knopf quadratisch bleibt
    return { ...e, x: x(e.x), y: ay + (e.y - ay) * f, b: e.b * f, h: e.h * f }
  }
  if (e.art === 'zettel') return { ...e, x: x(e.x), y: ay + (e.y - ay) * sx, b: e.b * sx, h: e.h * sx, groesse: klemme(e.groesse * sx, 6, 400) }
  if (e.art === 'abschnitt') return { ...e, x: x(e.x), y: y(e.y), b: Math.max(1, e.b * sx), h: Math.max(1, e.h * sy) }
  if (e.art === 'tabelle') {
    const f = klemme(e.groesse * sx, 6, 400) / e.groesse // Schrift und Spalten wachsen gleich
    return { ...e, x: x(e.x), y: ay + (e.y - ay) * sx, groesse: e.groesse * f, spalten: e.spalten.map((b) => b * f) }
  }
  const staerke = mitStaerke ? klemme(e.staerke * sx, 0.5, 200) : e.staerke
  if (e.art === 'verbinder') return { ...e, staerke, punkte: e.punkte.map(([px, py]) => [x(px), y(py)]) }
  if (e.art === 'strich') return { ...e, staerke, punkte: e.punkte.map(([px, py, d]) => [x(px), y(py), d]), ...(e.loecher ? { loecher: e.loecher.map((l) => l.map(([px, py, d]): Punkt => [x(px), y(py), d])) } : {}) }
  // Text in einer Form wächst nur beim gleichmäßigen Vergrößern mit (sonst bleibt die Schrift, die Form bricht neu um)
  const text = mitStaerke && e.textGroesse ? { textGroesse: klemme(e.textGroesse * sx, 6, 400) } : {}
  return { ...e, staerke, ...text, x1: x(e.x1), y1: y(e.y1), x2: x(e.x2), y2: y(e.y2), ...(e.bogen ? { bogen: [x(e.bogen[0]), y(e.bogen[1])] } : {}) }
}

/** Dasselbe Element (gleiche Kennung), um dx/dy verschoben */
export function verschoben<T extends Element>(e: T, dx: number, dy: number): T {
  if (e.art === 'strich') return { ...e, punkte: e.punkte.map(([x, y, d]) => [x + dx, y + dy, d]), ...(e.loecher ? { loecher: e.loecher.map((l) => l.map(([x, y, d]): Punkt => [x + dx, y + dy, d])) } : {}) }
  if (istKasten(e)) return { ...e, x: e.x + dx, y: e.y + dy }
  if (e.art === 'verbinder') return { ...e, punkte: e.punkte.map(([x, y]) => [x + dx, y + dy]) }
  return { ...e, x1: e.x1 + dx, y1: e.y1 + dy, x2: e.x2 + dx, y2: e.y2 + dy, ...(e.bogen ? { bogen: [e.bogen[0] + dx, e.bogen[1] + dy] } : {}) }
}

/** Die zwei Endpunkte der Pfeilspitze am Ende (x2, y2) – oder am Anfang (x1, y1) bei Pfeilen in beide Richtungen */
export function pfeilspitze(f: Form, amAnfang = false): [[number, number], [number, number]] {
  const [vx, vy, sx, sy] = amAnfang ? [f.x2, f.y2, f.x1, f.y1] : [f.x1, f.y1, f.x2, f.y2]
  // Gebogen: die Spitze folgt der Kurve an ihrem Ende (Richtung vom Kontrollpunkt aus)
  const [rx, ry] = f.bogen ? kontrollpunkt(f) : [vx, vy]
  const winkel = Math.atan2(sy - ry, sx - rx)
  // Mit zwei Spitzen darf jede nur knapp die halbe Länge einnehmen
  const laenge = Math.min(Math.hypot(sx - vx, sy - vy) * (f.beidseitig ? 0.4 : 0.6), 10 + f.staerke * 3)
  const ecke = (w: number): [number, number] => [sx - laenge * Math.cos(winkel + w), sy - laenge * Math.sin(winkel + w)]
  return [ecke(0.45), ecke(-0.45)]
}

// ---------- Gebogene Linien und Pfeile ----------

/** Kontrollpunkt der quadratischen Kurve, die durch Anfang, bogen (in der Mitte) und Ende geht */
export function kontrollpunkt(f: Form): [number, number] {
  if (!f.bogen) return [(f.x1 + f.x2) / 2, (f.y1 + f.y2) / 2]
  return [2 * f.bogen[0] - (f.x1 + f.x2) / 2, 2 * f.bogen[1] - (f.y1 + f.y2) / 2]
}

/** Punkte entlang der gebogenen Linie (Anfang und Ende eingeschlossen) */
export function bogenPunkte(f: Form, n = 24): [number, number][] {
  const [cx, cy] = kontrollpunkt(f)
  return Array.from({ length: n + 1 }, (_, i): [number, number] => {
    const t = i / n
    const [a, b, c] = [(1 - t) * (1 - t), 2 * t * (1 - t), t * t]
    return [a * f.x1 + b * cx + c * f.x2, a * f.y1 + b * cy + c * f.y2]
  })
}

/** Wo der Griff zum Biegen sitzt: in der Mitte der Linie bzw. der Kurve */
export const biegeGriff = (f: Form): [number, number] => f.bogen ?? [(f.x1 + f.x2) / 2, (f.y1 + f.y2) / 2]

/** Abstand (Tafel-Einheiten), unter dem eine fast gerade Linie wieder ganz gerade wird */
export const GERADE_FANG = 6

/** Dieselbe Linie bzw. derselbe Pfeil, so gebogen, dass die Mitte bei (x, y) liegt – nahe an der Geraden: gerade */
export function gebogen(f: Form, x: number, y: number, fang = GERADE_FANG): Form {
  const ohne: Form = { ...f }
  delete ohne.bogen
  if (abstandZurStrecke(x, y, f.x1, f.y1, f.x2, f.y2) <= fang) return ohne
  return { ...ohne, bogen: [x, y] }
}

/** Linien und Pfeile rasten beim Zeichnen auf Vielfache von 15° ein, wenn sie höchstens 3° daneben liegen */
export const WINKEL_RASTER = 15
export const WINKEL_FANG = 3

/**
 * Endpunkt einer Linie von (x1, y1) nach (x2, y2) mit eingerasteter Richtung: liegt sie nahe an einem Vielfachen
 * von 15°, zeigt sie genau dorthin (die Länge bleibt). immer (Umschalttaste): immer auf das nächste Vielfache.
 */
export function rasteRichtung(x1: number, y1: number, x2: number, y2: number, immer = false): [number, number] {
  const d = Math.hypot(x2 - x1, y2 - y1)
  if (d < 1e-9) return [x2, y2]
  const w = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI
  const ziel = Math.round(w / WINKEL_RASTER) * WINKEL_RASTER
  if (!immer && Math.abs(w - ziel) > WINKEL_FANG) return [x2, y2]
  const r = (ziel * Math.PI) / 180
  return [x1 + d * Math.cos(r), y1 + d * Math.sin(r)]
}

/** Richtung einer Linie in ganzen Grad wie im Mathematikunterricht: 0° nach rechts, gegen den Uhrzeigersinn bis 359° */
export const richtungsWinkel = (x1: number, y1: number, x2: number, y2: number): number => {
  const w = Math.round((-Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI)
  return ((w % 360) + 360) % 360
}

/** Strichmuster für gestrichelte und gepunktete Formen (für setLineDash, mit runden Enden gezeichnet) – leer: durchgezogen */
export function strichmuster(f: { staerke: number; linie?: Form['linie'] }): number[] {
  const s = f.staerke
  if (f.linie === 'gestrichelt') return [Math.max(6, s * 3), Math.max(6, s * 2) + s]
  if (f.linie === 'gepunktet') return [0.001, Math.max(5, s * 1.2) + s]
  return []
}

// ---------- Verbinder und Abschnitte (Whiteboard, seit Version 14) ----------

/** Der sichtbare Weg eines Verbinders als Punktfolge: eckig die Knicke, gebogen als Kurve durch die Mitte, sonst gerade */
export function verbinderPfad(v: Verbinder): [number, number][] {
  if (v.eckig || v.punkte.length !== 3) return v.punkte
  const [a, m, b] = v.punkte
  const k: [number, number] = [2 * m[0] - (a[0] + b[0]) / 2, 2 * m[1] - (a[1] + b[1]) / 2]
  const n = 24
  return Array.from({ length: n + 1 }, (_, i): [number, number] => {
    const t = i / n
    const [p, q, r] = [(1 - t) * (1 - t), 2 * t * (1 - t), t * t]
    return [p * a[0] + q * k[0] + r * b[0], p * a[1] + q * k[1] + r * b[1]]
  })
}

/** Länge der Pfeilspitze eines Verbinders */
const spitzenLaenge = (v: Verbinder) => 10 + v.staerke * 3

/** Pfeilspitzen eines Verbinders: je Spitze die Spitze selbst und ihre zwei hinteren Ecken */
export function verbinderSpitzen(v: Verbinder): [number, number][][] {
  const p = verbinderPfad(v)
  const spitze = (s: [number, number], vor: [number, number]): [number, number][] => {
    const w = Math.atan2(s[1] - vor[1], s[0] - vor[0])
    const l = Math.min(spitzenLaenge(v), Math.hypot(s[0] - vor[0], s[1] - vor[1]) * 0.9 + 4)
    const ecke = (d: number): [number, number] => [s[0] - l * Math.cos(w + d), s[1] - l * Math.sin(w + d)]
    return [s, ecke(0.45), ecke(-0.45)]
  }
  const n = p.length
  const ende = spitze(p[n - 1], p[n - 2])
  const anfang = spitze(p[0], p[1])
  if (v.spitzen === 'keine') return []
  return v.spitzen === 'beide' ? [anfang, ende] : [ende]
}

/** Mitte des Weges (nach Länge): dort stehen Beschriftung und Biegegriff */
export const verbinderMitte = (v: Verbinder): [number, number] => mitteMitRichtung(v).punkt

/** Mitte des Weges und die Richtung (Einheitsvektor) des Stücks, auf dem sie liegt */
function mitteMitRichtung(v: Verbinder): { punkt: [number, number]; richtung: [number, number] } {
  const p = verbinderPfad(v)
  const laengen = p.slice(1).map((q, i) => Math.hypot(q[0] - p[i][0], q[1] - p[i][1]))
  let rest = laengen.reduce((a, b) => a + b, 0) / 2
  for (let i = 0; i < laengen.length; i++) {
    if (rest <= laengen[i] && laengen[i] > 0) {
      const t = rest / laengen[i]
      const [dx, dy] = [(p[i + 1][0] - p[i][0]) / laengen[i], (p[i + 1][1] - p[i][1]) / laengen[i]]
      return { punkt: [p[i][0] + (p[i + 1][0] - p[i][0]) * t, p[i][1] + (p[i + 1][1] - p[i][1]) * t], richtung: [dx, dy] }
    }
    rest -= laengen[i]
  }
  return { punkt: p[0], richtung: [1, 0] }
}

/** Schriftgröße der Beschriftung eines Verbinders (Standard) */
export const BESCHRIFTUNG_GROESSE = 22
export const beschriftungsGroesse = (v: Verbinder): number => v.textGroesse ?? BESCHRIFTUNG_GROESSE

/**
 * Mitte eines Kastens (Breite b, Höhe h) für die Beschriftung: neben der Linie, nicht darauf – über einer waagrechten,
 * rechts neben einer senkrechten Linie, schräg dazwischen.
 */
export function beschriftungsMitte(v: Verbinder, b: number, h: number): [number, number] {
  const { punkt: [mx, my], richtung: [dx, dy] } = mitteMitRichtung(v)
  // Quer zur Linie, nach oben (bei fast senkrechter Linie nach rechts)
  let [nx, ny] = [dy, -dx]
  if (ny > 0 || (Math.abs(ny) < 0.2 && nx < 0)) [nx, ny] = [-nx, -ny]
  const d = Math.abs(nx) * (b / 2) + Math.abs(ny) * (h / 2) + v.staerke / 2 + 4
  return [mx + nx * d, my + ny * d]
}

/** Ungefähre Fläche der Beschriftung (für Treffer, Rahmen und Zeichnen) */
export function beschriftungsRahmen(v: Verbinder): Rechteck | null {
  if (!v.beschriftung) return null
  const g = beschriftungsGroesse(v)
  const zeilen = v.beschriftung.split('\n')
  const b = Math.max(...zeilen.map((z) => z.length)) * g * 0.55 + 12
  const h = zeilen.length * g * ZEILENHOEHE + 4
  const [mx, my] = beschriftungsMitte(v, b, h)
  return [mx - b / 2, my - h / 2, mx + b / 2, my + h / 2]
}

function verbinderRahmen(v: Verbinder): Rechteck {
  const punkte = [...verbinderPfad(v), ...verbinderSpitzen(v).flat()]
  const [l, o, r, u] = huelle(punkte, v.staerke / 2)
  const b = beschriftungsRahmen(v)
  return b ? [Math.min(l, b[0]), Math.min(o, b[1]), Math.max(r, b[2]), Math.max(u, b[3])] : [l, o, r, u]
}

function trifftVerbinder(v: Verbinder, x: number, y: number, r: number): boolean {
  const grenze = r + v.staerke / 2
  const p = verbinderPfad(v)
  if (p.slice(1).some((q, i) => abstandZurStrecke(x, y, p[i][0], p[i][1], q[0], q[1]) <= grenze)) return true
  const b = beschriftungsRahmen(v)
  return !!b && imRechteck(x, y, b)
}

/**
 * Umriss eines Elements als Vieleck, so wie es zu sehen ist (Ellipse mit 32 Ecken) – für die Enden der Verbinder.
 * Striche, Linien, Pfeile und Verbinder haben keinen: null.
 */
export function umriss(e: Element): [number, number][] | null {
  if (istKasten(e)) return sichtbareEcken(e)
  if (e.art !== 'form' || e.form === 'linie' || e.form === 'pfeil') return null
  if (e.form === 'rechteck') return rechteckEcken(e)
  if (e.form === 'dreieck') return dreieckPunkte(e)
  if (istBlockform(e.form)) return blockUmriss(e)
  const [l, o, r, u] = rechteckAus(e.x1, e.y1, e.x2, e.y2)
  const [mx, my, a, b] = [(l + r) / 2, (o + u) / 2, (r - l) / 2, (u - o) / 2]
  const n = 32
  return Array.from({ length: n }, (_, i) => drehePunkt(mx + a * Math.cos((i / n) * 2 * Math.PI), my + b * Math.sin((i / n) * 2 * Math.PI), mx, my, drehungVon(e)))
}

/** Liegt (x, y) im Umriss des Elements? */
export const imUmriss = (e: Element, x: number, y: number): boolean => {
  const p = umriss(e)
  return !!p && imVieleckPunkte(x, y, p)
}

/** Mindesthöhe der Titelleiste eines Abschnitts und Standardgröße seines Titels */
export const ABSCHNITT_KOPF = 44
export const ABSCHNITT_TITEL = 24
export const titelGroesse = (a: Abschnitt): number => a.titelGroesse ?? ABSCHNITT_TITEL
/** Höhe der Titelleiste: wächst mit der Schrift des Titels */
export const abschnittKopf = (a: Abschnitt): number => Math.max(ABSCHNITT_KOPF, Math.round(titelGroesse(a) * 1.8))

/** Ein Abschnitt wird nur an Rand und Titelleiste getroffen – in seinem Inneren liegt, was zu ihm gehört */
function trifftAbschnitt(a: Abschnitt, x: number, y: number, r: number): boolean {
  const g = r + 3
  const aussen = x >= a.x - g && x <= a.x + a.b + g && y >= a.y - g && y <= a.y + a.h + g
  if (!aussen) return false
  if (y <= a.y + Math.min(abschnittKopf(a), a.h)) return true
  return x <= a.x + g || x >= a.x + a.b - g || y >= a.y + a.h - g
}

// ---------- Seitenmaß für den PDF-Export ----------

/** A4 quer bei 96 Punkten pro Zoll – so groß ist eine Seite mindestens, wenn sie keinen Hintergrund hat */
export const A4_QUER: [number, number] = [1123, 794]
const SEITENRAND = 24

/**
 * Der Ausschnitt [links, oben, Breite, Höhe], der beim Export zu einer PDF-Seite wird:
 * mit Hintergrund genau dessen Fläche (plus was darüber hinausragt), sonst mindestens A4 quer ab (0, 0)
 * und alles Gezeichnete mit etwas Rand. Mit Blatt (Tafel mit festem Format) genau das Blatt – was darüber
 * hinausragt, ist auch auf der Tafel nicht zu sehen.
 */
export function seitenMass(s: Seite, blatt?: [number, number] | null): [number, number, number, number] {
  if (blatt) return [0, 0, Math.round(blatt[0]), Math.round(blatt[1])]
  const inhalt = gesamtRahmen(s.elemente)
  const basis: [number, number, number, number] = s.hintergrund ? [0, 0, ...hintergrundMass(s.hintergrund)] : [0, 0, A4_QUER[0], A4_QUER[1]]
  if (!inhalt) return [basis[0], basis[1], basis[2] - basis[0], basis[3] - basis[1]]
  const l = Math.min(basis[0], inhalt[0] - SEITENRAND)
  const o = Math.min(basis[1], inhalt[1] - SEITENRAND)
  const r = Math.max(basis[2], inhalt[2] + SEITENRAND)
  const u = Math.max(basis[3], inhalt[3] + SEITENRAND)
  return [Math.floor(l), Math.floor(o), Math.ceil(r - l), Math.ceil(u - o)]
}

/** Größe (Breite, Höhe), in der ein neues Bild auf die Tafel kommt: höchstens maxB breit bzw. maxH hoch, nie vergrößert */
export function einpassen(b: number, h: number, maxB: number, maxH: number): [number, number] {
  const f = Math.min(1, maxB / b, maxH / h)
  return [Math.round(b * f), Math.round(h * f)]
}
