// SPEC-stunden-und-startknoepfe, Etappe B: Bibliothek der Stunden – Einträge, Filter, verschlüsselter Abgleich
// zwischen Geräten (nachgebauter Server, nie der echte), Aufräumen, Bedienung in der Tafel.
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Blob as NodeBlob } from 'node:buffer'
import { IDBFactory } from 'fake-indexeddb'
import { bearbeitet, bibZeile, BIB_SCHEMA, filterwerte, gefiltert, geloescht, geordnet, idAusKennung, neueBibStunde, pruefeBibStunde, serverKennung, vorschlagAusKlasse, zumSpeichern, type BibStunde } from '../kern/bibliothek.ts'
import { neueSeite, neuesTafelbild, TAFEL_VERSION, type Bild, type Seite, type Strich, type Zettel } from '../kern/modell.ts'
import { entsperre } from '../speicher/abgleich.ts'
import { bearbeiteBibStunde, gleicheBibliothekAb, ladeBibliothek, legeInBibliothek, loescheBibStunde, merkeBenutzt } from '../speicher/bibliothek.ts'
import { ladeLetzteTafel, schliesseFuerTests, speichereTafel, vorgang } from '../speicher/datenbank.ts'
import { ladeDateiEintrag, legeDateiAb } from '../speicher/dateien.ts'
import { packeBib, raeumeServerAuf } from '../speicher/tafelabgleich.ts'
import Tafel from '../tafel/Tafel.tsx'
import { vergissStift } from '../tafel/Zeichenflaeche.tsx'

type Zeile = { rev: number; salt?: string; iv: string; daten: string }
const server = vi.hoisted(() => ({
  aktiv: true,
  tresore: new Map<string, Zeile>(),
  tafeln: new Map<string, Zeile>(),
  dateien: new Map<string, { daten: Blob; erstellt: string }>(),
}))
vi.mock('../speicher/server.ts', async (original) => {
  const echt = await original<typeof import('../speicher/server.ts')>()
  const speichere = (karte: Map<string, Zeile>, name: string, rev: number, zeile: Omit<Zeile, 'rev'>) => {
    const jetzt = karte.get(name)?.rev ?? 0
    if (jetzt !== rev) throw new echt.TresorKonflikt()
    karte.set(name, { rev: jetzt + 1, ...zeile })
    return jetzt + 1
  }
  return {
    ...echt,
    serverVorhanden: () => server.aktiv,
    istAngemeldet: async () => server.aktiv,
    sitzungGespeichert: () => server.aktiv,
    beiAnmeldung: () => () => undefined,
    ladeTresor: async (art: string) => server.tresore.get(art) ?? null,
    speichereTresor: async (art: string, rev: number, salt: string, iv: string, daten: string) => speichere(server.tresore, art, rev, { salt, iv, daten }),
    ladeTafelRev: async (t: string) => server.tafeln.get(t)?.rev ?? 0,
    ladeTafelRevs: async (p: string) => [...server.tafeln].filter(([t]) => t.startsWith(p)).map(([tafel, z]) => ({ tafel, rev: z.rev })),
    ladeTafelZeile: async (t: string) => server.tafeln.get(t) ?? null,
    ladeAlleTafelZeilen: async () => [...server.tafeln].map(([tafel, z]) => ({ tafel, ...z })),
    speichereTafelZeile: async (t: string, rev: number, iv: string, daten: string) => speichere(server.tafeln, t, rev, { iv, daten }),
    loescheTafelZeile: async (t: string) => void server.tafeln.delete(t),
    ladeDateiHoch: async (name: string, daten: Blob) => {
      if (!server.dateien.has(name)) server.dateien.set(name, { daten, erstellt: new Date().toISOString() })
    },
    holeDatei: async (name: string) => server.dateien.get(name)?.daten ?? null,
    listeDateien: async () => [...server.dateien].map(([name, d]) => ({ name, groesse: d.daten.size, erstellt: d.erstellt })),
    loescheDateien: async (namen: string[]) => namen.forEach((n) => server.dateien.delete(n)),
  }
})
vi.mock('../tafel/pdf.ts', async (original) => ({ ...(await original<typeof import('../tafel/pdf.ts')>()), kannTeilen: () => false }))

