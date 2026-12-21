import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { neueConceptMap } from '../kern/conceptmap.ts'
import { fuerSchueler } from '../kern/blatt.ts'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { neueSeite, type Bild, type Seite, type Strich } from '../kern/modell.ts'
import { VORLAGE_PLATZ, SITZUNG_VERSION_GRUPPEN, verschluesseleGruppenAbgabe, neueSitzungsdaten, neuerSitzungsCode, neuerSitzungsSchluessel, oeffneAbgabe, oeffneBild, sitzungsSchluessel, verschluesseleAbgabe, verschluesseleBild, verschluesseleSitzung, type Sitzungsdaten } from '../kern/sitzung.ts'
import Mitmachen from '../schueler/Mitmachen.tsx'
import { fuerAlle, neueGruppen, neueVerteilung, platzZuteilen, type Verteilen } from '../kern/verteilen.ts'
import { vergissStift } from '../tafel/Zeichenflaeche.tsx'

const laden = vi.fn()
const belegen = vi.fn()
const abgabeHolen = vi.fn()
const senden = vi.fn()
const bilderHolen = vi.fn()
const bildAblegen = vi.fn()
const vorlageHolen = vi.fn()
const stand = vi.fn()
vi.mock('../speicher/server.ts', async (original) => ({
  ...(await original<typeof import('../speicher/server.ts')>()),
  serverVorhanden: () => true,
  mitmachenLaden: (...a: unknown[]) => laden(...a),
  platzBelegen: (...a: unknown[]) => belegen(...a),
  mitmachenStand: (...a: unknown[]) => stand(...a),
  abgabeLaden: (...a: unknown[]) => abgabeHolen(...a),
  abgabeSpeichern: (...a: unknown[]) => senden(...a),
  bilderLaden: (...a: unknown[]) => bilderHolen(...a),
  bildSpeichern: (...a: unknown[]) => bildAblegen(...a),
  vorlageBildLaden: (...a: unknown[]) => vorlageHolen(...a),
}))

vi.mock('../speicher/lernangebote.ts', () => ({
  ladeLernangebote: async () => ({ angebote: [{ ordner: 'blut', titel: 'Blut und Kreislauf', fach: 'bio', stufen: [] }, { ordner: 'zelle', titel: 'Zellen', fach: 'bio', stufen: [] }], faecher: [], stufen: [] }),
}))

const probe = vi.hoisted(() => ({ nimmBild: [] as unknown[][], dateien: new Map<string, Blob>() }))
// Die Testumgebung gibt in IndexedDB gespeicherte Blobs nicht als Blob zurück: Dateien liegen hier in einer Map
vi.mock('../speicher/dateien.ts', async (original) => ({
  ...(await original<typeof import('../speicher/dateien.ts')>()),
  legeDateiAb: async (id: string, daten: Blob) => void probe.dateien.set(id, daten),
  ladeDatei: async (id: string) => probe.dateien.get(id) ?? null,
}))
vi.mock('../tafel/bilder.ts', async (original) => ({
  ...(await original<typeof import('../tafel/bilder.ts')>()),
  nimmBild: async (datei: Blob, optionen: unknown) => {
    probe.nimmBild.push([datei.type, optionen])
    probe.dateien.set('abcd1234ef', datei)
    return { dateiId: 'abcd1234ef', b: 800, h: 600 }
  },
}))
// jsdom kann keine PDFs bauen: Export und Teilen nachgemacht
const pdfProbe = vi.hoisted(() => ({ teilbar: false, aufrufe: [] as unknown[][] }))
vi.mock('../tafel/pdf.ts', async (original) => ({
  ...(await original<typeof import('../tafel/pdf.ts')>()),
  kannTeilen: () => pdfProbe.teilbar,
  exportierePdf: async (seiten: Seite[], titel: string, _f: unknown, format: string) => {
    pdfProbe.aufrufe.push(['export', seiten.map((x) => x.elemente.length), titel, format])
    return new Blob(['%PDF'], { type: 'application/pdf' })
  },
  teile: async (_d: Blob, name: string) => void pdfProbe.aufrufe.push(['teile', name]),
  ladeHerunter: (_d: Blob, name: string) => void pdfProbe.aufrufe.push(['herunter', name]),
}))

// jsdom kann nicht zeichnen: Canvas und Path2D durch Attrappen ersetzen (wie in tafel.test.tsx)
beforeAll(() => {
  const ctx = new Proxy({}, { get: () => () => undefined, set: () => true })
  HTMLCanvasElement.prototype.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext']
  globalThis.Path2D = class {} as unknown as typeof Path2D
  HTMLElement.prototype.setPointerCapture = () => undefined
})

const strich = (id: string): Strich => ({ art: 'strich', id, werkzeug: 'stift', farbe: '#0b1f4d', staerke: 6, druckEcht: false, punkte: [[10, 10, 0.5], [200, 10, 0.5]] })
const schueler = [
  { id: 'anna1', vorname: 'Anna', nachname: 'Adler' },
  { id: 'ben01', vorname: 'Ben', nachname: 'Berg' },
]

function ziehe(von: [number, number], nach: [number, number]) {
  const f = screen.getByTestId('zeichenflaeche')
  const basis = { pointerId: 1, pointerType: 'mouse', button: 0 }
  fireEvent.pointerDown(f, { ...basis, clientX: von[0], clientY: von[1] })
  fireEvent.pointerMove(f, { ...basis, clientX: (von[0] + nach[0]) / 2, clientY: (von[1] + nach[1]) / 2 })
  fireEvent.pointerMove(f, { ...basis, clientX: nach[0], clientY: nach[1] })
  fireEvent.pointerUp(f, { ...basis, clientX: nach[0], clientY: nach[1] })
}

