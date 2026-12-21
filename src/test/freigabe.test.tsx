import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { neueConceptMap, verbindeBefehl } from '../kern/conceptmap.ts'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../App.tsx'
import { namenAusText, neueKlasse, type Klasse } from '../kern/klassen.ts'
import { neueSeite, type Bild, type Seite, type Strich, type Text } from '../kern/modell.ts'
import { pruefeFreigabeMerk, platzZeilen, sitzungsSchluessel, verschluesseleAbgabe, verschluesseleGruppenAbgabe, verschluesseleBild, oeffneBild, oeffneSitzung, VORLAGE_PLATZ, MAX_BILD_BYTES, type Sitzungsdaten } from '../kern/sitzung.ts'
import { gemerkteFreigabe } from '../speicher/freigabe.ts'
import { schuelerZettel, zettelSeite } from '../kern/sammeln.ts'
import { stimmSeite, type Option } from '../kern/abstimmen.ts'
import { bytesVon } from '../speicher/dateien.ts'
import { Freigabefenster } from '../schueler/Freigabefenster.tsx'
import { speichereKlasse } from '../speicher/datenbank.ts'
import { vergissStift } from '../tafel/Zeichenflaeche.tsx'

// ---------- nachgemachter Server ----------
type Zeile = { stand: number; belegt: boolean; iv: string | null; daten: string | null; geaendert_am: string }
const store: { sitzung: { code: string; beginn: string; ende: string; iv: string; daten: string } | null; abgaben: Map<string, Zeile>; bilder: Map<string, { iv: string; daten: string }>; vorlage: Map<string, { iv: string; daten: string }>; vorlageFehler: boolean; angemeldet: boolean } = { sitzung: null, abgaben: new Map(), bilder: new Map(), vorlage: new Map(), vorlageFehler: false, angemeldet: true }
// Die Testumgebung gibt in IndexedDB gespeicherte Blobs nicht als Blob zurück: Dateien liegen hier in einer Map
const dateien = vi.hoisted(() => new Map<string, Blob>())
vi.mock('../speicher/dateien.ts', async (original) => ({
  ...(await original<typeof import('../speicher/dateien.ts')>()),
  legeDateiAb: async (id: string, daten: Blob) => void dateien.set(id, daten),
  ladeDatei: async (id: string) => dateien.get(id) ?? null,
  ladeDateiEintrag: async (id: string) => (dateien.has(id) ? { id, typ: 'image/jpeg', daten: dateien.get(id)! } : null),
}))
// zu große Bilder verkleinert im echten Browser `tafel/bilder.ts`; hier ein Ersatz, der die Aufrufe zählt
const verkleinert = vi.hoisted(() => ({ aufrufe: 0 }))
vi.mock('../tafel/bilder.ts', async (original) => ({
  ...(await original<typeof import('../tafel/bilder.ts')>()),
  verkleinereFuerFreigabe: async () => (verkleinert.aufrufe++, new Blob([new Uint8Array([0xff, 0xd8, 1, 2])], { type: 'image/jpeg' })),
}))
const lege = vi.fn()
const setzeEnde = vi.fn()
const loesche = vi.fn()
const frei = vi.fn()
const pausen = vi.fn()
const pausenStand = vi.hoisted(() => ({ pause: false, fehlt: false }))
const materialStand = vi.hoisted(() => ({ material: [] as unknown[], fehlt: false, gesetzt: [] as unknown[][] }))
const KF_ID = '0f1e2d3c-4b5a-4968-8776-655443322110'
const funkStand = vi.hoisted(() => ({ pin: null as string | null, gesetzt: [] as (string | null)[], gestartet: [] as string[], laufend: [] as unknown[] }))
const QZ_SPIEL = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const QZ_QUIZ = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d'
const quizStand = vi.hoisted(() => ({ pin: null as string | null, gesetzt: [] as (string | null)[], gestartet: [] as unknown[][], laufend: [] as unknown[], fehlt: false }))
vi.mock('../speicher/lernangebote.ts', () => ({
  ladeLernangebote: async () => ({
    angebote: [
      { ordner: 'blut', titel: 'Blut und Kreislauf', fach: 'bio', stufen: ['10'], text: 'Herz und Gefäße' },
      { ordner: 'zellatmung', titel: 'Zellatmung', fach: 'bio', stufen: ['sek2'] },
      { ordner: 'aufwaermen', titel: 'Aufwärmen', fach: 'sport', stufen: [] },
    ],
    faecher: [{ id: 'bio', name: 'Biologie' }, { id: 'sport', name: 'Sport' }],
    stufen: [{ id: '10', name: 'Klasse 10' }, { id: 'sek2', name: 'Klasse 12/13' }],
  }),
}))
vi.mock('../speicher/server.ts', async (original) => ({
  ...(await original<typeof import('../speicher/server.ts')>()),
  serverVorhanden: () => true,
  istAngemeldet: async () => store.angemeldet,
  legeSitzungAn: async (code: string, ende: string, iv: string, daten: string, plaetze: string[]) => {
    lege(code, ende, iv, daten, plaetze)
    store.sitzung = { code, beginn: new Date().toISOString(), ende, iv, daten }
    store.abgaben = new Map(plaetze.map((p) => [p, { stand: 0, belegt: false, iv: null, daten: null, geaendert_am: new Date().toISOString() }]))
  },
  ladeSitzungZeile: async (code: string) => (store.sitzung?.code === code ? { ...store.sitzung, loeschen_am: store.sitzung.ende } : null),
  ladeAbgabeStaende: async () => [...store.abgaben].map(([platz, z]) => ({ platz, belegt: z.belegt, stand: z.stand, geaendert_am: z.geaendert_am })),
  ladeAbgabeZeile: async (_c: string, platz: string) => store.abgaben.get(platz) ?? null,
  ladeBildZeile: async (_c: string, platz: string, bild: string) => {
    const z = store.bilder.get(`${platz}/${bild}`)
    return z ? { bild, ...z } : null
  },
  vorlageBildSpeichern: async (_c: string, bild: string, iv: string, daten: string) => {
    if (store.vorlageFehler) throw new Error('QUIZZO: Das Aufgabenblatt hat zu viele Bilder.')
    store.vorlage.set(bild, { iv, daten })
  },
  vorlageBildLaden: async (_c: string, bild: string) => {
    const z = store.vorlage.get(bild)
    return z ? { bild, ...z } : null
  },
  setzeSitzungEnde: async (code: string, ende: string) => {
    setzeEnde(code, ende)
    if (store.sitzung) store.sitzung.ende = ende
  },
  setzePause: async (code: string, pause: boolean) => {
    if (pausenStand.fehlt) throw { message: 'Could not find the function public.lr_sitzung_pause(p_code, p_pause) in the schema cache' }
    pausen(code, pause)
    pausenStand.pause = pause
  },
  mitmachenStand: async () => {
    if (pausenStand.fehlt) throw new Error('fehlt')
    return { ende: store.sitzung?.ende ?? '', pause: pausenStand.pause, plaetze: [], material: materialStand.material, klassenfunk: funkStand.pin, quizzo: quizStand.pin }
  },
  setzeQuizzo: async (_code: string, pin: string | null) => {
    if (quizStand.fehlt) throw { message: 'Could not find the function public.lr_sitzung_quizzo(p_code, p_pin) in the schema cache' }
    quizStand.gesetzt.push(pin)
    quizStand.pin = pin
  },
  ladeQuizze: async () => [{ id: QZ_QUIZ, titel: 'Zellorganellen', ordner: 'Bio', zuletzt_benutzt: null, geaendert_am: null }],
  ladeQuizzoSpiele: async () => quizStand.laufend,
  merkeQuizBenutzt: async () => undefined,
  starteQuizzo: async (...a: unknown[]) => {
    quizStand.gestartet.push(a)
    quizStand.laufend = [{ id: QZ_SPIEL, pin: '246810', status: 'lobby', quizze: { titel: 'Zellorganellen' } }]
    return { id: QZ_SPIEL, pin: '246810' }
  },
  setzeKlassenfunk: async (_code: string, pin: string | null) => {
    funkStand.gesetzt.push(pin)
    funkStand.pin = pin
  },
  ladeKlassenfunkPraesentationen: async () => [{ id: KF_ID.replace('0f', 'aa'), titel: 'Einstieg Zelle' }],
  ladeKlassenfunkSitzungen: async () => funkStand.laufend,
  starteKlassenfunk: async (id: string) => {
    funkStand.gestartet.push(id)
    funkStand.laufend = [{ id: KF_ID, titel: 'Einstieg Zelle', pin: '654321' }]
    return { id: KF_ID, pin: '654321' }
  },
  setzeMaterial: async (_code: string, material: unknown[]) => {
    if (materialStand.fehlt) throw { message: 'Could not find the function public.lr_sitzung_material(p_code, p_material) in the schema cache' }
    materialStand.gesetzt.push(material)
    materialStand.material = material
  },
  gibPlatzFrei: async (_c: string, platz: string) => {
    frei(platz)
    const z = store.abgaben.get(platz)
    if (z) z.belegt = false
  },
  loescheSitzung: async (code: string) => {
    loesche(code)
    store.sitzung = null
    store.abgaben = new Map()
  },
}))

