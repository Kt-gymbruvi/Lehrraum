// Datenmodell der Tafel (Version 12). Reine Daten und Funktionen, kein React, kein Browser-Speicher.
// Jedes gespeicherte Tafelbild trägt schema + version; pruefeTafel() nimmt nur an, was es versteht,
// und wandelt ältere Fassungen um (Version 1: eine Fläche ohne Seiten → eine Seite; Version 2 hat
// dieselbe Gestalt wie Version 3, nur ohne Drehung, Gruppen und Dreieck; Version 3 hat dieselbe Gestalt wie
// Version 4, nur ohne Drehung und PDF-Kennung des Hintergrunds; Version 4 hat dieselbe Gestalt wie Version 5, nur
// ohne Seitenformat und Muster – sie wird zu „unendlich“ ohne Muster, so dass alte Tafeln genau so bleiben, wie sie waren;
// bis Version 5 konnte eine PDF-Seite Hintergrund sein – sie wird zu einem Bild-Element auf einer Seite mit eigenem Blattmaß;
// Version 7 bringt das Element Tabelle, sonst gleich wie Version 6; Version 8 bringt die PDF-Kennung am Bild einer
// PDF-Seite, sonst gleich wie Version 7 – ältere PDF-Bilder haben keine und werden nicht erraten; Version 9 bringt
// ausgefüllte Rechtecke, Ellipsen und Dreiecke, sonst gleich wie Version 8 – ältere Formen sind nicht ausgefüllt;
// Version 10 bringt gestrichelte und gepunktete Formen und Pfeile mit zwei Spitzen, sonst gleich wie Version 9;
// Version 11 bringt gebogene Linien und Pfeile, sonst gleich wie Version 10;
// Version 12 bringt gefüllte Flächen (ein Strich mit „flaeche“: Vieleck mit Löchern), sonst gleich wie Version 11;
// Version 13 bringt Whiteboard-Blöcke (weitere Formarten, Text in geschlossenen Formen, helle Füllung) und
// Klebezettel, sonst gleich wie Version 12; Version 20 bringt Start-Knöpfe für YouTube-Videos (Ziel „video“ mit
// Video-Kennung, Anfang und Ende), sonst gleich wie Version 19; Version 21 bringt den Start-Knopf „Zettel sammeln“
// (Ziel „zettel“ mit Frage, Zettel je Schüler und Namen), sonst gleich wie Version 20; Version 23 bringt die Mindmap
// (Markierung „map“ am Kern, „zu“ an zugeklappten Knoten), sonst gleich wie Version 22).
import { pruefeFenster, type FensterZustand } from './fenster.ts'

export const TAFEL_SCHEMA = 'lehrraum/tafel'
export const TAFEL_VERSION = 23

/** Ein Punkt eines Strichs: x, y in Tafel-Koordinaten, Druck 0..1 */
export type Punkt = [number, number, number]

export type Zeichenwerkzeug = 'stift' | 'marker'

/** Angaben, die jedes Element haben kann */
type Gemeinsam = {
  id: string
  /** Kennung der Gruppe, zu der das Element gehört (fehlt: keine Gruppe) */
  gruppe?: string
  /** gesperrt: lässt sich nicht auswählen, verschieben oder radieren (Vorlagen, Arbeitsblätter) */
  gesperrt?: true
}

export type Strich = Gemeinsam & {
  art: 'strich'
  werkzeug: Zeichenwerkzeug
  farbe: string
  /** Strichstärke in Tafel-Einheiten (bei Zoom 1 = Pixel) */
  staerke: number
  /** true: der Druck stammt von einem Stift; false: Maus/Finger, Druck wird aus dem Tempo geschätzt */
  druckEcht: boolean
  punkte: Punkt[]
  /**
   * Gefüllte Fläche (Füllwerkzeug, seit Version 12): `punkte` ist der äußere Umriss (geschlossen), `loecher` sind
   * Inseln darin; `staerke` ist ein schmaler Rand in Farbe, der unter die Linien reicht. Wird nicht als Strich gezeichnet.
   */
  flaeche?: true
  loecher?: Punkt[][]
}

export type Text = Gemeinsam & {
  art: 'text'
  /** linke obere Ecke (ungedreht) */
  x: number
  y: number
  text: string
  /** Schriftgröße in Tafel-Einheiten */
  groesse: number
  farbe: string
  /** Drehung in Grad im Uhrzeigersinn um die linke obere Ecke (fehlt: 0) */
  drehung?: number
}

/** Weitere Formen für Whiteboard-Blöcke (seit Version 13) – geschlossen, drehbar, füllbar, mit Text */
export const BLOCKFORMEN = ['raute', 'sechseck', 'pille', 'parallelogramm', 'zylinder', 'wolke', 'dokument'] as const
export type Blockform = (typeof BLOCKFORMEN)[number]
export const FORMEN = ['rechteck', 'ellipse', 'linie', 'pfeil', 'dreieck', ...BLOCKFORMEN] as const
export type Formart = (typeof FORMEN)[number]
export const istBlockform = (f: Formart): f is Blockform => (BLOCKFORMEN as readonly Formart[]).includes(f)
/** Formen mit eigener Drehung; Linie und Pfeil werden gedreht, indem sich ihre Endpunkte bewegen */
export const DREHBARE_FORMEN: readonly Formart[] = ['rechteck', 'ellipse', 'dreieck', ...BLOCKFORMEN]
/** Geschlossene Formen: lassen sich ausfüllen und tragen Text */
export const FUELLBARE_FORMEN: readonly Formart[] = ['rechteck', 'ellipse', 'dreieck', ...BLOCKFORMEN]
/** Art der Linie einer Form; durchgezogen ist der Normalfall und wird nicht gespeichert */
export const LINIENARTEN = ['voll', 'gestrichelt', 'gepunktet'] as const
export type Linienart = (typeof LINIENARTEN)[number]
export const linienartVon = (f: Form): Linienart => f.linie ?? 'voll'

