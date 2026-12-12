// SPEC-stunden-und-startknoepfe, Etappe D: Seiten als Stunde in eine Datei packen und wieder einspielen –
// Dateiformat, Prüfung, Namen-Hinweis, neue Kennungen; Menü „Datei ▾“, Feld „Als Stunde speichern“, Einspielen.
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { neueSeite, neuesTafelbild, TAFEL_VERSION, type Bild, type Seite, type Strich, type Text, type Zettel } from '../kern/modell.ts'
import { neuerVerbinder } from '../kern/verbinder.ts'
import { bildartAus, entpacke, fuerTafel, istStunde, packe, seitenBereich, seitenMitNamen, stundeAus, stundenName, STUNDE_SCHEMA } from '../kern/stunde.ts'
import { bytesVon, ladeDateiEintrag, legeDateiAb } from '../speicher/dateien.ts'
import { ladeLetzteTafel, speichereTafel } from '../speicher/datenbank.ts'
import Tafel from '../tafel/Tafel.tsx'
import { vergissStift } from '../tafel/Zeichenflaeche.tsx'

const probe = vi.hoisted(() => ({ aufrufe: [] as unknown[][], daten: null as Blob | null, teilbar: false }))
vi.mock('../tafel/pdf.ts', async (original) => ({
  ...(await original<typeof import('../tafel/pdf.ts')>()),
  kannTeilen: () => probe.teilbar,
  ladeHerunter: (daten: Blob, name: string) => {
    probe.daten = daten
    probe.aufrufe.push(['ladeHerunter', name])
  },
  teile: async (daten: Blob, name: string, _titel: string, typ: string) => {
    probe.daten = daten
    probe.aufrufe.push(['teile', name, typ])
    return true
  },
}))

beforeAll(() => {
  const ctx = new Proxy({}, { get: () => () => undefined, set: () => true })
  HTMLCanvasElement.prototype.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext']
  globalThis.Path2D = class {} as unknown as typeof Path2D
  HTMLElement.prototype.setPointerCapture = () => undefined
})
beforeEach(() => {
  vergissStift()
  probe.aufrufe = []
  probe.daten = null
  probe.teilbar = false
})

// echte Anfänge von Bilddateien
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 9, 9, 9])
const strich = (id: string): Strich => ({ art: 'strich', id, werkzeug: 'stift', farbe: '#0b1f4d', staerke: 6, druckEcht: false, punkte: [[0, 0, 0.5], [100, 0, 0.5]] })
const text = (id: string, inhalt: string): Text => ({ art: 'text', id, x: 10, y: 10, text: inhalt, groesse: 30, farbe: '#111111' })
const zettel = (id: string, x: number, mehr: Partial<Zettel> = {}): Zettel => ({ art: 'zettel', id, x, y: 0, b: 180, h: 180, text: id, groesse: 24, farbe: '#e68a00', ...mehr })
const bild = (id: string, dateiId: string, mehr: Partial<Bild> = {}): Bild => ({ art: 'bild', id, x: 0, y: 0, b: 400, h: 300, dateiId, ...mehr })
const seite = (id: string, elemente: Seite['elemente']): Seite => ({ id, elemente })

