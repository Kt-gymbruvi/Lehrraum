// SPEC-sammeln-dann-abstimmen: Zettel sammeln, dann in derselben Freigabe abstimmen – Logik, Fenster der Lehrkraft,
// Schülerseite und Zettel-Knopf (Datenmodell Version 22).
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { namenAusText, neueKlasse, type Klasse } from '../kern/klassen.ts'
import { neueSeite, pruefeTafel, TAFEL_VERSION, ZETTEL_KNOPF_ID, type Startknopf, type Zettel } from '../kern/modell.ts'
import { neuerStartknopf, startUntertitel } from '../kern/startknopf.ts'
import { neuesSammeln, schuelerZettel, zettelSeite } from '../kern/sammeln.ts'
import { MAX_OPTIONEN, neuesAbstimmen, optionenAusGelegten } from '../kern/abstimmen.ts'
import { abstimmenNachSammeln, endeMindestens, neueSitzungsdaten, neuerSitzungsCode, neuerSitzungsSchluessel, oeffneSitzung, sitzungsSchluessel, verschluesseleAbgabe, verschluesseleSitzung } from '../kern/sitzung.ts'
import { gemerkteFreigabe, gemerkteGelegte } from '../speicher/freigabe.ts'
import { Freigabefenster } from '../schueler/Freigabefenster.tsx'
import Mitmachen from '../schueler/Mitmachen.tsx'

// ---------- nachgemachter Server ----------
const server = vi.hoisted(() => ({
  sitzung: null as { code: string; beginn: string; ende: string; iv: string; daten: string } | null,
  plaetze: [] as string[],
  abgaben: new Map<string, { stand: number; iv: string; daten: string }>(),
  runde: 0 as number | null,
  daten: vi.fn(),
  ende: vi.fn(),
  ohneMigration: false,
  laden: vi.fn(),
}))
vi.mock('../speicher/server.ts', async (original) => ({
  ...(await original<typeof import('../speicher/server.ts')>()),
  serverVorhanden: () => true,
  istAngemeldet: async () => true,
  legeSitzungAn: async (code: string, ende: string, iv: string, daten: string, plaetze: string[]) => {
    server.sitzung = { code, beginn: new Date().toISOString(), ende, iv, daten }
    server.plaetze = plaetze
  },
  ladeSitzungZeile: async (code: string) => (server.sitzung?.code === code ? { ...server.sitzung, loeschen_am: server.sitzung.ende } : null),
  ladeAbgabeStaende: async () => server.plaetze.map((platz) => ({ platz, belegt: server.abgaben.has(platz), stand: server.abgaben.get(platz)?.stand ?? 0, geaendert_am: new Date().toISOString() })),
  ladeAbgabeZeile: async (_c: string, platz: string) => server.abgaben.get(platz) ?? null,
  mitmachenStand: async () => ({ ende: server.sitzung?.ende ?? new Date(Date.now() + 600_000).toISOString(), pause: false, plaetze: [], material: [], klassenfunk: null, quizzo: null, runde: server.runde }),
  setzeSitzungDaten: async (code: string, iv: string, daten: string) => {
    if (server.ohneMigration) throw new Error('Could not find the function public.lr_sitzung_daten in the schema cache')
    server.daten(code, iv, daten)
    if (server.sitzung) server.sitzung = { ...server.sitzung, iv, daten }
    return 1
  },
  setzeSitzungEnde: async (code: string, ende: string) => {
    server.ende(code, ende)
    if (server.sitzung) server.sitzung = { ...server.sitzung, ende }
  },
  // Schülerseite
  mitmachenLaden: (...a: unknown[]) => server.laden(...a),
  platzBelegen: async () => true,
  abgabeLaden: async () => null,
  abgabeSpeichern: async (_c: string, _p: string, _h: string, stand: number) => stand,
  bilderLaden: async () => [],
  bildSpeichern: async () => undefined,
  vorlageBildLaden: async () => null,
}))

