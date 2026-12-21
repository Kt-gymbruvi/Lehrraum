// Concept Map (SPEC-maps, Etappe K2): Abschnitt mit Leitfrage und Begriffspool anlegen, Begriffe verbinden,
// Vorschläge für Verbindungswörter, unbeschriftete Verbindungen erkennen, Begriffe aufräumen. Reine Funktionen
// ohne Browser.
//
// Eine Concept Map besteht aus gewöhnlichen Elementen: ein Abschnitt mit `map: 'concept'`, Begriffe als helle
// Blöcke darin, Verbindungen als Verbinder mit Beschriftung. Was dazugehört, folgt aus der Lage (wie bei jedem
// Abschnitt, kern/verbinder.ts `abschnittInhalt`).
import { geschaetzt, mitFormText, type Messung } from './bloecke.ts'
import { rahmen, verschoben as verschiebe } from './geometrie.ts'
import { MAX_BESCHRIFTUNG, MAX_BLOCKTEXT, neueId, type Abschnitt, type Element, type Form, type Verbinder, type Zettel } from './modell.ts'
import { abschnittInhalt, istBlock, neuerVerbinder } from './verbinder.ts'
import type { Befehl } from './befehle.ts'

export const MAX_LEITFRAGE = 160
export const MAX_BEGRIFFE = 40
/** Längster Begriff im Pool (eine Zeile) */
export const MAX_BEGRIFF = 60
/** Farbe von Abschnitt, Begriffen und Pfeilen */
export const CONCEPT_FARBE = '#1d4fc4'
export const PFEIL_FARBE = '#0b1f4d'
export const BEGRIFF_SCHRIFT = 24
const BEGRIFF_H = 60
const BEGRIFF_BREITE: [number, number] = [120, 280]
/** Begriffe je Spalte im Pool */
const JE_SPALTE = 10
const LUECKE = 16
const RAND = 32
/** Platz unter der Titelleiste */
const KOPF = 72
/** Mindestgröße der Arbeitsfläche rechts neben dem Pool */
const FLAECHE: [number, number] = [760, 520]

/** Verbindungswörter zum Antippen (SPEC-maps) */
export const VORSCHLAEGE = ['ist ein', 'besteht aus', 'enthält', 'bewirkt', 'hemmt', 'fördert', 'wird zu', 'benötigt', 'gehört zu', 'führt zu'] as const

export const istConcept = (e: Element): e is Abschnitt => e.art === 'abschnitt' && e.map === 'concept'

/** Begriffe aus dem Feld „einer pro Zeile“: getrimmt, ohne leere und doppelte, höchstens 40 */
export function begriffsListe(text: string): string[] {
  const gesehen = new Set<string>()
  const liste: string[] = []
  for (const roh of text.split(/\r?\n/)) {
    const t = roh.trim().replace(/\s+/g, ' ').slice(0, MAX_BEGRIFF)
    const k = t.toLocaleLowerCase('de')
    if (!t || gesehen.has(k)) continue
    gesehen.add(k)
    liste.push(t)
    if (liste.length >= MAX_BEGRIFFE) break
  }
  return liste
}

/** Begriff mit Text: so breit wie der Text (zwischen Mindest- und Höchstbreite), dann so hoch wie nötig; links oben bleibt */
export function begriffText(f: Form, text: string, mass: Messung = geschaetzt): Form {
  const groesse = f.textGroesse ?? BEGRIFF_SCHRIFT
  const t = text.replace(/\s+$/, '').slice(0, MAX_BLOCKTEXT)
  const zeile = Math.max(0, ...t.split('\n').map((z) => mass(z, groesse)))
  const b = Math.min(BEGRIFF_BREITE[1], Math.max(BEGRIFF_BREITE[0], zeile + 2 * f.staerke + 28))
  const l = Math.min(f.x1, f.x2)
  const o = Math.min(f.y1, f.y2)
  const neu = mitFormText({ ...f, x1: l, y1: o, x2: l + b, y2: o + BEGRIFF_H, textGroesse: groesse }, t, groesse, mass)
  return neu.text ? neu : { ...neu, textGroesse: groesse }
}

