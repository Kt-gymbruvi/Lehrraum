// Einfügen aus der Zwischenablage: langes Drücken mit dem Finger, Rechtsklick, Strg + V
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { aufsBlattGeholt, DRUCK_MS, eingefuegterText, KOPIE_HINWEIS, textZumEinfuegen, umbrechen, wasEinfuegen, ZEILE_MAX } from '../kern/einfuegen.ts'
import { textMass } from '../kern/geometrie.ts'
import { MAX_TEXT, type Text } from '../kern/modell.ts'
import { ladeLetzteTafel } from '../speicher/datenbank.ts'
import Tafel from '../tafel/Tafel.tsx'
import { vergissStift } from '../tafel/Zeichenflaeche.tsx'

const probe = vi.hoisted(() => ({ aufrufe: [] as unknown[][] }))
vi.mock('../tafel/bilder.ts', async (original) => ({
  ...(await original<typeof import('../tafel/bilder.ts')>()),
  nimmBild: async (datei: Blob) => {
    probe.aufrufe.push(['nimmBild', datei.type])
    return { dateiId: 'ab12cd34' + probe.aufrufe.length, b: 400, h: 200 }
  },
}))
vi.mock('../tafel/pdf.ts', async (original) => ({
  ...(await original<typeof import('../tafel/pdf.ts')>()),
  importierePdf: async () => {
    probe.aufrufe.push(['importierePdf'])
    return { seiten: [{ id: 'pdf0', elemente: [] }], ausgelassen: 0 }
  },
}))

// ---------- Logik ----------
describe('Was aus der Zwischenablage eingefügt wird', () => {
  it('Text vor Bild (Word legt ein Bild der Auswahl dazu), Bild mit bloßer Adresse ist ein Bild', () => {
    expect(wasEinfuegen(['text/plain', 'text/html', 'image/png'], 'Photosynthese', false)).toBe('text')
    expect(wasEinfuegen(['image/png', 'text/plain'], 'https://example.org/bild.png', false)).toBe('bild')
    expect(wasEinfuegen(['image/png'], null, true)).toBe('bild')
    expect(wasEinfuegen(['text/plain'], 'https://example.org', false)).toBe('text') // eine Adresse allein ist Text
  })
  it('PDF zuerst; der Hinweis der Tafel und Leeres führen zur Kopie aus der Tafel', () => {
    expect(wasEinfuegen(['application/pdf', 'image/png'], null, false)).toBe('pdf')
    expect(wasEinfuegen(['text/plain'], KOPIE_HINWEIS, true)).toBe('ablage')
    expect(wasEinfuegen(['text/plain'], KOPIE_HINWEIS, false)).toBeNull()
    expect(wasEinfuegen([], null, true)).toBe('ablage')
    expect(wasEinfuegen(['text/plain'], '   ', false)).toBeNull()
  })
  it('bricht lange Zeilen an Leerzeichen um, sehr lange Wörter notfalls mittendrin', () => {
    const satz = 'Die Zelle ist die kleinste Einheit des Lebens und besteht aus Zellmembran, Zellplasma und Zellkern.'
    const zeilen = umbrechen(satz)
    expect(zeilen.length).toBeGreaterThan(1)
    expect(zeilen.every((z) => z.length <= ZEILE_MAX)).toBe(true)
    expect(zeilen.join(' ')).toBe(satz)
    expect(umbrechen('x'.repeat(130))).toEqual(['x'.repeat(60), 'x'.repeat(60), 'x'.repeat(10)])
    expect(umbrechen('kurz')).toEqual(['kurz'])
  })
  it('bereitet Text auf: Zeilenenden, Tabulatoren, Leerzeilen am Rand, Länge; Hinweis und Leeres: nichts', () => {
    expect(textZumEinfuegen('\r\n\r\nA\tB\r\nC  \r\n\r\n')).toBe('A   B\nC')
    expect(textZumEinfuegen('a b')).toBe('a b')
    expect(textZumEinfuegen('x '.repeat(3000))!.length).toBeLessThanOrEqual(MAX_TEXT)
    expect(textZumEinfuegen(' \n ')).toBeNull()
    expect(textZumEinfuegen(KOPIE_HINWEIS)).toBeNull()
  })
  it('legt Text an die gedrückte Stelle (wie das Textwerkzeug) oder mittig in den Ausschnitt', () => {
    const an = eingefuegterText('Hallo', 36, '#0b1f4d', 't1', { x: 100.4, y: 200 }, [0, 0], textMass)
    expect(an).toEqual({ art: 'text', id: 't1', x: 100, y: Math.round(200 - 36 * 0.6), text: 'Hallo', groesse: 36, farbe: '#0b1f4d' })
    const mittig = eingefuegterText('Hallo', 36, '#0b1f4d', 't2', null, [500, 300], textMass)
    const [b, h] = textMass(mittig as Text)
    expect(Math.abs(mittig.x + b / 2 - 500)).toBeLessThanOrEqual(0.5)
    expect(Math.abs(mittig.y + h / 2 - 300)).toBeLessThanOrEqual(0.5)
  })
  it('holt die Stelle neben dem Blatt an dessen Rand', () => {
    expect(aufsBlattGeholt(-50, 400, [1000, 700])).toEqual({ x: 0, y: 400 })
    expect(aufsBlattGeholt(1200, 900, [1000, 700])).toEqual({ x: 1000, y: 700 })
    expect(aufsBlattGeholt(-50, -50, null)).toEqual({ x: -50, y: -50 })
  })
})

