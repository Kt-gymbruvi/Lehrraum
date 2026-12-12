// Whiteboard-Etappe W5: Abstimmen mit Punkten über „Mitmachen“ – Logik, Datenmodell Version 17 und Schülerseite.
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { punktPlakette, zettelFeld } from '../kern/bloecke.ts'
import { neueSeite, pruefeTafel, TAFEL_VERSION, type Abschnitt, type Element, type Zettel } from '../kern/modell.ts'
import {
  kannNachPunktenOrdnen, mitPunkten, nachPunktenOrdnen, neuesAbstimmen, ohnePunkte, optionenAus, pruefeAbstimmen, rangliste, setzePunkt, stimmenAus, stimmSeite, vergeben, zaehle,
  type Abstimmen,
} from '../kern/abstimmen.ts'
import { neuesSammeln } from '../kern/sammeln.ts'
import { neueSitzungsdaten, neuerSitzungsCode, neuerSitzungsSchluessel, oeffneAbgabe, pruefeSitzungsdaten, sitzungsSchluessel, verschluesseleAbgabe, verschluesseleSitzung } from '../kern/sitzung.ts'
import { RASTER_LUECKE } from '../kern/ausrichten.ts'
import Mitmachen from '../schueler/Mitmachen.tsx'

const laden = vi.fn()
const belegen = vi.fn()
const abgabeHolen = vi.fn()
const senden = vi.fn()
vi.mock('../speicher/server.ts', async (original) => ({
  ...(await original<typeof import('../speicher/server.ts')>()),
  serverVorhanden: () => true,
  mitmachenLaden: (...a: unknown[]) => laden(...a),
  platzBelegen: (...a: unknown[]) => belegen(...a),
  mitmachenStand: async () => Promise.reject(new Error('ohne Migration 022')),
  abgabeLaden: (...a: unknown[]) => abgabeHolen(...a),
  abgabeSpeichern: (...a: unknown[]) => senden(...a),
  bilderLaden: async () => [],
  bildSpeichern: async () => undefined,
  vorlageBildLaden: async () => null,
}))

const schueler = [
  { id: 'anna1', vorname: 'Anna', nachname: 'Adler' },
  { id: 'ben01', vorname: 'Ben', nachname: 'Berg' },
]
const zettel = (id: string, text: string, x: number, y: number, mehr: Partial<Zettel> = {}): Zettel => ({ art: 'zettel', id, x, y, b: 180, h: 180, text, groesse: 24, farbe: '#1b6b43', ...mehr })
const abschnitt = (id: string, x: number, y: number, b: number, h: number, titel: string): Abschnitt => ({ art: 'abschnitt', id, x, y, b, h, titel, farbe: '#1d4fc4' })
const abstimmung = (punkte = 3): Abstimmen =>
  neuesAbstimmen('Was zuerst?', punkte, [
    { id: 'a', text: 'Licht', farbe: '#1b6b43' },
    { id: 'b', text: 'Wasser', farbe: '#e68a00' },
    { id: 'c', text: 'Erde', farbe: '#1d4fc4' },
  ])

