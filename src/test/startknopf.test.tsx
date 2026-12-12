// SPEC-stunden-und-startknoepfe, Etappe K: Start-Knöpfe für Quizzo und Klassenfunk auf der Tafel – Datenmodell
// Version 18, Geometrie, Kopie, Beschriftung, Tipp erkennen, Schülerseiten ohne Knöpfe, Bedienung in der Tafel.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { neueSeite, neuesTafelbild, pruefeTafel, TAFEL_VERSION, type Element, type Startknopf, type Strich } from '../kern/modell.ts'
import { gedreht, rahmen, skaliert, trifft, verschoben } from '../kern/geometrie.ts'
import { nurEcken } from '../kern/auswahl.ts'
import { kopie } from '../kern/seiten.ts'
import { textVon } from '../kern/suche.ts'
import { kritzelZiele } from '../kern/kritzeln.ts'
import { fuerSchueler } from '../kern/blatt.ts'
import { pruefeAbgabeSeite } from '../kern/sitzung.ts'
import { istTipp, neuerStartknopf, ohneStartknoepfe, startknopfBei, startTitelZeilen, startUntertitel, STARTKNOPF_GROESSE, umverknuepft } from '../kern/startknopf.ts'
import { ladeLetzteTafel, speichereTafel } from '../speicher/datenbank.ts'
import Tafel from '../tafel/Tafel.tsx'
import { Unterrichtwahl } from '../tafel/Unterrichtwahl.tsx'
import { vergissStift } from '../tafel/Zeichenflaeche.tsx'

const Q1 = '11111111-1111-4111-8111-111111111111'
const P1 = '33333333-3333-4333-8333-333333333333'
const SPIEL = '44444444-4444-4444-8444-444444444444'
const KF = '55555555-5555-4555-8555-555555555555'

const server = vi.hoisted(() => ({
  angemeldet: true,
  startFehler: null as Error | null,
  starteQuizzo: vi.fn(),
  starteKlassenfunk: vi.fn(),
}))

vi.mock('../speicher/server.ts', async (original) => ({
  ...(await original<typeof import('../speicher/server.ts')>()),
  istAngemeldet: async () => server.angemeldet,
  ladeQuizze: async () => [{ id: Q1, titel: 'Zellorganellen', ordner: null, zuletzt_benutzt: null, geaendert_am: '2026-12-10T08:00:00Z' }],
  ladeKlassenfunkPraesentationen: async () => [{ id: P1, titel: 'Vorwissen Genetik' }],
  starteQuizzo: async (...a: unknown[]) => {
    server.starteQuizzo(...a)
    if (server.startFehler) throw server.startFehler
    return { id: SPIEL, pin: '123456' }
  },
  starteKlassenfunk: async (...a: unknown[]) => {
    server.starteKlassenfunk(...a)
    return { id: KF, pin: '654321' }
  },
  merkeQuizBenutzt: async () => undefined,
}))

const knopf = (x: Partial<Startknopf> = {}): Startknopf => ({ art: 'start', id: 'k', x: 100, y: 100, b: 140, h: 227, ziel: 'quizzo', zielId: Q1, titel: 'Zellorganellen', ...x })
const roh = (elemente: unknown[], version = TAFEL_VERSION) => pruefeTafel({ schema: 'lehrraum/tafel', version, id: 't', seiten: [{ id: 's', elemente }] })

