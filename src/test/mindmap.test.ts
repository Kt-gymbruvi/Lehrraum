// Mindmap (SPEC-maps, Etappe K1): Baum, Knoten anlegen, Ordnen, Zuklappen, Löschen mit Unterpunkten, Format.
import { describe, expect, it } from 'vitest'
import { anwenden, entfernenBefehl, rueckgaengig, ausfuehren, leererVerlauf } from '../kern/befehle.ts'
import { rahmen } from '../kern/geometrie.ts'
import {
  ASTFARBEN, KERN_FARBE, astFarbe, baumAb, istKern, klappBefehl, knotenDazu, mindmapVon, mitUnterpunkten, neueMindmap,
  ordne, ordnenBefehl, plaketteBei, plaketten, seiteVon, sichtbar, textBefehl, verborgen,
} from '../kern/mindmap.ts'
import { pruefeTafel, TAFEL_SCHEMA, type Element, type Form } from '../kern/modell.ts'

const mitte = (f: Element): [number, number] => {
  const [l, o, r, u] = rahmen(f)
  return [(l + r) / 2, (o + u) / 2]
}
const form = (el: Element[], id: string) => el.find((e) => e.id === id) as Form

/** Legt nacheinander Knoten an: Liste von [an welcher Kennung, wie, Text]; liefert Elemente und neue Kennungen */
function baue(schritte: [number | 'kern', 'kind' | 'daneben', string][]) {
  const kern = neueMindmap('Fotosynthese', [0, 0])
  let el: Element[] = [kern]
  const ids: string[] = []
  for (const [an, wie, text] of schritte) {
    const r = knotenDazu(el, an === 'kern' ? kern.id : ids[an], wie)!
    el = anwenden(el, r.befehl)
    el = anwenden(el, textBefehl(el, r.id, text)!)
    ids.push(r.id)
  }
  return { kern, el, ids }
}

/** Überlappen sich zwei Knoten? */
function ueberlappen(el: Element[]): boolean {
  const k = el.filter((e) => e.art === 'form').map(rahmen)
  return k.some((a, i) => k.some((b, j) => j > i && a[0] < b[2] - 0.5 && b[0] < a[2] - 0.5 && a[1] < b[3] - 0.5 && b[1] < a[3] - 0.5))
}

