/**
 * Schnellstart aus der Tafel (SPEC-unterricht-steuern, Etappe S7): eigene Quizze bzw. Präsentationen auflisten, eines
 * antippen – das Spiel bzw. die Sitzung startet sofort und der neue Tab zeigt gleich die Lobby mit QR-Code und PIN.
 * Quizzo und Klassenfunk bleiben unverändert; Adressen entstehen nur aus geprüften Kennungen.
 */
import { istSitzungsId, pruefePin } from './klassenfunk.ts'

export type Quiz = { id: string; titel: string; ordner: string | null; zuletztBenutzt: string | null; geaendert: string | null }
export type QuizModus = { modus: 'klassisch' } | { modus: 'team'; teams: number }

export const TEAMS_MIN = 2
export const TEAMS_MAX = 6

const zeitText = (x: unknown): string | null => (typeof x === 'string' && !Number.isNaN(Date.parse(x)) ? x : null)

/** Eigene Quizze aus der Tabelle `quizze` (Quizzo), geprüft; Unbrauchbares fällt weg */
export function pruefeQuizze(roh: unknown): Quiz[] {
  if (!Array.isArray(roh)) return []
  return roh.flatMap((e) => {
    const q = e as Record<string, unknown> | null
    if (!q || !istSitzungsId(q.id) || typeof q.titel !== 'string') return []
    return [{
      id: q.id,
      titel: q.titel.slice(0, 120),
      ordner: typeof q.ordner === 'string' && q.ordner.trim() ? q.ordner.slice(0, 60) : null,
      zuletztBenutzt: zeitText(q.zuletzt_benutzt),
      geaendert: zeitText(q.geaendert_am),
    }]
  })
}

const zeit = (d: string | null) => (d ? Date.parse(d) : 0)

/** Zuletzt gespielte zuerst, dann zuletzt geänderte – wie „Zuletzt benutzt“ in Quizzo */
export const sortiereQuizze = (liste: readonly Quiz[]): Quiz[] =>
  [...liste].sort((a, b) => zeit(b.zuletztBenutzt) - zeit(a.zuletztBenutzt) || zeit(b.geaendert) - zeit(a.geaendert))

/** Suche in Titel (und Ordner); ohne Suchwort alles */
export function filtereNachTitel<T extends { titel: string; ordner?: string | null }>(liste: readonly T[], suche: string): T[] {
  const s = suche.trim().toLocaleLowerCase('de')
  if (!s) return [...liste]
  return liste.filter((x) => x.titel.toLocaleLowerCase('de').includes(s) || (x.ordner ?? '').toLocaleLowerCase('de').includes(s))
}

/** Modus für `spiel_erstellen`: Einzeln oder Teams (2–6, sonst begrenzt) */
export function quizModus(teams: number | null): QuizModus {
  if (teams === null) return { modus: 'klassisch' }
  return { modus: 'team', teams: Math.min(TEAMS_MAX, Math.max(TEAMS_MIN, Math.round(teams))) }
}

/** Kennung und PIN des gestarteten Spiels (`spiel_erstellen` liefert `{ id, pin }`); ohne gültige PIN: pin null */
export function pruefeSpiel(roh: unknown): { id: string; pin: string | null } | null {
  const s = roh as Record<string, unknown> | null
  return s && istSitzungsId(s.id) ? { id: s.id, pin: pruefePin(s.pin) } : null
}

export type LaufendesSpiel = { id: string; pin: string; titel: string }

/** Eigene, noch nicht beendete Spiele (Tabelle `spiele` mit Titel des Quiz), geprüft; Unbrauchbares fällt weg */
export function pruefeLaufendeSpiele(roh: unknown): LaufendesSpiel[] {
  if (!Array.isArray(roh)) return []
  return roh.flatMap((e) => {
    const s = e as Record<string, unknown> | null
    const pin = pruefePin(s?.pin)
    if (!s || !istSitzungsId(s.id) || !pin || s.status === 'ende') return []
    const q = s.quizze as Record<string, unknown> | null | undefined
    const titel = q && typeof q.titel === 'string' ? q.titel.slice(0, 120) : 'Quiz'
    return [{ id: s.id, pin, titel }]
  })
}

/** Beitritt der Schüler mit eingetragener PIN (gleiche Herkunft; Spitzname tippen sie selbst, Etappe S9) */
export const quizzoBeitritt = (pin: string, basis = '/'): string => `${basis}Quizzo/#/mitspielen?pin=${pruefePin(pin) ?? ''}`

/** Beamer-Ansicht (Lobby mit QR-Code) eines laufenden Quizzo-Spiels */
export function quizzoLeiten(spielId: string, basis = '/'): string {
  if (!istSitzungsId(spielId)) throw new Error('Ungültiges Spiel')
  return `${basis}Quizzo/#/leiten/spiel/${spielId}`
}

/**
 * Rückweg zur Tafel (Etappe S8): Quizzo und Klassenfunk zeigen „‹ Tafel“, wenn die Adresse `?tafel=frei` bzw.
 * `?tafel=<Kennung der Klasse>` trägt, und bauen die Adresse der Tafel selbst daraus – nie eine Adresse übernehmen.
 */
export function mitRueckweg(adresse: string, klasseId?: string): string {
  const tafel = klasseId && /^[0-9a-f]{8,64}$/.test(klasseId) ? klasseId : 'frei'
  return `${adresse}${adresse.includes('?') ? '&' : '?'}tafel=${tafel}`
}