export const istFuellbar = (e: Element): e is Form => e.art === 'form' && FUELLBARE_FORMEN.includes(e.form)

export type Form = Gemeinsam & {
  art: 'form'
  form: Formart
  /** Anfangs- und Endpunkt des Aufziehens (bei Rechteck, Ellipse, Dreieck: zwei gegenüberliegende Ecken, ungedreht) */
  x1: number
  y1: number
  x2: number
  y2: number
  farbe: string
  staerke: number
  /** Drehung in Grad im Uhrzeigersinn um die Mitte (nur Rechteck, Ellipse, Dreieck; fehlt: 0) */
  drehung?: number
  /**
   * Nur Dreieck: Die Grundseite liegt unten im Rahmen, die Spitze oben; spitze sagt, wo (0 = links, 1 = rechts,
   * fehlt: 0,5). So lässt sich jedes Dreieck darstellen – die längste Seite als Grundseite, gedreht.
   */
  spitze?: number
  /** Nur Rechteck, Ellipse, Dreieck: innen mit der Farbe ausgefüllt (fehlt: nur der Umriss) */
  gefuellt?: true
  /** Gestrichelt oder gepunktet (fehlt: durchgezogen) */
  linie?: Exclude<Linienart, 'voll'>
  /** Nur Pfeil: auch am Anfang (x1, y1) eine Spitze (fehlt: nur am Ende) */
  beidseitig?: true
  /** Nur Linie und Pfeil: gebogen – der Punkt der Kurve in ihrer Mitte (fehlt: gerade) */
  bogen?: [number, number]
  /** Nur geschlossene Formen: innen hell in einem Ton der Farbe (seit Version 13; nie zusammen mit gefuellt) */
  hell?: true
  /** Nur geschlossene Formen: Text in der Form, mittig umbrochen (seit Version 13) */
  text?: string
  /** Schriftgröße des Textes in der Form (nur mit text) */
  textGroesse?: number
  /** Nur geschlossene Formen: Kern einer Mindmap (seit Version 23) – der Baum folgt den Verbindern von hier aus (kern/mindmap.ts) */
  map?: 'kern'
  /** Nur geschlossene Formen: Knoten einer Mindmap mit zugeklappten Unterpunkten (seit Version 23) */
  zu?: true
}

/** Klebezettel (seit Version 13): heller Ton der Farbe, Text darin – wird kleiner geschrieben, bevor er abgeschnitten wird */
export type Zettel = Gemeinsam & {
  art: 'zettel'
  /** linke obere Ecke (ungedreht), Breite, Höhe */
  x: number
  y: number
  b: number
  h: number
  text: string
  /** gewünschte Schriftgröße in Tafel-Einheiten (passt der Text nicht, wird er kleiner gezeichnet) */
  groesse: number
  /** Farbe aus der Palette – gezeichnet wird ihr heller Ton */
  farbe: string
  /** Vorname des Schülers, der den Zettel eingeschickt hat – klein unten auf dem Zettel (seit Version 16) */
  autor?: string
  /** Punkte aus einer Abstimmung – als Plakette oben rechts (seit Version 17; fehlt: keine Abstimmung) */
  punkte?: number
  /** Drehung in Grad im Uhrzeigersinn um die linke obere Ecke (fehlt: 0) */
  drehung?: number
}

/** Spitzen eines Verbinders: am Ende (Normalfall, wird nicht gespeichert), an beiden Enden oder keine */
export type Spitzen = 'ende' | 'beide' | 'keine'

/**
 * Verbinder (seit Version 14): Linie oder Pfeil zwischen zwei Elementen (`von`, `nach` = Kennungen). Der Verlauf
 * `punkte` wird nach jeder Änderung aus der Lage der Enden neu berechnet (kern/verbinder.ts) und nur gespeichert,
 * damit Zeichnen, Treffer und Export ohne die Enden auskommen.
 */
export type Verbinder = Gemeinsam & {
  art: 'verbinder'
  von: string
  nach: string
  /** gerade: Anfang und Ende (gebogen: dazu der Punkt in der Mitte der Kurve); eckig: alle Knickpunkte */
  punkte: [number, number][]
  farbe: string
  staerke: number
  linie?: Exclude<Linienart, 'voll'>
  /** fehlt: Spitze am Ende */
  spitzen?: Exclude<Spitzen, 'ende'>
  /** rechtwinklig geführt statt gerade */
  eckig?: true
  /** Nur gerade Verbinder: Abstand der Kurvenmitte von der Geraden, quer zur Richtung von → nach (fehlt: gerade) */
  biegung?: number
  /** Beschriftung neben der Mitte des Verbinders */
  beschriftung?: string
  /** Schriftgröße der Beschriftung (seit Version 15; fehlt: 22) */
  textGroesse?: number
}

