// Verbinder und Abschnitte (Whiteboard, Etappe W2): Verlauf zwischen zwei Elementen berechnen, nach jeder Änderung
// nachziehen, Plus-Griffe zum Weiterbauen, Inhalt eines Abschnitts. Reine Funktionen ohne Browser.
import { rahmen, umriss, imUmriss, trifft, verbinderMitte } from './geometrie.ts'
import { istBlockform, neueId, type Abschnitt, type Element, type Form, type Linienart, type Spitzen, type Verbinder, type Zettel } from './modell.ts'

/** Kann ein Verbinder an diesem Element hängen? Blöcke (geschlossene Formen), Zettel, Text, Bild und Tabelle */
export const kannVerbinden = (e: Element): boolean =>
  e.art === 'zettel' || e.art === 'text' || e.art === 'bild' || e.art === 'tabelle' || e.art === 'start' || (e.art === 'form' && e.form !== 'linie' && e.form !== 'pfeil')

/** Das oberste Element, an dem ein Verbinder hier hängen kann (auch im leeren Inneren einer Form) */
export function endeBei(elemente: Element[], x: number, y: number, r: number): Element | null {
  for (let i = elemente.length - 1; i >= 0; i--) {
    const e = elemente[i]
    if (kannVerbinden(e) && (trifft(e, x, y, r) || imUmriss(e, x, y))) return e
  }
  return null
}

const mitte = (e: Element): [number, number] => {
  const [l, o, r, u] = rahmen(e)
  return [(l + r) / 2, (o + u) / 2]
}

const r2 = (n: number) => Math.round(n * 100) / 100

/**
 * Wo verlässt die Strecke von der Mitte c zum Ziel t den Umriss? (der Schnitt am weitesten zum Ziel hin)
 * Liegt das Ziel im Umriss oder gibt es keinen, bleibt es bei c.
 */
function austritt(e: Element, c: [number, number], t: [number, number]): [number, number] {
  const p = umriss(e)
  if (!p) return c
  let best = -1
  const [dx, dy] = [t[0] - c[0], t[1] - c[1]]
  for (let i = 0; i < p.length; i++) {
    const [a, b] = [p[i], p[(i + 1) % p.length]]
    const [ex, ey] = [b[0] - a[0], b[1] - a[1]]
    const nenner = dx * ey - dy * ex
    if (Math.abs(nenner) < 1e-12) continue
    const s = ((a[0] - c[0]) * ey - (a[1] - c[1]) * ex) / nenner // entlang c→t
    const u = ((a[0] - c[0]) * dy - (a[1] - c[1]) * dx) / nenner // entlang der Kante
    if (s >= 0 && s <= 1 && u >= 0 && u <= 1 && s > best) best = s
  }
  return best < 0 ? c : [c[0] + dx * best, c[1] + dy * best]
}

/** Rechtwinkliger Weg: aus der Seite von a, die zu b zeigt, in die Seite von b, die zu a zeigt */
function eckigerWeg(a: Element, b: Element): [number, number][] {
  const [al, ao, ar, au] = rahmen(a)
  const [bl, bo, br, bu] = rahmen(b)
  const [ax, ay] = mitte(a)
  const [bx, by] = mitte(b)
  const waagrecht = Math.abs(bx - ax) >= Math.abs(by - ay)
  if (waagrecht) {
    const rechts = bx >= ax
    const sx = rechts ? ar : al
    const ex = rechts ? bl : br
    if (rechts ? sx < ex : sx > ex) {
      if (Math.abs(ay - by) < 0.5) return [[sx, ay], [ex, ay]]
      const mx = (sx + ex) / 2
      return [[sx, ay], [mx, ay], [mx, by], [ex, by]]
    }
    // Überlappen sich die Spalten, geht es waagrecht hinaus und von oben oder unten hinein
    return [[sx, ay], [bx, ay], [bx, by >= ay ? bo : bu]]
  }
  const unten = by >= ay
  const sy = unten ? au : ao
  const ey = unten ? bo : bu
  if (unten ? sy < ey : sy > ey) {
    if (Math.abs(ax - bx) < 0.5) return [[ax, sy], [ax, ey]]
    const my = (sy + ey) / 2
    return [[ax, sy], [ax, my], [bx, my], [bx, ey]]
  }
  return [[ax, sy], [ax, by], [bx >= ax ? bl : br, by]]
}