describe('Stunde – Dateiformat', () => {
  it('packt Titel, Format, Seiten und Bilder und liest sie unverändert wieder', () => {
    const seiten = [seite('a', [strich('s'), bild('b', 'aa11bb22')]), seite('b', [text('t', 'Mitochondrien')])]
    const daten = packe('  Zellorganellen ', 'a4-quer', seiten, [{ id: 'aa11bb22', bytes: PNG }])
    expect(istStunde(daten)).toBe(true)
    const st = entpacke(daten)
    expect(st.titel).toBe('Zellorganellen')
    expect(st.format).toBe('a4-quer')
    expect(st.seiten).toEqual(seiten)
    expect(st.dateien).toEqual([{ id: 'aa11bb22', typ: 'image/png', bytes: PNG }])
  })

  it('nimmt nur echte Pixelbilder mit gültiger Kennung mit', () => {
    expect(bildartAus(PNG)).toBe('image/png')
    expect(bildartAus(JPG)).toBe('image/jpeg')
    expect(bildartAus(new TextEncoder().encode('<svg onload="x">'))).toBeNull()
    const daten = packe('T', '16:9', [neueSeite()], [
      { id: 'aa11bb22', bytes: PNG },
      { id: 'cc33dd44', bytes: new TextEncoder().encode('<script>') },
      { id: '../böse', bytes: JPG },
    ])
    expect(entpacke(daten).dateien.map((d) => d.id)).toEqual(['aa11bb22'])
  })

  it('lehnt Kaputtes, Fremdes und Neueres ab', () => {
    const gut = packe('T', '16:9', [neueSeite([strich('s')])], [])
    expect(() => entpacke(new TextEncoder().encode('%PDF-1.7 ...'))).toThrow('keine Lehrraum-Stunde')
    expect(() => entpacke(gut.slice(0, 30))).toThrow('keine Lehrraum-Stunde')
    // Kopf mit neuerer Tafel-Fassung
    const kopf = (k: object) => {
      const json = new TextEncoder().encode(JSON.stringify(k))
      const d = new Uint8Array(20 + json.length)
      d.set(gut.subarray(0, 16))
      new DataView(d.buffer).setUint32(16, json.length)
      d.set(json, 20)
      return d
    }
    expect(() => entpacke(kopf({ schema: STUNDE_SCHEMA, version: 1, tafelVersion: TAFEL_VERSION + 1, seiten: [neueSeite()] }))).toThrow('neueren Fassung')
    expect(() => entpacke(kopf({ schema: 'anderes', version: 1, tafelVersion: TAFEL_VERSION, seiten: [neueSeite()] }))).toThrow('keine Lehrraum-Stunde')
    expect(() => entpacke(kopf({ schema: STUNDE_SCHEMA, version: 1, tafelVersion: TAFEL_VERSION, seiten: [] }))).toThrow('keine Lehrraum-Stunde')
    // Länge einer Datei größer als der Rest
    expect(() => entpacke(kopf({ schema: STUNDE_SCHEMA, version: 1, tafelVersion: TAFEL_VERSION, seiten: [neueSeite()], dateien: [{ id: 'aa11bb22', typ: 'image/png', laenge: 999 }] }))).toThrow('keine Lehrraum-Stunde')
    // ältere Tafel-Fassung wird umgewandelt, unbekanntes Format wird 16:9
    expect(entpacke(kopf({ schema: STUNDE_SCHEMA, version: 1, tafelVersion: 17, format: 'riesig', seiten: [neueSeite([strich('s')])] })).format).toBe('16:9')
  })

  it('Vornamen an eingeschickten Zetteln kommen nicht in die Datei; Kennungen der Dateien werden gesammelt', () => {
    const { seiten, dateiIds } = stundeAus([seite('a', [zettel('z', 0, { autor: 'Mia' }), bild('b', 'aa11bb22'), bild('c', 'aa11bb22')])])
    expect(seiten[0].elemente[0]).not.toHaveProperty('autor')
    expect(dateiIds).toEqual(['aa11bb22'])
  })

  it('findet Namen der Klasse als ganzes Wort, sonst nicht', () => {
    const namen = [{ vorname: 'Lea', nachname: 'Schröder' }, { vorname: 'Al', nachname: 'Ünal' }]
    const seiten = [seite('1', [text('t', 'Die Zelle')]), seite('2', [text('t', 'Leas Gruppe: Lea, Tom')]), seite('3', [zettel('z', 0, { text: 'schroder?' })]), seite('4', [text('t', 'Kleanthes')])]
    expect(seitenMitNamen(seiten, namen)).toEqual([2])
    expect(seitenMitNamen([seite('x', [text('t', 'Frau SCHRÖDER')])], namen)).toEqual([1])
    expect(seitenMitNamen(seiten, [])).toEqual([])
  })

  it('Bereich, Dateiname', () => {
    expect(seitenBereich(3, 1, 5)).toEqual({ von: 1, bis: 3 })
    expect(seitenBereich(0, 99, 5)).toEqual({ von: 1, bis: 5 })
    expect(stundenName('Bio 7b: Zelle / Teil 1?')).toBe('Bio 7b Zelle Teil 1.lehrraum')
    expect(stundenName('  ')).toBe('Stunde.lehrraum')
  })

  it('zum Einfügen neue Kennungen; Gruppen, Verbinder und PDF-Seiten bleiben zusammen, Dateien bleiben gleich', () => {
    const a = zettel('a', 0, { gruppe: 'g1' })
    const b = zettel('b', 400, { gruppe: 'g1' })
    const v = neuerVerbinder(a, b, { farbe: '#1d2433', staerke: 3 })
    const pdf1 = bild('p1', 'aa11bb22', { pdf: 'imp1' })
    const pdf2 = bild('p2', 'cc33dd44', { pdf: 'imp1' })
    const vorher = [seite('s1', [a, b, v, pdf1]), seite('s2', [pdf2])]
    const neu = fuerTafel(vorher)
    expect(neu.map((s) => s.id)).not.toContain('s1')
    const [na, nb, nv, np1] = neu[0].elemente as [Zettel, Zettel, typeof v, Bild]
    expect([na.id, nb.id]).not.toContain('a')
    expect(na.gruppe).toBe(nb.gruppe)
    expect(na.gruppe).not.toBe('g1')
    expect(nv).toMatchObject({ von: na.id, nach: nb.id })
    const np2 = neu[1].elemente[0] as Bild
    expect(np1.pdf).toBe(np2.pdf)
    expect(np1.pdf).not.toBe('imp1')
    expect([np1.dateiId, np2.dateiId]).toEqual(['aa11bb22', 'cc33dd44'])
    // zweimal eingespielt: getrennte PDFs
    expect((fuerTafel(vorher)[0].elemente[3] as Bild).pdf).not.toBe(np1.pdf)
  })
})