describe('Abstimmen – Logik', () => {
  it('Einstellungen: Punkte 1 bis 10, nur Optionen mit Text und gültiger Kennung, ohne Doppelte, höchstens 40', () => {
    const a = neuesAbstimmen('  Frage  ', 99, [
      { id: 'a', text: ' Licht ', farbe: '#1b6b43' },
      { id: 'a', text: 'doppelt', farbe: '#1b6b43' },
      { id: 'b', text: '   ', farbe: '#1b6b43' },
      { id: 'böse id', text: 'x', farbe: '#1b6b43' },
      { id: 'c', text: 'Erde', farbe: 'red' },
    ])
    expect(a).toEqual({ frage: 'Frage', punkte: 10, optionen: [{ id: 'a', text: 'Licht', farbe: '#1b6b43' }, { id: 'c', text: 'Erde', farbe: '#e68a00' }] })
    expect(neuesAbstimmen('', 0, []).punkte).toBe(1)
    expect(neuesAbstimmen('', 3, Array.from({ length: 50 }, (_, i) => ({ id: `z${i}`, text: 't', farbe: '#1b6b43' }))).optionen).toHaveLength(40)
    expect(pruefeAbstimmen({ frage: 'F', punkte: 3, optionen: [] })).toBeNull() // ohne Optionen keine Abstimmung
    expect(pruefeAbstimmen({ frage: 'F', punkte: '3', optionen: [] })).toBeNull()
  })

  it('zur Wahl: ausgewählte Zettel und Zettel in ausgewählten Abschnitten, ohne Auswahl alle; Lesereihenfolge; Titel des Abschnitts', () => {
    const elemente: Element[] = [
      abschnitt('ab', 0, 0, 1000, 600, 'Ideen'),
      zettel('rechts', 'Rechts', 400, 100),
      zettel('links', 'Links', 100, 110),
      zettel('unten', 'Unten', 100, 400),
      zettel('leer', '  ', 600, 100),
      zettel('draussen', 'Draußen', 2000, 100),
      { art: 'text', id: 't', x: 0, y: 0, text: 'kein Zettel', groesse: 20, farbe: '#000000' },
    ]
    const mitAbschnitt = optionenAus(elemente, ['ab'])
    expect(mitAbschnitt.optionen.map((o) => o.id)).toEqual(['links', 'rechts', 'unten'])
    expect(mitAbschnitt.titel).toBe('Ideen')
    expect(optionenAus(elemente, ['draussen', 'links']).optionen.map((o) => o.id)).toEqual(['links', 'draussen'])
    expect(optionenAus(elemente, ['draussen']).titel).toBe('')
    expect(optionenAus(elemente, []).optionen.map((o) => o.id)).toEqual(['links', 'rechts', 'draussen', 'unten'])
    expect(optionenAus([], []).optionen).toEqual([])
  })

  it('Punkte setzen: häufeln erlaubt, nie mehr als erlaubt, nie unter null, nur bekannte Zettel', () => {
    const a = abstimmung(3)
    let v = setzePunkt({}, 'a', true, a)
    v = setzePunkt(v, 'a', true, a)
    v = setzePunkt(v, 'b', true, a)
    expect(v).toEqual({ a: 2, b: 1 })
    expect(setzePunkt(v, 'c', true, a)).toBe(v) // alle vergeben
    expect(setzePunkt(v, 'x', true, a)).toBe(v)
    v = setzePunkt(v, 'b', false, a)
    expect(v).toEqual({ a: 2 })
    expect(setzePunkt(v, 'b', false, a)).toBe(v)
    expect(vergeben(v)).toBe(2)
  })

  it('Abgabe als Seite: verschlüsselt hin und zurück; zu viele oder fremde Punkte zählen nicht', async () => {
    const a = abstimmung(3)
    const seite = stimmSeite('s', a, { a: 2, c: 1 })
    expect(seite.elemente.map((e) => [e.id, (e as Zettel).punkte])).toEqual([['a', 2], ['c', 1]])
    const key = await sitzungsSchluessel(neuerSitzungsSchluessel())
    const platz = 'platz1'
    const auf = (await oeffneAbgabe(key, await verschluesseleAbgabe(key, platz, seite, 3), platz))!
    expect(stimmenAus(auf.seite, a)).toEqual({ a: 2, c: 1 })
    // ein veränderter Client: 9 Punkte auf a, ein fremder Zettel, negative Punkte
    const boese = neueSeite([zettel('a', 'Licht', 0, 0, { punkte: 9 }), zettel('fremd', 'x', 0, 0, { punkte: 3 }), zettel('b', 'Wasser', 0, 0, { punkte: -4 })])
    expect(stimmenAus(boese, a)).toEqual({ a: 3 })
  })

  it('zählt Summen und ordnet die Rangliste (Gleichstand in der Reihenfolge der Abstimmung)', () => {
    const a = abstimmung(3)
    const summen = zaehle([{ a: 1, b: 2 }, { b: 1, c: 2 }, {}], a)
    expect([...summen]).toEqual([['a', 1], ['b', 3], ['c', 2]])
    expect(rangliste(a, summen).map((o) => [o.text, o.punkte])).toEqual([['Wasser', 3], ['Erde', 2], ['Licht', 1]])
    expect(rangliste(a, zaehle([], a)).map((o) => o.punkte)).toEqual([0, 0, 0])
  })

  it('Punkte an die Zettel, nach Punkten ordnen und wieder entfernen', () => {
    const elemente: Element[] = [zettel('a', 'Licht', 0, 0), zettel('b', 'Wasser', 220, 0), zettel('c', 'Erde', 440, 0, { punkte: 2 }), zettel('d', 'fremd', 0, 300)]
    const { vorher, nachher } = mitPunkten(elemente, new Map([['a', 1], ['b', 5], ['c', 2]]))
    expect(vorher.map((e) => e.id)).toEqual(['a', 'b']) // c hat schon 2, d gehört nicht dazu
    expect(nachher.map((e) => (e as Zettel).punkte)).toEqual([1, 5])
    const mit = [nachher[0], nachher[1], elemente[2]]
    expect(kannNachPunktenOrdnen(mit)).toBe(true)
    expect(kannNachPunktenOrdnen([elemente[0], elemente[3]])).toBe(false)
    const geordnet = nachPunktenOrdnen(mit)
    const lage = new Map(geordnet.nachher.map((e) => [e.id, [(e as Zettel).x, (e as Zettel).y]]))
    // 3 Zettel → 2 Spalten: Wasser (5) oben links, Erde (2) daneben, Licht (1) darunter
    expect(lage.get('b')).toEqual([0, 0])
    expect(lage.get('c')).toEqual([180 + RASTER_LUECKE, 0])
    expect(lage.get('a')).toEqual([0, 180 + RASTER_LUECKE])
    const weg = ohnePunkte(mit)
    expect(weg.nachher.every((e) => !('punkte' in e))).toBe(true)
    expect(weg.vorher).toHaveLength(3)
  })

  it('Sitzungsdaten tragen die Abstimmung; dann weder Sammlung noch Aufgabenblatt', () => {
    const a = abstimmung(5)
    const d = neueSitzungsdaten('10G1', schueler, neueSeite(), 0, neuesSammeln('F', 3, false), a)
    expect(d.abstimmen).toEqual(a)
    expect(d.sammeln).toBeUndefined()
    expect(d.vorlage).toBeUndefined()
    const zurueck = pruefeSitzungsdaten(JSON.parse(JSON.stringify({ ...d, sammeln: { frage: 'F', max: 3, namen: false } })))!
    expect(zurueck.abstimmen).toEqual(a)
    expect(zurueck.sammeln).toBeUndefined()
  })
})