describe('Mindmap anlegen', () => {
  it('Kern: Pille, kräftig grün, markiert, um die Stelle zentriert, breit genug für das Thema', () => {
    const k = neueMindmap('Zellatmung und Gärung', [500, 300])
    expect(k).toMatchObject({ form: 'pille', gefuellt: true, farbe: KERN_FARBE, map: 'kern', text: 'Zellatmung und Gärung' })
    expect(mitte(k)[0]).toBeCloseTo(500)
    expect(mitte(k)[1]).toBeCloseTo(300)
    expect(istKern(k)).toBe(true)
    expect(Math.abs(k.x2 - k.x1)).toBeGreaterThan(240)
  })

  it('Hauptäste wechseln die Seite und bekommen eigene Farben; Unterpunkte erben Farbe und Seite', () => {
    const { kern, el, ids } = baue([['kern', 'kind', 'Licht'], ['kern', 'kind', 'Wasser'], [0, 'kind', 'Chlorophyll'], ['kern', 'kind', 'CO₂']])
    const b = baumAb(el, kern)
    expect(b.kinder.get(kern.id)).toHaveLength(3)
    expect(seiteVon(b, ids[0])).toBe(1)
    expect(seiteVon(b, ids[1])).toBe(-1)
    expect(form(el, ids[0]).farbe).toBe(ASTFARBEN[0])
    expect(form(el, ids[1]).farbe).toBe(ASTFARBEN[1])
    expect(form(el, ids[2]).farbe).toBe(ASTFARBEN[0]) // Unterpunkt von „Licht“
    expect(seiteVon(b, ids[2])).toBe(1)
    expect(mitte(form(el, ids[2]))[0]).toBeGreaterThan(mitte(form(el, ids[0]))[0])
    // Äste: ohne Spitzen, Hauptast kräftiger als Unterpunkt
    const v0 = b.kante.get(ids[0])!
    const v2 = b.kante.get(ids[2])!
    expect(v0.spitzen).toBe('keine')
    expect(v0.staerke).toBeGreaterThan(v2.staerke)
  })

  it('„Daneben“ legt ein Geschwister direkt darunter an; am Kern ist es ein Unterpunkt', () => {
    const { kern, el, ids } = baue([['kern', 'kind', 'A'], [0, 'kind', 'A1'], [1, 'daneben', 'A2'], [1, 'daneben', 'A1b'], ['kern', 'daneben', 'B']])
    const b = baumAb(el, kern)
    expect(b.kinder.get(ids[0])).toEqual([ids[1], ids[2], ids[3]])
    const y = (i: number) => mitte(form(el, ids[i]))[1]
    expect(y(1)).toBeLessThan(y(3)) // A1b steht direkt unter A1 …
    expect(y(3)).toBeLessThan(y(2)) // … und vor A2
    expect(b.eltern.get(ids[4])).toBe(kern.id)
  })

  it('Ordnen: keine Überlappung, Kern bleibt stehen, beide Seiten ungefähr gleich hoch', () => {
    const schritte: [number | 'kern', 'kind' | 'daneben', string][] = []
    for (let i = 0; i < 6; i++) schritte.push(['kern', 'kind', `Ast ${i} mit etwas längerem Text`])
    for (let i = 0; i < 6; i++) schritte.push([i, 'kind', `Punkt ${i}`], [i, 'kind', `Noch einer ${i}`])
    const { kern, el } = baue(schritte)
    expect(ueberlappen(el)).toBe(false)
    expect(mitte(form(el, kern.id))).toEqual(mitte(kern))
    // ein zweites Ordnen ändert nichts mehr
    expect(ordne(el, kern.id).nachher).toHaveLength(0)
    const b = baumAb(el, kern)
    const mains = b.kinder.get(kern.id)!
    expect(mains.filter((m) => seiteVon(b, m) === 1)).toHaveLength(3)
  })

  it('Von Hand verschoben: bleibt bis zum nächsten Ordnen; die Höhe bestimmt die Reihenfolge', () => {
    const { kern, el, ids } = baue([['kern', 'kind', 'A'], ['kern', 'kind', 'B'], ['kern', 'kind', 'C']])
    // C (rechts unten) ganz nach oben schieben → nach dem Ordnen steht C über A
    const c = form(el, ids[2])
    const geschoben = anwenden(el, { art: 'ersetzen', vorher: [c], nachher: [{ ...c, y1: c.y1 - 1000, y2: c.y2 - 1000 }] })
    const geordnet = anwenden(geschoben, ordnenBefehl(geschoben, kern.id)!)
    expect(mitte(form(geordnet, ids[2]))[1]).toBeLessThan(mitte(form(geordnet, ids[0]))[1])
    expect(ueberlappen(geordnet)).toBe(false)
  })

  it('Gesperrte Knoten bewegt das Ordnen nicht', () => {
    const { kern, el, ids } = baue([['kern', 'kind', 'A'], ['kern', 'kind', 'B']])
    const a = form(el, ids[0])
    const fest = anwenden(el, { art: 'ersetzen', vorher: [a], nachher: [{ ...a, x1: a.x1 + 400, x2: a.x2 + 400, gesperrt: true }] })
    expect(ordnenBefehl(fest, kern.id)).toBeNull()
  })

  it('Anlegen samt Ordnen ist ein Schritt: einmal Rückgängig nimmt beides zurück', () => {
    const { el, ids } = baue([['kern', 'kind', 'A']])
    const r = knotenDazu(el, ids[0], 'daneben')!
    const v = ausfuehren(el, leererVerlauf(), r.befehl)
    expect(v.elemente.some((e) => e.id === r.id)).toBe(true)
    const z = rueckgaengig(v.elemente, v.verlauf)
    expect(z.elemente.map((e) => e.id)).toEqual(el.map((e) => e.id))
    expect(JSON.stringify(z.elemente)).toBe(JSON.stringify(el))
  })

  it('Ein Text macht den Knoten breiter (bis zur Höchstbreite) und lange Texte höher', () => {
    const { el, ids } = baue([['kern', 'kind', 'kurz'], ['kern', 'kind', 'ein ziemlich langer Text über die lichtabhängige Reaktion der Fotosynthese']])
    const kurz = form(el, ids[0])
    const lang = form(el, ids[1])
    expect(Math.abs(lang.x2 - lang.x1)).toBeGreaterThan(Math.abs(kurz.x2 - kurz.x1))
    expect(Math.abs(lang.x2 - lang.x1)).toBeLessThanOrEqual(320)
    expect(Math.abs(lang.y2 - lang.y1)).toBeGreaterThan(Math.abs(kurz.y2 - kurz.y1))
  })
})

