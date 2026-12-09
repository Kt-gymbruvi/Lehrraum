// Ausrichten und Aufräumen an der Auswahl (ab zwei Elementen): Kanten oder Mitten auf eine Linie bringen, gleich
// verteilen, als Raster ordnen. Eine Gruppe bewegt sich als Ganzes; Verbinder werden nicht selbst bewegt, sie
// laufen über `nachziehen` mit. Reine Logik; das Ergebnis ist ein Paar vorher/nachher für den Befehl „ersetzen“.
import { rahmen, verschoben } from './geometrie.ts'
import type { Element } from './modell.ts'

export type Ausrichtung = 'links' | 'mitteX' | 'rechts' | 'oben' | 'mitteY' | 'unten'
export type Aufraeumen = Ausrichtung | 'verteilenX' | 'verteilenY' | 'raster'

/** Abstand zwischen den Feldern beim Ordnen als Raster (Tafel-Einheiten) */
export const RASTER_LUECKE = 40

type Einheit = { glieder: Element[]; r: [number, number, number, number] }

/** Die Einheiten der Auswahl: jede Gruppe zusammen, sonst jedes Element; Verbinder zählen nicht */
export function einheiten(gewaehlt: Element[]): Einheit[] {
  const nachGruppe = new Map<string, Element[]>()
  const liste: Element[][] = []
  for (const e of gewaehlt) {
    if (e.art === 'verbinder') continue
    if (e.gruppe) {
      const g = nachGruppe.get(e.gruppe)
      if (g) g.push(e)
      else {
        const neu = [e]
        nachGruppe.set(e.gruppe, neu)
        liste.push(neu)
      }
    } else liste.push([e])
  }
  return liste.map((glieder) => {
    const rs = glieder.map(rahmen)
    return { glieder, r: [Math.min(...rs.map((r) => r[0])), Math.min(...rs.map((r) => r[1])), Math.max(...rs.map((r) => r[2])), Math.max(...rs.map((r) => r[3]))] }
  })
}

/** Lässt sich so aufräumen? Ausrichten und Raster ab zwei Einheiten, Verteilen ab drei */
export function kannAufraeumen(gewaehlt: Element[], wie: Aufraeumen): boolean {
  const n = einheiten(gewaehlt).length
  return wie === 'verteilenX' || wie === 'verteilenY' ? n >= 3 : n >= 2
}

/** Verschiebung jeder Einheit */
function verschiebungen(es: Einheit[], wie: Aufraeumen): [number, number][] {
  const l = Math.min(...es.map((e) => e.r[0]))
  const o = Math.min(...es.map((e) => e.r[1]))
  const r = Math.max(...es.map((e) => e.r[2]))
  const u = Math.max(...es.map((e) => e.r[3]))
  const b = (e: Einheit) => e.r[2] - e.r[0]
  const h = (e: Einheit) => e.r[3] - e.r[1]
  switch (wie) {
    case 'links': return es.map((e) => [l - e.r[0], 0])
    case 'rechts': return es.map((e) => [r - e.r[2], 0])
    case 'mitteX': return es.map((e) => [(l + r) / 2 - (e.r[0] + e.r[2]) / 2, 0])
    case 'oben': return es.map((e) => [0, o - e.r[1]])
    case 'unten': return es.map((e) => [0, u - e.r[3]])
    case 'mitteY': return es.map((e) => [0, (o + u) / 2 - (e.r[1] + e.r[3]) / 2])
    case 'verteilenX':
    case 'verteilenY': {
      const x = wie === 'verteilenX'
      const lage = (e: Einheit) => (x ? e.r[0] : e.r[1])
      const mass = x ? b : h
      const folge = es.map((e, i) => ({ e, i })).sort((a, c) => lage(a.e) - lage(c.e) || a.i - c.i)
      const anfang = x ? l : o
      const ende = x ? r : u
      const luecke = (ende - anfang - es.reduce((s, e) => s + mass(e), 0)) / (es.length - 1)
      const ziel = new Array<[number, number]>(es.length)
      let pos = anfang
      for (const { e, i } of folge) {
        ziel[i] = x ? [pos - e.r[0], 0] : [0, pos - e.r[1]]
        pos += mass(e) + luecke
      }
      return ziel
    }
    case 'raster': {
      // Lesereihenfolge: nach Zeilen (Mitte, grob auf halbe Höhe gerundet), dann von links nach rechts
      const zeile = Math.max(1, Math.max(...es.map(h)) / 2)
      const folge = es.map((e, i) => ({ e, i })).sort((a, c) => Math.round((a.e.r[1] + a.e.r[3]) / 2 / zeile) - Math.round((c.e.r[1] + c.e.r[3]) / 2 / zeile) || a.e.r[0] - c.e.r[0] || a.i - c.i)
      const spalten = Math.ceil(Math.sqrt(es.length))
      const fb = Math.max(...es.map(b))
      const fh = Math.max(...es.map(h))
      const ziel = new Array<[number, number]>(es.length)
      folge.forEach(({ e, i }, k) => {
        const zx = l + (k % spalten) * (fb + RASTER_LUECKE) + (fb - b(e)) / 2
        const zy = o + Math.floor(k / spalten) * (fh + RASTER_LUECKE) + (fh - h(e)) / 2
        ziel[i] = [zx - e.r[0], zy - e.r[1]]
      })
      return ziel
    }
  }
}

/** Die Auswahl aufräumen: nur, was sich bewegt (leer, wenn nichts zu tun ist) */
export function raeumeAuf(gewaehlt: Element[], wie: Aufraeumen): { vorher: Element[]; nachher: Element[] } {
  if (!kannAufraeumen(gewaehlt, wie)) return { vorher: [], nachher: [] }
  const es = einheiten(gewaehlt)
  const vs = verschiebungen(es, wie)
  const vorher: Element[] = []
  const nachher: Element[] = []
  es.forEach((e, i) => {
    const [dx, dy] = vs[i]
    if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return
    for (const g of e.glieder) {
      vorher.push(g)
      nachher.push(verschoben(g, dx, dy))
    }
  })
  return { vorher, nachher }
}
