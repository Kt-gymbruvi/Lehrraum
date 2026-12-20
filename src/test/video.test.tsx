// SPEC-video-auf-der-tafel, Etappe V1: YouTube-Video als Start-Knopf – Datenmodell Version 20, Link lesen, Zeiten,
// Player über youtube-nocookie erst nach dem Tipp, Einfügen per Strg + V, Feld „Unterricht“, nie auf Schülerseiten.
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { neueSeite, neuesTafelbild, pruefeTafel, TAFEL_VERSION, type Startknopf } from '../kern/modell.ts'
import { neuerStartknopf, seitenOhneStartknoepfe, startUntertitel, umverknuepft } from '../kern/startknopf.ts'
import { wasEinfuegen } from '../kern/einfuegen.ts'
import { einbettAdresse, leseZeit, pruefeZeiten, startAusLink, videoUntertitel, youtubeAdresse, youtubeAusText, zeitText } from '../kern/video.ts'
import { ladeLetzteTafel, speichereTafel } from '../speicher/datenbank.ts'
import Tafel from '../tafel/Tafel.tsx'
import { Unterrichtwahl } from '../tafel/Unterrichtwahl.tsx'
import { vergissStift } from '../tafel/Zeichenflaeche.tsx'

vi.mock('../speicher/server.ts', async (original) => ({
  ...(await original<typeof import('../speicher/server.ts')>()),
  istAngemeldet: async () => false,
}))

// Nur ein Platzhalter mit 11 Zeichen, kein echtes Video
const ID = 'Abc_123-xyZ'
const knopf = (x: Partial<Startknopf> = {}): Startknopf => ({ art: 'start', id: 'v', x: 100, y: 100, b: 140, h: 227, ziel: 'video', zielId: ID, titel: 'Mitose im Zeitraffer', ...x })
const roh = (elemente: unknown[], version: number = TAFEL_VERSION) => pruefeTafel({ schema: 'lehrraum/tafel', version, id: 't', seiten: [{ id: 's', elemente }] })

describe('YouTube-Link lesen', () => {
  it('erkennt die üblichen Formen samt Startzeit', () => {
    expect(youtubeAusText(`https://www.youtube.com/watch?v=${ID}`)).toEqual({ id: ID })
    expect(youtubeAusText(`https://youtu.be/${ID}?t=90`)).toEqual({ id: ID, von: 90 })
    expect(youtubeAusText(`https://m.youtube.com/watch?feature=share&v=${ID}&t=1m30s`)).toEqual({ id: ID, von: 90 })
    expect(youtubeAusText(`youtube.com/shorts/${ID}`)).toEqual({ id: ID })
    expect(youtubeAusText(`https://www.youtube-nocookie.com/embed/${ID}?start=12`)).toEqual({ id: ID, von: 12 })
    expect(youtubeAusText(`  https://www.youtube.com/live/${ID}  `)).toEqual({ id: ID })
  })
  it('nimmt keinen Text mit Link darin, keine fremden Seiten und keine nackte Kennung', () => {
    expect(youtubeAusText(`Schaut euch https://youtu.be/${ID} an`)).toBeNull()
    expect(youtubeAusText(`https://example.com/watch?v=${ID}`)).toBeNull()
    expect(youtubeAusText(`https://notyoutube.com/watch?v=${ID}`)).toBeNull()
    expect(youtubeAusText(ID)).toBeNull()
    expect(youtubeAusText(`https://youtu.be/${ID}xyz`)).toBeNull() // zu lang
    expect(youtubeAusText('')).toBeNull()
  })
  it('Startzeit: Sekunden, h/m/s, nichts Unsinniges', () => {
    expect(startAusLink('?t=83')).toBe(83)
    expect(startAusLink('&t=1h2m3s')).toBe(3723)
    expect(startAusLink('#t=0')).toBeUndefined()
    expect(startAusLink('?t=99999')).toBeUndefined()
    expect(startAusLink('?v=x')).toBeUndefined()
  })
})

