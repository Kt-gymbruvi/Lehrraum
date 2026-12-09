// Whiteboard-Bausteine, Etappe W1: Blockformen, helle Füllung, Text in Formen, Klebezettel (Datenmodell Version 13).
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { aufsBlatt, DUNKEL, formSatz, hellerTon, wortPasst, mitFormText, neuerZettel, textFarbe, textfeld, umbrechen, zettelSatz, ZETTEL_GROESSE } from '../kern/bloecke.ts'
import { beruehrtRechteck, blockUmriss, blockZusatzlinie, gedreht, imInnern, oberstesBei, rahmen, skaliert, trifft, verschoben } from '../kern/geometrie.ts'
import { BLOCKFORMEN, FARBEN, neueSeite, neuesTafelbild, pruefeTafel, TAFEL_VERSION, type Form, type Zettel } from '../kern/modell.ts'
import { kopie } from '../kern/seiten.ts'
import { FAMILIEN, kapselInhalt } from '../kern/werkzeugfamilien.ts'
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

const block = (id: string, form: Form['form'], mehr: Partial<Form> = {}): Form => ({ art: 'form', id, form, x1: 0, y1: 0, x2: 200, y2: 100, farbe: '#1b6b43', staerke: 4, ...mehr })
const zettel = (id: string, mehr: Partial<Zettel> = {}): Zettel => ({ art: 'zettel', id, x: 0, y: 0, b: 180, h: 180, text: 'Licht', groesse: 24, farbe: '#e68a00', ...mehr })
const roh = (elemente: unknown[], version = TAFEL_VERSION) => pruefeTafel({ schema: 'lehrraum/tafel', version, id: 't', seiten: [{ id: 's', elemente }] })

describe('Datenmodell Version 13', () => {
  it('nimmt Blockformen, helle Füllung, Text in Formen und Zettel an; Unsinn fällt weg', () => {
    expect(TAFEL_VERSION).toBe(17)
    const t = roh([
      block('a', 'raute', { hell: true, text: 'Glucose', textGroesse: 30 }),
      { ...block('b', 'wolke'), hell: true, gefuellt: true }, // nie beides: kräftig gewinnt
      { ...block('c', 'sechseck'), text: 'ohne Größe' },
      { ...block('d', 'linie'), hell: true, text: 'Linien tragen keinen Text' },
      { ...block('e', 'rechteck'), text: '   ' },
      zettel('z'),
      { ...zettel('kaputt'), b: -5 },
      { ...zettel('ohneText'), text: 7 },
      { ...block('f', 'stern' as Form['form']) },
    ])!
    const [a, b, c, d, e, z] = t.seiten[0].elemente
    expect(a).toMatchObject({ form: 'raute', hell: true, text: 'Glucose', textGroesse: 30 })
    expect(b).toMatchObject({ gefuellt: true })
    expect(b).not.toHaveProperty('hell')
    expect(c).toMatchObject({ text: 'ohne Größe', textGroesse: 24 })
    expect(d).not.toHaveProperty('hell')
    expect(d).not.toHaveProperty('text')
    expect(e).not.toHaveProperty('text')
    expect(z).toEqual(zettel('z'))
    expect(t.seiten[0].elemente).toHaveLength(6)
  })

  it('übernimmt Version 12 unverändert und lehnt neuere Fassungen ab', () => {
    const alt = { ...neuesTafelbild(), version: 12, seiten: [neueSeite([block('r', 'rechteck', { gefuellt: true })])] }
    const t = pruefeTafel(JSON.parse(JSON.stringify(alt)))!
    expect(t.version).toBe(17)
    expect(t.seiten[0].elemente).toEqual(alt.seiten[0].elemente)
    expect(roh([zettel('z')], 18)).toBeNull()
  })
})

