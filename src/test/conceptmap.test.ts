// Concept Map (SPEC-maps, Etappe K2): Anlegen mit Leitfrage und Begriffspool, Zugehörigkeit, Verbinden,
// Vorschläge, Fragezeichen, Aufräumen, Format.
import { describe, expect, it } from 'vitest'
import { anwenden, ausfuehren, leererVerlauf, rueckgaengig } from '../kern/befehle.ts'
import { rahmen } from '../kern/geometrie.ts'
import {
  CONCEPT_FARBE, MAX_BEGRIFFE, VORSCHLAEGE, aufraeumen, aufraeumenBefehl, begriffeIn, begriffsListe, conceptVon, fragen, istBegriff,
  neueConceptMap, verbindeBefehl, vorschlaege,
} from '../kern/conceptmap.ts'
import { pruefeTafel, TAFEL_SCHEMA, type Abschnitt, type Element, type Form, type Verbinder } from '../kern/modell.ts'
import { neuerVerbinder } from '../kern/verbinder.ts'

const BEGRIFFE = ['Chloroplast', 'Licht', 'Glucose', 'Sauerstoff', 'Wasser', 'Kohlenstoffdioxid']

function karte(begriffe = BEGRIFFE) {
  const m = neueConceptMap('Wie baut die Pflanze Zucker auf?', begriffe, [800, 450])
  return { ...m, el: m.elemente as Element[] }
}
function verbinde(el: Element[], von: string, nach: string, beschriftung?: string): Element[] {
  const r = verbindeBefehl(el, von, nach)!
  const v: Verbinder = beschriftung ? { ...r.verbinder, beschriftung } : r.verbinder
  return anwenden(el, { art: 'hinzufuegen', elemente: [v] })
}
const innen = (a: Abschnitt, e: Element) => {
  const [l, o, r, u] = rahmen(e)
  return l >= a.x - 0.5 && o >= a.y - 0.5 && r <= a.x + a.b + 0.5 && u <= a.y + a.h + 0.5
}
function ueberlappen(el: Element[]): boolean {
  const k = el.filter((e) => e.art === 'form').map(rahmen)
  return k.some((a, i) => k.some((b, j) => j > i && a[0] < b[2] - 0.5 && b[0] < a[2] - 0.5 && a[1] < b[3] - 0.5 && b[1] < a[3] - 0.5))
}

describe('Begriffsliste', () => {
  it('eine Zeile je Begriff: getrimmt, ohne leere und doppelte (Groß/klein egal), höchstens 40', () => {
    expect(begriffsListe('  Licht \n\nlicht\nGlucose\r\n  Wasser  ')).toEqual(['Licht', 'Glucose', 'Wasser'])
    expect(begriffsListe(Array.from({ length: 60 }, (_, i) => `B${i}`).join('\n'))).toHaveLength(MAX_BEGRIFFE)
  })
})

describe('Concept Map anlegen', () => {
  it('Abschnitt mit Leitfrage und Marke, Pool links in einer Spalte, alles darin und ohne Überlappung', () => {
    const { abschnitt, begriffe, leer, el } = karte()
    expect(abschnitt).toMatchObject({ titel: 'Wie baut die Pflanze Zucker auf?', map: 'concept', farbe: CONCEPT_FARBE })
    expect(leer).toBeNull()
    expect(begriffe.map((b) => b.text)).toEqual(BEGRIFFE)
    expect(begriffe.every((b) => b.form === 'rechteck' && b.hell)).toBe(true)
    expect(new Set(begriffe.map((b) => b.x1)).size).toBe(1) // eine Spalte
    expect(begriffe.every((b) => innen(abschnitt, b))).toBe(true)
    expect(ueberlappen(el)).toBe(false)
    // links im Abschnitt: rechts bleibt die Arbeitsfläche frei
    expect(Math.max(...begriffe.map((b) => b.x2))).toBeLessThan(abschnitt.x + abschnitt.b / 2)
    // um die Stelle zentriert
    expect(abschnitt.x + abschnitt.b / 2).toBeCloseTo(800)
  })

  it('mehr als 10 Begriffe: mehrere Spalten', () => {
    const { begriffe, abschnitt } = karte(Array.from({ length: 23 }, (_, i) => `Begriff ${i + 1}`))
    expect(new Set(begriffe.map((b) => b.x1)).size).toBe(3)
    expect(begriffe.every((b) => innen(abschnitt, b))).toBe(true)
  })

  it('ohne Leitfrage „Concept Map“, ohne Begriffe ein leerer Begriff in der Mitte', () => {
    const { abschnitt, begriffe, leer } = neueConceptMap('  ', [], [0, 0])
    expect(abschnitt.titel).toBe('Concept Map')
    expect(begriffe).toEqual([])
    expect(leer).not.toBeNull()
    expect(leer!.text).toBeUndefined()
    const [l, o, r, u] = rahmen(leer!)
    expect((l + r) / 2).toBeCloseTo(abschnitt.x + abschnitt.b / 2)
    expect(o).toBeGreaterThan(abschnitt.y)
    expect(u).toBeLessThan(abschnitt.y + abschnitt.h)
  })
})