describe('Start-Knopf – Datenmodell Version 19', () => {
  it('Version 18; Knöpfe werden geprüft, Unbrauchbares fällt weg, Teams nur bei Quizzo', () => {
    expect(TAFEL_VERSION).toBe(19)
    const t = roh([
      knopf(),
      knopf({ id: 'k2', ziel: 'klassenfunk', zielId: P1, titel: '  Vorwissen  ', teams: 3 } as Partial<Startknopf>),
      knopf({ id: 'k3', teams: 4 }),
      knopf({ id: 'k4', teams: 9 }),
      { ...knopf({ id: 'k5' }), ziel: 'kahoot' },
      { ...knopf({ id: 'k6' }), zielId: '../böse' },
      { ...knopf({ id: 'k7' }), b: -5 },
      { ...knopf({ id: 'k8' }), titel: 'x'.repeat(500), drehung: 30, gesperrt: true },
    ])!
    const e = t.seiten[0].elemente as Startknopf[]
    expect(e.map((x) => x.id)).toEqual(['k', 'k2', 'k3', 'k4', 'k8'])
    expect(e[1]).toEqual(knopf({ id: 'k2', ziel: 'klassenfunk', zielId: P1, titel: 'Vorwissen' }))
    expect(e[2].teams).toBe(4)
    expect(e[3].teams).toBeUndefined()
    expect(e[4].titel).toHaveLength(120)
    expect(e[4]).not.toHaveProperty('drehung') // Knöpfe drehen sich nie
    expect(e[4].gesperrt).toBe(true)
    // Version 17 wird übernommen, Version 19 abgelehnt (ein altes Gerät verwirft den Knopf nicht stillschweigend)
    expect(roh([knopf()], 17)!.version).toBe(19)
    expect(roh([knopf()], 18)!.version).toBe(19)
    expect(roh([knopf()], 20)).toBeNull()
  })

  it('neuer Knopf mittig um den Punkt, mit Teams nur für Quizzo; neu verknüpfen behält Lage und Größe', () => {
    const k = neuerStartknopf('quizzo', Q1, ' Herz ', 500, 400, { teams: 3 })
    expect(k.b).toBe(STARTKNOPF_GROESSE)
    expect(k.x + k.b / 2).toBe(500)
    expect(k.y + k.h / 2).toBe(400)
    expect(k.titel).toBe('Herz')
    expect(k.teams).toBe(3)
    expect(neuerStartknopf('klassenfunk', P1, 'x', 0, 0, { teams: 3 }).teams).toBeUndefined()
    const n = umverknuepft({ ...k, x: 7 }, 'klassenfunk', P1, 'Genetik', { teams: 5 })
    expect(n).toMatchObject({ id: k.id, x: 7, b: k.b, ziel: 'klassenfunk', zielId: P1, titel: 'Genetik' })
    expect(n).not.toHaveProperty('teams')
    expect(startUntertitel(k)).toBe('Quizzo · 3 Teams')
    expect(startUntertitel(n)).toBe('Klassenfunk')
  })

  it('Geometrie: Rahmen, Treffer, Verschieben, nur gleichmäßig strecken, Drehen verschiebt nur', () => {
    const k = knopf()
    expect(rahmen(k)).toEqual([100, 100, 240, 327])
    expect(trifft(k, 150, 300, 0)).toBe(true)
    expect(trifft(k, 50, 50, 0)).toBe(false)
    expect(verschoben(k, 10, -10)).toMatchObject({ x: 110, y: 90 })
    const s = skaliert(k, 100, 100, 2, 0.5, true)
    expect(s.b / s.h).toBeCloseTo(k.b / k.h)
    expect(s.b).toBe(280)
    expect(skaliert(k, 100, 100, 0.01, 0.01, true).b).toBe(20) // nicht kleiner als 20
    expect(nurEcken([k])).toBe(true)
    const d = gedreht(k, 0, 0, 90)
    expect(d).not.toHaveProperty('drehung')
    expect(d.b).toBe(k.b)
  })

  it('Kopie, Suche, Kritzeln, Titel in zwei Zeilen, Tipp, oberster Knopf', () => {
    const c = kopie(knopf(), 5, 5) as Startknopf
    expect(c.id).not.toBe('k')
    expect(c).toMatchObject({ x: 105, zielId: Q1 })
    expect(textVon(knopf())).toBe('Zellorganellen')
    // Kritzeln über einen Knopf löscht ihn nicht
    const kritzel: Strich = { art: 'strich', id: 's', werkzeug: 'stift', farbe: '#000000', staerke: 4, druckEcht: false, punkte: Array.from({ length: 12 }, (_, i): [number, number, number] => [100 + (i % 2) * 140, 110 + i * 18, 0.5]) }
    expect(kritzelZiele(kritzel, [knopf()])).toEqual([])
    const lang = startTitelZeilen(knopf({ titel: 'Zellorganellen und ihre Aufgaben in der tierischen und pflanzlichen Zelle' }))
    expect(lang).toHaveLength(2)
    expect(lang[1].endsWith('…')).toBe(true)
    expect(startTitelZeilen(knopf({ titel: '' }))).toEqual(['Ohne Titel'])
    expect(istTipp(5, 200)).toBe(true)
    expect(istTipp(30, 200)).toBe(false)
    expect(istTipp(2, 2000)).toBe(false)
    const oben = knopf({ id: 'oben', x: 120, gesperrt: true })
    expect(startknopfBei([knopf(), oben], 150, 150)?.id).toBe('oben') // auch gesperrt: startet trotzdem
    expect(startknopfBei([knopf()], 10, 10)).toBeNull()
  })

  it('Schülerseiten: Aufgabenblatt und Abgaben ohne Start-Knöpfe', () => {
    const strich: Element = { art: 'strich', id: 's', werkzeug: 'stift', farbe: '#000000', staerke: 4, druckEcht: false, punkte: [[0, 0, 0.5], [10, 10, 0.5]] }
    const seite = neueSeite([knopf(), strich])
    expect(fuerSchueler(seite, 'a4-quer').elemente.map((e) => e.art)).toEqual(['strich'])
    expect(pruefeAbgabeSeite(JSON.parse(JSON.stringify(seite)))!.elemente.map((e) => e.art)).toEqual(['strich'])
    expect(ohneStartknoepfe([knopf(), strich])).toEqual([strich])
  })
})