describe('Datenmodell Version 17: Punkte am Zettel', () => {
  it('prüft Punkte (ganze Zahl 0 bis 9999), lässt Unbrauchbares weg und versteht Version 16', () => {
    expect(TAFEL_VERSION).toBe(19)
    const t = pruefeTafel({
      schema: 'lehrraum/tafel',
      version: 17,
      id: 't',
      seiten: [{ id: 's', elemente: [zettel('a', 'x', 0, 0, { punkte: 3.4 }), zettel('b', 'y', 0, 0, { punkte: 0 }), zettel('c', 'z', 0, 0, { punkte: 'viele' as unknown as number }), zettel('d', 'w', 0, 0, { punkte: 1e9 })] }],
    })!
    expect(t.seiten[0].elemente.map((e) => (e as Zettel).punkte)).toEqual([3, 0, undefined, 9999])
    expect(pruefeTafel({ schema: 'lehrraum/tafel', version: 16, id: 't', seiten: [{ id: 's', elemente: [zettel('a', 'x', 0, 0)] }] })!.seiten[0].elemente).toHaveLength(1)
  })

  it('die Plakette sitzt oben rechts im Zettel, der Text rückt darunter', () => {
    const z = zettel('a', 'Licht', 0, 0)
    const p = punktPlakette(z)
    expect(p.x + p.r).toBeLessThanOrEqual(z.b)
    expect(p.y - p.r).toBeGreaterThanOrEqual(0)
    const ohne = zettelFeld(z)
    const mit = zettelFeld({ ...z, punkte: 4 })
    expect(mit.y).toBeGreaterThan(ohne.y)
    expect(mit.y).toBeGreaterThanOrEqual(p.y + p.r)
    expect(mit.y + mit.h).toBeCloseTo(ohne.y + ohne.h)
  })
})