/** Abschnitt (seit Version 14): Rahmen mit Titel in einem hellen Ton – liegt immer hinter allem anderen */
export type Abschnitt = Gemeinsam & {
  art: 'abschnitt'
  x: number
  y: number
  b: number
  h: number
  titel: string
  farbe: string
  /** Schriftgröße des Titels (seit Version 15; fehlt: 24) */
  titelGroesse?: number
  /** Concept Map (seit Version 23): Begriffe darin verbinden sich mit beschrifteten Pfeilen (kern/conceptmap.ts) */
  map?: 'concept'
}

export type Bild = Gemeinsam & {
  art: 'bild'
  /** linke obere Ecke (ungedreht), Breite, Höhe in Tafel-Einheiten */
  x: number
  y: number
  b: number
  h: number
  /** Kennung der Bilddatei im Gerätespeicher (speicher/dateien.ts) */
  dateiId: string
  /** Drehung in Grad im Uhrzeigersinn um die linke obere Ecke (fehlt: 0) */
  drehung?: number
  /** Nur PDF-Seiten: Kennung des PDF-Imports – alle Seiten eines PDFs tragen dieselbe (seit Version 8) */
  pdf?: string
}

/** Grenzen einer Tabelle */
/** 61 = Kopfzeile + höchstens 60 Schüler einer Klasse (Tabelle mit Namen); bis 11.12.2026 waren es 20 */
export const TABELLE_MAX_ZEILEN = 61
export const TABELLE_MAX_SPALTEN = 10
export const MAX_ZELLTEXT = 500

export type Tabelle = Gemeinsam & {
  art: 'tabelle'
  /** linke obere Ecke (ungedreht) */
  x: number
  y: number
  /** Breite jeder Spalte in Tafel-Einheiten */
  spalten: number[]
  /** Text je Zelle: zellen[zeile][spalte]; die Zeilenhöhe ergibt sich aus dem Text */
  zellen: string[][]
  /** Schriftgröße in Tafel-Einheiten */
  groesse: number
  /** Farbe von Linien und Text */
  farbe: string
  /** erste Zeile als Kopfzeile hervorheben (fett, hinterlegt) */
  kopf?: boolean
  /** Hintergrund je Zelle: zellFarben[zeile][spalte] als heller Ton oder null (fehlt: keine) */
  zellFarben?: (string | null)[][]
  /** Wärmebild: Zahlen je Spalte bzw. je Zeile nach Größe einfärben */
  waerme?: 'spalten' | 'zeilen'
  /** Drehung in Grad im Uhrzeigersinn um die linke obere Ecke (fehlt: 0) */
  drehung?: number
}

/** Anwendungen, die ein Start-Knopf öffnen kann */
export const STARTZIELE = ['quizzo', 'klassenfunk', 'lernangebot', 'video', 'zettel'] as const
/** Längste Zeit eines Videos (Anfang, Ende) in Sekunden: 10 Stunden wie im Klassenfunk */
export const MAX_VIDEOZEIT = 36_000
/** Kennung eines YouTube-Videos: genau 11 Zeichen */
export const istVideoId = (x: unknown): x is string => typeof x === 'string' && /^[A-Za-z0-9_-]{11}$/.test(x)
export type Startziel = (typeof STARTZIELE)[number]
export const MAX_STARTTITEL = 120
export const MAX_STARTFACH = 40
/** Knopf „Zettel sammeln“: feste Kennung (zeigt auf nichts auf dem Server), längste Frage, Auswahl der Zettel je Schüler */
export const ZETTEL_KNOPF_ID = 'zettel'
export const MAX_STARTFRAGE = 160
export const STARTZETTEL = [1, 3, 5, 10] as const
export const STARTZETTEL_VORGABE = 3
/** Knopf „Zettel sammeln“: danach abstimmen mit so vielen Punkten je Schüler (seit Version 22) */
export const STARTPUNKTE = [1, 3, 5] as const
/** Ordnername eines Lernangebots der Startseite (wie `istOrdner` in kern/material.ts) */
const istLernOrdner = (x: unknown): x is string => typeof x === 'string' && /^[a-z0-9-]{1,60}$/.test(x)

/**
 * Start-Knopf (seit Version 18): Symbol von Quizzo bzw. Klassenfunk mit Titel darunter, verknüpft mit einem Quiz bzw.
 * einer Präsentation im Konto der Lehrkraft. Ein Tipp darauf startet sie sofort (SPEC-stunden-und-startknoepfe).
 * Seit Version 19 auch für ein Lernangebot der Startseite (`zielId` = Ordnername, dazu `fach`): ein Tipp öffnet es am
 * Beamer und gibt es bei laufendem Mitmachen an die Schülergeräte.
 * Seit Version 20 auch für ein YouTube-Video (`zielId` = Video-Kennung, dazu `von`/`bis` in Sekunden): ein Tipp spielt
 * es groß über der Tafel ab – über youtube-nocookie.com, erst nach dem Tipp, nur auf dem Gerät der Lehrkraft.
 * Seit Version 21 auch „Zettel sammeln“ (`zielId` = 'zettel', `titel` = Frage, dazu `zettel` und `namen`): ein Tipp startet
 * in der Klassentafel Mitmachen mit diesen Einstellungen (SPEC-mitmachen-knoepfe, Etappe M1).
 * Quadratisch (b = h), nie gedreht. `titel` ist eine Kopie zum Anzeigen, damit der Knopf ohne Server beschriftet ist.
 */
