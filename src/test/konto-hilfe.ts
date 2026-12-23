import { neueId, neuesTafelbild, type Tafelbild } from '../kern/modell.ts'

/** Freie Tafel mit einem Text darauf */
export function neueElementTafel(): Tafelbild {
  const t = neuesTafelbild()
  t.seiten[0] = { ...t.seiten[0], elemente: [{ art: 'text', id: neueId(), x: 10, y: 10, text: 'Hallo', groesse: 24, farbe: '#111111' }] }
  return { ...t, geaendertAm: new Date().toISOString() }
}
