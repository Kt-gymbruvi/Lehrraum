import { describe, expect, it } from 'vitest'
import { klassenfunkBeitritt, klassenfunkLeiten, pruefePin, pruefePraesentationen, pruefeSitzungen } from '../kern/klassenfunk.ts'

const ID = '0f1e2d3c-4b5a-4968-8776-655443322110'

describe('Klassenfunk aus der Tafel', () => {
  it('prüft PIN und baut Adressen nur aus geprüften Werten', () => {
    expect(pruefePin('123456')).toBe('123456')
    for (const x of ['12345', '1234567', 'abcdef', 123456, null, '12345 ']) expect(pruefePin(x)).toBeNull()
    expect(klassenfunkBeitritt('123456')).toBe('/Klassenfunk/#/mitmachen?pin=123456')
    expect(klassenfunkBeitritt('1&x=2')).toBe('/Klassenfunk/#/mitmachen?pin=')
    expect(klassenfunkLeiten(ID)).toBe(`/Klassenfunk/#/leiten/sitzung/${ID}`)
    expect(() => klassenfunkLeiten('../../boese')).toThrow()
  })

  it('prüft Präsentationen und Sitzungen vom Server', () => {
    expect(pruefePraesentationen([{ id: ID, titel: 'Einstieg Zelle' }, { id: 'x', titel: 'kaputt' }, { id: ID }, null])).toEqual([{ id: ID, titel: 'Einstieg Zelle' }])
    expect(pruefeSitzungen([{ id: ID, titel: 'Einstieg', pin: '012345' }, { id: ID, titel: 'ohne PIN', pin: '12' }])).toEqual([{ id: ID, titel: 'Einstieg', pin: '012345' }])
    expect(pruefeSitzungen('nein')).toEqual([])
  })
})