const PW = 'geheim-123'
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])
const strich = (id: string): Strich => ({ art: 'strich', id, werkzeug: 'stift', farbe: '#0b1f4d', staerke: 6, druckEcht: false, punkte: [[0, 0, 0.5], [100, 0, 0.5]] })
const bild = (id: string, dateiId: string): Bild => ({ art: 'bild', id, x: 0, y: 0, b: 400, h: 300, dateiId })
const seite = (id: string, elemente: Seite['elemente']): Seite => ({ id, elemente })
const stunde = (titel: string, mehr: Partial<BibStunde> = {}, am = '2026-12-10T10:00:00.000Z'): BibStunde => ({
  ...neueBibStunde({ titel, fach: 'Biologie', jahrgang: '7', format: '16:9', seiten: [seite('s1', [strich('a')])] }, am),
  ...mehr,
})

async function geraetWechseln() {
  await schliesseFuerTests()
  globalThis.indexedDB = new IDBFactory()
  expect(await entsperre(PW)).toBeNull()
}

const JsdomBlob = globalThis.Blob
beforeAll(() => {
  const ctx = new Proxy({}, { get: () => () => undefined, set: () => true })
  HTMLCanvasElement.prototype.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext']
  globalThis.Path2D = class {} as unknown as typeof Path2D
  HTMLElement.prototype.setPointerCapture = () => undefined
})
afterAll(() => {
  globalThis.Blob = JsdomBlob
})