// ---------- Bedienung ----------
type Inhalt = { types: string[]; getType: (t: string) => Promise<Blob> }
const zwischenablage = (inhalte: Inhalt[] | Error) => {
  const read = vi.fn(() => (inhalte instanceof Error ? Promise.reject(inhalte) : Promise.resolve(inhalte)))
  Object.defineProperty(navigator, 'clipboard', { value: { read, writeText: () => Promise.resolve() }, configurable: true })
  return read
}
const alsText = (text: string): Inhalt => ({ types: ['text/plain'], getType: async () => ({ text: async () => text }) as unknown as Blob })
const alsBild = (): Inhalt => ({ types: ['image/png'], getType: async (t) => new Blob(['x'], { type: t }) })

beforeAll(() => {
  const ctx = new Proxy({}, { get: () => () => undefined, set: () => true })
  HTMLCanvasElement.prototype.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext']
  globalThis.Path2D = class {} as unknown as typeof Path2D
  HTMLElement.prototype.setPointerCapture = () => undefined
})
beforeEach(() => {
  vergissStift()
  probe.aufrufe = []
})

const bereit = () => screen.findByText('Auf diesem Gerät gespeichert')
const elemente = async () => (await ladeLetzteTafel())?.seiten[0].elemente ?? []
const flaeche = () => screen.getByTestId('zeichenflaeche')
const menue = () => screen.queryByRole('menu', { name: 'Hier einfügen' })
const punkt = (name: string) => screen.getByRole('menuitem', { name })
const rechtsklick = (x = 300, y = 200) => {
  fireEvent.pointerDown(flaeche(), { pointerId: 1, pointerType: 'mouse', button: 2, clientX: x, clientY: y })
  fireEvent.contextMenu(flaeche(), { clientX: x, clientY: y })
}
const warte = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)))