beforeAll(() => {
  const ctx = new Proxy({}, { get: () => () => undefined, set: () => true })
  HTMLCanvasElement.prototype.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext']
  globalThis.Path2D = class {} as unknown as typeof Path2D
  HTMLElement.prototype.setPointerCapture = () => undefined
})

const strich = (id: string): Strich => ({ art: 'strich', id, werkzeug: 'stift', farbe: '#0b1f4d', staerke: 6, druckEcht: false, punkte: [[0, 0, 0.5], [50, 10, 0.5]] })
const klasse = (namen = 'Adler, Anna\nBerg, Ben\nChen, Clara'): Klasse => ({ ...neueKlasse({ bezeichnung: '10G1', fach: '', jahrgang: '' }), schueler: namenAusText(namen) })
const gezeigteSeite: Seite = neueSeite([strich('v1')])

/** Ein Schüler (Gerät) belegt einen Platz und schreibt – direkt in den nachgemachten Server */
async function schuelerSchreibt(klasseId: string, platzNr: number, seite: Seite, stand = 5, meldung?: 'fertig' | 'hilfe') {
  const merk = gemerkteFreigabe(klasseId)!
  const key = await sitzungsSchluessel(merk.schluessel)
  const daten = (await oeffneSitzung(key, { iv: store.sitzung!.iv, daten: store.sitzung!.daten })) as Sitzungsdaten
  const platz = daten.plaetze[platzNr].platz
  const box = await verschluesseleAbgabe(key, platz, seite, stand, meldung)
  store.abgaben.set(platz, { stand, belegt: true, iv: box.iv, daten: box.daten, geaendert_am: new Date().toISOString() })
  return daten.plaetze[platzNr]
}

const zeige = (k: Klasse, mehr: Partial<React.ComponentProps<typeof Freigabefenster>> = {}) => {
  const beiUebernehmen = vi.fn()
  const beiSchliessen = vi.fn()
  render(<Freigabefenster klasse={k} seite={gezeigteSeite} beiUebernehmen={beiUebernehmen} beiSchliessen={beiSchliessen} abrufMs={40} {...mehr} />)
  return { beiUebernehmen, beiSchliessen }
}

beforeEach(() => {
  vergissStift()
  store.sitzung = null
  store.abgaben = new Map()
  store.bilder = new Map()
  store.vorlage = new Map()
  store.vorlageFehler = false
  dateien.clear()
  store.angemeldet = true
  lege.mockReset()
  setzeEnde.mockReset()
  loesche.mockReset()
  frei.mockReset()
  pausen.mockReset()
  pausenStand.pause = false
  pausenStand.fehlt = false
  materialStand.material = []
  materialStand.fehlt = false
  materialStand.gesetzt = []
  funkStand.pin = null
  funkStand.gesetzt = []
  funkStand.gestartet = []
  funkStand.laufend = []
  quizStand.pin = null
  quizStand.gesetzt = []
  quizStand.gestartet = []
  quizStand.laufend = []
  quizStand.fehlt = false
  window.localStorage.clear()
})

describe('Freigabe – Logik', () => {
  it('ordnet jedem Platz einen Stand zu: frei, angemeldet, schreibt gerade, hat geschrieben', () => {
    const plaetze = [
      { platz: 'a', vorname: 'Anna', nachname: 'Adler' },
      { platz: 'b', vorname: 'Ben', nachname: 'Berg' },
      { platz: 'c', vorname: 'Clara', nachname: 'Chen' },
      { platz: 'd', vorname: 'David', nachname: 'Dorn' },
    ]
    const jetzt = new Date('2026-11-21T09:00:00Z')
    const z = platzZeilen(
      plaetze,
      [
        { platz: 'a', belegt: false, stand: 0, geaendert_am: jetzt.toISOString() },
        { platz: 'b', belegt: true, stand: 0, geaendert_am: jetzt.toISOString() },
        { platz: 'c', belegt: true, stand: 4, geaendert_am: '2026-11-21T08:59:30Z' },
        { platz: 'd', belegt: true, stand: 9, geaendert_am: '2026-11-21T08:50:00Z' },
      ],
      jetzt,
    )
    expect(z.map((x) => x.status)).toEqual(['frei', 'angemeldet', 'schreibt', 'hat-geschrieben'])
    expect(z[0].name).toBe('Anna Adler')
    // fehlende Zeile = frei
    expect(platzZeilen(plaetze, [], jetzt).every((x) => x.status === 'frei')).toBe(true)
  })

  it('prüft die gemerkte Freigabe', () => {
    expect(pruefeFreigabeMerk({ code: 'c'.repeat(22), schluessel: 'k'.repeat(43) })).toEqual({ code: 'c'.repeat(22), schluessel: 'k'.repeat(43) })
    expect(pruefeFreigabeMerk({ code: 'kurz', schluessel: 'k'.repeat(43) })).toBeNull()
    expect(pruefeFreigabeMerk(null)).toBeNull()
  })
})

