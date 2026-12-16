// SPEC-zeitstrahl, Etappe Z6: Stunden der Reihen abhaken – die erste offene ist die aktuelle, offene rücken nach.
// Dazu Z5: Stunden aus Dateien.
import { describe, expect, it } from 'vitest'
import {
  abgehakt, abhakDatum, aktuelleReihe, ersteOffene, fuegeReiheEin, fuehrePlaeneZusammen, friereEin, hakeAb, nachDateiname, pruefeJahresplan,
  pruefeJahresplanDatei, setzeStunde, stand, termine, verknuepfeStunden, verteile, type Jahresplan, type Kalender, type Reihe,
} from '../kern/jahresplan.ts'
import type { Stundenplan } from '../kern/stundenplan.ts'

const kalender: Kalender = { schema: 'lehrraum/kalender', version: 1, schuljahr: '2026/27', von: '2027-01-11', bis: '2027-03-26', ferien: [], frei: [] }
// Montag und Donnerstag 1./2. Stunde: 11.01., 14.01., 18.01., 21.01., 25.01., 28.01., …
const stundenplan: Stundenplan[] = [{ ab: null, stunden: [{ von: '07:45', bis: '09:15' }], plan: { 'Mo-0': 'nb', 'Do-0': 'nb' } }]
const nb = new Set(['nb'])
const reihe = (id: string, mehr: Partial<Reihe> = {}): Reihe => ({
  id, titel: 'Reihe ' + id, stunden: 4, farbe: '#0f5c47', kc: [], stichworte: [1, 2, 3, 4].map((n) => `${id}${n}`), quelle: 'arbeitsplan', ...mehr,
})
const plan: Jahresplan = {
  schema: 'lehrraum/jahresplan', version: 2, id: 'plan1', schuljahr: '2026/27', klasseId: 'aaaa1111', fach: 'Biologie', jahrgang: '9',
  reihen: [reihe('ra'), reihe('rb'), reihe('rc')], sondertermine: [], protokoll: {}, geaendertAm: '2026-12-16T00:00:00.000Z',
}
const rechne = (p: Jahresplan, heute = '') => verteile(p, termine(p, kalender, stundenplan, nb), heute)
const mitHaken = (haken: Record<string, string[]>, p = plan): Jahresplan => ({ ...p, reihen: p.reihen.map((r) => (haken[r.id] ? { ...r, erledigt: haken[r.id] } : r)) })
/** „ra3“ = Stunde 3 von ra, „+“ = abgehakt, „-“ = vergangen ohne Haken, „·“ = frei */
const zeile = (p: Jahresplan, heute: string, n = 6) =>
  rechne(p, heute).slice(0, n).map((z) => (z.reiheId ? `${z.reiheId}${z.nr}${z.erledigt ? '+' : ''}` : z.vergangen ? '-' : '·'))

