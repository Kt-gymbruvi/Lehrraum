// Mindmap (SPEC-maps, Etappe K1): Baum aus vorhandenen Elementen lesen, Knoten anlegen, automatisch ordnen,
// Äste zu- und aufklappen. Reine Funktionen ohne Browser.
//
// Eine Mindmap besteht aus gewöhnlichen Elementen: Der Kern ist eine geschlossene Form mit `map: 'kern'`, jeder
// Knoten eine geschlossene Form, jeder Ast ein Verbinder von Eltern (`von`) zu Kind (`nach`). Der Baum folgt den
// Verbindern vom Kern aus; was zweimal erreicht wird, zählt nur beim ersten Mal (so bleibt es ein Baum).
import type { Befehl } from './befehle.ts'
import { anwenden, entfernenBefehl } from './befehle.ts'
import { geschaetzt, mitFormText, type Messung } from './bloecke.ts'
import { istFuellbar, neueId, MAX_BLOCKTEXT, type Element, type Form, type Verbinder } from './modell.ts'
import { neuerVerbinder, verbinderAn } from './verbinder.ts'

/** Farbe des Kerns (Dunkelgrün, Hauptfarbe der Plattform) */
export const KERN_FARBE = '#1b6b43'
/** Farben der Hauptäste der Reihe nach (ohne das Grün des Kerns, ohne Schwarz) */
export const ASTFARBEN = ['#1d4fc4', '#e68a00', '#c62828', '#6a1b9a', '#00838f', '#ad1457', '#0b1f4d', '#6d4c41'] as const
export const KERN_SCHRIFT = 32
export const KNOTEN_SCHRIFT = 24
export const MAX_THEMA = 80
/** Grundmaß von Kern und Knoten (Pille); der Text macht sie breiter und höher */
const KERN_MASS: [number, number] = [240, 88]
const KNOTEN_MASS: [number, number] = [180, 60]
const KERN_BREITE: [number, number] = [180, 400]
const KNOTEN_BREITE: [number, number] = [110, 300]
/** Abstände beim Ordnen: waagrecht zwischen Ebenen, senkrecht zwischen Geschwistern, vom Kern zu den Hauptästen */
export const ABSTAND_X = 44
export const ABSTAND_Y = 16
export const ABSTAND_KERN = 64

export type Seite = 1 | -1
export type Baum = {
  kern: Form
  /** Kennung → Knoten (mit dem Kern) */
  knoten: Map<string, Form>
  /** Kind → Eltern */
  eltern: Map<string, string>
  /** Eltern → Kinder in der Reihenfolge der Verbinder */
  kinder: Map<string, string[]>
  /** Kind → Verbinder vom Eltern */
  kante: Map<string, Verbinder>
  /** Kennung → Tiefe (Kern 0) */
  tiefe: Map<string, number>
}

const mitte = (f: Form): [number, number] => [(f.x1 + f.x2) / 2, (f.y1 + f.y2) / 2]
const breite = (f: Form) => Math.abs(f.x2 - f.x1)
const hoehe = (f: Form) => Math.abs(f.y2 - f.y1)
const r2 = (n: number) => Math.round(n * 100) / 100

export const istKern = (e: Element): boolean => e.art === 'form' && e.map === 'kern'

/** Den Baum ab einem Kern aus den Verbindern lesen (Breite zuerst) */
export function baumAb(elemente: Element[], kern: Form): Baum {
  const nachId = new Map(elemente.map((e) => [e.id, e]))
  const aus = new Map<string, Verbinder[]>()
  for (const e of elemente) if (e.art === 'verbinder') aus.set(e.von, [...(aus.get(e.von) ?? []), e])
  const b: Baum = { kern, knoten: new Map([[kern.id, kern]]), eltern: new Map(), kinder: new Map(), kante: new Map(), tiefe: new Map([[kern.id, 0]]) }
  const schlange = [kern.id]
  while (schlange.length) {
    const id = schlange.shift()!
    const liste: string[] = []
    for (const v of aus.get(id) ?? []) {
      const k = nachId.get(v.nach)
      if (!k || !istFuellbar(k) || k.map === 'kern' || b.knoten.has(k.id)) continue
      b.knoten.set(k.id, k)
      b.eltern.set(k.id, id)
      b.kante.set(k.id, v)
      b.tiefe.set(k.id, b.tiefe.get(id)! + 1)
      liste.push(k.id)
      schlange.push(k.id)
    }
    b.kinder.set(id, liste)
  }
  return b
}