describe('Zugehörigkeit', () => {
  it('Begriffe und Verbinder darin gehören zur Map, Elemente draußen und gewöhnliche Abschnitte nicht', () => {
    const { abschnitt, begriffe, el: start } = karte()
    let el = verbinde(start, begriffe[0].id, begriffe[1].id)
    const draussen: Form = { ...begriffe[2], id: 'draussen', x1: 5000, x2: 5200, y1: 0, y2: 60 }
    const normal: Abschnitt = { art: 'abschnitt', id: 'normal', x: 4900, y: -100, b: 600, h: 400, titel: '', farbe: '#000000' }
    el = [normal, ...el, draussen]
    el = anwenden(el, { art: 'hinzufuegen', elemente: [neuerVerbinder(begriffe[3], draussen, { farbe: '#000', staerke: 3 })] })
    expect(conceptVon(el, abschnitt.id)?.id).toBe(abschnitt.id)
    expect(conceptVon(el, begriffe[0].id)?.id).toBe(abschnitt.id)
    const innenV = el.find((e) => e.art === 'verbinder' && e.von === begriffe[0].id)!
    const halbV = el.find((e) => e.art === 'verbinder' && e.nach === 'draussen')!
    expect(conceptVon(el, innenV.id)?.id).toBe(abschnitt.id)
    expect(conceptVon(el, halbV.id)).toBeNull()
    expect(conceptVon(el, 'draussen')).toBeNull()
    expect(conceptVon(el, 'normal')).toBeNull()
    expect(istBegriff(el, begriffe[0].id)).toBe(true)
    expect(istBegriff(el, 'draussen')).toBe(false)
    expect(begriffeIn(el, abschnitt)).toHaveLength(BEGRIFFE.length)
  })
})

describe('Verbinden', () => {
  it('Pfeil von A nach B mit Spitze am Ende; nicht doppelt, nicht zu sich selbst', () => {
    const { begriffe, el } = karte()
    const r = verbindeBefehl(el, begriffe[0].id, begriffe[1].id)!
    expect(r.verbinder).toMatchObject({ von: begriffe[0].id, nach: begriffe[1].id })
    expect(r.verbinder.spitzen).toBeUndefined()
    const danach = anwenden(el, r.befehl)
    expect(verbindeBefehl(danach, begriffe[0].id, begriffe[1].id)).toBeNull()
    expect(verbindeBefehl(danach, begriffe[1].id, begriffe[0].id)).not.toBeNull() // Gegenrichtung ist etwas anderes
    expect(verbindeBefehl(danach, begriffe[0].id, begriffe[0].id)).toBeNull()
  })

  it('Fragezeichen nur an unbeschrifteten Verbindungen in der Map, in der Mitte des Verlaufs', () => {
    const { begriffe, el: start } = karte()
    let el = verbinde(start, begriffe[0].id, begriffe[1].id)
    el = verbinde(el, begriffe[1].id, begriffe[2].id, 'bewirkt')
    const f = fragen(el)
    expect(f).toHaveLength(1)
    const v = el.find((e): e is Verbinder => e.art === 'verbinder' && e.von === begriffe[0].id)!
    expect(f[0].id).toBe(v.id)
    expect(f[0].x).toBeCloseTo((v.punkte[0][0] + v.punkte[v.punkte.length - 1][0]) / 2)
  })

  it('Vorschläge: zuletzt benutzte (eigene) zuerst, dann die festen', () => {
    const { begriffe, el: start } = karte()
    let el = verbinde(start, begriffe[0].id, begriffe[1].id, 'wandelt um')
    el = verbinde(el, begriffe[1].id, begriffe[2].id, 'bewirkt')
    el = verbinde(el, begriffe[2].id, begriffe[3].id, 'liefert Energie für')
    expect(vorschlaege(start)).toEqual([...VORSCHLAEGE])
    const v = vorschlaege(el)
    expect(v.slice(0, 2)).toEqual(['liefert Energie für', 'wandelt um'])
    expect(v.slice(2)).toEqual([...VORSCHLAEGE])
  })
})