/** Der Verlauf eines Verbinders zwischen den Elementen a (von) und b (nach) */
export function weg(v: Pick<Verbinder, 'eckig' | 'biegung'>, a: Element, b: Element): [number, number][] {
  const rund = (p: [number, number][]) => p.map(([x, y]): [number, number] => [r2(x), r2(y)])
  if (v.eckig) return rund(eckigerWeg(a, b))
  const ca = mitte(a)
  const cb = mitte(b)
  if (!v.biegung) return rund([austritt(a, ca, cb), austritt(b, cb, ca)])
  // Gebogen: die Kurvenmitte liegt quer zur Richtung neben der Mitte zwischen beiden
  const [dx, dy] = [cb[0] - ca[0], cb[1] - ca[1]]
  const l = Math.hypot(dx, dy) || 1
  const m: [number, number] = [(ca[0] + cb[0]) / 2 - (dy / l) * v.biegung, (ca[1] + cb[1]) / 2 + (dx / l) * v.biegung]
  return rund([austritt(a, ca, m), m, austritt(b, cb, m)])
}

const gleicherWeg = (p: [number, number][], q: [number, number][]) => p.length === q.length && p.every((a, i) => Math.abs(a[0] - q[i][0]) < 0.01 && Math.abs(a[1] - q[i][1]) < 0.01)

/** Derselbe Verbinder mit neu berechnetem Verlauf (unverändert, wenn er schon stimmt) */
export function mitWeg(v: Verbinder, a: Element, b: Element): Verbinder {
  const punkte = weg(v, a, b)
  return gleicherWeg(punkte, v.punkte) ? v : { ...v, punkte }
}

/**
 * Bringt die Elemente einer Seite in Ordnung, nachdem sich etwas geändert hat: Verbinder laufen ihren Enden nach,
 * Verbinder ohne Enden fallen weg, Abschnitte liegen hinten. Ändert sich nichts, kommt dieselbe Liste zurück.
 */
export function nachziehen(elemente: Element[]): Element[] {
  let verbinder = false
  let ordnung = true
  let anderes = false
  for (const e of elemente) {
    if (e.art === 'verbinder') verbinder = true
    if (e.art === 'abschnitt' && anderes) ordnung = false
    if (e.art !== 'abschnitt') anderes = true
  }
  if (!verbinder && ordnung) return elemente
  const nachId = new Map(elemente.map((e) => [e.id, e]))
  let geaendert = false
  const neu: Element[] = []
  for (const e of elemente) {
    if (e.art !== 'verbinder') {
      neu.push(e)
      continue
    }
    const a = nachId.get(e.von)
    const b = nachId.get(e.nach)
    if (!a || !b || !kannVerbinden(a) || !kannVerbinden(b)) {
      geaendert = true
      continue
    }
    const m = mitWeg(e, a, b)
    if (m !== e) geaendert = true
    neu.push(m)
  }
  if (!geaendert && ordnung) return elemente
  return ordnung ? neu : [...neu.filter((e) => e.art === 'abschnitt'), ...neu.filter((e) => e.art !== 'abschnitt')]
}

/** Kennungen der Verbinder, die an einem der Elemente hängen */
export function verbinderAn(elemente: Element[], ids: Iterable<string>): string[] {
  const menge = new Set(ids)
  return elemente.filter((e) => e.art === 'verbinder' && (menge.has(e.von) || menge.has(e.nach))).map((e) => e.id)
}

