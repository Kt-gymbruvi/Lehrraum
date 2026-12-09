// Whiteboard-Bausteine, Etappe W3: Zellfarben und Wärmebild, Suchen, Sperren, Ausrichten und Aufräumen.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { einheiten, kannAufraeumen, raeumeAuf, RASTER_LUECKE } from '../kern/ausrichten.ts'
import { fuerSchueler } from '../kern/blatt.ts'
import { rahmen } from '../kern/geometrie.ts'
import { neueSeite, neuesTafelbild, pruefeTafel, TAFEL_VERSION, type Element, type Tabelle, type Zettel } from '../kern/modell.ts'
import { frei, gesperrtBei, sperre } from '../kern/sperren.ts'
import { normiert, suche, textVon } from '../kern/suche.ts'
import { mitZellFarbe, naechstesWaermebild, neueTabelle, spalteDazu, spalteWeg, waermeFarbe, zahlIn, zeileDazu, zeileWeg, zellFarbe, zelleFuellen, zellHintergruende } from '../kern/tabelle.ts'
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
const tabelle = (zellen: string[][], mehr: Partial<Tabelle> = {}): Tabelle => ({ ...neueTabelle(0, 0, zellen.length, zellen[0].length, 20, '#1d2433'), id: 't', zellen, ...mehr })
const roh = (elemente: unknown[]) => pruefeTafel({ schema: 'lehrraum/tafel', version: TAFEL_VERSION, id: 't', seiten: [{ id: 's', elemente }] })

describe('Datenmodell: gesperrt, Zellfarben, Wärmebild (Version 15)', () => {
  it('übernimmt gültige Angaben und verwirft kaputte', () => {
    const t = tabelle([['a', 'b'], ['1', '2']])
    const e = roh([
      { ...t, zellFarben: [['#fff1a6', 'rot'], [null]], waerme: 'spalten', gesperrt: true },
      { ...t, id: 'u', zellFarben: [[null, null]], waerme: 'quer' },
      { ...zettel('z', 0, 0), gesperrt: 'ja' },
    ])!.seiten[0].elemente
    expect(e[0]).toMatchObject({ zellFarben: [['#fff1a6', null], [null, null]], waerme: 'spalten', gesperrt: true })
    expect(e[1]).not.toHaveProperty('zellFarben') // nur leere Farben: nicht gespeichert
    expect(e[1]).not.toHaveProperty('waerme')
    expect(e[2]).not.toHaveProperty('gesperrt')
  })
})

