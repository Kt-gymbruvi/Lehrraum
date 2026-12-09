// Whiteboard-Bausteine, Etappe W2: Verbinder und Abschnitte (Datenmodell Version 14).
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { anwenden, ausfuehren, entfernenBefehl, leererVerlauf, ordnenBefehl, rueckgaengig, zuruecknehmen } from '../kern/befehle.ts'
import { auswahlRahmen } from '../kern/auswahl.ts'
import { abschnittKopf, beruehrtRechteck, beschriftungsRahmen, rahmen, trifft, verbinderPfad, verschoben } from '../kern/geometrie.ts'
import { naechsteStufe, schriftStufe, schriftVon } from '../kern/schrift.ts'
import { neueSeite, neuesTafelbild, pruefeTafel, TAFEL_VERSION, type Abschnitt, type Element, type Form, type Verbinder, type Zettel } from '../kern/modell.ts'
import { kopiere } from '../kern/seiten.ts'
import { abschnittInhalt, biegungZu, BLOCK_LUECKE, endeBei, gleicherBlock, nachziehen, neuerVerbinder, plusGriffe, weg, zeigtPlus } from '../kern/verbinder.ts'
import { ladeLetzteTafel, speichereTafel } from '../speicher/datenbank.ts'
import Tafel from '../tafel/Tafel.tsx'
import { vergissStift } from '../tafel/Zeichenflaeche.tsx'

beforeAll(() => {
  const ctx = new Proxy({}, { get: () => () => undefined, set: () => true })
  HTMLCanvasElement.prototype.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext']
  globalThis.Path2D = class {} as unknown as typeof Path2D
  HTMLElement.prototype.setPointerCapture = () => undefined
})
beforeEach(vergissStift)

const zettel = (id: string, x: number, y: number, mehr: Partial<Zettel> = {}): Zettel => ({ art: 'zettel', id, x, y, b: 180, h: 180, text: id, groesse: 24, farbe: '#e68a00', ...mehr })
const rechteck = (id: string, x1: number, y1: number, x2: number, y2: number, mehr: Partial<Form> = {}): Form => ({ art: 'form', id, form: 'rechteck', x1, y1, x2, y2, farbe: '#1b6b43', staerke: 4, ...mehr })
const abschnitt = (id: string, x: number, y: number, b: number, h: number): Abschnitt => ({ art: 'abschnitt', id, x, y, b, h, titel: 'Teil', farbe: '#1d5fd1' })
const stil = { farbe: '#1d2433', staerke: 3 }
const roh = (elemente: unknown[], version = TAFEL_VERSION) => pruefeTafel({ schema: 'lehrraum/tafel', version, id: 't', seiten: [{ id: 's', elemente }] })
const nah = (p: number[], q: number[]) => p.forEach((v, i) => expect(v).toBeCloseTo(q[i], 1))

describe('Datenmodell Version 14 und 15', () => {
  it('nimmt Verbinder und Abschnitte an; Verbinder ohne Enden fallen weg, Abschnitte liegen hinten', () => {
    expect(TAFEL_VERSION).toBe(17)
    const a = zettel('a', 0, 0)
    const b = zettel('b', 400, 0)
    const v = neuerVerbinder(a, b, { ...stil, spitzen: 'beide', linie: 'gestrichelt' })
    const t = roh([
      a,
      b,
      { ...v, beschriftung: 'Glucose', biegung: 30 },
      { ...v, id: 'waise', nach: 'fehlt' },
      { ...v, id: 'selbst', nach: 'a' },
      { ...v, id: 'kaputt', punkte: [[1, 2]] },
      abschnitt('s', -50, -50, 800, 400),
      { ...abschnitt('t', 0, 0, -5, 10) },
    ])!
    const e = t.seiten[0].elemente
    expect(e.map((x) => x.id)).toEqual(['s', 'a', 'b', v.id])
    expect(e[3]).toMatchObject({ art: 'verbinder', von: 'a', nach: 'b', spitzen: 'beide', linie: 'gestrichelt', beschriftung: 'Glucose', biegung: 30 })
    expect(e[0]).toEqual(abschnitt('s', -50, -50, 800, 400))
    // Version 13 wird unverändert übernommen, Neueres nicht geraten
    expect(roh([a], 13)!.seiten[0].elemente).toEqual([a])
    expect(roh([a], 18)).toBeNull()
  })
})