// ---------- Schülerseite ----------
async function sitzung(punkte = 3) {
  const code = neuerSitzungsCode()
  const schluesselText = neuerSitzungsSchluessel()
  const key = await sitzungsSchluessel(schluesselText)
  const daten = neueSitzungsdaten('10G1', schueler, undefined, 0, undefined, abstimmung(punkte))
  const box = await verschluesseleSitzung(key, daten)
  laden.mockResolvedValue({ ...box, beginn: new Date().toISOString(), ende: new Date(Date.now() + 20 * 60_000).toISOString(), plaetze: daten.plaetze.map((p) => ({ platz: p.platz, belegt: false })) })
  return { code, schluesselText, key, daten }
}
const zeige = (a: { code: string; schluesselText: string }) =>
  render(
    <MemoryRouter initialEntries={[`/mitmachen/${a.code}/${a.schluesselText}`]}>
      <Routes>
        <Route path="/mitmachen/:code/:schluessel" element={<Mitmachen />} />
      </Routes>
    </MemoryRouter>,
  )
async function gesendet(key: CryptoKey) {
  const [, platz, , , iv, daten] = senden.mock.calls.at(-1)!
  return stimmenAus((await oeffneAbgabe(key, { iv, daten }, platz))!.seite, abstimmung(3))
}

beforeEach(() => {
  laden.mockReset()
  belegen.mockReset().mockResolvedValue(true)
  abgabeHolen.mockReset().mockResolvedValue(null)
  senden.mockReset().mockImplementation(async (_c: string, _p: string, _h: string, stand: number) => stand)
  window.localStorage.clear()
})

describe('Abstimmen – Schülerseite', () => {
  it('Punkte verteilen (auch mehrere auf einen Zettel), verschlüsselt senden, umverteilen', async () => {
    const a = await sitzung(3)
    zeige(a)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Anna Adler' }))
    await nutzer.click(screen.getByRole('button', { name: 'Ja, das bin ich' }))
    expect(await screen.findByRole('heading', { name: 'Was zuerst?' })).toBeInTheDocument()
    expect(screen.getByText('Noch 3 Punkte von 3 zu vergeben')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Einen Punkt weg von „Licht“' })).toBeDisabled()
    await nutzer.click(screen.getByRole('button', { name: 'Einen Punkt auf „Wasser“' }))
    await nutzer.click(screen.getByRole('button', { name: 'Einen Punkt auf „Wasser“' }))
    await nutzer.click(screen.getByRole('button', { name: 'Einen Punkt auf „Erde“' }))
    expect(screen.getByText('Alle Punkte vergeben – du kannst sie noch umverteilen.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Einen Punkt auf „Licht“' })).toBeDisabled()
    expect(screen.getByLabelText('2 Punkte auf „Wasser“')).toBeInTheDocument()
    await waitFor(async () => expect(senden).toHaveBeenCalled(), { timeout: 4000 })
    expect(await gesendet(a.key)).toEqual({ b: 2, c: 1 })
    const [, , , , , roh] = senden.mock.calls.at(-1)!
    expect(roh).not.toContain('Wasser')
    // umverteilen
    await nutzer.click(screen.getByRole('button', { name: 'Einen Punkt weg von „Erde“' }))
    await nutzer.click(screen.getByRole('button', { name: 'Einen Punkt auf „Licht“' }))
    await waitFor(async () => expect(await gesendet(a.key)).toEqual({ a: 1, b: 2 }), { timeout: 4000 })
  })

  it('findet seine Punkte nach dem Neuladen wieder', async () => {
    const a = await sitzung(3)
    const platz = a.daten.plaetze[0].platz
    const box = await verschluesseleAbgabe(a.key, platz, stimmSeite('s', abstimmung(3), { c: 3 }), 7)
    abgabeHolen.mockResolvedValue({ stand: 7, ...box })
    zeige(a)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Anna Adler' }))
    await nutzer.click(screen.getByRole('button', { name: 'Ja, das bin ich' }))
    expect(await screen.findByLabelText('3 Punkte auf „Erde“')).toBeInTheDocument()
    expect(screen.getByText('Alle Punkte vergeben – du kannst sie noch umverteilen.')).toBeInTheDocument()
  })
})
