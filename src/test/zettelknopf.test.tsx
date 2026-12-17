// SPEC-mitmachen-knoepfe, Etappe M1: Start-Knopf „Zettel sammeln“ – Datenmodell Version 21, Beschriftung, Feld
// „Unterricht“, Freigabefenster mit Auftrag, Tipp in der Klassentafel und in der freien Tafel.
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../App.tsx'
import { namenAusText, neueKlasse, type Klasse } from '../kern/klassen.ts'
import { MAX_STARTFRAGE, neueSeite, neuesTafelbild, pruefeTafel, TAFEL_VERSION, ZETTEL_KNOPF_ID, type Startknopf } from '../kern/modell.ts'
import { neuerStartknopf, seitenOhneStartknoepfe, startTitelZeilen, startUntertitel, umverknuepft } from '../kern/startknopf.ts'
import { kopie } from '../kern/seiten.ts'
import { MAX_FRAGE, ZETTEL_ANZAHLEN, ZETTEL_VORGABE } from '../kern/sammeln.ts'
import { oeffneSitzung, sitzungsSchluessel } from '../kern/sitzung.ts'
import { gemerkteFreigabe } from '../speicher/freigabe.ts'
import { speichereKlasse, speichereTafel } from '../speicher/datenbank.ts'
import { Freigabefenster } from '../schueler/Freigabefenster.tsx'
import Tafel from '../tafel/Tafel.tsx'
import { Unterrichtwahl } from '../tafel/Unterrichtwahl.tsx'
import { vergissStift } from '../tafel/Zeichenflaeche.tsx'

// ---------- nachgemachter Server (nur was Mitmachen zum Starten braucht) ----------
const server = vi.hoisted(() => ({
  sitzung: null as { code: string; beginn: string; ende: string; iv: string; daten: string } | null,
  plaetze: [] as string[],
  lege: vi.fn(),
}))
vi.mock('../speicher/server.ts', async (original) => ({
  ...(await original<typeof import('../speicher/server.ts')>()),
  serverVorhanden: () => true,
  istAngemeldet: async () => true,
  legeSitzungAn: async (code: string, ende: string, iv: string, daten: string, plaetze: string[]) => {
    server.lege(code, ende, iv, daten, plaetze)
    server.sitzung = { code, beginn: new Date().toISOString(), ende, iv, daten }
    server.plaetze = plaetze
  },
  ladeSitzungZeile: async (code: string) => (server.sitzung?.code === code ? { ...server.sitzung, loeschen_am: server.sitzung.ende } : null),
  ladeAbgabeStaende: async () => server.plaetze.map((platz) => ({ platz, belegt: false, stand: 0, geaendert_am: new Date().toISOString() })),
  ladeAbgabeZeile: async () => null,
  mitmachenStand: async () => ({ ende: server.sitzung?.ende ?? '', pause: false, plaetze: [], material: [], klassenfunk: null, quizzo: null }),
}))

beforeAll(() => {
  const ctx = new Proxy({}, { get: (_, n) => (n === 'measureText' ? () => ({ width: 20 }) : () => undefined), set: () => true })
  HTMLCanvasElement.prototype.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext']
  globalThis.Path2D = class {} as unknown as typeof Path2D
  HTMLElement.prototype.setPointerCapture = () => undefined
})
beforeEach(() => {
  vergissStift()
  server.sitzung = null
  server.plaetze = []
  server.lege.mockClear()
})

const knopf = (x: Partial<Startknopf> = {}): Startknopf => ({ art: 'start', id: 'k', x: 100, y: 100, b: 140, h: 227, ziel: 'zettel', zielId: ZETTEL_KNOPF_ID, titel: 'Was braucht eine Pflanze?', zettel: 3, ...x })
const roh = (elemente: unknown[], version = TAFEL_VERSION) => pruefeTafel({ schema: 'lehrraum/tafel', version, id: 't', seiten: [{ id: 's', elemente }] })
const klasse = (): Klasse => ({ ...neueKlasse({ bezeichnung: '7b', fach: '', jahrgang: '' }), schueler: namenAusText('Adler, Anna\nBerg, Ben') })

/** Liest die Einstellungen der zuletzt angelegten Sitzung (wie ein Schülergerät) */
async function sitzungsdaten(klasseId: string) {
  const [, , iv, daten] = server.lege.mock.calls.at(-1)!
  return (await oeffneSitzung(await sitzungsSchluessel(gemerkteFreigabe(klasseId)!.schluessel), { iv, daten }))!
}