describe('Menü an der Stelle', () => {
  it('Rechtsklick öffnet das Menü; „Einfügen“ legt Text aus der Zwischenablage als Text auf die Tafel', async () => {
    const read = zwischenablage([alsText('Mitochondrien\r\nsind Kraftwerke')])
    render(<Tafel />)
    await bereit()
    rechtsklick()
    expect(menue()).toBeInTheDocument()
    expect(punkt('Bild oder PDF wählen …')).toBeInTheDocument()
    expect(punkt('Tabelle hier')).toBeInTheDocument()
    fireEvent.click(punkt('Einfügen'))
    expect(read).toHaveBeenCalledTimes(1) // direkt im Antippen (Safari verlangt das)
    expect(menue()).not.toBeInTheDocument()
    await waitFor(async () => expect(await elemente()).toHaveLength(1))
    expect((await elemente())[0]).toMatchObject({ art: 'text', text: 'Mitochondrien\nsind Kraftwerke' })
    expect(screen.getByRole('button', { name: 'Auswahl' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('fügt ein Bild aus der Zwischenablage ein – an der gedrückten Stelle', async () => {
    zwischenablage([alsBild()])
    render(<Tafel />)
    await bereit()
    rechtsklick(300, 200)
    fireEvent.click(punkt('Einfügen'))
    await waitFor(async () => expect(await elemente()).toHaveLength(1))
    const erstes = (await elemente())[0]
    expect(erstes).toMatchObject({ art: 'bild' })
    expect(probe.aufrufe).toEqual([['nimmBild', 'image/png']])
    // ein zweites Mal weiter rechts: liegt um genau so viel weiter rechts (Zoom 1 bei 100 %)
    rechtsklick(400, 200)
    fireEvent.click(punkt('Einfügen'))
    await waitFor(async () => expect(await elemente()).toHaveLength(2))
    const [a, b] = (await elemente()) as { x: number }[]
    expect(b.x).toBeGreaterThan(a.x)
  })

  it('meldet verständlich, wenn die Zwischenablage nicht gelesen werden darf', async () => {
    zwischenablage(new DOMException('abgelehnt', 'NotAllowedError'))
    render(<Tafel />)
    await bereit()
    rechtsklick()
    fireEvent.click(punkt('Einfügen'))
    expect(await screen.findByText('Die Zwischenablage ließ sich nicht lesen. Am PC geht auch Strg + V.')).toBeInTheDocument()
    expect(await elemente()).toEqual([])
  })

  it('„Tabelle hier“ öffnet das Feld zum Anlegen einer Tabelle; Escape schließt das Menü', async () => {
    zwischenablage([])
    render(<Tafel />)
    await bereit()
    rechtsklick()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(menue()).not.toBeInTheDocument()
    rechtsklick()
    fireEvent.click(punkt('Tabelle hier'))
    expect(screen.getByRole('dialog', { name: 'Tabelle einfügen' })).toBeInTheDocument()
  })

  it('langes Drücken mit dem Finger öffnet das Menü – nicht, wenn er sich bewegt oder vorher abhebt', async () => {
    render(<Tafel />)
    await bereit()
    const finger = { pointerType: 'touch', button: 0, isPrimary: true }
    // bewegt: kein Menü (es wird gezeichnet)
    fireEvent.pointerDown(flaeche(), { ...finger, pointerId: 5, clientX: 300, clientY: 200 })
    fireEvent.pointerMove(flaeche(), { ...finger, pointerId: 5, clientX: 340, clientY: 200 })
    await warte(DRUCK_MS + 50)
    fireEvent.pointerUp(flaeche(), { ...finger, pointerId: 5, clientX: 340, clientY: 200 })
    expect(menue()).not.toBeInTheDocument()
    // kurz angetippt: kein Menü
    fireEvent.pointerDown(flaeche(), { ...finger, pointerId: 6, clientX: 300, clientY: 200 })
    fireEvent.pointerUp(flaeche(), { ...finger, pointerId: 6, clientX: 300, clientY: 200 })
    await warte(DRUCK_MS + 50)
    expect(menue()).not.toBeInTheDocument()
    // stillgehalten: Menü, und es entsteht kein Punkt
    await warte(900) // das Bisherige ist gespeichert
    const vorher = (await elemente()).length
    fireEvent.pointerDown(flaeche(), { ...finger, pointerId: 7, clientX: 300, clientY: 200 })
    await warte(DRUCK_MS + 50)
    expect(menue()).toBeInTheDocument()
    fireEvent.pointerUp(flaeche(), { ...finger, pointerId: 7, clientX: 300, clientY: 200 })
    await warte(800)
    expect(await elemente()).toHaveLength(vorher)
    expect(menue()).toBeInTheDocument() // Abheben schließt es nicht
  })

  it('Stift: Halten begradigt, ein Rechtsklick-Ereignis (Windows) öffnet kein Menü', async () => {
    render(<Tafel />)
    await bereit()
    fireEvent.pointerDown(flaeche(), { pointerId: 9, pointerType: 'pen', button: 0, pressure: 0.5, clientX: 300, clientY: 200 })
    fireEvent.contextMenu(flaeche(), { clientX: 300, clientY: 200 })
    await warte(DRUCK_MS + 50)
    fireEvent.pointerUp(flaeche(), { pointerId: 9, pointerType: 'pen', button: 0, clientX: 300, clientY: 200 })
    expect(menue()).not.toBeInTheDocument()
  })
})

describe('Strg + V', () => {
  it('fügt Text von außen ein; bringt Word ein Bild der Auswahl mit, gilt der Text', async () => {
    render(<Tafel />)
    await bereit()
    const daten = (text: string, files: File[] = []) => ({ clipboardData: { files, getData: (t: string) => (t === 'text/plain' ? text : '') } })
    fireEvent.paste(window, daten('Aus Word', [new File(['x'], 'image.png', { type: 'image/png' })]))
    await waitFor(async () => expect(await elemente()).toHaveLength(1))
    expect((await elemente())[0]).toMatchObject({ art: 'text', text: 'Aus Word' })
    expect(probe.aufrufe).toEqual([])
    // der Hinweis der Tafel selbst wird nie als Text eingefügt
    fireEvent.paste(window, daten(KOPIE_HINWEIS))
    await warte(100)
    expect(await elemente()).toHaveLength(1)
  })
})