/** Neuer Begriff mit der linken oberen Ecke bei (x, y) */
export function neuerBegriff(text: string, x: number, y: number, mass: Messung = geschaetzt): Form {
  const f: Form = { art: 'form', id: neueId(), form: 'rechteck', x1: x, y1: y, x2: x + BEGRIFF_BREITE[0], y2: y + BEGRIFF_H, farbe: CONCEPT_FARBE, staerke: 3, hell: true, textGroesse: BEGRIFF_SCHRIFT }
  return begriffText(f, text, mass)
}

const breite = (f: Form) => Math.abs(f.x2 - f.x1)
const hoehe = (f: Form) => Math.abs(f.y2 - f.y1)
const verschoben = <T extends Form>(f: T, dx: number, dy: number): T => ({ ...f, x1: f.x1 + dx, y1: f.y1 + dy, x2: f.x2 + dx, y2: f.y2 + dy })
const r2 = (n: number) => Math.round(n * 100) / 100

/**
 * Neue Concept Map um die Stelle (x, y): Abschnitt mit der Leitfrage als Titel, links darin der Begriffspool (Spalten
 * zu 10), rechts die freie Arbeitsfläche. Ohne Begriffe: ein leerer Begriff in der Mitte (`leer`).
 */
export function neueConceptMap(leitfrage: string, begriffe: string[], [x, y]: [number, number], mass: Messung = geschaetzt): { abschnitt: Abschnitt; begriffe: Form[]; leer: Form | null; elemente: Element[] } {
  const titel = leitfrage.trim().replace(/\s+/g, ' ').slice(0, Math.min(MAX_LEITFRAGE, MAX_BESCHRIFTUNG)) || 'Concept Map'
  const roh = begriffe.slice(0, MAX_BEGRIFFE).map((t) => neuerBegriff(t, 0, 0, mass))
  const spalten: Form[][] = []
  for (let i = 0; i < roh.length; i += JE_SPALTE) spalten.push(roh.slice(i, i + JE_SPALTE))
  const spaltenBreite = spalten.map((s) => Math.max(...s.map(breite)))
  const spaltenHoehe = spalten.map((s) => s.reduce((n, f) => n + hoehe(f), 0) + LUECKE * (s.length - 1))
  const pool = spaltenBreite.reduce((n, b) => n + b + LUECKE, 0)
  const b = RAND + pool + FLAECHE[0] + RAND
  const h = KOPF + Math.max(FLAECHE[1], ...spaltenHoehe) + RAND
  const l = r2(x - b / 2)
  const o = r2(y - h / 2)
  const abschnitt: Abschnitt = { art: 'abschnitt', id: neueId(), x: l, y: o, b, h, titel, farbe: CONCEPT_FARBE, map: 'concept' }
  const gelegt: Form[] = []
  let sx = l + RAND
  spalten.forEach((s, i) => {
    let sy = o + KOPF
    for (const f of s) {
      gelegt.push(verschoben(f, r2(sx - f.x1), r2(sy - f.y1)))
      sy += hoehe(f) + LUECKE
    }
    sx += spaltenBreite[i] + LUECKE
  })
  let leer: Form | null = null
  if (!gelegt.length) {
    const f = neuerBegriff('', 0, 0, mass)
    leer = verschoben(f, r2(l + b / 2 - breite(f) / 2), r2(o + KOPF + (h - KOPF - RAND) / 2 - hoehe(f) / 2))
  }
  return { abschnitt, begriffe: gelegt, leer, elemente: [abschnitt, ...gelegt, ...(leer ? [leer] : [])] }
}

/** Die Concept Map, in der das Element liegt (Abschnitt selbst, Begriff darin, Verbinder mit beiden Enden darin) – oder null */
export function conceptVon(elemente: Element[], id: string): Abschnitt | null {
  const e = elemente.find((x) => x.id === id)
  if (!e) return null
  if (istConcept(e)) return e
  const maps = elemente.filter(istConcept)
  if (!maps.length) return null
  if (e.art === 'verbinder') {
    const a = conceptVon(elemente, e.von)
    return a && conceptVon(elemente, e.nach)?.id === a.id ? a : null
  }
  // der oberste (zuletzt liegende) Abschnitt gewinnt
  for (let i = maps.length - 1; i >= 0; i--) if (abschnittInhalt([e], [maps[i]]).length) return maps[i]
  return null
}