/** Alle Mindmaps der Seite */
export const mindmaps = (elemente: Element[]): Baum[] => elemente.filter((e): e is Form => e.art === 'form' && e.map === 'kern').map((k) => baumAb(elemente, k))

/** Die Mindmap, zu der das Element (Knoten oder Ast) gehört – oder null */
export function mindmapVon(elemente: Element[], id: string): Baum | null {
  const e = elemente.find((x) => x.id === id)
  if (!e) return null
  const ziel = e.art === 'verbinder' ? e.nach : id
  for (const b of mindmaps(elemente)) if (b.knoten.has(ziel) && (e.art !== 'verbinder' || b.kante.get(ziel)?.id === id)) return b
  return null
}

/** Alle Nachfahren eines Knotens (ohne ihn selbst) */
export function nachfahren(b: Baum, id: string): string[] {
  const aus: string[] = []
  const stapel = [...(b.kinder.get(id) ?? [])]
  while (stapel.length) {
    const k = stapel.pop()!
    aus.push(k)
    stapel.push(...(b.kinder.get(k) ?? []))
  }
  return aus
}

/** Kennungen, die wegen zugeklappter Knoten nicht gezeigt werden: Unterpunkte, ihre Äste und alles, was an ihnen hängt */
export function verborgen(elemente: Element[]): Set<string> {
  const weg = new Set<string>()
  for (const b of mindmaps(elemente)) {
    for (const [id, f] of b.knoten) if (f.zu) for (const k of nachfahren(b, id)) weg.add(k)
  }
  if (!weg.size) return weg
  for (const v of verbinderAn(elemente, weg)) weg.add(v)
  return weg
}

/** Die Elemente ohne die verborgenen (dieselbe Liste, wenn nichts zugeklappt ist) */
export function sichtbar(elemente: Element[]): Element[] {
  if (!elemente.some((e) => e.art === 'form' && e.zu)) return elemente
  const weg = verborgen(elemente)
  return weg.size ? elemente.filter((e) => !weg.has(e.id)) : elemente
}

/** Auf welcher Seite des Kerns ein Knoten steht (Hauptäste nach ihrer Lage, alles darunter wie sein Hauptast) */
export function seiteVon(b: Baum, id: string): Seite {
  if (id === b.kern.id) return 1
  let h = id
  while (b.eltern.get(h) !== b.kern.id) h = b.eltern.get(h)!
  return mitte(b.knoten.get(h)!)[0] >= mitte(b.kern)[0] ? 1 : -1
}

// ---------- Plaketten an zugeklappten Knoten ----------
export const PLAKETTE_R = 18
/** Kreis mit der Zahl verborgener Unterpunkte außen am zugeklappten Knoten */
export function plaketten(elemente: Element[]): { id: string; x: number; y: number; r: number; n: number; farbe: string }[] {
  return mindmaps(elemente).flatMap((b) =>
    [...b.knoten.values()].flatMap((f) => {
      const n = f.zu ? nachfahren(b, f.id).length : 0
      if (!n) return []
      const s = seiteVon(b, f.id)
      const [, y] = mitte(f)
      const x = s === 1 ? Math.max(f.x1, f.x2) + PLAKETTE_R + 6 : Math.min(f.x1, f.x2) - PLAKETTE_R - 6
      return [{ id: f.id, x, y, r: PLAKETTE_R, n, farbe: f.farbe }]
    }),
  )
}
/** Die Plakette an der Stelle (Tafel) – Kennung des Knotens oder null */
export function plaketteBei(elemente: Element[], x: number, y: number, fang = 0): string | null {
  for (const p of plaketten(elemente)) if (Math.hypot(x - p.x, y - p.y) <= p.r + fang) return p.id
  return null
}