describe('Tabelle: Zellfarben und Wärmebild', () => {
  it('Füllen färbt eine Zelle, dieselbe Farbe nimmt sie weg; Zeilen und Spalten nehmen die Farben mit', () => {
    let t = tabelle([['a', 'b'], ['c', 'd']])
    t = zelleFuellen(t, 1, 1, '#d6e4ff')
    expect(zellFarbe(t, 1, 1)).toBe('#d6e4ff')
    expect(zelleFuellen(t, 1, 1, '#d6e4ff')).not.toHaveProperty('zellFarben')
    expect(zellFarbe(zelleFuellen(t, 1, 1, '#fbd9d9'), 1, 1)).toBe('#fbd9d9')
    const z = zeileDazu(t, 0)!
    expect(zellFarbe(z, 2, 1)).toBe('#d6e4ff')
    expect(zellFarbe(z, 1, 1)).toBeNull()
    const s = spalteDazu(t, 0)!
    expect(zellFarbe(s, 1, 2)).toBe('#d6e4ff')
    expect(zeileWeg(t, 1)).not.toHaveProperty('zellFarben')
    expect(zellFarbe(spalteWeg(t, 0)!, 1, 0)).toBe('#d6e4ff')
    expect(mitZellFarbe(t, 1, 1, null)).not.toHaveProperty('zellFarben')
  })

  it('liest Zahlen mit Komma, Tausenderpunkt und Einheit', () => {
    expect(zahlIn('3,5')).toBe(3.5)
    expect(zahlIn(' -12 ')).toBe(-12)
    expect(zahlIn('1.200,5')).toBe(1200.5)
    expect(zahlIn('42 %')).toBe(42)
    expect(zahlIn('12 cm')).toBe(12)
    expect(zahlIn('−4')).toBe(-4)
    expect(zahlIn('Puls')).toBeNull()
    expect(zahlIn('')).toBeNull()
    expect(zahlIn('3 Äpfel')).toBeNull()
  })

  it('Wärmebild je Spalte oder Zeile; Kopfzeile und Text bleiben weiß; eigene Zellfarbe geht vor', () => {
    const t = tabelle([['Puls', 'Zeit'], ['60', '1'], ['90', '2'], ['120', 'x']], { kopf: true, waerme: 'spalten' })
    const h = zellHintergruende(t)
    expect(h[0]).toEqual([null, null])
    expect(h[1][0]).toBe(waermeFarbe(0))
    expect(h[2][0]).toBe(waermeFarbe(0.5))
    expect(h[3][0]).toBe(waermeFarbe(1))
    expect(h[1][1]).toBe(waermeFarbe(0))
    expect(h[3][1]).toBeNull()
    expect(zellHintergruende(mitZellFarbe(t, 3, 0, '#d6e4ff'))[3][0]).toBe('#d6e4ff')
    // je Zeile: in Zeile 1 sind 60 und 1 die einzigen Zahlen
    const z = zellHintergruende({ ...t, waerme: 'zeilen' })
    expect(z[1]).toEqual([waermeFarbe(1), waermeFarbe(0)])
    expect(z[3]).toEqual([null, null]) // nur eine Zahl in der Zeile
    expect(naechstesWaermebild(tabelle([['1']]))).toMatchObject({ waerme: 'spalten' })
    expect(naechstesWaermebild({ ...t, waerme: 'zeilen' })).not.toHaveProperty('waerme')
    expect(waermeFarbe(0)).toBe('#fff4c2')
    expect(waermeFarbe(1)).toBe('#f28b6b')
  })
})

describe('Suchen', () => {
  it('findet getippten Text in allen Textarten auf allen Seiten, von oben nach unten', () => {
    const seiten = [
      neueSeite([
        zettel('unten', 0, 500, { text: 'Zellatmung' }),
        zettel('oben', 0, 0, { text: 'ZELLE\nKern' }),
        { art: 'strich', id: 'hand', werkzeug: 'stift', farbe: '#000000', staerke: 3, druckEcht: false, punkte: [[0, 0, 0.5]] },
      ]),
      neueSeite([tabelle([['Organell', 'Zellwand']]), { art: 'abschnitt', id: 'ab', x: 0, y: -100, b: 400, h: 300, titel: 'Pflanzenzelle', farbe: '#1b6b43' }]),
    ]
    expect(suche(seiten, 'zell')).toEqual([
      { seite: 0, id: 'oben' },
      { seite: 0, id: 'unten' },
      { seite: 1, id: 'ab' },
      { seite: 1, id: 't' },
    ])
    expect(suche(seiten, 'zelle kern')).toEqual([{ seite: 0, id: 'oben' }]) // Zeilenumbruch wie Leerzeichen
    expect(suche(seiten, '   ')).toEqual([])
    expect(textVon(seiten[0].elemente[2])).toBe('')
    expect(normiert('  Groß\n  Klein ')).toBe('groß klein')
  })
})

describe('Sperren', () => {
  it('sperrt mit der Gruppe, entsperrt; gesperrt Getroffenes wird erkannt', () => {
    const a = zettel('a', 0, 0, { gruppe: 'g' })
    const b = zettel('b', 300, 0, { gruppe: 'g' })
    const c = zettel('c', 600, 0)
    const { vorher, nachher } = sperre([a, b, c], ['a'], true)
    expect(vorher.map((e) => e.id)).toEqual(['a', 'b'])
    expect(nachher.every((e) => e.gesperrt)).toBe(true)
    const alle = [...nachher, c]
    expect(frei(alle).map((e) => e.id)).toEqual(['c'])
    expect(gesperrtBei(alle, 90, 90, 4)?.id).toBe('a')
    expect(gesperrtBei(alle, 690, 90, 4)).toBeNull()
    const los = sperre(alle, ['b'], false)
    expect(los.nachher.map((e) => e.gesperrt)).toEqual([undefined, undefined])
    expect(sperre(alle, ['c'], false).vorher).toEqual([]) // nichts zu tun
    // Ein gesperrtes Aufgabenblatt bleibt auf der Seite der Schüler gesperrt
    expect(fuerSchueler(neueSeite(alle), '16:9').elemente.map((e) => !!e.gesperrt)).toEqual([true, true, false])
  })
})