describe('Was zu einer Mindmap gehört', () => {
  it('Gewöhnliche Blöcke mit Verbindern sind keine Mindmap', () => {
    const a: Form = { art: 'form', id: 'a', form: 'rechteck', x1: 0, y1: 0, x2: 100, y2: 50, farbe: '#111111', staerke: 2 }
    const b: Form = { ...a, id: 'b', x1: 300, x2: 400 }
    const v: Element = { art: 'verbinder', id: 'v', von: 'a', nach: 'b', punkte: [[100, 25], [300, 25]], farbe: '#111111', staerke: 2 }
    expect(mindmapVon([a, b, v], 'a')).toBeNull()
    expect(knotenDazu([a, b, v], 'a', 'kind')).toBeNull()
  })

  it('Kreise und zweite Eltern: jeder Knoten zählt nur einmal', () => {
    const { kern, el, ids } = baue([['kern', 'kind', 'A'], [0, 'kind', 'A1']])
    const quer: Element = { art: 'verbinder', id: 'quer', von: ids[1], nach: kern.id, punkte: [[0, 0], [1, 1]], farbe: '#111111', staerke: 2 }
    const doppelt: Element = { art: 'verbinder', id: 'doppelt', von: kern.id, nach: ids[1], punkte: [[0, 0], [1, 1]], farbe: '#111111', staerke: 2 }
    const b = baumAb([...el, quer, doppelt], kern)
    expect(b.knoten.size).toBe(3)
    expect(b.eltern.get(ids[1])).toBe(kern.id) // zuerst erreicht über den direkten Weg (Breite zuerst)
  })
})

describe('Zuklappen', () => {
  it('versteckt Unterpunkte samt Ästen, zeigt eine Plakette mit der Zahl und nimmt beim Ordnen keinen Platz ein', () => {
    const { kern, el, ids } = baue([['kern', 'kind', 'A'], [0, 'kind', 'A1'], [0, 'kind', 'A2'], [1, 'kind', 'A1a'], ['kern', 'kind', 'B'], ['kern', 'kind', 'C']])
    const zu = anwenden(el, klappBefehl(el, ids[0])!)
    expect(form(zu, ids[0]).zu).toBe(true)
    const weg = verborgen(zu)
    for (const i of [1, 2, 3]) expect(weg.has(ids[i])).toBe(true)
    expect(weg.has(ids[0])).toBe(false)
    const b = baumAb(zu, kern)
    expect(weg.has(b.kante.get(ids[1])!.id)).toBe(true)
    expect(sichtbar(zu).some((e) => e.id === ids[1])).toBe(false)
    expect(sichtbar(el)).toBe(el)
    const p = plaketten(zu)
    expect(p).toHaveLength(1)
    expect(p[0]).toMatchObject({ id: ids[0], n: 3 })
    expect(plaketteBei(zu, p[0].x, p[0].y)).toBe(ids[0])
    expect(p[0].x).toBeGreaterThan(Math.max(form(zu, ids[0]).x1, form(zu, ids[0]).x2)) // außen (rechts)
    // Aufklappen bringt alles zurück, ohne Überlappung
    const auf = anwenden(zu, klappBefehl(zu, ids[0])!)
    expect(form(auf, ids[0]).zu).toBeUndefined()
    expect(verborgen(auf).size).toBe(0)
    expect(ueberlappen(auf)).toBe(false)
  })

  it('Ohne Unterpunkte gibt es nichts zu klappen', () => {
    const { el, ids } = baue([['kern', 'kind', 'A']])
    expect(klappBefehl(el, ids[0])).toBeNull()
  })
})

describe('Löschen und Farbe', () => {
  it('Ein Knoten nimmt beim Löschen seine Unterpunkte (und ihre Äste) mit', () => {
    const { el, ids } = baue([['kern', 'kind', 'A'], [0, 'kind', 'A1'], [1, 'kind', 'A1a'], ['kern', 'kind', 'B']])
    const alle = mitUnterpunkten(el, [ids[0]])
    expect(new Set(alle)).toEqual(new Set([ids[0], ids[1], ids[2]]))
    const danach = anwenden(el, entfernenBefehl(el, alle)!)
    expect(danach.some((e) => e.art === 'verbinder' && (e.nach === ids[1] || e.nach === ids[0]))).toBe(false)
    expect(danach.some((e) => e.id === ids[3])).toBe(true)
  })

  it('Farbe am Hauptast färbt Unterpunkte und Äste mit', () => {
    const { el, ids } = baue([['kern', 'kind', 'A'], [0, 'kind', 'A1'], ['kern', 'kind', 'B']])
    const { vorher, nachher } = astFarbe(el, ids[0], '#c62828')
    expect(vorher.length).toBe(4) // A, A1 und ihre beiden Äste
    expect(nachher.every((e) => 'farbe' in e && e.farbe === '#c62828')).toBe(true)
  })
})