// ---------- Anlegen ----------
/** Kern einer neuen Mindmap mit dem Thema, mittig an der Stelle */
export function neueMindmap(thema: string, [x, y]: [number, number], mass: Messung = geschaetzt): Form {
  const [b, h] = KERN_MASS
  const kern: Form = { art: 'form', id: neueId(), form: 'pille', x1: x - b / 2, y1: y - h / 2, x2: x + b / 2, y2: y + h / 2, farbe: KERN_FARBE, staerke: 4, gefuellt: true, map: 'kern', textGroesse: KERN_SCHRIFT }
  const k = knotenText(kern, thema.trim().slice(0, MAX_THEMA), mass)
  // um die Stelle zentriert lassen, auch wenn der Text die Form vergrößert hat
  const [mx, my] = mitte(k)
  return verschoben(k, x - mx, y - my)
}

/**
 * Knoten mit neuem Text: so breit wie der Text (zwischen Mindest- und Höchstbreite), dann so hoch wie nötig.
 * Die linke obere Ecke bleibt; das Ordnen setzt den Knoten danach an seinen Platz.
 */
export function knotenText(f: Form, text: string, mass: Messung = geschaetzt): Form {
  const kern = istKern(f)
  const groesse = f.textGroesse ?? (kern ? KERN_SCHRIFT : KNOTEN_SCHRIFT)
  const [min, max] = kern ? KERN_BREITE : KNOTEN_BREITE
  const t = text.replace(/\s+$/, '').slice(0, MAX_BLOCKTEXT)
  const zeile = Math.max(0, ...t.split('\n').map((z) => mass(z, groesse)))
  const b = Math.min(max, Math.max(min, zeile / 0.78 + 2 * f.staerke + 12))
  const [l, o] = [Math.min(f.x1, f.x2), Math.min(f.y1, f.y2)]
  const h = kern ? KERN_MASS[1] : KNOTEN_MASS[1]
  const roh: Form = { ...f, x1: l, y1: o, x2: l + b, y2: o + h, textGroesse: groesse }
  const neu = mitFormText(roh, t, groesse, mass)
  // ohne Text: die Schriftgröße behalten, damit der nächste Text wieder in der Größe der Mindmap erscheint
  return neu.text ? neu : { ...neu, textGroesse: groesse }
}

const verschoben = (f: Form, dx: number, dy: number): Form => (dx === 0 && dy === 0 ? f : { ...f, x1: f.x1 + dx, y1: f.y1 + dy, x2: f.x2 + dx, y2: f.y2 + dy })

/** Stärke eines Asts nach der Tiefe des Kinds */
export const aststaerke = (tiefe: number) => (tiefe <= 1 ? 6 : tiefe === 2 ? 4 : 3)

/** Farbe für einen neuen Hauptast: die erste, die noch kein Hauptast trägt (sonst der Reihe nach) */
export function naechsteAstfarbe(b: Baum): string {
  const benutzt = new Set((b.kinder.get(b.kern.id) ?? []).map((id) => b.knoten.get(id)!.farbe.toLowerCase()))
  return ASTFARBEN.find((f) => !benutzt.has(f)) ?? ASTFARBEN[benutzt.size % ASTFARBEN.length]
}

/** Zahl der Blätter unter einem Knoten (er selbst, wenn er keine Kinder hat) */
function blaetter(b: Baum, id: string): number {
  const k = b.kinder.get(id) ?? []
  return k.length ? k.reduce((n, c) => n + blaetter(b, c), 0) : 1
}

export type Wie = 'kind' | 'daneben'

/**
 * Neuer leerer Knoten: als Unterpunkt (`kind`) oder Geschwister (`daneben`, am Kern: auch Unterpunkt). Liefert den
 * Befehl (Knoten und Ast anlegen, dann die Mindmap ordnen), die Kennung und den neuen Knoten an seinem Platz – oder null.
 */
