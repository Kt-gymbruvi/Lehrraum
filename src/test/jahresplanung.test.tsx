// Seite „Jahresplanung“ (#/jahresplan, Etappe J2): Woche, Jahresband, Ausfall, Notiz, Reihen bearbeiten, Datei einspielen.
import { configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from '../App.tsx'
import { leererPlan, type Jahresplan, type Kalender, type Reihe } from '../kern/jahresplan.ts'
import { kennungAusNotenbuch, neueKlasse, type Klasse } from '../kern/klassen.ts'
import type { Stundenplan } from '../kern/stundenplan.ts'
import { neueBibStunde } from '../kern/bibliothek.ts'
import { neueSeite } from '../kern/modell.ts'
import { packe } from '../kern/stunde.ts'
import { ladeBibliothekLokal } from '../speicher/datenbank.ts'
import { speichereBibStundeLokal, speichereKlasse } from '../speicher/datenbank.ts'
import { ladeJahresplaene, ladeKalender, legePlaeneAusVorlagenAn, merkeAusNotenbuch, speichereJahresplan, speichereKalender, speichereSchulvorlage } from '../speicher/jahresplan.ts'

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
  schema: 'lehrraum/jahresplan', version: 2, id: 'plan1', schuljahr: '2026/27', klasseId: klasse.id, fach: 'Biologie', jahrgang: '9',
  reihen, sondertermine: [], protokoll: {}, geaendertAm: '2026-12-15T00:00:00.000Z',
})
const auszug = { schema: 'notenbuch/namen', version: 2, klassen: [{ id: 'nbeins', name: '9a', fach: 'Biologie', archiviert: false, schueler: [] }], stundenplaene: stundenplan }