describe('Bibliothek – Einträge', () => {
  it('prüft Einträge, wandelt Seiten über pruefeTafel, lehnt Neueres und Kaputtes ab', () => {
    const s = stunde('  Zelle  ')
    expect(pruefeBibStunde(zumSpeichern(s))).toEqual(s)
    expect(s.titel).toBe('Zelle')
    expect(pruefeBibStunde({ ...zumSpeichern(s), tafelVersion: TAFEL_VERSION + 1 })).toBeNull()
    expect(pruefeBibStunde({ ...zumSpeichern(s), version: 2 })).toBeNull()
    expect(pruefeBibStunde({ ...zumSpeichern(s), id: '../x' })).toBeNull()
    expect(pruefeBibStunde({ ...zumSpeichern(s), seiten: [] })).toBeNull()
    expect(pruefeBibStunde({ ...zumSpeichern(s), schema: 'anderes' })).toBeNull()
    expect(pruefeBibStunde({ ...zumSpeichern(s), titel: 'x'.repeat(500), fach: 7, format: 'riesig' })).toMatchObject({ fach: '', format: '16:9' })
    // Grabstein ohne Seiten
    expect(pruefeBibStunde(zumSpeichern(geloescht(s)))).toMatchObject({ geloescht: true, seiten: [] })
    expect(s.schema).toBe(BIB_SCHEMA)
  })

  it('neue Stunde ohne Vornamen an Zetteln; Bearbeiten und Löschen setzen einen neuen Zeitpunkt', () => {
    const z: Zettel = { art: 'zettel', id: 'z', x: 0, y: 0, b: 180, h: 180, text: 'Idee', groesse: 24, farbe: '#e68a00', autor: 'Mia' }
    const s = neueBibStunde({ titel: 'T', fach: '', jahrgang: '', format: 'a4-quer', seiten: [seite('s', [z])] }, '2026-12-01T00:00:00.000Z')
    expect(s.seiten[0].elemente[0]).not.toHaveProperty('autor')
    const b = bearbeitet(s, { titel: ' Neu ', fach: 'Bio', jahrgang: '8' }, '2026-12-02T00:00:00.000Z')
    expect(b).toMatchObject({ titel: 'Neu', fach: 'Bio', jahrgang: '8', geaendertAm: '2026-12-02T00:00:00.000Z' })
    expect(bearbeitet(s, { titel: ' ', fach: '', jahrgang: '' }).titel).toBe('T')
    expect(geloescht({ ...b, benutztAm: '2026-12-03T00:00:00.000Z' })).not.toHaveProperty('benutztAm')
  })

  it('ordnet nach zuletzt benutzt bzw. geändert, filtert nach Fach, Jahrgang und Suche', () => {
    const a = stunde('Zellorganellen', { fach: 'Biologie', jahrgang: '7' }, '2026-12-01T00:00:00.000Z')
    const b = stunde('Herz und Kreislauf', { fach: 'biologie', jahrgang: '9' }, '2026-12-05T00:00:00.000Z')
    const c = stunde('Ausdauer', { fach: 'Sport', jahrgang: 'Q1', benutztAm: '2026-12-09T00:00:00.000Z' }, '2026-11-01T00:00:00.000Z')
    const weg = geloescht(stunde('Alt'))
    const alle = [a, b, c, weg]
    expect(geordnet(alle).map((s) => s.titel)).toEqual(['Ausdauer', 'Herz und Kreislauf', 'Zellorganellen'])
    expect(gefiltert(alle, { fach: 'Biologie', jahrgang: '', suche: '' }).map((s) => s.titel)).toEqual(['Herz und Kreislauf', 'Zellorganellen'])
    expect(gefiltert(alle, { fach: 'Biologie', jahrgang: '7', suche: '' }).map((s) => s.titel)).toEqual(['Zellorganellen'])
    expect(gefiltert(alle, { fach: '', jahrgang: '', suche: 'herz kreis' }).map((s) => s.titel)).toEqual(['Herz und Kreislauf'])
    expect(gefiltert(alle, { fach: '', jahrgang: '', suche: 'alt' })).toEqual([])
    expect(filterwerte(alle, 'fach')).toEqual(['biologie', 'Sport'])
    expect(filterwerte(alle, 'jahrgang')).toEqual(['7', '9', 'Q1'])
    expect(bibZeile(a)).toBe('Biologie · Jg. 7 · 1 Seite · 1.12.2026')
  })

  it('Vorschlag aus der Klasse; Kennung auf dem Server passt zur Prüfung von lr_tafeln', () => {
    expect(vorschlagAusKlasse({ fach: 'Biologie', jahrgang: '', bezeichnung: '7b' })).toEqual({ fach: 'Biologie', jahrgang: '7' })
    expect(vorschlagAusKlasse({ fach: 'Sport', jahrgang: '12/13', bezeichnung: 'Q1' })).toEqual({ fach: 'Sport', jahrgang: '12/13' })
    expect(vorschlagAusKlasse({ fach: '', jahrgang: '', bezeichnung: 'q2 Bio' })).toEqual({ fach: '', jahrgang: 'Q2' })
    expect(vorschlagAusKlasse(null)).toEqual({ fach: '', jahrgang: '' })
    const id = stunde('x').id
    expect(serverKennung(id)).toMatch(/^(frei|k-[0-9a-z-]{4,64})$/) // Prüfung aus Migration 012
    expect(idAusKennung(serverKennung(id))).toBe(id)
    expect(idAusKennung('k-' + id)).toBeNull() // Tafel einer Klasse
    expect(idAusKennung('frei')).toBeNull()
  })
})