/**
 * Vorschau beim Verschieben, Drehen, Strecken: die Verbinder, die an den bewegten Elementen hängen, mit dem Verlauf
 * zu ihrer neuen Lage (ohne die, die selbst mitbewegt werden).
 */
export function mitlaufende(elemente: Element[], bewegt: Element[]): Verbinder[] {
  const neu = new Map(bewegt.map((e) => [e.id, e]))
  const alt = new Map(elemente.map((e) => [e.id, e]))
  return elemente.flatMap((e): Verbinder[] => {
    if (e.art !== 'verbinder' || neu.has(e.id) || (!neu.has(e.von) && !neu.has(e.nach))) return []
    const a = neu.get(e.von) ?? alt.get(e.von)
    const b = neu.get(e.nach) ?? alt.get(e.nach)
    return a && b ? [mitWeg(e, a, b)] : []
  })
}

/** Aussehen eines neuen Verbinders */
export type VerbinderStil = { farbe: string; staerke: number; linie?: Exclude<Linienart, 'voll'>; spitzen?: Exclude<Spitzen, 'ende'>; eckig?: true }

/** Neuer Verbinder von a nach b mit fertigem Verlauf */
export function neuerVerbinder(a: Element, b: Element, stil: VerbinderStil): Verbinder {
  const v: Verbinder = { art: 'verbinder', id: neueId(), von: a.id, nach: b.id, punkte: [], farbe: stil.farbe, staerke: stil.staerke }
  if (stil.linie) v.linie = stil.linie
  if (stil.spitzen) v.spitzen = stil.spitzen
  if (stil.eckig) v.eckig = true
  return { ...v, punkte: weg(v, a, b) }
}

/** Stil eines Verbinders aus einer gezogenen Linie oder einem Pfeil */
export const stilAusForm = (f: Form): VerbinderStil => ({
  farbe: f.farbe,
  staerke: f.staerke,
  ...(f.linie ? { linie: f.linie } : {}),
  ...(f.form === 'linie' ? { spitzen: 'keine' as const } : f.beidseitig ? { spitzen: 'beide' as const } : {}),
})

/** Abstand (Tafel-Einheiten), unter dem ein gebogener Verbinder wieder gerade wird */
export const GERADE_FANG = 6

/** Biegung so, dass die Kurvenmitte bei (x, y) liegt (quer zur Richtung von a nach b) – nahe an der Geraden: gerade */
export function biegungZu(a: Element, b: Element, x: number, y: number, fang = GERADE_FANG): number | undefined {
  const ca = mitte(a)
  const cb = mitte(b)
  const [dx, dy] = [cb[0] - ca[0], cb[1] - ca[1]]
  const l = Math.hypot(dx, dy) || 1
  const d = ((x - (ca[0] + cb[0]) / 2) * -dy + (y - (ca[1] + cb[1]) / 2) * dx) / l
  return Math.abs(d) <= fang ? undefined : r2(d)
}

/** Wo der Griff zum Biegen eines Verbinders sitzt */
export const verbinderGriff = (v: Verbinder): [number, number] => verbinderMitte(v)

// ---------- Plus-Griffe: aus einem Block weiterbauen ----------

export type Richtung = 'oben' | 'rechts' | 'unten' | 'links'
export const RICHTUNGEN: readonly Richtung[] = ['oben', 'rechts', 'unten', 'links']

/** Kann an diesem Element weitergebaut werden? (Blöcke und Zettel) */
export const istBlock = (e: Element): e is Form | Zettel => e.art === 'zettel' || (e.art === 'form' && e.form !== 'linie' && e.form !== 'pfeil')

/**
 * Bekommt dieser Block Plus-Griffe? Zettel und Whiteboard-Blöcke (Blockformen, Formen mit Text oder heller bzw.
 * voller Füllung) – ein leerer Umriss (z. B. ein Rechteck in Mathe) bleibt ohne, damit nichts im Weg ist.
 */