export type Startknopf = Gemeinsam & {
  art: 'start'
  /** linke obere Ecke und Kantenlänge des Symbols; der Titel steht darunter innerhalb von h */
  x: number
  y: number
  b: number
  h: number
  ziel: Startziel
  /** Kennung des Quizzes bzw. der Präsentation; beim Lernangebot der Ordnername */
  zielId: string
  titel: string
  /** nur Quizzo: Anzahl der Teams (2–6); fehlt: Einzeln */
  teams?: number
  /** nur Lernangebot: Fach zum Anzeigen (z. B. „Biologie“) */
  fach?: string
  /** nur Video: Anfang und Ende in Sekunden (fehlt: vom Anfang bzw. bis zum Schluss) */
  von?: number
  bis?: number
  /** nur „Zettel sammeln“: Zettel je Schüler (1, 3, 5 oder 10) und Vorname an der Tafel (fehlt: ohne Namen) */
  zettel?: number
  namen?: true
  /** nur „Zettel sammeln“ (seit Version 22): danach abstimmen mit 1, 3 oder 5 Punkten je Schüler (fehlt: nicht vorbereitet) */
  abstimmen?: number
}

export type Element = Strich | Text | Form | Bild | Tabelle | Zettel | Verbinder | Abschnitt | Startknopf

/**
 * Hintergrund einer Seite (ein eigenes Bild): liegt bei (0, 0), lässt sich nicht auswählen oder radieren.
 * b, h: Größe des Bildes (ungedreht). drehung: in 90°-Schritten im Uhrzeigersinn (fehlt: 0) – gedreht liegt die
 * Seite weiter bei (0, 0), mit vertauschter Breite und Höhe bei 90° und 270°.
 * (Bis Version 5 waren auch PDF-Seiten Hintergrund; seit Version 6 sind sie Bild-Elemente.)
 */
export type Hintergrund = { dateiId: string; b: number; h: number; drehung?: 90 | 180 | 270 }

/** Sichtbare Breite und Höhe eines Hintergrunds (mit Drehung) */
export const hintergrundMass = (h: Hintergrund): [number, number] => (h.drehung === 90 || h.drehung === 270 ? [h.h, h.b] : [h.b, h.h])

/** Muster einer Seite (liniert, kariert …): wird gezeichnet, nicht gespeichert als Bild; fehlt: leeres Blatt */
export const MUSTERARTEN = [
  'liniert',
  'liniert-rand',
  'kariert-klein',
  'kariert-gross',
  'punkte',
  'lineatur',
  'millimeter',
  'koordinaten-1',
  'koordinaten-4',
  'isometrisch',
  'noten',
  'cornell',
  'spalten-2',
  'spalten-3',
  'wochenplan',
] as const
export type Musterart = (typeof MUSTERARTEN)[number]
/** abstand fehlt: mittel; farbe fehlt: grau */
export type Muster = { art: Musterart; abstand?: 'eng' | 'weit'; farbe?: 'blau' }

/** blatt: eigenes Blattmaß der Seite (z. B. einer PDF-Seite) statt des Formats der Tafel; gilt nur bei festen Formaten */
export type Seite = { id: string; elemente: Element[]; hintergrund?: Hintergrund; muster?: Muster; blatt?: { b: number; h: number } }

export type Kamera = { x: number; y: number; zoom: number }

/** Format einer Tafel: feste Blätter (wie ein Heft) oder eine unendliche Fläche */
export const FORMATE = ['16:9', 'a4-hoch', 'a4-quer', 'unendlich'] as const
export type Format = (typeof FORMATE)[number]
/** Neue Tafeln beginnen mit Blättern im Format des Bildschirms (passt genau aufs SMART Board) */
export const STANDARD_FORMAT: Format = '16:9'
export const istFormat = (x: unknown): x is Format => FORMATE.includes(x as Format)

export type Tafelbild = {
  schema: typeof TAFEL_SCHEMA
  version: typeof TAFEL_VERSION
  id: string
  titel: string
  /** feste Blätter oder unendliche Fläche */
  format: Format
  /** mindestens eine Seite */
  seiten: Seite[]
  /** welche Seite gerade zu sehen ist (0 = erste) */
  seiteNr: number
  kamera: Kamera
  /** Offene Fenster über der Tafel (Uhr, Timer, Notizen …) – gehören nicht zum Tafelbild selbst */
  fenster: FensterZustand[]
  geaendertAm: string
}

export const FARBEN = [
  { wert: '#0b1f4d', name: 'Dunkelblau' },
  { wert: '#111111', name: 'Schwarz' },
  { wert: '#c62828', name: 'Rot' },
  { wert: '#1b6b43', name: 'Grün' },
  { wert: '#1d4fc4', name: 'Blau' },
  { wert: '#e68a00', name: 'Orange' },
  { wert: '#6a1b9a', name: 'Violett' },
] as const

export const STAERKEN = [
  { wert: 3, name: 'fein' },
  { wert: 6, name: 'mittel' },
  { wert: 12, name: 'breit' },
] as const

/** Schriftgröße zu einer Strichstärke (fein, mittel, breit → klein, mittel, groß) */
export const schriftgroesse = (staerke: number): number => (staerke <= 3 ? 24 : staerke <= 6 ? 36 : 56)

/** Der Textmarker ist immer breiter als der Stift mit derselben Einstellung. */
export const MARKER_FAKTOR = 4
export const MARKER_DECKKRAFT = 0.35

