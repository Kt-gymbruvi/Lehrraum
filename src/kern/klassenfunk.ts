/**
 * Klassenfunk aus der Tafel (SPEC-unterricht-steuern, Etappe S): Die Lehrkraft startet eine Präsentation des Klassenfunks
 * (gleiche Datenbank, gleiches Konto), die Beamer-Ansicht öffnet sich im neuen Tab, und die PIN steht an der laufenden
 * Mitmachen-Freigabe – die Schüler kommen ohne zweiten QR-Code hinein. Klassenfunk selbst bleibt unverändert.
 * Adressen entstehen nur aus geprüften Werten (PIN aus 6 Ziffern, Sitzungskennung als UUID).
 */

const PIN = /^\d{6}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const pruefePin = (x: unknown): string | null => (typeof x === 'string' && PIN.test(x) ? x : null)
export const istSitzungsId = (x: unknown): x is string => typeof x === 'string' && UUID.test(x)

/** Beitritt der Schüler mit eingetragener PIN (gleiche Herkunft) */
export const klassenfunkBeitritt = (pin: string, basis = '/'): string => `${basis}Klassenfunk/#/mitmachen?pin=${pruefePin(pin) ?? ''}`

/** Beamer-Ansicht der Lehrkraft für eine laufende Sitzung */
export function klassenfunkLeiten(sitzungId: string, basis = '/'): string {
  if (!istSitzungsId(sitzungId)) throw new Error('Ungültige Sitzung')
  return `${basis}Klassenfunk/#/leiten/sitzung/${sitzungId}`
}

/** Eigene Präsentationen bzw. laufende Sitzungen, geprüft und sortiert */
export type Praesentation = { id: string; titel: string }
export type KlassenfunkSitzung = { id: string; titel: string; pin: string }

export function pruefePraesentationen(roh: unknown): Praesentation[] {
  if (!Array.isArray(roh)) return []
  return roh.flatMap((e) => {
    const p = e as Record<string, unknown> | null
    return p && istSitzungsId(p.id) && typeof p.titel === 'string' ? [{ id: p.id, titel: p.titel.slice(0, 120) }] : []
  })
}

export function pruefeSitzungen(roh: unknown): KlassenfunkSitzung[] {
  if (!Array.isArray(roh)) return []
  return roh.flatMap((e) => {
    const s = e as Record<string, unknown> | null
    const pin = pruefePin(s?.pin)
    return s && istSitzungsId(s.id) && typeof s.titel === 'string' && pin ? [{ id: s.id, titel: s.titel.slice(0, 120), pin }] : []
  })
}
