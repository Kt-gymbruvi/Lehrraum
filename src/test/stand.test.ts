// SPEC-zeitstrahl, Etappe Z4: „Wir sind bei …“ – Stand der Reihen am heutigen Termin korrigieren (hinterher, voraus).
import { describe, expect, it } from 'vitest'
import { friereEin, nachDateiname, setzeStand, verknuepfeStunden, standIndex, standOptionen, termine, verteile, type Jahresplan, type Kalender, type Reihe } from '../kern/jahresplan.ts'
import type { Stundenplan } from '../kern/stundenplan.ts'

const kalender: Kalender = { schema: 'lehrraum/kalender', version: 1, schuljahr: '2026/27', von: '2027-01-11', bis: '2027-03-26', ferien: [], frei: [] }
// Montag und Donnerstag 1./2. Stunde: 11.01., 14.01., 18.01., 21.01., 25.01., 28.01., …
const stundenplan: Stundenplan[] = [{ ab: null, stunden: [{ von: '07:45', bis: '09:15' }], plan: { 'Mo-0': 'nb', 'Do-0': 'nb' } }]
const nb = new Set(['nb'])
const reihe = (id: string, mehr: Partial<Reihe> = {}): Reihe => ({
  id, titel: 'Reihe ' + id, stunden: 4, farbe: '#0f5c47', kc: [], stichworte: [1, 2, 3, 4].map((n) => `${id}${n}`), quelle: 'arbeitsplan', ...mehr,
})
const plan: Jahresplan = {
  schema: 'lehrraum/jahresplan', version: 1, id: 'plan1', schuljahr: '2026/27', klasseId: 'aaaa1111', fach: 'Biologie', jahrgang: '9',
  reihen: [reihe('ra'), reihe('rb'), reihe('rc')], sondertermine: [], protokoll: {}, geaendertAm: '2026-12-16T00:00:00.000Z',
}
const rechne = (p: Jahresplan) => verteile(p, termine(p, kalender, stundenplan, nb))
/** Plan wie am Tag `heute`: alles davor eingefroren */
function am(heute: string, p = plan) {
  const q = friereEin(p, rechne(p), heute, '2026-12-16T01:00:00.000Z')
  const z = rechne(q)
  return { p: q, z, i: standIndex(z) }
}
const bei = (p: Jahresplan, datum: string) => {
  const z = rechne(p).find((x) => x.termin.datum === datum)!
  return { reihe: z.reiheId, nr: z.nr, von: z.von, stichwort: z.stichwort }
}

describe('„Wir sind bei …“', () => {
  it('findet den Termin und bietet laufende, frühere und nächste Reihe an', () => {
    const { z, i, p } = am('2027-01-21') // a1–a3 gehalten, heute a4
    expect(z[i].termin.datum).toBe('2027-01-21')
    expect(standOptionen(p, z, i)).toEqual([
      { reiheId: 'ra', titel: 'Reihe ra', bis: 4 },
      { reiheId: 'rb', titel: 'Reihe rb', bis: 3 }, // von a bleibt mindestens eine Stunde
    ])
    expect(standOptionen(p, z, i + 1)).toEqual([]) // nur am ersten offenen Termin
    // ohne eingefrorene Vergangenheit: der erste Termin
    expect(standIndex(rechne(plan))).toBe(0)
  })

  it('hinterher in derselben Reihe: Platzhalter für die gehaltenen Stunden, die Reihe wird länger', () => {
    const { p, z, i } = am('2027-01-25') // a1–a4 gehalten, heute b1
    const neu = setzeStand(p, z, i, 'ra', 3, 'jetzt')
    expect(neu.reihen[0]).toMatchObject({ stunden: 6, stichworte: ['ra1', 'ra2', 'ra2 (Fortsetzung)', 'ra2 (Fortsetzung)', 'ra3', 'ra4'] })
    expect(bei(neu, '2027-01-25')).toEqual({ reihe: 'ra', nr: 5, von: 6, stichwort: 'ra3' })
    expect(bei(neu, '2027-02-01')).toMatchObject({ reihe: 'rb', nr: 1 }) // alles rückt nach
    expect(neu.geaendertAm).toBe('jetzt')
  })

  it('hinterher über die Grenze: gehaltene Stunden der späteren Reihe zählen zur früheren', () => {
    const { p, z, i } = am('2027-01-28') // a1–a4, b1 gehalten, heute b2
    const neu = setzeStand(p, z, i, 'ra', 4)
    expect(neu.protokoll['2027-01-25#0'].reiheId).toBe('ra') // b1 war in Wirklichkeit noch a
    expect(bei(neu, '2027-01-28')).toMatchObject({ reihe: 'ra', nr: 6, von: 6, stichwort: 'ra4' })
    expect(bei(neu, '2027-02-01')).toMatchObject({ reihe: 'rb', nr: 1, stichwort: 'rb1' })
  })

  it('voraus in derselben Reihe: übersprungene Stunden fallen weg', () => {
    const { p, z, i } = am('2027-01-25') // heute b1
    const neu = setzeStand(p, z, i, 'rb', 3)
    expect(neu.reihen[1]).toMatchObject({ stunden: 2, stichworte: ['rb3', 'rb4'] })
    expect(bei(neu, '2027-01-25')).toMatchObject({ reihe: 'rb', nr: 1, von: 2, stichwort: 'rb3' })
  })

  it('voraus in die nächste Reihe: die letzten Stunden gehören schon zu ihr', () => {
    const { p, z, i } = am('2027-01-21') // a1–a3 gehalten, heute a4
    const neu = setzeStand(p, z, i, 'rb', 2)
    expect(neu.protokoll['2027-01-18#0'].reiheId).toBe('rb')
    expect(neu.reihen[0]).toMatchObject({ stunden: 2, stichworte: ['ra1', 'ra2'] })
    expect(bei(neu, '2027-01-21')).toMatchObject({ reihe: 'rb', nr: 2, von: 4, stichwort: 'rb2' })
  })

  it('lehnt Unmögliches ab und lässt den Plan, wie er ist', () => {
    const { p, z, i } = am('2027-01-21')
    expect(setzeStand(p, z, i, 'ra', 4)).toBe(p) // schon so
    expect(setzeStand(p, z, i, 'rb', 4)).toBe(p) // von a bliebe nichts
    expect(setzeStand(p, z, i, 'rc', 1)).toBe(p) // zwei Reihen voraus
    expect(setzeStand(p, z, i, 'ra', 0)).toBe(p)
    expect(setzeStand(p, z, i + 1, 'ra', 2)).toBe(p) // nicht der heutige Termin
    // nächste Reihe mit „frühestens ab“ in der Zukunft wird nicht angeboten
    const mitAb = am('2027-01-21', { ...plan, reihen: [reihe('ra'), reihe('rb', { ab: '2027-03-01' }), reihe('rc')] })
    expect(standOptionen(mitAb.p, mitAb.z, mitAb.i).map((o) => o.reiheId)).toEqual(['ra'])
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