/** Blöcke (Formen mit Text, Zettel) einer Concept Map */
export const begriffeIn = (elemente: Element[], a: Abschnitt): (Form | Zettel)[] => abschnittInhalt(elemente, [a]).filter(istBlock)

/** Ist das ein Begriff in einer Concept Map (ein Block darin)? */
export function istBegriff(elemente: Element[], id: string): boolean {
  const e = elemente.find((x) => x.id === id)
  return !!e && istBlock(e) && conceptVon(elemente, id) !== null
}

/** Verbinder in Concept Maps */
export function conceptVerbinder(elemente: Element[]): Verbinder[] {
  if (!elemente.some(istConcept)) return []
  return elemente.filter((e): e is Verbinder => e.art === 'verbinder' && conceptVon(elemente, e.id) !== null)
}

/** Fragezeichen an unbeschrifteten Verbindungen einer Concept Map: Kennung und Mitte des Verlaufs */
export type Frage = { id: string; x: number; y: number }
export function fragen(elemente: Element[]): Frage[] {
  return conceptVerbinder(elemente)
    .filter((v) => !v.beschriftung?.trim())
    .map((v) => {
      const p = v.punkte
      // gerade/gebogen: Mitte zwischen Anfang und Ende (gebogen: der Kurvenpunkt), eckig: Mitte des mittleren Stücks
      if (p.length === 3 && !v.eckig) return { id: v.id, x: p[1][0], y: p[1][1] }
      const i = Math.floor((p.length - 1) / 2)
      const a = p[i]
      const b = p[Math.min(p.length - 1, i + 1)]
      return { id: v.id, x: r2((a[0] + b[0]) / 2), y: r2((a[1] + b[1]) / 2) }
    })
}

/** Vorschläge für das Verbindungswort: die zuletzt benutzten der Seite (höchstens 5), dann die festen */
export function vorschlaege(elemente: Element[]): string[] {
  const zuletzt: string[] = []
  const conc = conceptVerbinder(elemente)
  for (let i = conc.length - 1; i >= 0 && zuletzt.length < 5; i--) {
    const t = conc[i].beschriftung?.trim()
    if (t && !t.includes('\n') && !zuletzt.includes(t) && !(VORSCHLAEGE as readonly string[]).includes(t)) zuletzt.push(t)
  }
  return [...zuletzt, ...VORSCHLAEGE]
}

/**
 * Pfeil von Begriff `von` zu Begriff `nach` – null, wenn es dasselbe ist, eines fehlt oder es den Pfeil schon gibt
 * (in derselben Richtung).
 */
export function verbindeBefehl(elemente: Element[], von: string, nach: string): { befehl: Befehl; verbinder: Verbinder } | null {
  if (von === nach) return null
  const a = elemente.find((e) => e.id === von)
  const b = elemente.find((e) => e.id === nach)
  if (!a || !b || !istBlock(a) || !istBlock(b)) return null
  if (elemente.some((e) => e.art === 'verbinder' && e.von === von && e.nach === nach)) return null
  const v = neuerVerbinder(a, b, { farbe: PFEIL_FARBE, staerke: 3 })
  return { befehl: { art: 'hinzufuegen', elemente: [v] }, verbinder: v }
}

// ---------- Aufräumen ----------

type Knoten = { e: Form | Zettel; x: number; y: number; b: number; h: number; fest: boolean }

/**
 * Verbundene Begriffe der Concept Map kraftbasiert ordnen: verbundene ziehen sich an, alle stoßen sich ab, danach
 * werden Überlappungen aufgelöst. Unverbundene (der Pool) und Gesperrtes bleiben liegen und werden umgangen.
 * Die Verbindungen ändern sich nicht. Passt das Ergebnis nicht in den Abschnitt, wächst er mit.
 * Liefert vorher/nachher (leer, wenn sich nichts ändert).
 */
