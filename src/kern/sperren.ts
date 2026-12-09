// Sperren: gesperrte Elemente (Vorlagen, Arbeitsblätter) lassen sich nicht auswählen, verschieben, beschreiben
// oder radieren. Darauf schreiben geht weiter – der neue Strich ist ein eigenes Element. Entsperrt wird über
// langes Drücken oder Rechtsklick. Reine Logik; die Änderung selbst läuft als Befehl „ersetzen“.
import { oberstesBei } from './geometrie.ts'
import type { Element } from './modell.ts'

/** Nur die Elemente, die sich anfassen lassen */
export const frei = (elemente: Element[]): Element[] => (elemente.some((e) => e.gesperrt) ? elemente.filter((e) => !e.gesperrt) : elemente)

/** Das oberste Element an der Stelle, wenn es gesperrt ist (sonst null) */
export function gesperrtBei(elemente: Element[], x: number, y: number, r: number): Element | null {
  const e = oberstesBei(elemente, x, y, r)
  return e?.gesperrt ? e : null
}

/** Sperren (an = true) oder entsperren; gleiche Gruppen kommen mit. Nur, was sich ändert. */
export function sperre(elemente: Element[], ids: string[], an: boolean): { vorher: Element[]; nachher: Element[] } {
  const gruppen = new Set(elemente.filter((e) => ids.includes(e.id) && e.gruppe).map((e) => e.gruppe))
  const vorher = elemente.filter((e) => (ids.includes(e.id) || (e.gruppe !== undefined && gruppen.has(e.gruppe))) && !!e.gesperrt !== an)
  const nachher = vorher.map((e): Element => {
    if (an) return { ...e, gesperrt: true }
    const { gesperrt: _weg, ...ohne } = e
    return ohne as Element
  })
  return { vorher, nachher }
}
