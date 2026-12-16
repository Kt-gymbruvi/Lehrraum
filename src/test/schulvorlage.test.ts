// SPEC-zeitstrahl, Etappe Z8: Schulvorlagen aus den Curricula – Prüfung, Zuordnung, automatischer Plan.
import { describe, expect, it } from 'vitest'
import { pruefeJahresplan, type Kalender, type Reihe } from '../kern/jahresplan.ts'
import {
  automatischePlaene, autoPlanId, passendeSchulvorlagen, planAusSchulvorlage, pruefeSchulvorlage, pruefeSchulvorlagenDatei, vorlageIdAus, vorlageKennung,
  type Schulvorlage,
} from '../kern/schulvorlage.ts'

const reihe = (id: string, mehr: Partial<Reihe> = {}): Reihe => ({ id, titel: 'Reihe ' + id, stunden: 3, farbe: '#0f5c47', kc: [], stichworte: ['a', 'b'], quelle: 'arbeitsplan', ...mehr })
const vorlage = (id: string, jahrgang: string, mehr: Partial<Schulvorlage> = {}): Schulvorlage => ({
  schema: 'lehrraum/schulvorlage', version: 1, id, fach: 'Biologie', jahrgang, quelle: 'Curriculum', reihen: [reihe('ra'), reihe('rb')],
  geaendertAm: '2026-12-16T00:00:00.000Z', ...mehr,
})
const kalender: Kalender = { schema: 'lehrraum/kalender', version: 1, schuljahr: '2026/27', von: '2026-08-13', bis: '2027-07-07', ferien: [], frei: [] }
const klasse = (id: string, bezeichnung: string, mehr: Partial<{ fach: string; jahrgang: string; archiviert: boolean }> = {}) => ({
  id, bezeichnung, fach: 'Biologie', jahrgang: '', archiviert: false, ...mehr,
})
const alle = [vorlage('bio-5', '5'), vorlage('bio-10', '10'), vorlage('bio-12-ga', '12', { niveau: 'gA' }), vorlage('bio-12-ea', '12', { niveau: 'eA' })]

describe('Schulvorlagen (Z8)', () => {
  it('prüft Vorlage und Datei; Haken, Bibliothek und Tage fallen weg', () => {
    const roh = { ...vorlage('bio-5', '5'), reihen: [{ ...reihe('ra'), erledigt: ['2026-09-01'], ab: '2026-09-01', bibliothek: ['abcdef12'] }] }
    const v = pruefeSchulvorlage(roh)!
    expect(v.reihen[0]).not.toHaveProperty('erledigt')
    expect(v.reihen[0]).not.toHaveProperty('ab')
    expect(v.reihen[0]).not.toHaveProperty('bibliothek')
    expect(pruefeSchulvorlage({ ...roh, reihen: [] })).toBeNull()
    expect(pruefeSchulvorlage({ ...roh, id: 'Bio 5' })).toBeNull()
    expect(pruefeSchulvorlage({ ...roh, jahrgang: '' })).toBeNull()
    const d = pruefeSchulvorlagenDatei({ schema: 'lehrraum/schulvorlagen-datei', version: 1, vorlagen: [roh, roh, { kaputt: true }] })!
    expect(d.vorlagen.map((x) => x.id)).toEqual(['bio-5'])
    expect(pruefeSchulvorlagenDatei({ schema: 'lehrraum/jahresplan-datei', version: 1, vorlagen: [roh] })).toBeNull()
    expect(vorlageIdAus(vorlageKennung('bio-12-ea')!)).toBe('bio-12-ea')
  })

  it('ordnet nach Fach, Jahrgang und Niveau zu', () => {
    expect(passendeSchulvorlagen(klasse('k1', '10c'), alle).map((v) => v.id)).toEqual(['bio-10'])
    expect(passendeSchulvorlagen(klasse('k2', '10 Bio'), alle).map((v) => v.id)).toEqual(['bio-10'])
    expect(passendeSchulvorlagen(klasse('k3', '12 Bio eA'), alle).map((v) => v.id)).toEqual(['bio-12-ea'])
    expect(passendeSchulvorlagen(klasse('k4', 'Q1 Bio'), alle).map((v) => v.id)).toEqual(['bio-12-ga', 'bio-12-ea']) // ohne Niveau: beide
    expect(passendeSchulvorlagen(klasse('k5', '10c', { fach: 'Sport' }), alle)).toEqual([])
    expect(passendeSchulvorlagen(klasse('k6', '10c', { archiviert: true }), alle)).toEqual([])
  })

  it('legt Pläne nur bei genau einer passenden Vorlage an – mitten im Jahr ab heute, mit gleicher Kennung auf jedem Gerät', () => {
    const klassen = [klasse('k10', '10c'), klasse('kq', 'Q1 Bio'), klasse('ks', '5a', { fach: 'Sport' }), klasse('k5', '5a'), klasse('kalt', '5b', { archiviert: true })]
    const vorhanden = [{ ...planAusSchulvorlage(alle[0], 'k5', kalender, '2026-08-01'), id: 'schon' }]
    const neu = automatischePlaene(klassen, vorhanden, alle, kalender, '2026-12-16', '2026-12-16T10:00:00.000Z')
    expect(neu.map((p) => p.klasseId)).toEqual(['k10'])
    const p = neu[0]
    expect(pruefeJahresplan(p)).toEqual(p)
    expect(p).toMatchObject({ id: autoPlanId('k10', '2026/27'), schuljahr: '2026/27', fach: 'Biologie', jahrgang: '10', beginn: '2026-12-16', protokoll: {} })
    expect(p.reihen.map((r) => r.id)).toEqual(['ra', 'rb'])
    expect(autoPlanId('k10', '2026/27')).toBe(autoPlanId('k10', '2026/27'))
    expect(autoPlanId('k10', '2026/27')).not.toBe(autoPlanId('k11', '2026/27'))
    // vor Schuljahresbeginn: kein Beginn; nach dem Schuljahr: nichts
    expect(automatischePlaene(klassen, vorhanden, alle, kalender, '2026-08-01')[0]).not.toHaveProperty('beginn')
    expect(automatischePlaene(klassen, vorhanden, alle, kalender, '2027-07-20')).toEqual([])
  })
})
