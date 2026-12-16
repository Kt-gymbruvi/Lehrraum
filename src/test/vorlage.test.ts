// SPEC-zeitstrahl, Etappe Z7: neue Klasse ohne Plan – Plan einer passenden Klasse übernehmen.
import { describe, expect, it } from 'vitest'
import { fuelleLeerenPlan, jahrgangVon, klassenOhnePlan, laufendesSchuljahr, leererPlan, pruefeJahresplan, uebernehmeVorlage, vorlagenFuer, type Jahresplan, type Kalender, type Reihe } from '../kern/jahresplan.ts'

const reihe = (id: string, mehr: Partial<Reihe> = {}): Reihe => ({
  id, titel: 'Reihe ' + id, stunden: 3, farbe: '#0f5c47', kc: ['1.1'], stichworte: ['a', 'b', 'c'], quelle: 'arbeitsplan', ...mehr,
})
const plan = (id: string, klasseId: string, mehr: Partial<Jahresplan> = {}): Jahresplan => ({
  schema: 'lehrraum/jahresplan', version: 2, id, schuljahr: '2026/27', klasseId, fach: 'Biologie', jahrgang: '8',
  reihen: [reihe('ra')], sondertermine: [], protokoll: {}, geaendertAm: '2026-12-01T00:00:00.000Z', ...mehr,
})
const klasse = (id: string, bezeichnung: string, mehr: Partial<{ fach: string; jahrgang: string; archiviert: boolean }> = {}) => ({
  id, bezeichnung, fach: 'Biologie', jahrgang: '', archiviert: false, ...mehr,
})