describe('Verlauf der Verbinder', () => {
  const a = zettel('a', 0, 0) // Mitte (90, 90)
  const b = zettel('b', 400, 0) // Mitte (490, 90)

  it('gerade: von Rand zu Rand; gebogen: mit Mitte; eckig: rechtwinklig', () => {
    expect(weg({}, a, b)).toEqual([[180, 90], [400, 90]])
    const g = weg({ biegung: 50 }, a, b)
    expect(g).toHaveLength(3)
    nah(g[1], [290, 140])
    const unten = zettel('u', 300, 400) // Mitte (390, 490): mehr unten als rechts
    expect(weg({ eckig: true }, a, unten)).toEqual([[90, 180], [90, 290], [390, 290], [390, 400]])
    // Ellipse: endet auf ihrem Rand, nicht am umschließenden Rechteck
    const e: Form = { ...rechteck('e', 400, 0, 600, 180), form: 'ellipse' }
    const p = weg({}, a, e)
    nah(p[1], [400, 90])
    const schraeg = weg({}, zettel('o', 0, -300), e)
    const [x, y] = schraeg[1]
    expect(Math.hypot((x - 500) / 100, (y - 90) / 90)).toBeCloseTo(1, 1)
  })

  it('läuft nach jedem Befehl seinen Enden nach – auch beim Rückgängigmachen', () => {
    const v = neuerVerbinder(a, b, stil)
    const elemente: Element[] = [a, b, v]
    expect(nachziehen(elemente)).toBe(elemente) // nichts zu tun: dieselbe Liste
    const r = ausfuehren(elemente, leererVerlauf(), { art: 'ersetzen', vorher: [b], nachher: [verschoben(b, 0, 300)] })
    const neu = r.elemente.find((e) => e.id === v.id) as Verbinder
    expect(neu.punkte[1][1]).toBeGreaterThan(200)
    const zurueck = rueckgaengig(r.elemente, r.verlauf)
    expect(zurueck.elemente.find((e) => e.id === v.id)).toEqual(v)
  })

  it('Löschen nimmt die Verbinder mit; Rückgängig holt beides zurück', () => {
    const v = neuerVerbinder(a, b, stil)
    const elemente: Element[] = [a, b, v]
    const befehl = entfernenBefehl(elemente, ['a'])!
    const danach = anwenden(elemente, befehl)
    expect(danach.map((e) => e.id)).toEqual(['b'])
    expect(zuruecknehmen(danach, befehl)).toEqual(elemente)
  })

  it('Kopien hängen an den Kopien ihrer Enden; fehlt ein Ende, fehlt der Verbinder', () => {
    const v = neuerVerbinder(a, b, stil)
    const k = kopiere([a, b, v], 10, 10)
    const kv = k[2] as Verbinder
    expect(kv.von).toBe(k[0].id)
    expect(kv.nach).toBe(k[1].id)
    expect(kopiere([a, v])).toHaveLength(1)
  })

  it('Treffer, Rahmen und Biegen', () => {
    const v = neuerVerbinder(a, b, stil)
    expect(trifft(v, 290, 92, 4)).toBe(true)
    expect(trifft(v, 290, 130, 4)).toBe(false)
    expect(trifft({ ...v, beschriftung: 'Glucose' }, 290, 70, 0)).toBe(true) // auf der Beschriftung über der Linie
    expect(rahmen(v)[0]).toBeLessThanOrEqual(180)
    expect(biegungZu(a, b, 290, 93)).toBeUndefined() // fast gerade: gerade
    expect(biegungZu(a, b, 290, 150)).toBe(60)
    expect(verbinderPfad({ ...v, punkte: weg({ biegung: 60 }, a, b), biegung: 60 }).length).toBeGreaterThan(3)
  })

  it('Enden: nur Blöcke, Zettel, Text, Bild und Tabelle – auch im leeren Inneren einer Form', () => {
    const r = rechteck('r', 0, 0, 300, 200)
    const linie: Form = { ...rechteck('l', 0, 0, 300, 200), form: 'linie' }
    expect(endeBei([r], 150, 100, 4)?.id).toBe('r')
    expect(endeBei([linie], 150, 100, 4)).toBeNull()
    expect(endeBei([abschnitt('s', 0, 0, 300, 200)], 150, 10, 4)).toBeNull()
  })
})

