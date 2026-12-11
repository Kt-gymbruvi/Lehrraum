// Whiteboard-Etappe W4: Zettel sammeln über „Mitmachen“ – Logik und Schülerseite.
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { autorGroesse, zettelFeld } from '../kern/bloecke.ts'
import { neueSeite, pruefeTafel, TAFEL_VERSION, type Abschnitt, type Zettel } from '../kern/modell.ts'
import { LUECKE, neuesSammeln, pruefeSammeln, schuelerZettel, zettelAufDieTafel, zettelAus, zettelSchluessel, zettelSeite } from '../kern/sammeln.ts'
import { neueSitzungsdaten, neuerSitzungsCode, neuerSitzungsSchluessel, oeffneAbgabe, pruefeSitzungsdaten, sitzungsSchluessel, verschluesseleAbgabe, verschluesseleSitzung } from '../kern/sitzung.ts'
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
const zettel = (id: string, text: string, mehr: Partial<Zettel> = {}): Zettel => ({ ...schuelerZettel(text, '#1b6b43'), id, ...mehr })

describe('Zettel sammeln – Logik', () => {
  it('Einstellungen: Höchstzahl 1 bis 10, Frage gekürzt, Namen nur bei true', () => {
    expect(neuesSammeln('  Was braucht eine Pflanze?  ', 3, false)).toEqual({ frage: 'Was braucht eine Pflanze?', max: 3, namen: false })
    expect(neuesSammeln('x', 99, true).max).toBe(10)
    expect(neuesSammeln('x', 0, true).max).toBe(1)
    expect(neuesSammeln('x'.repeat(500), 3, false).frage).toHaveLength(160)
    expect(pruefeSammeln({ frage: 'F', max: 4, namen: 'ja' })).toEqual({ frage: 'F', max: 4, namen: false })
    expect(pruefeSammeln({ frage: 7, max: 4 })).toBeNull()
  })

  it('Sitzungsdaten tragen die Sammlung; beim Sammeln gibt es kein Aufgabenblatt', () => {
    const d = neueSitzungsdaten('10G1', schueler, neueSeite(), 0, neuesSammeln('Frage', 3, true))
    expect(d.sammeln).toEqual({ frage: 'Frage', max: 3, namen: true })
    expect(d.vorlage).toBeUndefined()
    expect(pruefeSitzungsdaten(JSON.parse(JSON.stringify(d)))?.sammeln).toEqual(d.sammeln)
    expect(neueSitzungsdaten('10G1', schueler).sammeln).toBeUndefined()
  })

  it('aus der Abgabe zählen nur Zettel mit Text, höchstens max, ohne mitgeschickte Namen oder Sperren', () => {
    const seite = neueSeite([
      zettel('a', 'Licht', { autor: 'Fremd', gesperrt: true, farbe: '#000000' }),
      { art: 'text', id: 't', x: 0, y: 0, text: 'kein Zettel', groesse: 20, farbe: '#000000' },
      zettel('leer', '   '),
      zettel('b', 'Wasser'),
      zettel('c', 'CO2'),
    ])
    const z = zettelAus(seite, 2)
    expect(z.map((x) => [x.id, x.text])).toEqual([['a', 'Licht'], ['b', 'Wasser']])
    expect(z[0]).not.toHaveProperty('autor')
    expect(z[0]).not.toHaveProperty('gesperrt')
    expect(z[0].farbe).toBe('#e68a00') // fremde Farbe → Gelb
    expect(zettelSchluessel('p', z[1])).toBe('p|b|#1b6b43|Wasser')
    expect(zettelSeite('s1', z).id).toBe('s1')
  })

  it('legt die Zettel als Raster in einen Abschnitt mit der Frage, mittig; mit Namen trägt jeder den Vornamen', () => {
    const eingang = [
      { vorname: 'Anna', zettel: [zettel('a', 'Licht'), zettel('b', 'Wasser')] },
      { vorname: 'Ben', zettel: [zettel('c', 'CO2')] },
    ]
    const [ab, ...zs] = zettelAufDieTafel(eingang, neuesSammeln('Was braucht eine Pflanze?', 3, true), 1000, 500, '#1d4fc4') as [Abschnitt, ...Zettel[]]
    expect(ab).toMatchObject({ art: 'abschnitt', titel: 'Was braucht eine Pflanze?' })
    expect(ab.x + ab.b / 2).toBeCloseTo(1000, 0)
    expect(ab.y + ab.h / 2).toBeCloseTo(500, 0)
    expect(zs.map((z) => [z.text, z.autor])).toEqual([['Licht', 'Anna'], ['Wasser', 'Anna'], ['CO2', 'Ben']])
    // 3 Zettel → 2 Spalten; alle im Abschnitt, neue Kennungen
    expect(zs[1].x - zs[0].x).toBe(180 + LUECKE)
    expect(zs[2].y).toBeGreaterThan(zs[0].y)
    for (const z of zs) {
      expect(z.x).toBeGreaterThanOrEqual(ab.x)
      expect(z.y + z.h).toBeLessThanOrEqual(ab.y + ab.h)
      expect(['a', 'b', 'c']).not.toContain(z.id)
    }
    const ohne = zettelAufDieTafel(eingang, neuesSammeln('', 3, false), 0, 0, '#1d4fc4')
    expect((ohne[0] as Abschnitt).titel).toBe('Eingeschickte Zettel')
    expect(ohne.slice(1).some((z) => 'autor' in z)).toBe(false)
    expect(zettelAufDieTafel([], neuesSammeln('', 3, false), 0, 0, '#1d4fc4')).toEqual([])
  })

  it('Datenmodell Version 16: Vorname am Zettel; unten bleibt Platz für ihn', () => {
    expect(TAFEL_VERSION).toBe(17)
    const z = zettel('a', 'Licht', { autor: '  Anna  ' })
    const t = pruefeTafel({ schema: 'lehrraum/tafel', version: 16, id: 't', seiten: [{ id: 's', elemente: [z, { ...z, id: 'b', autor: 5 }] }] })!
    expect(t.seiten[0].elemente[0]).toMatchObject({ autor: 'Anna' })
    expect(t.seiten[0].elemente[1]).not.toHaveProperty('autor')
    const ohne = zettel('o', 'Licht')
    expect(zettelFeld({ ...ohne, autor: 'Anna' }).h).toBeCloseTo(zettelFeld(ohne).h - autorGroesse(ohne) * 1.3, 5)
    // Version 15 wird unverändert übernommen
    expect(pruefeTafel({ schema: 'lehrraum/tafel', version: 15, id: 't', seiten: [{ id: 's', elemente: [z] }] })!.seiten[0].elemente).toHaveLength(1)
  })
})