describe('Bibliothek – Abgleich zwischen Geräten', () => {
  beforeAll(() => {
    globalThis.Blob = NodeBlob as unknown as typeof Blob
  })
  afterAll(() => {
    globalThis.Blob = JsdomBlob
  })
  beforeEach(async () => {
    server.aktiv = true
    server.tresore.clear()
    server.tafeln.clear()
    server.dateien.clear()
    await schliesseFuerTests()
    globalThis.indexedDB = new IDBFactory()
    expect(await entsperre(PW, { neu: true })).toBeNull()
  })

  it('ohne Anmeldung nur auf dem Gerät', async () => {
    server.aktiv = false
    await legeInBibliothek(stunde('Zelle'))
    expect(await gleicheBibliothekAb()).toEqual({ art: 'nur-hier' })
    expect(await ladeBibliothek()).toHaveLength(1)
  })

  it('lädt verschlüsselt hoch, mit Bildern; ein anderes Gerät bekommt die Stunde, benutztAm bleibt je Gerät', async () => {
    await legeDateiAb('aa11bb22', new Blob([PNG], { type: 'image/png' }))
    const s = { ...stunde('Geheime Zellbiologie'), seiten: [seite('s1', [bild('b', 'aa11bb22')])] }
    await legeInBibliothek(s)
    await merkeBenutzt(s.id, '2026-12-11T00:00:00.000Z')
    expect(await gleicheBibliothekAb()).toEqual({ art: 'ueberall', geaendert: false })
    const z = server.tafeln.get(serverKennung(s.id))!
    expect(z.rev).toBe(1)
    expect(atob(z.daten)).not.toMatch(/Geheime|Zell|benutzt/)
    expect(server.dateien.has('aa11bb22')).toBe(true)
    // nichts geändert: kein neuer Stand
    expect(await gleicheBibliothekAb()).toEqual({ art: 'ueberall', geaendert: false })
    expect(server.tafeln.get(serverKennung(s.id))!.rev).toBe(1)

    await geraetWechseln()
    expect(await gleicheBibliothekAb()).toEqual({ art: 'ueberall', geaendert: true })
    const dort = await ladeBibliothek()
    expect(dort).toHaveLength(1)
    expect(dort[0]).toMatchObject({ id: s.id, titel: 'Geheime Zellbiologie' })
    expect(dort[0].benutztAm).toBeUndefined()
  }, 30_000)

  it('Bearbeiten und Löschen kommen auf dem anderen Gerät an; Gelöschtes kommt nicht zurück', async () => {
    const s = stunde('Zelle')
    await legeInBibliothek(s)
    await gleicheBibliothekAb()
    // „Gerät B“ teilt sich den Server, nicht den Gerätespeicher
    await geraetWechseln()
    await gleicheBibliothekAb()
    await bearbeiteBibStunde(s.id, { titel: 'Zelle – neu', fach: 'Bio', jahrgang: '7' })
    await gleicheBibliothekAb()
    expect(server.tafeln.get(serverKennung(s.id))!.rev).toBe(2)
    await loescheBibStunde(s.id)
    await gleicheBibliothekAb()
    expect(server.tafeln.get(serverKennung(s.id))!.rev).toBe(3) // Grabstein
    // ein drittes Gerät sieht nichts mehr – und lädt nichts wieder hoch
    await geraetWechseln()
    expect(await gleicheBibliothekAb()).toMatchObject({ art: 'ueberall' })
    expect(geordnet(await ladeBibliothek())).toEqual([])
    expect(await gleicheBibliothekAb()).toEqual({ art: 'ueberall', geaendert: false })
    expect(server.tafeln.get(serverKennung(s.id))!.rev).toBe(3)
  }, 30_000)

  it('hier und dort geändert: die zuletzt geänderte Fassung gilt', async () => {
    const s = stunde('Start')
    await legeInBibliothek(s)
    await gleicheBibliothekAb()
    // auf dem Server liegt eine neuere Fassung von einem anderen Gerät
    const key = await (await import('../speicher/abgleich.ts')).tafelSchluessel()!
    const dort = bearbeitet(s, { titel: 'Von dort', fach: '', jahrgang: '' }, '2030-01-01T00:00:00.000Z')
    const { iv, daten } = await packeBib(key, dort)
    server.tafeln.set(serverKennung(s.id), { rev: 2, iv, daten })
    // hier älter geändert
    await vorgang('einstellungen', 'readwrite', (l) => l.put(zumSpeichern(bearbeitet(s, { titel: 'Von hier', fach: '', jahrgang: '' }, '2029-01-01T00:00:00.000Z')), 'stunde:' + s.id))
    expect(await gleicheBibliothekAb()).toEqual({ art: 'ueberall', geaendert: true })
    expect((await ladeBibliothek())[0].titel).toBe('Von dort')
  }, 30_000)

  it('Aufräumen auf dem Server behält die Bilder der Bibliothek', async () => {
    await legeDateiAb('aa11bb22', new Blob([PNG], { type: 'image/png' }))
    await legeInBibliothek({ ...stunde('Mit Bild'), seiten: [seite('s1', [bild('b', 'aa11bb22')])] })
    await gleicheBibliothekAb()
    server.dateien.set('cc33dd44', { daten: new Blob([PNG]), erstellt: '2020-01-01T00:00:00.000Z' })
    server.dateien.get('aa11bb22')!.erstellt = '2020-01-01T00:00:00.000Z'
    await geraetWechseln() // auf diesem Gerät liegt die Bibliothek (noch) nicht
    expect(await raeumeServerAuf(Date.parse('2026-12-12T00:00:00Z'))).toBe(1)
    expect([...server.dateien.keys()]).toEqual(['aa11bb22'])
  }, 30_000)
})

