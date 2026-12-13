// Präsentieren: Tasten, Presenter, schwarzes/weißes Bild, Antippen neben dem Blatt, Präsentationsdateien
import { alsPdfSchritte, buehnenTaste, praesentationsart, PRAESENTATION_ENDUNGEN, randTipp, schalteVerdunkelt, startTaste, zielSeite, type Tipp } from '../kern/buehne.ts'

describe('Tasten auf der Bühne', () => {
  it('blättert mit Pfeilen, Bild ab/auf (Presenter) und N/P wie in PowerPoint', () => {
    for (const k of ['ArrowRight', 'ArrowDown', 'PageDown', 'n', 'N']) expect(buehnenTaste(k)).toBe('vor')
    for (const k of ['ArrowLeft', 'ArrowUp', 'PageUp', 'p', 'P']) expect(buehnenTaste(k)).toBe('zurueck')
    expect(buehnenTaste('Home')).toBe('anfang')
    expect(buehnenTaste('End')).toBe('ende')
  })

  it('B und Punkt schwärzen, W und Komma machen weiß, Esc beendet', () => {
    for (const k of ['b', 'B', '.']) expect(buehnenTaste(k)).toBe('schwarz')
    for (const k of ['w', 'W', ',']) expect(buehnenTaste(k)).toBe('weiss')
    expect(buehnenTaste('Escape')).toBe('beenden')
  })

  it('lässt Leertaste, Eingabe und Werkzeugtasten frei', () => {
    for (const k of [' ', 'Enter', 's', 'r', 'z', 'e', 'Backspace', 'Tab']) expect(buehnenTaste(k)).toBeNull()
  })

  it('F5 startet von vorn, Umschalt + F5 ab der gezeigten Seite', () => {
    expect(startTaste('F5', false)).toBe('anfang')
    expect(startTaste('F5', true)).toBe('hier')
    expect(startTaste('F4', false)).toBeNull()
  })

  it('bleibt beim Blättern in den Grenzen', () => {
    expect(zielSeite('vor', 0, 3)).toBe(1)
    expect(zielSeite('vor', 2, 3)).toBe(2)
    expect(zielSeite('zurueck', 0, 3)).toBe(0)
    expect(zielSeite('anfang', 2, 3)).toBe(0)
    expect(zielSeite('ende', 0, 3)).toBe(2)
  })

  it('dieselbe Taste noch einmal bringt das Blatt zurück, die andere wechselt die Farbe', () => {
    expect(schalteVerdunkelt(null, 'schwarz')).toBe('schwarz')
    expect(schalteVerdunkelt('schwarz', 'schwarz')).toBeNull()
    expect(schalteVerdunkelt('schwarz', 'weiss')).toBe('weiss')
  })
})

describe('Antippen neben dem Blatt', () => {
  const tipp = (t: Partial<Tipp> = {}): Tipp => ({ von: [50, 300], bis: [52, 301], dauer: 120, breite: 1000, aufBlatt: false, mehrere: false, ...t })

  it('links zurück, rechts weiter', () => {
    expect(randTipp(tipp())).toBe('zurueck')
    expect(randTipp(tipp({ von: [950, 300], bis: [950, 300] }))).toBe('vor')
  })

  it('auf dem Blatt, mit mehreren Fingern, als Strich oder langes Drücken: nie', () => {
    expect(randTipp(tipp({ aufBlatt: true }))).toBeNull()
    expect(randTipp(tipp({ mehrere: true }))).toBeNull()
    expect(randTipp(tipp({ bis: [80, 300] }))).toBeNull()
    expect(randTipp(tipp({ dauer: 600 }))).toBeNull()
    expect(randTipp(tipp({ breite: 0 }))).toBeNull()
  })
})

describe('Präsentationsdateien', () => {
  it('erkennt PowerPoint, Keynote und Impress an Typ oder Endung', () => {
    expect(praesentationsart({ type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', name: 'x' })).toBe('powerpoint')
    expect(praesentationsart({ type: '', name: 'Zellatmung.PPTX' })).toBe('powerpoint')
    expect(praesentationsart({ type: 'application/vnd.ms-powerpoint', name: 'alt.ppt' })).toBe('powerpoint')
    expect(praesentationsart({ type: '', name: 'Vortrag.key' })).toBe('keynote')
    expect(praesentationsart({ type: '', name: 'Folien.odp' })).toBe('impress')
  })

  it('lässt PDFs, Bilder und andere Dateien in Ruhe', () => {
    expect(praesentationsart({ type: 'application/pdf', name: 'a.pdf' })).toBeNull()
    expect(praesentationsart({ type: 'image/png', name: 'a.png' })).toBeNull()
    expect(praesentationsart({ type: '', name: 'pptx' })).toBeNull()
    expect(praesentationsart({ type: '' })).toBeNull()
  })

  it('nennt Schritte zum PDF und Endungen für die Auswahl', () => {
    expect(alsPdfSchritte('powerpoint').join(' ')).toContain('PDF')
    expect(alsPdfSchritte('keynote')[1]).toContain('Exportieren')
    expect(PRAESENTATION_ENDUNGEN).toContain('.pptx')
    expect(PRAESENTATION_ENDUNGEN).toContain('.key')
  })
})