describe('Aufräumen', () => {
  function netz() {
    const { abschnitt, begriffe, el: start } = karte()
    let el = start
    const [c, l, g, o, w, k] = begriffe.map((b) => b.id)
    for (const [a, b] of [[l, c], [c, g], [c, o], [w, c], [k, c], [w, o]]) el = verbinde(el, a, b)
    return { abschnitt, el, ids: [c, l, g, o, w, k] }
  }

  it('verbundene Begriffe liegen danach in der Arbeitsfläche, ohne Überlappung, im Abschnitt', () => {
    const { abschnitt, el } = netz()
    const b = aufraeumenBefehl(el, abschnitt.id)!
    expect(b).not.toBeNull()
    const danach = anwenden(el, b)
    const a = danach.find((e) => e.id === abschnitt.id) as Abschnitt
    const bl = danach.filter((e) => e.art === 'form')
    expect(ueberlappen(danach)).toBe(false)
    expect(bl.every((e) => innen(a, e))).toBe(true)
    // Verbindungen bleiben dieselben
    const kanten = (x: Element[]) => x.filter((e): e is Verbinder => e.art === 'verbinder').map((v) => v.von + '>' + v.nach).sort()
    expect(kanten(danach)).toEqual(kanten(el))
  })

  it('unverbundene (Pool) und gesperrte bleiben liegen; deterministisch; ein Befehl zum Zurücknehmen', () => {
    const { abschnitt, begriffe, el: start } = karte()
    let el = verbinde(start, begriffe[0].id, begriffe[1].id)
    el = verbinde(el, begriffe[1].id, begriffe[2].id)
    el = el.map((e) => (e.id === begriffe[2].id ? { ...e, gesperrt: true } : e))
    const r1 = aufraeumen(el, abschnitt.id)
    const r2 = aufraeumen(el, abschnitt.id)
    expect(JSON.stringify(r1)).toBe(JSON.stringify(r2))
    const bewegt = new Set(r1.nachher.map((e) => e.id))
    for (const b of begriffe.slice(2)) expect(bewegt.has(b.id)).toBe(false)
    expect(bewegt.has(begriffe[0].id)).toBe(true)
    let v = leererVerlauf()
    const z = ausfuehren(el, v, { art: 'ersetzen', vorher: r1.vorher, nachher: r1.nachher })
    v = z.verlauf
    const zurueck = rueckgaengig(z.elemente, v)!
    expect(zurueck.elemente.map((e) => JSON.stringify(rahmen(e)))).toEqual(el.map((e) => JSON.stringify(rahmen(e))))
  })

  it('weniger als zwei verbundene Begriffe: nichts zu tun', () => {
    const { abschnitt, el } = karte()
    expect(aufraeumenBefehl(el, abschnitt.id)).toBeNull()
    expect(aufraeumenBefehl(el, 'gibt-es-nicht')).toBeNull()
  })
})