export function aufraeumen(elemente: Element[], abschnittId: string): { vorher: Element[]; nachher: Element[] } {
  const a = elemente.find((e): e is Abschnitt => e.id === abschnittId && istConcept(e))
  if (!a) return { vorher: [], nachher: [] }
  const bloecke = begriffeIn(elemente, a)
  const ids = new Set(bloecke.map((e) => e.id))
  const kanten = elemente.filter((e): e is Verbinder => e.art === 'verbinder' && ids.has(e.von) && ids.has(e.nach) && e.von !== e.nach)
  const verbunden = new Set(kanten.flatMap((v) => [v.von, v.nach]))
  const knoten: Knoten[] = bloecke.map((e) => {
    const [l, o, r, u] = rahmen(e)
    return { e, x: (l + r) / 2, y: (o + u) / 2, b: r - l, h: u - o, fest: !verbunden.has(e.id) || !!e.gesperrt || ('drehung' in e && !!e.drehung) }
  })
  const beweglich = knoten.filter((k) => !k.fest)
  if (beweglich.length < 2) return { vorher: [], nachher: [] }
  const nach = new Map(knoten.map((k) => [k.e.id, k]))
  // Arbeitsfläche: rechts neben dem Pool (falls er links liegt), unter der Titelleiste
  const pool = knoten.filter((k) => k.fest && !verbunden.has(k.e.id))
  const poolRechts = pool.length ? Math.max(...pool.map((k) => k.x + k.b / 2)) : a.x
  const links = poolRechts < a.x + a.b / 2 ? poolRechts + LUECKE * 2 : a.x + RAND
  const oben = a.y + KOPF
  const mx = (links + a.x + a.b - RAND) / 2
  const my = (oben + a.y + a.h - RAND) / 2
  // Ausgangslage: wo sie sind; zusammenfallende leicht versetzt (deterministisch)
  beweglich.forEach((k, i) => {
    if (beweglich.some((j, n) => n < i && Math.hypot(j.x - k.x, j.y - k.y) < 1)) {
      k.x += 37 * Math.cos(i * 2.4)
      k.y += 37 * Math.sin(i * 2.4)
    }
  })
  // Abstand der Mitten: Platz für den breitesten Begriff und ein Verbindungswort dazwischen
  const ideal = Math.max(...beweglich.map((k) => k.b)) + 170
  const schritte = 300
  for (let s = 0; s < schritte; s++) {
    const temp = ideal * 0.5 * (1 - s / schritte) + 2
    const kraft = new Map(beweglich.map((k) => [k.e.id, [0, 0] as [number, number]]))
    // Abstoßung zwischen allen (auch von festen)
    for (const k of beweglich) {
      const f = kraft.get(k.e.id)!
      for (const j of knoten) {
        if (j === k) continue
        let dx = k.x - j.x
        let dy = k.y - j.y
        let d = Math.hypot(dx, dy)
        if (d < 1) {
          dx = 1
          dy = 0
          d = 1
        }
        const r = (ideal * ideal) / d
        f[0] += (dx / d) * r
        f[1] += (dy / d) * r
      }
      // leichter Zug zur Mitte der Arbeitsfläche, damit nichts davontreibt
      f[0] += (mx - k.x) * 0.02
      f[1] += (my - k.y) * 0.02
    }
    // Anziehung entlang der Verbindungen
    for (const v of kanten) {
      const p = nach.get(v.von)!
      const q = nach.get(v.nach)!
      const dx = q.x - p.x
      const dy = q.y - p.y
      const d = Math.max(1, Math.hypot(dx, dy))
      const z = (d * d) / ideal
      if (!p.fest) {
        const f = kraft.get(p.e.id)!
        f[0] += (dx / d) * z
        f[1] += (dy / d) * z
      }
      if (!q.fest) {
        const f = kraft.get(q.e.id)!
        f[0] -= (dx / d) * z
        f[1] -= (dy / d) * z
      }
    }
    for (const k of beweglich) {
      const [fx, fy] = kraft.get(k.e.id)!
      const d = Math.hypot(fx, fy)
      if (d < 1e-9) continue
      const w = Math.min(d, temp)
      k.x += (fx / d) * w
      k.y += (fy / d) * w
    }
  }
  // In die Arbeitsfläche einpassen: zu Weites zusammenschieben (je Richtung), dann mittig hineinlegen
  const platzB = a.x + a.b - RAND - links
  const platzH = a.y + a.h - RAND - oben
  const spanne = () => {
    const xs = beweglich.map((k) => k.x)
    const ys = beweglich.map((k) => k.y)
    return { cx: (Math.min(...xs) + Math.max(...xs)) / 2, cy: (Math.min(...ys) + Math.max(...ys)) / 2, sx: Math.max(...xs) - Math.min(...xs), sy: Math.max(...ys) - Math.min(...ys) }
  }
  const maxB = Math.max(...beweglich.map((k) => k.b))
  const maxH = Math.max(...beweglich.map((k) => k.h))
  const sp = spanne()
  const fx = sp.sx > 0 ? Math.min(1, Math.max(0.1, (platzB - maxB) / sp.sx)) : 1
  const fy = sp.sy > 0 ? Math.min(1, Math.max(0.1, (platzH - maxH) / sp.sy)) : 1
  const zielX = links + platzB / 2
  const zielY = oben + platzH / 2
  for (const k of beweglich) {
    k.x = zielX + (k.x - sp.cx) * fx
    k.y = zielY + (k.y - sp.cy) * fy
  }
  // Überlappungen auflösen (mit Luft für die Beschriftung der Pfeile); feste Begriffe werden umgangen
  const luft = 48
  for (let s = 0; s < 120; s++) {
    let bewegt = false
    for (let i = 0; i < knoten.length; i++) {
      for (let n = i + 1; n < knoten.length; n++) {
        const p = knoten[i]
        const q = knoten[n]
        if (p.fest && q.fest) continue
        const ox = (p.b + q.b) / 2 + luft - Math.abs(p.x - q.x)
        const oy = (p.h + q.h) / 2 + luft - Math.abs(p.y - q.y)
        if (ox <= 0 || oy <= 0) continue
        bewegt = true
        const anteilP = p.fest ? 0 : q.fest ? 1 : 0.5
        const anteilQ = 1 - anteilP
        if (ox < oy) {
          const sx = p.x < q.x || (p.x === q.x && i < n) ? -1 : 1
          p.x += sx * ox * anteilP
          q.x -= sx * ox * anteilQ
        } else {
          const sy = p.y < q.y || (p.y === q.y && i < n) ? -1 : 1
          p.y += sy * oy * anteilP
          q.y -= sy * oy * anteilQ
        }
      }
    }
    if (!bewegt) break
  }
  // links und oben nie über den Rand der Arbeitsfläche
  const l = Math.min(...beweglich.map((k) => k.x - k.b / 2))
  const r = Math.max(...beweglich.map((k) => k.x + k.b / 2))
  const o = Math.min(...beweglich.map((k) => k.y - k.h / 2))
  const u = Math.max(...beweglich.map((k) => k.y + k.h / 2))
  const dx = Math.max(0, links - l)
  const dy = Math.max(0, oben - o)
  const vorher: Element[] = []
  const nachher: Element[] = []
  for (const k of beweglich) {
    const [kl, ko] = rahmen(k.e)
    const vx = r2(k.x - k.b / 2 + dx - kl)
    const vy = r2(k.y - k.h / 2 + dy - ko)
    if (Math.abs(vx) < 0.5 && Math.abs(vy) < 0.5) continue
    vorher.push(k.e)
    nachher.push(k.e.art === 'zettel' ? { ...k.e, x: r2(k.e.x + vx), y: r2(k.e.y + vy) } : verschoben(k.e, vx, vy))
  }
  // Abschnitt wächst, wenn es nicht passt (rechts und unten)
  const neuB = Math.max(a.b, r2(r + dx + RAND - a.x))
  const neuH = Math.max(a.h, r2(u + dy + RAND - a.y))
  if (nachher.length && (neuB > a.b + 0.5 || neuH > a.h + 0.5)) {
    vorher.unshift(a)
    nachher.unshift({ ...a, b: neuB, h: neuH })
  }
  return { vorher, nachher }
}

