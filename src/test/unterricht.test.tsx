import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Unterrichtwahl } from '../tafel/Unterrichtwahl.tsx'
import { filtereNachTitel, mitRueckweg, pruefeLaufendeSpiele, pruefeQuizze, pruefeSpiel, quizModus, quizzoBeitritt, quizzoLeiten, sortiereQuizze } from '../kern/quizzo.ts'

const Q1 = '11111111-1111-4111-8111-111111111111'
const Q2 = '22222222-2222-4222-8222-222222222222'
const P1 = '33333333-3333-4333-8333-333333333333'
const SPIEL = '44444444-4444-4444-8444-444444444444'
const KF = '55555555-5555-4555-8555-555555555555'
const CODE = 'A'.repeat(22)
const SCHLUESSEL = 'b'.repeat(43)

const server = vi.hoisted(() => ({
  angemeldet: true,
  quizze: [] as unknown[],
  praes: [] as unknown[],
  ende: '',
  startFehler: null as Error | null,
  starteQuizzo: vi.fn(),
  starteKlassenfunk: vi.fn(),
  setzeKlassenfunk: vi.fn(),
  setzeQuizzo: vi.fn(),
  merkeQuizBenutzt: vi.fn(),
}))

vi.mock('../speicher/server.ts', async (original) => ({
  ...(await original<typeof import('../speicher/server.ts')>()),
  istAngemeldet: async () => server.angemeldet,
  ladeQuizze: async () => server.quizze,
  ladeKlassenfunkPraesentationen: async () => server.praes,
  starteQuizzo: async (...a: unknown[]) => {
    server.starteQuizzo(...a)
    if (server.startFehler) throw server.startFehler
    return { id: SPIEL, pin: '123456' }
  },
  starteKlassenfunk: async (...a: unknown[]) => {
    server.starteKlassenfunk(...a)
    return { id: KF, pin: '654321' }
  },
  merkeQuizBenutzt: async (id: string) => server.merkeQuizBenutzt(id),
  mitmachenStand: async () => ({ ende: server.ende, pause: false, plaetze: [], material: [], klassenfunk: null }),
  setzeKlassenfunk: async (...a: unknown[]) => server.setzeKlassenfunk(...a),
  setzeQuizzo: async (...a: unknown[]) => server.setzeQuizzo(...a),
}))

vi.mock('../speicher/lernangebote.ts', () => ({
  ladeLernangebote: async () => ({
    angebote: [
      { ordner: 'blut', titel: 'Blut und Kreislauf', fach: 'bio', stufen: ['10'], text: 'Herz' },
      { ordner: 'zellatmung', titel: 'Zellatmung', fach: 'bio', stufen: ['sek2'] },
    ],
    faecher: [],
    stufen: [],
  }),
}))