beforeEach(() => {
  server.sitzung = null
  server.plaetze = []
  server.abgaben.clear()
  server.runde = 0
  server.daten.mockClear()
  server.ende.mockClear()
  server.ohneMigration = false
  server.laden.mockReset()
  window.localStorage.clear()
})

const zettel = (id: string, text: string, x = 0, y = 0): Zettel => ({ ...schuelerZettel(text, '#1b6b43'), id, x, y })
const klasse = (): Klasse => ({ ...neueKlasse({ bezeichnung: '7b', fach: '', jahrgang: '' }), schueler: namenAusText('Adler, Anna\nBerg, Ben') })

describe('Abstimmen im Anschluss – Logik', () => {
  it('mindestens 5 Minuten: unter 5 Minuten neues Ende, sonst bleibt es', () => {
    const jetzt = new Date('2026-12-17T10:00:00Z')
    expect(endeMindestens('2026-12-17T10:02:00Z', jetzt)).toBe('2026-12-17T10:05:00.000Z')
    expect(endeMindestens('2026-12-17T09:59:00Z', jetzt)).toBe('2026-12-17T10:05:00.000Z')
    expect(endeMindestens('2026-12-17T10:05:00Z', jetzt)).toBeNull()
    expect(endeMindestens('2026-12-17T10:30:00Z', jetzt)).toBeNull()
  })

  it('Sitzungsdaten: gleiche Klasse und Plätze, ohne Sammeln, mit Abstimmung; ohne Optionen null', () => {
    const schueler = [{ id: 'anna1', vorname: 'Anna', nachname: 'Adler' }]
    const d = neueSitzungsdaten('7b', schueler, undefined, 1, neuesSammeln('Frage?', 3, true))
    const a = abstimmenNachSammeln(d, neuesAbstimmen('Frage?', 5, [{ id: 'z1', text: 'Licht', farbe: '#1b6b43' }]))!
    expect(a.plaetze).toEqual(d.plaetze)
    expect(a.klasse).toBe('7b')
    expect(a.sammeln).toBeUndefined()
    expect(a.abstimmen).toEqual({ frage: 'Frage?', punkte: 5, optionen: [{ id: 'z1', text: 'Licht', farbe: '#1b6b43' }] })
    expect(abstimmenNachSammeln(d, neuesAbstimmen('Frage?', 3, []))).toBeNull()
  })

  it('zur Wahl: nur gelegte Zettel mit jetzigem Text, gelöschte und leere fallen weg, eben gelegte dazu, höchstens 40', () => {
    const seiten = [
      neueSeite([zettel('a', 'Licht (bearbeitet)', 200, 0), zettel('b', 'Wasser', 0, 0), zettel('fremd', 'anderer Zettel'), zettel('leer', '  ')]),
      neueSeite([zettel('c', 'Erde')]),
    ]
    const o = optionenAusGelegten(seiten, ['a', 'b', 'c', 'leer', 'geloescht'], [zettel('neu', 'Luft'), zettel('b', 'doppelt')])
    expect(o.map((x) => [x.id, x.text])).toEqual([['b', 'Wasser'], ['a', 'Licht (bearbeitet)'], ['c', 'Erde'], ['neu', 'Luft']])
    const viele = Array.from({ length: 50 }, (_, i) => zettel(`z${i}`, `Idee ${i}`, i * 10))
    expect(optionenAusGelegten([], [], viele)).toHaveLength(MAX_OPTIONEN)
  })
})