export function knotenDazu(elemente: Element[], id: string, wie: Wie, mass: Messung = geschaetzt): { befehl: Befehl; id: string; knoten: Form } | null {
  const b = mindmapVon(elemente, id)
  const f = b?.knoten.get(id)
  if (!b || !f) return null
  const elternId = wie === 'daneben' && id !== b.kern.id ? b.eltern.get(id)! : id
  const eltern = b.knoten.get(elternId)!
  const tiefe = b.tiefe.get(elternId)! + 1
  const amKern = elternId === b.kern.id
  const farbe = amKern ? naechsteAstfarbe(b) : eltern.farbe
  // Seite: am Kern dort, wo weniger Blätter sind (bei Gleichstand rechts), sonst wie der Eltern
  let seite: Seite
  if (amKern) {
    const mains = b.kinder.get(b.kern.id) ?? []
    const zaehle = (s: Seite) => mains.filter((m) => seiteVon(b, m) === s).reduce((n, m) => n + blaetter(b, m), 0)
    seite = zaehle(-1) < zaehle(1) ? -1 : 1
  } else seite = seiteVon(b, elternId)
  // Höhe: direkt unter dem Geschwister (so sortiert er sich beim Ordnen dahinter) oder unter den letzten Unterpunkt
  const geschwister = (b.kinder.get(elternId) ?? []).filter((k) => !amKern || seiteVon(b, k) === seite)
  let y: number
  if (wie === 'daneben' && id !== b.kern.id) y = mitte(f)[1] + 0.5
  else y = geschwister.length ? Math.max(...geschwister.map((k) => mitte(b.knoten.get(k)!)[1])) + 0.5 : mitte(eltern)[1]
  const [w, h] = KNOTEN_MASS
  const kante = seite === 1 ? Math.max(eltern.x1, eltern.x2) + (amKern ? ABSTAND_KERN : ABSTAND_X) : Math.min(eltern.x1, eltern.x2) - (amKern ? ABSTAND_KERN : ABSTAND_X) - w
  const neu: Form = { art: 'form', id: neueId(), form: 'pille', x1: kante, y1: y - h / 2, x2: kante + w, y2: y + h / 2, farbe, staerke: 3, hell: true, textGroesse: KNOTEN_SCHRIFT }
  const v = neuerVerbinder(eltern, neu, { farbe, staerke: aststaerke(tiefe), spitzen: 'keine' })
  // Äste liegen unter allen Knoten der Mindmap (an der Stelle des Kerns), der neue Knoten obenauf
  const stelle = Math.max(0, elemente.findIndex((e) => e.id === b.kern.id))
  const anlegen: Befehl = { art: 'mehrere', schritte: [{ art: 'hinzufuegen', elemente: [v], stelle }, { art: 'hinzufuegen', elemente: [neu] }] }
  const befehl = mitOrdnen(elemente, anlegen, b.kern.id, mass)
  // der Knoten so, wie er nach dem Ordnen steht (dort öffnet sich das Schreibfeld)
  const knoten = (anwenden(elemente, befehl).find((e) => e.id === neu.id) as Form | undefined) ?? neu
  return { befehl, id: neu.id, knoten }
}

// ---------- Ordnen ----------
/**
 * Ordnet eine Mindmap: Hauptäste rechts und links vom Kern (Seite nach ihrer jetzigen Lage), Unterpunkte als Spalten
 * nach außen, Geschwister nach ihrer jetzigen Höhe, ohne Überlappung. Der Kern bleibt stehen; Gesperrtes bleibt,
 * Zugeklapptes wandert mit seinem Knoten. Liefert die geänderten Elemente (Knoten und Äste) vorher und nachher.
 */
