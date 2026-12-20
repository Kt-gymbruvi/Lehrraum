// SPEC-stunden-und-startknoepfe, Etappe L: Lernangebot als Knopf auf der Tafel – Datenmodell Version 19, Beschriftung,
// „Auf die Tafel“ im Feld „Unterricht“, Tipp öffnet am Beamer, Freigabe an ein laufendes Mitmachen.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { neueSeite, neuesTafelbild, pruefeTafel, TAFEL_VERSION, type Startknopf } from '../kern/modell.ts'
import { neuerStartknopf, startUntertitel, umverknuepft } from '../kern/startknopf.ts'
import { lernangebotLink, MAX_MATERIAL } from '../kern/material.ts'
import { neuerSitzungsCode, neuerSitzungsSchluessel } from '../kern/sitzung.ts'
import { lernangebotAnFreigabe, merkeFreigabe, vergissFreigabe } from '../speicher/freigabe.ts'
import { ladeLetzteTafel, speichereTafel } from '../speicher/datenbank.ts'
import Tafel from '../tafel/Tafel.tsx'
import { Unterrichtwahl } from '../tafel/Unterrichtwahl.tsx'
import { vergissStift } from '../tafel/Zeichenflaeche.tsx'

const server = vi.hoisted(() => ({
  ende: '2999-01-01T00:00:00Z',
  material: [] as unknown[],
  fehler: null as Error | null,
  setzeMaterial: vi.fn(),
}))

vi.mock('../speicher/server.ts', async (original) => ({
  ...(await original<typeof import('../speicher/server.ts')>()),
  istAngemeldet: async () => false,
  mitmachenStand: async () => {
    if (server.fehler) throw server.fehler
    return { ende: server.ende, pause: false, plaetze: [], material: server.material, klassenfunk: null }
  },
  setzeMaterial: async (...a: unknown[]) => server.setzeMaterial(...a),
}))

vi.mock('../speicher/lernangebote.ts', () => ({
  ladeLernangebote: async () => ({
    angebote: [{ ordner: 'zellatmung', titel: 'Zellatmung', fach: 'Biologie', stufen: ['sek2'] }],
    faecher: [],
    stufen: [],
  }),
}))

const knopf = (x: Partial<Startknopf> = {}): Startknopf => ({ art: 'start', id: 'k', x: 100, y: 100, b: 140, h: 227, ziel: 'lernangebot', zielId: 'zellatmung', titel: 'Zellatmung', fach: 'Biologie', ...x })
const roh = (elemente: unknown[], version = TAFEL_VERSION) => pruefeTafel({ schema: 'lehrraum/tafel', version, id: 't', seiten: [{ id: 's', elemente }] })

describe('Lernangebot-Knopf – Datenmodell Version 19', () => {
  it('prüft Ordnername und Fach; Fach nur beim Lernangebot, Teams nie', () => {
    expect(TAFEL_VERSION).toBe(23)
    const t = roh([
      knopf(),
      knopf({ id: 'k2', fach: '  Sport  ', teams: 3 }),
      knopf({ id: 'k3', zielId: 'Zellatmung' }), // Großbuchstaben: kein Ordner der Startseite
      knopf({ id: 'k4', zielId: 'a'.repeat(61) }),
      knopf({ id: 'k5', fach: 'x'.repeat(100) }),
      { ...knopf({ id: 'k6', ziel: 'quizzo', zielId: 'ABC_1' }), fach: 'Biologie' },
    ])!
    const e = t.seiten[0].elemente as Startknopf[]
    expect(e.map((x) => x.id)).toEqual(['k', 'k2', 'k5', 'k6'])
    expect(e[0]).toEqual(knopf())
    expect(e[1]).toEqual(knopf({ id: 'k2', fach: 'Sport' }))
    expect(e[2].fach).toHaveLength(40)
    expect(e[3]).not.toHaveProperty('fach')
  })

  it('neuer Knopf und Untertitel „Lernangebot · Fach“; neu verknüpfen wechselt sauber zwischen den Arten', () => {
    const k = neuerStartknopf('lernangebot', 'zellatmung', 'Zellatmung', 0, 0, { fach: 'Biologie', teams: 3 })
    expect(k).toMatchObject({ ziel: 'lernangebot', zielId: 'zellatmung', fach: 'Biologie' })
    expect(k).not.toHaveProperty('teams')
    expect(startUntertitel(k)).toBe('Lernangebot · Biologie')
    expect(startUntertitel(neuerStartknopf('lernangebot', 'x', 'X', 0, 0))).toBe('Lernangebot')
    const q = umverknuepft(k, 'quizzo', 'Q1', 'Quiz', { teams: 4 })
    expect(q).toMatchObject({ ziel: 'quizzo', teams: 4 })
    expect(q).not.toHaveProperty('fach')
  })
})

