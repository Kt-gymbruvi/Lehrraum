import { describe, expect, it } from 'vitest'
import {
  MAX_MATERIAL, filtereAngebote, mitOrdnung, pruefeWerte, materialAdresse, materialFuer, materialHinzu, materialWeg, pruefeAngebote, pruefeMaterial, stufeAusKlasse,
} from '../kern/material.ts'

describe('Material freigeben', () => {
  it('prüft die Liste vom Server und verwirft Ungültiges', () => {
    expect(pruefeMaterial(null)).toEqual([])
    expect(pruefeMaterial({ ordner: 'blut' })).toEqual([])
    expect(pruefeMaterial([
      { ordner: 'blut' }, { ordner: 'blut' }, { ordner: '../Quizzo' }, { ordner: 'https://x.de' }, { ordner: 'Blut' },
      { ordner: 'evo', gruppe: 'g2' }, { ordner: 'evo', gruppe: 'G 2' }, { ordner: 'evo', gruppe: 3 }, 'blut', null,
    ])).toEqual([{ ordner: 'blut' }, { ordner: 'evo', gruppe: 'g2' }])
    expect(pruefeMaterial(Array.from({ length: 20 }, (_, i) => ({ ordner: 'a' + i })))).toHaveLength(MAX_MATERIAL)
  })

  it('Schüler sehen Material für alle und das ihrer Gruppe, jeden Ordner einmal', () => {
    const m = [{ ordner: 'blut' }, { ordner: 'evo', gruppe: 'g2' }, { ordner: 'zelle', gruppe: 'g1' }, { ordner: 'evo', gruppe: 'g1' }]
    expect(materialFuer(m, null)).toEqual(['blut'])
    expect(materialFuer(m, 'g1')).toEqual(['blut', 'zelle', 'evo'])
    expect(materialFuer(m, 'g2')).toEqual(['blut', 'evo'])
  })

  it('hinzufügen und entfernen', () => {
    let m = materialHinzu([], 'evo', 'g1')
    m = materialHinzu(m, 'evo', 'g2')
    m = materialHinzu(m, 'evo', 'g2')
    expect(m).toEqual([{ ordner: 'evo', gruppe: 'g1' }, { ordner: 'evo', gruppe: 'g2' }])
    m = materialHinzu(m, 'evo') // für alle ersetzt die Gruppeneinträge
    expect(m).toEqual([{ ordner: 'evo' }])
    expect(materialHinzu(m, 'evo', 'g1')).toEqual([{ ordner: 'evo' }]) // schon für alle
    expect(materialHinzu(m, '../x')).toEqual(m)
    expect(materialWeg(m, { ordner: 'evo' })).toEqual([])
    const voll = Array.from({ length: MAX_MATERIAL }, (_, i) => ({ ordner: 'a' + i }))
    expect(materialHinzu(voll, 'neu')).toEqual(voll)
  })

  it('Adresse nur aus dem Ordner, gleiche Herkunft', () => {
    expect(materialAdresse('blut')).toBe('/lernen/blut/?blatt')
  })

  it('Angebote prüfen und filtern', () => {
    const a = pruefeAngebote([
      { ordner: 'blut', titel: 'Blut und Kreislauf', fach: 'bio', stufen: ['7'], text: 'Herz' },
      { ordner: 'aufwaermen', titel: 'Aufwärmen', fach: 'sport', stufen: [] },
      { ordner: 'evo', titel: 'Evolution', fach: 'bio', stufen: ['10', 'sek2'], thema: 'evo' },
      { ordner: 'kaputt/x', titel: 'x', fach: 'bio' }, { titel: 'ohne Ordner', fach: 'bio' },
    ])
    expect(a.map((x) => x.ordner)).toEqual(['blut', 'aufwaermen', 'evo'])
    expect(filtereAngebote(a, { fach: 'bio' }).map((x) => x.ordner)).toEqual(['blut', 'evo'])
    expect(filtereAngebote(a, { stufe: '7' }).map((x) => x.ordner)).toEqual(['blut', 'aufwaermen'])
    expect(filtereAngebote(a, { suche: 'herz' }).map((x) => x.ordner)).toEqual(['blut'])
  })

  it('Jahrgang aus dem Klassennamen', () => {
    expect(stufeAusKlasse('7b')).toBe('7')
    expect(stufeAusKlasse('10a Bio')).toBe('10')
    expect(stufeAusKlasse('Q1 Bio eA')).toBe('sek2')
    expect(stufeAusKlasse('12')).toBe('sek2')
    expect(stufeAusKlasse('AG Fußball')).toBeNull()
  })

  it('übernimmt die Ordnung der Startseite: Felder ersetzen, Ausgeblendetes weg, nur Angebote aus angebote.js', () => {
    const a = pruefeAngebote([
      { ordner: 'blut', titel: 'Blut', fach: 'bio', stufen: ['7'] },
      { ordner: 'evo', titel: 'Evolution', fach: 'bio', stufen: [] },
      { ordner: 'alt', titel: 'Alt', fach: 'bio', stufen: [] },
    ])
    const o = mitOrdnung(a, [
      { ordner: 'blut', titel: 'Blut und Kreislauf', stufen: ['8'], sichtbar: true },
      { ordner: 'alt', sichtbar: false },
      { ordner: 'gibt-es-nicht', titel: 'Fehlt', fach: 'bio' },
    ])
    expect(o).toEqual([
      { ordner: 'blut', titel: 'Blut und Kreislauf', fach: 'bio', stufen: ['8'] },
      { ordner: 'evo', titel: 'Evolution', fach: 'bio', stufen: [] },
    ])
    expect(pruefeWerte([{ id: 'bio', name: 'Biologie' }, { id: 3 }, null])).toEqual([{ id: 'bio', name: 'Biologie' }])
  })
})