export function ordne(elemente: Element[], kernId: string): { vorher: Element[]; nachher: Element[] } {
  const kern = elemente.find((e) => e.id === kernId)
  if (kern?.art !== 'form' || kern.map !== 'kern') return { vorher: [], nachher: [] }
  const b = baumAb(elemente, kern)
  const sortiert = (ids: string[]) => [...ids].sort((p, q) => mitte(b.knoten.get(p)!)[1] - mitte(b.knoten.get(q)!)[1])
  const offen = (id: string) => (b.knoten.get(id)!.zu ? [] : (b.kinder.get(id) ?? []))
  const hoeheMerk = new Map<string, number>()
  const band = (id: string): number => {
    const ks = offen(id)
    const eigen = hoehe(b.knoten.get(id)!)
    const summe = ks.reduce((n, k) => n + band(k), 0) + ABSTAND_Y * Math.max(0, ks.length - 1)
    const h = Math.max(eigen, summe)
    hoeheMerk.set(id, h)
    return h
  }
  const versatz = new Map<string, [number, number]>()
  const setze = (id: string, kante: number, my: number, s: Seite, abstand: number) => {
    const f = b.knoten.get(id)!
    const [w] = [breite(f)]
    const l = s === 1 ? kante + abstand : kante - abstand - w
    const [cx, cy] = mitte(f)
    const d: [number, number] = f.gesperrt ? [0, 0] : [l + w / 2 - cx, my - cy]
    versatz.set(id, d)
    const neuL = Math.min(f.x1, f.x2) + d[0]
    stapel(sortiert(offen(id)), s === 1 ? neuL + w : neuL, my, s, ABSTAND_X)
    // Zugeklapptes wandert mit
    if (f.zu) for (const k of nachfahren(b, id)) versatz.set(k, d)
  }
  const stapel = (ids: string[], kante: number, my: number, s: Seite, abstand: number) => {
    const gesamt = ids.reduce((n, k) => n + band(k), 0) + ABSTAND_Y * Math.max(0, ids.length - 1)
    let y = my - gesamt / 2
    for (const k of ids) {
      const h = hoeheMerk.get(k) ?? band(k)
      setze(k, kante, y + h / 2, s, abstand)
      y += h + ABSTAND_Y
    }
  }
  const mains = kern.zu ? [] : (b.kinder.get(kern.id) ?? [])
  const [, ky] = mitte(kern)
  stapel(sortiert(mains.filter((m) => seiteVon(b, m) === 1)), Math.max(kern.x1, kern.x2), ky, 1, ABSTAND_KERN)
  stapel(sortiert(mains.filter((m) => seiteVon(b, m) === -1)), Math.min(kern.x1, kern.x2), ky, -1, ABSTAND_KERN)

  const neu = new Map<string, Form>([[kern.id, kern]])
  for (const [id, f] of b.knoten) if (id !== kern.id) neu.set(id, verschoben(f, ...(versatz.get(id) ?? [0, 0])))
  const vorher: Element[] = []
  const nachher: Element[] = []
  for (const [id, f] of neu) {
    const alt = b.knoten.get(id)!
    if (f !== alt && (f.x1 !== alt.x1 || f.y1 !== alt.y1)) {
      vorher.push(alt)
      nachher.push(f)
    }
  }
  // Äste: leicht gebogen (verlassen den Eltern waagrecht) und in der Stärke ihrer Tiefe
  for (const [kind, v] of b.kante) {
    const a = neu.get(b.eltern.get(kind)!)!
    const z = neu.get(kind)!
    const biegung = astBiegung(a, z)
    const staerke = aststaerke(b.tiefe.get(kind)!)
    if (v.biegung !== biegung || v.staerke !== staerke || v.eckig) {
      const { biegung: _b, eckig: _e, ...rest } = v
      vorher.push(v)
      nachher.push({ ...rest, staerke, ...(biegung !== undefined ? { biegung } : {}) })
    }
  }
  return { vorher, nachher }
}

/** Biegung eines Asts von a nach b: Kurve, die a waagrecht verlässt (Kontrollpunkt auf halbem Weg in Höhe von a) */
export function astBiegung(a: Form, b: Form): number | undefined {
  const [ax, ay] = mitte(a)
  const [bx, by] = mitte(b)
  const [dx, dy] = [bx - ax, by - ay]
  const l = Math.hypot(dx, dy) || 1
  const d = (-0.25 * dy * dx) / l
  return Math.abs(d) < 6 ? undefined : r2(d)
}

/** Befehl und danach die Mindmap ordnen – als ein Schritt (ändert das Ordnen nichts, nur der Befehl) */
export function mitOrdnen(elemente: Element[], befehl: Befehl, kernId: string, _mass: Messung = geschaetzt): Befehl {
  const danach = anwenden(elemente, befehl)
  const { vorher, nachher } = ordne(danach, kernId)
  return nachher.length ? { art: 'mehrere', schritte: [befehl, { art: 'ersetzen', vorher, nachher }] } : befehl
}

/** Befehl zum Ordnen allein (oder null, wenn schon alles stimmt) */
export function ordnenBefehl(elemente: Element[], id: string): Befehl | null {
  const b = mindmapVon(elemente, id)
  if (!b) return null
  const { vorher, nachher } = ordne(elemente, b.kern.id)
  return nachher.length ? { art: 'ersetzen', vorher, nachher } : null
}

/** Text eines Knotens ändern (Breite und Höhe nach dem Text) und die Mindmap ordnen */
export function textBefehl(elemente: Element[], id: string, text: string, mass: Messung = geschaetzt): Befehl | null {
  const b = mindmapVon(elemente, id)
  const f = b?.knoten.get(id)
  if (!b || !f) return null
  const neu = knotenText(f, text, mass)
  if (JSON.stringify(neu) === JSON.stringify(f)) return null
  return mitOrdnen(elemente, { art: 'ersetzen', vorher: [f], nachher: [neu] }, b.kern.id, mass)
}