/** Befehl zum Aufräumen der Concept Map, in der das Element liegt (oder null) */
export function aufraeumenBefehl(elemente: Element[], id: string): Befehl | null {
  const a = conceptVon(elemente, id)
  if (!a) return null
  const { vorher, nachher } = aufraeumen(elemente, a.id)
  return nachher.length ? { art: 'ersetzen', vorher, nachher } : null
}

// ---------- Mitmachen (Etappe K3) ----------

/** Stand der Concept Maps einer Seite: Begriffe mit Text, davon ohne Pfeil; Pfeile, davon ohne Verbindungswort */
export type ConceptStand = { begriffe: number; ohnePfeil: number; pfeile: number; ohneWort: number }

/** Zählt nur, bewertet nichts. null, wenn auf der Seite keine Concept Map liegt. */
export function conceptStand(elemente: Element[]): ConceptStand | null {
  const maps = elemente.filter(istConcept)
  if (!maps.length) return null
  const ids = new Set<string>()
  for (const a of maps) for (const b of begriffeIn(elemente, a)) if (b.text?.trim()) ids.add(b.id)
  const pfeile = conceptVerbinder(elemente)
  const angebunden = new Set(pfeile.flatMap((v) => [v.von, v.nach]))
  return {
    begriffe: ids.size,
    ohnePfeil: [...ids].filter((id) => !angebunden.has(id)).length,
    pfeile: pfeile.length,
    ohneWort: pfeile.filter((v) => !v.beschriftung?.trim()).length,
  }
}

