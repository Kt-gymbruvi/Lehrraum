// Start-Knöpfe (SPEC-stunden-und-startknoepfe, Etappen K und L): Knopf im Aussehen von Quizzo bzw. Klassenfunk – oder
// als Kachel mit Buch für ein Lernangebot, mit Abspiel-Dreieck für ein YouTube-Video (Etappe V1), mit Klebezettel für
// „Zettel sammeln“ (SPEC-mitmachen-knoepfe, Etappe M1) –, der beim Planen verknüpft wird und im Unterricht mit einem Tipp startet.
// Reine Logik: Anlegen, Maße, Beschriftung, Tipp erkennen, Knöpfe für Schülerseiten weglassen.
import { MAX_STARTFACH, MAX_STARTFRAGE, MAX_STARTTITEL, MAX_VIDEOZEIT, STARTZETTEL, STARTPUNKTE, STARTZETTEL_VORGABE, neueId, type Element, type Seite, type Startknopf, type Startziel } from './modell.ts'
import { umbrechen, geschaetzt, type Messung } from './bloecke.ts'
import { videoUntertitel } from './video.ts'

/** Kantenlänge des Symbols eines neuen Knopfs in Tafel-Einheiten */
export const STARTKNOPF_GROESSE = 180
/** Höhe des ganzen Knopfs im Verhältnis zur Breite: Symbol oben, zwei Zeilen Titel und eine Zeile Art darunter */
export const STARTKNOPF_HOEHE = 1.62

export const zielName = (z: Startziel) => (z === 'quizzo' ? 'Quizzo' : z === 'klassenfunk' ? 'Klassenfunk' : z === 'video' ? 'Video' : z === 'zettel' ? 'Zettel sammeln' : 'Lernangebot')

/** Kleine Zeile beim Zettel-Knopf: „Zettel sammeln · 3 je Schüler“, mit Namen „… · mit Namen“ */
const zettelUntertitel = (k: Pick<Startknopf, 'zettel' | 'namen' | 'abstimmen'>) => `Zettel sammeln · ${k.zettel ?? STARTZETTEL_VORGABE} je Schüler${k.namen ? ' · mit Namen' : ''}${k.abstimmen ? ' · dann abstimmen' : ''}`

/** Kleine Zeile unter dem Titel: „Quizzo“, „Quizzo · 3 Teams“, „Klassenfunk“, „Lernangebot · Biologie“, „Video · 1:30–2:45“ oder „Zettel sammeln · 3 je Schüler“ */
export const startUntertitel = (k: Pick<Startknopf, 'ziel' | 'teams' | 'fach' | 'von' | 'bis' | 'zettel' | 'namen' | 'abstimmen'>): string =>
  k.ziel === 'zettel' ? zettelUntertitel(k) : k.ziel === 'video' ? videoUntertitel(k) : k.ziel === 'quizzo' && k.teams ? `Quizzo · ${k.teams} Teams` : k.ziel === 'lernangebot' && k.fach ? `Lernangebot · ${k.fach}` : zielName(k.ziel)

/** Zusatz je Ziel: Teams nur bei Quizzo (2–6), Fach nur beim Lernangebot, Anfang und Ende (Sekunden) nur beim Video,
 * Zettel je Schüler und Namen nur bei „Zettel sammeln“ */
export type Startzusatz = { teams?: number | null; fach?: string | null; von?: number | null; bis?: number | null; zettel?: number | null; namen?: boolean | null; /** danach abstimmen: Punkte je Schüler (1, 3, 5) */ abstimmen?: number | null }
/** Längster Titel: beim Zettel-Knopf ist er die Frage */
const titelFuer = (ziel: Startziel, titel: string) => titel.trim().slice(0, ziel === 'zettel' ? MAX_STARTFRAGE : MAX_STARTTITEL)
function mitZusatz(k: Startknopf, z: Startzusatz): Startknopf {
  delete k.teams
  delete k.fach
  delete k.von
  delete k.bis
  delete k.zettel
  delete k.namen
  delete k.abstimmen
  if (k.ziel === 'zettel') {
    k.zettel = (STARTZETTEL as readonly number[]).includes(z.zettel ?? 0) ? (z.zettel as number) : STARTZETTEL_VORGABE
    if (z.namen) k.namen = true
    if ((STARTPUNKTE as readonly number[]).includes(z.abstimmen ?? 0)) k.abstimmen = z.abstimmen as number
  }
  const zeit = (s: number | null | undefined) => (s && Number.isInteger(s) && s > 0 && s <= MAX_VIDEOZEIT ? s : undefined)
  const von = zeit(z.von)
  const bis = zeit(z.bis)
  if (k.ziel === 'video' && von) k.von = von
  if (k.ziel === 'video' && bis && bis > (von ?? 0)) k.bis = bis
  if (k.ziel === 'quizzo' && z.teams && z.teams >= 2 && z.teams <= 6) k.teams = Math.round(z.teams)
  const fach = z.fach?.trim().slice(0, MAX_STARTFACH)
  if (k.ziel === 'lernangebot' && fach) k.fach = fach
  return k
}

/** Neuer Knopf, mittig um (mx, my) */
export function neuerStartknopf(ziel: Startziel, zielId: string, titel: string, mx: number, my: number, zusatz: Startzusatz = {}): Startknopf {
  const b = STARTKNOPF_GROESSE
  const h = Math.round(b * STARTKNOPF_HOEHE)
  return mitZusatz({ art: 'start', id: neueId(), x: mx - b / 2, y: my - h / 2, b, h, ziel, zielId, titel: titelFuer(ziel, titel) }, zusatz)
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
  const titel = k.titel.trim() || (k.ziel === 'zettel' ? 'Zettel' : 'Ohne Titel')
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

/** Start-Knöpfe gehören nicht auf Schülergeräte: sie starten nur im Konto der Lehrkraft (Videos nur an ihrem Gerät) */
export const ohneStartknoepfe = (elemente: Element[]): Element[] => elemente.filter((e) => e.art !== 'start')
export const seitenOhneStartknoepfe = (seiten: Seite[]): Seite[] =>
  seiten.map((s) => (s.elemente.some((e) => e.art === 'start') ? { ...s, elemente: ohneStartknoepfe(s.elemente) } : s))

/** Verknüpfung eines Knopfs ändern (Ziel, Titel, Teams, Fach, Zeiten bzw. Zettel und Namen), Lage und Größe bleiben */
export function umverknuepft(k: Startknopf, ziel: Startziel, zielId: string, titel: string, zusatz: Startzusatz = {}): Startknopf {
  return mitZusatz({ ...k, ziel, zielId, titel: titelFuer(ziel, titel) }, zusatz)
}

/** Der oberste Start-Knopf an dieser Stelle (auch gesperrte – gesperrt schützt nur vor Verschieben) */
export function startknopfBei(elemente: Element[], x: number, y: number): Startknopf | null {
  for (let i = elemente.length - 1; i >= 0; i--) {
    const e = elemente[i]
    if (e.art === 'start' && x >= e.x && x <= e.x + e.b && y >= e.y && y <= e.y + e.h) return e
  }
  return null
}