/** Zu- bzw. aufklappen und ordnen (nur Knoten mit Unterpunkten) */
export function klappBefehl(elemente: Element[], id: string): Befehl | null {
  const b = mindmapVon(elemente, id)
  const f = b?.knoten.get(id)
  if (!b || !f || f.gesperrt || (!f.zu && !(b.kinder.get(id) ?? []).length)) return null
  const { zu: _z, ...ohne } = f
  const neu: Form = f.zu ? ohne : { ...f, zu: true }
  return mitOrdnen(elemente, { art: 'ersetzen', vorher: [f], nachher: [neu] }, b.kern.id)
}

/** Kennungen samt aller Unterpunkte von Mindmap-Knoten (beim Löschen gehen sie mit) */
export function mitUnterpunkten(elemente: Element[], ids: Iterable<string>): string[] {
  const menge = new Set(ids)
  for (const b of mindmaps(elemente)) for (const id of [...menge]) if (b.knoten.has(id)) for (const k of nachfahren(b, id)) menge.add(k)
  return [...menge]
}

/**
 * Löschen: Mindmap-Knoten nehmen ihre Unterpunkte mit (Verbinder gehen wie immer mit), danach ordnen sich die
 * betroffenen Mindmaps neu – alles ein Schritt. Ohne Mindmap: wie `entfernenBefehl`.
 */
export function loeschBefehl(elemente: Element[], ids: Iterable<string>): Befehl | null {
  const liste = [...ids]
  const alle = mitUnterpunkten(elemente, liste)
  const b = entfernenBefehl(elemente, alle)
  if (!b) return null
  const weg = new Set(alle)
  const kerne = kerneVon(elemente, liste).filter((k) => !weg.has(k))
  if (!kerne.length) return b
  let danach = anwenden(elemente, b)
  const schritte: Befehl[] = [b]
  for (const k of kerne) {
    const { vorher, nachher } = ordne(danach, k)
    if (!nachher.length) continue
    const s: Befehl = { art: 'ersetzen', vorher, nachher }
    schritte.push(s)
    danach = anwenden(danach, s)
  }
  return schritte.length > 1 ? { art: 'mehrere', schritte } : b
}

/** Kerne der Mindmaps, deren sichtbare Knoten über das Blatt (0, 0, b, h) hinausragen */
export function ueberDemBlatt(elemente: Element[], [b, h]: [number, number]): string[] {
  const weg = verborgen(elemente)
  return mindmaps(elemente)
    .filter((m) => [...m.knoten.values()].some((f) => !weg.has(f.id) && (Math.min(f.x1, f.x2) < 0 || Math.min(f.y1, f.y2) < 0 || Math.max(f.x1, f.x2) > b || Math.max(f.y1, f.y2) > h)))
    .map((m) => m.kern.id)
}

/** Kerne der Mindmaps, in denen eines der Elemente liegt */
export function kerneVon(elemente: Element[], ids: Iterable<string>): string[] {
  const menge = new Set(ids)
  return mindmaps(elemente).filter((b) => [...b.knoten.keys()].some((k) => menge.has(k))).map((b) => b.kern.id)
}

/** Farbe eines Hauptasts samt Unterpunkten und Ästen ändern (andere Knoten: nur sie selbst) – vorher und nachher */
export function astFarbe(elemente: Element[], id: string, farbe: string): { vorher: Element[]; nachher: Element[] } {
  const b = mindmapVon(elemente, id)
  const f = b?.knoten.get(id)
  if (!b || !f || id === b.kern.id) return { vorher: [], nachher: [] }
  const ids = [id, ...nachfahren(b, id)]
  const vorher: Element[] = []
  const nachher: Element[] = []
  for (const k of ids) {
    const n = b.knoten.get(k)!
    const v = b.kante.get(k)
    if (n.farbe !== farbe && !n.gesperrt) {
      vorher.push(n)
      nachher.push({ ...n, farbe })
    }
    if (v && v.farbe !== farbe && !v.gesperrt) {
      vorher.push(v)
      nachher.push({ ...v, farbe })
    }
  }
  return { vorher, nachher }
}

