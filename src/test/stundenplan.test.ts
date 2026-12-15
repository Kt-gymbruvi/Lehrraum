// Auszug „namen“ Version 1 und 2: Stundenpläne mit „gültig ab“ (SPEC-auszug-namen-v2, Etappe N1).
// Gleiche Fälle wie gemeinsam/stundenplan.js der Startseite.
import { describe, expect, it } from 'vitest'
import { isoWoche, istDatum, lerngruppeAm, planAm, pruefeStundenplaene, type Stundenplan } from '../kern/stundenplan.ts'

const stunden = [{ von: '07:45', bis: '09:15' }, { von: '09:40', bis: '11:10' }]
const v1 = (plan: Record<string, string>) => ({ schema: 'notenbuch/namen', version: 1, klassen: [], stundenplan: { stunden, plan } })
const v2 = (stundenplaene: unknown[]) => ({ schema: 'notenbuch/namen', version: 2, klassen: [], stundenplaene })

describe('Stundenpläne prüfen', () => {
  it('macht aus Version 1 einen Plan ohne Anfang', () => {
    expect(pruefeStundenplaene(v1({ 'Mo-0': 'bio7b', 'Di-1@g': '__none', 'Sa-0': 'x', 'Mo-0@x': 'y' }))).toEqual([
      { ab: null, stunden, plan: { 'Mo-0': 'bio7b', 'Di-1@g': '__none' } },
    ])
    expect(pruefeStundenplaene({ schema: 'notenbuch/namen', version: 1, klassen: [] })).toEqual([])
  })

  it('liest Version 2: ungültige weg, sortiert, gleiches Datum nur einmal, höchstens 6', () => {
    const p = (ab: unknown, id: string) => ({ ab, stunden, plan: { 'Mo-0': id } })
    const plaene = pruefeStundenplaene(v2([p('2027-02-01', 'neu'), p(null, 'alt'), p('2027-02-30', 'falsch'), p('2027-02-01', 'doppelt'), p(undefined, 'ohne'), { ab: '2027-08-01' }]))
    expect(plaene.map((x) => [x.ab, x.plan['Mo-0']])).toEqual([[null, 'alt'], ['2027-02-01', 'neu']])
    const viele = pruefeStundenplaene(v2(Array.from({ length: 9 }, (_, i) => p(`2027-0${i + 1}-01`, 'k' + i))))
    expect(viele).toHaveLength(6)
  })

  it('lehnt fremde Schemata und unbekannte Versionen ab', () => {
    expect(pruefeStundenplaene({ schema: 'anders', version: 2, stundenplaene: [] })).toEqual([])
    expect(pruefeStundenplaene({ schema: 'notenbuch/namen', version: 3, stundenplaene: [{ ab: null, stunden, plan: {} }] })).toEqual([])
    expect(pruefeStundenplaene(null)).toEqual([])
  })

  it('setzt kaputte Zeiten auf null, Platznummern bleiben erhalten', () => {
    const [p] = pruefeStundenplaene(v1({}))
    expect(p.stunden).toHaveLength(2)
    const [q] = pruefeStundenplaene({ ...v1({}), stundenplan: { stunden: [{ von: '7', bis: '9:15' }, stunden[1]], plan: {} } })
    expect(q.stunden).toEqual([null, stunden[1]])
  })
})

describe('Welcher Plan gilt', () => {
  const alt: Stundenplan = { ab: null, stunden, plan: { 'Mo-0': 'alt' } }
  const neu: Stundenplan = { ab: '2027-02-01', stunden, plan: { 'Mo-0': 'neu', 'Mo-0@u': '__none' } }

  it('wechselt genau am Tag „ab“', () => {
    expect(planAm([alt, neu], '2027-01-31')).toBe(alt)
    expect(planAm([alt, neu], '2027-02-01')).toBe(neu)
    expect(planAm([neu], '2027-01-31')).toBeNull() // vor dem ersten Datum ohne Plan ohne Anfang: keiner
    expect(planAm([], '2027-02-01')).toBeNull()
  })

  it('findet die Lerngruppe: Woche vor jeder Woche, __none frei, Wochenende nichts', () => {
    // 01.02.2027 = Montag, KW 5 (ungerade) → frei; 08.02.2027 = KW 6 (gerade) → „neu“
    expect(lerngruppeAm([alt, neu], '2027-02-01', 0)).toBeNull()
    expect(lerngruppeAm([alt, neu], '2027-02-08', 0)).toBe('neu')
    expect(lerngruppeAm([alt, neu], '2027-01-25', 0)).toBe('alt')
    expect(lerngruppeAm([alt, neu], '2027-01-25', 1)).toBeNull()
    expect(lerngruppeAm([alt, neu], '2027-02-06', 0)).toBeNull() // Samstag
  })

  it('rechnet streng nach ISO-KW: auf KW 53 folgt KW 1 – zwei ungerade Wochen', () => {
    expect(isoWoche('2026-12-28')).toBe(53)
    expect(isoWoche('2027-01-04')).toBe(1)
    expect(isoWoche('2027-01-11')).toBe(2)
    const plan: Stundenplan = { ab: null, stunden, plan: { 'Mo-0@u': 'ungerade', 'Mo-0@g': 'gerade' } }
    expect(lerngruppeAm([plan], '2026-12-28', 0)).toBe('ungerade')
    expect(lerngruppeAm([plan], '2027-01-04', 0)).toBe('ungerade')
  })

  it('prüft Daten streng', () => {
    expect(istDatum('2027-02-28')).toBe(true)
    expect(istDatum('2027-02-29')).toBe(false)
    expect(istDatum('2028-02-29')).toBe(true)
    expect(istDatum('1.2.2027')).toBe(false)
  })
})