// ---------- Schülerseite ----------
async function sitzung(max = 2) {
  const code = neuerSitzungsCode()
  const schluesselText = neuerSitzungsSchluessel()
  const key = await sitzungsSchluessel(schluesselText)
  const daten = neueSitzungsdaten('10G1', schueler, undefined, 0, neuesSammeln('Was braucht eine Pflanze?', max, false))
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
/** Die zuletzt gesendeten Zettel (entschlüsselt) */
async function gesendet(key: CryptoKey) {
  const [, platz, , , iv, daten] = senden.mock.calls.at(-1)!
  return (await oeffneAbgabe(key, { iv, daten }, platz))!.seite.elemente as Zettel[]
}

beforeEach(() => {
  laden.mockReset()
  belegen.mockReset().mockResolvedValue(true)
  abgabeHolen.mockReset().mockResolvedValue(null)
  senden.mockReset().mockImplementation(async (_c: string, _p: string, _h: string, stand: number) => stand)
  window.localStorage.clear()
})

describe('Zettel einschicken – Schülerseite', () => {
  it('schreiben, Farbe wählen, senden (verschlüsselt); bei der Höchstzahl ist Schluss; ändern und zurückziehen', async () => {
    const a = await sitzung(2)
    zeige(a)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Anna Adler' }))
    await nutzer.click(screen.getByRole('button', { name: 'Ja, das bin ich' }))
    expect(await screen.findByRole('heading', { name: 'Was braucht eine Pflanze?' })).toBeInTheDocument()
    expect(screen.queryByTestId('zeichenflaeche')).toBeNull() // kein Zeichnen
    const feld = screen.getByRole('textbox', { name: 'Text des Zettels' })
    await nutzer.type(feld, 'Licht')
    await nutzer.click(screen.getByRole('radio', { name: 'Grün' }))
    await nutzer.click(screen.getByRole('button', { name: 'Senden' }))
    await waitFor(async () => expect((await gesendet(a.key)).map((z) => [z.text, z.farbe])).toEqual([['Licht', '#1b6b43']]))
    const [, , , , , roh] = senden.mock.calls.at(-1)!
    expect(roh).not.toContain('Licht')
    await nutzer.type(feld, 'Wasser')
    await nutzer.click(screen.getByRole('button', { name: 'Senden' }))
    await waitFor(async () => expect(await gesendet(a.key)).toHaveLength(2))
    expect(screen.getByRole('textbox', { name: 'Text des Zettels' })).toBeDisabled()
    expect(screen.getByText(/2 von 2 Zetteln/)).toBeInTheDocument()
    // ändern
    await nutzer.click(screen.getByRole('button', { name: '„Licht“ ändern' }))
    const f2 = screen.getByRole('textbox', { name: 'Text des Zettels' })
    await nutzer.clear(f2)
    await nutzer.type(f2, 'Sonnenlicht')
    await nutzer.click(screen.getByRole('button', { name: 'Änderung senden' }))
    await waitFor(async () => expect((await gesendet(a.key)).map((z) => z.text)).toEqual(['Sonnenlicht', 'Wasser']))
    // zurückziehen
    await nutzer.click(screen.getByRole('button', { name: '„Wasser“ zurückziehen' }))
    await waitFor(async () => expect((await gesendet(a.key)).map((z) => z.text)).toEqual(['Sonnenlicht']))
    expect(screen.getByRole('textbox', { name: 'Text des Zettels' })).toBeEnabled()
  })

  it('findet seine Zettel nach dem Neuladen wieder', async () => {
    const a = await sitzung(3)
    const platz = a.daten.plaetze[0].platz
    const box = await verschluesseleAbgabe(a.key, platz, zettelSeite('s', [zettel('a', 'Erde')]), 7)
    abgabeHolen.mockResolvedValue({ stand: 7, ...box })
    zeige(a)
    const nutzer = userEvent.setup()
    await nutzer.click(await screen.findByRole('button', { name: 'Anna Adler' }))
    await nutzer.click(screen.getByRole('button', { name: 'Ja, das bin ich' }))
    expect(await screen.findByText('Erde')).toBeInTheDocument()
    expect(screen.getByText(/1 von 3 Zetteln/)).toBeInTheDocument()
  })
})