describe('Zettel-Knopf – Datenmodell Version 21', () => {
  it('Version 21; Frage bis 160 Zeichen, Zettel nur 1/3/5/10 (sonst 3), Namen nur ja; feste Kennung', () => {
    expect(TAFEL_VERSION).toBe(22)
    expect(MAX_FRAGE).toBe(MAX_STARTFRAGE) // Knopf und Fenster erlauben dieselbe Frage
    expect([...ZETTEL_ANZAHLEN]).toEqual([1, 3, 5, 10])
    const t = roh([
      knopf(),
      knopf({ id: 'k2', zettel: 10, namen: true, teams: 3, fach: 'Bio' } as Partial<Startknopf>),
      { ...knopf({ id: 'k3' }), zettel: 7, namen: 'ja' },
      { ...knopf({ id: 'k4' }), zettel: undefined },
      knopf({ id: 'k5', zielId: 'anderes' }),
      knopf({ id: 'k6', titel: 'x'.repeat(500) }),
    ])!
    const e = t.seiten[0].elemente as Startknopf[]
    expect(e.map((x) => x.id)).toEqual(['k', 'k2', 'k3', 'k4', 'k6'])
    expect(e[0]).toEqual(knopf())
    expect(e[1]).toEqual(knopf({ id: 'k2', zettel: 10, namen: true }))
    expect(e[2].zettel).toBe(ZETTEL_VORGABE)
    expect(e[2]).not.toHaveProperty('namen')
    expect(e[3].zettel).toBe(ZETTEL_VORGABE)
    expect(e[4].titel).toHaveLength(160)
    // Zettel und Namen gehören nur zum Zettel-Knopf
    const q = roh([{ ...knopf({ id: 'q', ziel: 'quizzo', zielId: 'Q1', titel: 'x'.repeat(500) }), zettel: 5, namen: true }])!.seiten[0].elemente[0] as Startknopf
    expect(q).not.toHaveProperty('zettel')
    expect(q).not.toHaveProperty('namen')
    expect(q.titel).toHaveLength(120)
    // ältere Fassung wird übernommen, neuere abgelehnt
    expect(roh([knopf()], 20)!.version).toBe(22)
    expect(roh([knopf()], 23)).toBeNull()
  })

  it('neuer Knopf, Beschriftung, Ändern und Wechsel zu Quizzo; Kopie behält alles, Schülerseiten nicht', () => {
    const k = neuerStartknopf('zettel', ZETTEL_KNOPF_ID, '  Ideen?  ', 0, 0, { zettel: 5, namen: true, teams: 3 })
    expect(k).toMatchObject({ ziel: 'zettel', titel: 'Ideen?', zettel: 5, namen: true })
    expect(k).not.toHaveProperty('teams')
    expect(startUntertitel(k)).toBe('Zettel sammeln · 5 je Schüler · mit Namen')
    expect(startUntertitel(neuerStartknopf('zettel', ZETTEL_KNOPF_ID, '', 0, 0, { zettel: 4 }))).toBe('Zettel sammeln · 3 je Schüler')
    expect(startTitelZeilen(neuerStartknopf('zettel', ZETTEL_KNOPF_ID, '', 0, 0))).toEqual(['Zettel'])
    const geaendert = umverknuepft(k, 'zettel', ZETTEL_KNOPF_ID, 'Neu', { zettel: 1, namen: false })
    expect(geaendert).toMatchObject({ x: k.x, y: k.y, b: k.b, titel: 'Neu', zettel: 1 })
    expect(geaendert).not.toHaveProperty('namen')
    const q = umverknuepft(k, 'quizzo', 'Q1', 'Quiz', { teams: 2 })
    expect(q).not.toHaveProperty('zettel')
    expect(q).not.toHaveProperty('namen')
    const c = kopie(k, 10)
    expect(c).toMatchObject({ ziel: 'zettel', zettel: 5, namen: true, titel: 'Ideen?' })
    expect(c.id).not.toBe(k.id)
    expect(seitenOhneStartknoepfe([neueSeite([k])])[0].elemente).toEqual([])
  })
})