export const zeigtPlus = (e: Element): e is Form | Zettel =>
  e.art === 'zettel' || (e.art === 'form' && istBlock(e) && (istBlockform(e.form) || !!e.text || !!e.hell || !!e.gefuellt))

/** Abstand der Plus-Griffe vom Auswahlrahmen in Bildschirm-Pixeln (oben über dem Drehgriff) */
export const PLUS_ABSTAND = 60
export const PLUS_ABSTAND_OBEN = 104

/** Die vier Plus-Griffe neben dem Auswahlrahmen r (Tafel-Koordinaten) – außerhalb der Trefferflächen der anderen Griffe */
export function plusGriffe(r: [number, number, number, number], zoom: number): { richtung: Richtung; x: number; y: number }[] {
  const d = PLUS_ABSTAND / zoom
  const [l, o, re, u] = r
  const [mx, my] = [(l + re) / 2, (o + u) / 2]
  return [
    { richtung: 'oben', x: mx, y: o - PLUS_ABSTAND_OBEN / zoom },
    { richtung: 'rechts', x: re + d, y: my },
    { richtung: 'unten', x: mx, y: u + d },
    { richtung: 'links', x: l - d, y: my },
  ]
}

/** Lücke zwischen einem Block und dem neuen daneben */
export const BLOCK_LUECKE = 160

/**
 * Ein gleicher Block ohne Text (neue Kennung): mit der Mitte bei (x, y) – oder, ohne Ziel, in der Richtung neben
 * dem alten mit einer Lücke von BLOCK_LUECKE.
 */
export function gleicherBlock(e: Form | Zettel, richtung: Richtung, ziel?: [number, number]): Form | Zettel {
  const [l, o, r, u] = rahmen(e)
  const [b, h] = [r - l, u - o]
  const [mx, my] = [(l + r) / 2, (o + u) / 2]
  const [zx, zy] = ziel ?? (richtung === 'oben' ? [mx, my - h - BLOCK_LUECKE] : richtung === 'unten' ? [mx, my + h + BLOCK_LUECKE] : richtung === 'links' ? [mx - b - BLOCK_LUECKE, my] : [mx + b + BLOCK_LUECKE, my])
  const [dx, dy] = [zx - mx, zy - my]
  if (e.art === 'zettel') return { ...e, id: neueId(), x: e.x + dx, y: e.y + dy, text: '' }
  const f: Form = { ...e, id: neueId(), x1: e.x1 + dx, y1: e.y1 + dy, x2: e.x2 + dx, y2: e.y2 + dy }
  delete f.text
  delete f.textGroesse
  delete f.gruppe
  return f
}

// ---------- Abschnitte ----------

/** Größe eines Abschnitts, der mit einem Tipp (ohne Ziehen) angelegt wird */
export const ABSCHNITT_MASS: [number, number] = [640, 420]

/** Neuer Abschnitt im Rechteck [l, o, r, u] */
export const neuerAbschnitt = ([l, o, r, u]: [number, number, number, number], farbe: string, titel = ''): Abschnitt => ({ art: 'abschnitt', id: neueId(), x: l, y: o, b: Math.max(1, r - l), h: Math.max(1, u - o), titel, farbe })

/**
 * Was zu den Abschnitten gehört: Elemente (keine Abschnitte, keine Verbinder), deren Mitte darin liegt. Die
 * Zugehörigkeit wird nicht gespeichert, sondern beim Anfassen aus der Lage bestimmt.
 */
export function abschnittInhalt(elemente: Element[], abschnitte: Abschnitt[]): Element[] {
  if (!abschnitte.length) return []
  return elemente.filter((e) => {
    if (e.art === 'abschnitt' || e.art === 'verbinder') return false
    const [x, y] = mitte(e)
    return abschnitte.some((a) => x >= a.x && x <= a.x + a.b && y >= a.y && y <= a.y + a.h)
  })
}