describe('Format (Version 23)', () => {
  it('Markierung und Zuklappen bleiben beim Speichern; Version 22 wird übernommen', () => {
    const { el, ids } = baue([['kern', 'kind', 'A'], [0, 'kind', 'A1']])
    const zu = anwenden(el, klappBefehl(el, ids[0])!)
    const roh = (version: number) => JSON.parse(JSON.stringify({ schema: TAFEL_SCHEMA, version, id: 't', titel: 'T', format: '16:9', seiten: [{ id: 's', elemente: zu }], seiteNr: 0, kamera: { x: 0, y: 0, zoom: 1 }, fenster: [] }))
    const t = pruefeTafel(roh(23))!
    expect(t.version).toBe(23)
    expect(t.seiten[0].elemente.find((e) => e.art === 'form' && e.map === 'kern')).toBeTruthy()
    expect((t.seiten[0].elemente.find((e) => e.id === ids[0]) as Form).zu).toBe(true)
    // Version 22 kannte die Felder nicht – sie werden einfach übernommen, wie sie da stehen
    expect(pruefeTafel(roh(22))!.version).toBe(23)
    expect(pruefeTafel(roh(24))).toBeNull()
  })
})

describe('Reihenfolge', () => {
  it('Äste liegen unter allen Knoten der Mindmap, auch unter älteren', () => {
    const { el } = baue([['kern', 'kind', 'A'], ['kern', 'kind', 'B'], [0, 'kind', 'A1'], [1, 'kind', 'B1']])
    const ersterKnoten = el.findIndex((e) => e.art === 'form')
    const letzterAst = el.map((e) => e.art).lastIndexOf('verbinder')
    expect(letzterAst).toBeLessThan(ersterKnoten)
  })
})

describe('Umhängen (Ziehen auf einen anderen Knoten)', () => {
  it('Knoten samt Unterpunkten wird Unterpunkt des Ziels: Ast, Farbe, Stärke, ein Befehl, geordnet', async () => {
    const { umhaengenBefehl, kannUmhaengen } = await import('../kern/mindmap.ts')
    // Kern → A (A1, A2), Kern → B
    const { kern, el, ids } = baue([['kern', 'kind', 'Interspezifisch'], [0, 'kind', 'Räuber-Beute'], [1, 'daneben', 'Symbiose'], ['kern', 'kind', 'Biotisch']])
    const [a, a1, a2, bio] = ids
    expect(kannUmhaengen(el, a, bio)).toBe(true)
    expect(kannUmhaengen(el, a, a1)).toBe(false) // nicht unter die eigenen Unterpunkte
    expect(kannUmhaengen(el, kern.id, bio)).toBe(false) // der Kern bleibt
    expect(kannUmhaengen(el, a, a)).toBe(false)
    expect(kannUmhaengen(el, a, kern.id)).toBe(false) // hängt schon dort
    const befehl = umhaengenBefehl(el, a, bio)!
    const danach = anwenden(el, befehl)
    const b = baumAb(danach, form(danach, kern.id))
    expect(b.eltern.get(a)).toBe(bio)
    expect(b.eltern.get(a1)).toBe(a)
    expect(b.eltern.get(a2)).toBe(a)
    expect(b.tiefe.get(a1)).toBe(3)
    const farbeBio = form(danach, bio).farbe
    expect([a, a1, a2].every((k) => form(danach, k).farbe === farbeBio)).toBe(true)
    expect(b.kante.get(a)!.staerke).toBe(4)
    expect(b.kante.get(a1)!.staerke).toBe(3)
    expect(ueberlappen(danach)).toBe(false)
    // ein Rückgängig stellt alles wieder her
    let v = leererVerlauf()
    const z = ausfuehren(el, v, befehl)
    v = z.verlauf
    expect(JSON.stringify(rueckgaengig(z.elemente, v)!.elemente)).toBe(JSON.stringify(el))
  })

  it('reiht sich hinter vorhandenen Unterpunkten ein und klappt ein zugeklapptes Ziel auf', async () => {
    const { umhaengenBefehl } = await import('../kern/mindmap.ts')
    const { kern, el: start, ids } = baue([['kern', 'kind', 'Biotisch'], [0, 'kind', 'Konkurrenz'], ['kern', 'kind', 'Parasitismus']])
    const [bio, konk, para] = ids
    const el = anwenden(start, klappBefehl(start, bio)!)
    const danach = anwenden(el, umhaengenBefehl(el, para, bio)!)
    const b = baumAb(danach, form(danach, kern.id))
    expect(b.kinder.get(bio)).toEqual([konk, para].filter((k) => b.kinder.get(bio)!.includes(k)))
    expect(b.kinder.get(bio)).toHaveLength(2)
    expect(mitte(form(danach, para))[1]).toBeGreaterThan(mitte(form(danach, konk))[1]) // dahinter (unten)
    expect(form(danach, bio).zu).toBeUndefined()
  })
})