describe('Zettel-Knopf: danach abstimmen (Version 22)', () => {
  const knopf = (x: Record<string, unknown> = {}) => ({ art: 'start', id: 'k', x: 0, y: 0, b: 140, h: 227, ziel: 'zettel', zielId: ZETTEL_KNOPF_ID, titel: 'F', zettel: 3, ...x })
  const roh = (e: unknown, version = TAFEL_VERSION) => pruefeTafel({ schema: 'lehrraum/tafel', version, id: 't', seiten: [{ id: 's', elemente: [e] }] })
  const erstes = (e: unknown, version?: number) => roh(e, version)!.seiten[0].elemente[0] as Startknopf

  it('nur 1, 3 oder 5 Punkte und nur beim Zettel-Knopf; Version 21 wird übernommen, neuere abgelehnt', () => {
    expect(TAFEL_VERSION).toBe(22)
    expect(erstes(knopf({ abstimmen: 5 })).abstimmen).toBe(5)
    expect(erstes(knopf({ abstimmen: 4 })).abstimmen).toBeUndefined()
    expect(erstes(knopf({ abstimmen: '3' })).abstimmen).toBeUndefined()
    expect(erstes(knopf({ ziel: 'quizzo', zielId: 'q1', abstimmen: 3 })).abstimmen).toBeUndefined()
    expect(roh(knopf(), 21)!.version).toBe(22)
    expect(roh(knopf(), 23)).toBeNull()
  })

  it('anlegen mit Zusatz und Untertitel „dann abstimmen“', () => {
    const k = neuerStartknopf('zettel', ZETTEL_KNOPF_ID, 'F', 0, 0, { zettel: 5, abstimmen: 3 })
    expect(k.abstimmen).toBe(3)
    expect(startUntertitel(k)).toBe('Zettel sammeln · 5 je Schüler · dann abstimmen')
    expect(neuerStartknopf('zettel', ZETTEL_KNOPF_ID, 'F', 0, 0, { abstimmen: 2 }).abstimmen).toBeUndefined()
    expect(neuerStartknopf('video', 'dQw4w9WgXcQ', 'V', 0, 0, { abstimmen: 3 }).abstimmen).toBeUndefined()
  })
})

describe('Abstimmen im Anschluss – Fenster der Lehrkraft', () => {
  /** Startet „Zettel sammeln“ über einen Auftrag; Anna schickt zwei Zettel */
  async function sammelnMitZetteln(k: Klasse, mehr: { abstimmen?: number } = {}) {
    const beiZettel = vi.fn((eingang: { zettel: Zettel[] }[]) => eingang.flatMap((x) => x.zettel).map((z, i) => ({ ...z, id: `tafel${i}-${z.id}` })))
    const gelegteOptionen = vi.fn((ids: string[], dazu: Zettel[]) => optionenAusGelegten([], ids, dazu))
    render(
      <Freigabefenster
        klasse={k}
        seite={neueSeite()}
        beiUebernehmen={vi.fn()}
        beiSchliessen={vi.fn()}
        beiZettel={beiZettel}
        gelegteOptionen={gelegteOptionen}
        beiPunkte={() => 0}
        abrufMs={40}
        auftrag={{ frage: 'Was braucht eine Pflanze?', anzahl: 3, namen: false, ...mehr }}
      />,
    )
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    const schluessel = await sitzungsSchluessel(gemerkteFreigabe(k.id)!.schluessel)
    const platz = server.plaetze[0]
    const box = await verschluesseleAbgabe(schluessel, platz, zettelSeite('s', [zettel('a', 'Licht'), zettel('b', 'Wasser')]), 3)
    server.abgaben.set(platz, { stand: 3, ...box })
    await screen.findByRole('button', { name: 'Auf die Tafel (2)' })
    return { beiZettel, gelegteOptionen, schluessel }
  }

  it('„Jetzt abstimmen“ legt die restlichen Zettel, wechselt dieselbe Freigabe zum Abstimmen über genau diese und zeigt die Rangliste', async () => {
    const k = klasse()
    const { beiZettel, schluessel } = await sammelnMitZetteln(k, { abstimmen: 5 })
    const code = server.sitzung!.code
    const nutzer = userEvent.setup()
    expect(screen.getByRole('button', { name: '5 Punkte' })).toHaveAttribute('aria-pressed', 'true') // vom Knopf vorbelegt
    await nutzer.click(screen.getByRole('button', { name: 'Jetzt abstimmen' }))
    await screen.findByRole('region', { name: 'Ergebnis der Abstimmung' })
    expect(beiZettel).toHaveBeenCalledTimes(1)
    const [c, iv, daten] = server.daten.mock.calls[0]
    expect(c).toBe(code) // dieselbe Freigabe, kein neuer QR-Code
    const d = (await oeffneSitzung(schluessel, { iv, daten }))!
    expect(d.sammeln).toBeUndefined()
    expect(d.abstimmen).toEqual({ frage: 'Was braucht eine Pflanze?', punkte: 5, optionen: [expect.objectContaining({ id: 'tafel0-a', text: 'Licht' }), expect.objectContaining({ id: 'tafel1-b', text: 'Wasser' })] })
    expect(server.ende).not.toHaveBeenCalled() // noch etwa 20 Minuten übrig
    expect(screen.getByText(/Jetzt wird abgestimmt/)).toBeInTheDocument()
    // die alten Zettel zählen nicht als Stimmen
    expect(screen.getByText(/0 Schüler haben abgestimmt/)).toBeInTheDocument()
  })

  it('gelegte Zettel bleiben auf dem Gerät gemerkt – nach dem Schließen kommt nichts doppelt auf die Tafel', async () => {
    const k = klasse()
    const { beiZettel } = await sammelnMitZetteln(k)
    const nutzer = userEvent.setup()
    await nutzer.click(screen.getByRole('button', { name: 'Auf die Tafel (2)' }))
    expect(beiZettel).toHaveBeenCalledTimes(1)
    expect(gemerkteGelegte(server.sitzung!.code).tafel).toEqual(['tafel0-a', 'tafel1-b'])
  })

  it('ohne Migration 026: verständliche Meldung, die Freigabe sammelt weiter', async () => {
    const k = klasse()
    await sammelnMitZetteln(k)
    server.ohneMigration = true
    await userEvent.setup().click(screen.getByRole('button', { name: 'Jetzt abstimmen' }))
    expect(await screen.findByText(/Migration 026/)).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Eingeschickte Zettel' })).toBeInTheDocument()
  })
})