type Aufbau = { code: string; schluesselText: string; daten: Sitzungsdaten; key: CryptoKey }
/** Richtet den (nachgemachten) Server ein: Sitzung mit Namensliste, optional Vorlage und Ablaufzeit */
async function sitzung(mehr: { vorlage?: Seite; endeInMin?: number; belegt?: string[]; gaeste?: number; verteilen?: Verteilen } = {}): Promise<Aufbau> {
  const code = neuerSitzungsCode()
  const schluesselText = neuerSitzungsSchluessel()
  const key = await sitzungsSchluessel(schluesselText)
  const daten = neueSitzungsdaten('10G1', schueler, mehr.vorlage, mehr.gaeste, undefined, undefined, mehr.verteilen)
  const box = await verschluesseleSitzung(key, daten)
  const ende = new Date(Date.now() + (mehr.endeInMin ?? 20) * 60_000).toISOString()
  laden.mockResolvedValue({ ...box, beginn: new Date().toISOString(), ende, plaetze: daten.plaetze.map((p, i) => ({ platz: p.platz, belegt: !!mehr.belegt?.includes(String(i)) })) })
  return { code, schluesselText, daten, key }
}

const zeige = (a: Pick<Aufbau, 'code' | 'schluesselText'>) =>
  render(
    <MemoryRouter initialEntries={[`/mitmachen/${a.code}/${a.schluesselText}`]}>
      <Routes>
        <Route path="/mitmachen/:code/:schluessel" element={<Mitmachen />} />
        <Route path="*" element={<p>anderswo</p>} />
      </Routes>
    </MemoryRouter>,
  )

beforeEach(() => {
  vergissStift()
  laden.mockReset()
  belegen.mockReset()
  abgabeHolen.mockReset()
  senden.mockReset()
  bilderHolen.mockReset()
  bildAblegen.mockReset()
  vorlageHolen.mockReset()
  stand.mockReset()
  stand.mockRejectedValue(new Error('ohne Migration 022')) // Server ohne Migration 022, sofern ein Test nichts anderes sagt
  vorlageHolen.mockResolvedValue(null)
  bilderHolen.mockResolvedValue([])
  bildAblegen.mockResolvedValue(undefined)
  probe.nimmBild.length = 0
  pdfProbe.teilbar = false
  pdfProbe.aufrufe.length = 0
  probe.dateien.clear()
  window.localStorage.clear()
  belegen.mockResolvedValue(true)
  abgabeHolen.mockResolvedValue(null)
  senden.mockImplementation(async (_c: string, _p: string, _h: string, stand: number) => stand)
})