describe('Start-Knopf – Bedienung', () => {
  beforeAll(() => {
    const ctx = new Proxy({}, { get: (_, n) => (n === 'measureText' ? () => ({ width: 20 }) : () => undefined), set: () => true })
    HTMLCanvasElement.prototype.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext']
    globalThis.Path2D = class {} as unknown as typeof Path2D
    HTMLElement.prototype.setPointerCapture = () => undefined
  })
  let oeffne: ReturnType<typeof vi.spyOn>
  let tab: { location: { href: string }; closed: boolean; opener: unknown; close: ReturnType<typeof vi.fn> } | null
  beforeEach(() => {
    vergissStift()
    tab = { location: { href: '' }, closed: false, opener: window, close: vi.fn() }
    oeffne = vi.spyOn(window, 'open').mockImplementation((adresse?: string | URL) => (adresse === '' ? (tab as unknown as Window) : null))
    Object.assign(server, { angemeldet: true, startFehler: null })
    server.starteQuizzo.mockClear()
    server.starteKlassenfunk.mockClear()
  })
  afterEach(() => oeffne.mockRestore())

  const bereit = () => screen.findByText('Auf diesem Gerät gespeichert')
  const stift = { pointerId: 1, pointerType: 'pen', button: 0, pressure: 0.5 }
  /** Tafel (unendlich, Ansicht 0/0, 100 %) mit einem Knopf bei 100/100 … 240/327 */
  async function tafelMitKnopf(k: Startknopf = knopf({ teams: 3 })) {
    const t = neuesTafelbild('Tafel', 'unendlich')
    await speichereTafel({ ...t, kamera: { x: 0, y: 0, zoom: 1 }, seiten: [neueSeite([k])] })
    render(<Tafel />)
    await bereit()
    return screen.getByTestId('zeichenflaeche')
  }

  it('ein Tipp mit dem Stift startet das Quiz mit seinem Modus – kein Punkt bleibt auf der Tafel', async () => {
    const flaeche = await tafelMitKnopf()
    fireEvent.pointerDown(flaeche, { ...stift, clientX: 170, clientY: 170 })
    fireEvent.pointerMove(flaeche, { ...stift, clientX: 172, clientY: 171 })
    fireEvent.pointerUp(flaeche, { ...stift, clientX: 172, clientY: 171 })
    await waitFor(() => expect(tab!.location.href).toBe(`/Quizzo/#/leiten/spiel/${SPIEL}?tafel=frei`))
    expect(server.starteQuizzo).toHaveBeenCalledWith(Q1, 'team', 3)
    expect(await screen.findByText('„Zellorganellen“ läuft – QR-Code im neuen Tab.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Rückgängig' })).toBeDisabled()
  })

  it('ein Strich, der auf dem Knopf beginnt, bleibt ein Strich und startet nichts', async () => {
    const flaeche = await tafelMitKnopf()
    fireEvent.pointerDown(flaeche, { ...stift, clientX: 170, clientY: 170 })
    for (let i = 1; i <= 10; i++) fireEvent.pointerMove(flaeche, { ...stift, clientX: 170 + i * 20, clientY: 170 + i * 5 })
    fireEvent.pointerUp(flaeche, { ...stift, clientX: 370, clientY: 220 })
    await waitFor(async () => expect((await ladeLetzteTafel())!.seiten[0].elemente.map((e) => e.art)).toEqual(['start', 'strich']))
    const s = (await ladeLetzteTafel())!.seiten[0].elemente[1] as Strich
    expect(s.punkte[0].slice(0, 2)).toEqual([170, 170]) // beginnt dort, wo der Stift aufgesetzt hat
    expect(server.starteQuizzo).not.toHaveBeenCalled()
    expect(oeffne).not.toHaveBeenCalled()
  })

  it('ohne Anmeldung: Hinweis, der vorab geöffnete Tab schließt sich wieder', async () => {
    server.angemeldet = false
    const flaeche = await tafelMitKnopf(knopf({ ziel: 'klassenfunk', zielId: P1, titel: 'Genetik' }))
    fireEvent.pointerDown(flaeche, { ...stift, clientX: 150, clientY: 150 })
    fireEvent.pointerUp(flaeche, { ...stift, clientX: 150, clientY: 150 })
    expect(await screen.findByText('Nicht angemeldet – bitte in Klassenfunk anmelden, dann startet der Knopf.')).toBeInTheDocument()
    expect(tab!.close).toHaveBeenCalled()
    expect(server.starteKlassenfunk).not.toHaveBeenCalled()
  })

  it('Fehler beim Start (z. B. Quiz gelöscht): klare Meldung', async () => {
    server.startFehler = new Error('QUIZZO: Quiz nicht gefunden.') // so meldet es spiel_erstellen (gelöscht oder fremd)
    const flaeche = await tafelMitKnopf()
    fireEvent.pointerDown(flaeche, { ...stift, clientX: 150, clientY: 150 })
    fireEvent.pointerUp(flaeche, { ...stift, clientX: 150, clientY: 150 })
    expect(await screen.findByText(/„Zellorganellen“ ließ sich nicht starten: Quiz nicht gefunden\. Gibt es das Quiz noch in deinem Konto\?/)).toBeInTheDocument()
    expect(tab!.close).toHaveBeenCalled()
  })

  it('Klassenfunk: „Präsentation nicht gefunden“ ohne Vorsilbe „KF:“', async () => {
    const { fehlerText } = await import('../speicher/server.ts')
    expect(fehlerText(new Error('KF: Präsentation nicht gefunden.'))).toBe('Präsentation nicht gefunden.')
  })

  it('gesperrter Tab: der nächste Tipp öffnet die schon laufende Lobby, ohne neu zu starten', async () => {
    tab = null
    const flaeche = await tafelMitKnopf()
    fireEvent.pointerDown(flaeche, { ...stift, clientX: 150, clientY: 150 })
    fireEvent.pointerUp(flaeche, { ...stift, clientX: 150, clientY: 150 })
    expect(await screen.findByText(/Browser hat den neuen Tab gesperrt/)).toBeInTheDocument()
    fireEvent.pointerDown(flaeche, { ...stift, clientX: 150, clientY: 150 })
    fireEvent.pointerUp(flaeche, { ...stift, clientX: 150, clientY: 150 })
    expect(oeffne).toHaveBeenLastCalledWith(`/Quizzo/#/leiten/spiel/${SPIEL}?tafel=frei`, '_blank', 'noopener')
    expect(server.starteQuizzo).toHaveBeenCalledTimes(1)
  })

  it('mit der Auswahl wird der Knopf ausgewählt (nicht gestartet); „Starten“ in der Auswahlleiste', async () => {
    const nutzer = userEvent.setup()
    const flaeche = await tafelMitKnopf()
    await nutzer.click(screen.getByRole('button', { name: 'Auswahl' }))
    const maus = { pointerId: 2, pointerType: 'mouse', button: 0 }
    fireEvent.pointerDown(flaeche, { ...maus, clientX: 150, clientY: 150 })
    fireEvent.pointerUp(flaeche, { ...maus, clientX: 150, clientY: 150 })
    expect(server.starteQuizzo).not.toHaveBeenCalled()
    await nutzer.click(await screen.findByRole('button', { name: 'Starten' }))
    await waitFor(() => expect(server.starteQuizzo).toHaveBeenCalledWith(Q1, 'team', 3))
  })

  it('„Unterricht“ → Quizzo → „Auf die Tafel“ legt einen Knopf mit dem gewählten Modus auf die Seite', async () => {
    const nutzer = userEvent.setup()
    render(<Tafel />)
    await bereit()
    await nutzer.click(screen.getByRole('button', { name: 'Unterricht' }))
    await nutzer.click(screen.getByRole('button', { name: /^Quizzo/ }))
    await nutzer.click(await screen.findByRole('button', { name: '2 Teams' }))
    await nutzer.click(screen.getByRole('button', { name: 'Auf die Tafel: „Zellorganellen“, 2 Teams' }))
    await waitFor(async () => expect((await ladeLetzteTafel())!.seiten[0].elemente).toHaveLength(1))
    const k = (await ladeLetzteTafel())!.seiten[0].elemente[0] as Startknopf
    expect(k).toMatchObject({ art: 'start', ziel: 'quizzo', zielId: Q1, titel: 'Zellorganellen', teams: 2 })
    expect(server.starteQuizzo).not.toHaveBeenCalled() // nur hingelegt, nicht gestartet
    expect(screen.getByRole('button', { name: 'Starten' })).toBeInTheDocument() // gleich ausgewählt
  })

  it('ist ein Knopf ausgewählt, heißt es „Knopf verknüpfen“', async () => {
    const nutzer = userEvent.setup()
    const beiAufTafel = vi.fn()
    render(<Unterrichtwahl beiAufTafel={beiAufTafel} knopf={knopf()} />)
    await nutzer.click(screen.getByRole('button', { name: 'Unterricht' }))
    await nutzer.click(screen.getByRole('button', { name: /^Klassenfunk/ }))
    const liste = await screen.findByRole('list', { name: 'Präsentationen' })
    await nutzer.click(within(liste).getByRole('button', { name: 'Knopf verknüpfen: „Vorwissen Genetik“' }))
    expect(beiAufTafel).toHaveBeenCalledWith('klassenfunk', P1, 'Vorwissen Genetik', {})
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