export const ZOOM_MIN = 0.2
export const ZOOM_MAX = 5
export const MAX_SEITEN = 60
export const MAX_TEXT = 2000
/** Text in einer Form oder auf einem Zettel */
export const MAX_BLOCKTEXT = 1000
/** Längste Beschriftung eines Verbinders und längster Titel eines Abschnitts */
export const MAX_BESCHRIFTUNG = 200
/** Längster Name auf einem eingeschickten Zettel */
export const MAX_AUTOR = 40
/** Höchste Punktzahl an einem Zettel */
export const MAX_PUNKTE = 9999

/** Zufällige Kennung; crypto.randomUUID fehlt auf http-Seiten (Test im WLAN), deshalb getRandomValues. */
export function neueId(): string {
  const z = new Uint8Array(12)
  crypto.getRandomValues(z)
  return Array.from(z, (b) => b.toString(16).padStart(2, '0')).join('')
}

export const neueSeite = (elemente: Element[] = [], hintergrund?: Hintergrund): Seite => ({ id: neueId(), elemente, ...(hintergrund ? { hintergrund } : {}) })

/** Kennungen von Dateien – nur solche Zeichen */
export const istDateiId = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-f]{8,64}$/.test(x)
/** Kennung wie von neueId() (oder älter): kurz und unbedenklich */
const istKennung = (x: unknown): x is string => typeof x === 'string' && /^[0-9A-Za-z_-]{1,64}$/.test(x)
/** Kennung eines Quizzes bzw. einer Präsentation (UUID oder ähnlich – nur Buchstaben, Ziffern, - und _) */
export const istStartId = (x: unknown): x is string => typeof x === 'string' && /^[0-9A-Za-z_-]{1,64}$/.test(x)
const istMass = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0 && x <= 100000

/** Gültiges Muster oder undefined (unbekannte Arten fallen weg, die Seite bleibt dann leer) */
export function pruefeMuster(x: unknown): Muster | undefined {
  if (typeof x !== 'object' || x === null) return undefined
  const m = x as Record<string, unknown>
  const art = MUSTERARTEN.find((a) => a === m.art)
  if (!art) return undefined
  const neu: Muster = { art }
  if (m.abstand === 'eng' || m.abstand === 'weit') neu.abstand = m.abstand
  if (m.farbe === 'blau') neu.farbe = 'blau'
  return neu
}

function pruefeHintergrund(x: unknown): Hintergrund | undefined {
  if (typeof x !== 'object' || x === null) return undefined
  const h = x as Record<string, unknown>
  if (!istDateiId(h.dateiId) || !istMass(h.b) || !istMass(h.h)) return undefined
  const g: Hintergrund = { dateiId: h.dateiId, b: h.b, h: h.h }
  if (h.drehung === 90 || h.drehung === 180 || h.drehung === 270) g.drehung = h.drehung
  return g
}

function pruefeBlatt(x: unknown): { b: number; h: number } | undefined {
  if (typeof x !== 'object' || x === null) return undefined
  const m = x as Record<string, unknown>
  return istMass(m.b) && istMass(m.h) ? { b: m.b, h: m.h } : undefined
}

/**
 * Eine PDF-Seite als Bild, das das Blatt genau ausfüllt (auch gedreht: Bilder drehen um ihre linke obere Ecke).
 * Liefert Elemente (Bild zuunterst) und das Blattmaß der Seite.
 */
export function pdfAlsBild(h: Hintergrund, elemente: Element[] = [], pdf?: string): { elemente: Element[]; blatt: { b: number; h: number } } {
  const [b, hoehe] = hintergrundMass(h)
  const [x, y] = h.drehung === 90 ? [b, 0] : h.drehung === 180 ? [b, hoehe] : h.drehung === 270 ? [0, hoehe] : [0, 0]
  const bild: Bild = { art: 'bild', id: neueId(), x, y, b: h.b, h: h.h, dateiId: h.dateiId, ...(h.drehung ? { drehung: h.drehung === 270 ? -90 : h.drehung } : {}), ...(pdf ? { pdf } : {}) } // Bilder: −180° bis 180°
  return { elemente: [bild, ...elemente], blatt: { b, h: hoehe } }
}

/** Alle Dateien, die ein Tafelbild braucht (Bilder und Hintergründe) */
export function benutzteDateien(seiten: Seite[]): Set<string> {
  const ids = new Set<string>()
  for (const s of seiten) {
    if (s.hintergrund) ids.add(s.hintergrund.dateiId)
    for (const e of s.elemente) if (e.art === 'bild') ids.add(e.dateiId)
  }
  return ids
}

export function neuesTafelbild(titel = 'Tafel', format: Format = STANDARD_FORMAT): Tafelbild {
  return {
    schema: TAFEL_SCHEMA,
    version: TAFEL_VERSION,
    id: neueId(),
    titel,
    format,
    seiten: [neueSeite()],
    seiteNr: 0,
    kamera: { x: 0, y: 0, zoom: 1 },
    fenster: [],
    geaendertAm: new Date().toISOString(),
  }
}

/** Grenzen einer gefüllten Fläche */
export const MAX_LOECHER = 40
export const MAX_RING_PUNKTE = 5000

const istZahl = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const istObjekt = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const istFarbe = (x: unknown): x is string => typeof x === 'string' && /^#[0-9a-fA-F]{6}$/.test(x)
const istStaerke = (x: unknown): x is number => istZahl(x) && x > 0 && x <= 200
const istSchrift = (x: unknown): x is number => istZahl(x) && x >= 6 && x <= 400

