// Zeitstrahl der Jahresplanung an der Tafel (SPEC-zeitstrahl, Etappen Z1 und Z6: Abhaken in der Karte)
import { configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from '../App.tsx'
import { termine, verteile, type Jahresplan, type Kalender, type Reihe } from '../kern/jahresplan.ts'
import { kennungAusNotenbuch, neueKlasse, type Klasse } from '../kern/klassen.ts'
import type { Stundenplan } from '../kern/stundenplan.ts'
import { neueBibStunde } from '../kern/bibliothek.ts'
import { abschnitte, beschriftung, hierIndex, planFuer, strahl } from '../kern/zeitstrahl.ts'
import { speichereBibStundeLokal, speichereKlasse } from '../speicher/datenbank.ts'
import { ladeJahresplaene, merkeAusNotenbuch, speichereJahresplan, speichereKalender } from '../speicher/jahresplan.ts'
import { Zeitstrahl } from '../tafel/Zeitstrahl.tsx'
import { vergissStift } from '../tafel/Zeichenflaeche.tsx'

configure({ asyncUtilTimeout: 4000 })

const kalender: Kalender = {
  schema: 'lehrraum/kalender', version: 1, schuljahr: '2026/27', von: '2027-01-11', bis: '2027-03-26',
  ferien: [{ titel: 'Halbjahresferien', von: '2027-02-01', bis: '2027-02-02' }], frei: [],
}
const stunden = [{ von: '07:45', bis: '09:15' }, { von: '09:40', bis: '11:10' }]
// Montag 1./2. jede Woche, Donnerstag 3./4. nur in gerader KW
const stundenplan: Stundenplan[] = [{ ab: null, stunden, plan: { 'Mo-0': 'nbeins', 'Do-1@g': 'nbeins' } }]
const reihe = (id: string, n: number, mehr: Partial<Reihe> = {}): Reihe => ({ id, titel: 'Reihe ' + id, stunden: n, farbe: '#0f5c47', kc: [], stichworte: [], quelle: 'arbeitsplan', ...mehr })
const klasse: Klasse = { ...neueKlasse({ bezeichnung: '9a', fach: 'Biologie', jahrgang: '9' }), id: kennungAusNotenbuch('nbeins'), herkunft: { notenbuch: 'nbeins' } }
const plan = (reihen: Reihe[], mehr: Partial<Jahresplan> = {}): Jahresplan => ({
  schema: 'lehrraum/jahresplan', version: 2, id: 'plan1', schuljahr: '2026/27', klasseId: klasse.id, fach: 'Biologie', jahrgang: '9',
  reihen, sondertermine: [], protokoll: {}, geaendertAm: '2026-12-15T00:00:00.000Z', ...mehr,
})
const auszug = { schema: 'notenbuch/namen', version: 2, klassen: [{ id: 'nbeins', name: '9a', fach: 'Biologie', archiviert: false, schueler: [] }], stundenplaene: stundenplan }
const zugeteilt = (p: Jahresplan) => verteile(p, termine(p, kalender, stundenplan, new Set(['nbeins'])))

/** Stunde 1 und 2 von r-a sind am 11. und 14.01. abgehakt */
const bisher = { erledigt: ['2027-01-11', '2027-01-14'] }

async function vorbereiten(p: Jahresplan | null = plan([reihe('r-a', 3, bisher), reihe('r-b', 3)])) {
  await speichereKlasse(klasse)
  await merkeAusNotenbuch(auszug)
  if (p) {
    await speichereKalender(kalender)
    await speichereJahresplan(p)
  }
}

// Heute: Montag, 18.01.2027 – 11.01. und 14.01. liegen zurück
beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-18T08:00:00') }))
afterEach(() => {
  vi.useRealTimers()
  localStorage.clear()
})

describe('Zeitstrahl – Logik', () => {
  it('Termine von links nach rechts, Ferien als Lücke, Monat am ersten Termin', () => {
    const teile = strahl(kalender, zugeteilt(plan([reihe('r-a', 3), reihe('r-b', 3)])))
    const art = teile.map((t) => (t.art === 'ferien' ? 'F' : t.z.termin.datum.slice(5)))
    expect(art.slice(0, 7)).toEqual(['01-11', '01-14', '01-18', '01-25', '01-28', 'F', '02-08'])
    const monate = teile.flatMap((t) => (t.art === 'termin' && t.monat ? [t.monat] : []))
    expect(monate).toEqual(['Jan', 'Feb', 'Mär'])
  })

  it('„Du bist hier“: heute bzw. der nächste Termin, der zählt; Reihen als Abschnitte über Ferien hinweg', () => {
    const p = plan([reihe('r-a', 4, { stichworte: ['', '', 'Enzyme'] }), reihe('r-b', 3)])
    const teile = strahl(kalender, zugeteilt(p))
    const i = hierIndex(teile, '2027-01-18')
    const t = teile[i]
    expect(t.art === 'termin' && t.z.termin.datum).toBe('2027-01-18')
    expect(t.art === 'termin' && beschriftung(p, t.z)).toBe('Reihe r-a · Stunde 3/4 · Enzyme')
    // Heute fällt aus → der nächste zählende Termin
    const aus = plan(p.reihen, { protokoll: { '2027-01-18#0': { status: 'ausgefallen' } } })
    const teile2 = strahl(kalender, zugeteilt(aus))
    const t2 = teile2[hierIndex(teile2, '2027-01-18')]
    expect(t2.art === 'termin' && t2.z.termin.datum).toBe('2027-01-25')
    // r-b beginnt am 28.01. und läuft über die Halbjahresferien
    const a = abschnitte(teile)
    expect(a.map((x) => x.reiheId)).toEqual(['r-a', 'r-b', null])
    expect(teile.slice(a[1].von, a[1].bis + 1).some((x) => x.art === 'ferien')).toBe(true)
    // Nach dem Schuljahr: der letzte Termin
    expect(hierIndex(teile, '2027-08-01')).toBe(teile.length - 1)
    expect(hierIndex([], '2027-01-18')).toBe(-1)
  })

  it('wählt den Plan des laufenden Schuljahrs, sonst den nächsten, sonst den letzten', () => {
    const k = (von: string, bis: string) => ({ plan: plan([]), kalender: { ...kalender, von, bis } })
    const alt = k('2025-08-01', '2026-07-01')
    const jetzt = k('2026-08-13', '2027-07-07')
    const naechstes = k('2027-08-20', '2028-07-01')
    expect(planFuer([naechstes, alt, jetzt], '2027-01-18')).toBe(jetzt)
    expect(planFuer([naechstes, alt], '2027-07-20')).toBe(naechstes)
    expect(planFuer([alt], '2027-07-20')).toBe(alt)
    expect(planFuer([], '2027-07-20')).toBeNull()
  })
})

describe('Zeitstrahl – Streifen', () => {
  it('zeigt „Heute“ mit Reihe und Stichwort; die Notiz erst nach einem Tipp', async () => {
    await vorbereiten(plan([reihe('r-a', 3, { ...bisher, stichworte: ['', '', 'Enzyme'] }), reihe('r-b', 3)], { protokoll: { '2027-01-18#0': { status: 'gehalten', notiz: 'Mikroskope fehlen' } } }))
    render(<Zeitstrahl klasse={klasse} beiStunde={() => undefined} />)
    const streifen = await screen.findByRole('region', { name: 'Jahresplan' })
    expect(await within(streifen).findByText('Heute')).toBeInTheDocument()
    expect(within(streifen).getByText('Reihe r-a · Stunde 3/3 · Enzyme')).toBeInTheDocument()
    expect(within(streifen).getByText('Reihe r-b')).toBeInTheDocument() // Titel über dem Abschnitt
    expect(screen.queryByText(/Mikroskope fehlen/)).toBeNull()
    const heute = within(streifen).getByRole('button', { name: /^Mo 18\.01\., 1\.\/2\. Stunde/ })
    expect(heute).toHaveAttribute('aria-current', 'step')
    fireEvent.click(heute)
    const karte = within(screen.getByRole('dialog', { name: 'Doppelstunde' }))
    expect(karte.getByText(/Mo 18\.01\. · 1\.\/2\. Stunde · 07:45/)).toBeInTheDocument()
    expect(karte.getByText('Notiz: Mikroskope fehlen')).toBeInTheDocument()
  })

  it('„Fällt aus“ an der heutigen Stunde: alles rückt nach; vergangene Stunden sind nicht änderbar', async () => {
    await vorbereiten()
    render(<Zeitstrahl klasse={klasse} beiStunde={() => undefined} />)
    const streifen = await screen.findByRole('region', { name: 'Jahresplan' })
    await within(streifen).findByText('Heute')
    fireEvent.click(within(streifen).getByRole('button', { name: /^Do 14\.01\./ }))
    expect(within(screen.getByRole('dialog')).queryByRole('button', { name: 'Fällt aus' })).toBeNull()
    fireEvent.click(within(streifen).getByRole('button', { name: /^Mo 18\.01\./ }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Fällt aus' }))
    await waitFor(async () => expect((await ladeJahresplaene())[0].protokoll['2027-01-18#0']).toMatchObject({ status: 'ausgefallen' }))
    expect(await within(streifen).findByText('Mo 25.01.')).toBeInTheDocument()
    expect(within(streifen).getByText('Reihe r-a · Stunde 3/3')).toBeInTheDocument()
    expect(within(streifen).getByRole('button', { name: /^Mo 18\.01\., 1\.\/2\. Stunde: fällt aus/ })).toBeInTheDocument()
  })

  it('hakt in der Karte die Stunden der Reihe ab; die erste offene ist aktuell, offene rücken nach', async () => {
    await vorbereiten(plan([reihe('r-a', 3, { ...bisher, stichworte: ['Atmung', 'Lunge', 'Herz'] }), reihe('r-b', 3)]))
    render(<Zeitstrahl klasse={klasse} beiStunde={() => undefined} />)
    const streifen = await screen.findByRole('region', { name: 'Jahresplan' })
    await within(streifen).findByText('Heute')
    fireEvent.click(within(streifen).getByRole('button', { name: /^Mo 18\.01\./ }))
    const liste = within(screen.getByRole('region', { name: 'Stunden von Reihe r-a abhaken' }))
    expect(liste.getByText(/2 von 3 abgehakt/)).toBeInTheDocument()
    expect(liste.getByRole('checkbox', { name: /1 Atmung/ })).toBeChecked()
    expect(liste.getByRole('checkbox', { name: /3 Herz.*aktuell/ })).not.toBeChecked()
    // heute Stunde 3 abhaken: bleibt heute, ab dem 21.01. kommt r-b
    fireEvent.click(liste.getByRole('checkbox', { name: /3 Herz/ }))
    await waitFor(async () => expect((await ladeJahresplaene())[0].reihen[0].erledigt).toEqual(['2027-01-11', '2027-01-14', '2027-01-18']))
    expect(await within(streifen).findByRole('button', { name: /^Mo 25\.01\., 1\.\/2\. Stunde: Reihe r-b · Stunde 1\/3/ })).toBeInTheDocument()
    expect(within(streifen).getAllByText('Reihe r-a · Stunde 3/3 · Herz · abgehakt').length).toBeGreaterThan(0)
    // Stunde 2 wieder öffnen: der 14.01. ist leer, Stunde 2 ist jetzt aktuell und kommt am 25.01.
    fireEvent.click(within(screen.getByRole('region', { name: 'Stunden von Reihe r-a abhaken' })).getByRole('checkbox', { name: /2 Lunge/ }))
    expect(await within(streifen).findByRole('button', { name: /^Do 14\.01\., 3\.\/4\. Stunde: nichts abgehakt/ })).toBeInTheDocument()
    expect(within(streifen).getByRole('button', { name: /^Mo 25\.01\., 1\.\/2\. Stunde: Reihe r-a · Stunde 2\/3 · Lunge/ })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Stunden von Reihe r-a abhaken' })).getByRole('checkbox', { name: /2 Lunge.*aktuell/ })).not.toBeChecked()
    // eine vergangene Doppelstunde: der Haken bekommt ihren Tag
    fireEvent.click(within(streifen).getByRole('button', { name: /^Do 14\.01\./ }))
    fireEvent.click(within(screen.getByRole('region', { name: 'Stunden von Reihe r-a abhaken' })).getByRole('checkbox', { name: /2 Lunge/ }))
    await waitFor(async () => expect((await ladeJahresplaene())[0].reihen[0].erledigt).toEqual(['2027-01-11', '2027-01-14', '2027-01-18']))
    // „Wir sind bei …“ und „Nicht fertig“ gibt es nicht mehr
    expect(screen.queryByRole('button', { name: /Wir sind bei|Nicht fertig/ })).toBeNull()
  })

  it('lange Reihe: die Karte zeigt nur einige Stunden um die aktuelle und blättert', async () => {
    const lang = reihe('r-a', 12, { erledigt: Array(7).fill('2027-01-11') })
    await vorbereiten(plan([lang, reihe('r-b', 3)]))
    render(<Zeitstrahl klasse={klasse} beiStunde={() => undefined} />)
    const streifen = await screen.findByRole('region', { name: 'Jahresplan' })
    await within(streifen).findByText('Heute')
    fireEvent.click(within(streifen).getByRole('button', { name: /^Mo 18\.01\./ }))
    const liste = () => within(screen.getByRole('region', { name: 'Stunden von Reihe r-a abhaken' }))
    const nummern = () => liste().getAllByRole('checkbox').map((c) => Number(c.closest('label')!.querySelector('b')!.textContent))
    expect(nummern()).toEqual([6, 7, 8, 9, 10, 11]) // jsdom: 768 px hoch → 6 Zeilen, Stunde 8 ist aktuell
    fireEvent.click(liste().getByRole('button', { name: 'Weitere Stunden' }))
    expect(nummern()).toEqual([7, 8, 9, 10, 11, 12])
    expect(liste().getByRole('button', { name: 'Weitere Stunden' })).toBeDisabled()
    fireEvent.click(liste().getByRole('button', { name: 'Frühere Stunden' }))
    fireEvent.click(liste().getByRole('button', { name: 'Frühere Stunden' }))
    expect(nummern()).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('„Auf die Tafel“ reicht die verknüpfte Stunde der Bibliothek weiter', async () => {
    const bib = neueBibStunde({ titel: 'Lungenmodell bauen', fach: 'Biologie', jahrgang: '9', format: '16:9', seiten: [{ id: 's1', elemente: [] }] })
    await speichereBibStundeLokal(bib)
    await vorbereiten(plan([reihe('r-a', 3, { ...bisher, bibliothek: ['', '', bib.id] }), reihe('r-b', 3)]))
    const eingefuegt: string[] = []
    render(<Zeitstrahl klasse={klasse} beiStunde={(s) => eingefuegt.push(s.titel)} />)
    const streifen = await screen.findByRole('region', { name: 'Jahresplan' })
    await within(streifen).findByText('Heute')
    fireEvent.click(within(streifen).getByRole('button', { name: /^Mo 18\.01\./ }))
    const karte = within(screen.getByRole('dialog'))
    expect(karte.getByText('Stunde: Lungenmodell bauen')).toBeInTheDocument()
    fireEvent.click(karte.getByRole('button', { name: /Auf die Tafel/ }))
    expect(eingefuegt).toEqual(['Lungenmodell bauen'])
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('ohne Plan bzw. ohne Stundenplan ein Hinweis mit Link', async () => {
    await vorbereiten(null)
    const { unmount } = render(<Zeitstrahl klasse={klasse} beiStunde={() => undefined} />)
    expect(await screen.findByText(/Für diese Klasse gibt es noch keinen Jahresplan/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Jahresplanung öffnen' })).toHaveAttribute('href', '#/jahresplan')
    unmount()
    await speichereKalender(kalender)
    await speichereJahresplan(plan([reihe('r-a', 3)]))
    await merkeAusNotenbuch({ ...auszug, stundenplaene: [] })
    render(<Zeitstrahl klasse={klasse} beiStunde={() => undefined} />)
    expect(await screen.findByText(/Kein Stundenplan aus dem Notenbuch/)).toBeInTheDocument()
  })
  it('Klasse steht in keinem Stundenplan: Hinweis statt „Schuljahr vorbei“', async () => {
    await vorbereiten()
    await merkeAusNotenbuch({ ...auszug, stundenplaene: [{ ab: null, stunden, plan: { 'Mo-0': 'nbandere' } }] })
    render(<Zeitstrahl klasse={klasse} beiStunde={() => undefined} />)
    expect(await screen.findByText(/9a Biologie steht im Stundenplan des Notenbuchs an keinem Schultag/)).toBeInTheDocument()
    expect(screen.queryByText('Schuljahr vorbei')).toBeNull()
  })
  it('ohne Plan, aber mit passendem Plan einer Parallelklasse: Hinweis aufs Übernehmen (Z7)', async () => {
    await vorbereiten(null)
    await speichereKalender(kalender)
    await speichereJahresplan(plan([reihe('r-a', 3)], { id: 'plan9b', klasseId: 'andere9b' }))
    render(<Zeitstrahl klasse={klasse} beiStunde={() => undefined} />)
    expect(await screen.findByText(/Den Plan einer passenden Klasse kannst du in der Jahresplanung übernehmen/)).toBeInTheDocument()
  })
})

describe('Zeitstrahl – Knopf in der Tafel', () => {
  beforeAll(() => {
    const ctx = new Proxy({}, { get: () => () => undefined, set: () => true })
    HTMLCanvasElement.prototype.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext']
    globalThis.Path2D = class {} as unknown as typeof Path2D
    HTMLElement.prototype.setPointerCapture = () => undefined
  })
  beforeEach(vergissStift)

  it('nur in der Tafel einer Klasse; blendet den Streifen ein und aus und merkt sich das', async () => {
    await vorbereiten()
    const zeige = (pfad: string) =>
      render(
        <MemoryRouter initialEntries={[pfad]}>
          <App />
        </MemoryRouter>,
      )
    const frei = zeige('/tafel')
    await screen.findByRole('button', { name: 'Präsentieren' })
    expect(screen.queryByRole('button', { name: 'Jahresplan' })).toBeNull()
    frei.unmount()

    const erste = zeige(`/tafel?klasse=${klasse.id}`)
    const knopf = await screen.findByRole('button', { name: 'Jahresplan' })
    expect(knopf).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByRole('region', { name: 'Jahresplan' })).toBeNull()
    fireEvent.click(knopf)
    expect(await within(await screen.findByRole('region', { name: 'Jahresplan' })).findByText('Reihe r-a · Stunde 3/3')).toBeInTheDocument()
    expect(knopf).toHaveAttribute('aria-pressed', 'true')
    erste.unmount()

    // beim nächsten Öffnen derselben Klasse wieder da
    zeige(`/tafel?klasse=${klasse.id}`)
    expect(await screen.findByRole('region', { name: 'Jahresplan' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Jahresplan' }))
    expect(screen.queryByRole('region', { name: 'Jahresplan' })).toBeNull()
  })
})