describe('Lernangebot an ein laufendes Mitmachen', () => {
  const KLASSE = 'abc123'
  beforeEach(() => {
    Object.assign(server, { ende: '2999-01-01T00:00:00Z', material: [], fehler: null })
    server.setzeMaterial.mockClear()
    merkeFreigabe(KLASSE, { code: neuerSitzungsCode(), schluessel: neuerSitzungsSchluessel() })
  })

  it('gibt das Lernangebot für alle frei – zusätzlich zu dem, was schon freigegeben ist', async () => {
    server.material = [{ ordner: 'blut', gruppe: 'g1' }]
    expect(await lernangebotAnFreigabe(KLASSE, 'zellatmung')).toBe('freigegeben')
    expect(server.setzeMaterial).toHaveBeenCalledWith(expect.any(String), [{ ordner: 'blut', gruppe: 'g1' }, { ordner: 'zellatmung' }])
  })

  it('schon freigegeben, voll, abgelaufen, ohne Freigabe oder ohne Verbindung: nichts wird geschrieben', async () => {
    server.material = [{ ordner: 'zellatmung' }]
    expect(await lernangebotAnFreigabe(KLASSE, 'zellatmung')).toBe('schon')
    server.material = Array.from({ length: MAX_MATERIAL }, (_, i) => ({ ordner: `a${i}` }))
    expect(await lernangebotAnFreigabe(KLASSE, 'zellatmung')).toBe('voll')
    server.material = []
    server.ende = '2000-01-01T00:00:00Z'
    expect(await lernangebotAnFreigabe(KLASSE, 'zellatmung')).toBe('keine')
    server.ende = '2999-01-01T00:00:00Z'
    server.fehler = new Error('offline')
    expect(await lernangebotAnFreigabe(KLASSE, 'zellatmung')).toBe('keine')
    vergissFreigabe(KLASSE)
    server.fehler = null
    expect(await lernangebotAnFreigabe(KLASSE, 'zellatmung')).toBe('keine')
    expect(server.setzeMaterial).not.toHaveBeenCalled()
  })
})