/** Winkel auf -180 < w ≤ 180 Grad bringen */
export function normiereWinkel(w: number): number {
  const r = (((w + 180) % 360) + 360) % 360 - 180
  return r === -180 ? 180 : r
}

/** Gruppe und Drehung nur übernehmen, wenn sie gültig sind und etwas bedeuten (keine Drehung 0 speichern) */
function zusatz(x: Record<string, unknown>, drehbar: boolean): { gruppe?: string; drehung?: number; gesperrt?: true } {
  const z: { gruppe?: string; drehung?: number; gesperrt?: true } = {}
  if (typeof x.gruppe === 'string' && x.gruppe.length > 0 && x.gruppe.length <= 64) z.gruppe = x.gruppe
  if (x.gesperrt === true) z.gesperrt = true
  if (drehbar && istZahl(x.drehung)) {
    const w = normiereWinkel(x.drehung)
    if (Math.abs(w) > 1e-9) z.drehung = w
  }
  return z
}

function pruefeElement(x: unknown): Element | null {
  if (!istObjekt(x) || typeof x.id !== 'string' || !x.id) return null
  if (x.art === 'bild') {
    if (!istZahl(x.x) || !istZahl(x.y) || !istMass(x.b) || !istMass(x.h) || !istDateiId(x.dateiId)) return null
    return { art: 'bild', id: x.id, x: x.x, y: x.y, b: x.b, h: x.h, dateiId: x.dateiId, ...zusatz(x, true), ...(istKennung(x.pdf) ? { pdf: x.pdf } : {}) }
  }
  if (x.art === 'start') {
    const ziel = STARTZIELE.find((z) => z === x.ziel)
    if (!ziel || !istZahl(x.x) || !istZahl(x.y) || !istMass(x.b) || !istMass(x.h) || !istStartId(x.zielId)) return null
    if (ziel === 'lernangebot' && !istLernOrdner(x.zielId)) return null
    if (ziel === 'video' && !istVideoId(x.zielId)) return null
    if (ziel === 'zettel' && x.zielId !== ZETTEL_KNOPF_ID) return null
    const titel = typeof x.titel === 'string' ? x.titel.trim().slice(0, ziel === 'zettel' ? MAX_STARTFRAGE : MAX_STARTTITEL) : ''
    const k: Startknopf = { art: 'start', id: x.id, x: x.x, y: x.y, b: x.b, h: x.h, ziel, zielId: x.zielId, titel, ...zusatz(x, false) }
    if (ziel === 'quizzo' && istZahl(x.teams) && Number.isInteger(x.teams) && x.teams >= 2 && x.teams <= 6) k.teams = x.teams
    if (ziel === 'lernangebot' && typeof x.fach === 'string' && x.fach.trim()) k.fach = x.fach.trim().slice(0, MAX_STARTFACH)
    if (ziel === 'video') {
      const zeit = (z: unknown) => (istZahl(z) && Number.isInteger(z) && z >= 0 && z <= MAX_VIDEOZEIT ? z : undefined)
      const von = zeit(x.von)
      const bis = zeit(x.bis)
      if (von) k.von = von
      if (bis && bis > (von ?? 0)) k.bis = bis
    }
    if (ziel === 'zettel') {
      k.zettel = (STARTZETTEL as readonly unknown[]).includes(x.zettel) ? (x.zettel as number) : STARTZETTEL_VORGABE
      if (x.namen === true) k.namen = true
      if ((STARTPUNKTE as readonly unknown[]).includes(x.abstimmen)) k.abstimmen = x.abstimmen as number
    }
    return k
  }
  if (!istFarbe(x.farbe)) return null
  if (x.art === 'tabelle') {
    if (!istZahl(x.x) || !istZahl(x.y) || !istZahl(x.groesse) || x.groesse < 6 || x.groesse > 400) return null
    if (!Array.isArray(x.spalten) || !Array.isArray(x.zellen)) return null
    const spalten = x.spalten.slice(0, TABELLE_MAX_SPALTEN)
    if (!spalten.length || !spalten.every((b) => istZahl(b) && b >= 4 && b <= 10_000)) return null
    const zellen = x.zellen.slice(0, TABELLE_MAX_ZEILEN).map((z) => spalten.map((_, i) => (Array.isArray(z) && typeof z[i] === 'string' ? (z[i] as string).slice(0, MAX_ZELLTEXT) : '')))
    if (!zellen.length) return null
    const t: Tabelle = { art: 'tabelle', id: x.id, x: x.x, y: x.y, spalten: spalten as number[], zellen, groesse: x.groesse, farbe: x.farbe, ...(x.kopf === true ? { kopf: true } : {}), ...zusatz(x, true) }
    if (Array.isArray(x.zellFarben)) {
      const zf = zellen.map((z, r) => z.map((_, i) => {
        const zeile = (x.zellFarben as unknown[])[r]
        const f = Array.isArray(zeile) ? zeile[i] : null
        return istFarbe(f) ? f : null
      }))
      if (zf.some((z) => z.some((f) => f !== null))) t.zellFarben = zf
    }
    if (x.waerme === 'spalten' || x.waerme === 'zeilen') t.waerme = x.waerme
    return t
  }
  if (x.art === 'strich') {
    if (x.werkzeug !== 'stift' && x.werkzeug !== 'marker') return null
    if (!istStaerke(x.staerke) || !Array.isArray(x.punkte) || x.punkte.length === 0) return null
    const punkte: Punkt[] = []
    for (const p of x.punkte) {
      if (!Array.isArray(p) || !istZahl(p[0]) || !istZahl(p[1])) return null
      punkte.push([p[0], p[1], istZahl(p[2]) ? Math.min(1, Math.max(0, p[2])) : 0.5])
    }
    const s: Strich = { art: 'strich', id: x.id, werkzeug: x.werkzeug, farbe: x.farbe, staerke: x.staerke, druckEcht: x.druckEcht === true, punkte, ...zusatz(x, false) }
    if (x.flaeche === true && punkte.length >= 3) {
      s.flaeche = true
      const loecher = (Array.isArray(x.loecher) ? x.loecher : []).slice(0, MAX_LOECHER).flatMap((l): Punkt[][] => {
        if (!Array.isArray(l) || l.length < 3 || l.length > MAX_RING_PUNKTE) return []
        const ring: Punkt[] = []
        for (const p of l) {
          if (!Array.isArray(p) || !istZahl(p[0]) || !istZahl(p[1])) return []
          ring.push([p[0], p[1], 0.5])
        }
        return [ring]
      })
      if (loecher.length) s.loecher = loecher
    }
    return s
  }
  if (x.art === 'text') {
    if (!istZahl(x.x) || !istZahl(x.y) || typeof x.text !== 'string' || !x.text.trim()) return null
    if (!istZahl(x.groesse) || x.groesse < 6 || x.groesse > 400) return null
    return { art: 'text', id: x.id, x: x.x, y: x.y, text: x.text.slice(0, MAX_TEXT), groesse: x.groesse, farbe: x.farbe, ...zusatz(x, true) }
  }
  if (x.art === 'form') {
    const form = FORMEN.find((f) => f === x.form)
    if (!form || !istStaerke(x.staerke) || ![x.x1, x.y1, x.x2, x.y2].every(istZahl)) return null
    const f: Form = { art: 'form', id: x.id, form, x1: x.x1 as number, y1: x.y1 as number, x2: x.x2 as number, y2: x.y2 as number, farbe: x.farbe, staerke: x.staerke, ...zusatz(x, DREHBARE_FORMEN.includes(form)) }
    if (form === 'dreieck' && istZahl(x.spitze) && x.spitze !== 0.5) f.spitze = Math.min(1, Math.max(0, x.spitze))
    if (x.gefuellt === true && FUELLBARE_FORMEN.includes(form)) f.gefuellt = true
    if (x.linie === 'gestrichelt' || x.linie === 'gepunktet') f.linie = x.linie
    if (x.beidseitig === true && form === 'pfeil') f.beidseitig = true
    if ((form === 'linie' || form === 'pfeil') && Array.isArray(x.bogen) && istZahl(x.bogen[0]) && istZahl(x.bogen[1])) f.bogen = [x.bogen[0], x.bogen[1]]
    if (FUELLBARE_FORMEN.includes(form)) {
      if (x.hell === true && !f.gefuellt) f.hell = true
      if (typeof x.text === 'string' && x.text.trim()) {
        f.text = x.text.slice(0, MAX_BLOCKTEXT)
        f.textGroesse = istZahl(x.textGroesse) && x.textGroesse >= 6 && x.textGroesse <= 400 ? x.textGroesse : 24
      }
      if (x.map === 'kern') f.map = 'kern'
      if (x.zu === true) f.zu = true
    }
    return f
  }
  if (x.art === 'zettel') {
    if (!istZahl(x.x) || !istZahl(x.y) || !istMass(x.b) || !istMass(x.h) || typeof x.text !== 'string') return null
    const groesse = istZahl(x.groesse) && x.groesse >= 6 && x.groesse <= 400 ? x.groesse : 24
    const autor = typeof x.autor === 'string' ? x.autor.trim().slice(0, MAX_AUTOR) : ''
    const punkte = istZahl(x.punkte) ? Math.min(MAX_PUNKTE, Math.max(0, Math.round(x.punkte))) : -1
    return { art: 'zettel', id: x.id, x: x.x, y: x.y, b: x.b, h: x.h, text: x.text.slice(0, MAX_BLOCKTEXT), groesse, farbe: x.farbe, ...(autor ? { autor } : {}), ...(punkte >= 0 ? { punkte } : {}), ...zusatz(x, true) }
  }
  if (x.art === 'verbinder') {
    if (!istKennung(x.von) || !istKennung(x.nach) || x.von === x.nach || !istStaerke(x.staerke) || !Array.isArray(x.punkte)) return null
    const punkte = x.punkte.slice(0, 8).filter((p): p is [number, number] => Array.isArray(p) && istZahl(p[0]) && istZahl(p[1])).map((p): [number, number] => [p[0], p[1]])
    if (punkte.length < 2) return null
    const v: Verbinder = { art: 'verbinder', id: x.id, von: x.von, nach: x.nach, punkte, farbe: x.farbe, staerke: x.staerke, ...zusatz(x, false) }
    if (x.linie === 'gestrichelt' || x.linie === 'gepunktet') v.linie = x.linie
    if (x.spitzen === 'beide' || x.spitzen === 'keine') v.spitzen = x.spitzen
    if (x.eckig === true) v.eckig = true
    else if (istZahl(x.biegung) && Math.abs(x.biegung) > 1e-9) v.biegung = x.biegung
    if (typeof x.beschriftung === 'string' && x.beschriftung.trim()) v.beschriftung = x.beschriftung.slice(0, MAX_BESCHRIFTUNG)
    if (istSchrift(x.textGroesse)) v.textGroesse = x.textGroesse
    return v
  }
  if (x.art === 'abschnitt') {
    if (!istZahl(x.x) || !istZahl(x.y) || !istMass(x.b) || !istMass(x.h)) return null
    const titel = typeof x.titel === 'string' ? x.titel.slice(0, MAX_BESCHRIFTUNG) : ''
    return { art: 'abschnitt', id: x.id, x: x.x, y: x.y, b: x.b, h: x.h, titel, farbe: x.farbe, ...(istSchrift(x.titelGroesse) ? { titelGroesse: x.titelGroesse } : {}), ...(x.map === 'concept' ? { map: 'concept' as const } : {}), ...zusatz(x, false) }
  }
  return null
}