const bereit = () => screen.findByText(/Auf diesem Gerät gespeichert|Auf allen Geräten|Nur auf diesem Gerät/)
const knopf = (name: string) => screen.getByRole('button', { name })

describe('Bibliothek – in der Tafel', () => {
  beforeEach(async () => {
    vergissStift()
    server.aktiv = false // ohne Server: alles bleibt auf dem Gerät
    await schliesseFuerTests()
    globalThis.indexedDB = new IDBFactory()
  })

  it('„Als Stunde speichern …“ → „In die Bibliothek“; „Bibliothek …“ zeigt sie, „Einfügen“ fügt die Seiten ein, Rückgängig nimmt sie zurück', async () => {
    const nutzer = userEvent.setup()
    await speichereTafel({ ...neuesTafelbild('Zelle'), seiten: [seite('s1', [strich('a')]), seite('s2', [strich('b')])] })
    render(<Tafel />)
    await bereit()
    await nutzer.click(knopf('Datei'))
    await nutzer.click(screen.getByRole('menuitem', { name: /Als Stunde speichern/ }))
    const feld = screen.getByRole('dialog', { name: 'Als Stunde speichern' })
    await nutzer.type(within(feld).getByLabelText('Fach'), 'Biologie')
    await nutzer.type(within(feld).getByLabelText('Jahrgang'), '7')
    await nutzer.click(within(feld).getByRole('button', { name: 'In die Bibliothek' }))
    expect(await screen.findByText('„Zelle“ (2 Seiten) liegt in der Bibliothek.')).toBeInTheDocument()
    expect((await ladeBibliothek())[0]).toMatchObject({ titel: 'Zelle', fach: 'Biologie', jahrgang: '7' })

    await nutzer.click(knopf('Datei'))
    await nutzer.click(screen.getByRole('menuitem', { name: /^Bibliothek/ }))
    const bib = await screen.findByRole('dialog', { name: 'Bibliothek' })
    expect(await within(bib).findByText('Nur auf diesem Gerät – mit Anmeldung auf allen Geräten')).toBeInTheDocument()
    expect(within(bib).getByText('Zelle')).toBeInTheDocument()
    expect(within(bib).getByText(/Biologie · Jg. 7 · 2 Seiten/)).toBeInTheDocument()
    await nutzer.click(within(bib).getByRole('button', { name: '„Zelle“ einfügen' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByText('„Zelle“: 2 Seiten eingefügt.')).toBeInTheDocument()
    expect(screen.getByText('Seite 2 von 4')).toBeInTheDocument()
    await waitFor(async () => expect((await ladeBibliothek())[0].benutztAm).toBeDefined())
    await nutzer.click(knopf('Rückgängig'))
    await waitFor(async () => expect((await ladeLetzteTafel())!.seiten.map((s) => s.id)).toEqual(['s1', 's2']))
  })

  it('Suche und Filter, Bearbeiten, Löschen mit Bestätigung; Bilder der Bibliothek werden nicht weggeräumt', async () => {
    const nutzer = userEvent.setup()
    await legeDateiAb('aa11bb22', new Blob([PNG], { type: 'image/png' }))
    await legeInBibliothek({ ...stunde('Zellorganellen', { fach: 'Biologie', jahrgang: '7' }), seiten: [seite('x', [bild('b', 'aa11bb22')])] })
    await legeInBibliothek(stunde('Ausdauer', { fach: 'Sport', jahrgang: '9' }, '2026-12-11T00:00:00.000Z'))
    render(<Tafel />)
    await bereit()
    await waitFor(async () => expect(await ladeDateiEintrag('aa11bb22')).not.toBeNull()) // Aufräumen beim Öffnen lässt es liegen
    await nutzer.click(knopf('Datei'))
    await nutzer.click(screen.getByRole('menuitem', { name: /^Bibliothek/ }))
    const bib = await screen.findByRole('dialog', { name: 'Bibliothek' })
    const liste = within(bib).getByRole('list', { name: 'Stunden' })
    expect(within(liste).getAllByRole('listitem').map((li) => li.querySelector('strong')!.textContent)).toEqual(['Ausdauer', 'Zellorganellen'])
    await nutzer.selectOptions(within(bib).getByLabelText('Fach'), 'Sport')
    expect(within(liste).getAllByRole('listitem')).toHaveLength(1)
    await nutzer.selectOptions(within(bib).getByLabelText('Fach'), '')
    await nutzer.type(within(bib).getByLabelText('Stunden suchen'), 'zell')
    expect(within(liste).getAllByRole('listitem')).toHaveLength(1)
    await nutzer.clear(within(bib).getByLabelText('Stunden suchen'))

    await nutzer.click(within(bib).getByRole('button', { name: '„Ausdauer“ bearbeiten' }))
    const titel = within(bib).getByLabelText('Titel')
    await nutzer.clear(titel)
    await nutzer.type(titel, 'Ausdauer-Lauf')
    await nutzer.click(within(bib).getByRole('button', { name: 'Übernehmen' }))
    expect(await within(bib).findByText('Ausdauer-Lauf')).toBeInTheDocument()

    await nutzer.click(within(bib).getByRole('button', { name: '„Ausdauer-Lauf“ löschen' }))
    expect(within(bib).getByText('Ausdauer-Lauf')).toBeInTheDocument() // erst nach der Bestätigung
    await nutzer.click(within(bib).getByRole('button', { name: '„Ausdauer-Lauf“ wirklich löschen' }))
    await waitFor(() => expect(within(bib).queryByText('Ausdauer-Lauf')).not.toBeInTheDocument())
    expect(geordnet(await ladeBibliothek()).map((s) => s.titel)).toEqual(['Zellorganellen'])
    await nutzer.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('leere Bibliothek mit Hinweis', async () => {
    const nutzer = userEvent.setup()
    render(<Tafel />)
    await bereit()
    await nutzer.click(knopf('Datei'))
    await nutzer.click(screen.getByRole('menuitem', { name: /^Bibliothek/ }))
    expect(await screen.findByText(/Noch keine Stunden/)).toBeInTheDocument()
    await nutzer.click(screen.getByRole('button', { name: 'Fertig' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    void neueSeite
  })
})
