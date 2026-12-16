// Thema der Stunde für die Startseite (SPEC-thema-startseite, T1)
import { describe, expect, it } from 'vitest'
import { termine, verteile, type Jahresplan, type Kalender, type Reihe } from '../kern/jahresplan.ts'
import { pruefeThemen, themenAus, THEMEN_SCHLUESSEL } from '../kern/startseite.ts'
import type { Stundenplan } from '../kern/stundenplan.ts'
import { kennungAusNotenbuch, neueKlasse } from '../kern/klassen.ts'
import { speichereKlasse, vorgang } from '../speicher/datenbank.ts'
import { ladeThemen, merkeAusNotenbuch, merkeThemen, speichereJahresplan, speichereKalender } from '../speicher/jahresplan.ts'

const kalender: Kalender = { schema: 'lehrraum/kalender', version: 1, schuljahr: '2026/27', von: '2027-01-11', bis: '2027-03-26', ferien: [], frei: [] }
const stunden = [{ von: '07:45', bis: '09:15' }, { von: '09:40', bis: '11:10' }]
const sp: Stundenplan[] = [{ ab: null, stunden, plan: { 'Mo-0': 'nbeins', 'Mo-1': 'nbzwei' } }]
const reihe = (id: string, n: number, mehr: Partial<Reihe> = {}): Reihe => ({ id, titel: 'Reihe ' + id, stunden: n, farbe: '#0f5c47', kc: [], stichworte: ['Einstieg', 'Versuch'], quelle: 'arbeitsplan', ...mehr })
const plan = (id: string, klasseId: string, mehr: Partial<Jahresplan> = {}): Jahresplan => ({
  schema: 'lehrraum/jahresplan', version: 2, id, schuljahr: '2026/27', klasseId, fach: 'Biologie', jahrgang: '9',
  reihen: [reihe('r-a', 2, { erledigt: ['2027-01-11'] }), reihe('r-b', 3)], sondertermine: [], protokoll: { '2027-01-25#0': { status: 'ausgefallen', notiz: 'Max krank' } }, geaendertAm: '2026-12-01T00:00:00.000Z', ...mehr,
})

describe('Thema der Stunde (T1)', () => {
  it('bildet die Termine der nächsten 14 Tage mit Reihe, Stunde und Stichwort – ohne Notizen', () => {
    const p = plan('p1', 'k1')
    const z = verteile(p, termine(p, kalender, sp, new Set(['nbeins'])), '2027-01-18')
    const t = themenAus([{ plan: p, notenbuch: 'nbeins', zuteilung: z }], sp, '2027-01-18', '2027-01-18T07:00:00.000Z')
    expect(t.termine.map((x) => x.datum)).toEqual(['2027-01-18', '2027-01-25', '2027-02-01'])
    expect(t.termine[0]).toEqual({ notenbuch: 'nbeins', datum: '2027-01-18', platz: 0, beginn: '07:45', ende: '09:15', status: 'gehalten', reihe: 'Reihe r-a', nr: 2, von: 2, farbe: '#0f5c47', stichwort: 'Versuch' })
    expect(t.termine[1]).toEqual({ notenbuch: 'nbeins', datum: '2027-01-25', platz: 0, beginn: '07:45', ende: '09:15', status: 'ausgefallen' })
    expect(JSON.stringify(t)).not.toContain('Max')
    expect(pruefeThemen(t)).toEqual(t)
    expect(pruefeThemen({ ...t, version: 2 })).toBeNull()
    expect(pruefeThemen({ ...t, termine: [{ notenbuch: 'x', datum: 'morgen', platz: 0, status: 'gehalten' }] })!.termine).toEqual([])
  })

  it('schreibt die Vorschau aller Klassen aus dem Notenbuch ins Lager „einstellungen“', async () => {
    for (const [nb, name] of [['nbeins', '9a'], ['nbzwei', '9b']]) {
      await speichereKlasse({ ...neueKlasse({ bezeichnung: name, fach: 'Biologie', jahrgang: '9' }), id: kennungAusNotenbuch(nb), herkunft: { notenbuch: nb } })
    }
    await speichereKlasse(neueKlasse({ bezeichnung: 'AG', fach: 'Biologie', jahrgang: '' })) // ohne Notenbuch: nicht dabei
    await merkeAusNotenbuch({ schema: 'notenbuch/namen', version: 2, klassen: [], stundenplaene: sp })
    await speichereKalender(kalender)
    await speichereJahresplan(plan('p1', kennungAusNotenbuch('nbeins')))
    await speichereJahresplan(plan('p2', kennungAusNotenbuch('nbzwei'), { protokoll: {} }))
    await merkeThemen('2027-01-18', '2027-01-18T07:00:00.000Z')
    const t = await ladeThemen()
    expect(t!.termine.filter((x) => x.datum === '2027-01-18').map((x) => [x.notenbuch, x.platz, x.stichwort])).toEqual([['nbeins', 0, 'Versuch'], ['nbzwei', 1, 'Versuch']])
    // so liest die Startseite: roh aus dem Lager
    const roh = await vorgang<{ schema: string }>('einstellungen', 'readonly', (l) => l.get(THEMEN_SCHLUESSEL))
    expect(roh.schema).toBe('lehrraum/startseite-themen')
  })
})