describe('Beschriftung neben der Linie und Schriftgröße', () => {
  const a = zettel('a', 0, 0)
  it('Beschriftung steht über einer waagrechten und rechts neben einer senkrechten Linie, ohne sie zu berühren', () => {
    const waagrecht = { ...neuerVerbinder(a, zettel('b', 400, 0), stil), beschriftung: 'Glucose' }
    const r = beschriftungsRahmen(waagrecht)!
    expect(r[3]).toBeLessThan(90 - stil.staerke / 2) // ganz über der Linie bei y = 90
    expect((r[0] + r[2]) / 2).toBeCloseTo(290, 0)
    const senkrecht = { ...neuerVerbinder(a, zettel('u', 0, 400), stil), beschriftung: 'Wasser' }
    const s = beschriftungsRahmen(senkrecht)!
    expect(s[0]).toBeGreaterThan(90 + stil.staerke / 2) // rechts neben der Linie bei x = 90
    // Version 15: Schriftgröße der Beschriftung und des Titels wird geprüft
    const t = roh([a, zettel('b', 400, 0), { ...waagrecht, textGroesse: 36 }, { ...abschnitt('s', 0, 0, 900, 500), titelGroesse: 9999 }])!
    expect(t.seiten[0].elemente.find((e) => e.art === 'verbinder')).toMatchObject({ textGroesse: 36 })
    expect(t.seiten[0].elemente[0]).not.toHaveProperty('titelGroesse')
  })

  it('Schrift kleiner/größer: jedes Element eine Stufe von seiner eigenen Größe aus; Formen wachsen mit', () => {
    expect(naechsteStufe(24, 1)).toBe(30)
    expect(naechsteStufe(22, 1)).toBe(24)
    expect(naechsteStufe(12, -1)).toBe(12)
    const v = { ...neuerVerbinder(a, zettel('b', 400, 0), stil), beschriftung: 'Glucose' }
    const s = abschnitt('s', 0, 0, 900, 500)
    const f = rechteck('r', 0, 0, 120, 60, { text: 'Kohlenstoffdioxid und Wasser', textGroesse: 24 })
    const ohneText = rechteck('o', 0, 0, 10, 10)
    expect(schriftVon(ohneText)).toBeNull()
    const { vorher, nachher } = schriftStufe([a, v, s, f, ohneText], 1)
    expect(vorher.map((e) => e.id)).toEqual(['a', v.id, 's', 'r'])
    expect(nachher.map(schriftVon)).toEqual([30, 24, 30, 30])
    const groesser = nachher[3] as Form
    expect(groesser.y2).toBeGreaterThan(60) // der Text passt nicht mehr: die Form wächst nach unten
    expect(abschnittKopf(nachher[2] as Abschnitt)).toBeGreaterThanOrEqual(54)
  })
})

describe('Abschnitte und Plus-Griffe', () => {
  it('Abschnitt: nur Rand und Titelleiste treffen; im Rahmen nur ganz umschlossen; bleibt hinten', () => {
    const s = abschnitt('s', 0, 0, 600, 400)
    expect(trifft(s, 300, 20, 0)).toBe(true)
    expect(trifft(s, 300, 200, 2)).toBe(false)
    expect(trifft(s, 1, 200, 2)).toBe(true)
    expect(beruehrtRechteck(s, [100, 100, 200, 200])).toBe(false)
    expect(beruehrtRechteck(s, [-10, -10, 700, 500])).toBe(true)
    const z = zettel('z', 100, 100)
    expect(anwenden([z], { art: 'hinzufuegen', elemente: [s] }).map((e) => e.id)).toEqual(['s', 'z'])
    expect(ordnenBefehl([s, z], ['s'], 'vorne')).toBeNull() // ganz nach vorne: bleibt trotzdem hinten
    const draussen = zettel('d', 700, 100)
    expect(abschnittInhalt([s, z, draussen], [s]).map((e) => e.id)).toEqual(['z'])
  })

  it('gleicher Block daneben; Plus-Griffe nur an Whiteboard-Blöcken', () => {
    const z = zettel('z', 0, 0, { text: 'Licht' })
    const n = gleicherBlock(z, 'rechts') as Zettel
    expect(n).toMatchObject({ x: 180 + BLOCK_LUECKE, y: 0, text: '', b: 180 })
    expect(n.id).not.toBe('z')
    const f = gleicherBlock(rechteck('r', 0, 0, 200, 100, { text: 'A', hell: true }), 'unten', [100, 500]) as Form
    expect(f).toMatchObject({ x1: 0, y1: 450, x2: 200, y2: 550, hell: true })
    expect(f).not.toHaveProperty('text')
    expect(zeigtPlus(z)).toBe(true)
    expect(zeigtPlus(rechteck('r', 0, 0, 1, 1))).toBe(false) // leerer Umriss: keine Plus-Griffe
    expect(zeigtPlus(rechteck('r', 0, 0, 1, 1, { hell: true }))).toBe(true)
    expect(plusGriffe([0, 0, 100, 100], 1).map((g) => g.richtung)).toEqual(['oben', 'rechts', 'unten', 'links'])
  })
})