const bereit = () => screen.findByText('Auf diesem Gerät gespeichert')
const knopf = (name: string) => screen.getByRole('button', { name })

describe('Stunde – in der Tafel', () => {
  it('Menü „Datei ▾“: Stunde speichern packt die gewählten Seiten mit ihren Bildern', async () => {
    const nutzer = userEvent.setup()
    await legeDateiAb('aa11bb22', new Blob([PNG], { type: 'image/png' }))
    await speichereTafel({ ...neuesTafelbild('Zelle', 'a4-quer'), seiten: [seite('s1', [strich('a')]), seite('s2', [bild('b', 'aa11bb22')]), seite('s3', [strich('c')])] })
    render(<Tafel />)
    await bereit()
    await nutzer.click(knopf('Datei'))
    await nutzer.click(screen.getByRole('menuitem', { name: /Als Stunde speichern/ }))
    const feld = screen.getByRole('dialog', { name: 'Als Stunde speichern' })
    expect(within(feld).getByLabelText('Bis Seite')).toHaveValue('3') // alle Seiten voreingestellt
    expect(within(feld).getByText(/3 Seiten · 1 Bild/)).toBeInTheDocument()
    expect(within(feld).queryByRole('button', { name: 'Teilen …' })).not.toBeInTheDocument()
    await nutzer.selectOptions(within(feld).getByLabelText('Von Seite'), '2')
    expect(within(feld).getAllByRole('listitem')).toHaveLength(2) // Vorschau der Seiten 2 und 3
    const titel = within(feld).getByLabelText('Titel')
    await nutzer.clear(titel)
    await nutzer.type(titel, 'Doppelstunde Zelle')
    await nutzer.click(within(feld).getByRole('button', { name: 'Als Datei' }))
    expect(await screen.findByText('Stunde „Doppelstunde Zelle.lehrraum“ gespeichert.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(probe.aufrufe).toEqual([['ladeHerunter', 'Doppelstunde Zelle.lehrraum']])
    const st = entpacke(new Uint8Array(await bytesVon(probe.daten!)))
    expect(st.titel).toBe('Doppelstunde Zelle')
    expect(st.format).toBe('a4-quer')
    expect(st.seiten.map((s) => s.id)).toEqual(['s2', 's3'])
    expect(st.dateien.map((d) => d.id)).toEqual(['aa11bb22'])
  })

  it('Teilen, wenn das Gerät es kann; fehlende Bilder werden gemeldet; Escape schließt', async () => {
    const nutzer = userEvent.setup()
    probe.teilbar = true
    await speichereTafel({ ...neuesTafelbild('Zelle'), seiten: [seite('s1', [bild('b', 'ee55ff66')])] })
    render(<Tafel />)
    await bereit()
    await nutzer.click(knopf('Datei'))
    await nutzer.click(screen.getByRole('menuitem', { name: /Als Stunde speichern/ }))
    await nutzer.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await nutzer.click(knopf('Datei'))
    await nutzer.click(screen.getByRole('menuitem', { name: /Als Stunde speichern/ }))
    await nutzer.click(screen.getByRole('button', { name: 'Teilen …' }))
    expect(await screen.findByText(/1 Bild fehlte auf diesem Gerät/)).toBeInTheDocument()
    expect(probe.aufrufe).toEqual([['teile', 'Zelle.lehrraum', 'application/octet-stream']])
  })

  it('warnt, wenn Namen der Klasse auf den Seiten stehen (nur Hinweis, Speichern bleibt möglich)', async () => {
    const { Stundenfeld } = await import('../tafel/Stundenfeld.tsx')
    const gespeichert = vi.fn()
    render(<Stundenfeld seiten={[seite('1', [text('t', 'Zelle')]), seite('2', [text('t', 'Gruppe Lea')])]} format="16:9" titel="Bio" namen={[{ vorname: 'Lea', nachname: 'Brandt' }]} teilbar={false} beiSpeichern={gespeichert} beiSchliessen={() => undefined} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Auf Seite 2 stehen Namen aus der Klasse')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Als Datei' }))
    expect(gespeichert).toHaveBeenCalledWith(1, 2, { titel: 'Bio', fach: '', jahrgang: '' }, 'datei')
  })

  it('„Stunde aus Datei …“ fügt die Seiten hinter der aktuellen ein, legt Bilder ab; Rückgängig nimmt alles zurück', async () => {
    const nutzer = userEvent.setup()
    await speichereTafel({ ...neuesTafelbild('Heute'), seiten: [seite('h1', [strich('x')]), seite('h2', [strich('y')])] })
    render(<Tafel />)
    await bereit()
    const daten = packe('Zelle', 'a4-quer', [seite('s1', [bild('b', 'aa11bb22')]), seite('s2', [text('t', 'Kern')])], [{ id: 'aa11bb22', bytes: PNG }])
    const wahl = screen.getByLabelText('Stunde wählen') as HTMLInputElement
    expect(wahl).not.toHaveAttribute('accept') // am iPad sonst nicht wählbar
    const geklickt = vi.fn()
    wahl.addEventListener('click', geklickt)
    await nutzer.click(knopf('Datei'))
    await nutzer.click(screen.getByRole('menuitem', { name: /Stunde aus Datei/ }))
    expect(geklickt).toHaveBeenCalledTimes(1)
    await nutzer.upload(wahl, new File([daten as Uint8Array<ArrayBuffer>], 'Zelle.lehrraum'))
    expect(await screen.findByText('„Zelle“: 2 Seiten eingefügt. Die Stunde war für A4 quer gemacht.', { exact: false })).toBeInTheDocument()
    expect(screen.getByText('Seite 2 von 4')).toBeInTheDocument()
    expect(await ladeDateiEintrag('aa11bb22')).not.toBeNull()
    await waitFor(async () => expect((await ladeLetzteTafel())!.seiten).toHaveLength(4))
    const t = (await ladeLetzteTafel())!
    expect(t.seiten[0].id).toBe('h1')
    expect(t.seiten[3].id).toBe('h2')
    expect(t.seiten[1].elemente[0]).toMatchObject({ art: 'bild', dateiId: 'aa11bb22' })
    await nutzer.click(knopf('Rückgängig'))
    await waitFor(async () => expect((await ladeLetzteTafel())!.seiten.map((s) => s.id)).toEqual(['h1', 'h2']))
  })

  it('erkennt Stunden auch ohne Endung, lehnt anderes ab', async () => {
    const nutzer = userEvent.setup()
    render(<Tafel />)
    await bereit()
    const wahl = screen.getByLabelText('Stunde wählen')
    await nutzer.upload(wahl, new File(['%PDF-1.7'], 'blatt.pdf', { type: 'application/pdf' }))
    expect(await screen.findByText(/keine Lehrraum-Stunde/)).toBeInTheDocument()
    const daten = packe('Ohne Endung', '16:9', [seite('s1', [text('t', 'A')])], [])
    await nutzer.upload(wahl, new File([daten as Uint8Array<ArrayBuffer>], 'Stunde'))
    expect(await screen.findByText('„Ohne Endung“: 1 Seite eingefügt.')).toBeInTheDocument()
  })
})