describe('Geometrie der Blöcke und Zettel', () => {
  it('jede Blockform füllt ihren Rahmen aus und dreht sich um ihre Mitte', () => {
    for (const f of BLOCKFORMEN) {
      const b = block('b', f)
      const [l, o, r, u] = rahmen(b)
      expect(l).toBeCloseTo(-2, 0)
      expect(o).toBeCloseTo(-2, 0)
      expect(r).toBeCloseTo(202, 0)
      expect(u).toBeCloseTo(102, 0)
      const g = gedreht(b, 100, 50, 90)
      expect(g.drehung).toBe(90)
      const [gl, go, gr, gu] = rahmen(g)
      expect(gr - gl).toBeCloseTo(u - o, 0) // gedreht: Breite und Höhe getauscht
      expect(gu - go).toBeCloseTo(r - l, 0)
    }
    expect(blockUmriss(block('r', 'raute'))).toEqual([[100, 0], [200, 50], [100, 100], [0, 50]])
    expect(blockZusatzlinie(block('z', 'zylinder')).length).toBeGreaterThan(2) // Deckel
    expect(blockZusatzlinie(block('r', 'raute'))).toEqual([])
  })

  it('leere Formen trifft man am Rand, Blöcke (hell, kräftig oder mit Text) auch innen', () => {
    const leer = block('a', 'raute')
    expect(trifft(leer, 100, 50, 2)).toBe(false)
    expect(trifft(leer, 100, 1, 2)).toBe(true)
    expect(trifft({ ...leer, hell: true }, 100, 50, 2)).toBe(true)
    expect(trifft({ ...leer, text: 'ATP' }, 100, 50, 2)).toBe(true)
    expect(trifft(block('r', 'rechteck', { text: 'ATP' }), 100, 50, 2)).toBe(true)
    expect(trifft({ ...leer, hell: true }, 5, 5, 2)).toBe(false) // Ecke außerhalb der Raute
    expect(imInnern(leer, 100, 50)).toBe(true)
    expect(imInnern(leer, 5, 5)).toBe(false)
    expect(beruehrtRechteck({ ...leer, hell: true }, [90, 40, 110, 60])).toBe(true)
    expect(beruehrtRechteck(leer, [90, 40, 110, 60])).toBe(false)
  })

  it('Zettel sind Kästen: treffen, verschieben, gleichmäßig strecken (mit Schrift), kopieren', () => {
    const z = zettel('z', { x: 10, y: 20 })
    expect(rahmen(z)).toEqual([10, 20, 190, 200])
    expect(trifft(z, 100, 100, 0)).toBe(true)
    expect(oberstesBei([block('b', 'rechteck', { x1: 0, y1: 0, x2: 300, y2: 300, hell: true }), z], 100, 100, 0)?.id).toBe('z')
    expect(verschoben(z, 5, -5)).toMatchObject({ x: 15, y: 15 })
    expect(skaliert(z, 10, 20, 2, 0.5, false)).toMatchObject({ x: 10, y: 20, b: 360, h: 360, groesse: 48 })
    const k = kopie(z, 30, 30)
    expect(k).toMatchObject({ art: 'zettel', x: 40, y: 50, text: 'Licht' })
    expect(k.id).not.toBe('z')
  })

  it('beim gleichmäßigen Vergrößern wächst der Text der Form mit', () => {
    const f = block('f', 'pille', { text: 'Zelle', textGroesse: 20 })
    expect(skaliert(f, 0, 0, 2, 2, true).textGroesse).toBe(40)
    expect(skaliert(f, 0, 0, 2, 1, false).textGroesse).toBe(20)
  })
})

