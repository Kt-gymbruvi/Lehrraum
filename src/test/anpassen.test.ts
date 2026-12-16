// Stunden der Reihen an die Termine anpassen (Nachtrag zu Z8, Wunsch der Lehrkraft vom 16.12.2026)
import { describe, expect, it } from 'vitest'
import { passeAnTermine, stand, termine, verteile, type Jahresplan, type Kalender, type Reihe } from '../kern/jahresplan.ts'
import type { Stundenplan } from '../kern/stundenplan.ts'

const kalender: Kalender = { schema: 'lehrraum/kalender', version: 1, schuljahr: '2026/27', von: '2027-01-11', bis: '2027-06-25', ferien: [], frei: [] }
const stunden = [{ von: '07:45', bis: '09:15' }, { von: '09:40', bis: '11:10' }]
// zwei Doppelstunden je Woche (Mo, Do): 24 Wochen → 48 Termine
const sp: Stundenplan[] = [{ ab: null, stunden, plan: { 'Mo-0': 'nb', 'Do-1': 'nb' } }]
const reihe = (id: string, n: number, mehr: Partial<Reihe> = {}): Reihe => ({
  id: 'r' + id, titel: 'Reihe ' + id, stunden: n, farbe: '#0f5c47', kc: [], stichworte: Array.from({ length: n }, (_, i) => `${id}${i + 1}`), quelle: 'arbeitsplan', ...mehr,
})
const plan = (reihen: Reihe[]): Jahresplan => ({
  schema: 'lehrraum/jahresplan', version: 2, id: 'p', schuljahr: '2026/27', klasseId: 'k', fach: 'Biologie', jahrgang: '10',
  reihen, sondertermine: [], protokoll: {}, geaendertAm: '2026-12-01T00:00:00.000Z',
})
const rechne = (p: Jahresplan, heute: string) => verteile(p, termine(p, kalender, sp, new Set(['nb'])), heute)

describe('An Termine anpassen', () => {
  it('streckt die Reihen im Verhältnis auf die Termine, 10 % bleiben frei; Stichworte verteilt', () => {
    const p = plan([reihe('a', 5), reihe('b', 5), reihe('c', 3), reihe('d', 2)])
    const heute = '2027-01-11'
    const z = rechne(p, heute)
    expect(z.filter((x) => x.termin.status === 'gehalten').length).toBe(48)
    const q = passeAnTermine(p, z, heute, 'jetzt')
    expect(q.reihen.map((r) => r.stunden)).toEqual([14, 14, 9, 6]) // 48 − 5 Puffer = 43
    expect(stand(q, rechne(q, heute), heute)).toMatchObject({ reserve: 5, passtNicht: [] })
    // Stichworte gestreckt: a1 an Stunde 1, a2 an Stunde 3 …, dazwischen leer
    expect(q.reihen[0].stichworte.slice(0, 4)).toEqual(['a1', '', 'a2', ''])
    expect(q.reihen[0].stichworte.filter(Boolean)).toEqual(['a1', 'a2', 'a3', 'a4', 'a5'])
    // schon angepasst → nichts ändert sich mehr
    expect(passeAnTermine(q, rechne(q, heute), heute)).toBe(q)
  })

  it('staucht bei zu wenig Terminen und legt Stichworte zusammen; jede Reihe behält eine Stunde', () => {
    const p = plan([reihe('a', 40), reihe('b', 20)])
    const heute = '2027-05-03' // noch 16 Termine
    const q = passeAnTermine(p, rechne(p, heute), heute, 'jetzt')
    expect(q.reihen.map((r) => r.stunden)).toEqual([9, 5]) // 16 − 2 Puffer = 14
    expect(q.reihen[1].stichworte[0]).toBe('b1 · b2 · b3 · b4')
    expect(q.reihen.flatMap((r) => r.stichworte.join(' · ').split(' · ')).filter(Boolean).length).toBe(60)
    const knapp = passeAnTermine(plan([reihe('a', 3), reihe('b', 3), reihe('c', 3)]), rechne(p, '2027-06-21'), '2027-06-21')
    expect(knapp.reihen.map((r) => r.stunden)).toEqual([1, 1, 1])
  })

  it('lässt Abgehaktes und fertige Reihen stehen und passt nur das offene Ende an', () => {
    const p = plan([
      reihe('a', 3, { erledigt: ['2027-01-11', '2027-01-14', '2027-01-18'] }),
      reihe('b', 4, { erledigt: ['2027-01-21'], bibliothek: ['', 'abcdef0123'] }),
      reihe('c', 4),
    ])
    const heute = '2027-01-25'
    const q = passeAnTermine(p, rechne(p, heute), heute, 'jetzt')
    expect(q.reihen[0]).toBe(p.reihen[0])
    expect(q.reihen[1].erledigt).toEqual(['2027-01-21'])
    expect(q.reihen[1].stichworte[0]).toBe('b1')
    // Termine ab 25.01.: 44 → 40 nutzbar, offen 3 (b) und 4 (c)
    expect(q.reihen[1].stunden - 1 + q.reihen[2].stunden).toBe(40)
    expect(q.reihen[1].bibliothek?.[1]).toBe('abcdef0123')
  })
})