describe('Freigabefenster', () => {
  it('verlangt eine Anmeldung', async () => {
    store.angemeldet = false
    zeige(klasse())
    expect(await screen.findByText(/musst du angemeldet sein/)).toBeInTheDocument()
  })

  it('sagt, wenn die Klasse noch keine Namen hat', async () => {
    zeige(klasse(''))
    expect(await screen.findByText(/noch keine Namen/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'QR-Code erzeugen' })).toBeNull()
  })

  it('legt die Freigabe verschlüsselt an und zeigt QR-Code, Zeit und Zahl der Schüler', async () => {
    const k = klasse()
    zeige(k)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: '45 Minuten' }))
    await nutzer.click(screen.getByRole('button', { name: 'QR-Code erzeugen' }))
    expect(await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })).toBeInTheDocument()
    expect(screen.getByText('0 von 3 dabei')).toBeInTheDocument()
    expect(screen.getByText(/noch 4\d:\d\d/)).toBeInTheDocument()
    const [code, ende, , daten, plaetze] = lege.mock.calls[0]
    expect(daten).not.toContain('Adler')
    expect(plaetze).toHaveLength(5) // 3 Namen + 2 Gäste (Standard)
    expect(new Date(ende).getTime() - Date.now()).toBeGreaterThan(44 * 60_000)
    const merk = gemerkteFreigabe(k.id)
    expect(merk?.code).toBe(code)
  })

  it('schickt die gezeigte Seite nur auf Wunsch als Aufgabenblatt mit', async () => {
    const k = klasse()
    zeige(k)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByLabelText('Die gezeigte Seite als Aufgabenblatt mitschicken'))
    await nutzer.click(screen.getByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    const merk = gemerkteFreigabe(k.id)!
    const daten = (await oeffneSitzung(await sitzungsSchluessel(merk.schluessel), { iv: lege.mock.calls[0][2], daten: lege.mock.calls[0][3] }))!
    expect(daten.vorlage?.elemente).toHaveLength(1)
  })

  it('schickt eine Concept Map von selbst als Aufgabenblatt mit; ohne Häkchen ein Hinweis', async () => {
    const k = klasse()
    const m = neueConceptMap('Leitfrage', ['Licht', 'Glucose'], [400, 300])
    zeige(k, { seite: neueSeite(m.elemente) })
    const nutzer = userEvent.setup()
    const haken = await screen.findByLabelText('Die gezeigte Seite als Aufgabenblatt mitschicken')
    expect(haken).toBeChecked()
    await nutzer.click(haken)
    expect(screen.getByText(/Ohne Häkchen bekommen die Schüler ein leeres Blatt/)).toBeInTheDocument()
    await nutzer.click(haken)
    await nutzer.click(screen.getByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    const merk = gemerkteFreigabe(k.id)!
    const daten = (await oeffneSitzung(await sitzungsSchluessel(merk.schluessel), { iv: lege.mock.calls[0][2], daten: lege.mock.calls[0][3] }))!
    expect(daten.vorlage?.elemente).toHaveLength(3)
  })

  it('zeigt die Seite eines Schülers, lässt auswählen und gibt sie mit Namen zum Kopieren frei', async () => {
    const k = klasse()
    const { beiUebernehmen } = zeige(k)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    await schuelerSchreibt(k.id, 0, neueSeite([strich('s1'), strich('s2')]))
    const wahl = await screen.findByRole('checkbox', { name: 'Anna Adler auswählen' })
    await waitFor(() => expect(wahl).toBeEnabled())
    expect(screen.getByText('1 von 3 dabei')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Ben Berg auswählen' })).toBeDisabled()
    await nutzer.click(wahl)
    await nutzer.click(screen.getByRole('button', { name: /Auf die Klassentafel kopieren \(1\)/ }))
    expect(beiUebernehmen).toHaveBeenCalledTimes(1)
    const [seiten] = beiUebernehmen.mock.calls[0] as [Seite[]]
    expect(seiten).toHaveLength(1)
    expect(seiten[0].elemente).toHaveLength(3)
    const beschriftung = seiten[0].elemente.at(-1) as Text
    expect(beschriftung.text).toMatch(/^Anna Adler, \d\d\.\d\d\.\d{4}$/)
    expect(await screen.findByText(/1 Seite auf die Klassentafel kopiert/)).toBeInTheDocument()
  })

  it('zeigt an der Kachel, wie weit eine Concept Map ist (K3)', async () => {
    const k = klasse()
    zeige(k)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    const m = neueConceptMap('Leitfrage', ['Licht', 'Glucose', 'Wasser'], [400, 300])
    const pfeil = verbindeBefehl(m.elemente, m.begriffe[0].id, m.begriffe[1].id)!.verbinder
    await schuelerSchreibt(k.id, 0, neueSeite([...m.elemente, pfeil]))
    await schuelerSchreibt(k.id, 1, neueSeite([strich('s1')]))
    expect(await screen.findByText('2/3 verbunden · 1 ohne Wort')).toBeInTheDocument()
    expect(screen.getAllByText(/verbunden/)).toHaveLength(1) // nur bei der Concept Map
  })

  it('öffnet eine Seite groß', async () => {
    const k = klasse()
    zeige(k)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    await schuelerSchreibt(k.id, 1, neueSeite([strich('s1')]))
    await nutzer.click(await screen.findByRole('button', { name: 'Seite von Ben Berg groß ansehen' }))
    expect(screen.getByRole('dialog', { name: 'Seite von Ben Berg' })).toBeInTheDocument()
    await nutzer.click(screen.getByRole('button', { name: 'Zurück' }))
    expect(screen.queryByRole('dialog', { name: 'Seite von Ben Berg' })).toBeNull()
  })

  it('gibt einen belegten Namen wieder frei (Gerät gewechselt); die Seite bleibt', async () => {
    const k = klasse()
    zeige(k)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    // ohne belegte Namen gibt es nichts freizugeben
    expect(screen.queryByRole('button', { name: 'Namen freigeben' })).toBeNull()
    const anna = await schuelerSchreibt(k.id, 0, neueSeite([strich('s1')]))
    const wahl = await screen.findByRole('combobox', { name: 'Namen zum Freigeben wählen' })
    const knopf = screen.getByRole('button', { name: 'Namen freigeben' })
    expect(knopf).toBeDisabled()
    expect(within(wahl).getAllByRole('option').map((o) => o.textContent)).toEqual(['Name wählen …', 'Anna Adler'])
    await nutzer.selectOptions(wahl, anna.platz)
    await nutzer.click(knopf)
    await waitFor(() => expect(frei).toHaveBeenCalledWith(anna.platz))
    expect(await screen.findByText(/„Anna Adler“ ist wieder frei/)).toBeInTheDocument()
    // die Seite ist noch da und lässt sich weiter auswählen
    expect(store.abgaben.get(anna.platz)?.daten).not.toBeNull()
    expect(screen.getByRole('checkbox', { name: 'Anna Adler auswählen' })).toBeEnabled()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Namen freigeben' })).toBeNull())
  })

  it('zeigt „braucht Hilfe“ und „fertig“ an der Kachel und filtert die Übersicht', async () => {
    const k = klasse()
    zeige(k)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    await schuelerSchreibt(k.id, 0, neueSeite([strich('s1')]), 5, 'hilfe')
    await schuelerSchreibt(k.id, 1, neueSeite([strich('s2')]), 5, 'fertig')
    expect(await screen.findByText('braucht Hilfe')).toBeInTheDocument()
    expect(screen.getByText('fertig')).toBeInTheDocument()
    const filter = screen.getByRole('group', { name: 'Übersicht filtern' })
    expect(within(filter).getAllByRole('button').map((b) => b.textContent)).toEqual(['Alle (3)', 'Hilfe (1)', 'Fertig (1)', 'Noch nichts (1)'])
    const namen = () => screen.getAllByRole('checkbox', { name: /auswählen$/ }).map((c) => c.getAttribute('aria-label'))
    await nutzer.click(within(filter).getByRole('button', { name: 'Hilfe (1)' }))
    expect(namen()).toEqual(['Anna Adler auswählen'])
    await nutzer.click(within(filter).getByRole('button', { name: 'Noch nichts (1)' }))
    expect(namen()).toEqual(['Clara Chen auswählen'])
    await nutzer.click(within(filter).getByRole('button', { name: 'Fertig (1)' }))
    expect(namen()).toEqual(['Ben Berg auswählen'])
    await nutzer.click(within(filter).getByRole('button', { name: 'Alle (3)' }))
    expect(namen()).toHaveLength(3)
    // nimmt der Schüler die Meldung zurück, verschwindet sie
    await schuelerSchreibt(k.id, 0, neueSeite([strich('s1')]), 6)
    await waitFor(() => expect(screen.queryByText('braucht Hilfe')).toBeNull())
  })

  it('schaltet „Alle Augen nach vorn“ ein und aus', async () => {
    const k = klasse()
    zeige(k)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    await nutzer.click(screen.getByRole('button', { name: 'Alle Augen nach vorn' }))
    await waitFor(() => expect(pausen).toHaveBeenCalledWith(store.sitzung!.code, true))
    const weiter = await screen.findByRole('button', { name: 'Weiterschreiben lassen' })
    expect(weiter).toHaveAttribute('aria-pressed', 'true')
    await nutzer.click(weiter)
    await waitFor(() => expect(pausen).toHaveBeenLastCalledWith(store.sitzung!.code, false))
    expect(await screen.findByRole('button', { name: 'Alle Augen nach vorn' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('sagt, wenn für die Pause die Migration 022 fehlt', async () => {
    pausenStand.fehlt = true
    const k = klasse()
    zeige(k)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    await nutzer.click(screen.getByRole('button', { name: 'Alle Augen nach vorn' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Migration 022/)
  })

  it('gibt Material frei (Filter nach Jahrgang der Klasse) und nimmt es zurück', async () => {
    const k = klasse()
    zeige(k)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    await nutzer.click(screen.getByRole('button', { name: 'Material freigeben' }))
    const liste = await screen.findByRole('list', { name: 'Lernangebote' })
    // Klasse „10G1“ → Jahrgang 10: Blut (10) und Aufwärmen (alle Jahrgänge), nicht Zellatmung
    expect(screen.getByRole('combobox', { name: 'Jahrgang' })).toHaveValue('10')
    expect(within(liste).getByText('Blut und Kreislauf')).toBeInTheDocument()
    expect(within(liste).queryByText('Zellatmung')).toBeNull()
    expect(screen.queryByRole('combobox', { name: 'Empfänger' })).toBeNull()
    await nutzer.selectOptions(screen.getByRole('combobox', { name: 'Fach' }), 'bio')
    expect(within(liste).queryByText('Aufwärmen')).toBeNull()
    await nutzer.click(within(liste).getByRole('button', { name: 'Blut und Kreislauf freigeben' }))
    await waitFor(() => expect(materialStand.gesetzt).toEqual([[{ ordner: 'blut' }]]))
    const frei = await screen.findByRole('list', { name: 'Freigegebenes Material' })
    expect(within(frei).getByText('Blut und Kreislauf')).toBeInTheDocument()
    expect(within(frei).getByText(/für alle/)).toBeInTheDocument()
    expect(within(liste).getByRole('button', { name: 'Blut und Kreislauf freigeben' })).toBeDisabled()
    await nutzer.click(within(frei).getByRole('button', { name: 'Zurücknehmen' }))
    await waitFor(() => expect(materialStand.gesetzt.at(-1)).toEqual([]))
    await waitFor(() => expect(screen.queryByRole('list', { name: 'Freigegebenes Material' })).toBeNull())
  })

  it('zeigt freigegebenes Material nach dem Neuladen wieder', async () => {
    const k = klasse()
    zeige(k)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    cleanup()
    materialStand.material = [{ ordner: 'zellatmung' }, { ordner: 'https://boese.example' }]
    zeige(k)
    const frei = await screen.findByRole('list', { name: 'Freigegebenes Material' })
    expect(await within(frei).findByText('Zellatmung')).toBeInTheDocument()
    expect(within(frei).getAllByRole('listitem')).toHaveLength(1)
  })

  it('sagt, wenn für Material die Migration 023 fehlt', async () => {
    materialStand.fehlt = true
    const k = klasse()
    zeige(k)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    await nutzer.click(screen.getByRole('button', { name: 'Material freigeben' }))
    const liste = await screen.findByRole('list', { name: 'Lernangebote' })
    await nutzer.click(within(liste).getByRole('button', { name: 'Aufwärmen freigeben' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Migration 023/)
  })

  it('startet einen Klassenfunk im neuen Tab und gibt die PIN an die Schüler; ausblenden nimmt sie weg', async () => {
    const tab = { location: { href: '' }, close: vi.fn() }
    const oeffne = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
    try {
      const k = klasse()
      zeige(k)
      const nutzer = userEvent.setup()
      await nutzer.click(await screen.findByRole('button', { name: 'QR-Code erzeugen' }))
      await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
      await nutzer.click(screen.getByRole('button', { name: 'Klassenfunk starten' }))
      await nutzer.click(await screen.findByRole('button', { name: '„Einstieg Zelle“ starten' }))
      await waitFor(() => expect(funkStand.gesetzt).toEqual(['654321']))
      expect(oeffne).toHaveBeenCalledWith('', '_blank')
      expect(tab.location.href).toBe(`/Klassenfunk/#/leiten/sitzung/${KF_ID}?tafel=${k.id}`) // Rückweg zur Klassentafel
      expect(funkStand.gestartet).toEqual([KF_ID.replace('0f', 'aa')])
      const bereich = screen.getByRole('region', { name: 'Klassenfunk' })
      expect(await within(bereich).findByText(/PIN 654321/)).toBeInTheDocument()
      expect(within(bereich).getByRole('button', { name: 'Am Beamer öffnen' })).toBeInTheDocument()
      await nutzer.click(within(bereich).getByRole('button', { name: 'Für Schüler ausblenden' }))
      await waitFor(() => expect(funkStand.gesetzt.at(-1)).toBeNull())
      expect(await within(bereich).findByRole('button', { name: 'Klassenfunk starten' })).toBeInTheDocument()
    } finally {
      oeffne.mockRestore()
    }
  })

  it('holt Schüler zu einem schon laufenden Klassenfunk; nach dem Neuladen ist die PIN wieder da', async () => {
    funkStand.laufend = [{ id: KF_ID, titel: 'Wortwolke Blut', pin: '111222' }]
    const k = klasse()
    zeige(k)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    await nutzer.click(screen.getByRole('button', { name: 'Klassenfunk starten' }))
    await nutzer.click(await screen.findByRole('button', { name: 'Schüler zu „Wortwolke Blut“ holen' }))
    await waitFor(() => expect(funkStand.gesetzt).toEqual(['111222']))
    cleanup()
    zeige(k)
    expect(await within(await screen.findByRole('region', { name: 'Klassenfunk' })).findByText(/„Wortwolke Blut“ · PIN 111222/)).toBeInTheDocument()
  })

  it('startet ein Quiz im neuen Tab und gibt die Spiel-PIN an die Schüler; ausblenden nimmt sie weg', async () => {
    const tab = { location: { href: '' }, close: vi.fn() }
    const oeffne = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
    try {
      const k = klasse()
      zeige(k)
      const nutzer = userEvent.setup()
      await nutzer.click(await screen.findByRole('button', { name: 'QR-Code erzeugen' }))
      await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
      const bereich = screen.getByRole('region', { name: 'Quizzo' })
      await nutzer.click(within(bereich).getByRole('button', { name: 'Quiz starten' }))
      await nutzer.click(await within(bereich).findByRole('button', { name: '„Zellorganellen“ starten' }))
      await waitFor(() => expect(quizStand.gesetzt).toEqual(['246810']))
      expect(quizStand.gestartet).toEqual([[QZ_QUIZ, 'klassisch', null]])
      expect(tab.location.href).toBe(`/Quizzo/#/leiten/spiel/${QZ_SPIEL}?tafel=${k.id}`) // Rückweg zur Klassentafel
      expect(await within(bereich).findByText(/„Zellorganellen“ · PIN 246810/)).toBeInTheDocument()
      expect(within(bereich).getByRole('button', { name: 'Am Beamer öffnen' })).toBeInTheDocument()
      expect(funkStand.gesetzt).toEqual([]) // Klassenfunk unberührt
      await nutzer.click(within(bereich).getByRole('button', { name: 'Für Schüler ausblenden' }))
      await waitFor(() => expect(quizStand.gesetzt.at(-1)).toBeNull())
      expect(await within(bereich).findByRole('button', { name: 'Quiz starten' })).toBeInTheDocument()
    } finally {
      oeffne.mockRestore()
    }
  })

  it('holt Schüler zu einem laufenden Quiz; nach dem Neuladen ist die PIN wieder da; beendete Spiele fehlen in der Liste', async () => {
    quizStand.laufend = [
      { id: QZ_SPIEL, pin: '135790', status: 'frage', quizze: { titel: 'Blut' } },
      { id: QZ_SPIEL.replace('1a', '2b'), pin: '999999', status: 'ende', quizze: { titel: 'Alt' } },
    ]
    const k = klasse()
    zeige(k)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    await nutzer.click(screen.getByRole('button', { name: 'Quiz starten' }))
    expect(screen.queryByRole('button', { name: 'Schüler zu „Alt“ holen' })).toBeNull()
    await nutzer.click(await screen.findByRole('button', { name: 'Schüler zu „Blut“ holen' }))
    await waitFor(() => expect(quizStand.gesetzt).toEqual(['135790']))
    cleanup()
    zeige(k)
    expect(await within(await screen.findByRole('region', { name: 'Quizzo' })).findByText(/„Blut“ · PIN 135790/)).toBeInTheDocument()
  })

  it('sagt, wenn Migration 024 auf dem Server fehlt', async () => {
    quizStand.fehlt = true
    const tab = { location: { href: '' }, close: vi.fn() }
    const oeffne = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
    try {
      zeige(klasse())
      const nutzer = userEvent.setup()
      await nutzer.click(await screen.findByRole('button', { name: 'QR-Code erzeugen' }))
      await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
      await nutzer.click(screen.getByRole('button', { name: 'Quiz starten' }))
      await nutzer.click(await screen.findByRole('button', { name: '„Zellorganellen“ starten' }))
      expect(await within(screen.getByRole('region', { name: 'Quizzo' })).findByRole('alert')).toHaveTextContent(/Migration 024/)
      expect(tab.close).not.toHaveBeenCalled() // das Spiel läuft schon: die Lobby bleibt offen
    } finally {
      oeffne.mockRestore()
    }
  })

  it('verlängert und beendet die Zeit', async () => {
    const k = klasse()
    zeige(k)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    const vorher = new Date(store.sitzung!.ende).getTime()
    await nutzer.click(screen.getByRole('button', { name: '10 Minuten mehr' }))
    await waitFor(() => expect(setzeEnde).toHaveBeenCalledTimes(1))
    expect(new Date(setzeEnde.mock.calls[0][1]).getTime() - vorher).toBe(10 * 60_000)
    await nutzer.click(screen.getByRole('button', { name: 'Jetzt beenden' }))
    await waitFor(() => expect(setzeEnde).toHaveBeenCalledTimes(2))
    expect(await screen.findByText('Zeit ist um')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Jetzt beenden' })).toBeNull()
  })

  it('findet eine laufende Freigabe nach dem Neuladen wieder', async () => {
    const k = klasse()
    const erstes = render(<Freigabefenster klasse={k} seite={gezeigteSeite} beiUebernehmen={vi.fn()} beiSchliessen={vi.fn()} abrufMs={40} />)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    erstes.unmount()
    zeige(k)
    expect(await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'QR-Code erzeugen' })).toBeNull()
    expect(lege).toHaveBeenCalledTimes(1)
  })

  it('löscht auf Nachfrage alles und vergisst die Freigabe', async () => {
    const k = klasse()
    zeige(k)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    await nutzer.click(screen.getByRole('button', { name: 'Fertig – Rest löschen' }))
    expect(loesche).not.toHaveBeenCalled() // erst fragen
    await nutzer.click(screen.getByRole('button', { name: 'Ja, alles löschen' }))
    await waitFor(() => expect(loesche).toHaveBeenCalledTimes(1))
    expect(await screen.findByRole('button', { name: 'QR-Code erzeugen' })).toBeInTheDocument()
    expect(gemerkteFreigabe(k.id)).toBeNull()
  })

  it('vergisst eine Freigabe, die es auf dem Server nicht mehr gibt', async () => {
    const k = klasse()
    window.localStorage.setItem(`lehrraum-freigabe-${k.id}`, JSON.stringify({ code: 'c'.repeat(22), schluessel: 'k'.repeat(43) }))
    zeige(k)
    expect(await screen.findByRole('button', { name: 'QR-Code erzeugen' })).toBeInTheDocument()
    expect(gemerkteFreigabe(k.id)).toBeNull()
  })
})

describe('Tafel: Knopf „Mitmachen“', () => {
  const tafel = (adresse: string) =>
    render(
      <MemoryRouter initialEntries={[adresse]}>
        <App />
      </MemoryRouter>,
    )

  it('gibt es nur in der Tafel einer Klasse und öffnet das Freigabefenster', async () => {
    tafel('/tafel')
    await screen.findByRole('button', { name: 'Stoppuhr' })
    expect(screen.queryByRole('button', { name: 'Mitmachen freigeben' })).toBeNull()
  })

  it('öffnet in der Klassentafel das Fenster mit Dauer und Aufgabenblatt', async () => {
    const k = klasse()
    await speichereKlasse(k)
    tafel(`/tafel?klasse=${k.id}`)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Mitmachen freigeben' }))
    expect(await screen.findByRole('dialog', { name: 'Mitmachen freigeben' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'QR-Code erzeugen' })).toBeInTheDocument()
    // die Seiten der Tafel stehen zum Verteilen bereit
    await nutzer.click(screen.getByRole('button', { name: 'Seiten verteilen' }))
    expect(screen.getByRole('list', { name: 'Seiten der Tafel' }).children).toHaveLength(1)
    await nutzer.click(screen.getByRole('button', { name: 'Schließen' }))
    expect(screen.queryByRole('dialog', { name: 'Mitmachen freigeben' })).toBeNull()
  })
})

describe('Freigabefenster: Gäste', () => {
  it('legt Gast-Plätze an (Standard zwei) und zeigt sie erst, wenn jemand sie benutzt', async () => {
    const k = klasse()
    zeige(k)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    expect(lege.mock.calls[0][4]).toHaveLength(5)
    expect(screen.getByText('0 von 3 dabei')).toBeInTheDocument()
    expect(screen.queryByText('Gast 1')).toBeNull()
    await schuelerSchreibt(k.id, 3, neueSeite([strich('g1')]))
    expect(await screen.findByText('Gast 1', { selector: 'strong' })).toBeInTheDocument()
    expect(await screen.findByText('1 von 4 dabei')).toBeInTheDocument()
    expect(screen.queryByText('Gast 2')).toBeNull()
  })

  it('legt auf Wunsch keine Gast-Plätze an', async () => {
    const k = klasse()
    zeige(k)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Keine Gäste' }))
    await nutzer.click(screen.getByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    expect(lege.mock.calls[0][4]).toHaveLength(3)
  })

  it('übernimmt eine Gast-Seite mit der Beschriftung „Gast 1“', async () => {
    const k = klasse()
    const { beiUebernehmen } = zeige(k)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    await schuelerSchreibt(k.id, 3, neueSeite([strich('g1')]))
    const wahl = await screen.findByRole('checkbox', { name: 'Gast 1 auswählen' })
    await waitFor(() => expect(wahl).toBeEnabled())
    await nutzer.click(wahl)
    await nutzer.click(screen.getByRole('button', { name: /Auf die Klassentafel kopieren \(1\)/ }))
    const beschriftung = (beiUebernehmen.mock.calls[0][0] as Seite[])[0].elemente.at(-1) as Text
    expect(beschriftung.text).toMatch(/^Gast 1, /)
  })
})

describe('Freigabefenster: Fotos der Schüler', () => {
  const foto: Bild = { art: 'bild', id: 'f1', x: 10, y: 10, b: 400, h: 300, dateiId: 'abcd1234ef' }

  async function fotoHochladen(klasseId: string, platzNr: number, bytes: number[]) {
    const merk = gemerkteFreigabe(klasseId)!
    const key = await sitzungsSchluessel(merk.schluessel)
    const daten = (await oeffneSitzung(key, { iv: store.sitzung!.iv, daten: store.sitzung!.daten })) as Sitzungsdaten
    const platz = daten.plaetze[platzNr].platz
    store.bilder.set(`${platz}/abcd1234ef`, await verschluesseleBild(key, platz, 'abcd1234ef', new Uint8Array(bytes)))
  }

  it('holt die Fotos einer Seite, entschlüsselt sie auf das Gerät und zeigt die Seite erst dann', async () => {
    const k = klasse()
    zeige(k)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    // die Seite ist da, ihr Foto noch nicht
    await schuelerSchreibt(k.id, 0, neueSeite([strich('s1'), foto]))
    await waitFor(() => expect(screen.getByText('1 von 3 dabei')).toBeInTheDocument())
    expect(screen.getByRole('checkbox', { name: 'Anna Adler auswählen' })).toBeDisabled()
    expect(dateien.size).toBe(0)
    // jetzt kommt das Foto an: beim nächsten Abruf erscheint die Seite
    await fotoHochladen(k.id, 0, [1, 2, 3, 250])
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Anna Adler auswählen' })).toBeEnabled(), { timeout: 4000 })
    const blob = dateien.get('abcd1234ef')!
    expect(blob.size).toBe(4)
    expect(blob.type).toBe('image/jpeg')
  })

  it('gibt Seiten mit Fotos zum Kopieren frei (das Bild-Element bleibt erhalten)', async () => {
    const k = klasse()
    const { beiUebernehmen } = zeige(k)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    await fotoHochladen(k.id, 1, [7, 7, 7])
    await schuelerSchreibt(k.id, 1, neueSeite([foto]))
    const wahl = await screen.findByRole('checkbox', { name: 'Ben Berg auswählen' })
    await waitFor(() => expect(wahl).toBeEnabled(), { timeout: 4000 })
    await nutzer.click(wahl)
    await nutzer.click(screen.getByRole('button', { name: /Auf die Klassentafel kopieren \(1\)/ }))
    const seiten = beiUebernehmen.mock.calls[0][0] as Seite[]
    expect(seiten[0].elemente.filter((x) => x.art === 'bild').map((x) => (x as Bild).dateiId)).toEqual(['abcd1234ef'])
  })
})

describe('Freigabefenster: Bilder und PDF-Seiten im Aufgabenblatt', () => {
  const blattBild: Bild = { art: 'bild', id: 'v9', x: 0, y: 0, b: 800, h: 600, dateiId: 'beef5678ab' }
  const blatt: Seite = neueSeite([strich('v1'), blattBild], { dateiId: 'cafe9012cd', b: 800, h: 600 })

  it('schickt Bilder und Hintergrund verschlüsselt mit', async () => {
    const k = klasse()
    dateien.set('beef5678ab', new Blob([new Uint8Array([9, 8, 7])], { type: 'image/jpeg' }))
    dateien.set('cafe9012cd', new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 5])], { type: 'image/png' }))
    zeige(k, { seite: blatt })
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByLabelText('Die gezeigte Seite als Aufgabenblatt mitschicken'))
    expect(screen.getByText(/Bilder und PDF-Seiten gehen verschlüsselt mit/)).toBeInTheDocument()
    await nutzer.click(screen.getByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    expect([...store.vorlage.keys()].sort()).toEqual(['beef5678ab', 'cafe9012cd'])
    const merk = gemerkteFreigabe(k.id)!
    const key = await sitzungsSchluessel(merk.schluessel)
    const z = store.vorlage.get('beef5678ab')!
    expect([...(await oeffneBild(key, z, VORLAGE_PLATZ, 'beef5678ab'))!]).toEqual([9, 8, 7])
    // der Server sieht nur Verschlüsseltes
    expect(z.daten).not.toContain('CQgH')
    const daten = (await oeffneSitzung(key, { iv: lege.mock.calls[0][2], daten: lege.mock.calls[0][3] }))!
    expect(daten.vorlage?.hintergrund?.dateiId).toBe('cafe9012cd')
  })

  it('verkleinert zu große Bilder vor dem Mitschicken (z. B. PDF-Seiten in hoher Auflösung)', async () => {
    const k = klasse()
    verkleinert.aufrufe = 0
    dateien.set('beef5678ab', new Blob([new Uint8Array(MAX_BILD_BYTES + 1)], { type: 'image/jpeg' })) // zu groß
    dateien.set('cafe9012cd', new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 5])], { type: 'image/png' })) // passt
    zeige(k, { seite: blatt })
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByLabelText('Die gezeigte Seite als Aufgabenblatt mitschicken'))
    await nutzer.click(screen.getByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    expect(verkleinert.aufrufe).toBe(1)
    const key = await sitzungsSchluessel(gemerkteFreigabe(k.id)!.schluessel)
    expect([...(await oeffneBild(key, store.vorlage.get('beef5678ab')!, VORLAGE_PLATZ, 'beef5678ab'))!]).toEqual([0xff, 0xd8, 1, 2])
    expect([...(await oeffneBild(key, store.vorlage.get('cafe9012cd')!, VORLAGE_PLATZ, 'cafe9012cd'))!]).toEqual([0x89, 0x50, 0x4e, 0x47, 5])
  })

  it('legt keine Freigabe an, wenn ein Bild des Blattes fehlt', async () => {
    const k = klasse()
    zeige(k, { seite: blatt })
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByLabelText('Die gezeigte Seite als Aufgabenblatt mitschicken'))
    await nutzer.click(screen.getByRole('button', { name: 'QR-Code erzeugen' }))
    expect(await screen.findByText(/nicht verfügbar/)).toBeInTheDocument()
    expect(lege).not.toHaveBeenCalled()
    expect(gemerkteFreigabe(k.id)).toBeNull()
  })

  it('löscht die Freigabe wieder, wenn der Server ein Bild ablehnt', async () => {
    const k = klasse()
    dateien.set('beef5678ab', new Blob([new Uint8Array([1])]))
    dateien.set('cafe9012cd', new Blob([new Uint8Array([2])]))
    store.vorlageFehler = true
    zeige(k, { seite: blatt })
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByLabelText('Die gezeigte Seite als Aufgabenblatt mitschicken'))
    await nutzer.click(screen.getByRole('button', { name: 'QR-Code erzeugen' }))
    expect(await screen.findByText('Das Aufgabenblatt hat zu viele Bilder.')).toBeInTheDocument()
    expect(loesche).toHaveBeenCalledTimes(1)
    expect(gemerkteFreigabe(k.id)).toBeNull()
  })

  it('holt ein Bild des Blattes vom Server, wenn es auf diesem Gerät nicht mehr liegt', async () => {
    const k = klasse()
    dateien.set('beef5678ab', new Blob([new Uint8Array([9, 8, 7])]))
    dateien.set('cafe9012cd', new Blob([new Uint8Array([6])]))
    zeige(k, { seite: blatt })
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByLabelText('Die gezeigte Seite als Aufgabenblatt mitschicken'))
    await nutzer.click(screen.getByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    dateien.clear() // die Originale sind weg (Seite gelöscht und aufgeräumt)
    await schuelerSchreibt(k.id, 0, neueSeite([strich('s1'), { ...blattBild, id: 'v10' }]))
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Anna Adler auswählen' })).toBeEnabled(), { timeout: 4000 })
    expect([...new Uint8Array(await bytesVon(dateien.get('beef5678ab')!))]).toEqual([9, 8, 7])
  })
})