// ---------- Bedienung ----------
const flaeche = () => screen.getByTestId('zeichenflaeche')
const tippe = (x: number, y: number) => {
  fireEvent.pointerDown(flaeche(), { pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: y })
  fireEvent.pointerUp(flaeche(), { pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: y })
}
function ziehe(von: [number, number], nach: [number, number]) {
  const basis = { pointerId: 1, pointerType: 'mouse', button: 0 }
  fireEvent.pointerDown(flaeche(), { ...basis, clientX: von[0], clientY: von[1] })
  fireEvent.pointerMove(flaeche(), { ...basis, clientX: (von[0] + nach[0]) / 2, clientY: (von[1] + nach[1]) / 2 })
  fireEvent.pointerMove(flaeche(), { ...basis, clientX: nach[0], clientY: nach[1] })
  fireEvent.pointerUp(flaeche(), { ...basis, clientX: nach[0], clientY: nach[1] })
}
const bereit = () => screen.findByText('Auf diesem Gerät gespeichert')
const seite = async () => (await ladeLetzteTafel())!.seiten[0].elemente
const knopf = (name: string) => screen.getByRole('button', { name })
const auf = async (elemente: Element[]) => {
  await speichereTafel({ ...neuesTafelbild(), seiten: [neueSeite(elemente)] })
  render(<Tafel />)
  await bereit()
}