describe('Abstimmen im Anschluss – Schülerseite', () => {
  it('steigt die Runde, wechselt die Seite unter demselben Namen von „Zettel schreiben“ zu „Punkte verteilen“', async () => {
    const code = neuerSitzungsCode()
    const schluesselText = neuerSitzungsSchluessel()
    const key = await sitzungsSchluessel(schluesselText)
    const schueler = [{ id: 'anna1', vorname: 'Anna', nachname: 'Adler' }]
    const d1 = neueSitzungsdaten('7b', schueler, undefined, 0, neuesSammeln('Was braucht eine Pflanze?', 3, false))
    const d2 = abstimmenNachSammeln(d1, neuesAbstimmen('Was braucht eine Pflanze?', 3, [{ id: 'z1', text: 'Licht', farbe: '#1b6b43' }, { id: 'z2', text: 'Wasser', farbe: '#1d4fc4' }]))!
    const info = async (d: typeof d1) => ({ ...(await verschluesseleSitzung(key, d)), beginn: new Date().toISOString(), ende: new Date(Date.now() + 20 * 60_000).toISOString(), plaetze: d.plaetze.map((p) => ({ platz: p.platz, belegt: false })) })
    server.laden.mockResolvedValue(await info(d1))
    render(
      <MemoryRouter initialEntries={[`/mitmachen/${code}/${schluesselText}`]}>
        <Routes>
          <Route path="/mitmachen/:code/:schluessel" element={<Mitmachen />} />
        </Routes>
      </MemoryRouter>,
    )
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Anna Adler' }))
    await nutzer.click(screen.getByRole('button', { name: 'Ja, das bin ich' }))
    expect(await screen.findByRole('textbox', { name: 'Text des Zettels' })).toBeInTheDocument()
    // Lehrkraft tippt „Jetzt abstimmen“
    server.laden.mockResolvedValue(await info(d2))
    server.runde = 1
    await waitFor(() => expect(screen.getByText('Noch 3 Punkte von 3 zu vergeben')).toBeInTheDocument(), { timeout: 8000 })
    expect(screen.queryByRole('textbox', { name: 'Text des Zettels' })).toBeNull()
    expect(screen.getByText('Licht')).toBeInTheDocument()
    expect(screen.getByText(/Jetzt wird abgestimmt/)).toBeInTheDocument()
  }, 15000)
})
