// Start-Knöpfe (SPEC-stunden-und-startknoepfe, Etappe K): Knopf im Aussehen von Quizzo bzw. Klassenfunk, der beim
// Planen mit einem Quiz bzw. einer Präsentation verknüpft wird und im Unterricht mit einem Tipp startet.
// Reine Logik: Anlegen, Maße, Beschriftung, Tipp erkennen, Knöpfe für Schülerseiten weglassen.
import { MAX_STARTTITEL, neueId, type Element, type Seite, type Startknopf, type Startziel } from './modell.ts'
import { umbrechen, geschaetzt, type Messung } from './bloecke.ts'

/** Kantenlänge des Symbols eines neuen Knopfs in Tafel-Einheiten */
export const STARTKNOPF_GROESSE = 180
/** Höhe des ganzen Knopfs im Verhältnis zur Breite: Symbol oben, zwei Zeilen Titel und eine Zeile Art darunter */
export const STARTKNOPF_HOEHE = 1.62

export const zielName = (z: Startziel) => (z === 'quizzo' ? 'Quizzo' : 'Klassenfunk')

/** Kleine Zeile unter dem Titel: „Quizzo“, „Quizzo · 3 Teams“ oder „Klassenfunk“ */
export const startUntertitel = (k: Pick<Startknopf, 'ziel' | 'teams'>): string =>
  k.ziel === 'quizzo' && k.teams ? `Quizzo · ${k.teams} Teams` : zielName(k.ziel)

/** Neuer Knopf, mittig um (mx, my) */
export function neuerStartknopf(ziel: Startziel, zielId: string, titel: string, mx: number, my: number, teams?: number | null): Startknopf {
  const b = STARTKNOPF_GROESSE
  const h = Math.round(b * STARTKNOPF_HOEHE)
  const k: Startknopf = { art: 'start', id: neueId(), x: mx - b / 2, y: my - h / 2, b, h, ziel, zielId, titel: titel.trim().slice(0, MAX_STARTTITEL) }
  if (ziel === 'quizzo' && teams && teams >= 2 && teams <= 6) k.teams = Math.round(teams)
  return k
}

/** Bereiche des Knopfs: Symbol (quadratisch, oben) und Schrift darunter */
export function startLayout(k: Startknopf) {
  const s = Math.min(k.b, k.h)
  const schrift = Math.max(8, Math.round(k.b * 0.13))
  return {
    symbol: { x: k.x + (k.b - s) / 2, y: k.y, s, r: s * 0.22 },
    schrift,
    klein: Math.max(7, Math.round(schrift * 0.78)),
    textY: k.y + s + schrift * 0.45,
  }
}

/** Titel in höchstens zwei Zeilen; was nicht passt, endet mit „…“ */
export function startTitelZeilen(k: Startknopf, mass: Messung = geschaetzt): string[] {
  const { schrift } = startLayout(k)
  const breite = k.b * 1.1
  const titel = k.titel.trim() || 'Ohne Titel'
  const zeilen = umbrechen(titel, breite, schrift, mass)
  if (zeilen.length <= 2) return zeilen
  let zweite = zeilen.slice(1).join(' ')
  while (zweite.length > 1 && mass(`${zweite}…`, schrift) > breite) zweite = zweite.slice(0, -1)
  return [zeilen[0], `${zweite.trimEnd()}…`]
}

/** Höchstens so weit (in Bildschirmpunkten) und so lange (ms) darf sich der Finger bewegen, damit es ein Tipp ist */
export const TIPP_WEG = 10
export const TIPP_ZEIT = 600

/** War die Berührung ein Tipp (kein Strich, kein langes Drücken)? Weg in Bildschirmpunkten. */
export const istTipp = (weg: number, dauer: number): boolean => weg <= TIPP_WEG && dauer <= TIPP_ZEIT

/** Start-Knöpfe gehören nicht auf Schülergeräte: sie starten nur im Konto der Lehrkraft */
export const ohneStartknoepfe = (elemente: Element[]): Element[] => elemente.filter((e) => e.art !== 'start')
export const seitenOhneStartknoepfe = (seiten: Seite[]): Seite[] =>
  seiten.map((s) => (s.elemente.some((e) => e.art === 'start') ? { ...s, elemente: ohneStartknoepfe(s.elemente) } : s))

/** Verknüpfung eines Knopfs ändern (Ziel, Titel, Teams), Lage und Größe bleiben */
export function umverknuepft(k: Startknopf, ziel: Startziel, zielId: string, titel: string, teams?: number | null): Startknopf {
  const neu: Startknopf = { ...k, ziel, zielId, titel: titel.trim().slice(0, MAX_STARTTITEL) }
  delete neu.teams
  if (ziel === 'quizzo' && teams && teams >= 2 && teams <= 6) neu.teams = Math.round(teams)
  return neu
}

/** Der oberste Start-Knopf an dieser Stelle (auch gesperrte – gesperrt schützt nur vor Verschieben) */
export function startknopfBei(elemente: Element[], x: number, y: number): Startknopf | null {
  for (let i = elemente.length - 1; i >= 0; i--) {
    const e = elemente[i]
    if (e.art === 'start' && x >= e.x && x <= e.x + e.b && y >= e.y && y <= e.y + e.h) return e
  }
  return null
}