describe('Plan für eine neue Klasse (Z7)', () => {
  it('liest den Jahrgang aus dem Feld oder der Bezeichnung', () => {
    expect(jahrgangVon({ bezeichnung: '8b', jahrgang: '' })).toBe('8')
    expect(jahrgangVon({ bezeichnung: '10a', jahrgang: '' })).toBe('10')
    expect(jahrgangVon({ bezeichnung: 'Q1', jahrgang: '' })).toBe('12')
    expect(jahrgangVon({ bezeichnung: '13 Bio gA', jahrgang: '' })).toBe('13')
    expect(jahrgangVon({ bezeichnung: 'AG', jahrgang: '7' })).toBe('7')
    expect(jahrgangVon({ bezeichnung: 'AG', jahrgang: '' })).toBe('')
  })

  it('schlägt Parallelklassen zuerst vor, dann frühere Jahre; nur gleiches Fach, Jahrgang und Niveau', () => {
    const plaene = [
      plan('alt', 'k-alt', { schuljahr: '2025/26', geaendertAm: '2025-12-01T00:00:00.000Z' }),
      plan('para', 'k-8a', { fach: 'Bio' }),
      plan('sport', 'k-8s', { fach: 'Sport' }),
      plan('neun', 'k-9a', { jahrgang: '9' }),
      plan('leer', 'k-8c', { reihen: [] }),
      plan('kuenftig', 'k-8d', { schuljahr: '2027/28' }),
    ]
    expect(vorlagenFuer(klasse('k-8b', '8b'), plaene, '2026/27').map((p) => p.id)).toEqual(['para', 'alt'])
    // schon ein Plan in diesem Schuljahr, archiviert oder ohne Jahrgang: nichts
    expect(vorlagenFuer(klasse('k-8a', '8a'), plaene, '2026/27')).toEqual([])
    expect(vorlagenFuer(klasse('k-8b', '8b', { archiviert: true }), plaene, '2026/27')).toEqual([])
    expect(vorlagenFuer(klasse('k-ag', 'AG'), plaene, '2026/27')).toEqual([])
    // Niveau: „13 Bio eA“ nimmt keinen gA-Plan, wohl aber einen ohne Angabe
    const q = [plan('ga', 'k-ga', { jahrgang: '13', niveau: 'gA' }), plan('ohne', 'k-x', { jahrgang: '12/13' })]
    expect(vorlagenFuer(klasse('k-ea', '13 Bio eA'), q, '2026/27').map((p) => p.id)).toEqual(['ohne'])
    expect(vorlagenFuer(klasse('k-g2', '13 Bio gA'), q, '2026/27').map((p) => p.id)).toEqual(['ga', 'ohne'])
  })

  it('übernimmt Reihen ohne Haken, Notizen und Klausuren; Tage nur aus demselben Schuljahr', () => {
    const vorlage = plan('para', 'k-8a', {
      ende: '2027-06-30', beginn: '2026-09-01', eingefrorenBis: '2027-01-10',
      reihen: [reihe('ra', { ab: '2027-02-01', erledigt: ['2026-09-01', '', ''], bibliothek: ['abcdef12'] })],
      sondertermine: [{ datum: '2027-03-01', titel: 'Klausur', art: 'klausur' }],
      protokoll: { '2026-09-01#0': { status: 'gehalten', notiz: 'Name eines Schülers' } },
    })
    const neu = uebernehmeVorlage(vorlage, 'k-8b', '2026/27', 'neu-1', '2026-12-16T00:00:00.000Z')
    expect(pruefeJahresplan(neu)).toEqual(neu)
    expect(neu).toMatchObject({ id: 'neu-1', klasseId: 'k-8b', schuljahr: '2026/27', ende: '2027-06-30', protokoll: {}, sondertermine: [] })
    expect(neu.beginn).toBeUndefined()
    expect(neu.eingefrorenBis).toBeUndefined()
    expect(neu.reihen[0]).toMatchObject({ ab: '2027-02-01', stichworte: ['a', 'b', 'c'], bibliothek: ['abcdef12'] })
    expect(neu.reihen[0].erledigt).toBeUndefined()
    // die Vorlage bleibt unverändert
    expect(vorlage.reihen[0].erledigt).toEqual(['2026-09-01', '', ''])
    // aus dem Vorjahr: keine Tage
    const alt = uebernehmeVorlage({ ...vorlage, schuljahr: '2025/26' }, 'k-8b', '2026/27', 'neu-2')
    expect(alt.ende).toBeUndefined()
    expect(alt.reihen[0].ab).toBeUndefined()
  })

  it('wählt das laufende Schuljahr nach dem Kalender', () => {
    const k = (schuljahr: string, von: string, bis: string): Kalender => ({ schema: 'lehrraum/kalender', version: 1, schuljahr, von, bis, ferien: [], frei: [] })
    const liste = [k('2026/27', '2026-08-01', '2027-07-07'), k('2027/28', '2027-08-19', '2028-06-30')]
    expect(laufendesSchuljahr(liste, '2026-12-16')).toBe('2026/27')
    expect(laufendesSchuljahr(liste, '2027-07-20')).toBe('2027/28') // Sommerferien: das kommende
    expect(laufendesSchuljahr(liste, '2029-01-01')).toBe('2027/28')
    expect(laufendesSchuljahr([], '2026-12-16')).toBeNull()
  })

  it('findet Klassen ohne Plan und legt einen leeren Plan an', () => {
    const plaene = [plan('p8a', 'k-8a')]
    const klassen = [klasse('k-8a', '8a'), klasse('k-10c', '10c'), klasse('k-alt', '7a', { archiviert: true })]
    expect(klassenOhnePlan(klassen, plaene, '2026/27').map((k) => k.id)).toEqual(['k-10c'])
    expect(klassenOhnePlan(klassen, plaene, '2027/28').map((k) => k.id)).toEqual(['k-8a', 'k-10c'])
    const leer = leererPlan(klasse('k-13', '13 Bio gA'), '2026/27', 'neu-3', '2026-12-16T00:00:00.000Z')
    expect(leer).toMatchObject({ klasseId: 'k-13', fach: 'Biologie', jahrgang: '13', niveau: 'gA', reihen: [], protokoll: {} })
    expect(pruefeJahresplan(leer)).toEqual(leer)
  })

  it('füllt nur einen leeren Plan; Kennung, Klasse, Ausfälle und Notizen bleiben', () => {
    const leer = { ...leererPlan(klasse('k-10', '10g2'), '2026/27', 'p10'), protokoll: { '2027-01-25#0': { status: 'ausgefallen' as const, notiz: 'Wandertag' } } }
    const vorlage = plan('sv-bio-10', '', { schuljahr: '', jahrgang: '10', reihen: [reihe('ra', { erledigt: ['2026-09-01'] }), reihe('rb')] })
    const voll = fuelleLeerenPlan(leer, vorlage, '2026-12-16', '2026-12-16T10:00:00.000Z')
    expect(voll).toMatchObject({ id: 'p10', klasseId: 'k-10', schuljahr: '2026/27', jahrgang: '10', beginn: '2026-12-16', protokoll: leer.protokoll })
    expect(voll.reihen.map((r) => r.id)).toEqual(['ra', 'rb'])
    expect(voll.reihen[0].erledigt).toBeUndefined()
    expect(pruefeJahresplan(voll)).not.toBeNull()
    // schon Reihen da → nichts wird überschrieben
    expect(fuelleLeerenPlan(voll, plan('x', 'k-x', { reihen: [reihe('rz')] }), null)).toBe(voll)
  })
})