describe('Format (Version 23)', () => {
  it('die Marke am Abschnitt übersteht Speichern und Laden; an anderen Werten nicht', () => {
    const { el } = karte()
    const tafel = { schema: TAFEL_SCHEMA, version: 23, id: 't', titel: 'T', seiten: [{ id: 's', elemente: [...el, { ...(el[0] as Abschnitt), id: 'x', map: 'kern' }] }] }
    const t = pruefeTafel(JSON.parse(JSON.stringify(tafel)))!
    const a = t.seiten[0].elemente.filter((e): e is Abschnitt => e.art === 'abschnitt')
    expect(a.find((e) => e.id === el[0].id)?.map).toBe('concept')
    expect(a.find((e) => e.id === 'x')?.map).toBeUndefined()
  })
})

// ---------- Mitmachen (Etappe K3) ----------
import { conceptStand, entsperreRahmen, sperreRahmen, standKurz, standText } from '../kern/conceptmap.ts'
import { fuerSchueler } from '../kern/blatt.ts'
import { neueSeite } from '../kern/modell.ts'
import { seitenFuerKlassentafel } from '../kern/sitzung.ts'

describe('Concept Map auf Schülergeräten (K3)', () => {
  it('zählt Begriffe ohne Pfeil und Pfeile ohne Wort', () => {
    const { begriffe, el } = karte()
    expect(conceptStand([])).toBeNull()
    const s0 = conceptStand(el)!
    expect(s0).toEqual({ begriffe: 6, ohnePfeil: 6, pfeile: 0, ohneWort: 0 })
    expect(standText(s0)).toBe('Noch 6 Begriffe ohne Pfeil')
    let neu = verbinde(el, begriffe[0].id, begriffe[1].id, 'braucht')
    neu = verbinde(neu, begriffe[1].id, begriffe[2].id)
    const s1 = conceptStand(neu)!
    expect(s1).toEqual({ begriffe: 6, ohnePfeil: 3, pfeile: 2, ohneWort: 1 })
    expect(standText(s1)).toBe('Noch 3 Begriffe ohne Pfeil · 1 Pfeil ohne Wort')
    expect(standKurz(s1)).toBe('3/6 verbunden · 1 ohne Wort')
  })

  it('meldet „alles verbunden“ und zählt leere Blöcke nicht mit', () => {
    const { begriffe, el } = karte(['A', 'B'])
    const fertig = verbinde(el, begriffe[0].id, begriffe[1].id, 'ist ein')
    const s = conceptStand(fertig)!
    expect(standText(s)).toBe('Alle Begriffe verbunden und beschriftet')
    expect(standKurz(s)).toBe('2/2 verbunden')
    // ohne Begriffe liegt ein leerer Block da: zählt nicht
    const leer = karte([]).el
    expect(standText(conceptStand(leer)!)).toBe('Noch keine Begriffe')
  })

  it('sperrt den Rahmen auf dem Aufgabenblatt, Begriffe bleiben frei; beim Übernehmen wieder frei', () => {
    const { abschnitt, el } = karte()
    const blatt = fuerSchueler({ ...neueSeite(), elemente: el }, 'a4-quer')
    const rahmenS = blatt.elemente.find((e) => e.id === abschnitt.id)!
    expect(rahmenS.gesperrt).toBe(true)
    expect(blatt.elemente.filter((e) => e.art === 'form').every((e) => !e.gesperrt)).toBe(true)
    // das Original der Lehrkraft bleibt unverändert
    expect(el.find((e) => e.id === abschnitt.id)!.gesperrt).toBeUndefined()
    const [zurueck] = seitenFuerKlassentafel([{ name: 'Anna', seite: blatt }], new Date(2026, 11, 21))
    const r = zurueck.elemente.find((e) => e.art === 'abschnitt')!
    expect(r.gesperrt).toBeUndefined()
    expect((r as Abschnitt).map).toBe('concept')
    // ohne Concept Map ändert sich nichts
    const andere: Element[] = [{ art: 'abschnitt', id: 'a1', x: 0, y: 0, b: 100, h: 100, titel: 'X', farbe: '#000000' } as Abschnitt]
    expect(sperreRahmen(andere)).toBe(andere)
    expect(entsperreRahmen(andere)).toBe(andere)
  })
})