describe('Ausrichten und Aufräumen', () => {
  const a = zettel('a', 0, 0) // 180 × 180
  const b = zettel('b', 400, 100, { b: 100, h: 100 })
  const c = zettel('c', 1000, 50)

  it('richtet Kanten und Mitten aus; Gruppen bleiben zusammen; Verbinder zählen nicht', () => {
    const links = raeumeAuf([a, b, c], 'links')
    expect(links.nachher.map((e) => rahmen(e)[0])).toEqual([0, 0])
    expect(links.vorher.map((e) => e.id)).toEqual(['b', 'c']) // a stand schon dort
    const rechts = raeumeAuf([a, b], 'rechts').nachher[0]
    expect(rahmen(rechts)[2]).toBe(500)
    const mitte = raeumeAuf([a, b], 'mitteY').nachher.map(rahmen)
    expect((mitte[0][1] + mitte[0][3]) / 2).toBe((mitte[1][1] + mitte[1][3]) / 2)
    const g1 = zettel('g1', 0, 300, { gruppe: 'g' })
    const g2 = zettel('g2', 200, 400, { gruppe: 'g' })
    expect(einheiten([a, g1, g2])).toHaveLength(2)
    const oben = raeumeAuf([a, g1, g2], 'oben').nachher
    expect(oben.map((e) => (e as Zettel).y)).toEqual([0, 100]) // die Gruppe rückt als Ganzes
    const v: Element = { art: 'verbinder', id: 'v', von: 'a', nach: 'b', punkte: [[0, 0], [1, 1]], farbe: '#000000', staerke: 3 }
    expect(kannAufraeumen([a, v], 'links')).toBe(false)
  })

  it('verteilt gleichmäßig (ab drei) und ordnet als Raster', () => {
    expect(kannAufraeumen([a, b], 'verteilenX')).toBe(false)
    const v = raeumeAuf([a, b, c], 'verteilenX').nachher
    // Lücke: (1180 − 0 − 180 − 100 − 180) / 2 = 360 → b beginnt bei 540
    expect(v).toHaveLength(1)
    expect(rahmen(v[0])[0]).toBe(540)
    const d = zettel('d', 50, 900)
    const r = raeumeAuf([c, d, b, a], 'raster')
    const neu = new Map(r.nachher.map((e) => [e.id, e as Zettel]))
    const lage = (z: Zettel) => [neu.get(z.id)?.x ?? z.x, neu.get(z.id)?.y ?? z.y]
    // zwei Spalten, Feld 180 × 180, Lücke 40; Lesereihenfolge a, b, c, d
    expect(lage(a)).toEqual([0, 0])
    expect(lage(b)).toEqual([180 + RASTER_LUECKE + 40, 40]) // kleiner Zettel mittig im Feld
    expect(lage(c)).toEqual([0, 180 + RASTER_LUECKE])
    expect(lage(d)).toEqual([180 + RASTER_LUECKE, 180 + RASTER_LUECKE])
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
const seiteNr = async (nr: number) => (await ladeLetzteTafel())!.seiten[nr].elemente
const seite = () => seiteNr(0)
const knopf = (name: string) => screen.getByRole('button', { name })
const auf = async (...seiten: Element[][]) => {
  await speichereTafel({ ...neuesTafelbild(), seiten: seiten.map((e) => neueSeite(e)) })
  render(<Tafel />)
  await bereit()
}

describe('W3 an der Tafel', () => {
  it('Füllwerkzeug färbt eine Tabellenzelle; an der Auswahl: Wärmebild', async () => {
    const nutzer = userEvent.setup()
    await auf([tabelle([['1', '2'], ['3', '4']])])
    fireEvent.keyDown(window, { key: 'f' })
    tippe(10, 10)
    await waitFor(async () => expect(zellFarbe((await seite())[0] as Tabelle, 0, 0)).not.toBeNull())
    await nutzer.click(knopf('Auswahl'))
    tippe(10, 10)
    await nutzer.click(await screen.findByRole('button', { name: 'Wärmebild je Spalte' }))
    await waitFor(async () => expect((await seite())[0]).toMatchObject({ waerme: 'spalten' }))
    await nutzer.click(knopf('Rückgängig'))
    await waitFor(async () => expect((await seite())[0]).not.toHaveProperty('waerme'))
  })

  it('Sperren: lässt sich danach nicht mehr wählen, nicht mit Strg + A; Entsperren im Menü', async () => {
    const nutzer = userEvent.setup()
    await auf([zettel('a', 100, 100), zettel('b', 500, 100)])
    await nutzer.click(knopf('Auswahl'))
    tippe(190, 190)
    await nutzer.click(await screen.findByRole('button', { name: 'Sperren' }))
    await waitFor(async () => expect((await seite())[0]).toMatchObject({ gesperrt: true }))
    // Ziehen am gesperrten Zettel verschiebt nichts (es zieht einen Auswahlrahmen auf)
    ziehe([190, 190], [250, 250])
    tippe(190, 190)
    expect(screen.queryByRole('button', { name: 'Sperren' })).toBeNull()
    fireEvent.keyDown(window, { key: 'a', ctrlKey: true })
    fireEvent.keyDown(window, { key: 'Delete' })
    await waitFor(async () => expect((await seite()).map((e) => e.id)).toEqual(['a']))
    expect((await seite())[0]).toMatchObject({ x: 100, y: 100 })
    fireEvent.contextMenu(flaeche(), { clientX: 190, clientY: 190 })
    await nutzer.click(await screen.findByRole('menuitem', { name: 'Entsperren' }))
    await waitFor(async () => expect((await seite())[0]).not.toHaveProperty('gesperrt'))
  })

  it('Ausrichten an der Auswahl: links bündig in einem Schritt', async () => {
    const nutzer = userEvent.setup()
    await auf([zettel('a', 100, 100), zettel('b', 500, 400)])
    await nutzer.click(knopf('Auswahl'))
    fireEvent.keyDown(window, { key: 'a', ctrlKey: true })
    await nutzer.click(await screen.findByRole('button', { name: 'Ausrichten' }))
    await nutzer.click(knopf('Links ausrichten'))
    await waitFor(async () => expect((await seite())[1]).toMatchObject({ x: 100, y: 400 }))
    expect(screen.queryByRole('button', { name: 'Senkrecht verteilen' })).toBeNull() // erst ab drei
  })

  it('Suchen (Strg + F): zählt Funde und springt auf die Seite des Fundes', async () => {
    const nutzer = userEvent.setup()
    await auf([zettel('a', 0, 0, { text: 'Mitochondrium' })], [zettel('b', 0, 0, { text: 'Chloroplast' }), zettel('c', 0, 300, { text: 'Mitose' })])
    fireEvent.keyDown(window, { key: 'f', ctrlKey: true })
    const feld = within(screen.getByRole('search', { name: 'Suchen' }))
    await nutzer.type(feld.getByRole('searchbox', { name: 'Suchbegriff' }), 'mito')
    expect(feld.getByRole('status')).toHaveTextContent('2 Funde')
    await nutzer.click(feld.getByRole('button', { name: 'Nächster Fund' }))
    expect(feld.getByRole('status')).toHaveTextContent('1 / 2')
    await nutzer.click(feld.getByRole('button', { name: 'Nächster Fund' }))
    expect(feld.getByRole('status')).toHaveTextContent('2 / 2')
    await waitFor(() => expect(knopf('Zu Seite 2')).toHaveAttribute('aria-current', 'page'))
    await nutzer.type(feld.getByRole('searchbox', { name: 'Suchbegriff' }), 'xyz')
    expect(feld.getByRole('status')).toHaveTextContent('nichts')
    expect(await seiteNr(1)).toHaveLength(2) // Suchen ändert nichts
  })
})