describe('Abhaken (Z6)', () => {
  it('vergangene Termine zeigen ihre Haken, ab heute rücken die offenen Stunden nach', () => {
    // 11.01. und 14.01. liegen zurück, heute ist der 18.01.
    expect(zeile(plan, '2027-01-18')).toEqual(['-', '-', 'ra1', 'ra2', 'ra3', 'ra4'])
    const zwei = mitHaken({ ra: ['2027-01-11', '2027-01-14'] })
    expect(zeile(zwei, '2027-01-18')).toEqual(['ra1+', 'ra2+', 'ra3', 'ra4', 'rb1', 'rb2'])
    // heute abgehakt: bleibt heute stehen, Morgiges rückt nicht vor
    const heute = hakeAb(zwei, 'ra', 3, '2027-01-18')
    expect(zeile(heute, '2027-01-18')).toEqual(['ra1+', 'ra2+', 'ra3+', 'ra4', 'rb1', 'rb2'])
    // nicht abgehakt: am nächsten Termin ist dieselbe Stunde wieder dran
    expect(zeile(zwei, '2027-01-21')).toEqual(['ra1+', 'ra2+', '-', 'ra3', 'ra4', 'rb1'])
    // nachgetragen an einem Tag: der Termin zeigt die letzte, nichts wird verschoben
    const nach = mitHaken({ ra: ['2027-01-18', '2027-01-18', '2027-01-18'] })
    expect(zeile(nach, '2027-01-18')).toEqual(['-', '-', 'ra3+', 'ra4', 'rb1', 'rb2'])
    // Lücke: die erste offene Stunde kommt zuerst
    expect(zeile(mitHaken({ ra: ['', '2027-01-14'] }), '2027-01-18')).toEqual(['-', 'ra2+', 'ra1', 'ra3', 'ra4', 'rb1'])
    // „frühestens ab“: Termine davor bleiben frei
    const ab = mitHaken({ ra: ['2027-01-11', '2027-01-11', '2027-01-14', '2027-01-14'] }, { ...plan, reihen: [plan.reihen[0], reihe('rb', { ab: '2027-01-25' }), plan.reihen[2]] })
    expect(zeile(ab, '2027-01-18')).toEqual(['ra2+', 'ra4+', '·', '·', 'rb1', 'rb2'])
    // ohne „heute“: alles gilt als künftig (wie bisher)
    expect(zeile(plan, '')).toEqual(['ra1', 'ra2', 'ra3', 'ra4', 'rb1', 'rb2'])
  })

  it('zwei Termine an einem Tag bekommen die letzten Haken des Tages der Reihe nach', () => {
    const doppelt: Stundenplan[] = [{ ab: null, stunden: [{ von: '07:45', bis: '09:15' }, { von: '09:40', bis: '11:10' }], plan: { 'Mo-0': 'nb', 'Mo-1': 'nb' } }]
    const p = mitHaken({ ra: ['2027-01-11'] })
    const z = verteile(p, termine(p, kalender, doppelt, nb), '2027-01-11').slice(0, 3)
    expect(z.map((x) => `${x.reiheId}${x.nr}${x.erledigt ? '+' : ''}`)).toEqual(['ra1+', 'ra2', 'ra3'])
  })

  it('abhaken und Haken wegnehmen; Tag ohne Termin; erste offene Stunde', () => {
    const p = hakeAb(plan, 'ra', 2, '2027-01-14', '2026-12-17T00:00:00.000Z')
    expect(p.reihen[0].erledigt).toEqual(['', '2027-01-14'])
    expect(p.geaendertAm).toBe('2026-12-17T00:00:00.000Z')
    expect(hakeAb(p, 'ra', 2, '2027-01-14')).toBe(p) // unverändert
    expect(hakeAb(p, 'ra', 5, '2027-01-14')).toBe(p) // gibt es nicht
    expect(hakeAb(p, 'xx', 1, '2027-01-14')).toBe(p)
    expect(hakeAb(p, 'ra', 1, 'gestern')).toBe(p)
    expect(hakeAb(p, 'ra', 2, null).reihen[0].erledigt).toBeUndefined()
    expect(ersteOffene(p.reihen[0])).toBe(1)
    expect(abgehakt(p.reihen[0])).toBe(1)
    const fertig = mitHaken({ ra: ['2027-01-11', '2027-01-11', '2027-01-11', '2027-01-11'] })
    expect(ersteOffene(fertig.reihen[0])).toBe(0)
    expect(aktuelleReihe(fertig)?.id).toBe('rb')
    // Haken aus der Liste: der letzte Termin bis heute, am Dienstag also der Montag
    expect(abhakDatum(rechne(plan, '2027-01-19'), '2027-01-19')).toBe('2027-01-18')
    expect(abhakDatum(rechne(plan, '2027-01-18'), '2027-01-18')).toBe('2027-01-18')
    expect(abhakDatum(rechne(plan, '2027-01-04'), '2027-01-04')).toBe('2027-01-04')
    // weniger Stunden: Haken dahinter fallen weg; bleibt beim Speichern erhalten
    const lang = mitHaken({ ra: ['2027-01-11', '2027-01-11', '2027-01-11', '2027-01-11'] })
    expect(pruefeJahresplan(JSON.parse(JSON.stringify(lang)))).toEqual(lang)
    expect(setzeStunde(lang, 'ra', 1, { stichwort: 'neu' }).reihen[0].erledigt).toHaveLength(4)
  })

  it('Stand: Reserve und nicht Untergebrachtes zählen nur offene Stunden ab heute', () => {
    const p = mitHaken({ ra: ['2027-01-11', '2027-01-14'] })
    const s = stand(p, rechne(p, '2027-01-18'), '2027-01-18')
    // 20 Termine ab heute (18.01.–25.03.), 10 offene Stunden
    expect(s.reserve).toBe(10)
    expect(s.passtNicht).toEqual([])
    expect(s.naechster?.termin.datum).toBe('2027-01-18')
    const voll = { ...p, reihen: [...p.reihen, reihe('rd', { stunden: 20 })] }
    expect(stand(voll, rechne(voll, '2027-01-18'), '2027-01-18').passtNicht).toEqual(['rd'])
  })

  it('Version 1 wird zu Version 2: bis gestern Gehaltenes ist abgehakt, „Nicht fertig“ fällt weg', () => {
    const alt = {
      ...plan, version: 1, eingefrorenBis: '2027-01-17',
      protokoll: {
        '2027-01-14#0': { status: 'gehalten', reiheId: 'ra' },
        '2027-01-11#0': { status: 'gehalten', reiheId: 'ra', notiz: 'Start' },
        '2027-01-18#0': { status: 'gehalten', verlaengert: { reiheId: 'ra', nr: 3 } },
        '2027-01-21#0': { status: 'gehalten', reiheId: 'rb', notiz: 'später' },
      },
    }
    const neu = pruefeJahresplan(JSON.parse(JSON.stringify(alt)))!
    expect(neu.version).toBe(2)
    expect(neu.reihen[0].erledigt).toEqual(['2027-01-11', '2027-01-14'])
    expect(neu.reihen[1].erledigt).toBeUndefined() // 21.01. war noch nicht eingefroren
    expect(neu.protokoll).toEqual({
      '2027-01-14#0': { status: 'gehalten' },
      '2027-01-11#0': { status: 'gehalten', notiz: 'Start' },
      '2027-01-21#0': { status: 'gehalten', notiz: 'später' },
    })
    expect(zeile(neu, '2027-01-18')).toEqual(['ra1+', 'ra2+', 'ra3', 'ra4', 'rb1', 'rb2'])
    // Einfrieren schreibt keine Reihe mehr ins Protokoll
    const f = friereEin(neu, rechne(neu, '2027-01-19'), '2027-01-19')
    expect(f.protokoll['2027-01-18#0']).toEqual({ status: 'gehalten' })
  })

  it('Abgleich: Haken auf einem Gerät und Stichwort auf dem anderen bleiben beide', () => {
    const basis = mitHaken({ ra: ['2027-01-11'] })
    const hier = { ...hakeAb(basis, 'ra', 2, '2027-01-14'), geaendertAm: '2026-12-17T10:00:00.000Z' }
    const dort = { ...setzeStunde(basis, 'rb', 1, { stichwort: 'Neu' }), geaendertAm: '2026-12-17T11:00:00.000Z' }
    const z = fuehrePlaeneZusammen(basis, hier, dort)
    expect(z.reihen[0].erledigt).toEqual(['2027-01-11', '2027-01-14'])
    expect(z.reihen[1].stichworte[0]).toBe('Neu')
    // Haken dort weggenommen, hier nichts geändert → weg
    const weg = { ...hakeAb(basis, 'ra', 1, null), geaendertAm: '2026-12-17T09:00:00.000Z' }
    expect(fuehrePlaeneZusammen(basis, basis, weg).reihen[0].erledigt).toBeUndefined()
  })

  it('Dateien bringen keine Haken mit; eine ersetzte Reihe behält ihre Haken', () => {
    const datei = pruefeJahresplanDatei({ schema: 'lehrraum/jahresplan-datei', version: 1, kalender, plaene: [{ ...mitHaken({ ra: ['2027-01-11'] }), klasse: '9a' }] })!
    expect(datei.plaene[0].reihen[0].erledigt).toBeUndefined()
    const p = mitHaken({ ra: ['2027-01-11', '2027-01-14', '2027-01-18'] })
    const ersetzt = fuegeReiheEin(p, { reihe: { ...reihe('ra', { stunden: 2, erledigt: ['2027-01-04'] }), titel: 'Neu' }, farbeAngegeben: false }).plan
    expect(ersetzt.reihen[0]).toMatchObject({ titel: 'Neu', stunden: 2, erledigt: ['2027-01-11', '2027-01-14'] })
    const neu = fuegeReiheEin(p, { reihe: reihe('rz', { erledigt: ['2027-01-04'] }), farbeAngegeben: false }).plan
    expect(neu.reihen[3].erledigt).toBeUndefined()
  })
})