/** Unbekannte oder kaputte Elemente werden weggelassen, statt das ganze Bild zu verwerfen. */
export function pruefeElemente(x: unknown): Element[] {
  const alle = (Array.isArray(x) ? x : []).map(pruefeElement).filter((e): e is Element => e !== null)
  // Verbinder nur zwischen vorhandenen Elementen (keinen Verbindern); Abschnitte liegen immer hinten
  const enden = new Set(alle.filter((e) => e.art !== 'verbinder').map((e) => e.id))
  const gueltig = alle.filter((e) => e.art !== 'verbinder' || (enden.has(e.von) && enden.has(e.nach)))
  return [...gueltig.filter((e) => e.art === 'abschnitt'), ...gueltig.filter((e) => e.art !== 'abschnitt')]
}

/**
 * Prüft Daten aus dem Speicher oder aus einer Datei. Liefert ein gültiges Tafelbild (immer in der
 * aktuellen Version) oder null. Versteht Version 1 (ohne Seiten), 2 bis 23.
 */
export function pruefeTafel(roh: unknown): Tafelbild | null {
  if (!istObjekt(roh) || roh.schema !== TAFEL_SCHEMA) return null
  if (typeof roh.id !== 'string' || !roh.id) return null

  let seiten: Seite[]
  if (roh.version === 1) {
    seiten = [neueSeite(pruefeElemente(roh.elemente))] // Version 1: alles lag auf einer Fläche
  } else if (roh.version === 2 || roh.version === 3 || roh.version === 4 || roh.version === 5 || roh.version === 6 || roh.version === 7 || roh.version === 8 || roh.version === 9 || roh.version === 10 || roh.version === 11 || roh.version === 12 || roh.version === 13 || roh.version === 14 || roh.version === 15 || roh.version === 16 || roh.version === 17 || roh.version === 18 || roh.version === 19 || roh.version === 20 || roh.version === 21 || roh.version === 22 || roh.version === 23) {
    const ab5 = roh.version >= 5
    const ab6 = roh.version >= 6
    const ids = new Set<string>()
    seiten = (Array.isArray(roh.seiten) ? roh.seiten : []).slice(0, MAX_SEITEN).flatMap((s): Seite[] => {
      if (!istObjekt(s) || typeof s.id !== 'string' || !s.id || ids.has(s.id)) return []
      ids.add(s.id)
      const hintergrund = pruefeHintergrund(s.hintergrund)
      const muster = ab5 ? pruefeMuster(s.muster) : undefined
      const elemente = pruefeElemente(s.elemente)
      // Bis Version 5: PDF-Seite als Hintergrund → Bild-Element (ganz unten), die Seite behält das Maß der PDF-Seite.
      // Die PDF-Kennung des Hintergrunds (Version 4 und 5) geht ans Bild, damit die Seiten zusammengehören.
      if (hintergrund && istObjekt(s.hintergrund) && typeof s.hintergrund.pdf === 'string') {
        const pdf = istKennung(s.hintergrund.pdf) ? s.hintergrund.pdf : undefined
        return [{ id: s.id, ...pdfAlsBild(hintergrund, elemente, pdf), ...(muster ? { muster } : {}) }]
      }
      const blatt = ab6 ? pruefeBlatt(s.blatt) : undefined
      return [{ id: s.id, elemente, ...(hintergrund ? { hintergrund } : {}), ...(muster ? { muster } : {}), ...(blatt ? { blatt } : {}) }]
    })
    if (!seiten.length) seiten = [neueSeite()]
  } else return null

  const k = istObjekt(roh.kamera) ? roh.kamera : {}
  const zoom = istZahl(k.zoom) ? Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, k.zoom)) : 1
  return {
    schema: TAFEL_SCHEMA,
    version: TAFEL_VERSION,
    id: roh.id,
    titel: typeof roh.titel === 'string' && roh.titel.trim() ? roh.titel.trim().slice(0, 200) : 'Tafel',
    // Vor Version 5 war jede Tafel unendlich – so bleibt es auch
    format: typeof roh.version === 'number' && roh.version >= 5 && istFormat(roh.format) ? roh.format : 'unendlich',
    seiten,
    seiteNr: istZahl(roh.seiteNr) ? Math.min(seiten.length - 1, Math.max(0, Math.round(roh.seiteNr))) : 0,
    kamera: { x: istZahl(k.x) ? k.x : 0, y: istZahl(k.y) ? k.y : 0, zoom },
    fenster: pruefeFenster(roh.fenster), // fehlt bei Tafeln aus der ersten Fassung: dann leer
    geaendertAm: typeof roh.geaendertAm === 'string' ? roh.geaendertAm : new Date().toISOString(),
  }
}