describe('Schülerseite: Einstieg', () => {
  it('zeigt die Namen der Klasse; vergebene sind gesperrt', async () => {
    const a = await sitzung({ belegt: ['1'] })
    zeige(a)
    expect(await screen.findByRole('heading', { name: '10G1' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Anna Adler' })).toBeEnabled()
    expect(screen.getByRole('button', { name: /Ben Berg/ })).toBeDisabled()
    expect(screen.getByText(/schon vergeben/)).toBeInTheDocument()
  })

  it('fragt vor dem Belegen nach und kann zurück', async () => {
    const a = await sitzung()
    zeige(a)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Anna Adler' }))
    expect(screen.getByText('Bist du Anna Adler?')).toBeInTheDocument()
    expect(belegen).not.toHaveBeenCalled()
    await nutzer.click(screen.getByRole('button', { name: 'Zurück' }))
    expect(screen.getByRole('button', { name: 'Anna Adler' })).toBeInTheDocument()
  })

  it('meldet einen ungültigen Link und einen falschen Schlüssel', async () => {
    const a = await sitzung()
    zeige({ code: 'kurz', schluesselText: a.schluesselText })
    expect(await screen.findByText('Dieser Link stimmt nicht')).toBeInTheDocument()
  })

  it('zeigt bei falschem Schlüssel, dass der Link unvollständig ist', async () => {
    const a = await sitzung()
    zeige({ code: a.code, schluesselText: neuerSitzungsSchluessel() })
    expect(await screen.findByText(/unvollständig/)).toBeInTheDocument()
  })

  it('zeigt die Meldung des Servers, wenn die Zeit um ist', async () => {
    laden.mockRejectedValue({ message: 'QUIZZO: Die Zeit ist um.' })
    zeige({ code: neuerSitzungsCode(), schluesselText: neuerSitzungsSchluessel() })
    expect(await screen.findByText('Die Zeit ist um.')).toBeInTheDocument()
  })
})

describe('Schülerseite: Schreiben', () => {
  it('belegt den Platz mit dem Hash des Geheimnisses, zeigt die Tafel ohne Lehrkraft-Funktionen', async () => {
    const a = await sitzung()
    zeige(a)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Anna Adler' }))
    await nutzer.click(screen.getByRole('button', { name: 'Ja, das bin ich' }))
    expect(await screen.findByTestId('zeichenflaeche')).toBeInTheDocument()
    const [code, platz, hash] = belegen.mock.calls[0]
    expect(code).toBe(a.code)
    expect(platz).toBe(a.daten.plaetze[0].platz)
    expect(hash).toMatch(/^[0-9a-f]{64}$/)
    expect(screen.getByText(/Anna Adler/)).toBeInTheDocument()
    // keine PDF-, Bild-, Seiten- und Klassenfunktionen
    expect(screen.queryByRole('button', { name: 'PDF öffnen' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Bild einfügen' })).toBeInTheDocument() // Schüler dürfen Fotos einfügen
    expect(screen.queryByRole('button', { name: 'Neue Seite anlegen' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Meine Klassen' })).toBeNull()
    expect(screen.queryByRole('group', { name: 'Seiten' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Stift' })).toBeInTheDocument()
    // eigene Kopfzeile der Schülerseite (bricht auf dem Handy um, schueler.css)
    expect(screen.getByRole('banner')).toHaveClass('schueler-kopf')
  })

  it('schickt einen gezeichneten Strich verschlüsselt an den Server', async () => {
    const a = await sitzung()
    zeige(a)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Anna Adler' }))
    await nutzer.click(screen.getByRole('button', { name: 'Ja, das bin ich' }))
    await screen.findByTestId('zeichenflaeche')
    ziehe([20, 20], [220, 80])
    await waitFor(() => expect(senden).toHaveBeenCalled(), { timeout: 5000 })
    const [code, platz, , stand, iv, daten] = senden.mock.calls.at(-1)!
    expect(code).toBe(a.code)
    expect(platz).toBe(a.daten.plaetze[0].platz)
    expect(daten).not.toContain('strich')
    const offen = await oeffneAbgabe(a.key, { iv, daten }, platz)
    expect(offen?.seite.elemente).toHaveLength(1)
    expect(offen?.stand).toBe(stand)
    expect(await screen.findByText('Gesendet')).toBeInTheDocument()
  })

  it('speichert die eigene Seite samt Vorlage als PDF – auch nach Ablauf der Zeit', async () => {
    const a = await sitzung({ vorlage: neueSeite([strich('v1')]) })
    zeige(a)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Anna Adler' }))
    await nutzer.click(screen.getByRole('button', { name: 'Ja, das bin ich' }))
    await screen.findByTestId('zeichenflaeche')
    ziehe([20, 20], [220, 80])
    await nutzer.click(screen.getByRole('button', { name: 'Deine Seite als PDF' }))
    expect(await screen.findByText('PDF gespeichert.')).toBeInTheDocument()
    expect(pdfProbe.aufrufe[0]).toEqual(['export', [2], '10G1', 'a4-quer'])
    expect(pdfProbe.aufrufe[1][0]).toBe('herunter')
    expect(pdfProbe.aufrufe[1][1]).toMatch(/^10G1-\d{1,2}-\d{1,2}-\d{4}\.pdf$/)
  })

  it('teilt das PDF über das Teilen-Menü, wo das Gerät es kann (z. B. an GoodNotes)', async () => {
    pdfProbe.teilbar = true
    const a = await sitzung({ endeInMin: -1 }) // Zeit schon um: Export geht trotzdem
    zeige(a)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Anna Adler' }))
    await nutzer.click(screen.getByRole('button', { name: 'Ja, das bin ich' }))
    await screen.findByTestId('zeichenflaeche')
    const knopf = screen.getByRole('button', { name: 'Deine Seite als PDF' })
    expect(knopf).toBeEnabled()
    expect(knopf).toHaveAttribute('title', 'Als PDF teilen, z. B. an GoodNotes')
    await nutzer.click(knopf)
    await waitFor(() => expect(pdfProbe.aufrufe.map((x) => x[0])).toEqual(['export', 'teile']))
  })

  it('fängt mit der Vorlage der Lehrkraft an (als Kopie mit neuen Kennungen)', async () => {
    const vorlage = neueSeite([strich('v1'), strich('v2')])
    const a = await sitzung({ vorlage })
    zeige(a)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Anna Adler' }))
    await nutzer.click(screen.getByRole('button', { name: 'Ja, das bin ich' }))
    await screen.findByTestId('zeichenflaeche')
    expect(screen.getByRole('button', { name: 'Seite leeren' })).toBeEnabled()
  })

  it('zeigt eine Concept Map als Aufgabenblatt (Rahmen gesperrt, Zeile „was fehlt“)', async () => {
    const m = neueConceptMap('Leitfrage', ['Licht', 'Glucose', 'Wasser'], [400, 300])
    const a = await sitzung({ vorlage: fuerSchueler(neueSeite(m.elemente), 'a4-quer') })
    zeige(a)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Anna Adler' }))
    await nutzer.click(screen.getByRole('button', { name: 'Ja, das bin ich' }))
    expect(await screen.findByText('Noch 3 Begriffe ohne Pfeil')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Auswahl' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('findet nach einem Neuladen den Platz und die eigene Seite wieder', async () => {
    const a = await sitzung()
    const platz = a.daten.plaetze[1]
    window.localStorage.setItem(`lehrraum-mitmachen-${a.code}`, JSON.stringify({ platz: platz.platz, geheimnis: 'geheim' }))
    const box = await verschluesseleAbgabe(a.key, platz.platz, neueSeite([strich('s1')]), 7, 'fertig')
    abgabeHolen.mockResolvedValue({ stand: 7, ...box })
    zeige(a)
    expect(await screen.findByTestId('zeichenflaeche')).toBeInTheDocument()
    expect(screen.getByText(/Ben Berg/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Fertig' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Seite leeren' })).toBeEnabled()
  })

  it('holt die Namensliste von selbst neu: ein freigegebener Name wird wieder antippbar', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const a = await sitzung({ belegt: ['0'] })
      zeige(a)
      expect(await screen.findByRole('button', { name: /Anna Adler/ })).toBeDisabled()
      expect(screen.getByText(/Gerät gewechselt/)).toBeInTheDocument()
      // die Lehrkraft gibt Anna frei
      laden.mockImplementation(async () => {
        const box = await verschluesseleSitzung(a.key, a.daten)
        return { ...box, beginn: new Date().toISOString(), ende: new Date(Date.now() + 20 * 60_000).toISOString(), plaetze: a.daten.plaetze.map((p) => ({ platz: p.platz, belegt: false })) }
      })
      await vi.advanceTimersByTimeAsync(5100)
      await waitFor(() => expect(screen.getByRole('button', { name: 'Anna Adler' })).toBeEnabled())
      expect(screen.queryByText(/Gerät gewechselt/)).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('holt belegte Namen, Ende und Pause über den kleinen Stand-Abruf (Migration 022)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const a = await sitzung({ belegt: ['0'] })
      const ende = new Date(Date.now() + 20 * 60_000).toISOString()
      stand.mockResolvedValue({ ende, pause: false, plaetze: a.daten.plaetze.map((p) => ({ platz: p.platz, belegt: false })) })
      zeige(a)
      expect(await screen.findByRole('button', { name: /Anna Adler/ })).toBeDisabled()
      const groß = laden.mock.calls.length
      await vi.advanceTimersByTimeAsync(5100)
      await waitFor(() => expect(screen.getByRole('button', { name: 'Anna Adler' })).toBeEnabled())
      expect(stand).toHaveBeenCalledWith(a.code)
      expect(laden.mock.calls.length).toBe(groß) // die große Namensliste wird nicht noch einmal geholt
    } finally {
      vi.useRealTimers()
    }
  })

  it('zeigt „Alle Augen nach vorn“, solange die Lehrkraft es eingeschaltet hat, und folgt verlängerter Zeit', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const a = await sitzung({ endeInMin: 2 })
      zeige(a)
      const nutzer = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      await nutzer.click(await screen.findByRole('button', { name: 'Anna Adler' }))
      await nutzer.click(screen.getByRole('button', { name: 'Ja, das bin ich' }))
      await screen.findByTestId('zeichenflaeche')
      expect(screen.getByLabelText('Restzeit')).toHaveTextContent(/noch [12]:\d\d/)
      const plaetze = a.daten.plaetze.map((p, i) => ({ platz: p.platz, belegt: i === 0 }))
      stand.mockResolvedValue({ ende: new Date(Date.now() + 12 * 60_000).toISOString(), pause: true, plaetze })
      await vi.advanceTimersByTimeAsync(5100)
      expect(await screen.findByRole('alertdialog', { name: 'Alle Augen nach vorn' })).toBeInTheDocument()
      await waitFor(() => expect(screen.getByLabelText('Restzeit')).toHaveTextContent(/noch 1\d:\d\d/))
      stand.mockResolvedValue({ ende: new Date(Date.now() + 12 * 60_000).toISOString(), pause: false, plaetze })
      await vi.advanceTimersByTimeAsync(5100)
      await waitFor(() => expect(screen.queryByRole('alertdialog', { name: 'Alle Augen nach vorn' })).toBeNull())
      expect(screen.getByTestId('zeichenflaeche')).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('zeigt freigegebenes Material als Blatt über der Seite; die Seite bleibt darunter', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const a = await sitzung({ endeInMin: 20 })
      zeige(a)
      const nutzer = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      await nutzer.click(await screen.findByRole('button', { name: 'Anna Adler' }))
      await nutzer.click(screen.getByRole('button', { name: 'Ja, das bin ich' }))
      await screen.findByTestId('zeichenflaeche')
      expect(screen.queryByRole('button', { name: /^Material/ })).toBeNull()
      const ende = new Date(Date.now() + 20 * 60_000).toISOString()
      const plaetze = a.daten.plaetze.map((p, i) => ({ platz: p.platz, belegt: i === 0 }))
      // Ungültiges vom Server fällt weg; eine fremde Gruppe sieht Anna nicht
      stand.mockResolvedValue({ ende, pause: false, plaetze, material: [{ ordner: 'blut' }, { ordner: 'https://boese.example' }, { ordner: 'zelle', gruppe: 'g2' }] })
      await vi.advanceTimersByTimeAsync(5100)
      const knopf = await screen.findByRole('button', { name: 'Material (1, neu)' })
      await nutzer.click(knopf)
      const blatt = await screen.findByRole('dialog', { name: 'Blut und Kreislauf' })
      expect(blatt.querySelector('iframe')).toHaveAttribute('src', '/lernen/blut/?blatt')
      expect(screen.getByTestId('zeichenflaeche')).toBeInTheDocument()
      await nutzer.click(within(blatt).getByRole('button', { name: 'Zurück zum Blatt' }))
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(screen.getByRole('button', { name: 'Material (1)' })).toBeInTheDocument()
      // zwei Einträge: Liste; zurückgenommen: Blatt und Knopf verschwinden
      stand.mockResolvedValue({ ende, pause: false, plaetze, material: [{ ordner: 'blut' }, { ordner: 'zelle' }] })
      await vi.advanceTimersByTimeAsync(5100)
      await nutzer.click(await screen.findByRole('button', { name: 'Material (2, neu)' }))
      const liste = await screen.findByRole('list', { name: 'Material von der Lehrkraft' })
      await nutzer.click(within(liste).getByRole('button', { name: 'Zellen' }))
      expect(await screen.findByRole('dialog', { name: 'Zellen' })).toBeInTheDocument()
      stand.mockResolvedValue({ ende, pause: true, plaetze, material: [] })
      await vi.advanceTimersByTimeAsync(5100)
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(screen.queryByRole('button', { name: /^Material/ })).toBeNull()
      expect(screen.getByRole('alertdialog', { name: 'Alle Augen nach vorn' })).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('holt die Schüler in einen Klassenfunk aus der Tafel: Hinweis, Blatt mit eingetragener PIN, später über „Material“', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const a = await sitzung({ endeInMin: 20 })
      zeige(a)
      const nutzer = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      await nutzer.click(await screen.findByRole('button', { name: 'Anna Adler' }))
      await nutzer.click(screen.getByRole('button', { name: 'Ja, das bin ich' }))
      await screen.findByTestId('zeichenflaeche')
      const ende = new Date(Date.now() + 20 * 60_000).toISOString()
      const plaetze = a.daten.plaetze.map((p, i) => ({ platz: p.platz, belegt: i === 0 }))
      stand.mockResolvedValue({ ende, pause: false, plaetze, material: [], klassenfunk: '123456' })
      await vi.advanceTimersByTimeAsync(5100)
      const hinweis = await screen.findByRole('status', { name: 'Klassenfunk gestartet' })
      await nutzer.click(within(hinweis).getByRole('button', { name: 'Später' }))
      expect(screen.queryByRole('status', { name: 'Klassenfunk gestartet' })).toBeNull()
      await nutzer.click(screen.getByRole('button', { name: 'Material (1, neu)' }))
      const blatt = await screen.findByRole('dialog', { name: 'Klassenfunk' })
      expect(blatt.querySelector('iframe')).toHaveAttribute('src', '/Klassenfunk/#/mitmachen?pin=123456')
      await nutzer.click(within(blatt).getByRole('button', { name: 'Zurück zum Blatt' }))
      // neue PIN (neue Präsentation): Hinweis kommt wieder, „Zum Klassenfunk“ öffnet direkt
      stand.mockResolvedValue({ ende, pause: false, plaetze, material: [{ ordner: 'blut' }], klassenfunk: '654321' })
      await vi.advanceTimersByTimeAsync(5100)
      await nutzer.click(within(await screen.findByRole('status', { name: 'Klassenfunk gestartet' })).getByRole('button', { name: 'Zum Klassenfunk' }))
      expect((await screen.findByRole('dialog', { name: 'Klassenfunk' })).querySelector('iframe')).toHaveAttribute('src', '/Klassenfunk/#/mitmachen?pin=654321')
      // ungültige PIN vom Server: kein Klassenfunk
      stand.mockResolvedValue({ ende, pause: false, plaetze, material: [], klassenfunk: '../x' })
      await vi.advanceTimersByTimeAsync(5100)
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(screen.queryByRole('button', { name: /^Material/ })).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('holt die Schüler in ein Quiz aus der Tafel: Hinweis, Blatt mit eingetragener PIN; mit Klassenfunk zeigt der Hinweis das Neuere', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const a = await sitzung({ endeInMin: 20 })
      zeige(a)
      const nutzer = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      await nutzer.click(await screen.findByRole('button', { name: 'Anna Adler' }))
      await nutzer.click(screen.getByRole('button', { name: 'Ja, das bin ich' }))
      await screen.findByTestId('zeichenflaeche')
      const ende = new Date(Date.now() + 20 * 60_000).toISOString()
      const plaetze = a.daten.plaetze.map((p, i) => ({ platz: p.platz, belegt: i === 0 }))
      // erst der Klassenfunk, „Später“
      stand.mockResolvedValue({ ende, pause: false, plaetze, material: [], klassenfunk: '123456', quizzo: null })
      await vi.advanceTimersByTimeAsync(5100)
      await nutzer.click(within(await screen.findByRole('status', { name: 'Klassenfunk gestartet' })).getByRole('button', { name: 'Später' }))
      // dann das Quiz: Hinweis für das Quiz
      stand.mockResolvedValue({ ende, pause: false, plaetze, material: [], klassenfunk: '123456', quizzo: '246810' })
      await vi.advanceTimersByTimeAsync(5100)
      const hinweis = await screen.findByRole('status', { name: 'Quiz gestartet' })
      expect(within(hinweis).getByText('Das Quiz ist gestartet.')).toBeInTheDocument()
      await nutzer.click(within(hinweis).getByRole('button', { name: 'Zum Quizzo' }))
      const blatt = await screen.findByRole('dialog', { name: 'Quizzo' })
      expect(blatt.querySelector('iframe')).toHaveAttribute('src', '/Quizzo/#/mitspielen?pin=246810')
      expect(blatt.querySelector('iframe')!.getAttribute('src')).not.toContain('tafel=')
      // „Material“ führt zur Liste mit Quiz und Klassenfunk vorn
      await nutzer.click(within(blatt).getByRole('button', { name: 'Material' }))
      const liste = await screen.findByRole('list', { name: 'Material von der Lehrkraft' })
      expect(within(liste).getAllByRole('button').map((b) => b.textContent)).toEqual(['Quizzo', 'Klassenfunk'])
      await nutzer.click(screen.getByRole('button', { name: 'Zurück zum Blatt' }))
      // ungültige PIN vom Server: kein Quiz mehr in der Liste
      stand.mockResolvedValue({ ende, pause: false, plaetze, material: [], klassenfunk: null, quizzo: 'abcdef' })
      await vi.advanceTimersByTimeAsync(5100)
      await waitFor(() => expect(screen.queryByRole('button', { name: /^Material/ })).toBeNull())
      expect(screen.queryByRole('status', { name: 'Quiz gestartet' })).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('zeigt der Lehrkraft „Fertig“ oder „Hilfe“ (verschlüsselt mit der Seite); noch einmal antippen nimmt es zurück', async () => {
    const a = await sitzung()
    zeige(a)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Anna Adler' }))
    await nutzer.click(screen.getByRole('button', { name: 'Ja, das bin ich' }))
    await screen.findByTestId('zeichenflaeche')
    const platz = a.daten.plaetze[0].platz
    const letzte = async () => {
      const [, , , , iv, daten] = senden.mock.calls.at(-1)!
      return oeffneAbgabe(a.key, { iv, daten }, platz)
    }
    await nutzer.click(screen.getByRole('button', { name: 'Ich brauche Hilfe' }))
    await waitFor(() => expect(senden).toHaveBeenCalledTimes(1))
    expect((await letzte())?.meldung).toBe('hilfe')
    expect(screen.getByRole('button', { name: 'Ich brauche Hilfe' })).toHaveAttribute('aria-pressed', 'true')
    await nutzer.click(screen.getByRole('button', { name: 'Fertig' }))
    await waitFor(() => expect(senden).toHaveBeenCalledTimes(2))
    expect((await letzte())?.meldung).toBe('fertig')
    expect(screen.getByRole('button', { name: 'Ich brauche Hilfe' })).toHaveAttribute('aria-pressed', 'false')
    await nutzer.click(screen.getByRole('button', { name: 'Fertig' }))
    await waitFor(() => expect(senden).toHaveBeenCalledTimes(3))
    expect((await letzte())?.meldung).toBeUndefined()
  })

  it('sagt, wenn der Name schon vergeben ist, und bleibt bei der Liste', async () => {
    const a = await sitzung()
    belegen.mockResolvedValue(false)
    zeige(a)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Anna Adler' }))
    await nutzer.click(screen.getByRole('button', { name: 'Ja, das bin ich' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/schon vergeben/)
    expect(screen.queryByTestId('zeichenflaeche')).toBeNull()
  })

  it('sperrt die Seite, wenn der Server „Zeit ist um“ meldet', async () => {
    const a = await sitzung()
    senden.mockImplementation(() => Promise.reject({ message: 'QUIZZO: Die Zeit ist um.' }))
    zeige(a)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Anna Adler' }))
    await nutzer.click(screen.getByRole('button', { name: 'Ja, das bin ich' }))
    await screen.findByTestId('zeichenflaeche')
    ziehe([20, 20], [220, 80])
    expect(await screen.findByRole('alert', undefined, { timeout: 5000 })).toHaveTextContent(/Die Zeit ist um/)
  })

  it('lässt Gäste mitmachen: Gast-Plätze stehen nicht in der Namensliste, ein Knopf nimmt den ersten freien', async () => {
    const a = await sitzung({ gaeste: 2 })
    zeige(a)
    const nutzer = userEvent.setup()
    await screen.findByRole('heading', { name: '10G1' })
    expect(screen.queryByRole('button', { name: /^Gast 1/ })).toBeNull()
    await nutzer.click(screen.getByRole('button', { name: 'Als Gast mitmachen' }))
    expect(screen.getByText('Du schreibst als Gast 1.')).toBeInTheDocument()
    await nutzer.click(screen.getByRole('button', { name: 'Ja, los' }))
    expect(await screen.findByTestId('zeichenflaeche')).toBeInTheDocument()
    expect(belegen.mock.calls[0][1]).toBe(a.daten.plaetze.find((p) => p.gast)!.platz)
    expect(screen.getByText(/Gast 1/)).toBeInTheDocument()
  })

  it('sagt, wenn alle Gast-Plätze vergeben sind', async () => {
    const a = await sitzung({ gaeste: 2, belegt: ['2', '3'] }) // 2 Namen, dann Gast 1 und Gast 2
    zeige(a)
    await screen.findByRole('heading', { name: '10G1' })
    expect(screen.getByRole('button', { name: 'Als Gast mitmachen' })).toBeDisabled()
    expect(screen.getByText(/Alle Gast-Plätze sind schon vergeben/)).toBeInTheDocument()
  })

  it('zeigt ohne Gäste keinen Gast-Knopf', async () => {
    const a = await sitzung()
    zeige(a)
    await screen.findByRole('heading', { name: '10G1' })
    expect(screen.queryByRole('button', { name: 'Als Gast mitmachen' })).toBeNull()
  })

  it('lädt ein eingefügtes Foto verschlüsselt hoch, bevor die Seite gesendet wird', async () => {
    const a = await sitzung()
    zeige(a)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Anna Adler' }))
    await nutzer.click(screen.getByRole('button', { name: 'Ja, das bin ich' }))
    await screen.findByTestId('zeichenflaeche')
    const foto = new File([new Uint8Array([1, 2, 3, 4, 5, 250, 251])], 'foto.jpg', { type: 'image/jpeg' })
    await nutzer.upload(screen.getByLabelText('Bilddatei wählen'), foto)
    await waitFor(() => expect(bildAblegen).toHaveBeenCalled(), { timeout: 6000 })
    // Schüler-Fotos werden klein gerechnet
    expect((probe.nimmBild[0][1] as { kompakt?: boolean }).kompakt).toBe(true)
    const [code, platz, hash, id, iv, daten] = bildAblegen.mock.calls[0]
    expect([code, platz]).toEqual([a.code, a.daten.plaetze[0].platz])
    expect(hash).toMatch(/^[0-9a-f]{64}$/)
    expect(id).toBe('abcd1234ef')
    const klar = await oeffneBild(a.key, { iv, daten }, platz, id)
    expect([...klar!]).toEqual([1, 2, 3, 4, 5, 250, 251])
    // erst das Foto, dann die Seite – und die Seite nennt nur die Kennung
    await waitFor(() => expect(senden).toHaveBeenCalled(), { timeout: 6000 })
    expect(bildAblegen.mock.invocationCallOrder[0]).toBeLessThan(senden.mock.invocationCallOrder[0])
    const [, , , , siv, sdaten] = senden.mock.calls.at(-1)!
    const seite = (await oeffneAbgabe(a.key, { iv: siv, daten: sdaten }, platz))!.seite
    expect(seite.elemente.filter((e) => e.art === 'bild').map((e) => (e as Bild).dateiId)).toEqual(['abcd1234ef'])
    expect(sdaten).not.toContain('FOTO')
  })

  it('holt die eigenen Fotos nach einem Neuladen vom Server auf das Gerät', async () => {
    const a = await sitzung()
    const platz = a.daten.plaetze[0]
    window.localStorage.setItem(`lehrraum-mitmachen-${a.code}`, JSON.stringify({ platz: platz.platz, geheimnis: 'geheim' }))
    const bildElement: Bild = { art: 'bild', id: 'b1', x: 10, y: 10, b: 200, h: 100, dateiId: 'abcd1234ef' }
    const box = await verschluesseleAbgabe(a.key, platz.platz, neueSeite([bildElement]), 3)
    abgabeHolen.mockResolvedValue({ stand: 3, ...box })
    const fotoBox = await verschluesseleBild(a.key, platz.platz, 'abcd1234ef', new Uint8Array([9, 8, 7]))
    bilderHolen.mockResolvedValue([{ bild: 'abcd1234ef', ...fotoBox }])
    zeige(a)
    expect(await screen.findByTestId('zeichenflaeche')).toBeInTheDocument()
    const blob = probe.dateien.get('abcd1234ef')
    expect(blob).toBeDefined()
    expect(blob!.size).toBe(3)
  })

  it('nimmt nicht mehr als acht Fotos je Seite', async () => {
    const a = await sitzung()
    const platz = a.daten.plaetze[0]
    window.localStorage.setItem(`lehrraum-mitmachen-${a.code}`, JSON.stringify({ platz: platz.platz, geheimnis: 'geheim' }))
    const bilder = Array.from({ length: 8 }, (_, i): Bild => ({ art: 'bild', id: 'b' + i, x: 10, y: 10, b: 100, h: 100, dateiId: 'abcd12340' + i }))
    const box = await verschluesseleAbgabe(a.key, platz.platz, neueSeite(bilder), 3)
    abgabeHolen.mockResolvedValue({ stand: 3, ...box })
    zeige(a)
    await screen.findByTestId('zeichenflaeche')
    const nutzer = userEvent.setup()
    await nutzer.upload(screen.getByLabelText('Bilddatei wählen'), new File([new Uint8Array([1])], 'x.jpg', { type: 'image/jpeg' }))
    expect(await screen.findByText('Höchstens 8 Fotos je Seite.')).toBeInTheDocument()
    expect(probe.nimmBild).toHaveLength(0)
  })

  it('holt Bilder und Hintergrund des Aufgabenblatts und lädt sie nicht noch einmal hoch', async () => {
    const bildE: Bild = { art: 'bild', id: 'v9', x: 0, y: 0, b: 800, h: 600, dateiId: 'beef5678ab' }
    const vorlage = neueSeite([strich('v1'), bildE], { dateiId: 'cafe9012cd', b: 800, h: 600 })
    const a = await sitzung({ vorlage })
    vorlageHolen.mockImplementation(async (_c: string, id: string) => ({ bild: id, ...(await verschluesseleBild(a.key, VORLAGE_PLATZ, id, new Uint8Array(id === 'beef5678ab' ? [4, 5, 6] : [0x89, 0x50, 0x4e, 0x47]))) }))
    zeige(a)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Anna Adler' }))
    await nutzer.click(screen.getByRole('button', { name: 'Ja, das bin ich' }))
    expect(await screen.findByTestId('zeichenflaeche')).toBeInTheDocument()
    expect(vorlageHolen).toHaveBeenCalledTimes(2)
    expect(probe.dateien.get('beef5678ab')?.size).toBe(3)
    expect(probe.dateien.get('cafe9012cd')?.type).toBe('image/png')
    // eine Änderung wird gesendet, die Bilder des Blattes gehen nicht als Fotos des Schülers hoch
    ziehe([100, 100], [300, 200])
    await waitFor(() => expect(senden).toHaveBeenCalled(), { timeout: 6000 })
    expect(bildAblegen).not.toHaveBeenCalled()
  })

  it('meldet, wenn das Aufgabenblatt nicht vollständig ankommt', async () => {
    const bildE: Bild = { art: 'bild', id: 'v9', x: 0, y: 0, b: 800, h: 600, dateiId: 'beef5678ab' }
    const a = await sitzung({ vorlage: neueSeite([bildE]) })
    zeige(a)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Anna Adler' }))
    await nutzer.click(screen.getByRole('button', { name: 'Ja, das bin ich' }))
    expect(await screen.findByText(/Aufgabenblatt konnte nicht vollständig geladen werden/)).toBeInTheDocument()
  })

  it('lässt keine PDF-Dateien zu', async () => {
    const a = await sitzung()
    zeige(a)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Anna Adler' }))
    await nutzer.click(screen.getByRole('button', { name: 'Ja, das bin ich' }))
    await screen.findByTestId('zeichenflaeche')
    fireEvent.change(screen.getByLabelText('Bilddatei wählen'), { target: { files: [new File([new Uint8Array([1])], 'x.pdf', { type: 'application/pdf' })] } })
    expect(await screen.findByText('Hier gehen nur Fotos und Bilder.')).toBeInTheDocument()
    expect(probe.nimmBild).toHaveLength(0)
  })
})

describe('Schülerseite: Seiten an Gruppen verteilt', () => {
  /** Vier Seiten (wie aus einem PDF); Gruppe 1 bekommt p1 und p2, Gruppe 2 p3 und p4 */
  const pdf = ['p1', 'p2', 'p3', 'p4'].map((id, i) => ({ ...neueSeite([strich(`v${i}`)]), id }))
  const anmelden = async (name = 'Anna Adler') => {
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name }))
    await nutzer.click(screen.getByRole('button', { name: 'Ja, das bin ich' }))
    return nutzer
  }

  it('lässt die Gruppe wählen, zeigt nur ihre Seiten zum Blättern und sendet alle zusammen', async () => {
    const a = await sitzung({ verteilen: neueVerteilung('selbst', pdf, neueGruppen(2, pdf.map((p) => p.id)))! })
    zeige(a)
    const nutzer = await anmelden()
    expect(await screen.findByRole('heading', { name: 'In welcher Gruppe bist du?' })).toBeInTheDocument()
    await nutzer.click(screen.getByRole('button', { name: /Gruppe 2/ }))
    await screen.findByTestId('zeichenflaeche')
    expect(screen.getByText('Seite 1 von 2')).toBeInTheDocument()
    expect(screen.getByText(/Gruppe 2/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Vorige Seite' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Andere Gruppe' })).toBeInTheDocument()
    await nutzer.click(screen.getByRole('button', { name: 'Nächste Seite' }))
    expect(await screen.findByText('Seite 2 von 2')).toBeInTheDocument()
    ziehe([20, 20], [220, 80])
    await waitFor(() => expect(senden).toHaveBeenCalled(), { timeout: 5000 })
    const [, platz, , , iv, daten] = senden.mock.calls.at(-1)!
    const offen = (await oeffneAbgabe(a.key, { iv, daten }, platz))!
    expect(offen.version).toBe(SITZUNG_VERSION_GRUPPEN)
    expect(offen.gruppe).toBe('g2')
    expect(offen.seiten!.map((x) => x.id)).toEqual(['p3', 'p4'])
    expect(offen.seiten![0].elemente).toHaveLength(1) // Seite 1 unverändert
    expect(offen.seiten![1].elemente).toHaveLength(2) // auf Seite 2 geschrieben
    // nach dem Schreiben kein Wechsel der Gruppe mehr
    expect(screen.queryByRole('button', { name: 'Andere Gruppe' })).toBeNull()
  })

  it('nimmt beim PDF alle Seiten der Gruppe mit', async () => {
    const a = await sitzung({ verteilen: neueVerteilung('selbst', pdf, neueGruppen(2, pdf.map((p) => p.id)))! })
    zeige(a)
    const nutzer = await anmelden()
    await nutzer.click(await screen.findByRole('button', { name: /Gruppe 1/ }))
    await screen.findByTestId('zeichenflaeche')
    await nutzer.click(screen.getByRole('button', { name: 'Nächste Seite' }))
    await screen.findByText('Seite 2 von 2')
    ziehe([20, 20], [220, 80])
    await nutzer.click(screen.getByRole('button', { name: 'Deine Seiten als PDF' }))
    await waitFor(() => expect(pdfProbe.aufrufe[0]).toEqual(['export', [1, 2], '10G1', 'a4-quer']))
  })

  it('zeigt Material der eigenen Gruppe', async () => {
    const a = await sitzung({ verteilen: neueVerteilung('selbst', pdf, neueGruppen(2, pdf.map((p) => p.id)))! })
    stand.mockResolvedValue({ ende: new Date(Date.now() + 20 * 60_000).toISOString(), pause: false, plaetze: [], material: [{ ordner: 'zelle', gruppe: 'g2' }, { ordner: 'blut', gruppe: 'g1' }] })
    zeige(a)
    const nutzer = await anmelden()
    await nutzer.click(await screen.findByRole('button', { name: /Gruppe 2/ }))
    await screen.findByTestId('zeichenflaeche')
    await nutzer.click(await screen.findByRole('button', { name: 'Material (1, neu)' }, { timeout: 7000 }))
    expect(await screen.findByRole('dialog', { name: 'Zellen' })).toBeInTheDocument()
  }, 15000)

  it('kann die Gruppe wechseln, solange noch nichts geschrieben ist', async () => {
    const a = await sitzung({ verteilen: neueVerteilung('selbst', pdf, neueGruppen(2, pdf.map((p) => p.id)))! })
    zeige(a)
    const nutzer = await anmelden()
    await nutzer.click(await screen.findByRole('button', { name: /Gruppe 1/ }))
    await screen.findByTestId('zeichenflaeche')
    await nutzer.click(screen.getByRole('button', { name: 'Andere Gruppe' }))
    expect(await screen.findByRole('heading', { name: 'In welcher Gruppe bist du?' })).toBeInTheDocument()
  })

  it('geht bei Zuteilung der Lehrkraft gleich zu den Seiten der eigenen Gruppe', async () => {
    const g = platzZuteilen(neueGruppen(2, ['p1', 'p2', 'p3']), 'anna1', 'g2')
    const a = await sitzung({ verteilen: neueVerteilung('lehrkraft', pdf, g)! })
    zeige(a)
    await anmelden()
    await screen.findByTestId('zeichenflaeche')
    expect(screen.queryByText('In welcher Gruppe bist du?')).toBeNull()
    expect(screen.queryByRole('navigation', { name: 'Seiten deiner Gruppe' })).toBeNull() // Gruppe 2 hat nur eine Seite
    expect(screen.getByText(/Gruppe 2/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Andere Gruppe' })).toBeNull()
  })

  it('gibt bei Seiten von–bis für alle jedem dieselben Seiten zum Blättern, ohne Gruppe', async () => {
    const a = await sitzung({ verteilen: fuerAlle(pdf.slice(0, 2))! })
    zeige(a)
    await anmelden('Ben Berg')
    await screen.findByTestId('zeichenflaeche')
    expect(screen.queryByText('In welcher Gruppe bist du?')).toBeNull()
    expect(screen.getByRole('navigation', { name: 'Deine Seiten' })).toBeInTheDocument()
    expect(screen.getByRole('status', { name: 'Seite 1 von 2' })).toBeInTheDocument()
    expect(screen.queryByText(/Alle/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Andere Gruppe' })).toBeNull()
  })

  it('lässt Nicht-Zugeteilte bei Zuteilung der Lehrkraft selbst wählen', async () => {
    const g = platzZuteilen(neueGruppen(2, ['p1', 'p2']), 'anna1', 'g1')
    const a = await sitzung({ verteilen: neueVerteilung('lehrkraft', pdf, g)! })
    zeige(a)
    await anmelden('Ben Berg')
    expect(await screen.findByRole('heading', { name: 'In welcher Gruppe bist du?' })).toBeInTheDocument()
  })

  it('findet nach einem Neuladen Gruppe und eigene Seiten wieder', async () => {
    const a = await sitzung({ verteilen: neueVerteilung('selbst', pdf, neueGruppen(2, pdf.map((p) => p.id)))! })
    const platz = a.daten.plaetze[1]
    window.localStorage.setItem(`lehrraum-mitmachen-${a.code}`, JSON.stringify({ platz: platz.platz, geheimnis: 'geheim' }))
    const eigene = { ...pdf[1], elemente: [strich('x1'), strich('x2'), strich('x3')] }
    const box = await verschluesseleGruppenAbgabe(a.key, platz.platz, 'g1', [eigene], 7)
    abgabeHolen.mockResolvedValue({ stand: 7, ...box })
    zeige(a)
    expect(await screen.findByTestId('zeichenflaeche')).toBeInTheDocument()
    expect(screen.getByText('Seite 1 von 2')).toBeInTheDocument()
    expect(screen.getByText(/Gruppe 1/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Andere Gruppe' })).toBeNull() // schon gesendet
  })

  it('holt die Bilder der verteilten Seiten', async () => {
    const bildE: Bild = { art: 'bild', id: 'v9', x: 0, y: 0, b: 800, h: 600, dateiId: 'beef5678ab' }
    const mitBild = [{ ...neueSeite([bildE]), id: 'q1' }, { ...neueSeite(), id: 'q2', hintergrund: { dateiId: 'cafe9012cd', x: 0, y: 0, b: 800, h: 600 } }]
    const a = await sitzung({ verteilen: neueVerteilung('selbst', mitBild, neueGruppen(2, ['q1', 'q2']))! })
    vorlageHolen.mockImplementation(async (_c: string, id: string) => ({ bild: id, ...(await verschluesseleBild(a.key, VORLAGE_PLATZ, id, new Uint8Array([1, 2, 3]))) }))
    zeige(a)
    const nutzer = await anmelden()
    await nutzer.click(await screen.findByRole('button', { name: /Gruppe 1/ }))
    await screen.findByTestId('zeichenflaeche')
    expect(vorlageHolen).toHaveBeenCalledTimes(1) // nur das Bild der eigenen Gruppe
    expect(probe.dateien.has('beef5678ab')).toBe(true)
    expect(probe.dateien.has('cafe9012cd')).toBe(false)
  })
})