describe('Schnellstart: Quizzo und Klassenfunk (Kern)', () => {
  it('prüft Quizze, sortiert nach „zuletzt benutzt“ und sucht in Titel und Ordner', () => {
    const q = pruefeQuizze([
      { id: Q1, titel: 'Zelle', ordner: 'Bio/7', zuletzt_benutzt: null, geaendert_am: '2026-12-10T08:00:00Z' },
      { id: Q2, titel: 'Herz', ordner: null, zuletzt_benutzt: '2026-12-01T08:00:00Z', geaendert_am: '2026-11-01T08:00:00Z' },
      { id: 'kaputt', titel: 'x' },
      null,
    ])
    expect(q.map((x) => x.titel)).toEqual(['Zelle', 'Herz'])
    expect(sortiereQuizze(q).map((x) => x.titel)).toEqual(['Herz', 'Zelle'])
    expect(filtereNachTitel(q, 'bio').map((x) => x.titel)).toEqual(['Zelle'])
    expect(filtereNachTitel(q, '  ')).toHaveLength(2)
    expect(pruefeQuizze('nichts')).toEqual([])
  })

  it('Modus, Spielkennung und Adresse nur aus geprüften Werten', () => {
    expect(quizModus(null)).toEqual({ modus: 'klassisch' })
    expect(quizModus(9)).toEqual({ modus: 'team', teams: 6 })
    expect(quizModus(1)).toEqual({ modus: 'team', teams: 2 })
    expect(pruefeSpiel({ id: SPIEL, pin: '1' })).toEqual({ id: SPIEL, pin: null })
    expect(pruefeSpiel({ id: SPIEL, pin: '123456' })).toEqual({ id: SPIEL, pin: '123456' })
    expect(pruefeSpiel({ id: '../x' })).toBeNull()
    expect(quizzoLeiten(SPIEL)).toBe(`/Quizzo/#/leiten/spiel/${SPIEL}`)
    expect(() => quizzoLeiten('javascript:alert(1)')).toThrow()
  })

  it('Quizzo über Mitmachen: Beitritt und laufende Spiele nur aus geprüften Werten', () => {
    expect(quizzoBeitritt('123456')).toBe('/Quizzo/#/mitspielen?pin=123456')
    expect(quizzoBeitritt('../x')).toBe('/Quizzo/#/mitspielen?pin=')
    expect(pruefeLaufendeSpiele([
      { id: SPIEL, pin: '123456', status: 'lobby', quizze: { titel: 'Zelle' } },
      { id: SPIEL, pin: '222222', status: 'ende', quizze: { titel: 'vorbei' } },
      { id: SPIEL, pin: '12', status: 'lobby' },
      { id: 'x', pin: '333333', status: 'frage' },
      { id: SPIEL, pin: '444444', status: 'frage', quizze: null },
    ])).toEqual([{ id: SPIEL, pin: '123456', titel: 'Zelle' }, { id: SPIEL, pin: '444444', titel: 'Quiz' }])
    expect(pruefeLaufendeSpiele(null)).toEqual([])
  })

  it('Rückweg zur Tafel: nur „frei“ oder eine geprüfte Klassenkennung', () => {
    expect(mitRueckweg('/Quizzo/#/leiten/spiel/x', 'abc12345')).toBe('/Quizzo/#/leiten/spiel/x?tafel=abc12345')
    expect(mitRueckweg('/Quizzo/#/leiten/spiel/x')).toBe('/Quizzo/#/leiten/spiel/x?tafel=frei')
    expect(mitRueckweg('/a?b=1', '../böse')).toBe('/a?b=1&tafel=frei')
  })
})