describe('Zeiten', () => {
  it('liest m:ss, h:mm:ss und Sekunden; schreibt sie wieder', () => {
    expect(leseZeit('1:30')).toBe(90)
    expect(leseZeit(' 1:02:03 ')).toBe(3723)
    expect(leseZeit('75')).toBe(75)
    expect(leseZeit('')).toBeUndefined()
    expect(leseZeit('1:75')).toBeNull()
    expect(leseZeit('abc')).toBeNull()
    expect(leseZeit('11:00:00')).toBeNull() // länger als 10 Stunden
    expect(zeitText(90)).toBe('1:30')
    expect(zeitText(3723)).toBe('1:02:03')
    expect(pruefeZeiten('1:30', '2:45')).toEqual({ von: 90, bis: 165 })
    expect(pruefeZeiten('', '')).toEqual({})
    expect(pruefeZeiten('0:00', '')).toEqual({})
    expect(pruefeZeiten('2:00', '1:00')).toEqual({ fehler: 'Das Ende muss nach dem Anfang liegen.' })
    expect(pruefeZeiten('x', '')).toHaveProperty('fehler')
  })
  it('Untertitel und Adressen: youtube-nocookie mit Anfang und Ende', () => {
    expect(videoUntertitel({})).toBe('Video')
    expect(videoUntertitel({ von: 90, bis: 165 })).toBe('Video · 1:30–2:45')
    expect(videoUntertitel({ von: 90 })).toBe('Video · ab 1:30')
    expect(videoUntertitel({ bis: 165 })).toBe('Video · bis 2:45')
    expect(startUntertitel(knopf({ von: 90 }))).toBe('Video · ab 1:30')
    expect(einbettAdresse(knopf())).toBe(`https://www.youtube-nocookie.com/embed/${ID}?autoplay=1&rel=0&playsinline=1`)
    expect(einbettAdresse(knopf({ von: 90, bis: 165 }))).toBe(`https://www.youtube-nocookie.com/embed/${ID}?autoplay=1&rel=0&playsinline=1&start=90&end=165`)
    expect(youtubeAdresse(knopf({ von: 90 }))).toBe(`https://www.youtube.com/watch?v=${ID}&t=90s`)
  })
})

describe('Video-Knopf – Datenmodell Version 20', () => {
  it('prüft Kennung und Zeiten; Zeiten nur beim Video', () => {
    expect(TAFEL_VERSION).toBe(23)
    const t = roh([
      knopf({ von: 90, bis: 165 }),
      knopf({ id: 'v2', von: 0, bis: 0 }),
      knopf({ id: 'v3', von: 100, bis: 50 }), // Ende vor Anfang: Ende fällt weg
      knopf({ id: 'v4', von: 1.5, bis: 99999 }),
      knopf({ id: 'v5', zielId: 'zu-kurz' }),
      knopf({ id: 'v6', zielId: '<script>abc' }),
      { ...knopf({ id: 'v7', ziel: 'quizzo', zielId: 'Q1' }), von: 10 },
    ])!
    const e = t.seiten[0].elemente as Startknopf[]
    expect(e.map((x) => x.id)).toEqual(['v', 'v2', 'v3', 'v4', 'v7'])
    expect(e[0]).toEqual(knopf({ von: 90, bis: 165 }))
    expect(e[1]).toEqual(knopf({ id: 'v2' }))
    expect(e[2]).toEqual(knopf({ id: 'v3', von: 100 }))
    expect(e[3]).toEqual(knopf({ id: 'v4' }))
    expect(e[4]).not.toHaveProperty('von')
  })
  it('versteht Version 19 unverändert, lehnt neuere Fassungen ab', () => {
    const alt = { ...neuesTafelbild(), version: 19, seiten: [neueSeite([knopf({ ziel: 'quizzo', zielId: 'Q1' })])] }
    const t = pruefeTafel(JSON.parse(JSON.stringify(alt)))!
    expect(t.version).toBe(23)
    expect(t.seiten[0].elemente).toEqual(alt.seiten[0].elemente)
    expect(roh([knopf()], 24)).toBeNull()
  })
  it('anlegen und neu verknüpfen: Zeiten wandern nicht zu Quizzo, Teams nicht zum Video', () => {
    const k = neuerStartknopf('video', ID, 'Film', 0, 0, { von: 30, bis: 20 })
    expect(k).toMatchObject({ ziel: 'video', zielId: ID, von: 30 })
    expect(k).not.toHaveProperty('bis')
    const q = umverknuepft({ ...k, von: 30, bis: 60 }, 'quizzo', 'Q1', 'Quiz', { teams: 3, von: 5 })
    expect(q).not.toHaveProperty('von')
    expect(q).not.toHaveProperty('bis')
    const v = umverknuepft(q, 'video', ID, 'Film', { von: 5, bis: 10, teams: 3 })
    expect(v).toMatchObject({ von: 5, bis: 10 })
    expect(v).not.toHaveProperty('teams')
  })
  it('kommt nie auf eine Schülerseite', () => {
    const s = seitenOhneStartknoepfe([neueSeite([knopf()])])
    expect(s[0].elemente).toEqual([])
  })
  it('YouTube-Link in der Zwischenablage gilt als Text – auch mit Vorschaubild daneben', () => {
    expect(wasEinfuegen(['image/png', 'text/plain'], `https://youtu.be/${ID}`, false)).toBe('text')
    expect(wasEinfuegen(['image/png', 'text/plain'], 'https://example.com/bild.png', false)).toBe('bild')
  })
})