// ---------- Umhängen ----------
/** Darf der Knoten unter dieses Ziel? Nicht der Kern, nicht auf sich selbst, nicht unter die eigenen Unterpunkte, nur in derselben Mindmap */
export function kannUmhaengen(elemente: Element[], id: string, zielId: string): boolean {
  const b = mindmapVon(elemente, id)
  if (!b || id === b.kern.id || id === zielId || !b.knoten.has(zielId)) return false
  if (b.eltern.get(id) === zielId) return false // hängt schon dort
  if (b.knoten.get(id)!.gesperrt) return false
  return !nachfahren(b, id).includes(zielId)
}

/**
 * Knoten samt Unterpunkten unter einen anderen Knoten derselben Mindmap hängen (Ziehen auf den neuen Eltern):
 * der Ast kommt vom neuen Eltern, er reiht sich als letzter Unterpunkt ein, Farbe und Aststärke folgen dem neuen
 * Platz, ein zugeklapptes Ziel klappt auf. Danach wird geordnet – ein Befehl. Null, wenn es nicht geht.
 */
export function umhaengenBefehl(elemente: Element[], id: string, zielId: string, mass: Messung = geschaetzt): Befehl | null {
  if (!kannUmhaengen(elemente, id, zielId)) return null
  const b = mindmapVon(elemente, id)!
  const knoten = b.knoten.get(id)!
  const ziel = b.knoten.get(zielId)!
  const kante = b.kante.get(id)!
  const amKern = zielId === b.kern.id
  const ohneMich: Baum = { ...b, kinder: new Map([...b.kinder].map(([k, v]) => [k, v.filter((x) => x !== id)])) }
  // Seite: am Kern dort, wo weniger Blätter sind; sonst wie das Ziel
  let seite: Seite
  if (amKern) {
    const mains = ohneMich.kinder.get(b.kern.id) ?? []
    const zaehle = (s: Seite) => mains.filter((m) => seiteVon(b, m) === s).reduce((n, m) => n + blaetter(ohneMich, m), 0)
    seite = zaehle(-1) < zaehle(1) ? -1 : 1
  } else seite = seiteVon(b, zielId)
  // als letzter Unterpunkt: knapp unter das bisher unterste Kind des Ziels (auf derselben Seite)
  const geschwister = (ohneMich.kinder.get(zielId) ?? []).filter((k) => !amKern || seiteVon(b, k) === seite)
  const [mx, my] = mitte(knoten)
  const y = geschwister.length ? Math.max(...geschwister.map((k) => mitte(b.knoten.get(k)!)[1])) + 0.5 : mitte(ziel)[1]
  const x = seite === 1 ? Math.max(ziel.x1, ziel.x2) + ABSTAND_X + breite(knoten) / 2 : Math.min(ziel.x1, ziel.x2) - ABSTAND_X - breite(knoten) / 2
  const dx = x - mx
  const dy = y - my
  const tiefe0 = b.tiefe.get(zielId)! + 1
  const farbe = amKern ? knoten.farbe : ziel.farbe
  const ids = [id, ...nachfahren(b, id)]
  const vorher: Element[] = []
  const nachher: Element[] = []
  for (const k of ids) {
    const n = b.knoten.get(k)!
    const tiefe = tiefe0 + (b.tiefe.get(k)! - b.tiefe.get(id)!)
    const neu: Form = { ...(n.gesperrt ? n : verschoben(n, dx, dy)), ...(n.gesperrt ? {} : { farbe }) }
    if (JSON.stringify(neu) !== JSON.stringify(n)) {
      vorher.push(n)
      nachher.push(neu)
    }
    const v = b.kante.get(k)!
    const nv: Verbinder = { ...v, ...(k === id ? { von: zielId } : {}), farbe, staerke: aststaerke(tiefe) }
    if (JSON.stringify(nv) !== JSON.stringify(v)) {
      vorher.push(v)
      nachher.push(nv)
    }
  }
  if (ziel.zu) {
    vorher.push(ziel)
    const offen: Form = { ...ziel }
    delete offen.zu
    nachher.push(offen)
  }
  if (!vorher.includes(kante)) return null
  return mitOrdnen(elemente, { art: 'ersetzen', vorher, nachher }, b.kern.id, mass)
}
