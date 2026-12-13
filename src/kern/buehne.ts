// Präsentieren auf der Bühne: Tasten von Tastatur und Presenter (Klicker), schwarzes/weißes Bild,
// Blättern durch Antippen neben dem Blatt – und der Hinweis, wenn eine Präsentationsdatei statt eines PDFs kommt.
// Reine Logik ohne React und ohne Browser.

/** Was eine Taste auf der Bühne bewirkt */
export type BuehnenAktion = 'vor' | 'zurueck' | 'anfang' | 'ende' | 'schwarz' | 'weiss' | 'beenden'

/**
 * Tasten wie in PowerPoint und Keynote. Funk-Presenter senden meist „Bild ab“/„Bild auf“ oder die Pfeiltasten,
 * die Taste für den dunklen Bildschirm „B“ oder „.“. Leertaste und Eingabe bleiben frei: Die Leertaste hält die
 * Ansicht zum Verschieben, die Eingabetaste löst den Knopf mit dem Fokus aus.
 */
export function buehnenTaste(taste: string): BuehnenAktion | null {
  switch (taste) {
    case 'ArrowRight':
    case 'ArrowDown':
    case 'PageDown':
    case 'n':
    case 'N':
      return 'vor'
    case 'ArrowLeft':
    case 'ArrowUp':
    case 'PageUp':
    case 'p':
    case 'P':
      return 'zurueck'
    case 'Home':
      return 'anfang'
    case 'End':
      return 'ende'
    case 'b':
    case 'B':
    case '.':
      return 'schwarz'
    case 'w':
    case 'W':
    case ',':
      return 'weiss'
    case 'Escape':
      return 'beenden'
    default:
      return null
  }
}

/** Präsentieren starten wie in PowerPoint (auch der Start-Knopf vieler Presenter): F5 von vorn, Umschalt + F5 ab hier */
export function startTaste(taste: string, umschalt: boolean): 'anfang' | 'hier' | null {
  if (taste !== 'F5') return null
  return umschalt ? 'hier' : 'anfang'
}

/** Seitennummer nach einer Aktion (bleibt in den Grenzen) */
export function zielSeite(aktion: 'vor' | 'zurueck' | 'anfang' | 'ende', nr: number, anzahl: number): number {
  const ziel = aktion === 'vor' ? nr + 1 : aktion === 'zurueck' ? nr - 1 : aktion === 'anfang' ? 0 : anzahl - 1
  return Math.max(0, Math.min(anzahl - 1, ziel))
}

/** Schwarzes/weißes Bild: dieselbe Taste noch einmal oder jede andere Taste bringt das Blatt zurück */
export type Verdunkelt = 'schwarz' | 'weiss' | null
export function schalteVerdunkelt(jetzt: Verdunkelt, wunsch: 'schwarz' | 'weiss'): Verdunkelt {
  return jetzt === wunsch ? null : wunsch
}

// ---------- Antippen neben dem Blatt ----------

/** Ein Tipp darf sich kaum bewegen und nicht lange dauern – sonst war es ein Strich, ein Schwenk oder langes Drücken */
export const TIPP_WEG = 10 // Pixel
export const TIPP_DAUER = 350 // Millisekunden

export interface Tipp {
  /** Ort beim Aufsetzen und beim Abheben, in Pixeln der Fläche */
  von: [number, number]
  bis: [number, number]
  dauer: number
  /** Breite der Fläche in Pixeln */
  breite: number
  /** Lag der Ort beim Aufsetzen auf dem Blatt? */
  aufBlatt: boolean
  /** Lagen weitere Finger oder Zeiger auf? */
  mehrere: boolean
}

/**
 * Antippen der dunklen Fläche neben dem Blatt blättert: links zurück, rechts weiter. Auf dem Blatt wird geschrieben –
 * dort blättert ein Tipp nie. Ohne festes Blatt (unendliche Tafel) gibt es kein „daneben“.
 */
export function randTipp(t: Tipp): 'vor' | 'zurueck' | null {
  if (t.aufBlatt || t.mehrere || t.breite <= 0) return null
  if (t.dauer > TIPP_DAUER) return null
  if (Math.hypot(t.bis[0] - t.von[0], t.bis[1] - t.von[1]) > TIPP_WEG) return null
  return t.von[0] < t.breite / 2 ? 'zurueck' : 'vor'
}

// ---------- Präsentationsdateien ----------

export type Praesentationsart = 'powerpoint' | 'keynote' | 'impress'

const ARTEN: { art: Praesentationsart; typen: string[]; endungen: string[] }[] = [
  {
    art: 'powerpoint',
    typen: [
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.openxmlformats-officedocument.presentationml.slideshow',
      'application/vnd.openxmlformats-officedocument.presentationml.template',
      'application/vnd.ms-powerpoint',
      'application/vnd.ms-powerpoint.presentation.macroenabled.12',
      'application/vnd.ms-powerpoint.slideshow.macroenabled.12',
    ],
    endungen: ['pptx', 'ppt', 'ppsx', 'pps', 'pptm', 'ppsm', 'potx', 'pot'],
  },
  { art: 'keynote', typen: ['application/vnd.apple.keynote', 'application/x-iwork-keynote-sffkey'], endungen: ['key'] },
  { art: 'impress', typen: ['application/vnd.oasis.opendocument.presentation'], endungen: ['odp'] },
]

/** Ist die Datei eine Präsentation (PowerPoint, Keynote, LibreOffice Impress)? Nach Typ oder Endung. */
export function praesentationsart(d: { type: string; name?: string }): Praesentationsart | null {
  const typ = d.type.toLowerCase()
  const endung = /\.([a-z0-9]+)$/i.exec(d.name ?? '')?.[1]?.toLowerCase()
  for (const a of ARTEN) if (a.typen.includes(typ) || (endung && a.endungen.includes(endung))) return a.art
  return null
}

/** Endungen für die Dateiauswahl, damit man eine Präsentation wählen kann und den Hinweis bekommt */
export const PRAESENTATION_ENDUNGEN = ARTEN.flatMap((a) => a.endungen.map((e) => '.' + e))

export const PRAESENTATION_NAME: Record<Praesentationsart, string> = { powerpoint: 'PowerPoint', keynote: 'Keynote', impress: 'Impress' }

/** Wie man in der jeweiligen Anwendung ein PDF erhält – Schritte für den Hinweis */
export function alsPdfSchritte(art: Praesentationsart): string[] {
  if (art === 'keynote') return ['Die Präsentation in Keynote öffnen.', 'Ablage → Exportieren → PDF wählen und sichern.', 'Das PDF hierher ziehen oder mit „PDF wählen“ öffnen.']
  if (art === 'impress') return ['Die Präsentation in LibreOffice Impress öffnen.', 'Datei → Exportieren als → Als PDF exportieren.', 'Das PDF hierher ziehen oder mit „PDF wählen“ öffnen.']
  return ['Die Präsentation in PowerPoint öffnen.', 'Datei → Exportieren → PDF/XPS-Dokument erstellen (am Mac: Datei → Exportieren → PDF).', 'Das PDF hierher ziehen oder mit „PDF wählen“ öffnen.']
}