describe('Verbinder und Abschnitte an der Tafel', () => {
  it('ein Pfeil von Zettel zu Zettel wird zum Verbinder; ins Leere bleibt er ein Pfeil', async () => {
    const nutzer = userEvent.setup()
    await auf([zettel('a', 100, 100), zettel('b', 500, 100)])
    const leiste = ['Rechteck', 'Ellipse', 'Linie', 'Pfeil'].map((n) => screen.queryByRole('button', { name: n })).find((k) => k !== null)!
    await nutzer.click(leiste)
    await nutzer.click(screen.getByRole('radio', { name: 'Pfeil' }))
    ziehe([190, 190], [590, 190])
    await waitFor(async () => expect(await seite()).toHaveLength(3))
    expect((await seite())[2]).toMatchObject({ art: 'verbinder', von: 'a', nach: 'b', punkte: [[280, 190], [500, 190]] })
    ziehe([190, 190], [300, 500])
    await waitFor(async () => expect(await seite()).toHaveLength(4))
    expect((await seite())[3]).toMatchObject({ art: 'form', form: 'pfeil' })
  })

  it('Abschnitt aufziehen (Taste B), Titel schreiben; er liegt hinter allem', async () => {
    const nutzer = userEvent.setup()
    await auf([zettel('a', 100, 100)])
    fireEvent.keyDown(window, { key: 'b' })
    expect(knopf('Abschnitt')).toHaveAttribute('aria-pressed', 'true')
    ziehe([50, 50], [700, 500])
    const feld = await screen.findByRole('textbox', { name: 'Titel des Abschnitts' })
    await nutzer.type(feld, 'Fotosynthese{Enter}')
    await waitFor(async () => expect((await seite())[0]).toMatchObject({ art: 'abschnitt', x: 50, y: 50, b: 650, h: 450, titel: 'Fotosynthese' }))
    expect((await seite())[1].id).toBe('a')
  })

  it('Verschieben eines Abschnitts nimmt mit, was darin liegt; der Verbinder läuft mit', async () => {
    const a = zettel('a', 100, 100)
    const b = zettel('b', 1000, 100)
    const v = neuerVerbinder(a, b, stil)
    await auf([abschnitt('s', 0, 0, 800, 600), a, b, v])
    await userEvent.setup().click(knopf('Auswahl'))
    ziehe([300, 20], [400, 120])
    await waitFor(async () => expect((await seite())[0]).toMatchObject({ x: 100, y: 100 }))
    const [, na, nb, nv] = await seite()
    expect(na).toMatchObject({ x: 200, y: 200 })
    expect(nb).toMatchObject({ x: 1000, y: 100 })
    expect((nv as Verbinder).punkte[0][0]).toBeCloseTo(380, 0)
  })

  it('Plus-Griff am Zettel: gleicher Zettel daneben, verbunden und gleich zum Schreiben offen', async () => {
    const nutzer = userEvent.setup()
    await auf([zettel('a', 100, 100)])
    await nutzer.click(knopf('Auswahl'))
    tippe(190, 190)
    const rechts = plusGriffe(auswahlRahmen([100, 100, 280, 280], 1), 1).find((g) => g.richtung === 'rechts')!
    tippe(rechts.x, rechts.y)
    await nutzer.type(await screen.findByRole('textbox', { name: 'Text auf dem Zettel' }), 'Wasser')
    fireEvent.blur(screen.getByRole('textbox', { name: 'Text auf dem Zettel' }))
    await waitFor(async () => expect(await seite()).toHaveLength(3))
    const [, neu, v] = await seite()
    expect(neu).toMatchObject({ art: 'zettel', x: 280 + BLOCK_LUECKE, y: 100, text: 'Wasser' })
    expect(v).toMatchObject({ art: 'verbinder', von: 'a', nach: neu.id })
  })

  it('Doppeltippen beschriftet den Verbinder; an der Auswahl: eckig führen', async () => {
    const nutzer = userEvent.setup()
    const a = zettel('a', 100, 100)
    const b = zettel('b', 500, 100)
    await auf([a, b, neuerVerbinder(a, b, stil)])
    await nutzer.click(knopf('Auswahl'))
    tippe(390, 190)
    tippe(390, 190)
    await nutzer.type(await screen.findByRole('textbox', { name: 'Beschriftung des Verbinders' }), 'Glucose{Enter}')
    await waitFor(async () => expect((await seite())[2]).toMatchObject({ beschriftung: 'Glucose' }))
    tippe(390, 190)
    await nutzer.click(knopf('Schrift größer'))
    await waitFor(async () => expect((await seite())[2]).toMatchObject({ textGroesse: 24 }))
    await nutzer.click(knopf('Eckig führen'))
    await waitFor(async () => expect((await seite())[2]).toMatchObject({ eckig: true, beschriftung: 'Glucose' }))
  })

  it('Knopf „T“ an der Auswahl: Titel, Text und Beschriftung schreiben ohne Doppeltippen', async () => {
    const nutzer = userEvent.setup()
    const a = zettel('a', 1000, 100)
    const b = zettel('b', 1400, 100)
    await auf([abschnitt('s', 0, 0, 800, 600), a, b, neuerVerbinder(a, b, stil)])
    await nutzer.click(knopf('Auswahl'))
    // Abschnitt: einmal auf die Titelleiste tippen, dann „Titel bearbeiten“
    tippe(300, 20)
    await nutzer.click(await screen.findByRole('button', { name: 'Titel bearbeiten' }))
    const feld = await screen.findByRole('textbox', { name: 'Titel des Abschnitts' })
    expect(feld).toHaveValue('Teil')
    await nutzer.clear(feld)
    await nutzer.type(feld, 'Fotosynthese{Enter}')
    await waitFor(async () => expect((await seite())[0]).toMatchObject({ titel: 'Fotosynthese' }))
    // Zettel
    tippe(1090, 190)
    await nutzer.click(await screen.findByRole('button', { name: 'Text bearbeiten' }))
    const z = await screen.findByRole('textbox', { name: 'Text auf dem Zettel' })
    await nutzer.clear(z)
    await nutzer.type(z, 'Licht')
    fireEvent.blur(z)
    await waitFor(async () => expect((await seite())[1]).toMatchObject({ text: 'Licht' }))
    // Verbinder
    tippe(1290, 190)
    await nutzer.click(await screen.findByRole('button', { name: 'Beschriftung bearbeiten' }))
    await nutzer.type(await screen.findByRole('textbox', { name: 'Beschriftung des Verbinders' }), 'Glucose{Enter}')
    await waitFor(async () => expect((await seite())[3]).toMatchObject({ beschriftung: 'Glucose' }))
    // zwei Elemente ausgewählt: kein Knopf
    fireEvent.keyDown(window, { key: 'a', ctrlKey: true })
    await screen.findByRole('button', { name: 'Ausschneiden' })
    expect(screen.queryByRole('button', { name: /bearbeiten$/ })).toBeNull()
  })

  it('Löschen eines Zettels nimmt den Verbinder mit; Rückgängig holt beide zurück', async () => {
    const nutzer = userEvent.setup()
    const a = zettel('a', 100, 100)
    const b = zettel('b', 500, 100)
    await auf([a, b, neuerVerbinder(a, b, stil)])
    await nutzer.click(knopf('Auswahl'))
    tippe(190, 190)
    fireEvent.keyDown(window, { key: 'Delete' })
    await waitFor(async () => expect((await seite()).map((e) => e.id)).toEqual(['b']))
    await nutzer.click(knopf('Rückgängig'))
    await waitFor(async () => expect(await seite()).toHaveLength(3))
  })
})