describe('Text in Blöcken und auf Zetteln', () => {
  const mass = (t: string, g: number) => t.length * g * 0.5

  it('bricht an Leerzeichen um, teilt zu lange Wörter und behält Absätze', () => {
    expect(umbrechen('Licht Wasser Kohlenstoffdioxid', 50, 10, mass)).toEqual(['Licht', 'Wasser', 'Kohlenstof', 'fdioxid'])
    expect(umbrechen('Licht Wasser', 60, 10, mass)).toEqual(['Licht Wasser'])
    expect(umbrechen('a b\n\nc', 1000, 10, mass)).toEqual(['a b', '', 'c'])
  })

  it('lange Wörter machen die Schrift kleiner (höchstens auf die Hälfte), statt mitten im Wort umzubrechen', () => {
    expect(wortPasst('ATP', 100, 20, mass)).toBe(20)
    expect(wortPasst('Kohlenstoffdioxid', 85, 20, mass)).toBe(10) // 17 Zeichen × 0,5 × 10 = 85
    expect(wortPasst('Kohlenstoffdioxid', 10, 20, mass)).toBe(10) // nie kleiner als die Hälfte
    const f = block('f', 'rechteck', { x2: 120, y2: 200, text: 'Kohlenstoffdioxid', textGroesse: 20 })
    const satz = formSatz(f, mass)
    expect(satz.zeilen).toEqual(['Kohlenstoffdioxid'])
    expect(satz.groesse).toBeLessThan(20)
  })

  it('eine Form wächst nach unten, wenn ihr Text nicht passt – gedreht nicht; leer entfernt ihn', () => {
    const f = block('f', 'rechteck', { x2: 100, y2: 40 })
    const kurz = mitFormText(f, 'ATP', 20, mass)
    expect(kurz).toMatchObject({ text: 'ATP', textGroesse: 20, y2: 40 })
    const lang = mitFormText(f, 'eins zwei drei vier fünf sechs', 20, mass)
    expect(lang.y2).toBeGreaterThan(40)
    expect(lang.y1).toBe(0)
    expect(textfeld(lang).h).toBeGreaterThanOrEqual(umbrechen(lang.text!, textfeld(lang).b, 20, mass).length * 20 * 1.25 - 1e-6)
    expect(mitFormText({ ...f, drehung: 30 }, 'eins zwei drei vier fünf sechs', 20, mass).y2).toBe(40)
    expect(mitFormText(kurz, '  ', 20, mass)).not.toHaveProperty('text')
    expect(mitFormText(block('l', 'linie'), 'nein', 20, mass)).not.toHaveProperty('text')
    expect(mitFormText({ ...kurz, textGroesse: 30 }, 'neu', 20, mass).textGroesse).toBe(30) // vorhandene Größe bleibt
  })

  it('auf dem Zettel wird langer Text kleiner geschrieben', () => {
    const z = neuerZettel(100, 100, FARBEN[5].wert, 'kurz')
    expect(z).toMatchObject({ x: 100 - ZETTEL_GROESSE / 2, b: ZETTEL_GROESSE, h: ZETTEL_GROESSE })
    expect(zettelSatz(z, mass).groesse).toBe(24)
    expect(aufsBlatt({ ...z, x: 950, y: -20 }, [1000, 600])).toMatchObject({ x: 1000 - ZETTEL_GROESSE, y: 0 })
    expect(aufsBlatt(z, null)).toBe(z)
    const lang = { ...z, text: 'Die Fotosynthese wandelt Lichtenergie in chemische Energie um und braucht dafür Wasser und Kohlenstoffdioxid aus der Luft.' }
    const satz = zettelSatz(lang, mass)
    expect(satz.groesse).toBeLessThan(24)
    expect(satz.zeilen.length * satz.groesse * 1.25).toBeLessThanOrEqual(180)
  })

  it('helle Töne der Palette, lesbare Schrift', () => {
    expect(hellerTon('#e68a00')).toBe('#fff1a6') // Orange → Zettelgelb
    expect(hellerTon('#000000')).toBe('#d1d1d1') // fremde Farbe: mit Weiß gemischt
    for (const f of FARBEN) expect(hellerTon(f.wert)).toMatch(/^#[0-9a-f]{6}$/)
    expect(textFarbe({ farbe: '#1b6b43' })).toBe('#1b6b43')
    expect(textFarbe({ farbe: '#1b6b43', gefuellt: true })).toBe('#ffffff')
    expect(textFarbe({ farbe: '#ffee00' })).toBe(DUNKEL)
  })

  it('Familie Zettel; die Kapsel zeigt dort nur Farben', () => {
    expect(FAMILIEN.find((f) => f.id === 'zettel')?.glieder).toEqual(['zettel', 'abschnitt'])
    expect(FAMILIEN.find((f) => f.id === 'formen')?.glieder).toEqual(expect.arrayContaining([...BLOCKFORMEN]))
    expect(kapselInhalt('zettel', 0)).toEqual({ farben: true, staerke: false })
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

describe('Klebezettel auf der Tafel', () => {
  it('Antippen legt einen Zettel an und öffnet ihn zum Schreiben; ohne Text kommt keiner auf die Tafel', async () => {
    const nutzer = userEvent.setup()
    render(<Tafel />)
    await bereit()
    await nutzer.click(knopf('Zettel'))
    expect(knopf('Zettel')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('group', { name: 'Farbe' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Strichstärke' })).toBeNull()

    tippe(200, 200)
    const feld = await screen.findByRole('textbox', { name: 'Text auf dem Zettel' })
    fireEvent.blur(feld) // nichts geschrieben
    tippe(200, 200)
    await nutzer.type(await screen.findByRole('textbox', { name: 'Text auf dem Zettel' }), 'Licht')
    fireEvent.blur(screen.getByRole('textbox', { name: 'Text auf dem Zettel' }))
    await waitFor(async () => expect(await seite()).toHaveLength(1))
    const [z] = await seite()
    expect(z).toMatchObject({ art: 'zettel', text: 'Licht', b: ZETTEL_GROESSE, x: 200 - ZETTEL_GROESSE / 2 })

    // Noch einmal antippen: denselben Zettel weiterschreiben; Rückgängig nimmt nur die Änderung zurück
    tippe(200, 200)
    await nutzer.type(await screen.findByRole('textbox', { name: 'Text auf dem Zettel' }), ' und Wasser')
    fireEvent.blur(screen.getByRole('textbox', { name: 'Text auf dem Zettel' }))
    await waitFor(async () => expect((await seite())[0]).toMatchObject({ text: 'Licht und Wasser' }))
    await nutzer.click(knopf('Rückgängig'))
    await waitFor(async () => expect((await seite())[0]).toMatchObject({ text: 'Licht' }))
  })

  it('Taste N wählt den Zettel; die Farbe der Auswahl färbt den Zettel um', async () => {
    const nutzer = userEvent.setup()
    await speichereTafel({ ...neuesTafelbild(), seiten: [neueSeite([zettel('z', { x: 100, y: 100 })])] })
    render(<Tafel />)
    await bereit()
    fireEvent.keyDown(window, { key: 'n' })
    expect(knopf('Zettel')).toHaveAttribute('aria-pressed', 'true')
    await nutzer.click(knopf('Auswahl'))
    tippe(190, 190)
    await nutzer.click(screen.getByRole('button', { name: 'Grün' }))
    await waitFor(async () => expect((await seite())[0]).toMatchObject({ farbe: '#1b6b43' }))
  })
})

describe('Blöcke: weitere Formen und Text in Formen', () => {
  it('„Weitere Formen“ bietet die Blockformen; hell gefüllt und gemerkt', async () => {
    const nutzer = userEvent.setup()
    render(<Tafel />)
    await bereit()
    const leiste = ['Rechteck', 'Ellipse', 'Linie', 'Pfeil'].map((n) => screen.queryByRole('button', { name: n })).find((k) => k !== null)!
    await nutzer.click(leiste)
    await nutzer.click(screen.getByRole('radio', { name: 'Weitere Formen' }))
    const feld = screen.getByRole('dialog', { name: 'Weitere Formen' })
    for (const name of ['Raute', 'Sechseck', 'Abgerundet', 'Parallelogramm', 'Zylinder', 'Wolke', 'Dokument']) expect(screen.getByRole('radio', { name })).toBeInTheDocument()
    expect(feld).toBeInTheDocument()
    await nutzer.click(screen.getByRole('radio', { name: 'Raute' }))
    expect(screen.queryByRole('dialog', { name: 'Weitere Formen' })).toBeNull()
    expect(screen.getByRole('radio', { name: 'Weitere Formen' })).toHaveAttribute('aria-checked', 'true')
    await nutzer.click(screen.getByRole('button', { name: 'Hell gefüllt' }))
    ziehe([40, 40], [240, 160])
    await waitFor(async () => expect((await seite())[0]).toMatchObject({ art: 'form', form: 'raute', hell: true }))
    expect(knopf('Raute').title).toContain('hell gefüllt') // die Leiste steht jetzt für die Raute
  })

  it('Text-Werkzeug in einer Form schreibt in die Form; doppelt antippen mit der Auswahl ebenso', async () => {
    const nutzer = userEvent.setup()
    await speichereTafel({ ...neuesTafelbild(), seiten: [neueSeite([block('b', 'rechteck', { x1: 100, y1: 100, x2: 400, y2: 260 })])] })
    render(<Tafel />)
    await bereit()
    await nutzer.click(knopf('Text'))
    tippe(250, 180) // mitten in die leere Form
    await nutzer.type(await screen.findByRole('textbox', { name: 'Text in der Form' }), 'Chloroplast')
    fireEvent.blur(screen.getByRole('textbox', { name: 'Text in der Form' }))
    await waitFor(async () => expect((await seite())[0]).toMatchObject({ text: 'Chloroplast', textGroesse: 36 }))
    expect(await seite()).toHaveLength(1) // kein eigener Text daneben

    await nutzer.click(knopf('Auswahl'))
    tippe(250, 180)
    tippe(250, 180)
    const feld = await screen.findByRole('textbox', { name: 'Text in der Form' })
    expect(feld).toHaveValue('Chloroplast')
    await nutzer.clear(feld)
    fireEvent.blur(feld)
    await waitFor(async () => expect((await seite())[0]).not.toHaveProperty('text'))
  })
})
