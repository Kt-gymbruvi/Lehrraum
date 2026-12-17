// Zettel sammeln (Whiteboard-Etappe W4): Die Schüler schicken über „Mitmachen“ Zettel zu einer Frage ein, die
// Lehrkraft legt sie als Raster in einem Abschnitt auf die Tafel. Technisch dieselbe Freigabe wie „Seite bearbeiten“:
// Die Abgabe eines Schülers ist eine Seite, die nur seine Zettel enthält (verschlüsselt wie jede Seite).
// Reine Logik.
import { ABSCHNITT_KOPF } from './geometrie.ts'
import { MAX_STARTFRAGE, STARTZETTEL, STARTZETTEL_VORGABE, neueId, neueSeite, type Abschnitt, type Element, type Seite, type Zettel } from './modell.ts'
import { ZETTEL_GROESSE, ZETTEL_SCHRIFT } from './bloecke.ts'

/** Einstellungen einer Sammlung (stehen verschlüsselt in den Sitzungsdaten) */
export type Sammeln = {
  /** Frage an die Klasse – wird an der Tafel der Titel des Abschnitts */
  frage: string
  /** höchstens so viele Zettel je Schüler */
  max: number
  /** Vorname klein unten auf jedem Zettel an der Tafel (sonst ohne Namen) */
  namen: boolean
}

/** Längste Frage – gleich lang wie am Knopf „Zettel sammeln“ */
export const MAX_FRAGE = MAX_STARTFRAGE
/** Längster Text eines eingeschickten Zettels (passt lesbar auf einen Zettel) */
export const MAX_ZETTEL_TEXT = 200
/** Auswahl für die Höchstzahl je Schüler; Vorgabe 3 */
export const ZETTEL_ANZAHLEN = STARTZETTEL
export const ZETTEL_VORGABE = STARTZETTEL_VORGABE
const MAX_GRENZE = 10

/** Farben, aus denen Schüler wählen (gezeichnet im hellen Ton): Gelb, Rosa, Grün, Blau, Violett */
export const SCHUELER_FARBEN = ['#e68a00', '#c62828', '#1b6b43', '#1d4fc4', '#6a1b9a'] as const

export function neuesSammeln(frage: string, max: number, namen: boolean): Sammeln {
  const m = Number.isFinite(max) ? Math.min(MAX_GRENZE, Math.max(1, Math.round(max))) : ZETTEL_VORGABE
  return { frage: frage.trim().slice(0, MAX_FRAGE), max: m, namen }
}

/** Prüft die Einstellungen aus entschlüsselten Sitzungsdaten; null, wenn unbrauchbar */
export function pruefeSammeln(roh: unknown): Sammeln | null {
  if (typeof roh !== 'object' || roh === null) return null
  const r = roh as Record<string, unknown>
  if (typeof r.frage !== 'string' || typeof r.max !== 'number') return null
  return neuesSammeln(r.frage, r.max, r.namen === true)
}

const istSchuelerFarbe = (f: string) => (SCHUELER_FARBEN as readonly string[]).includes(f)

/** Ein neuer Zettel eines Schülers (Lage ist auf seiner Seite gleichgültig: gelegt wird an der Tafel) */
export function schuelerZettel(text: string, farbe: string): Zettel {
  return { art: 'zettel', id: neueId(), x: 0, y: 0, b: ZETTEL_GROESSE, h: ZETTEL_GROESSE, text: text.trim().slice(0, MAX_ZETTEL_TEXT), groesse: ZETTEL_SCHRIFT, farbe: istSchuelerFarbe(farbe) ? farbe : SCHUELER_FARBEN[0] }
}

/** Die Abgabe eines Schülers: eine Seite mit seinen Zetteln, untereinander gelegt (für die Vorschau) */
export function zettelSeite(id: string, zettel: Zettel[]): Seite {
  return { ...neueSeite(zettel.map((z, i) => ({ ...z, x: 40, y: 40 + i * (ZETTEL_GROESSE + 20) }))), id }
}

/**
 * Die Zettel aus der Abgabe eines Schülers: nur Zettel mit Text, höchstens `max`, gekürzt, ohne Namen, Drehung,
 * Gruppe oder Sperre (was ein veränderter Client sonst mitschicken könnte).
 */
export function zettelAus(seite: Seite, max: number): Zettel[] {
  return seite.elemente
    .filter((e): e is Zettel => e.art === 'zettel' && e.text.trim().length > 0)
    .slice(0, max)
    .map((z) => ({ ...schuelerZettel(z.text, z.farbe), id: z.id }))
}

/** Erkennungszeichen eines eingeschickten Zettels: Platz, Kennung und Text (ändert der Schüler ihn, ist er neu) */
export const zettelSchluessel = (platz: string, z: Zettel): string => `${platz}|${z.id}|${z.farbe}|${z.text}`

/** Abstand der Zettel im Raster und zum Rand des Abschnitts */
export const LUECKE = 40

/**
 * Legt eingeschickte Zettel als Raster in einen neuen Abschnitt mit der Frage als Titel, mittig um (mx, my).
 * Zettel mit neuen Kennungen; mit `namen` trägt jeder den Vornamen. Spalten: aufgerundete Wurzel der Anzahl, höchstens 6.
 * Ergebnis: Abschnitt zuerst (er liegt hinten), dann die Zettel. Leer, wenn es keine Zettel gibt.
 */
export function zettelAufDieTafel(eingang: { vorname: string; zettel: Zettel[] }[], sammeln: Sammeln, mx: number, my: number, farbe: string): Element[] {
  const alle = eingang.flatMap(({ vorname, zettel }) => zettel.map((z) => ({ vorname, z })))
  if (!alle.length) return []
  const g = ZETTEL_GROESSE
  const spalten = Math.min(6, Math.ceil(Math.sqrt(alle.length)))
  const zeilen = Math.ceil(alle.length / spalten)
  const b = spalten * g + (spalten + 1) * LUECKE
  const h = ABSCHNITT_KOPF + zeilen * g + (zeilen + 1) * LUECKE
  const x0 = Math.round(mx - b / 2)
  const y0 = Math.round(my - h / 2)
  const abschnitt: Abschnitt = { art: 'abschnitt', id: neueId(), x: x0, y: y0, b, h, titel: sammeln.frage || 'Eingeschickte Zettel', farbe }
  const zettel = alle.map(({ vorname, z }, i): Zettel => {
    const autor = sammeln.namen ? vorname.trim().slice(0, 40) : ''
    return {
      ...schuelerZettel(z.text, z.farbe),
      x: x0 + LUECKE + (i % spalten) * (g + LUECKE),
      y: y0 + ABSCHNITT_KOPF + LUECKE + Math.floor(i / spalten) * (g + LUECKE),
      ...(autor ? { autor } : {}),
    }
  })
  return [abschnitt, ...zettel]
}