describe('Video-Knopf in der Tafel', () => {
  beforeEach(() => vergissStift())

  it('ein Tipp mit dem Stift öffnet den Player; vorher gibt es keinen Player; Esc schließt', async () => {
    await speichereTafel({ ...neuesTafelbild('Tafel', 'unendlich'), kamera: { x: 0, y: 0, zoom: 1 }, seiten: [neueSeite([knopf({ von: 90 })])] })
    render(<Tafel />)
    await screen.findByText('Auf diesem Gerät gespeichert')
    expect(document.querySelector('iframe')).toBeNull() // keine Verbindung zu YouTube vor dem Tipp
    const flaeche = screen.getByTestId('zeichenflaeche')
    const stift = { pointerId: 1, pointerType: 'pen', button: 0, pressure: 0.5 }
    fireEvent.pointerDown(flaeche, { ...stift, clientX: 170, clientY: 170 })
    fireEvent.pointerUp(flaeche, { ...stift, clientX: 171, clientY: 170 })
    const dialog = await screen.findByRole('dialog', { name: 'Video: Mitose im Zeitraffer' })
    const rahmen = dialog.querySelector('iframe')!
    expect(rahmen).toHaveAttribute('src', `https://www.youtube-nocookie.com/embed/${ID}?autoplay=1&rel=0&playsinline=1&start=90`)
    expect(rahmen).toHaveAttribute('referrerpolicy', 'strict-origin-when-cross-origin')
    expect(screen.getByRole('link', { name: 'bei YouTube öffnen' })).toHaveAttribute('href', `https://www.youtube.com/watch?v=${ID}&t=90s`)
    fireEvent.keyDown(window, { key: 'ArrowRight' }) // Presenter blättert nicht weiter, solange das Video läuft
    expect(screen.getByRole('dialog', { name: /^Video/ })).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /^Video/ })).not.toBeInTheDocument())
    expect((await ladeLetzteTafel())!.seiten[0].elemente).toEqual([knopf({ von: 90 })]) // kein Punkt auf der Tafel
  })

  it('Strg + V mit einem YouTube-Link legt einen Video-Knopf statt Text', async () => {
    render(<Tafel />)
    await screen.findByText('Auf diesem Gerät gespeichert')
    fireEvent.paste(window, { clipboardData: { files: [], getData: (t: string) => (t === 'text/plain' ? `https://youtu.be/${ID}?t=42` : '') } })
    await waitFor(async () => expect((await ladeLetzteTafel())!.seiten[0].elemente).toHaveLength(1))
    expect((await ladeLetzteTafel())!.seiten[0].elemente[0]).toMatchObject({ art: 'start', ziel: 'video', zielId: ID, titel: 'YouTube-Video', von: 42 })
    expect(document.querySelector('iframe')).toBeNull()
  })

  it('„Unterricht“ → „YouTube-Video“ legt einen Knopf mit Titel und Ausschnitt auf die Seite; Fehler werden genannt', async () => {
    const nutzer = userEvent.setup()
    const beiAufTafel = vi.fn()
    render(<Unterrichtwahl beiAufTafel={beiAufTafel} />)
    await nutzer.click(screen.getByRole('button', { name: 'Unterricht' }))
    await nutzer.click(screen.getByRole('button', { name: /^YouTube-Video/ }))
    await nutzer.type(screen.getByLabelText('Link zum Video'), 'https://example.com/film')
    await nutzer.click(screen.getByRole('button', { name: 'Auf die Tafel' }))
    expect(screen.getByRole('alert')).toHaveTextContent('YouTube-Video einfügen')
    await nutzer.clear(screen.getByLabelText('Link zum Video'))
    await nutzer.type(screen.getByLabelText('Link zum Video'), `https://youtu.be/${ID}?t=10`)
    await nutzer.type(screen.getByLabelText('Titel auf dem Knopf'), 'Mitose')
    await nutzer.type(screen.getByLabelText('Ende'), '2:00')
    await nutzer.click(screen.getByRole('button', { name: 'Auf die Tafel' }))
    expect(beiAufTafel).toHaveBeenCalledWith('video', ID, 'Mitose', { von: 10, bis: 120 })
  })

  it('ist ein Video-Knopf ausgewählt, stehen seine Angaben in den Feldern und „Knopf ändern“ ändert ihn', async () => {
    const nutzer = userEvent.setup()
    const beiAufTafel = vi.fn()
    render(<Unterrichtwahl beiAufTafel={beiAufTafel} knopf={knopf({ von: 90, bis: 165 })} />)
    await nutzer.click(screen.getByRole('button', { name: 'Unterricht' }))
    await nutzer.click(screen.getByRole('button', { name: /^YouTube-Video/ }))
    expect(screen.getByLabelText('Link zum Video')).toHaveValue(`https://youtu.be/${ID}`)
    expect(screen.getByLabelText('Titel auf dem Knopf')).toHaveValue('Mitose im Zeitraffer')
    expect(screen.getByLabelText('Anfang')).toHaveValue('1:30')
    expect(screen.getByLabelText('Ende')).toHaveValue('2:45')
    await nutzer.clear(screen.getByLabelText('Ende'))
    await nutzer.click(screen.getByRole('button', { name: 'Knopf ändern' }))
    expect(beiAufTafel).toHaveBeenCalledWith('video', ID, 'Mitose im Zeitraffer', { von: 90, bis: undefined })
  })
})