// ---------- Andocken (21.12.2026) ----------
import { andockZiel, andockenBefehl } from '../kern/conceptmap.ts'

describe('Begriff an einen anderen andocken', () => {
  const mitte = (e: Element): [number, number] => {
    const [l, o, r, u] = rahmen(e)
    return [(l + r) / 2, (o + u) / 2]
  }
  it('findet den nahen Begriff derselben Map, nicht den fernen und keinen schon verbundenen', () => {
    const { begriffe, el } = karte()
    const [a, b] = begriffe
    // a liegt im Pool direkt über b: schon ohne Verschieben nah
    expect(andockZiel(el, a.id, 0, 0, 36)).toBe(b.id)
    // weit nach rechts in die Arbeitsfläche: nichts in der Nähe
    expect(andockZiel(el, a.id, 600, 0, 36)).toBeNull()
    // Pfeil a → b gibt es schon: b ist kein Ziel mehr (der nächste Nachbar dagegen schon)
    const verb = verbinde(el, a.id, b.id)
    expect(andockZiel(verb, a.id, 0, 0, 36)).not.toBe(b.id)
    // Elemente außerhalb einer Concept Map docken nie an
    expect(andockZiel([{ ...a }, { ...b }], a.id, 0, 0, 36)).toBeNull()
  })

  it('rückt auf Abstand, verbindet in Zugrichtung und ist ein Rückgängig-Schritt', () => {
    const { abschnitt, begriffe, el } = karte()
    const [a, b] = begriffe
    // b in die Arbeitsfläche, a rechts daneben fallen lassen
    const zuerst = anwenden(el, { art: 'ersetzen', vorher: [b], nachher: [{ ...b, x1: b.x1 + 400, x2: b.x2 + 400, y1: b.y1 + 100, y2: b.y2 + 100 }] })
    const b2 = zuerst.find((e) => e.id === b.id)!
    const [, , br] = rahmen(b2)
    const [bmx, bmy] = mitte(b2)
    const [amx, amy] = mitte(a)
    const dx = br + 20 + (rahmen(a)[2] - rahmen(a)[0]) / 2 - amx
    const dy = bmy - amy
    const r = andockenBefehl(zuerst, a.id, b.id, dx, dy)!
    expect(r.verbinder.von).toBe(a.id)
    expect(r.verbinder.nach).toBe(b.id)
    const nach = anwenden(zuerst, r.befehl)
    const a2 = nach.find((e) => e.id === a.id)!
    expect(rahmen(a2)[0] - br).toBeCloseTo(170, 0) // Platz für das Verbindungswort
    expect(mitte(a2)[1]).toBeCloseTo(bmy, 0)
    expect(mitte(a2)[0]).toBeGreaterThan(bmx)
    expect(conceptVon(nach, a.id)?.id).toBe(abschnitt.id) // bleibt in der Map
    expect(nach.filter((e) => e.art === 'verbinder')).toHaveLength(1)
    // ein Schritt zurück: alles wie vorher
    const z = ausfuehren(zuerst, leererVerlauf(), r.befehl)
    expect(z.elemente).toEqual(nach)
    expect(rueckgaengig(z.elemente, z.verlauf).elemente).toEqual(zuerst)
  })

  it('weicht vom linken Rand auf die andere Seite aus und lässt den Abschnitt wachsen', () => {
    const { abschnitt, begriffe, el } = karte()
    const [a, b] = begriffe
    // a links neben b (im Pool, ganz links) fallen lassen: links ist kein Platz
    const r = andockenBefehl(el, a.id, b.id, -10, rahmen(b)[1] - rahmen(a)[1])!
    const nach = anwenden(el, r.befehl)
    const a2 = nach.find((e) => e.id === a.id)!
    const neuA = nach.find((e) => e.id === abschnitt.id) as Abschnitt
    expect(rahmen(a2)[0]).toBeGreaterThan(rahmen(b)[2])
    expect(innen(neuA, a2)).toBe(true)
    expect(andockenBefehl(el, a.id, a.id, 0, 0)).toBeNull()
  })
})