describe('Tafel: Seiten übernehmen ist rücknehmbar', () => {
  it('Rückgängig nimmt die kopierten Seiten weg, Wiederholen bringt sie zurück', async () => {
    const k = klasse()
    await speichereKlasse(k)
    render(
      <MemoryRouter initialEntries={[`/tafel?klasse=${k.id}`]}>
        <App />
      </MemoryRouter>,
    )
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Mitmachen freigeben' }))
    await nutzer.click(await screen.findByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    await schuelerSchreibt(k.id, 0, neueSeite([strich('s1'), strich('s2')]))
    const wahl = await screen.findByRole('checkbox', { name: 'Anna Adler auswählen' }, { timeout: 8000 })
    await waitFor(() => expect(wahl).toBeEnabled(), { timeout: 8000 })
    await nutzer.click(wahl)
    await nutzer.click(screen.getByRole('button', { name: /Auf die Klassentafel kopieren/ }))
    await nutzer.click(screen.getByRole('button', { name: 'Schließen' }))
    // die leere Seite wurde durch Annas Seite ersetzt
    expect(screen.getByRole('button', { name: 'Seite leeren' })).toBeEnabled()
    const zurueck = screen.getByRole('button', { name: 'Rückgängig' })
    expect(zurueck).toBeEnabled()
    await nutzer.click(zurueck)
    expect(screen.getByRole('button', { name: 'Seite leeren' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Wiederholen' })).toBeEnabled()
    await nutzer.click(screen.getByRole('button', { name: 'Wiederholen' }))
    expect(screen.getByRole('button', { name: 'Seite leeren' })).toBeEnabled()
    // Strg + Z geht auch
    await nutzer.keyboard('{Control>}z{/Control}')
    expect(screen.getByRole('button', { name: 'Seite leeren' })).toBeDisabled()
  }, 20000)
})

describe('Freigabefenster: Zettel sammeln (W4)', () => {
  it('legt die Sammlung verschlüsselt an, zeigt eingeschickte Zettel mit Namen und legt nur neue auf die Tafel', async () => {
    const k = klasse()
    const beiZettel = vi.fn()
    zeige(k, { beiZettel })
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Zettel sammeln' }))
    expect(screen.queryByLabelText('Die gezeigte Seite als Aufgabenblatt mitschicken')).toBeNull()
    await nutzer.type(screen.getByRole('textbox', { name: 'Frage' }), 'Was braucht eine Pflanze?')
    await nutzer.click(screen.getByRole('button', { name: 'bis zu 5' }))
    await nutzer.click(screen.getByRole('button', { name: 'Mit Vornamen' }))
    await nutzer.click(screen.getByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    const [, , iv, roh] = lege.mock.calls[0]
    expect(roh).not.toContain('Pflanze')
    const merk = gemerkteFreigabe(k.id)!
    const daten = (await oeffneSitzung(await sitzungsSchluessel(merk.schluessel), { iv, daten: roh }))!
    expect(daten.sammeln).toEqual({ frage: 'Was braucht eine Pflanze?', max: 5, namen: true })
    expect(daten.vorlage).toBeUndefined()

    await schuelerSchreibt(k.id, 0, zettelSeite('s', [{ ...schuelerZettel('Licht', '#1b6b43'), id: 'z1' }, { ...schuelerZettel('Wasser', '#e68a00'), id: 'z2' }]))
    expect(await screen.findByText('Licht')).toBeInTheDocument()
    expect(screen.getByText('2 Zettel von 1 Schüler · mit Vornamen')).toBeInTheDocument()
    await nutzer.click(screen.getByRole('button', { name: 'Auf die Tafel (2)' }))
    expect(beiZettel).toHaveBeenCalledTimes(1)
    const [eingang, sammeln] = beiZettel.mock.calls[0]
    expect(eingang).toEqual([{ vorname: 'Anna', zettel: [expect.objectContaining({ text: 'Licht' }), expect.objectContaining({ text: 'Wasser' })] }])
    expect(sammeln.namen).toBe(true)
    expect(screen.getByRole('button', { name: 'Alle liegen auf der Tafel' })).toBeDisabled()
    // Ben schickt einen Zettel nach: nur der kommt dazu
    await schuelerSchreibt(k.id, 1, zettelSeite('t', [{ ...schuelerZettel('Erde', '#1d4fc4'), id: 'z3' }]))
    await nutzer.click(await screen.findByRole('button', { name: 'Auf die Tafel (1)' }))
    expect(beiZettel.mock.calls[1][0]).toEqual([{ vorname: 'Ben', zettel: [expect.objectContaining({ text: 'Erde' })] }])
  })

  it('in der Klassentafel: „Auf die Tafel“ legt Abschnitt und Zettel in einem Schritt; Rückgängig nimmt beides weg', async () => {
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
    await nutzer.type(screen.getByRole('textbox', { name: 'Frage' }), 'Ideen')
    await nutzer.click(screen.getByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    await schuelerSchreibt(k.id, 0, zettelSeite('s', [{ ...schuelerZettel('Licht', '#1b6b43'), id: 'z1' }]))
    await nutzer.click(await screen.findByRole('button', { name: 'Auf die Tafel (1)' }, { timeout: 8000 }))
    await nutzer.click(screen.getByRole('button', { name: 'Schließen' }))
    expect(screen.getByRole('button', { name: 'Seite leeren' })).toBeEnabled()
    await nutzer.click(screen.getByRole('button', { name: 'Rückgängig' }))
    expect(screen.getByRole('button', { name: 'Seite leeren' })).toBeDisabled()
  }, 20000)
})

describe('Freigabefenster: Abstimmen (W5)', () => {
  const optionen: Option[] = [
    { id: 'za', text: 'Licht', farbe: '#1b6b43' },
    { id: 'zb', text: 'Wasser', farbe: '#e68a00' },
  ]
  it('ohne Zettel geht es nicht; mit Zetteln: Frage aus dem Abschnitt, Summen ohne Namen, Punkte an die Zettel', async () => {
    const k = klasse()
    const beiPunkte = vi.fn(() => 2)
    const { unmount } = render(<Freigabefenster klasse={k} seite={gezeigteSeite} beiUebernehmen={vi.fn()} beiSchliessen={vi.fn()} abrufMs={40} abstimmung={{ optionen: [], titel: '' }} />)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Abstimmen' }))
    expect(screen.getByText(/keine Zettel mit Text/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'QR-Code erzeugen' })).toBeDisabled()
    unmount()

    zeige(k, { abstimmung: { optionen, titel: 'Ideen' }, beiPunkte })
    await nutzer.click(await screen.findByRole('button', { name: 'Abstimmen' }))
    expect(screen.getByRole('textbox', { name: 'Frage' })).toHaveValue('Ideen')
    expect(screen.getByText('2 Zettel stehen', { exact: false })).toBeInTheDocument()
    await nutzer.click(screen.getByRole('button', { name: '5 Punkte' }))
    await nutzer.click(screen.getByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    const [, , iv, roh] = lege.mock.calls[0]
    expect(roh).not.toContain('Licht')
    const daten = (await oeffneSitzung(await sitzungsSchluessel(gemerkteFreigabe(k.id)!.schluessel), { iv, daten: roh }))!
    expect(daten.abstimmen).toEqual({ frage: 'Ideen', punkte: 5, optionen })
    expect(daten.sammeln).toBeUndefined()

    await schuelerSchreibt(k.id, 0, stimmSeite('s', daten.abstimmen!, { za: 1, zb: 4 }))
    await schuelerSchreibt(k.id, 1, stimmSeite('t', daten.abstimmen!, { za: 5 }))
    expect(await screen.findByText(/2 Schüler haben abgestimmt · 10 Punkte/)).toBeInTheDocument()
    const zeilen = screen.getAllByRole('listitem').filter((li) => li.closest('.fg-rangliste'))
    expect(zeilen.map((li) => li.textContent)).toEqual(['Licht6', 'Wasser4'])
    expect(screen.getByLabelText('6 Punkte')).toBeInTheDocument()
    await nutzer.click(screen.getByRole('button', { name: 'Punkte an die Zettel und ordnen' }))
    expect(beiPunkte).toHaveBeenCalledWith(new Map([['za', 6], ['zb', 4]]), true)
    expect(screen.getByText('Punkte stehen an 2 Zetteln, nach Punkten geordnet.')).toBeInTheDocument()
  })

  it('in der Klassentafel: Zettel sammeln, legen, abstimmen – Punkte an den Zetteln, rücknehmbar', async () => {
    const k = klasse()
    await speichereKlasse(k)
    render(
      <MemoryRouter initialEntries={[`/tafel?klasse=${k.id}`]}>
        <App />
      </MemoryRouter>,
    )
    const nutzer = userEvent.setup()
    // 1. Zettel sammeln und auf die Tafel legen
    await nutzer.click(await screen.findByRole('button', { name: 'Mitmachen freigeben' }))
    await nutzer.click(await screen.findByRole('button', { name: 'Zettel sammeln' }))
    await nutzer.type(screen.getByRole('textbox', { name: 'Frage' }), 'Ideen')
    await nutzer.click(screen.getByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    await schuelerSchreibt(k.id, 0, zettelSeite('s', [{ ...schuelerZettel('Licht', '#1b6b43'), id: 'z1' }, { ...schuelerZettel('Wasser', '#e68a00'), id: 'z2' }]))
    await nutzer.click(await screen.findByRole('button', { name: 'Auf die Tafel (2)' }, { timeout: 8000 }))
    await nutzer.click(screen.getByRole('button', { name: 'Fertig – Rest löschen' }))
    await nutzer.click(screen.getByRole('button', { name: 'Ja, alles löschen' }))
    // 2. Abstimmen über alle Zettel der Seite (keine Auswahl); die Frage kommt nicht aus einem einzelnen Abschnitt
    await nutzer.click(await screen.findByRole('button', { name: 'Abstimmen' }))
    expect(screen.getByText('2 Zettel stehen', { exact: false })).toBeInTheDocument()
    await nutzer.click(screen.getByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    const merk = gemerkteFreigabe(k.id)!
    const daten = (await oeffneSitzung(await sitzungsSchluessel(merk.schluessel), { iv: store.sitzung!.iv, daten: store.sitzung!.daten }))!
    const [licht, wasser] = daten.abstimmen!.optionen
    expect([licht.text, wasser.text]).toEqual(['Licht', 'Wasser'])
    await schuelerSchreibt(k.id, 0, stimmSeite('s', daten.abstimmen!, { [wasser.id]: 3 }))
    await screen.findByText(/1 Schüler hat abgestimmt/, undefined, { timeout: 8000 })
    await nutzer.click(screen.getByRole('button', { name: 'Punkte an die Zettel und ordnen' }))
    expect(screen.getByText('Punkte stehen an 2 Zetteln, nach Punkten geordnet.')).toBeInTheDocument()
    await nutzer.click(screen.getByRole('button', { name: 'Schließen' }))
    // Alles auswählen: Zettel mit Punkten lassen sich nach Punkten ordnen und die Punkte entfernen
    await nutzer.keyboard('{Control>}a{/Control}')
    expect(await screen.findByRole('button', { name: 'Punkte entfernen' })).toBeInTheDocument()
    await nutzer.keyboard('{Escape}')
    await nutzer.click(screen.getByRole('button', { name: 'Rückgängig' }))
    await nutzer.keyboard('{Control>}a{/Control}')
    expect(await screen.findByRole('button', { name: 'Ausschneiden' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Punkte entfernen' })).toBeNull()
  }, 30000)
})

describe('Freigabefenster: Seiten verteilen (G3)', () => {
  const pdf: Seite[] = ['p1', 'p2', 'p3', 'p4'].map((id, i) => ({ ...neueSeite([strich(`v${i}`)]), id }))
  const oeffneDaten = async (k: Klasse) => {
    const merk = gemerkteFreigabe(k.id)!
    return (await oeffneSitzung(await sitzungsSchluessel(merk.schluessel), { iv: lege.mock.calls[0][2], daten: lege.mock.calls[0][3] }))!
  }

  it('geht nur mit Seiten', async () => {
    zeige(klasse())
    expect(await screen.findByRole('button', { name: 'Seiten verteilen' })).toBeDisabled()
  })

  it('legt Gruppen mit Seiten, Namen und Zuteilung an und schickt nur das verschlüsselt mit', async () => {
    const k = klasse()
    zeige(k, { seiten: pdf })
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Seiten verteilen' }))
    expect(screen.getByRole('status', { name: '4 Gruppen' })).toBeInTheDocument()
    await nutzer.click(screen.getByRole('button', { name: 'Eine Gruppe weniger' }))
    await nutzer.click(screen.getByRole('button', { name: 'Eine Gruppe weniger' }))
    expect(screen.getByRole('button', { name: 'Eine Gruppe weniger' })).toBeDisabled()
    await nutzer.click(screen.getByRole('button', { name: 'Der Reihe nach aufteilen' }))
    const g1 = screen.getByRole('group', { name: 'Seiten für Gruppe 1' })
    const g2 = screen.getByRole('group', { name: 'Seiten für Gruppe 2' })
    expect(within(g1).getByRole('button', { name: 'Seite 2' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(g1).getByRole('button', { name: 'Seite 3' })).toHaveAttribute('aria-pressed', 'false')
    await nutzer.click(within(g1).getByRole('button', { name: 'Seite 4' })) // Seite 4 auch an Gruppe 1
    const name = screen.getByRole('textbox', { name: 'Name von Gruppe 1' })
    await nutzer.clear(name)
    await nutzer.type(name, 'Zellatmung')
    expect(within(g2).getByRole('button', { name: 'Seite 3' })).toHaveAttribute('aria-pressed', 'true')
    await nutzer.selectOptions(screen.getByRole('combobox', { name: /Anna Adler/ }), 'Gruppe 2')
    expect(screen.getByText(/2 Schüler wählen selbst/)).toBeInTheDocument()
    await nutzer.click(screen.getByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    const daten = await oeffneDaten(k)
    expect(daten.vorlage).toBeUndefined()
    const v = daten.verteilen!
    expect(v.zuteilung).toBe('lehrkraft')
    expect(v.gruppen.map((g) => [g.name, g.seiten])).toEqual([['Zellatmung', ['p1', 'p2', 'p4']], ['Gruppe 2', ['p3', 'p4']]])
    const anna = daten.plaetze.find((p) => p.vorname === 'Anna')!.platz
    expect(v.gruppen[1].plaetze).toEqual([anna])
    expect(lege.mock.calls[0][3]).not.toContain('Zellatmung')
  })

  it('schickt bei „Seite bearbeiten“ Seiten von–bis an alle (eine Gruppe, ohne Gruppenwahl)', async () => {
    const k = klasse()
    zeige(k, { seiten: pdf, seite: pdf[1] })
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByLabelText('Seiten der Tafel als Aufgabenblatt mitschicken'))
    const von = screen.getByRole('combobox', { name: 'Von Seite' })
    const bis = screen.getByRole('combobox', { name: 'bis Seite' })
    expect(von).toHaveValue('2') // Start: die gezeigte Seite
    expect(bis).toHaveValue('2')
    await nutzer.selectOptions(von, '1')
    await nutzer.selectOptions(bis, '3')
    expect(screen.getByText(/Alle bekommen 3 Seiten \(1–3\)/)).toBeInTheDocument()
    await nutzer.click(screen.getByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    const daten = await oeffneDaten(k)
    expect(daten.vorlage).toBeUndefined()
    expect(daten.verteilen?.gruppen.map((g) => g.seiten)).toEqual([['p1', 'p2', 'p3']])
    expect(daten.verteilen?.seiten.map((x) => x.id)).toEqual(['p1', 'p2', 'p3'])
    // keine Gruppen in der Übersicht und beim Material
    expect(screen.queryByText('Noch ohne Gruppe')).toBeNull()
  })

  it('schickt bei „Seite bearbeiten“ mit nur einer gewählten Seite wie bisher ein Aufgabenblatt', async () => {
    const k = klasse()
    zeige(k, { seiten: pdf, seite: pdf[1] })
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByLabelText('Seiten der Tafel als Aufgabenblatt mitschicken'))
    await nutzer.selectOptions(screen.getByRole('combobox', { name: 'Von Seite' }), '4')
    await nutzer.selectOptions(screen.getByRole('combobox', { name: 'bis Seite' }), '4')
    await nutzer.click(screen.getByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    const daten = await oeffneDaten(k)
    expect(daten.verteilen).toBeUndefined()
    expect(daten.vorlage?.id).toBe('p4')
  })

  it('gibt bei verteilten Seiten Material nur an eine Gruppe frei', async () => {
    const k = klasse()
    zeige(k, { seiten: pdf })
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Seiten verteilen' }))
    await nutzer.click(screen.getByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    await nutzer.click(screen.getByRole('button', { name: 'Material freigeben' }))
    const liste = await screen.findByRole('list', { name: 'Lernangebote' })
    await nutzer.selectOptions(screen.getByRole('combobox', { name: 'Empfänger' }), 'Gruppe 2')
    await nutzer.click(within(liste).getByRole('button', { name: 'Blut und Kreislauf freigeben' }))
    await waitFor(() => expect(materialStand.gesetzt).toEqual([[{ ordner: 'blut', gruppe: 'g2' }]]))
    expect(within(await screen.findByRole('list', { name: 'Freigegebenes Material' })).getByText(/nur Gruppe 2/)).toBeInTheDocument()
    // für alle: ersetzt den Eintrag der Gruppe
    await nutzer.selectOptions(screen.getByRole('combobox', { name: 'Empfänger' }), 'Alle')
    await nutzer.click(within(liste).getByRole('button', { name: 'Blut und Kreislauf freigeben' }))
    await waitFor(() => expect(materialStand.gesetzt.at(-1)).toEqual([{ ordner: 'blut' }]))
  })

  it('verteilt zufällig und lässt die Schüler auf Wunsch selbst wählen', async () => {
    const k = klasse()
    zeige(k, { seiten: pdf })
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Seiten verteilen' }))
    await nutzer.click(screen.getByRole('button', { name: 'Zufällig verteilen' }))
    expect(screen.queryByText(/wählen? selbst\./)).toBeNull()
    await nutzer.click(screen.getByRole('button', { name: 'Schüler wählen selbst' }))
    expect(screen.queryByRole('button', { name: 'Zufällig verteilen' })).toBeNull()
    await nutzer.click(screen.getByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    const v = (await oeffneDaten(k)).verteilen!
    expect(v.zuteilung).toBe('selbst')
    expect(v.gruppen.flatMap((g) => g.plaetze)).toEqual([])
  })

  it('startet nicht ohne Seiten in den Gruppen', async () => {
    zeige(klasse(), { seiten: pdf.slice(0, 2) })
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Seiten verteilen' }))
    for (const g of [1, 2]) await nutzer.click(within(screen.getByRole('group', { name: `Seiten für Gruppe ${g}` })).getByRole('button', { name: `Seite ${g}` }))
    expect(screen.getByRole('alert')).toHaveTextContent('Gib mindestens einer Gruppe eine Seite.')
    expect(screen.getByRole('button', { name: 'QR-Code erzeugen' })).toBeDisabled()
  })

  it('schickt die Bilder der verteilten Seiten mit und warnt bei zu vielen', async () => {
    const bild = (i: number, j: number) => ({ art: 'bild', id: `b${i}-${j}`, x: 0, y: 0, b: 80, h: 60, dateiId: `abcdef${String(i * 2 + j).padStart(4, '0')}` }) as Bild
    // 20 Seiten mit je zwei Bildern: 40 Bilder
    const viele: Seite[] = Array.from({ length: 20 }, (_, i) => ({ ...neueSeite([bild(i, 0), bild(i, 1)]), id: `q${i}` }))
    for (const s of viele) for (const e of s.elemente) if (e.art === 'bild') dateien.set(e.dateiId, new Blob([new Uint8Array([1, 2])], { type: 'image/jpeg' }))
    const k = klasse()
    zeige(k, { seiten: viele })
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Seiten verteilen' }))
    await nutzer.click(screen.getByRole('button', { name: 'Der Reihe nach aufteilen' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/40 Bilder und PDF-Seiten, höchstens 30/)
    // Gruppe 1 gibt ihre fünf Seiten ab: 15 Seiten mit 30 Bildern bleiben
    const g1 = screen.getByRole('group', { name: 'Seiten für Gruppe 1' })
    for (const n of [1, 2, 3, 4, 5]) await nutzer.click(within(g1).getByRole('button', { name: `Seite ${n}` }))
    expect(screen.queryByRole('alert')).toBeNull()
    await nutzer.click(screen.getByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    expect(store.vorlage.size).toBe(30)
  })

  it('kopiert alle Seiten eines Schülers mit Gruppe und Seitennummer, fremde Seiten nicht', async () => {
    const k = klasse()
    const { beiUebernehmen } = zeige(k, { seiten: pdf })
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Seiten verteilen' }))
    await nutzer.click(screen.getByRole('button', { name: 'Eine Gruppe weniger' }))
    await nutzer.click(screen.getByRole('button', { name: 'Eine Gruppe weniger' }))
    await nutzer.click(screen.getByRole('button', { name: 'Der Reihe nach aufteilen' }))
    await nutzer.click(screen.getByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    const daten = await oeffneDaten(k)
    const key = await sitzungsSchluessel(gemerkteFreigabe(k.id)!.schluessel)
    const platz = daten.plaetze[0].platz // Anna
    const box = await verschluesseleGruppenAbgabe(key, platz, 'g2', [{ ...pdf[2], elemente: [strich('a'), strich('b')] }, pdf[3], pdf[0]], 5)
    store.abgaben.set(platz, { stand: 5, belegt: true, iv: box.iv, daten: box.daten, geaendert_am: new Date().toISOString() })
    // nach der Abgabe steht Anna unter ihrer Gruppe (neues Element): jedes Mal neu suchen
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Anna Adler auswählen' })).toBeEnabled())
    await nutzer.click(screen.getByRole('checkbox', { name: 'Anna Adler auswählen' }))
    await nutzer.click(screen.getByRole('button', { name: /Auf die Klassentafel kopieren/ }))
    const [seiten] = beiUebernehmen.mock.calls[0] as [Seite[]]
    expect(seiten).toHaveLength(2) // p1 gehört nicht zu Gruppe 2
    expect((seiten[0].elemente.at(-1) as Text).text).toMatch(/^Anna Adler – Gruppe 2, S\. 1, /)
    expect(seiten[0].elemente).toHaveLength(3)
    expect((seiten[1].elemente.at(-1) as Text).text).toMatch(/^Anna Adler – Gruppe 2, S\. 2, /)
  })

  it('zeigt die Seiten nach Gruppen, alle Seiten je Schüler, und wählt eine ganze Gruppe aus', async () => {
    const k = klasse()
    zeige(k, { seiten: pdf })
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Seiten verteilen' }))
    await nutzer.click(screen.getByRole('button', { name: 'Eine Gruppe weniger' }))
    await nutzer.click(screen.getByRole('button', { name: 'Eine Gruppe weniger' }))
    await nutzer.click(screen.getByRole('button', { name: 'Der Reihe nach aufteilen' }))
    await nutzer.selectOptions(screen.getByRole('combobox', { name: /Ben Berg/ }), 'Gruppe 1')
    await nutzer.click(screen.getByRole('button', { name: 'QR-Code erzeugen' }))
    await screen.findByRole('img', { name: 'QR-Code zum Mitmachen' })
    const daten = await oeffneDaten(k)
    const key = await sitzungsSchluessel(gemerkteFreigabe(k.id)!.schluessel)
    const anna = daten.plaetze[0].platz
    const box = await verschluesseleGruppenAbgabe(key, anna, 'g2', [pdf[2], pdf[3]], 5)
    store.abgaben.set(anna, { stand: 5, belegt: true, iv: box.iv, daten: box.daten, geaendert_am: new Date().toISOString() })
    const g2 = await screen.findByRole('region', { name: 'Gruppe 2' })
    await waitFor(() => expect(within(g2).getByRole('button', { name: '2 Seiten von Anna Adler groß ansehen' })).toBeInTheDocument())
    expect(within(g2).getByText(/Seiten 3, 4 · 1 Schüler/)).toBeInTheDocument()
    // Ben ist zugeteilt, hat aber noch nichts geschrieben; Clara hat keine Gruppe
    const g1 = screen.getByRole('region', { name: 'Gruppe 1' })
    expect(within(g1).getByText('Ben Berg')).toBeInTheDocument()
    expect(within(g1).queryByRole('button', { name: 'Gruppe auswählen' })).toBeNull()
    expect(within(screen.getByRole('region', { name: 'Noch ohne Gruppe' })).getByText('Clara Chen')).toBeInTheDocument()
    await nutzer.click(within(g2).getByRole('button', { name: 'Gruppe auswählen' }))
    expect(screen.getByRole('button', { name: /Auf die Klassentafel kopieren \(1\)/ })).toBeEnabled()
    // groß: beide Seiten untereinander
    await nutzer.click(within(g2).getByRole('button', { name: '2 Seiten von Anna Adler groß ansehen' }))
    expect(screen.getByText('Seite 2 von 2')).toBeInTheDocument()
  })
})