describe('Knopf „Unterricht“ in der Kopfzeile', () => {
  let oeffne: ReturnType<typeof vi.spyOn>
  let tab: { location: { href: string }; closed: boolean; opener: unknown; close: ReturnType<typeof vi.fn> } | null
  beforeEach(() => {
    tab = { location: { href: '' }, closed: false, opener: window, close: vi.fn() }
    oeffne = vi.spyOn(window, 'open').mockImplementation((adresse?: string | URL) => (adresse === '' ? (tab as unknown as Window) : null))
    Object.assign(server, { angemeldet: true, startFehler: null, ende: '' })
    server.quizze = [
      { id: Q1, titel: 'Zellorganellen', ordner: 'Bio/7', zuletzt_benutzt: null, geaendert_am: '2026-12-10T08:00:00Z' },
      { id: Q2, titel: 'Herz und Kreislauf', ordner: null, zuletzt_benutzt: '2026-12-11T08:00:00Z', geaendert_am: '2026-11-01T08:00:00Z' },
    ]
    server.praes = [{ id: P1, titel: 'Vorwissen Genetik' }]
    for (const f of [server.starteQuizzo, server.starteKlassenfunk, server.setzeKlassenfunk, server.setzeQuizzo, server.merkeQuizBenutzt]) f.mockClear()
    window.localStorage.clear()
  })
  afterEach(() => oeffne.mockRestore())

  it('Quizzo: Liste der eigenen Quizze (zuletzt benutzt zuerst), Teams wählen, Antippen öffnet gleich die Lobby', async () => {
    render(<Unterrichtwahl klassenName="10G1" klasseId="k1" />)
    const nutzer = userEvent.setup()
    await nutzer.click(screen.getByRole('button', { name: 'Unterricht' }))
    await nutzer.click(screen.getByRole('button', { name: /^Quizzo/ }))
    const liste = await screen.findByRole('list', { name: 'Quizze' })
    expect(within(liste).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['„Herz und Kreislauf“ starten', '„Zellorganellen“ starten'])
    await nutzer.type(screen.getByRole('searchbox', { name: 'Quizze durchsuchen' }), 'bio')
    expect(within(liste).getAllByRole('button')).toHaveLength(1)
    await nutzer.click(screen.getByRole('button', { name: '4 Teams' }))
    await nutzer.click(within(liste).getByRole('button', { name: '„Zellorganellen“ starten' }))
    await waitFor(() => expect(tab!.location.href).toBe(`/Quizzo/#/leiten/spiel/${SPIEL}?tafel=frei`))
    expect(server.starteQuizzo).toHaveBeenCalledWith(Q1, 'team', 4)
    expect(server.merkeQuizBenutzt).toHaveBeenCalledWith(Q1)
    expect(tab!.opener).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('Quizzo: Einzeln ist voreingestellt; ein Fehler schließt den vorab geöffneten Tab und bleibt sichtbar', async () => {
    server.startFehler = new Error('Das Quiz hat keine Fragen.')
    render(<Unterrichtwahl />)
    const nutzer = userEvent.setup()
    await nutzer.click(screen.getByRole('button', { name: 'Unterricht' }))
    await nutzer.click(screen.getByRole('button', { name: /^Quizzo/ }))
    expect(await screen.findByRole('button', { name: 'Einzeln' })).toHaveAttribute('aria-pressed', 'true')
    await nutzer.click(screen.getByRole('button', { name: '„Herz und Kreislauf“ starten' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('keine Fragen')
    expect(server.starteQuizzo).toHaveBeenCalledWith(Q2, 'klassisch', null)
    expect(tab!.close).toHaveBeenCalled()
  })

  it('Klassenfunk in der Klassentafel: Lobby im neuen Tab, PIN an die laufende Freigabe', async () => {
    window.localStorage.setItem('lehrraum-freigabe-abc12345', JSON.stringify({ code: CODE, schluessel: SCHLUESSEL }))
    server.ende = new Date(Date.now() + 600_000).toISOString()
    render(<Unterrichtwahl klassenName="10G1" klasseId="abc12345" />)
    const nutzer = userEvent.setup()
    await nutzer.click(screen.getByRole('button', { name: 'Unterricht' }))
    await nutzer.click(screen.getByRole('button', { name: /^Klassenfunk/ }))
    await nutzer.click(await screen.findByRole('button', { name: '„Vorwissen Genetik“ starten' }))
    await waitFor(() => expect(tab!.location.href).toBe(`/Klassenfunk/#/leiten/sitzung/${KF}?tafel=abc12345`))
    expect(server.starteKlassenfunk).toHaveBeenCalledWith(P1)
    expect(server.setzeKlassenfunk).toHaveBeenCalledWith(CODE, '654321')
  })

  it('Quizzo in der Klassentafel: Lobby im neuen Tab, Spiel-PIN an die laufende Freigabe (Etappe S9)', async () => {
    window.localStorage.setItem('lehrraum-freigabe-abc12345', JSON.stringify({ code: CODE, schluessel: SCHLUESSEL }))
    server.ende = new Date(Date.now() + 600_000).toISOString()
    render(<Unterrichtwahl klassenName="10G1" klasseId="abc12345" />)
    const nutzer = userEvent.setup()
    await nutzer.click(screen.getByRole('button', { name: 'Unterricht' }))
    await nutzer.click(screen.getByRole('button', { name: /^Quizzo/ }))
    await nutzer.click(screen.getByRole('button', { name: '3 Teams' }))
    await nutzer.click(await screen.findByRole('button', { name: '„Zellorganellen“ starten' }))
    await waitFor(() => expect(tab!.location.href).toBe(`/Quizzo/#/leiten/spiel/${SPIEL}?tafel=abc12345`))
    expect(server.setzeQuizzo).toHaveBeenCalledWith(CODE, '123456')
    expect(server.setzeKlassenfunk).not.toHaveBeenCalled()
  })

  it('Quizzo: ohne laufende Freigabe keine PIN, die Lobby öffnet trotzdem', async () => {
    window.localStorage.setItem('lehrraum-freigabe-k1', JSON.stringify({ code: CODE, schluessel: SCHLUESSEL }))
    server.ende = new Date(Date.now() - 60_000).toISOString()
    render(<Unterrichtwahl klassenName="10G1" klasseId="k1" />)
    const nutzer = userEvent.setup()
    await nutzer.click(screen.getByRole('button', { name: 'Unterricht' }))
    await nutzer.click(screen.getByRole('button', { name: /^Quizzo/ }))
    await nutzer.click(await screen.findByRole('button', { name: '„Zellorganellen“ starten' }))
    await waitFor(() => expect(tab!.location.href).toBe(`/Quizzo/#/leiten/spiel/${SPIEL}?tafel=frei`))
    expect(server.setzeQuizzo).not.toHaveBeenCalled()
  })

  it('Klassenfunk: abgelaufene Freigabe bekommt keine PIN; gesperrter Tab → Knopf zur Lobby', async () => {
    window.localStorage.setItem('lehrraum-freigabe-k1', JSON.stringify({ code: CODE, schluessel: SCHLUESSEL }))
    server.ende = new Date(Date.now() - 60_000).toISOString()
    tab = null
    render(<Unterrichtwahl klassenName="10G1" klasseId="k1" />)
    const nutzer = userEvent.setup()
    await nutzer.click(screen.getByRole('button', { name: 'Unterricht' }))
    await nutzer.click(screen.getByRole('button', { name: /^Klassenfunk/ }))
    await nutzer.click(await screen.findByRole('button', { name: '„Vorwissen Genetik“ starten' }))
    await nutzer.click(await screen.findByRole('button', { name: /Lobby von „Vorwissen Genetik“ öffnen/ }))
    expect(oeffne).toHaveBeenLastCalledWith(`/Klassenfunk/#/leiten/sitzung/${KF}?tafel=frei`, '_blank', 'noopener')
    expect(server.setzeKlassenfunk).not.toHaveBeenCalled()
  })

  it('ohne Anmeldung: Hinweis statt Liste; die ganze Anwendung bleibt erreichbar', async () => {
    server.angemeldet = false
    render(<Unterrichtwahl />)
    const nutzer = userEvent.setup()
    await nutzer.click(screen.getByRole('button', { name: 'Unterricht' }))
    await nutzer.click(screen.getByRole('button', { name: /^Klassenfunk/ }))
    expect(await screen.findByText(/Nicht angemeldet/)).toBeInTheDocument()
    expect(screen.queryByRole('list')).toBeNull()
    await nutzer.click(screen.getByRole('button', { name: /Klassenfunk öffnen/ }))
    expect(oeffne).toHaveBeenLastCalledWith('/Klassenfunk/#/leiten?tafel=frei', '_blank', 'noopener')
  })

  it('Lernangebot am Beamer: passend zum Jahrgang, abschaltbar, öffnet im neuen Tab mit Rückweg zur Klassentafel', async () => {
    render(<Unterrichtwahl klassenName="10G1" klasseId="abcdef12" />)
    const nutzer = userEvent.setup()
    await nutzer.click(screen.getByRole('button', { name: 'Unterricht' }))
    await nutzer.click(screen.getByRole('button', { name: /Lernangebot am Beamer/ }))
    const liste = await screen.findByRole('list', { name: 'Lernangebote' })
    expect(within(liste).queryByText('Zellatmung')).toBeNull()
    await nutzer.click(screen.getByRole('checkbox', { name: /Jahrgang/ }))
    await waitFor(() => expect(within(liste).getByText('Zellatmung')).toBeInTheDocument())
    await nutzer.click(within(liste).getByRole('button', { name: /Blut und Kreislauf/ }))
    expect(oeffne).toHaveBeenLastCalledWith('/lernen/blut/?tafel=abcdef12', '_blank', 'noopener')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
