// Seite „Jahresplanung“ (#/jahresplan, Etappe J2): Woche, Jahresband, Ausfall, Notiz, Reihen bearbeiten, Datei einspielen.
import { configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from '../App.tsx'
import type { Jahresplan, Kalender, Reihe } from '../kern/jahresplan.ts'
import { kennungAusNotenbuch, neueKlasse, type Klasse } from '../kern/klassen.ts'
import type { Stundenplan } from '../kern/stundenplan.ts'
import { speichereKlasse } from '../speicher/datenbank.ts'
import { ladeJahresplaene, merkeAusNotenbuch, speichereJahresplan, speichereKalender } from '../speicher/jahresplan.ts'

// Unter Last (ganze Suite) braucht IndexedDB länger als die üblichen 1000 ms
configure({ asyncUtilTimeout: 4000 })

const kalender: Kalender = {
  schema: 'lehrraum/kalender', version: 1, schuljahr: '2026/27', von: '2027-01-11', bis: '2027-03-26',
  ferien: [{ titel: 'Halbjahresferien', von: '2027-02-01', bis: '2027-02-02' }], frei: [],
}
const stunden = [{ von: '07:45', bis: '09:15' }, { von: '09:40', bis: '11:10' }]
// Montag 1./2. jede Woche, Donnerstag 3./4. nur in gerader KW
const stundenplan: Stundenplan[] = [{ ab: null, stunden, plan: { 'Mo-0': 'nbeins', 'Do-1@g': 'nbeins' } }]
const reihe = (id: string, n: number): Reihe => ({ id, titel: 'Reihe ' + id, stunden: n, farbe: '#0f5c47', kc: [], stichworte: [], quelle: 'arbeitsplan' })
const klasse: Klasse = { ...neueKlasse({ bezeichnung: '9a', fach: 'Biologie', jahrgang: '9' }), id: kennungAusNotenbuch('nbeins'), herkunft: { notenbuch: 'nbeins' } }
const plan = (reihen: Reihe[]): Jahresplan => ({
  schema: 'lehrraum/jahresplan', version: 1, id: 'plan1', schuljahr: '2026/27', klasseId: klasse.id, fach: 'Biologie', jahrgang: '9',
  reihen, sondertermine: [], protokoll: {}, geaendertAm: '2026-12-15T00:00:00.000Z',
})
const auszug = { schema: 'notenbuch/namen', version: 2, klassen: [{ id: 'nbeins', name: '9a', fach: 'Biologie', archiviert: false, schueler: [] }], stundenplaene: stundenplan }

async function vorbereiten(mitPlan = true) {
  await speichereKlasse(klasse)
  await merkeAusNotenbuch(auszug)
  if (mitPlan) {
    await speichereKalender(kalender)
    await speichereJahresplan(plan([reihe('r-a', 3), reihe('r-b', 3)]))
  }
}
const zeige = () =>
  render(
    <MemoryRouter initialEntries={['/jahresplan']}>
      <App />
    </MemoryRouter>,
  )

// Heute: Montag, 18.01.2027 (KW 3) – 11.01. und 14.01. liegen zurück, 18.01. ist heute
beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-18T08:00:00') }))
afterEach(() => vi.useRealTimers())

describe('Jahresplanung – Seite', () => {
  it('zeigt die Woche und das Jahresband; ein Ausfall lässt die Reihe nachrücken', async () => {
    await vorbereiten()
    zeige()
    const termin = (await screen.findByText(/Reihe r-a · Stunde 3\/3/)).closest('li')!
    expect(screen.getByRole('heading', { name: /KW 3 · 18\.01\.–22\.01\./ })).toBeInTheDocument()
    expect(within(termin).getByText('9a Biologie')).toBeInTheDocument()
    expect(within(termin).getByText(/1\.\/2\. · 07:45/)).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Jahresband 9a Biologie' }).children.length).toBe(11) // KW 2 bis KW 12
    fireEvent.click(within(termin).getByRole('button', { name: 'Fällt aus' }))
    await waitFor(() => expect(within(screen.getByRole('heading', { name: /KW 3/ }).closest('section')!).getByText(/fällt aus/)).toBeInTheDocument())
    expect((await ladeJahresplaene())[0].protokoll['2027-01-18#0']).toMatchObject({ status: 'ausgefallen' })
    // Nächste Woche: Stunde 3 von r-a rückt auf den 25.01.
    fireEvent.click(screen.getByRole('button', { name: 'Nächste Woche' }))
    expect(await screen.findByText(/Reihe r-a · Stunde 3\/3/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /KW 4/ })).toBeInTheDocument()
    // Rücknahme
    fireEvent.click(screen.getByRole('button', { name: 'Diese Woche' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Findet statt' }))
    await waitFor(async () => expect((await ladeJahresplaene())[0].protokoll['2027-01-18#0']).toBeUndefined())
    // Neu laden abwarten – sonst speichert die Seite noch in die Datenbank des nächsten Tests
    expect(await screen.findByRole('button', { name: 'Fällt aus' })).toBeInTheDocument()
  })

  it('schreibt eine Notiz an einen Termin', async () => {
    await vorbereiten()
    zeige()
    const termin = (await screen.findByText(/Reihe r-a · Stunde 3\/3/)).closest('li')!
    fireEvent.click(within(termin).getByRole('button', { name: 'Notiz' }))
    fireEvent.change(within(termin).getByRole('textbox', { name: 'Notiz zum Termin' }), { target: { value: 'Mikroskope mitbringen' } })
    fireEvent.click(within(termin).getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('Mikroskope mitbringen')).toBeInTheDocument()
    expect((await ladeJahresplaene())[0].protokoll['2027-01-18#0']).toMatchObject({ notiz: 'Mikroskope mitbringen' })
  })

  it('bearbeitet Reihen: Stunden, Reihenfolge, neue Reihe, entfernen', async () => {
    await vorbereiten()
    zeige()
    await screen.findByText(/Reihe r-a · Stunde 3\/3/)
    const gruppe = screen.getByRole('group', { name: 'Stunden von Reihe r-a' })
    // Zwei schnelle Tipps zählen beide (jede Änderung baut auf dem gespeicherten Stand auf)
    fireEvent.click(within(gruppe).getByRole('button', { name: 'Eine Stunde mehr' }))
    fireEvent.click(within(gruppe).getByRole('button', { name: 'Eine Stunde mehr' }))
    expect(await screen.findByText(/Reihe r-a · Stunde 3\/5/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Reihe r-b früher' }))
    await waitFor(async () => expect((await ladeJahresplaene())[0].reihen.map((r) => r.id)).toEqual(['r-b', 'r-a']))
    fireEvent.click(screen.getByRole('button', { name: /Reihe hinzufügen/ }))
    await waitFor(async () => expect((await ladeJahresplaene())[0].reihen).toHaveLength(3))
    fireEvent.click(screen.getByRole('button', { name: 'Reihe r-b entfernen' }))
    fireEvent.click(screen.getByRole('button', { name: 'Wirklich entfernen' }))
    await waitFor(async () => expect((await ladeJahresplaene())[0].reihen.map((r) => r.id)).not.toContain('r-b'))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Reihe r-b entfernen' })).toBeNull())
  })

  it('spielt eine Datei ein: Rückfrage mit Zuordnung, dann Übernehmen', async () => {
    await vorbereiten(false)
    zeige()
    expect(await screen.findByText(/Noch kein Jahresplan/)).toBeInTheDocument()
    const inDatei = (id: string, bezeichnung: string) => {
      const { klasseId: _, ...rest } = { ...plan([reihe('r-a', 5)]), id, klasse: bezeichnung }
      return rest
    }
    const inhalt = JSON.stringify({ schema: 'lehrraum/jahresplan-datei', version: 1, kalender, plaene: [inDatei('plan1', '9a'), inDatei('plan2', '7z')] })
    fireEvent.change(screen.getByTestId('jahresplan-datei'), { target: { files: [new File([inhalt], 'jahresplan.json', { type: 'application/json' })] } })
    const karte = await screen.findByRole('region', { name: 'Datei einspielen' })
    expect(within(karte).getByText(/Pläne für 1 Klasse/)).toBeInTheDocument()
    expect(within(karte).getByText(/Ohne passende Klasse.*7z/)).toBeInTheDocument()
    fireEvent.click(within(karte).getByRole('button', { name: 'Übernehmen' }))
    expect(await screen.findByText(/Reihe r-a · Stunde/)).toBeInTheDocument()
    expect(await ladeJahresplaene()).toHaveLength(1)
  })

  it('meldet eine kaputte Datei', async () => {
    await vorbereiten(false)
    zeige()
    await screen.findByText(/Noch kein Jahresplan/)
    fireEvent.change(screen.getByTestId('jahresplan-datei'), { target: { files: [new File(['{kaputt'], 'x.json')] } })
    expect(await screen.findByRole('alert')).toHaveTextContent('kein gültiges JSON')
  })

  it('ist von „Meine Klassen“ aus erreichbar', async () => {
    render(
      <MemoryRouter initialEntries={['/klassen']}>
        <App />
      </MemoryRouter>,
    )
    expect(await screen.findByRole('link', { name: 'Jahresplanung' })).toHaveAttribute('href', '#/jahresplan')
  })
})