const anzahl = (n: number, eins: string, mehr: string) => `${n} ${n === 1 ? eins : mehr}`

/** Zeile für das Schülergerät: was noch fehlt – oder dass alles verbunden und beschriftet ist */
export function standText(s: ConceptStand): string {
  if (!s.begriffe) return 'Noch keine Begriffe'
  const teile: string[] = []
  if (s.ohnePfeil) teile.push(`Noch ${anzahl(s.ohnePfeil, 'Begriff', 'Begriffe')} ohne Pfeil`)
  if (s.ohneWort) teile.push(`${anzahl(s.ohneWort, 'Pfeil', 'Pfeile')} ohne Wort`)
  return teile.length ? teile.join(' · ') : 'Alle Begriffe verbunden und beschriftet'
}

/** Kurzform für die Übersicht der Lehrkraft: „8/12 verbunden · 2 ohne Wort“ */
export function standKurz(s: ConceptStand): string {
  const teile = [`${s.begriffe - s.ohnePfeil}/${s.begriffe} verbunden`]
  if (s.ohneWort) teile.push(`${s.ohneWort} ohne Wort`)
  return teile.join(' · ')
}

/**
 * Rahmen der Concept Maps für das Schülergerät sperren: Leitfrage und Abschnitt lassen sich dort weder
 * verschieben noch löschen noch umschreiben (Schüler können nicht entsperren). Begriffe und Pfeile bleiben frei.
 */
export function sperreRahmen(elemente: Element[]): Element[] {
  return elemente.some((e) => istConcept(e) && !e.gesperrt) ? elemente.map((e) => (istConcept(e) && !e.gesperrt ? { ...e, gesperrt: true as const } : e)) : elemente
}

/** Beim Übernehmen auf die Klassentafel: Rahmen der Concept Maps wieder frei */
export function entsperreRahmen(elemente: Element[]): Element[] {
  return elemente.some((e) => istConcept(e) && e.gesperrt)
    ? elemente.map((e) => {
        if (!istConcept(e) || !e.gesperrt) return e
        const { gesperrt: _g, ...rest } = e
        return rest
      })
    : elemente
}

// ---------- Andocken: Begriff an einen anderen ziehen (Wunsch der Lehrkraft, 21.12.2026) ----------

/** So lange (ms) muss ein gezogener Begriff nah an einem anderen verweilen, bis der sich färbt */
export const ANDOCK_HALTEN = 500
/** Fangabstand in Bildschirm-Pixeln zwischen den Rändern zweier Begriffe */
export const ANDOCK_NAH = 48
/** Abstand der Ränder nach dem Andocken: Platz für Pfeil und Verbindungswort (waagerecht / senkrecht) */
const ANDOCK_ABSTAND: [number, number] = [170, 110]