describe('Zettel-Knopf – Feld „Unterricht“', () => {
  it('legt einen Knopf mit Frage, Zettel je Schüler und Namen an', async () => {
    const nutzer = userEvent.setup()
    const beiAufTafel = vi.fn()
    render(<Unterrichtwahl beiAufTafel={beiAufTafel} klasseId="abc" />)
    await nutzer.click(screen.getByRole('button', { name: 'Unterricht' }))
    await nutzer.click(screen.getByRole('button', { name: /^Zettel sammeln/ }))
    await nutzer.type(screen.getByRole('textbox', { name: 'Frage an die Klasse' }), 'Was wisst ihr schon?')
    await nutzer.click(screen.getByRole('button', { name: '5 Zettel je Schüler' }))
    await nutzer.click(screen.getByRole('checkbox', { name: 'Namen an der Tafel' }))
    await nutzer.click(screen.getByRole('button', { name: 'Auf die Tafel' }))
    expect(beiAufTafel).toHaveBeenCalledWith('zettel', ZETTEL_KNOPF_ID, 'Was wisst ihr schon?', { zettel: 5, namen: true, abstimmen: null })
    expect(screen.queryByRole('dialog', { name: 'Unterricht' })).not.toBeInTheDocument()
  })

  it('ist ein Zettel-Knopf ausgewählt, stehen seine Werte im Feld und „Knopf ändern“ übernimmt sie', async () => {
    const nutzer = userEvent.setup()
    const beiAufTafel = vi.fn()
    render(<Unterrichtwahl beiAufTafel={beiAufTafel} knopf={knopf({ zettel: 10, namen: true })} />)
    await nutzer.click(screen.getByRole('button', { name: 'Unterricht' }))
    await nutzer.click(screen.getByRole('button', { name: /^Zettel sammeln/ }))
    expect(screen.getByRole('textbox', { name: 'Frage an die Klasse' })).toHaveValue('Was braucht eine Pflanze?')
    expect(screen.getByRole('button', { name: '10 Zettel je Schüler' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('checkbox', { name: 'Namen an der Tafel' })).toBeChecked()
    await nutzer.click(screen.getByRole('button', { name: '1 Zettel je Schüler' }))
    await nutzer.click(screen.getByRole('button', { name: 'Knopf ändern' }))
    expect(beiAufTafel).toHaveBeenCalledWith('zettel', ZETTEL_KNOPF_ID, 'Was braucht eine Pflanze?', { zettel: 1, namen: true, abstimmen: null })
  })

  it('ohne bearbeitbare Tafel gibt es den Eintrag nicht', async () => {
    const nutzer = userEvent.setup()
    render(<Unterrichtwahl />)
    await nutzer.click(screen.getByRole('button', { name: 'Unterricht' }))
    expect(screen.queryByRole('button', { name: /^Zettel sammeln/ })).not.toBeInTheDocument()
  })
})

describe('Zettel-Knopf – Freigabefenster mit Auftrag', () => {
  const props = { seite: neueSeite(), beiUebernehmen: vi.fn(), beiSchliessen: vi.fn(), abrufMs: 40 }

  it('läuft nichts, startet „Zettel sammeln“ sofort mit Frage, Höchstzahl und Namen des Knopfs', async () => {
    const k = klasse()
    render(<Freigabefenster klasse={k} {...props} auftrag={{ frage: 'Was braucht eine Pflanze?', anzahl: 5, namen: true }} />)
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    expect(server.lege).toHaveBeenCalledTimes(1)
    const d = await sitzungsdaten(k.id)
    expect(d.sammeln).toEqual({ frage: 'Was braucht eine Pflanze?', max: 5, namen: true })
    expect(d.vorlage).toBeUndefined()
    expect(d.abstimmen).toBeUndefined()
  })

  it('läuft schon ein Mitmachen, bleibt es – nur ein Hinweis, keine zweite Sitzung', async () => {
    const k = klasse()
    const { unmount } = render(<Freigabefenster klasse={k} {...props} />)
    await (async () => {
      const nutzer = userEvent.setup()
      await nutzer.click(await screen.findByRole('button', { name: 'QR-Code erzeugen' }))
      await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    })()
    unmount()
    expect(server.lege).toHaveBeenCalledTimes(1)
    render(<Freigabefenster klasse={k} {...props} auftrag={{ frage: 'Ideen?', anzahl: 3, namen: false }} />)
    expect(await screen.findByText(/Mitmachen ist schon offen/)).toBeInTheDocument()
    expect(server.lege).toHaveBeenCalledTimes(1)
    expect((await sitzungsdaten(k.id)).sammeln).toBeUndefined()
  })
})

describe('Zettel-Knopf – Tipp in der Tafel', () => {
  it('Klassentafel: Knopf anlegen, „Starten“ öffnet Mitmachen und startet mit der Frage', async () => {
    const k = klasse()
    await speichereKlasse(k)
    render(
      <MemoryRouter initialEntries={[`/tafel?klasse=${k.id}`]}>
        <App />
      </MemoryRouter>,
    )
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Unterricht' }))
    await nutzer.click(screen.getByRole('button', { name: /^Zettel sammeln/ }))
    await nutzer.type(screen.getByRole('textbox', { name: 'Frage an die Klasse' }), 'Ideen?')
    await nutzer.click(screen.getByRole('button', { name: 'Auf die Tafel' }))
    expect(await screen.findByText(/ein Tipp darauf startet „Mitmachen“ mit dieser Frage/)).toBeInTheDocument()
    expect(server.lege).not.toHaveBeenCalled() // nur hingelegt
    await nutzer.click(screen.getByRole('button', { name: 'Starten' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    expect((await sitzungsdaten(k.id)).sammeln).toEqual({ frage: 'Ideen?', max: 3, namen: false })
    // Schließen und noch einmal tippen: das laufende Mitmachen bleibt
    await nutzer.click(screen.getByRole('button', { name: 'Schließen' }))
    await nutzer.click(screen.getByRole('button', { name: 'Starten' }))
    expect(await screen.findByText(/Mitmachen ist schon offen/)).toBeInTheDocument()
    expect(server.lege).toHaveBeenCalledTimes(1)
  }, 20000)

  it('Mitmachen-Fenster: „Als Knopf auf die Tafel“ legt Frage, Anzahl und Namen als Knopf ab – ohne zu starten', async () => {
    const k = klasse()
    await speichereKlasse(k)
    render(
      <MemoryRouter initialEntries={[`/tafel?klasse=${k.id}`]}>
        <App />
      </MemoryRouter>,
    )
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Mitmachen freigeben' }))
    await nutzer.click(await screen.findByRole('button', { name: 'Zettel sammeln' }))
    await nutzer.type(screen.getByRole('textbox', { name: 'Frage' }), 'Was wisst ihr schon?')
    await nutzer.click(screen.getByRole('button', { name: 'bis zu 5' }))
    await nutzer.click(screen.getByRole('button', { name: 'Mit Vornamen' }))
    await nutzer.click(screen.getByRole('button', { name: 'Als Knopf auf die Tafel' }))
    expect(screen.queryByRole('dialog', { name: 'Mitmachen freigeben' })).not.toBeInTheDocument()
    expect(await screen.findByText(/Knopf „Zettel sammeln“ liegt auf der Seite/)).toBeInTheDocument()
    expect(server.lege).not.toHaveBeenCalled()
    // Der Knopf startet danach mit genau diesen Werten
    await nutzer.click(screen.getByRole('button', { name: 'Starten' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    expect((await sitzungsdaten(k.id)).sammeln).toEqual({ frage: 'Was wisst ihr schon?', max: 5, namen: true })
  }, 20000)

  it('freie Tafel: ein Tipp sagt, dass es nur in der Tafel einer Klasse geht', async () => {
    await speichereTafel({ ...neuesTafelbild('Tafel', 'unendlich'), kamera: { x: 0, y: 0, zoom: 1 }, seiten: [neueSeite([knopf()])] })
    render(<Tafel />)
    await screen.findByText('Auf diesem Gerät gespeichert')
    // Tipp mit dem Stift auf den Knopf (wie im Unterricht)
    const flaeche = screen.getByTestId('zeichenflaeche')
    const stift = { pointerId: 1, pointerType: 'pen', button: 0, pressure: 0.5 }
    fireEvent.pointerDown(flaeche, { ...stift, clientX: 170, clientY: 170 })
    fireEvent.pointerUp(flaeche, { ...stift, clientX: 171, clientY: 170 })
    expect(await screen.findByText(/Zettel sammeln geht nur in der Tafel einer Klasse/)).toBeInTheDocument()
    expect(server.lege).not.toHaveBeenCalled()
  })
})