async function vorbereiten(mitPlan = true) {
  await speichereKlasse(klasse)
  await merkeAusNotenbuch(auszug)
  if (mitPlan) {
    await speichereKalender(kalender)
    // die ersten beiden Stunden von r-a sind abgehakt (am 11. und 14.01.)
    await speichereJahresplan(plan([{ ...reihe('r-a', 3), erledigt: ['2027-01-11', '2027-01-14'] }, reihe('r-b', 3)]))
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

  it('plant die Stunden einer Reihe: Stichwort und Stunde aus der Bibliothek', async () => {
    await vorbereiten()
    const bib = neueBibStunde({ titel: 'Lungenmodell bauen', fach: 'Biologie', jahrgang: '9', format: '16:9', seiten: [{ id: 's1', elemente: [] }] })
    await speichereBibStundeLokal(bib)
    await speichereBibStundeLokal({ ...neueBibStunde({ titel: 'Sportstunde', fach: 'Sport', jahrgang: '9', format: '16:9', seiten: [{ id: 's1', elemente: [] }] }) })
    zeige()
    await screen.findByText(/Reihe r-a · Stunde 3\/3/)
    fireEvent.click(screen.getAllByRole('button', { name: 'Stunden' })[0])
    const liste = screen.getByRole('list', { name: 'Stunden von Reihe r-a planen' })
    const feld = within(liste).getByRole('textbox', { name: 'Stichwort Stunde 3' })
    fireEvent.change(feld, { target: { value: 'Atemmechanismus' } })
    fireEvent.blur(feld)
    expect(await screen.findByText(/Reihe r-a · Stunde 3\/3 · Atemmechanismus/)).toBeInTheDocument()
    const wahl = within(screen.getByRole('list', { name: 'Stunden von Reihe r-a planen' })).getByRole('combobox', { name: 'Bibliothek Stunde 3' })
    expect(within(wahl).queryByRole('option', { name: /Sportstunde/ })).toBeNull() // nur Stunden des Fachs
    expect(within(wahl).getByRole('option', { name: /Lungenmodell/ })).toBeInTheDocument()
    fireEvent.change(wahl, { target: { value: bib.id } })
    expect(await screen.findByText(/Atemmechanismus · Bibliothek: Lungenmodell bauen/)).toBeInTheDocument()
    expect((await ladeJahresplaene())[0].reihen[0]).toMatchObject({ stichworte: ['', '', 'Atemmechanismus'], bibliothek: ['', '', bib.id] })
  })

  it('hakt in der Woche die heutige Stunde ab; vergangene ohne Haken bleiben leer', async () => {
    await vorbereiten()
    zeige()
    const termin = (await screen.findByText(/Reihe r-a · Stunde 3\/3/)).closest('li')!
    fireEvent.click(within(termin).getByRole('checkbox', { name: 'Stunde 3 abgehakt' }))
    await waitFor(async () => expect((await ladeJahresplaene())[0].reihen[0].erledigt).toEqual(['2027-01-11', '2027-01-14', '2027-01-18']))
    // heute bleibt Stunde 3 (abgehakt), die nächste Woche beginnt mit r-b
    expect(await screen.findByRole('checkbox', { name: 'Stunde 3 abgehakt', checked: true })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Nächste Woche' }))
    expect(await screen.findByText(/Reihe r-b · Stunde 1\/3/)).toBeInTheDocument()
    // künftige Termine: kein Haken in der Woche
    expect(screen.queryByRole('checkbox', { name: /abgehakt/ })).toBeNull()
    // in der Stundenliste von r-a Stunde 2 wieder öffnen: der 14.01. ist leer, heute bleibt Stunde 3
    fireEvent.click(screen.getByRole('button', { name: 'Diese Woche' }))
    fireEvent.click(screen.getAllByRole('button', { name: 'Stunden' })[0])
    fireEvent.click(within(screen.getByRole('list', { name: 'Stunden von Reihe r-a planen' })).getByRole('checkbox', { name: 'Stunde 2 abgehakt' }))
    await waitFor(async () => expect((await ladeJahresplaene())[0].reihen[0].erledigt).toEqual(['2027-01-11', '', '2027-01-18']))
    fireEvent.click(screen.getByRole('button', { name: 'Vorige Woche' }))
    expect(await screen.findByText('nichts abgehakt')).toBeInTheDocument()
  })

  it('Stunden aus Dateien: mehrere nach Namen geordnet ab einer Stunde, eine einzelne an einer Stunde', async () => {
    await vorbereiten()
    zeige()
    await screen.findByText(/Reihe r-a · Stunde 3\/3/)
    fireEvent.click(screen.getAllByRole('button', { name: 'Stunden' })[0])
    const seiten = new Map<string, ReturnType<typeof neueSeite>>()
    const seite = (titel: string) => seiten.get(titel) ?? seiten.set(titel, neueSeite()).get(titel)!
    const datei = (titel: string, name: string) => new File([packe(titel, '16:9', [seite(titel)], []) as Uint8Array<ArrayBuffer>], name)
    fireEvent.click(screen.getAllByRole('button', { name: 'Stunden aus Dateien …' })[0])
    fireEvent.change(screen.getByTestId('stunden-dateien'), {
      target: { files: [datei('Lunge', '2_lunge.lehrraum'), new File(['kaputt'], 'notiz.txt'), datei('Atmung', '1_atmung.lehrraum'), datei('Herz', '10_herz.lehrraum')] },
    })
    const vorschau = await screen.findByRole('region', { name: 'Stunden aus Dateien' })
    expect(within(vorschau).getAllByRole('listitem').map((l) => l.textContent)).toEqual([
      'Stunde 1 ← Atmung (1_atmung.lehrraum)', 'Stunde 2 ← Lunge (2_lunge.lehrraum)', 'Stunde 3 ← Herz (10_herz.lehrraum)',
    ])
    expect(within(vorschau).getByText(/Übergangen.*notiz\.txt/)).toBeInTheDocument()
    fireEvent.change(within(vorschau).getByRole('combobox'), { target: { value: '2' } })
    expect(within(vorschau).getByText(/bekommt 1 Stunden mehr/)).toBeInTheDocument()
    fireEvent.click(within(vorschau).getByRole('button', { name: 'Übernehmen' }))
    expect(await screen.findByText('3 Stunden liegen in der Bibliothek und sind ab Stunde 2 verknüpft.')).toBeInTheDocument()
    await waitFor(async () => expect((await ladeJahresplaene())[0].reihen[0].stunden).toBe(4))
    const bib = await ladeBibliothekLokal()
    expect(bib.map((b) => [b.titel, b.fach, b.jahrgang])).toEqual(expect.arrayContaining([['Atmung', 'Biologie', '9'], ['Lunge', 'Biologie', '9'], ['Herz', 'Biologie', '9']]))
    const r = (await ladeJahresplaene())[0].reihen[0]
    expect(r.bibliothek?.map((id) => bib.find((b) => b.id === id)?.titel ?? '')).toEqual(['', 'Atmung', 'Lunge', 'Herz'])
    // einzeln: dieselbe Datei noch einmal an Stunde 1 – wird nicht verdoppelt
    fireEvent.click(await screen.findByRole('button', { name: 'Datei für Stunde 1' }))
    fireEvent.change(screen.getByTestId('stunde-datei'), { target: { files: [datei('Atmung', 'Atmung.lehrraum')] } })
    expect(await screen.findByText('„Atmung“ liegt in der Bibliothek und ist mit Stunde 1 verknüpft.')).toBeInTheDocument()
    await waitFor(async () => expect((await ladeJahresplaene())[0].reihen[0].bibliothek?.[0]).toBe(r.bibliothek?.[1]))
    expect(await ladeBibliothekLokal()).toHaveLength(3)
  })

  it('speichert eine neue Farbe der Reihe (Wert wird vor dem Speichern festgehalten)', async () => {
    await vorbereiten()
    zeige()
    await screen.findByText(/Reihe r-a · Stunde 3\/3/)
    const wahl = screen.getByRole('combobox', { name: 'Farbe von Reihe r-a' }) as HTMLSelectElement
    const neu = [...wahl.options].map((o) => o.value).find((v) => v !== wahl.value)!
    fireEvent.change(wahl, { target: { value: neu } })
    await waitFor(async () => expect((await ladeJahresplaene())[0].reihen[0].farbe).toBe(neu))
    await waitFor(() => expect((screen.getByRole('combobox', { name: 'Farbe von Reihe r-a' }) as HTMLSelectElement).value).toBe(neu))
  })

  it('spielt eine einzelne Reihe ein: ersetzt nur diese Reihe, der Rest bleibt', async () => {
    await vorbereiten()
    zeige()
    await screen.findByText(/Reihe r-a · Stunde 3\/3/)
    const inhalt = JSON.stringify({ schema: 'lehrraum/reihe-datei', version: 1, schuljahr: '2026/27', klasse: '9a', fach: 'Biologie',
      reihe: { id: 'r-x', titel: 'Reihe r-b', stunden: 2, stichworte: ['Mikroskop', 'Zellen zeichnen'] } })
    fireEvent.change(screen.getByTestId('jahresplan-datei'), { target: { files: [new File([inhalt], 'reihe.json')] } })
    const karte = await screen.findByRole('region', { name: 'Datei einspielen' })
    expect(within(karte).getByText(/Ersetzt die Reihe „Reihe r-b“ an ihrer Stelle/)).toBeInTheDocument()
    fireEvent.click(within(karte).getByRole('button', { name: 'Übernehmen' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Datei einspielen' })).toBeNull())
    const [p] = await ladeJahresplaene()
    expect(p.reihen.map((r) => [r.id, r.stunden, r.stichworte])).toEqual([['r-a', 3, []], ['r-b', 2, ['Mikroskop', 'Zellen zeichnen']]])
    // Ohne Jahresplan für die Klasse: Hinweis, Übernehmen gesperrt
    fireEvent.change(screen.getByTestId('jahresplan-datei'), { target: { files: [new File([inhalt.replace('"9a"', '"5c"')], 'reihe.json')] } })
    const karte2 = await screen.findByRole('region', { name: 'Datei einspielen' })
    expect(within(karte2).getByText(/gibt es in 2026\/27 keinen Jahresplan/)).toBeInTheDocument()
    expect(within(karte2).getByRole('button', { name: 'Übernehmen' })).toBeDisabled()
    fireEvent.click(within(karte2).getByRole('button', { name: 'Abbrechen' }))
    expect(await screen.findByRole('button', { name: 'Fällt aus' })).toBeInTheDocument()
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

describe('Jahresplanung – neue Klasse (Z7)', () => {
  it('bietet einer Klasse ohne Plan den Plan der Parallelklasse an und übernimmt ihn ohne Haken', async () => {
    await vorbereiten()
    const neu: Klasse = neueKlasse({ bezeichnung: '9b', fach: 'Biologie', jahrgang: '' })
    await speichereKlasse(neu)
    await speichereKlasse(neueKlasse({ bezeichnung: '9c', fach: 'Sport', jahrgang: '9' }))
    zeige()
    const abschnitt = (await screen.findByRole('heading', { name: 'Klassen ohne Jahresplan' })).closest('section')!
    expect(within(abschnitt).getByRole('combobox', { name: 'Plan für 9b Biologie' })).toHaveDisplayValue('9a Biologie (2026/27)')
    // Sport: kein passender Plan – steht unter „Ohne passenden Plan“ mit „Leeren Plan anlegen“
    expect(within(abschnitt).getByText('Ohne passenden Plan zum Übernehmen (1)')).toBeInTheDocument()
    expect(within(abschnitt).getByRole('button', { name: 'Leeren Plan für 9c Sport anlegen' })).toBeInTheDocument()
    fireEvent.click(within(abschnitt).getByRole('button', { name: 'Plan für 9b Biologie übernehmen' }))
    await waitFor(async () => expect((await ladeJahresplaene()).some((p) => p.klasseId === neu.id)).toBe(true))
    const p = (await ladeJahresplaene()).find((x) => x.klasseId === neu.id)!
    expect(p.reihen.map((r) => r.id)).toEqual(['r-a', 'r-b'])
    expect(p.reihen.some((r) => r.erledigt?.some(Boolean))).toBe(false)
    await waitFor(() => expect(screen.queryByRole('combobox', { name: 'Plan für 9b Biologie' })).toBeNull())
    expect((await screen.findAllByText('Nur Klassen aus dem Notenbuch haben einen Stundenplan.')).length).toBe(1) // der neue Plan steht im Jahresband
  })

  it('zeigt jede Klasse ohne Plan – auch ohne passende Vorlage – und legt einen leeren Plan an', async () => {
    await vorbereiten()
    const zehn: Klasse = neueKlasse({ bezeichnung: '10c', fach: 'Biologie', jahrgang: '' })
    await speichereKlasse(zehn)
    zeige()
    const abschnitt = (await screen.findByRole('heading', { name: 'Klassen ohne Jahresplan' })).closest('section')!
    fireEvent.click(within(abschnitt).getByRole('button', { name: 'Leeren Plan für 10c Biologie anlegen' }))
    await waitFor(async () => expect((await ladeJahresplaene()).some((p) => p.klasseId === zehn.id)).toBe(true))
    const p = (await ladeJahresplaene()).find((x) => x.klasseId === zehn.id)!
    expect(p).toMatchObject({ schuljahr: '2026/27', fach: 'Biologie', jahrgang: '10', reihen: [] })
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Klassen ohne Jahresplan' })).toBeNull())
    // der leere Plan lässt sich mit „Reihe hinzufügen“ füllen
    const karte = (await screen.findByText(/0 Reihen/)).closest('details')!
    fireEvent.click(within(karte).getByRole('button', { name: /Reihe hinzufügen/ }))
    await waitFor(async () => expect((await ladeJahresplaene()).find((x) => x.klasseId === zehn.id)!.reihen.length).toBe(1))
  })
})

describe('Jahresplanung – an Termine anpassen', () => {
  it('passt die offenen Stunden nach Rückfrage an die Termine an; Abgehaktes bleibt', async () => {
    await vorbereiten()
    zeige()
    const karte = (await screen.findByText(/2 Reihen/)).closest('details')!
    fireEvent.click(karte.querySelector('summary')!)
    fireEvent.click(await within(karte).findByRole('button', { name: 'An Termine anpassen …' }))
    // 14 Termine ab heute, 4 offene Stunden → 13, einer bleibt frei
    expect(within(karte).getByText(/Die offenen Stunden \(4\) werden auf die 14 freien Termine ab heute verteilt: danach 13 Stunden, 1 bleiben/)).toBeInTheDocument()
    fireEvent.click(within(karte).getByRole('button', { name: 'Anpassen' }))
    await waitFor(async () => expect((await ladeJahresplaene())[0].reihen.map((r) => r.stunden)).toEqual([6, 9]))
    expect((await ladeJahresplaene())[0].reihen[0].erledigt).toEqual(['2027-01-11', '2027-01-14'])
    await waitFor(() => expect(screen.queryByRole('button', { name: 'An Termine anpassen …' })).toBeNull())
  })

  it('ein automatisch angelegter Plan aus einer Schulvorlage behält die Stunden der Vorlage (Anpassen nur auf Knopfdruck)', async () => {
    await vorbereiten(false)
    await speichereKalender(kalender)
    await speichereSchulvorlage({
      schema: 'lehrraum/schulvorlage', version: 1, id: 'bio-9', fach: 'Biologie', jahrgang: '9', quelle: 'Curriculum',
      reihen: [reihe('r-x', 5), reihe('r-y', 4)], geaendertAm: '2026-12-01T00:00:00.000Z',
    } as never)
    expect(await legePlaeneAusVorlagenAn('2027-01-18')).toBe(1)
    const p = (await ladeJahresplaene()).find((x) => x.klasseId === klasse.id)!
    expect(p).toMatchObject({ beginn: '2027-01-18' })
    expect(p.reihen.map((r) => r.stunden)).toEqual([5, 4])
  })
})

describe('Jahresplanung – Kalender des nächsten Schuljahrs', () => {
  it('spielt eine Datei nur mit dem Kalender ein; laufende Pläne bleiben', async () => {
    await vorbereiten()
    const vorher = await ladeJahresplaene()
    zeige()
    await screen.findByRole('heading', { name: 'Jahresband' })
    const kal = { schema: 'lehrraum/kalender', version: 1, schuljahr: '2027/28', von: '2027-08-19', bis: '2028-07-10', ferien: [{ titel: 'Herbstferien', von: '2027-10-16', bis: '2027-10-30' }], frei: [{ datum: '2028-05-01', titel: 'Tag der Arbeit' }] }
    const datei = { schema: 'lehrraum/jahresplan-datei', version: 1, kalender: kal, plaene: [] }
    fireEvent.change(screen.getByTestId('jahresplan-datei'), { target: { files: [new File([JSON.stringify(datei)], 'kalender.json', { type: 'application/json' })] } })
    const karte = await screen.findByRole('region', { name: 'Datei einspielen' })
    expect(within(karte).getByText(/enthält nur den Kalender/)).toBeInTheDocument()
    fireEvent.click(within(karte).getByRole('button', { name: 'Übernehmen' }))
    await waitFor(async () => expect(await ladeKalender('2027/28')).toMatchObject({ von: '2027-08-19', bis: '2028-07-10' }))
    // nur das Einfrieren beim Rechnen der Seite kommt hinzu; Reihen und Schuljahr bleiben
    expect((await ladeJahresplaene()).map((p) => [p.id, p.schuljahr, p.reihen])).toEqual(vorher.map((p) => [p.id, p.schuljahr, p.reihen]))
  })
})

describe('Jahresplanung – Schulvorlagen (Z8)', () => {
  const sv = (id: string, jahrgang: string, niveau?: 'gA' | 'eA') => ({
    schema: 'lehrraum/schulvorlage', version: 1, id, fach: 'Biologie', jahrgang, ...(niveau ? { niveau } : {}), quelle: 'Curriculum',
    reihen: [reihe('r-zelle', 5), reihe('r-gen', 4)], geaendertAm: '2026-12-01T00:00:00.000Z',
  })
  it('spielt Schulvorlagen ein: eindeutige Klasse bekommt sofort ihren Plan, mehrdeutige eine Auswahl', async () => {
    await vorbereiten()
    const zehn = neueKlasse({ bezeichnung: '10c', fach: 'Biologie', jahrgang: '' })
    const q1 = neueKlasse({ bezeichnung: 'Q1 Bio', fach: 'Biologie', jahrgang: '' })
    await speichereKlasse(zehn)
    await speichereKlasse(q1)
    zeige()
    await screen.findByRole('heading', { name: 'Klassen ohne Jahresplan' })
    const datei = { schema: 'lehrraum/schulvorlagen-datei', version: 1, vorlagen: [sv('bio-10', '10'), sv('bio-12-ga', '12', 'gA'), sv('bio-12-ea', '12', 'eA')] }
    fireEvent.change(screen.getByTestId('jahresplan-datei'), { target: { files: [new File([JSON.stringify(datei)], 'schulvorlagen.json', { type: 'application/json' })] } })
    const karte = await screen.findByRole('region', { name: 'Datei einspielen' })
    expect(within(karte).getByText(/3 Vorlagen: Biologie 10, Biologie 12 gA, Biologie 12 eA/)).toBeInTheDocument()
    fireEvent.click(within(karte).getByRole('button', { name: 'Übernehmen' }))
    // 10c: genau eine Vorlage → Plan ab heute
    await waitFor(async () => expect((await ladeJahresplaene()).some((p) => p.klasseId === zehn.id)).toBe(true))
    expect((await ladeJahresplaene()).find((p) => p.klasseId === zehn.id)).toMatchObject({ beginn: '2027-01-18', jahrgang: '10' })
    // Q1 Bio: gA oder eA? → Auswahl mit beiden Schulvorlagen
    const wahl = await screen.findByRole('combobox', { name: 'Plan für Q1 Bio Biologie' })
    expect([...wahl.querySelectorAll('option')].map((o) => o.textContent)).toEqual([
      'Schulvorlage Biologie 12 (gA)', 'Schulvorlage Biologie 12 (eA)', 'keinem – leerer Plan',
    ])
    fireEvent.change(wahl, { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Plan für Q1 Bio Biologie übernehmen' }))
    await waitFor(async () => expect((await ladeJahresplaene()).find((p) => p.klasseId === q1.id)).toMatchObject({ niveau: 'eA', beginn: '2027-01-18' }))
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Klassen ohne Jahresplan' })).toBeNull())
  })

  it('füllt einen schon angelegten leeren Plan aus der Schulvorlage, Notizen und Ausfälle bleiben', async () => {
    await vorbereiten()
    const zehn = neueKlasse({ bezeichnung: '10g2', fach: 'Biologie', jahrgang: '' })
    await speichereKlasse(zehn)
    await speichereSchulvorlage(sv('bio-10', '10') as never)
    // vor den Schulvorlagen leer angelegt (Nachtrag Z7) – die Automatik überschreibt ihn nicht
    await speichereJahresplan({ ...leererPlan(zehn, '2026/27', 'leer10'), protokoll: { '2027-01-25#0': { status: 'ausgefallen', notiz: 'Wandertag' } } })
    zeige()
    const karte = (await screen.findByText(/Noch keine Reihen/)).closest('details')!
    expect(karte).toHaveAttribute('open')
    expect(within(karte).getByText('Schulvorlage Biologie 10')).toBeInTheDocument()
    fireEvent.click(within(karte).getByRole('button', { name: 'Reihen übernehmen' }))
    await waitFor(async () => expect((await ladeJahresplaene()).find((p) => p.id === 'leer10')!.reihen.length).toBe(2))
    const p = (await ladeJahresplaene()).find((x) => x.id === 'leer10')!
    expect(p).toMatchObject({ klasseId: zehn.id, jahrgang: '10', beginn: '2027-01-18', protokoll: { '2027-01-25#0': { status: 'ausgefallen', notiz: 'Wandertag' } } })
    await waitFor(() => expect(screen.queryByText(/Noch keine Reihen/)).toBeNull())
  })
})