/**
 * Begriff, an den der gezogene (allein, um dx/dy verschoben) andocken würde: ein anderer Block derselben Concept Map,
 * dessen Rand höchstens `fang` (Tafel-Einheiten) entfernt ist oder der berührt wird; der nächste gewinnt.
 * null, wenn es keinen gibt oder es den Pfeil in dieser Richtung schon gibt.
 */
export function andockZiel(elemente: Element[], id: string, dx: number, dy: number, fang: number): string | null {
  const e = elemente.find((x) => x.id === id)
  if (!e || !istBlock(e) || e.gesperrt) return null
  const a = conceptVon(elemente, id)
  if (!a) return null
  const [l, o, r, u] = rahmen(verschiebe(e, dx, dy))
  let best: string | null = null
  let bestAbstand = Infinity
  for (const b of begriffeIn(elemente, a)) {
    if (b.id === id || b.gesperrt) continue
    const [bl, bo, br, bu] = rahmen(b)
    const abstand = Math.hypot(Math.max(0, bl - r, l - br), Math.max(0, bo - u, o - bu))
    if (abstand > fang || abstand >= bestAbstand) continue
    if (elemente.some((v) => v.art === 'verbinder' && v.von === id && v.nach === b.id)) continue
    best = b.id
    bestAbstand = abstand
  }
  return best
}

/**
 * Gezogenen Begriff an `zielId` andocken: er rückt auf Abstand (auf der Seite, von der er kam; ragt das links/oben über
 * den Abschnitt, auf die andere Seite) und bekommt einen Pfeil zum Ziel. Rechts/unten wächst der Abschnitt mit.
 * Ein Befehl (ein Rückgängig-Schritt).
 */
export function andockenBefehl(elemente: Element[], id: string, zielId: string, dx: number, dy: number): { befehl: Befehl; verbinder: Verbinder } | null {
  const e = elemente.find((x) => x.id === id)
  const z = elemente.find((x) => x.id === zielId)
  const a = conceptVon(elemente, id)
  if (!e || !z || !istBlock(e) || !istBlock(z) || !a || id === zielId) return null
  if (elemente.some((v) => v.art === 'verbinder' && v.von === id && v.nach === zielId)) return null
  const gezogen = verschiebe(e, dx, dy)
  const [l, o, r, u] = rahmen(gezogen)
  const [zl, zo, zr, zu] = rahmen(z)
  const [b, h] = [r - l, u - o]
  const [mx, my] = [(l + r) / 2 - (zl + zr) / 2, (o + u) / 2 - (zo + zu) / 2]
  const waagerecht = Math.abs(mx) / (b + (zr - zl)) >= Math.abs(my) / (h + (zu - zo))
  let [nl, no] = [l, o]
  if (waagerecht) {
    nl = mx >= 0 ? zr + ANDOCK_ABSTAND[0] : zl - ANDOCK_ABSTAND[0] - b
    if (nl < a.x + RAND) nl = zr + ANDOCK_ABSTAND[0]
    no = Math.max(o, a.y + KOPF)
  } else {
    no = my >= 0 ? zu + ANDOCK_ABSTAND[1] : zo - ANDOCK_ABSTAND[1] - h
    if (no < a.y + KOPF) no = zu + ANDOCK_ABSTAND[1]
    nl = Math.max(l, a.x + RAND)
  }
  const neu = verschiebe(e, r2(dx + nl - l), r2(dy + no - o))
  const v = neuerVerbinder(neu, z, { farbe: PFEIL_FARBE, staerke: 3 })
  const vorher: Element[] = [e]
  const nachher: Element[] = [neu]
  const [, , nr, nu] = rahmen(neu)
  const neuB = Math.max(a.b, r2(nr + RAND - a.x))
  const neuH = Math.max(a.h, r2(nu + RAND - a.y))
  if (neuB > a.b + 0.5 || neuH > a.h + 0.5) {
    vorher.unshift(a)
    nachher.unshift({ ...a, b: neuB, h: neuH })
  }
  return { befehl: { art: 'mehrere', schritte: [{ art: 'ersetzen', vorher, nachher }, { art: 'hinzufuegen', elemente: [v] }] }, verbinder: v }
}