describe('Lernangebot-Knopf – Bedienung', () => {
  beforeAll(() => {
    const ctx = new Proxy({}, { get: (_, n) => (n === 'measureText' ? () => ({ width: 20 }) : () => undefined), set: () => true })
    HTMLCanvasElement.prototype.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext']
    globalThis.Path2D = class {} as unknown as typeof Path2D
    HTMLElement.prototype.setPointerCapture = () => undefined
  })
  let oeffne: ReturnType<typeof vi.spyOn>
  beforeEach(() => {
    vergissStift()
    oeffne = vi.spyOn(window, 'open').mockImplementation(() => null)
  })
  afterEach(() => oeffne.mockRestore())

  it('„Unterricht“ → Lernangebot → „Auf die Tafel“ legt einen Knopf mit Titel und Fach auf die Seite', async () => {
    const nutzer = userEvent.setup()
    render(<Tafel />)
    await screen.findByText('Auf diesem Gerät gespeichert')
    await nutzer.click(screen.getByRole('button', { name: 'Unterricht' }))
    await nutzer.click(screen.getByRole('button', { name: /^Lernangebot/ }))
    const liste = await screen.findByRole('list', { name: 'Lernangebote' })
    await nutzer.click(within(liste).getByRole('button', { name: 'Auf die Tafel: „Zellatmung“' }))
    await waitFor(async () => expect((await ladeLetzteTafel())!.seiten[0].elemente).toHaveLength(1))
    expect((await ladeLetzteTafel())!.seiten[0].elemente[0]).toMatchObject({ art: 'start', ziel: 'lernangebot', zielId: 'zellatmung', titel: 'Zellatmung', fach: 'Biologie' })
    expect(oeffne).not.toHaveBeenCalled() // nur hingelegt, nicht geöffnet
  })

  it('ist ein Knopf ausgewählt, verknüpft „Knopf verknüpfen“ ihn mit dem Lernangebot', async () => {
    const nutzer = userEvent.setup()
    const beiAufTafel = vi.fn()
    render(<Unterrichtwahl beiAufTafel={beiAufTafel} knopf={knopf({ ziel: 'quizzo', zielId: 'Q1', titel: 'Quiz' })} />)
    await nutzer.click(screen.getByRole('button', { name: 'Unterricht' }))
    await nutzer.click(screen.getByRole('button', { name: /^Lernangebot/ }))
    await nutzer.click(await screen.findByRole('button', { name: 'Knopf verknüpfen: „Zellatmung“' }))
    expect(beiAufTafel).toHaveBeenCalledWith('lernangebot', 'zellatmung', 'Zellatmung', { fach: 'Biologie' })
  })

  it('ein Tipp mit dem Stift öffnet das Lernangebot am Beamer – ohne Anmeldung, ohne Punkt auf der Tafel', async () => {
    await speichereTafel({ ...neuesTafelbild('Tafel', 'unendlich'), kamera: { x: 0, y: 0, zoom: 1 }, seiten: [neueSeite([knopf()])] })
    render(<Tafel />)
    await screen.findByText('Auf diesem Gerät gespeichert')
    const flaeche = screen.getByTestId('zeichenflaeche')
    const stift = { pointerId: 1, pointerType: 'pen', button: 0, pressure: 0.5 }
    fireEvent.pointerDown(flaeche, { ...stift, clientX: 170, clientY: 170 })
    fireEvent.pointerUp(flaeche, { ...stift, clientX: 171, clientY: 170 })
    expect(oeffne).toHaveBeenCalledWith('/lernen/zellatmung/?tafel=frei', '_blank', 'noopener') // „‹ Tafel“ im Lernangebot
    expect(await screen.findByText('„Zellatmung“ ist am Beamer offen (neuer Tab).')).toBeInTheDocument()
    expect((await ladeLetzteTafel())!.seiten[0].elemente).toEqual([knopf()])
  })

  it('Auswahlleiste: „QR-Code“ zeigt die Adresse des Lernangebots groß, ohne es zu öffnen; Esc schließt', async () => {
    const nutzer = userEvent.setup()
    await speichereTafel({ ...neuesTafelbild('Tafel', 'unendlich'), kamera: { x: 0, y: 0, zoom: 1 }, seiten: [neueSeite([knopf()])] })
    render(<Tafel />)
    await screen.findByText('Auf diesem Gerät gespeichert')
    await nutzer.click(screen.getByRole('button', { name: 'Auswahl' }))
    const flaeche = screen.getByTestId('zeichenflaeche')
    const maus = { pointerId: 2, pointerType: 'mouse', button: 0 }
    fireEvent.pointerDown(flaeche, { ...maus, clientX: 170, clientY: 170 })
    fireEvent.pointerUp(flaeche, { ...maus, clientX: 170, clientY: 170 })
    await nutzer.click(await screen.findByRole('button', { name: 'QR-Code' }))
    const karte = await screen.findByRole('dialog', { name: 'QR-Code: Zellatmung' })
    expect(within(karte).getByRole('img', { name: /QR-Code zu .*\/lernen\/zellatmung\/$/ })).toBeInTheDocument()
    expect(oeffne).not.toHaveBeenCalled()
    await nutzer.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'QR-Code: Zellatmung' })).not.toBeInTheDocument()
  })

  it('Adresse für den QR-Code: Herkunft plus Ordner, ohne Rückweg; unbekannter Ordner fällt auf die Übersicht', () => {
    expect(lernangebotLink('zellatmung', 'https://kt-gymbruvi.github.io/')).toBe('https://kt-gymbruvi.github.io/lernen/zellatmung/')
    expect(lernangebotLink('Zellatmung!', 'https://x.de')).toBe('https://x.de/lernen/')
  })
})