describe('Stunden aus Dateien (Z5)', () => {
  it('ordnet Dateinamen natürlich', () => {
    const namen = ['10_Abschluss.lehrraum', '2_Lunge.lehrraum', '1_atmung.lehrraum', '01b_Modell.lehrraum']
    expect(nachDateiname(namen.map((name) => ({ name }))).map((x) => x.name)).toEqual(['1_atmung.lehrraum', '01b_Modell.lehrraum', '2_Lunge.lehrraum', '10_Abschluss.lehrraum'])
  })

  it('verknüpft ab einer Stunde der Reihe nach; reichen die Stunden nicht, wird die Reihe länger', () => {
    const a = verknuepfeStunden(plan, 'ra', 2, ['aaaa1111', 'bbbb2222'], 'jetzt')
    expect(a.reihen[0]).toMatchObject({ stunden: 4, bibliothek: ['', 'aaaa1111', 'bbbb2222'] })
    expect(a.geaendertAm).toBe('jetzt')
    const b = verknuepfeStunden(plan, 'ra', 4, ['aaaa1111', 'bbbb2222', 'cccc3333'])
    expect(b.reihen[0]).toMatchObject({ stunden: 6, bibliothek: ['', '', '', 'aaaa1111', 'bbbb2222', 'cccc3333'] })
    expect(b.reihen[0].stichworte).toEqual(['ra1', 'ra2', 'ra3', 'ra4']) // Stichworte bleiben
    expect(verknuepfeStunden(plan, 'ra', 6, ['aaaa1111'])).toBe(plan) // Lücke
    expect(verknuepfeStunden(plan, 'xx', 1, ['aaaa1111'])).toBe(plan)
    expect(verknuepfeStunden(plan, 'ra', 1, [])).toBe(plan)
  })
})
