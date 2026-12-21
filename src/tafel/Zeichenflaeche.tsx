// Die Zeichenfläche: nimmt Maus, Finger und Stift entgegen (Pointer Events) und zeichnet auf zwei Ebenen.
//   untere Ebene: alle fertigen Elemente   ·   obere Ebene: was gerade entsteht oder bewegt wird, Auswahlrahmen, Radierer
// Regeln der Eingabe:
//   Stift und Maus arbeiten immer mit dem gewählten Werkzeug. Ein Finger tut das auch, bis einmal ein Stift
//   benutzt wurde – danach verschiebt er die Ansicht (Handballen-Schutz). Zwei Finger verschieben und zoomen immer.
//   Der Stift hat immer Vorrang: Liegt die Hand schon auf, wird ihre Geste (oder ein Fingerstrich) verworfen und der
//   Stift schreibt. Berührungen während des Schreibens und kurz danach gelten als Handballen und werden übergangen.
//   Mausrad verschiebt, Strg + Mausrad zoomt. Das Hand-Werkzeug verschiebt die Ansicht, am Laptop auch die
//   gehaltene Leertaste bei jedem Werkzeug.
// Regeln der Auswahl:
//   Ziehen auf freier Fläche spannt einen Rahmen auf; ausgewählt wird, was er berührt. Ziehen innerhalb des
//   Auswahlrahmens verschiebt die Auswahl, Ziehen an einem Griff ändert ihre Größe. Umschalt + Antippen nimmt
//   ein Element hinzu oder heraus. Gehört ein Element zu einer Gruppe, wird immer die ganze Gruppe gewählt
//   (Antippen, Rahmen, Umschalt); der Radierer nimmt dagegen nur, was er berührt.
// Regeln des Radierers:
//   Der Schwamm wischt nur die überfahrenen Teile von Strichen weg (Text, Formen, Bilder bleiben); ein Strich
//   zerfällt dabei in Reststücke an seiner Stelle. Der Element-Radierer entfernt alles Berührte als Ganzes.
//   Die Größe gilt in Bildschirm-Pixeln. Ein Wischzug (Aufsetzen bis Abheben) ist ein Schritt im Verlauf.
// Regeln des Zeichnens (damit auch langsame Geräte wie ein Smartboard mitkommen):
//   Gezeichnet wird höchstens einmal je Bildwechsel, auch wenn der Stift sich öfter meldet.
//   Kommt nur ein neuer Strich dazu, wird die untere Ebene ergänzt und nicht ganz neu gezeichnet.
// Laserpointer:
//   Zeichnet einen leuchtenden roten Schweif nur auf der oberen Ebene: Jeder Punkt ist 0,7 s voll zu sehen und nach
//   1,5 s verloschen (auch während noch gezeigt wird); an der Spitze ein Leuchtpunkt.
//   Nichts davon wird gespeichert, nichts kommt in den Verlauf oder ins PDF, der Speicherstand bleibt unberührt.
// Begradigen durch Halten:
//   Steht der Stift beim Zeichnen etwa 0,6 s still, wird der Strich – wenn eine Form erkannt wird – noch vor dem
//   Abheben durch die saubere Form ersetzt. Geht es danach weiter, bleibt er freihändig. Beim Abheben entstehen
//   zwei Schritte im Verlauf (Strich hinzufügen, durch die Form ersetzen), damit Rückgängig zuerst nur begradigt.
// Kritzeln zum Löschen:
//   Wird mit Stift oder Textmarker etwas mehrmals hin und her durchgestrichen (kern/kritzeln.ts), verschwindet es
//   beim Abheben zusammen mit dem Gekritzel – ein Schritt im Verlauf, Rückgängig holt es zurück.
// Tabelle:
//   Das Werkzeug fragt nach Zeilen und Spalten und legt die Tabelle an der Stelle an; danach wird die erste Zelle
//   beschrieben. Zellen beschreiben: mit dem Tabellen- oder Text-Werkzeug antippen, mit der Auswahl doppelt antippen.
//   Tab/Enter springt zur nächsten Zelle (am Ende kommt eine Zeile dazu), Umschalt + Tab zurück, Umschalt + Enter
//   bricht die Zeile um. Jede geänderte Zelle ist ein Schritt im Verlauf. Ist die Tabelle ausgewählt, lassen sich
//   die Trennlinien zwischen den Spalten ziehen.
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Symbol } from '../ui/Symbol.tsx'
import { auswahlRahmen, drehBasis, drehwinkel, GRIFF_GROESSE, GRIFF_TREFFER, GRIFF_ZEIGER, griffBei, griffe, imLasso, mitGruppen, nurEcken, skalierung, type AuswahlArt, type Griffname, type Skalierung } from '../kern/auswahl.ts'
import { biegeGriff, breite, beruehrtRechteck, gebogen, GERADE_FANG, drehePunkt, drehungVon, gedreht, gesamtRahmen, oberstesBei, rasteRichtung, rechteckAus, richtungsWinkel, skaliert, trifft, verschiebe, verschoben, ZEILENHOEHE, zoomeUm, zuTafel, type Rechteck } from '../kern/geometrie.ts'
import type { Befehl } from '../kern/befehle.ts'
import type { Schueler } from '../kern/klassen.ts'
import { freieFlaeche, umrissAusMaske } from '../kern/flaeche.ts'
import { kritzelZiele } from '../kern/kritzeln.ts'
import { linienRaster } from './fuellraster.ts'
import { begradige, HALTE_TOLERANZ, HALTEZEIT_MS } from '../kern/begradigen.ts'
import { formAllein, fuelleFlaeche } from '../kern/fuellen.ts'
import { anKante, fangeKante, type Instrument, type Kante } from '../kern/instrumente.ts'
import type { Formwahl, Werkzeug } from '../kern/einstellungen.ts'
import { kuerze, lebt, punktLeben, type Spur } from '../kern/laser.ts'
import { FUELLBARE_FORMEN, MAX_BLOCKTEXT, MAX_TEXT, type Formart, type Zettel, type Verbinder, type Abschnitt, MAX_BESCHRIFTUNG, MAX_ZELLTEXT, neueId, normiereWinkel, schriftgroesse, type Element, type Form, type Hintergrund, type Kamera, type Muster, type Strich, type Tabelle, type Text, type Startknopf } from '../kern/modell.ts'
import { istTipp, startknopfBei, TIPP_WEG as KNOPF_TIPP_WEG } from '../kern/startknopf.ts'
import { kannUmhaengen, mindmapVon, nachfahren, type Wie } from '../kern/mindmap.ts'
import { ANDOCK_HALTEN, ANDOCK_NAH, andockZiel, type Frage } from '../kern/conceptmap.ts'
import { aufsBlatt, DUNKEL, hellerTon, kannText, wortPasst, mitFormText, neuerZettel, textFarbe, textfeld, zettelFeld } from '../kern/bloecke.ts'
import { imInnern, abschnittKopf, beschriftungsGroesse, beschriftungsMitte, rahmen as rahmenVon, titelGroesse, verbinderMitte } from '../kern/geometrie.ts'
import { abschnittInhalt, ABSCHNITT_MASS, biegungZu, endeBei, gleicherBlock, mitlaufende, mitWeg, neuerAbschnitt, neuerVerbinder, plusGriffe, stilAusForm, verbinderAn, zeigtPlus, type Richtung } from '../kern/verbinder.ts'
import { tabelleAufsBlatt, innen, zelleFuellen, mitSpaltenbreite, mitZelle, naechsteZelle, namenTabelle, neueTabelle, trennerBei, zeileDazu, zelleBei, zellLage, zellRand } from '../kern/tabelle.ts'
import { Tabellenwahl } from './Tabellenwahl.tsx'
import { Kontextmenue, menueMass, type Menuepunkt } from './Kontextmenue.tsx'
import { aufsBlattGeholt, DRUCK_MS, DRUCK_TOLERANZ } from '../kern/einfuegen.ts'
import { fahrtSchritt, fahrtVon, geschwindigkeit, gleicheKamera, merkeProbe, RUHE, schwungSchritt, type Fahrt, type Probe } from '../kern/schwung.ts'
import { beginneWischzug, neueTeile, RADIERER_RADIUS, RADIERER_STANDARD, wischBefehl, wischeWeiter, type Radierer, type Wischzug } from '../kern/radieren.ts'
import { beiBildGeladen } from './bildquellen.ts'
import { messBeginn, obenGezeichnet, untenGezeichnet } from './messung.ts'
import { aufBlatt, type Blatt } from '../kern/blatt.ts'
import { frei } from '../kern/sperren.ts'
import { alsFrage, schneideAufBlatt, SCHRIFT, zeichne, zeichneBlatt, zeichneFragen, zeichneHintergrund, zeichneLaser, zeichneMuster, zeichnePlaketten } from './zeichnen.ts'

export type { Werkzeug }


type Props = {
  elemente: Element[]
  /** z. B. eine importierte PDF-Seite; liegt unter allem und lässt sich nicht verändern */
  hintergrund?: Hintergrund
  /** Muster der Seite (liniert, kariert …); liegt unter allem */
  muster?: Muster
  kamera: Kamera
  werkzeug: Werkzeug
  farbe: string
  staerke: number
  /** Art und Größe des Radierers (fehlt: Schwamm, mittel) */
  radierer?: Radierer
  /** Füllung, Linienart und Pfeilspitzen neuer Formen (fehlt: Umriss, durchgezogen, eine Spitze) */
  formwahl?: Formwahl
  /** Auswahl mit Rechteck oder Lasso (fehlt: Rechteck) */
  auswahlArt?: AuswahlArt
  /** Kennungen der ausgewählten Elemente */
  auswahl: string[]
  beiHinzu: (e: Element) => void
  beiRadieren: (ids: string[]) => void
  /** Ein fertiger Wischzug des Schwamms */
  beiBefehl: (b: Befehl) => void
  beiErsetzen: (vorher: Element[], nachher: Element[]) => void
  /** Kurzer Hinweis an die Lehrkraft (z. B. „Fläche nicht geschlossen“) */
  beiHinweis?: (text: string) => void
  beiAuswahl: (ids: string[]) => void
  beiKamera: (k: Kamera) => void
  /** Größe des Blatts (Tafel mit festem Format) oder null/fehlt: unendliche Fläche */
  blatt?: Blatt | null
  /** Begrenzt eine Ansicht beim Verschieben und Zoomen (auf das Blatt); fehlt: keine Grenze */
  begrenze?: (k: Kamera) => Kamera
  /** Wie `begrenze`, aber weich (Gummiband am Rand), solange der Finger schiebt; fehlt: wie `begrenze` */
  dehne?: (k: Kamera) => Kamera
  /** Die Ansicht sanft zu dieser Kamera fahren (n zählt jede neue Fahrt); ohne Animation springt sie hin */
  fahrtZiel?: { kamera: Kamera; n: number } | null
  /** Ein Start-Knopf wurde angetippt (fehlt: Knöpfe starten nicht, z. B. auf Schülergeräten) */
  beiStart?: (k: Startknopf) => void
  /** Lineal, Geodreieck, Winkelmesser: ein Strich, der dicht an einer Kante beginnt, wird angelegt */
  instrumente?: Instrument[]
  /**
   * Langes Drücken mit dem Finger (ohne Bewegung) oder Rechtsklick: ein Menü an dieser Stelle. `punkte` liefert seine
   * Einträge für die Stelle (Tafel-Koordinaten), `tabelle`: dazu „Tabelle hier“. Fehlt: kein Menü (z. B. auf der Bühne).
   */
  kontext?: { punkte: (tx: number, ty: number) => Menuepunkt[]; tabelle?: boolean }
  /** Namen der Klasse für „Tabelle mit Namen“ (nur in der Tafel einer Klasse) */
  klassenNamen?: readonly Schueler[]
  /** Ein Element beschreiben wie nach einem Doppeltipp (Knopf „T“ an der Auswahl); `n` zählt bei jedem Druck hoch; `neu`: ein eben angelegter Mindmap-Knoten (leer verlassen: verwerfen) */
  bearbeiten?: { id: string; n: number; neu?: boolean }
  /**
   * Mindmap (SPEC-maps): Text eines Knotens übernehmen (weiter: danach einen Unterpunkt bzw. ein Geschwister anlegen),
   * aus einem Plus-Griff einen Unterpunkt anlegen, Plakette eines zugeklappten Knotens angetippt. `plaketten`: wo sie stehen.
   */
  mindmap?: {
    /** liefert bei `weiter` den neuen Knoten, damit sein Schreibfeld ohne Lücke im Fokus aufgeht */
    beiText: (id: string, text: string, neu: boolean, weiter?: Wie) => Form | null
    beiDazu: (id: string, wie: Wie) => void
    beiKlapp: (id: string) => void
    /** Knoten auf einen anderen gezogen und losgelassen: darunter einreihen */
    beiUmhaengen: (id: string, zielId: string) => void
    plaketten: Plakette[]
  }
  /**
   * Concept Map (SPEC-maps, K2): Fragezeichen an unbeschrifteten Pfeilen, laufendes „Verbinden“ (Kennung des Anfangs),
   * Ziel gewählt (null: abgebrochen), liegt ein Element in einer Concept Map, Vorschläge für das Verbindungswort.
   */
  concept?: {
    fragen: Frage[]
    verbinden: string | null
    beiZiel: (id: string | null) => void
    istDrin: (id: string) => boolean
    vorschlaege: () => string[]
    /** Begriff nah an einen anderen gezogen, kurz gehalten und losgelassen: auf Abstand rücken und verbinden */
    beiAndocken?: (id: string, zielId: string, dx: number, dy: number) => void
  }
}
const KEINE_FRAGEN: Frage[] = []

/** Plakette an einem zugeklappten Mindmap-Knoten (kern/mindmap.ts `plaketten`) */
export type Plakette = { id: string; x: number; y: number; r: number; n: number; farbe: string }
const KEINE_PLAKETTEN: Plakette[] = []
/** Die Plakette an der Stelle (Tafel) – mindestens 44 px Trefferfläche */
const plaketteAn = (liste: Plakette[] | undefined, x: number, y: number, zoom: number): string | null =>
  liste?.find((p) => Math.hypot(x - p.x, y - p.y) <= Math.max(p.r, GRIFF_TREFFER / 2 / zoom))?.id ?? null

/** So nah (Bildschirm-Pixel) muss ein Strich an einer Kante beginnen, damit er angelegt wird */
const KANTEN_FANG = 24

/** Fangradius der Auswahl in Bildschirm-Pixeln */
const FANG_RADIUS = 8
const DOPPELTIPP_MS = 450
/** Kürzere Wege (Bildschirm-Pixel) gelten als Antippen, nicht als Ziehen */
const TIPP_WEG = 4
const OHNE_FORMWAHL: Formwahl = { gefuellt: false, hell: false, linienart: 'voll', beidseitig: false }
/** Was eine neue Form von der Wahl in der Leiste bekommt */
const formZusatz = (w: Formart, f: Formwahl): Partial<Form> => ({
  ...(f.gefuellt && FUELLBARE_FORMEN.includes(w) ? { gefuellt: true as const } : f.hell && FUELLBARE_FORMEN.includes(w) ? { hell: true as const } : {}),
  ...(f.linienart !== 'voll' ? { linie: f.linienart } : {}),
  ...(f.beidseitig && w === 'pfeil' ? { beidseitig: true as const } : {}),
})
/** Genau eine Linie oder ein Pfeil ausgewählt? Dann hat sie Griffe an den Enden und in der Mitte statt am Rahmen. */
const linieAllein = (gewaehlt: Element[]): Form | null => {
  const f = gewaehlt.length === 1 ? gewaehlt[0] : null
  return f?.art === 'form' && (f.form === 'linie' || f.form === 'pfeil') ? f : null
}
/** Genau ein Verbinder ausgewählt? Dann kein Rahmen mit Griffen, nur (wenn gerade) der Griff zum Biegen. */
const verbinderAllein = (gewaehlt: Element[]): Verbinder | null => (gewaehlt.length === 1 && gewaehlt[0].art === 'verbinder' ? gewaehlt[0] : null)
/** Genau ein Block (Form mit Fläche oder Zettel) ausgewählt? Dann gibt es die Plus-Griffe zum Weiterbauen. */
const blockAllein = (gewaehlt: Element[]): Form | Zettel | null => (gewaehlt.length === 1 && zeigtPlus(gewaehlt[0]) ? gewaehlt[0] : null)
/** Griffe am Auswahlrahmen: keine bei einer Linie oder einem Verbinder allein; Abschnitte drehen sich nicht */
function rahmenGriffe(gewaehlt: Element[], r: Rechteck, zoom: number) {
  if (linieAllein(gewaehlt) || verbinderAllein(gewaehlt)) return []
  const alle = griffe(r, zoom, nurEcken(gewaehlt))
  return gewaehlt.every((e) => e.art === 'abschnitt' || e.art === 'start') ? alle.filter((g) => g.name !== 'drehen') : alle
}
const biegeGriffVon = (v: Verbinder) => (v.eckig ? null : verbinderMitte(v))
/** Plus-Griff an der Stelle (Tafel) oder null */
function plusGriffBei(r: Rechteck, x: number, y: number, zoom: number): Richtung | null {
  for (const g of plusGriffe(r, zoom)) if (Math.hypot(x - g.x, y - g.y) <= GRIFF_TREFFER / 2 / zoom) return g.richtung
  return null
}
type Linienpunkt = 'anfang' | 'ende' | 'mitte'
/** Die Griffe einer Linie; den in der Mitte nur, wenn daneben noch Platz zum Anfassen und Verschieben bleibt */
function linienGriffe(f: Form, zoom: number): { punkt: Linienpunkt; x: number; y: number }[] {
  const g: { punkt: Linienpunkt; x: number; y: number }[] = [
    { punkt: 'anfang', x: f.x1, y: f.y1 },
    { punkt: 'ende', x: f.x2, y: f.y2 },
  ]
  if (Math.hypot(f.x2 - f.x1, f.y2 - f.y1) * zoom >= 2.5 * GRIFF_TREFFER) {
    const [bx, by] = biegeGriff(f)
    g.push({ punkt: 'mitte', x: bx, y: by })
  }
  return g
}
const linienGriffBei = (f: Form, x: number, y: number, zoom: number): Linienpunkt | null => {
  let best: { punkt: Linienpunkt; d: number } | null = null
  for (const g of linienGriffe(f, zoom)) {
    const d = Math.hypot(x - g.x, y - g.y)
    if (d <= GRIFF_TREFFER / 2 / zoom && (!best || d < best.d)) best = { punkt: g.punkt, d }
  }
  return best?.punkt ?? null
}
/** Ein Ende verschieben (Richtung rastet wie beim Zeichnen ein; mit Umschalt immer) – oder in der Mitte biegen */
function linieGezogen(f: Form, punkt: Linienpunkt, x: number, y: number, zoom: number, immer: boolean): Form {
  if (punkt === 'mitte') return gebogen(f, x, y, GERADE_FANG / zoom)
  const gerade = !f.bogen
  if (punkt === 'ende') {
    const [x2, y2] = gerade ? rasteRichtung(f.x1, f.y1, x, y, immer) : [x, y]
    return { ...f, x2, y2 }
  }
  const [x1, y1] = gerade ? rasteRichtung(f.x2, f.y2, x, y, immer) : [x, y]
  return { ...f, x1, y1 }
}
/** Abstand der Lasso-Punkte (Bildschirm-Pixel) */
const LASSO_SCHRITT = 3

const vorschau = (a: Extract<Aktiv, { art: 'skalieren' }>) =>
  a.s ? a.originale.map((e) => skaliert(e, a.s!.ax, a.s!.ay, a.s!.sx, a.s!.sy, a.s!.gleichmaessig)) : a.originale

type Aktiv =
  /** halt: wo der Stift zuletzt stillzustehen begann (Bildschirm); begradigt: die erkannte Form nach dem Halten */
  | { art: 'zeichnen'; zeiger: number; strich: Strich; halt: { x: number; y: number }; begradigt: Form | Strich | null; kante: Anlage | null }
  | { art: 'form'; zeiger: number; form: Form }
  | { art: 'zeigen'; zeiger: number; spur: Spur }
  /** x/y: Zeiger (Bildschirm), vx/vy: wo er zuletzt war; wisch: der Wischzug des Schwamms (Element-Radierer: null) */
  | { art: 'radieren'; zeiger: number; ids: Set<string>; x: number; y: number; vx: number; vy: number; wisch: Wischzug | null }
  /** tipp: das angetippte Element – wird bei einem bloßen Antippen (ohne Ziehen) allein ausgewählt */
  | { art: 'ziehen'; zeiger: number; startX: number; startY: number; originale: Element[]; dx: number; dy: number; tipp: Element | null; /** Mindmap: Knoten, unter den der gezogene beim Loslassen kommt */ ziel?: string | null; /** Concept Map: Begriff in der Nähe (wartet), gefärbt nach kurzem Halten (`dock`) */ nah?: string | null; dock?: string | null; uhr?: number }
  | { art: 'skalieren'; zeiger: number; griff: Griffname; startX: number; startY: number; inhalt: Rechteck; originale: Element[]; s: Skalierung | null }
  /** Drehen um die Mitte (cx, cy) der Auswahl; x/y: Zeiger (Tafel-Koordinaten), basis: bisherige Drehung zum Einrasten */
  | { art: 'drehen'; zeiger: number; cx: number; cy: number; startX: number; startY: number; x: number; y: number; basis: number; originale: Element[]; winkel: number }
  /** Auswahlrahmen aufziehen (Tafel-Koordinaten); dazu: was schon vorher ausgewählt war und bleibt (Umschalt) */
  /** Rechteck aufziehen – oder mit dem Lasso frei umfahren (dann sammelt `lasso` die Punkte) */
  | { art: 'rahmen'; zeiger: number; x1: number; y1: number; x2: number; y2: number; dazu: string[]; lasso: [number, number][] | null }
  /** roh: Ansicht ohne Grenze (gezeigt wird sie gedehnt); proben: letzte Orte für den Schwung beim Loslassen */
  | { art: 'schwenken'; zeiger: number; x: number; y: number; roh: Kamera; proben: Probe[] }
  /** Eine Linie oder einen Pfeil am Griff in der Mitte biegen – oder ein Ende verschieben */
  | { art: 'biegen'; zeiger: number; f: Form; neu: Form; punkt: Linienpunkt }
  | { art: 'geste'; mitteX: number; mitteY: number; abstand: number; roh: Kamera; proben: Probe[] }
  /**
   * Auf einem Start-Knopf aufgesetzt (jedes Werkzeug außer der Auswahl): Hebt der Zeiger gleich wieder ab, startet der
   * Knopf; bewegt er sich, beginnt an der Stelle (x, y, Bildschirm) das gewählte Werkzeug wie sonst auch.
   */
  | { art: 'antippen'; zeiger: number; x: number; y: number; t: number; knopf: Startknopf }
  /** Auf der Plakette eines zugeklappten Mindmap-Knotens aufgesetzt (jedes Werkzeug): ein Tipp klappt auf */
  | { art: 'plakette'; zeiger: number; x: number; y: number; t: number; id: string }
  /** Concept Map nach „Verbinden“: der Tipp wählt das Ziel (ziel null: daneben – abbrechen) */
  | { art: 'verbinden'; zeiger: number; x: number; y: number; t: number; ziel: string | null }
  /** Abschnitt aufziehen (Tafel-Koordinaten) */
  | { art: 'abschnitt'; zeiger: number; x1: number; y1: number; x2: number; y2: number }
  /** Aus einem Plus-Griff weiterbauen: Zeiger bei x/y (Tafel); weit: schon gezogen (sonst Antippen) */
  | { art: 'weiter'; zeiger: number; block: Form | Zettel; richtung: Richtung; sx: number; sy: number; x: number; y: number; weit: boolean }
  /** Einen geraden Verbinder in der Mitte biegen */
  | { art: 'verbiegen'; zeiger: number; v: Verbinder; neu: Verbinder }
  /** Breite einer Tabellenspalte ziehen: startX in den Koordinaten der Tabelle */
  | { art: 'spalte'; zeiger: number; t: Tabelle; spalte: number; startX: number; breite: number; neu: Tabelle }

/** Ein Strich am Lineal: Werkzeug und Kante beim Aufsetzen, Abstand = halbe Strichbreite */
type Anlage = { i: Instrument; k: Kante; abstand: number }

/** zelle: es wird eine Zelle einer Tabelle beschrieben (x, y: ihre linke obere Ecke, gedreht wie die Tabelle) */
/** block: es wird der Text einer Form oder eines Zettels geschrieben (vorher: wie das Element vorher war; beim neuen Zettel ist er noch nicht auf der Tafel) */
type Editor = { id: string | null; x: number; y: number; groesse: number; farbe: string; text: string; vorher: Text | null; zelle?: { t: Tabelle; r: number; s: number }; block?: { vorher: Form | Zettel; neu: boolean }; titel?: Verbinder | Abschnitt }

/** Wurde in dieser Sitzung schon ein Stift benutzt? Dann verschieben Finger nur noch (gilt über Seitenwechsel hinweg). */
let stiftGesehen = false
/** Wann der Stift zuletzt die Fläche berührte (ms) – kurz danach aufgelegte Finger sind der Handballen */
let letzterStift = -Infinity
const BALLEN_MS = 1000
/** Nur für Tests: den Handballen-Schutz zurücksetzen */
export const vergissStift = () => {
  stiftGesehen = false
  letzterStift = -Infinity
}
/** So lange muss der Stift zum Begradigen stillstehen (ms) */
let haltezeit = HALTEZEIT_MS
/** Nur für Tests: kürzere Haltezeit */
export const setzeHaltezeit = (ms: number) => {
  haltezeit = ms
}

const keineGrenze = (k: Kamera) => k
/** Uhr für Geschwindigkeiten (ms) – derselbe Takt wie die Bildwechsel */
/** Werkzeuge, die schon beim Aufsetzen handeln (kein Ziehen): vom Start-Knopf weggezogen tun sie nichts */
const SOFORT_WERKZEUGE: readonly Werkzeug[] = ['text', 'zettel', 'fuellen', 'tabelle']

const jetzt = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())
/** Darf sich die Ansicht von selbst bewegen? Nicht bei „Bewegung reduzieren“ und nicht ohne Bildwechsel-Takt (Tests). */
const sanft = () =>
  typeof requestAnimationFrame === 'function' && typeof window !== 'undefined' && typeof window.matchMedia === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
const KEINE: Instrument[] = []

/**
 * Wo das Eingabefeld für den Text einer Form oder eines Zettels liegt (Tafel-Koordinaten, ungedreht): beim Zettel
 * der ganze Zettel in seinem hellen Ton (gedreht um die linke obere Ecke), bei der Form ihr Textfeld, durchsichtig
 * (gedreht um ihre Mitte).
 */
function blockLage(e: Form | Zettel): { x: number; y: number; b: number; h: number; rand: number; grund: string; drehung: number; ox: number; oy: number } {
  if (e.art === 'zettel') {
    const f = zettelFeld(e)
    return { x: e.x, y: e.y, b: e.b, h: e.h, rand: f.x, grund: hellerTon(e.farbe), drehung: drehungVon(e), ox: 0, oy: 0 }
  }
  const t = textfeld(e)
  return { x: t.x - t.b / 2, y: t.y - t.h / 2, b: t.b, h: t.h, rand: 0, grund: 'transparent', drehung: drehungVon(e), ox: (e.x1 + e.x2) / 2 - (t.x - t.b / 2), oy: (e.y1 + e.y2) / 2 - (t.y - t.h / 2) }
}

/** Wo das Eingabefeld für die Beschriftung eines Verbinders oder den Titel eines Abschnitts liegt (Tafel) */
function titelLage(e: Verbinder | Abschnitt): { x: number; y: number; b: number; h: number } {
  if (e.art === 'abschnitt') return { x: e.x, y: e.y, b: Math.max(e.b, 240), h: abschnittKopf(e) }
  const g = beschriftungsGroesse(e)
  const [b, h] = [Math.max(280, g * 12), g * ZEILENHOEHE * 2 + 12]
  const [mx, my] = beschriftungsMitte(e, b, h)
  return { x: mx - b / 2, y: my - h / 2, b, h }
}

export function Zeichenflaeche({ elemente, hintergrund, muster, kamera, werkzeug, farbe, staerke, radierer = RADIERER_STANDARD, auswahlArt = 'rechteck', formwahl = OHNE_FORMWAHL, auswahl, beiHinzu, beiRadieren, beiBefehl, beiErsetzen, beiHinweis, beiAuswahl, beiKamera, blatt = null, begrenze = keineGrenze, dehne, fahrtZiel, instrumente = KEINE, kontext, beiStart, bearbeiten, klassenNamen = [], mindmap, concept }: Props) {
  const rahmen = useRef<HTMLDivElement>(null)
  const unten = useRef<HTMLCanvasElement>(null)
  const oben = useRef<HTMLCanvasElement>(null)
  const [groesse, setGroesse] = useState({ b: 0, h: 0, dpr: 1 })
  const [versteckt, setVersteckt] = useState<Set<string>>(new Set())
  /** Kennung der Form, deren Text gerade im Eingabefeld geschrieben wird (die Form selbst bleibt sichtbar) */
  const [textAus, setTextAus] = useState<string | null>(null)
  const [editor, setEditor] = useState<Editor | null>(null)
  /** Feld „Tabelle einfügen“: wo angetippt wurde (Tafel) und wo das Feld steht (Bildschirm) */
  const [wahl, setWahl] = useState<{ tx: number; ty: number; x: number; y: number } | null>(null)
  /** Menü nach langem Drücken oder Rechtsklick: Stelle auf der Tafel und auf dem Bildschirm */
  const [menue, setMenue] = useState<{ tx: number; ty: number; x: number; y: number } | null>(null)
  /** Kurz eingeblendetes Schloss beim Antippen eines gesperrten Elements (Bildschirm-Pixel) */
  const [schloss, setSchloss] = useState<{ x: number; y: number; n: number } | null>(null)
  const schlossUhr = useRef<ReturnType<typeof setTimeout> | null>(null)
  function zeigeSchloss(x: number, y: number) {
    if (schlossUhr.current) clearTimeout(schlossUhr.current)
    setSchloss((alt) => ({ x, y, n: (alt?.n ?? 0) + 1 }))
    schlossUhr.current = setTimeout(() => setSchloss(null), 1400)
    if (!schlossErklaert.current) beiHinweis?.('Gesperrt. Zum Entsperren lange drücken oder rechts klicken.') // einmal genügt
    schlossErklaert.current = true
  }
  const schlossErklaert = useRef(false)
  /** Aufgesetzt auf einem gesperrten Element (Tafel-Koordinaten): bleibt es ein Tipp, erscheint das Schloss */
  const sperrTipp = useRef<[number, number] | null>(null)
  useEffect(() => () => { if (schlossUhr.current) clearTimeout(schlossUhr.current) }, [])
  /** Ein Finger liegt still auf: nach `DRUCK_MS` öffnet sich das Menü (zeiger: welcher Finger, x/y: wo er aufsetzte) */
  const druck = useRef<{ uhr: ReturnType<typeof setTimeout>; zeiger: number; x: number; y: number } | null>(null)
  /** Art des zuletzt aufgesetzten Zeigers – ein Rechtsklick-Menü gibt es nur nach der Maus */
  const letzterTyp = useRef('')
  // Bilder werden nachgeladen; ist eines da, neu zeichnen
  const [bildStand, setBildStand] = useState(0)
  useEffect(() => beiBildGeladen(() => setBildStand((n) => n + 1)), [])

  /** Eine verschobene Ansicht, die erst mit dem nächsten Bildwechsel weitergemeldet wird */
  const kameraOffen = useRef<Kamera | null>(null)
  // Aktuelle Werte für die Eingabe-Funktionen (die sich sonst bei jedem Zeichnen neu anmelden müssten)
  const dehnen = dehne ?? begrenze
  const stand = useRef({ elemente, kamera, werkzeug, farbe, staerke, radierer, auswahlArt, formwahl, auswahl, editor, blatt, begrenze, dehnen, instrumente, kontext, beiStart, mindmap, concept })
  stand.current = { elemente, kamera: kameraOffen.current ?? kamera, werkzeug, farbe, staerke, radierer, auswahlArt, formwahl, auswahl, editor, blatt, begrenze, dehnen, instrumente, kontext, beiStart, mindmap, concept }
  /** Wo Maus oder schwebender Stift gerade ist (Bildschirm) – dort zeigt ein Kreis die Größe des Radierers (beim Laserpointer: ein roter Punkt) */
  const schwebe = useRef<{ x: number; y: number } | null>(null)
  /** Spuren des Laserpointers: nur hier auf der oberen Ebene, nie gespeichert, nicht im Verlauf */
  const spuren = useRef<Spur[]>([])
  const nachgeplant = useRef<ReturnType<typeof setTimeout> | null>(null)

  const zeiger = useRef(new Map<number, { x: number; y: number; typ: string }>())
  const aktiv = useRef<Aktiv | null>(null)
  const letzterTipp = useRef<{ id: string; zeit: number } | null>(null)

  // ---------- Leertaste gehalten: Ansicht verschieben (am Laptop, bei jedem Werkzeug) ----------
  const [leertaste, setLeertaste] = useState(false)
  useEffect(() => {
    const imFeld = (e: KeyboardEvent) => {
      const ziel = e.target as HTMLElement | null
      return !!ziel && (ziel.tagName === 'INPUT' || ziel.tagName === 'TEXTAREA' || ziel.tagName === 'SELECT' || ziel.isContentEditable)
    }
    const runter = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== ' ') return
      if (imFeld(e) || e.ctrlKey || e.metaKey || e.altKey) return
      e.preventDefault() // sonst rollt die Seite oder der zuletzt geklickte Knopf wird noch einmal gedrückt
      setLeertaste(true)
    }
    const hoch = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ') setLeertaste(false)
    }
    const weg = () => setLeertaste(false)
    window.addEventListener('keydown', runter)
    window.addEventListener('keyup', hoch)
    window.addEventListener('blur', weg)
    return () => {
      window.removeEventListener('keydown', runter)
      window.removeEventListener('keyup', hoch)
      window.removeEventListener('blur', weg)
    }
  }, [])
  const leer = useRef(leertaste)
  leer.current = leertaste

  // ---------- Größe der Fläche verfolgen ----------
  useLayoutEffect(() => {
    const el = rahmen.current
    if (!el) return
    const messen = () => setGroesse({ b: el.clientWidth, h: el.clientHeight, dpr: window.devicePixelRatio || 1 })
    messen()
    if (typeof ResizeObserver === 'undefined') return
    const beobachter = new ResizeObserver(messen)
    beobachter.observe(el)
    return () => beobachter.disconnect()
  }, [])

  /** Bereitet eine Ebene vor: leeren und Kamera einstellen. Liefert null, wenn es (noch) nichts zu zeichnen gibt. */
  function ebene(canvas: HTMLCanvasElement | null, k: Kamera) {
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return null
    const { dpr } = groesse
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.setTransform(dpr * k.zoom, 0, 0, dpr * k.zoom, dpr * k.x, dpr * k.y)
    return ctx
  }

  // ---------- Untere Ebene: alle fertigen Elemente ----------
  /** Was die untere Ebene gerade zeigt – um nach einem neuen Strich nur diesen zu ergänzen */
  const gezeigt = useRef<{ elemente: Element[]; rest: unknown[] } | null>(null)
  /** Beim Abheben schon unten eingezeichnet – muss beim Ergänzen nicht noch einmal gezeichnet werden */
  const schonFest = useRef(new WeakSet<Element>())
  useEffect(() => {
    const beginn = messBeginn()
    const plaketten = mindmap?.plaketten ?? KEINE_PLAKETTEN
    const fragen = concept?.fragen ?? KEINE_FRAGEN
    const rest = [hintergrund, kamera, groesse, versteckt, bildStand, blatt, muster, textAus, plaketten, fragen]
    const alt = gezeigt.current
    gezeigt.current = { elemente, rest }
    const nurDazu = alt !== null && alt.rest.every((x, i) => x === rest[i]) && alt.elemente.length <= elemente.length && alt.elemente.every((e, i) => e === elemente[i])
    if (nurDazu) {
      // Alles Bisherige steht noch da: nur das Neue einzeichnen. Bei vollen Seiten spart das nach jedem Strich viel Zeit.
      const ctx = unten.current?.getContext('2d')
      if (ctx) {
        ctx.save()
        if (blatt) schneideAufBlatt(ctx, blatt[0], blatt[1], kamera.zoom)
        for (const e of elemente.slice(alt.elemente.length)) if (!schonFest.current.has(e) && !versteckt.has(e.id)) zeichne(ctx, e)
        ctx.restore()
      }
    } else {
      schonFest.current = new WeakSet()
      const ctx = ebene(unten.current, kamera)
      if (!ctx) {
        gezeigt.current = null
        return
      }
      ctx.save()
      if (blatt) {
        // Festes Format: weißes Blatt, und nichts ragt darüber hinaus
        zeichneBlatt(ctx, blatt[0], blatt[1], kamera.zoom)
        schneideAufBlatt(ctx, blatt[0], blatt[1], kamera.zoom)
      }
      if (muster && !hintergrund) {
        // nur den sichtbaren Ausschnitt mustern (auf der unendlichen Fläche läuft das Muster endlos weiter)
        const z = kamera.zoom
        zeichneMuster(ctx, muster, [-kamera.x / z, -kamera.y / z, (groesse.b - kamera.x) / z, (groesse.h - kamera.y) / z], blatt, z)
      }
      if (hintergrund) zeichneHintergrund(ctx, hintergrund)
      const offen = new Set(fragen.map((f) => f.id))
      for (const e of elemente) if (!versteckt.has(e.id)) zeichne(ctx, offen.has(e.id) ? alsFrage(e) : e, false, e.id === textAus)
      zeichnePlaketten(ctx, plaketten)
      zeichneFragen(ctx, fragen.filter((f) => !versteckt.has(f.id) && f.id !== textAus))
      ctx.restore()
    }
    untenGezeichnet(beginn)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elemente, hintergrund, kamera, groesse, versteckt, bildStand, blatt, muster, textAus, mindmap?.plaketten, concept?.fragen])

  function zeichneOben() {
    const beginn = messBeginn()
    const s = stand.current
    const k = s.kamera
    const ctx = ebene(oben.current, k)
    if (!ctx) return
    const a = aktiv.current
    // Was entsteht oder bewegt wird, endet wie auf der unteren Ebene am Blattrand
    const aufsBlatt = (tun: () => void) => {
      ctx.save()
      if (s.blatt) schneideAufBlatt(ctx, s.blatt[0], s.blatt[1], k.zoom)
      tun()
      ctx.restore()
    }
    aufsBlatt(() => {
      if (a?.art === 'zeichnen') zeichne(ctx, a.begradigt ?? a.strich, true)
      if (a?.art === 'form') zeichne(ctx, verbinderAusForm(a.form) ?? a.form)
      if (a?.art === 'abschnitt') zeichne(ctx, neuerAbschnitt(rechteckAus(a.x1, a.y1, a.x2, a.y2), s.farbe))
      if (a?.art === 'weiter' && a.weit) weiterVorschau(a).forEach((e) => zeichne(ctx, e, true))
      if (a?.art === 'verbiegen') zeichne(ctx, a.neu, true)
      if (a?.art === 'ziehen' && (a.ziel || a.dock)) {
        // Mindmap: das Ziel leuchtet auf – hier wird eingereiht; Concept Map: hier entsteht der Pfeil
        const z = s.elemente.find((e) => e.id === (a.ziel ?? a.dock))
        if (z) {
          const [l, o, r, u] = rahmenVon(z)
          const p = 10 / k.zoom
          ctx.save()
          ctx.fillStyle = 'rgba(230, 138, 0, 0.14)'
          ctx.strokeStyle = '#e68a00'
          ctx.lineWidth = 4 / k.zoom
          ctx.beginPath()
          ctx.roundRect(l - p, o - p, r - l + 2 * p, u - o + 2 * p, (u - o) / 2 + p)
          ctx.fill()
          ctx.stroke()
          ctx.restore()
        }
      }
      if (a?.art === 'radieren' && a.wisch) neueTeile(a.wisch).forEach((e) => zeichne(ctx, e))
    })
    // Laserpointer: leuchtender Schweif, der hinten verlischt, und ein Leuchtpunkt an der Spitze
    const jetzt = Date.now()
    spuren.current = spuren.current.filter((sp) => lebt(sp, jetzt))
    spuren.current.forEach((sp) => kuerze(sp, jetzt))
    let punkt: { x: number; y: number; hell: number } | null = null
    const kopf = (sp: Spur) => sp.punkte[sp.punkte.length - 1]
    if (a?.art === 'zeigen') punkt = { x: kopf(a.spur)[0], y: kopf(a.spur)[1], hell: 1 }
    else if (!a && s.werkzeug === 'laser' && schwebe.current) {
      const [x, y] = zuTafel(k, schwebe.current.x, schwebe.current.y)
      punkt = { x, y, hell: 1 }
    } else {
      const letzte = spuren.current[spuren.current.length - 1]
      if (letzte) punkt = { x: kopf(letzte)[0], y: kopf(letzte)[1], hell: punktLeben(letzte, jetzt) }
    }
    if (spuren.current.length || punkt) zeichneLaser(ctx, spuren.current, jetzt, k.zoom, punkt)
    // Der Schweif altert auch, während noch gezeigt wird: im nächsten Bild weiterzeichnen
    // (ohne Bildwechsel-Takt, z. B. in Tests, etwas später)
    if (spuren.current.length) {
      if (typeof requestAnimationFrame === 'function') plane()
      else if (!nachgeplant.current)
        nachgeplant.current = setTimeout(() => {
          nachgeplant.current = null
          plane()
        }, 16)
    }
    // Kreis in der Größe des Radierers: beim Radieren und wenn Maus oder Stift darüber schweben
    const kreis = a?.art === 'radieren' ? a : !a && s.werkzeug === 'radierer' ? schwebe.current : null
    if (kreis) {
      const [x, y] = zuTafel(k, kreis.x, kreis.y)
      ctx.beginPath()
      ctx.arc(x, y, RADIERER_RADIUS[s.radierer.groesse] / k.zoom, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(70, 85, 122, 0.08)'
      ctx.fill()
      ctx.lineWidth = 2 / k.zoom
      ctx.strokeStyle = '#46557a'
      ctx.stroke()
    }
    const bewegt =
      a?.art === 'ziehen'
        ? a.originale.map((e) => verschoben(e, a.dx, a.dy))
        : a?.art === 'skalieren'
          ? vorschau(a)
          : a?.art === 'drehen'
            ? a.originale.map((e) => gedreht(e, a.cx, a.cy, a.winkel))
            : a?.art === 'spalte' || a?.art === 'biegen'
              ? [a.neu]
              : null
    if (bewegt) aufsBlatt(() => [...mitlaufende(s.elemente, bewegt), ...bewegt].forEach((e) => zeichne(ctx, e, true)))
    // Auswahlrahmen mit Griffen (die Griffe nur, solange nichts bewegt wird)
    const gewaehlt = bewegt ?? s.elemente.filter((e) => s.auswahl.includes(e.id) && e.id !== s.editor?.id)
    const inhalt = gesamtRahmen(gewaehlt)
    if (inhalt) {
      const r = auswahlRahmen(inhalt, k.zoom)
      ctx.setLineDash([8 / k.zoom, 6 / k.zoom])
      ctx.lineWidth = 2 / k.zoom
      ctx.strokeStyle = '#1d5fd1'
      ctx.strokeRect(r[0], r[1], r[2] - r[0], r[3] - r[1])
      ctx.setLineDash([])
      if (!bewegt && s.werkzeug === 'auswahl') {
        const g = GRIFF_GROESSE / k.zoom
        ctx.fillStyle = '#ffffff'
        const linie = linieAllein(gewaehlt)
        for (const griff of rahmenGriffe(gewaehlt, r, k.zoom)) {
          if (griff.name === 'drehen') {
            // Drehgriff: Kreis über dem Rahmen, mit einer Linie zur oberen Kante
            ctx.beginPath()
            ctx.moveTo(griff.x, r[1])
            ctx.lineTo(griff.x, griff.y + g / 2)
            ctx.stroke()
            ctx.beginPath()
            ctx.arc(griff.x, griff.y, g / 2, 0, Math.PI * 2)
            ctx.fill()
            ctx.stroke()
            continue
          }
          ctx.fillRect(griff.x - g / 2, griff.y - g / 2, g, g)
          ctx.strokeRect(griff.x - g / 2, griff.y - g / 2, g, g)
        }
        // Eine Linie oder ein Pfeil allein: runde Griffe an den Enden, ein blauer in der Mitte zum Biegen
        if (linie) {
          for (const lg of linienGriffe(linie, k.zoom)) {
            ctx.beginPath()
            ctx.arc(lg.x, lg.y, g / 2, 0, Math.PI * 2)
            ctx.fillStyle = lg.punkt === 'mitte' ? '#1d5fd1' : '#ffffff'
            ctx.fill()
            ctx.strokeStyle = lg.punkt === 'mitte' ? '#ffffff' : '#1d5fd1'
            ctx.stroke()
          }
        }
        // Ein gerader Verbinder allein: blauer Griff in der Mitte zum Biegen
        const v = verbinderAllein(gewaehlt)
        const bg = v ? biegeGriffVon(v) : null
        if (bg) {
          ctx.beginPath()
          ctx.arc(bg[0], bg[1], g / 2, 0, Math.PI * 2)
          ctx.fillStyle = '#1d5fd1'
          ctx.fill()
          ctx.strokeStyle = '#ffffff'
          ctx.stroke()
        }
        // Ein Block allein: Plus-Griffe zum Weiterbauen
        if (blockAllein(gewaehlt) && !s.editor) {
          for (const p of plusGriffe(r, k.zoom)) {
            const rr = 13 / k.zoom
            ctx.beginPath()
            ctx.arc(p.x, p.y, rr, 0, Math.PI * 2)
            ctx.fillStyle = '#ffffff'
            ctx.fill()
            ctx.strokeStyle = '#1d5fd1'
            ctx.lineWidth = 2 / k.zoom
            ctx.stroke()
            ctx.beginPath()
            ctx.moveTo(p.x - rr * 0.5, p.y)
            ctx.lineTo(p.x + rr * 0.5, p.y)
            ctx.moveTo(p.x, p.y - rr * 0.5)
            ctx.lineTo(p.x, p.y + rr * 0.5)
            ctx.stroke()
          }
        }
      }
    }
    // Beim Drehen den Winkel neben dem Zeiger anzeigen – ebenso die Richtung einer Linie oder eines Pfeils beim Zeichnen
    const winkelMarke = a?.art === 'drehen' ? { text: `${Math.round(normiereWinkel(a.basis + a.winkel))}°`, x: a.x, y: a.y } : null
    const f = a?.art === 'form' && (a.form.form === 'linie' || a.form.form === 'pfeil') && Math.hypot(a.form.x2 - a.form.x1, a.form.y2 - a.form.y1) * k.zoom >= 12 ? a.form : null
    const marke = winkelMarke ?? (f ? { text: `${richtungsWinkel(f.x1, f.y1, f.x2, f.y2)}°`, x: f.x2, y: f.y2 } : null)
    if (marke) {
      const text = marke.text
      const groesse = 16 / k.zoom
      ctx.font = `600 ${groesse}px ${SCHRIFT}`
      ctx.textBaseline = 'top'
      const breite = ctx.measureText(text).width
      const [x, y] = [marke.x + 20 / k.zoom, marke.y + 20 / k.zoom]
      ctx.fillStyle = '#1d5fd1'
      ctx.fillRect(x - 6 / k.zoom, y - 4 / k.zoom, breite + 12 / k.zoom, groesse + 8 / k.zoom)
      ctx.fillStyle = '#ffffff'
      ctx.fillText(text, x, y)
    }
    // Lasso, das gerade gezogen wird: geschlossen gezeichnet, damit man sieht, was hineinfällt
    if (a?.art === 'rahmen' && a.lasso) {
      ctx.beginPath()
      a.lasso.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
      ctx.closePath()
      ctx.fillStyle = 'rgba(29, 95, 209, 0.08)'
      ctx.fill()
      ctx.setLineDash([6 / k.zoom, 4 / k.zoom])
      ctx.lineWidth = 1.5 / k.zoom
      ctx.strokeStyle = '#1d5fd1'
      ctx.stroke()
      ctx.setLineDash([])
    }
    // Rahmen, der gerade aufgezogen wird
    else if (a?.art === 'rahmen') {
      const [l, o, re, u] = rechteckAus(a.x1, a.y1, a.x2, a.y2)
      ctx.fillStyle = 'rgba(29, 95, 209, 0.08)'
      ctx.fillRect(l, o, re - l, u - o)
      ctx.setLineDash([6 / k.zoom, 4 / k.zoom])
      ctx.lineWidth = 1.5 / k.zoom
      ctx.strokeStyle = '#1d5fd1'
      ctx.strokeRect(l, o, re - l, u - o)
      ctx.setLineDash([])
    }
    obenGezeichnet(beginn)
  }

  /** Auswahlrahmen und Griffe der aktuellen Auswahl (Tafel-Koordinaten) oder null */
  function auswahlLage() {
    const s = stand.current
    const gewaehlt = s.elemente.filter((e) => s.auswahl.includes(e.id))
    const inhalt = gesamtRahmen(gewaehlt)
    if (!inhalt) return null
    const r = auswahlRahmen(inhalt, s.kamera.zoom)
    // Eine Linie allein: Griffe an den Enden und in der Mitte statt am Rahmen
    return { gewaehlt, inhalt, rahmen: r, griffe: rahmenGriffe(gewaehlt, r, s.kamera.zoom) }
  }
  /** Eine Linie oder ein Pfeil, dessen Anfang und Ende auf Elementen liegen, wird zum Verbinder – sonst null */
  function verbinderAusForm(f: Form): Verbinder | null {
    if (f.form !== 'linie' && f.form !== 'pfeil') return null
    const el = stand.current.elemente
    const fang = FANG_RADIUS / stand.current.kamera.zoom
    const a = endeBei(el, f.x1, f.y1, fang)
    const b = endeBei(el, f.x2, f.y2, fang)
    return a && b && a.id !== b.id ? neuerVerbinder(a, b, stilAusForm(f)) : null
  }
  /** Weiterbauen aus einem Plus-Griff: das Ziel unter dem Zeiger – oder ein neuer gleicher Block dort */
  function weiterZiel(a: Extract<Aktiv, { art: 'weiter' }>): { block: Form | Zettel | null; ziel: Element } {
    const fang = FANG_RADIUS / stand.current.kamera.zoom
    const da = a.weit ? endeBei(stand.current.elemente.filter((e) => e.id !== a.block.id), a.x, a.y, fang) : null
    if (da) return { block: null, ziel: da }
    const neu = gleicherBlock(a.block, a.richtung, a.weit ? [a.x, a.y] : undefined)
    return { block: neu, ziel: neu }
  }
  const weiterStil = () => ({ farbe: stand.current.farbe, staerke: Math.min(6, Math.max(2, stand.current.staerke)) })
  function weiterVorschau(a: Extract<Aktiv, { art: 'weiter' }>): Element[] {
    const { block, ziel } = weiterZiel(a)
    const v = neuerVerbinder(a.block, ziel, weiterStil())
    return block ? [block, v] : [v]
  }
  useEffect(zeichneOben)

  // ---------- Höchstens einmal je Bildwechsel zeichnen ----------
  // Stift und Finger melden sich oft mehrmals je Bild. Jedes Mal zu zeichnen (oder die Ansicht zu verschieben)
  // kostet ein langsames Gerät mehr Zeit, als es hat – dann hinkt die Schrift nach und wird eckig.
  const geplant = useRef(0)
  const erledige = useRef(() => {})
  erledige.current = () => {
    geplant.current = 0
    const k = kameraOffen.current
    kameraOffen.current = null
    if (k) beiKamera(k) // aus der geänderten Ansicht folgt das Neuzeichnen beider Ebenen
    else zeichneOben()
  }
  /** Zeichnet beim nächsten Bildwechsel (mehrere Aufrufe bis dahin zählen als einer). */
  function plane() {
    if (geplant.current) return
    if (typeof requestAnimationFrame !== 'function') erledige.current()
    else geplant.current = requestAnimationFrame(() => erledige.current())
  }
  /** Zeichnet jetzt gleich und verwirft, was noch geplant war. */
  function sofort() {
    if (geplant.current && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(geplant.current)
    erledige.current()
  }

  // ---------- Ansicht in Bewegung: Schwung, Zurückfedern an den Rand, Fahrt zu einem Ziel ----------
  // Ein eigener Takt je Bildwechsel; jeder Schritt meldet die Ansicht gleich weiter (wie beim Schwenken).
  // Jeder Tipp, das Mausrad oder eine neue Fahrt hält ihn an. Mit „Bewegung reduzieren“ springt die Ansicht.
  const lauf = useRef<{ art: 'schwung'; roh: Kamera; vx: number; vy: number } | { art: 'feder'; fahrt: Fahrt } | null>(null)
  const laufBild = useRef(0)
  const laufZeit = useRef(0)
  /** Kameras, die von hier aus gemeldet wurden – jede andere neue Kamera (z. B. Zoom-Knopf) beendet den Lauf */
  const gesendet = useRef(new WeakSet<Kamera>())
  const masse = useRef(groesse)
  masse.current = groesse
  const melde = (k: Kamera) => {
    gesendet.current.add(k)
    stand.current.kamera = k
    kameraOffen.current = k
    sofort()
  }
  const schritt = useRef((_t: number) => {})
  schritt.current = (t: number) => {
    laufBild.current = 0
    const l = lauf.current
    if (!l) return
    const dt = laufZeit.current ? Math.min(64, Math.max(1, t - laufZeit.current)) : 16
    laufZeit.current = t
    const { b, h } = masse.current
    const s = stand.current
    let neu: Kamera
    if (l.art === 'schwung') {
      const hart = s.begrenze(l.roh)
      const r = schwungSchritt(l.vx, l.vy, dt, Math.abs(l.roh.x - hart.x) > 0.5, Math.abs(l.roh.y - hart.y) > 0.5)
      l.roh = verschiebe(l.roh, r.dx, r.dy)
      l.vx = r.vx
      l.vy = r.vy
      neu = s.dehnen(l.roh)
      if (Math.hypot(r.vx, r.vy) < RUHE) {
        const ziel = s.begrenze(neu)
        lauf.current = gleicheKamera(ziel, neu) ? null : { art: 'feder', fahrt: fahrtVon(neu, ziel, b, h) }
      }
    } else {
      const r = fahrtSchritt(l.fahrt, dt, b, h)
      l.fahrt = r.fahrt
      neu = r.kamera
      if (r.fertig) lauf.current = null
    }
    melde(neu)
    if (lauf.current) laufBild.current = requestAnimationFrame((z) => schritt.current(z))
  }
  function starteLauf(l: NonNullable<typeof lauf.current>) {
    lauf.current = l
    laufZeit.current = 0
    if (!laufBild.current) laufBild.current = requestAnimationFrame((z) => schritt.current(z))
  }
  /** Hält eine laufende Bewegung an. Lag die Ansicht dabei jenseits des Rands, kommt sie gleich auf die Grenze. */
  function halteLaufAn() {
    if (laufBild.current && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(laufBild.current)
    laufBild.current = 0
    if (!lauf.current) return
    lauf.current = null
    const k = stand.current.kamera
    const hart = stand.current.begrenze(k)
    if (!gleicheKamera(k, hart)) melde(hart)
  }
  /** Finger los nach dem Schwenken: mit Schwung auslaufen, sonst (wenn gedehnt) an den Rand zurückfedern */
  function loslassen(roh: Kamera, proben: Probe[]) {
    const s = stand.current
    const gezeigt = s.dehnen(roh)
    const hart = s.begrenze(gezeigt)
    if (!sanft()) {
      if (!gleicheKamera(gezeigt, hart)) melde(hart)
      return
    }
    const [vx, vy] = geschwindigkeit(proben, jetzt())
    if (vx || vy) starteLauf({ art: 'schwung', roh, vx, vy })
    else if (!gleicheKamera(gezeigt, hart)) starteLauf({ art: 'feder', fahrt: fahrtVon(gezeigt, hart, masse.current.b, masse.current.h) })
  }
  // Eine Kamera, die nicht von hier kam (Zoom-Knopf, andere Größe der Fläche …), gilt: kein Lauf überschreibt sie
  useEffect(() => {
    if (lauf.current && !gesendet.current.has(kamera)) {
      if (laufBild.current && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(laufBild.current)
      laufBild.current = 0
      lauf.current = null
    }
  }, [kamera])
  // Fahrt zu einem Ziel (Suchtreffer, „Ganzes Blatt“) – nur neue Ziele, nicht das beim Öffnen der Seite schon gesetzte
  const fahrtGesehen = useRef(fahrtZiel?.n)
  useEffect(() => {
    if (!fahrtZiel || fahrtZiel.n === fahrtGesehen.current) return
    fahrtGesehen.current = fahrtZiel.n
    halteLaufAn()
    const von = stand.current.kamera
    const ziel = fahrtZiel.kamera
    if (gleicheKamera(von, ziel)) return
    if (!sanft()) melde(ziel)
    else starteLauf({ art: 'feder', fahrt: fahrtVon(von, ziel, masse.current.b, masse.current.h) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fahrtZiel?.n])
  useEffect(
    () => () => {
      if (geplant.current && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(geplant.current)
      if (laufBild.current && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(laufBild.current)
      if (haltUhr.current) clearTimeout(haltUhr.current)
      if (nachgeplant.current) clearTimeout(nachgeplant.current)
      if (druck.current) clearTimeout(druck.current.uhr)
    },
    [],
  )

  // ---------- Begradigen durch Halten ----------
  const haltUhr = useRef<ReturnType<typeof setTimeout> | null>(null)
  /** Beginnt die Haltezeit neu; steht der Stift dann noch, wird der Strich – wenn möglich – zur Form */
  function halteAn(a: Extract<Aktiv, { art: 'zeichnen' }>) {
    if (haltUhr.current) clearTimeout(haltUhr.current)
    haltUhr.current = setTimeout(() => {
      haltUhr.current = null
      if (aktiv.current !== a) return
      a.begradigt = begradige(a.strich, stand.current.kamera.zoom)
      if (a.begradigt) plane()
    }, haltezeit)
  }

  // ---------- Text schreiben ----------
  function oeffneEditor(e: Editor) {
    if (e.id) setVersteckt(new Set([e.id]))
    setEditor(e)
  }
  /** Übernimmt den Text aus dem Eingabefeld auf die Tafel (oder verwirft ihn). */
  function schliesseEditor(uebernehmen = true, weiter?: Wie) {
    const e = stand.current.editor
    if (!e) return
    setEditor(null)
    setVersteckt(new Set())
    setTextAus(null)
    if (!uebernehmen) {
      // Mindmap-Knoten: Esc beendet nur das Schreiben – der Text gilt (ein neuer, leerer Knoten wird verworfen)
      const b = e.block
      const mm = stand.current.mindmap
      if (b?.vorher.art === 'form' && mm && mindmapVon(stand.current.elemente, b.vorher.id)) mm.beiText(b.vorher.id, e.text.replace(/\s+$/, ''), b.neu)
      return
    }
    const text = e.text.replace(/\s+$/, '')
    if (e.zelle) {
      const { t, r, s } = e.zelle
      if (text !== t.zellen[r][s]) beiErsetzen([t], [mitZelle(t, r, s, text)])
      return
    }
    if (e.titel) {
      const t = e.titel
      const neu = text.trim() ? text : ''
      if (t.art === 'abschnitt') {
        if (neu !== t.titel) beiErsetzen([t], [{ ...t, titel: neu }])
      } else if (neu !== (t.beschriftung ?? '')) {
        const v: Verbinder = { ...t }
        if (neu) v.beschriftung = neu
        else delete v.beschriftung
        beiErsetzen([t], [v])
      }
      return
    }
    if (e.block) {
      const { vorher, neu } = e.block
      if (vorher.art === 'zettel') {
        if (neu) {
          if (!text.trim()) return // ein neuer Zettel ohne Text kommt nicht auf die Tafel
          beiHinzu({ ...vorher, text }) // nicht auswählen: die nächste Farbwahl gilt dem nächsten Zettel
        } else if (text !== vorher.text) beiErsetzen([vorher], [{ ...vorher, text }])
        return
      }
      const mm = stand.current.mindmap
      if (mm && mindmapVon(stand.current.elemente, vorher.id)) {
        const naechster = mm.beiText(vorher.id, text, neu, weiter)
        // Im selben Schritt das nächste Schreibfeld: das Eingabefeld bleibt stehen und behält den Fokus
        if (naechster) bearbeiteForm(naechster, true)
        return
      }
      if (text !== (vorher.text ?? '')) beiErsetzen([vorher], [mitFormText(vorher, text, e.groesse)])
      return
    }
    if (e.vorher) {
      if (!text.trim()) beiRadieren([e.vorher.id])
      else if (text !== e.vorher.text) beiErsetzen([e.vorher], [{ ...e.vorher, text }])
    } else if (text.trim()) {
      const neu: Text = { art: 'text', id: neueId(), x: e.x, y: e.y, text, groesse: e.groesse, farbe: e.farbe }
      beiHinzu(neu)
      beiAuswahl([neu.id])
    }
  }
  const bearbeite = (t: Text) => oeffneEditor({ id: t.id, x: t.x, y: t.y, groesse: t.groesse, farbe: t.farbe, text: t.text, vorher: t })
  /** Text einer Form schreiben: die Form bleibt sichtbar, nur ihr Text wird im Eingabefeld geschrieben */
  function bearbeiteForm(f: Form, neu = false) {
    setVersteckt(new Set())
    setTextAus(f.id)
    setEditor({ id: f.id, x: 0, y: 0, groesse: f.textGroesse ?? schriftgroesse(stand.current.staerke), farbe: textFarbe(f), text: f.text ?? '', vorher: null, block: { vorher: f, neu } })
  }
  /** Zettel beschreiben (neu: er kommt erst mit Text auf die Tafel); das Eingabefeld sieht aus wie der Zettel */
  function bearbeiteZettel(z: Zettel, neu = false) {
    setVersteckt(neu ? new Set() : new Set([z.id]))
    setTextAus(null)
    setEditor({ id: z.id, x: z.x, y: z.y, groesse: z.groesse, farbe: DUNKEL, text: z.text, vorher: null, block: { vorher: z, neu } })
  }
  /** Die oberste Form mit Text oder der oberste Zettel an der Stelle – zum Beschreiben */
  function blockBei(tx: number, ty: number, fang: number): Form | Zettel | null {
    const el = frei(stand.current.elemente)
    for (let i = el.length - 1; i >= 0; i--) {
      const e = el[i]
      if (e.art === 'zettel' && trifft(e, tx, ty, fang)) return e
      if (e.art === 'form' && kannText(e) && (imInnern(e, tx, ty) || trifft(e, tx, ty, fang))) return e
    }
    return null
  }
  /** Concept Map: ein Vorschlag wird zum Verbindungswort */
  function nimmWort(w: string) {
    const e = stand.current.editor
    if (!e) return
    stand.current.editor = { ...e, text: w }
    schliesseEditor()
  }
  /** Mindmap: ein einzelner gezogener Knoten über einem anderen Knoten derselben Mindmap – dorthin ließe er sich einreihen */
  function umhaengZiel(originale: Element[], tx: number, ty: number): string | null {
    const s = stand.current
    if (!s.mindmap || !originale.length || originale[0].art !== 'form') return null
    const id = originale[0].id
    const mm = mindmapVon(s.elemente, id)
    // nur ein Knoten (mit seinen Unterpunkten), nicht der Kern und keine gemischte Auswahl
    if (!mm || id === mm.kern.id || originale.some((e) => !mm.knoten.has(e.id))) return null
    const bewegt = new Set(originale.map((e) => e.id))
    const fang = FANG_RADIUS / s.kamera.zoom
    const el = s.elemente
    for (let i = el.length - 1; i >= 0; i--) {
      const e = el[i]
      if (bewegt.has(e.id) || e.art !== 'form' || !kannText(e)) continue
      if (!(imInnern(e, tx, ty) || trifft(e, tx, ty, fang))) continue
      return kannUmhaengen(el, id, e.id) ? e.id : null
    }
    return null
  }
  /**
   * Concept Map: liegt der allein gezogene Begriff nah an einem anderen, färbt der sich nach kurzem Halten
   * (ANDOCK_HALTEN) – Loslassen verbindet dann. Kurz vorbeiziehen oder nur ordnen verbindet nicht.
   */
  function andockPruefen(a: Extract<Aktiv, { art: 'ziehen' }>) {
    const s = stand.current
    const o = a.originale
    const kand = s.concept?.beiAndocken && !a.ziel && o.length === 1 ? andockZiel(s.elemente, o[0].id, a.dx, a.dy, ANDOCK_NAH / s.kamera.zoom) : null
    if (kand === a.nah) return
    a.nah = kand
    window.clearTimeout(a.uhr)
    if (a.dock) {
      a.dock = null
      plane()
    }
    if (!kand) return
    a.uhr = window.setTimeout(() => {
      if (aktiv.current !== a || a.nah !== kand) return
      a.dock = kand
      plane()
    }, ANDOCK_HALTEN)
  }
  /** Beschriftung eines Verbinders oder Titel eines Abschnitts schreiben */
  function bearbeiteTitel(t: Verbinder | Abschnitt) {
    setVersteckt(new Set())
    setTextAus(t.id)
    const text = t.art === 'abschnitt' ? t.titel : (t.beschriftung ?? '')
    setEditor({ id: t.id, x: 0, y: 0, groesse: t.art === 'abschnitt' ? titelGroesse(t) : beschriftungsGroesse(t), farbe: DUNKEL, text, vorher: null, titel: t })
  }
  const bearbeiteBlock = (b: Form | Zettel) => (b.art === 'zettel' ? bearbeiteZettel(b) : bearbeiteForm(b))
  // Knopf „T“ an der Auswahl: dasselbe wie ein Doppeltipp, nur ohne Zielen (gut mit Finger und Stift am Board)
  const bearbeitetBis = useRef(bearbeiten?.n ?? 0)
  useEffect(() => {
    if (!bearbeiten || bearbeiten.n === bearbeitetBis.current) return
    bearbeitetBis.current = bearbeiten.n
    const e = stand.current.elemente.find((x) => x.id === bearbeiten.id)
    if (!e || e.gesperrt) return
    if (e.art === 'text') bearbeite(e)
    else if (e.art === 'verbinder' || e.art === 'abschnitt') bearbeiteTitel(e)
    else if (e.art === 'form' && kannText(e)) bearbeiteForm(e, !!bearbeiten.neu)
    else if (e.art === 'zettel') bearbeiteBlock(e)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur auf einen neuen Druck hin
  }, [bearbeiten?.n])
  /** Eine Zelle der Tabelle beschreiben */
  function bearbeiteZelle(t: Tabelle, r: number, s: number) {
    const l = zellLage(t, r, s)
    const [x, y] = drehePunkt(t.x + l.x, t.y + l.y, t.x, t.y, drehungVon(t))
    setVersteckt(new Set())
    setEditor({ id: null, x, y, groesse: t.groesse, farbe: t.farbe, text: t.zellen[r][s], vorher: null, zelle: { t, r, s } })
    if (!stand.current.auswahl.includes(t.id) || stand.current.auswahl.length !== 1) beiAuswahl([t.id])
  }
  /** Die Zelle an der Stelle (Tafel) beschreiben; liefert false, wenn dort keine Tabelle ist */
  function zelleAntippen(tx: number, ty: number, fang: number): boolean {
    const t = oberstesBei(frei(stand.current.elemente).filter((el) => el.art === 'tabelle'), tx, ty, fang)
    const z = t?.art === 'tabelle' ? zelleBei(t, tx, ty) : null
    if (t?.art !== 'tabelle' || !z) return false
    bearbeiteZelle(t, z[0], z[1])
    return true
  }
  /** Tab/Enter in einer Zelle: übernehmen und zur nächsten (1) oder vorigen (−1) Zelle; am Ende eine neue Zeile */
  function zelleWeiter(richtung: 1 | -1) {
    const e = stand.current.editor
    if (!e?.zelle) return
    const { t, r, s } = e.zelle
    let neu = mitZelle(t, r, s, e.text.replace(/\s+$/, ''))
    let ziel = naechsteZelle(neu, r, s, richtung)
    if (!ziel && richtung === 1) {
      const mehr = zeileDazu(neu, neu.zellen.length - 1)
      if (mehr) {
        neu = mehr
        ziel = [r + 1, 0]
      }
    }
    if (JSON.stringify(neu) !== JSON.stringify(t)) beiErsetzen([t], [neu])
    if (ziel) bearbeiteZelle(neu, ziel[0], ziel[1])
    else setEditor(null)
  }
  /** „Einfügen“ im Feld Tabelle: anlegen, auswählen und die erste Zelle beschreiben */
  function legeTabelleAn(zeilen: number, spalten: number) {
    if (!wahl) return
    const s = stand.current
    const t = neueTabelle(wahl.tx, wahl.ty, zeilen, spalten, schriftgroesse(s.staerke), s.farbe)
    setWahl(null)
    beiHinzu(t)
    bearbeiteZelle(t, 0, 0)
  }
  /** „Mit Namen der Klasse“: Tabelle mit einer Zeile je Schüler anlegen; mit leeren Spalten gleich die erste davon beschreiben */
  function legeNamenTabelleAn(spalten: number) {
    if (!wahl || !klassenNamen.length) return
    const s = stand.current
    const roh = namenTabelle(wahl.tx, wahl.ty, klassenNamen, spalten, schriftgroesse(s.staerke), s.farbe)
    const t = blatt ? tabelleAufsBlatt(roh, blatt) : roh // auf einem Blatt fester Größe: ganz aufs Blatt, notfalls kleiner
    setWahl(null)
    beiHinzu(t)
    if (spalten > 1 && t.zellen.length > 1) bearbeiteZelle(t, 1, 1)
  }

  // Werkzeugwechsel beendet das Schreiben
  useEffect(() => {
    if (werkzeug !== 'text' && werkzeug !== 'auswahl' && werkzeug !== 'tabelle' && werkzeug !== 'zettel' && werkzeug !== 'abschnitt') schliesseEditor()
    if (werkzeug !== 'tabelle') setWahl(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [werkzeug])

  // ---------- Eingabe ----------
  function ort(e: { clientX: number; clientY: number }): [number, number] {
    const r = rahmen.current!.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }

  const finger = () => [...zeiger.current.values()].filter((z) => z.typ === 'touch')

  function gesteBeginnen() {
    // Eine angefangene Spur des Laserpointers verblasst wie nach dem Abheben
    if (aktiv.current?.art === 'zeigen') aktiv.current.spur.ende = Date.now()
    const vorher = aktiv.current?.art === 'geste' ? aktiv.current : null
    const f = finger()
    if (!f.length) {
      aktiv.current = null
      if (vorher) loslassen(vorher.roh, vorher.proben) // letzter Finger ab: Schwung oder zurück an den Rand
      return
    }
    const a = f[0]
    const b = f[1] ?? a
    // Ein Finger mehr oder weniger: die Ansicht (roh) bleibt, die Geschwindigkeit wird neu gemessen
    aktiv.current = { art: 'geste', mitteX: (a.x + b.x) / 2, mitteY: (a.y + b.y) / 2, abstand: Math.hypot(a.x - b.x, a.y - b.y), roh: vorher?.roh ?? stand.current.kamera, proben: [] }
  }

  function radiere(a: Extract<Aktiv, { art: 'radieren' }>) {
    const k = stand.current.kamera
    const [x, y] = zuTafel(k, a.x, a.y)
    const r = RADIERER_RADIUS[stand.current.radierer.groesse] / k.zoom
    if (a.wisch) {
      // Schwamm: die ganze Bahn seit der letzten Meldung wischen, damit bei schneller Bewegung nichts stehen bleibt
      const [vx, vy] = zuTafel(k, a.vx, a.vy)
      const vorher = a.wisch.beruehrt.size
      wischeWeiter(a.wisch, vx, vy, x, y, r)
      if (a.wisch.beruehrt.size !== vorher) setVersteckt(new Set(a.wisch.beruehrt))
      return
    }
    let neu = false
    for (const e of frei(stand.current.elemente)) {
      if (!a.ids.has(e.id) && trifft(e, x, y, r)) {
        a.ids.add(e.id)
        neu = true
      }
    }
    if (neu) setVersteckt(new Set(a.ids))
  }

  /** Was verschoben wird: die Auswahl und, was in ausgewählten Abschnitten liegt (Mitte darin) */
  function mitInhalt(gewaehlt: Element[]): Element[] {
    // Mindmap: ein Knoten nimmt seine Unterpunkte mit, der Kern die ganze Mindmap (Gesperrtes bleibt)
    const einer = gewaehlt.length === 1 ? gewaehlt[0] : null
    const mm = einer?.art === 'form' && stand.current.mindmap ? mindmapVon(stand.current.elemente, einer.id) : null
    if (einer && mm) {
      const dazu = einer.id === mm.kern.id ? [...mm.knoten.keys()].filter((k) => k !== einer.id) : nachfahren(mm, einer.id)
      return [einer, ...dazu.map((k) => mm.knoten.get(k)!).filter((f) => !f.gesperrt)]
    }
    const abschnitte = gewaehlt.filter((e): e is Abschnitt => e.art === 'abschnitt')
    if (!abschnitte.length) return gewaehlt
    const schon = new Set(gewaehlt.map((e) => e.id))
    return [...gewaehlt, ...abschnittInhalt(frei(stand.current.elemente), abschnitte).filter((e) => !schon.has(e.id))]
  }
  /** Versteckt die bewegten Elemente und die Verbinder, die an ihnen hängen (sie werden oben mitgezeichnet) */
  const versteckeMit = (bewegt: Element[]) => setVersteckt(new Set([...bewegt.map((el) => el.id), ...verbinderAn(stand.current.elemente, bewegt.map((el) => el.id))]))

  /** Aufsetzen mit dem Auswahl-Werkzeug: Griff, Auswahl verschieben, Element wählen oder Rahmen aufziehen */
  function waehleAus(e: ReactPointerEvent<HTMLDivElement>, tx: number, ty: number, fang: number) {
    const s = stand.current
    const zoom = s.kamera.zoom
    // Ein Doppeltipp zählt nur, wenn direkt davor dasselbe Element bloß angetippt wurde
    const vorher = letzterTipp.current
    letzterTipp.current = null
    const lage = auswahlLage()
    // Griffe einer einzelnen Linie oder eines Pfeils: Enden verschieben, in der Mitte biegen
    const linie = lage && !e.shiftKey ? linieAllein(lage.gewaehlt) : null
    const punkt = linie ? linienGriffBei(linie, tx, ty, zoom) : null
    if (linie && punkt) {
      aktiv.current = { art: 'biegen', zeiger: e.pointerId, f: linie, neu: linie, punkt }
      return
    }
    // Ein gerader Verbinder allein: in der Mitte biegen
    const verb = lage && !e.shiftKey ? verbinderAllein(lage.gewaehlt) : null
    const bg = verb ? biegeGriffVon(verb) : null
    if (verb && bg && Math.hypot(tx - bg[0], ty - bg[1]) <= GRIFF_TREFFER / 2 / zoom) {
      // Doppeltipp auf den Griff: beschriften (der Griff sitzt genau dort, wo die Beschriftung steht)
      if (vorher?.id === verb.id && Date.now() - vorher.zeit < DOPPELTIPP_MS) {
        zeiger.current.delete(e.pointerId)
        bearbeiteTitel(verb)
        return
      }
      aktiv.current = { art: 'verbiegen', zeiger: e.pointerId, v: verb, neu: verb }
      return
    }
    // Ein Block allein: aus einem Plus-Griff weiterbauen
    const blk = lage && !e.shiftKey && !s.editor ? blockAllein(lage.gewaehlt) : null
    const plus = blk && lage ? plusGriffBei(lage.rahmen, tx, ty, zoom) : null
    if (blk && plus) {
      aktiv.current = { art: 'weiter', zeiger: e.pointerId, block: blk, richtung: plus, sx: tx, sy: ty, x: tx, y: ty, weit: false }
      return
    }
    const griff = lage && !e.shiftKey ? griffBei(lage.griffe, tx, ty, zoom) : null
    if (griff && lage) {
      if (griff.name === 'drehen') {
        const [l, o, r, u] = lage.inhalt
        aktiv.current = { art: 'drehen', zeiger: e.pointerId, cx: (l + r) / 2, cy: (o + u) / 2, startX: tx, startY: ty, x: tx, y: ty, basis: drehBasis(lage.gewaehlt), originale: lage.gewaehlt, winkel: 0 }
      } else {
        aktiv.current = { art: 'skalieren', zeiger: e.pointerId, griff: griff.name, startX: tx, startY: ty, inhalt: lage.inhalt, originale: lage.gewaehlt, s: null }
      }
      return
    }
    // Eine ausgewählte Tabelle: Trennlinie zwischen Spalten ziehen
    const eine = lage && !e.shiftKey && lage.gewaehlt.length === 1 && lage.gewaehlt[0].art === 'tabelle' ? lage.gewaehlt[0] : null
    const trenner = eine ? trennerBei(eine, tx, ty, fang * 1.5) : null
    if (eine && trenner !== null) {
      aktiv.current = { art: 'spalte', zeiger: e.pointerId, t: eine, spalte: trenner, startX: innen(eine, tx, ty)[0], breite: eine.spalten[trenner], neu: eine }
      return
    }
    // Gesperrtes gilt wie freie Fläche (ein Zug zieht einen Auswahlrahmen auf); ein bloßer Tipp zeigt das Schloss
    const roh = oberstesBei(s.elemente, tx, ty, fang)
    const treffer = roh?.gesperrt ? null : roh
    sperrTipp.current = roh?.gesperrt ? [tx, ty] : null
    if (e.shiftKey) {
      // Umschalt: das angetippte Element hinzunehmen oder herausnehmen; auf freier Fläche einen Rahmen dazu aufziehen
      if (treffer) {
        zeiger.current.delete(e.pointerId)
        const gruppe = mitGruppen(s.elemente, [treffer.id])
        beiAuswahl(s.auswahl.includes(treffer.id) ? s.auswahl.filter((id) => !gruppe.includes(id)) : [...s.auswahl, ...gruppe.filter((id) => !s.auswahl.includes(id))])
      } else aktiv.current = { art: 'rahmen', zeiger: e.pointerId, x1: tx, y1: ty, x2: tx, y2: ty, dazu: s.auswahl, lasso: s.auswahlArt === 'lasso' ? [[tx, ty]] : null }
      return
    }
    const beschreibbar = treffer && (treffer.art === 'text' || treffer.art === 'tabelle' || treffer.art === 'zettel' || treffer.art === 'verbinder' || treffer.art === 'abschnitt' || (treffer.art === 'form' && kannText(treffer)))
    if (treffer && beschreibbar && vorher?.id === treffer.id && Date.now() - vorher.zeit < DOPPELTIPP_MS) {
      zeiger.current.delete(e.pointerId)
      if (treffer.art === 'tabelle') {
        zelleAntippen(tx, ty, fang)
        return
      }
      beiAuswahl([treffer.id])
      if (treffer.art === 'text') bearbeite(treffer)
      else if (treffer.art === 'verbinder' || treffer.art === 'abschnitt') bearbeiteTitel(treffer)
      else bearbeiteBlock(treffer as Form | Zettel)
      return
    }
    const [l, o, r, u] = lage?.rahmen ?? [0, 0, -1, -1]
    const imRahmen = tx >= l && tx <= r && ty >= o && ty <= u
    if (imRahmen && lage) {
      // Innerhalb des Auswahlrahmens (auch zwischen den Buchstaben) verschiebt Ziehen die ganze Auswahl
      aktiv.current = { art: 'ziehen', zeiger: e.pointerId, startX: tx, startY: ty, originale: mitInhalt(lage.gewaehlt), dx: 0, dy: 0, tipp: treffer }
    } else if (treffer) {
      const ids = mitGruppen(s.elemente, [treffer.id]) // ein Gruppenmitglied wählt die ganze Gruppe
      beiAuswahl(ids)
      aktiv.current = { art: 'ziehen', zeiger: e.pointerId, startX: tx, startY: ty, originale: mitInhalt(s.elemente.filter((el) => ids.includes(el.id))), dx: 0, dy: 0, tipp: treffer }
    } else {
      if (s.auswahl.length) beiAuswahl([])
      aktiv.current = { art: 'rahmen', zeiger: e.pointerId, x1: tx, y1: ty, x2: tx, y2: ty, dazu: [], lasso: s.auswahlArt === 'lasso' ? [[tx, ty]] : null }
    }
  }

  // ---------- Langes Drücken (Finger) und Rechtsklick: Menü an der Stelle ----------
  function lassDruckLos() {
    if (druck.current) clearTimeout(druck.current.uhr)
    druck.current = null
  }
  /** Öffnet das Menü bei (x, y) (Bildschirm); auf einem Blatt fester Größe an den nächsten Rand des Blatts geholt */
  function oeffneMenue(x: number, y: number) {
    const s = stand.current
    if (!s.kontext) return
    if (s.editor) schliesseEditor()
    setWahl(null)
    const [rx, ry] = zuTafel(s.kamera, x, y)
    const { x: tx, y: ty } = aufsBlattGeholt(rx, ry, s.blatt)
    const r = rahmen.current
    const anzahl = s.kontext.punkte(tx, ty).length + (s.kontext.tabelle ? 1 : 0)
    const [mb, mh] = menueMass(anzahl)
    const fb = r?.clientWidth || 800
    const fh = r?.clientHeight || 600
    setMenue({ tx, ty, x: Math.max(8, Math.min(x, fb - mb - 8)), y: Math.max(8, Math.min(y, fh - mh - 8)) })
  }
  /**
   * Ein einzelner Finger setzt auf: Bleibt er `DRUCK_MS` still liegen (und kein Stift, kein zweiter Finger kommt dazu),
   * öffnet sich das Menü. Was er bis dahin begonnen hat (ein Punkt, eine Form ohne Größe, ein Auswahlrahmen,
   * Verschieben), wird verworfen. Nicht beim Radieren (schon radiert) und nicht beim Anfassen der Auswahl.
   */
  function halteFinger(zeigerId: number, x: number, y: number) {
    const uhr = setTimeout(() => {
      druck.current = null
      if (!zeiger.current.has(zeigerId) || zeiger.current.size !== 1) return
      const a = aktiv.current
      if (a && a.art !== 'geste' && a.art !== 'schwenken' && a.art !== 'zeichnen' && a.art !== 'form' && a.art !== 'rahmen' && a.art !== 'zeigen') return
      if (a?.art === 'zeichnen' && a.strich.punkte.length > 1) return
      if (a?.art === 'zeigen') a.spur.ende = Date.now()
      if (haltUhr.current) clearTimeout(haltUhr.current)
      haltUhr.current = null
      aktiv.current = null
      zeiger.current.delete(zeigerId)
      zeichneOben()
      oeffneMenue(x, y)
    }, DRUCK_MS)
    druck.current = { uhr, zeiger: zeigerId, x, y }
  }
  const menuepunkte: Menuepunkt[] = menue && kontext
    ? [
        ...kontext.punkte(menue.tx, menue.ty),
        ...(kontext.tabelle
          ? [{ name: 'Tabelle hier', symbol: 'tabelle' as const, tun: () => {
              const r = rahmen.current
              setWahl({ tx: menue.tx, ty: menue.ty, x: Math.max(8, Math.min(menue.x, (r?.clientWidth || 800) - 248)), y: Math.max(8, Math.min(menue.y, (r?.clientHeight || 600) - 224)) })
            } }]
          : []),
      ]
    : []

  function runter(e: ReactPointerEvent<HTMLDivElement>) {
    letzterTyp.current = e.pointerType
    halteLaufAn() // ein Tipp fängt die auslaufende Ansicht auf
    lassDruckLos()
    if ((e.target as HTMLElement).tagName === 'TEXTAREA') return // im Eingabefeld: normales Tippen und Markieren
    if (e.pointerType === 'mouse' && e.button !== 0) return
    e.preventDefault()
    const fangen = () => {
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        /* manche Browser erlauben das nicht für jeden Zeiger */
      }
    }
    const [x, y] = ort(e)
    const laufend = aktiv.current
    const laufendTyp = laufend && laufend.art !== 'geste' ? zeiger.current.get(laufend.zeiger)?.typ : undefined
    if (e.pointerType === 'touch' && stiftGesehen && (laufendTyp === 'pen' || Date.now() - letzterStift < BALLEN_MS)) {
      // Handballen beim Schreiben: merken (damit das Abheben nichts auslöst), sonst nichts tun – auch ein offenes
      // Eingabefeld oder das Feld „Tabelle einfügen“ bleibt offen
      fangen()
      zeiger.current.set(e.pointerId, { x, y, typ: 'ballen' })
      return
    }
    if (stand.current.editor) {
      schliesseEditor() // Tippen neben das Eingabefeld übernimmt den Text
      return
    }
    if (wahl) {
      setWahl(null) // Tippen neben das Feld „Tabelle einfügen“ schließt es
      return
    }
    if (menue) return // das Antippen daneben schließt das Menü (useSchliessenDraussen) und zeichnet nichts
    fangen()
    zeiger.current.set(e.pointerId, { x, y, typ: e.pointerType })
    if (e.pointerType === 'touch' && stand.current.kontext && finger().length === 1) halteFinger(e.pointerId, x, y)
    if (e.pointerType === 'pen') {
      stiftGesehen = true
      letzterStift = Date.now()
      // Der Stift hat Vorrang: eine Geste der aufliegenden Hand oder ein Fingerstrich wird verworfen
      if (laufend && (laufend.art === 'geste' || laufendTyp === 'touch')) {
        for (const z of zeiger.current.values()) if (z.typ === 'touch') z.typ = 'ballen'
        if (haltUhr.current) clearTimeout(haltUhr.current)
        haltUhr.current = null
        if (laufend.art !== 'geste') setVersteckt(new Set())
        aktiv.current = null
        // war die Ansicht dabei über den Rand gedehnt, gilt die Grenze
        const hart = stand.current.begrenze(stand.current.kamera)
        if (!gleicheKamera(stand.current.kamera, hart)) melde(hart)
        zeichneOben()
      }
    }

    if (e.pointerType === 'touch' && (stiftGesehen || finger().length >= 2)) {
      // Zweiter Finger während der Arbeit: das Angefangene verwerfen und verschieben/zoomen
      if (aktiv.current && aktiv.current.art !== 'geste') setVersteckt(new Set())
      gesteBeginnen()
      zeichneOben()
      return
    }
    if (aktiv.current) return // es wird schon mit einem anderen Zeiger gearbeitet

    // Concept Map nach „Verbinden“: der nächste Tipp wählt den Zielbegriff (mit jedem Werkzeug)
    if (stand.current.concept?.verbinden) {
      const [tx, ty] = zuTafel(stand.current.kamera, x, y)
      const ziel = endeBei(frei(stand.current.elemente).filter((el) => el.art === 'zettel' || el.art === 'form'), tx, ty, FANG_RADIUS / stand.current.kamera.zoom)
      aktiv.current = { art: 'verbinden', zeiger: e.pointerId, x, y, t: jetzt(), ziel: ziel && stand.current.concept.istDrin(ziel.id) ? ziel.id : null }
      return
    }
    // Plakette eines zugeklappten Mindmap-Knotens: mit jedem Werkzeug antippen zum Aufklappen
    const plakette = plaketteAn(stand.current.mindmap?.plaketten, ...zuTafel(stand.current.kamera, x, y), stand.current.kamera.zoom)
    if (plakette) {
      aktiv.current = { art: 'plakette', zeiger: e.pointerId, x, y, t: jetzt(), id: plakette }
      return
    }
    // Start-Knopf: erst abwarten, ob es ein Tipp ist (mit der Auswahl wird er ausgewählt wie alles andere)
    const knopf = stand.current.beiStart && stand.current.werkzeug !== 'auswahl' ? startknopfBei(stand.current.elemente, ...zuTafel(stand.current.kamera, x, y)) : null
    if (knopf) {
      aktiv.current = { art: 'antippen', zeiger: e.pointerId, x, y, t: jetzt(), knopf }
      return
    }
    beginneWerkzeug(e, x, y)
  }

  /** Das gewählte Werkzeug setzt bei (x, y) (Bildschirm) auf */
  function beginneWerkzeug(e: ReactPointerEvent<HTMLDivElement>, x: number, y: number) {
    const s = stand.current
    const [tx, ty] = zuTafel(s.kamera, x, y)
    const fang = FANG_RADIUS / s.kamera.zoom
    const w = s.werkzeug

    if (w === 'hand' || leer.current) {
      aktiv.current = { art: 'schwenken', zeiger: e.pointerId, x, y, roh: s.kamera, proben: [{ t: jetzt(), x, y }] }
      return
    }
    // Neben dem Blatt beginnt nichts Neues (Stift, Textmarker, Formen, Text)
    if (s.blatt && !aufBlatt(s.blatt, tx, ty) && w !== 'radierer' && w !== 'auswahl' && w !== 'laser') {
      zeiger.current.delete(e.pointerId)
      return
    }
    if (w === 'radierer') {
      const a: Aktiv = { art: 'radieren', zeiger: e.pointerId, ids: new Set(), x, y, vx: x, vy: y, wisch: s.radierer.art === 'schwamm' ? beginneWischzug(frei(s.elemente)) : null }
      aktiv.current = a
      radiere(a)
    } else if (w === 'auswahl') {
      waehleAus(e, tx, ty, fang)
      if (!aktiv.current) return
    } else if (w === 'tabelle') {
      zeiger.current.delete(e.pointerId)
      if (zelleAntippen(tx, ty, fang)) return
      const r = rahmen.current!
      setWahl({ tx, ty, x: Math.max(8, Math.min(x, r.clientWidth - 248)), y: Math.max(8, Math.min(y, r.clientHeight - 224)) })
      return
    } else if (w === 'fuellen') {
      zeiger.current.delete(e.pointerId)
      // Eine Tabellenzelle bekommt den hellen Ton der Farbe (noch einmal: wieder weg)
      const tab = [...s.elemente].reverse().find((el): el is Tabelle => el.art === 'tabelle' && !el.gesperrt && zelleBei(el, tx, ty) !== null)
      if (tab) {
        const [zr, zs] = zelleBei(tab, tx, ty)!
        beiErsetzen([tab], [zelleFuellen(tab, zr, zs, hellerTon(s.farbe))])
        return
      }
      const einzeln = formAllein(s.elemente, tx, ty, s.farbe) // eine einzelne Form wird selbst ausgefüllt
      if (einzeln) {
        beiErsetzen([einzeln.vorher], [einzeln.nachher])
        return
      }
      // Sonst: die geschlossene Fläche um den Tippunkt aus den sichtbaren Linien ermitteln
      const el = rahmen.current
      let ringe: Parameters<typeof fuelleFlaeche>[4] = null
      if (el) {
        const [b, h] = [Math.round(el.clientWidth), Math.round(el.clientHeight)]
        const sperre = linienRaster(s.elemente, s.kamera, b, h)
        const maske = sperre ? freieFlaeche(sperre, b, h, x, y) : null
        const u = maske ? umrissAusMaske(maske, b, h) : null
        const tafel = (r: [number, number][]) => r.map(([px, py]) => zuTafel(s.kamera, px, py))
        if (u) ringe = { aussen: tafel(u.aussen), loecher: u.loecher.map(tafel) }
      }
      const befehl = fuelleFlaeche(s.elemente, tx, ty, s.farbe, ringe, 3 / s.kamera.zoom)
      if (befehl) beiBefehl(befehl)
      else beiHinweis?.('Hier lässt sich nichts füllen: Die Fläche ist nicht ganz geschlossen oder reicht über den Bildschirm hinaus.')
      return
    } else if (w === 'text') {
      zeiger.current.delete(e.pointerId)
      if (zelleAntippen(tx, ty, fang)) return
      const treffer = oberstesBei(frei(s.elemente).filter((el) => el.art === 'text'), tx, ty, fang)
      const block = treffer ? null : blockBei(tx, ty, fang)
      if (treffer?.art === 'text') bearbeite(treffer)
      else if (block) bearbeiteBlock(block)
      else oeffneEditor({ id: null, x: tx, y: ty - schriftgroesse(s.staerke) * 0.6, groesse: schriftgroesse(s.staerke), farbe: s.farbe, text: '', vorher: null })
      return
    } else if (w === 'zettel') {
      zeiger.current.delete(e.pointerId)
      const da = oberstesBei(frei(s.elemente).filter((el) => el.art === 'zettel'), tx, ty, fang)
      if (da?.art === 'zettel') bearbeiteZettel(da)
      else bearbeiteZettel(aufsBlatt(neuerZettel(tx, ty, s.farbe), s.blatt), true) // nahe am Rand: ganz aufs Blatt
      return
    } else if (w === 'abschnitt') {
      aktiv.current = { art: 'abschnitt', zeiger: e.pointerId, x1: tx, y1: ty, x2: tx, y2: ty }
    } else if (w === 'laser') {
      const spur: Spur = { punkte: [[tx, ty, Date.now()]], ende: null }
      spuren.current.push(spur)
      aktiv.current = { art: 'zeigen', zeiger: e.pointerId, spur }
    } else if (w === 'stift' || w === 'marker') {
      const stift = e.pointerType === 'pen'
      const strich: Strich = { art: 'strich', id: neueId(), werkzeug: w, farbe: s.farbe, staerke: s.staerke, druckEcht: stift, punkte: [[tx, ty, stift ? e.pressure || 0.5 : 0.5]] }
      // Dicht an Lineal, Geodreieck oder Winkelmesser: an die Kante anlegen (das oberste Werkzeug zuerst)
      let kante: Anlage | null = null
      for (const i of [...s.instrumente].reverse()) {
        const k = fangeKante(i, tx, ty, KANTEN_FANG / s.kamera.zoom)
        if (k) {
          kante = { i, k, abstand: breite(strich) / 2 }
          break
        }
      }
      if (kante) {
        const [ax, ay] = anKante(kante.i, kante.k, tx, ty, kante.abstand)
        strich.punkte[0] = [ax, ay, strich.punkte[0][2]]
      }
      const a: Aktiv = { art: 'zeichnen', zeiger: e.pointerId, strich, halt: { x, y }, begradigt: null, kante }
      aktiv.current = a
      if (!kante) halteAn(a) // am Lineal gibt es nichts zu begradigen
    } else {
      aktiv.current = { art: 'form', zeiger: e.pointerId, form: { art: 'form', id: neueId(), form: w, x1: tx, y1: ty, x2: tx, y2: ty, farbe: s.farbe, staerke: s.staerke, ...formZusatz(w, s.formwahl) } }
    }
    zeichneOben()
  }

  /** Am Laptop zeigt der Mauszeiger, was ein Klick an dieser Stelle täte (Griff, Verschieben) */
  function zeigeMauszeiger(e: ReactPointerEvent<HTMLDivElement>) {
    const el = rahmen.current
    if (!el) return
    let zeiger = ''
    const lage = stand.current.werkzeug === 'auswahl' && !leer.current ? auswahlLage() : null
    if (lage) {
      const [x, y] = ort(e)
      const [tx, ty] = zuTafel(stand.current.kamera, x, y)
      const griff = griffBei(lage.griffe, tx, ty, stand.current.kamera.zoom)
      const [l, o, r, u] = lage.rahmen
      const eine = lage.gewaehlt.length === 1 && lage.gewaehlt[0].art === 'tabelle' ? lage.gewaehlt[0] : null
      const trenner = !griff && eine ? trennerBei(eine, tx, ty, (FANG_RADIUS * 1.5) / stand.current.kamera.zoom) : null
      const linie = linieAllein(lage.gewaehlt)
      zeiger = linie && linienGriffBei(linie, tx, ty, stand.current.kamera.zoom) ? 'grab' : griff ? GRIFF_ZEIGER[griff.name] : trenner !== null ? 'col-resize' : tx >= l && tx <= r && ty >= o && ty <= u ? 'move' : ''
    }
    if (stand.current.werkzeug === 'laser' && !leer.current) zeiger = 'none' // der rote Punkt ersetzt den Mauszeiger
    if (stand.current.beiStart && stand.current.werkzeug !== 'auswahl') {
      const [x, y] = ort(e)
      if (startknopfBei(stand.current.elemente, ...zuTafel(stand.current.kamera, x, y))) zeiger = 'pointer'
    }
    if (stand.current.mindmap?.plaketten.length) {
      const [x, y] = ort(e)
      if (plaketteAn(stand.current.mindmap.plaketten, ...zuTafel(stand.current.kamera, x, y), stand.current.kamera.zoom)) zeiger = 'pointer'
    }
    if (el.style.cursor !== zeiger) el.style.cursor = zeiger
  }

  function bewegt(e: ReactPointerEvent<HTMLDivElement>) {
    const z = zeiger.current.get(e.pointerId)
    const a = aktiv.current
    if (!a && e.pointerType === 'mouse') zeigeMauszeiger(e)
    if (!a && e.pointerType !== 'touch' && (stand.current.werkzeug === 'radierer' || stand.current.werkzeug === 'laser')) {
      const [x, y] = ort(e)
      schwebe.current = { x, y }
      plane()
    }
    if (e.pointerType === 'pen') letzterStift = Date.now()
    if (druck.current?.zeiger === e.pointerId) {
      const [dx, dy] = ort(e)
      if (Math.hypot(dx - druck.current.x, dy - druck.current.y) > DRUCK_TOLERANZ) lassDruckLos()
    }
    if (!z || !a) return
    const [x, y] = ort(e)
    z.x = x
    z.y = y
    const k = stand.current.kamera

    if (a.art === 'geste') {
      const f = finger()
      if (!f.length) return
      const p = f[0]
      const q = f[1] ?? p
      const mitteX = (p.x + q.x) / 2
      const mitteY = (p.y + q.y) / 2
      const abstand = Math.hypot(p.x - q.x, p.y - q.y)
      let roh = verschiebe(a.roh, mitteX - a.mitteX, mitteY - a.mitteY)
      if (f.length >= 2 && a.abstand > 0 && abstand > 0) roh = zoomeUm(roh, mitteX, mitteY, abstand / a.abstand)
      const neu = stand.current.dehnen(roh) // am Rand gibt die Ansicht nur gedämpft nach
      aktiv.current = { art: 'geste', mitteX, mitteY, abstand, roh, proben: merkeProbe(a.proben, { t: jetzt(), x: mitteX, y: mitteY }) }
      stand.current.kamera = neu
      kameraOffen.current = neu
      plane()
      return
    }
    if (a.zeiger !== e.pointerId) return
    if (a.art === 'antippen') {
      if (Math.hypot(x - a.x, y - a.y) <= KNOPF_TIPP_WEG) return
      // Doch kein Tipp: das Werkzeug beginnt dort, wo der Zeiger aufgesetzt hat – und folgt ihm dann
      aktiv.current = null
      if (SOFORT_WERKZEUGE.includes(stand.current.werkzeug)) zeiger.current.delete(e.pointerId) // Text, Zettel …: nur durch Antippen
      else {
        beginneWerkzeug(e, a.x, a.y)
        if (aktiv.current) bewegt(e)
      }
      return
    }
    if (a.art === 'verbinden') return
    if (a.art === 'plakette') return // nur ein Tipp klappt auf; Ziehen auf der Plakette tut nichts
    const [tx, ty] = zuTafel(k, x, y)

    if (a.art === 'schwenken') {
      a.roh = verschiebe(a.roh, x - a.x, y - a.y)
      a.proben = merkeProbe(a.proben, { t: jetzt(), x, y })
      const neu = stand.current.dehnen(a.roh)
      a.x = x
      a.y = y
      stand.current.kamera = neu
      kameraOffen.current = neu
      plane()
      return
    }
    if (a.art === 'radieren') {
      a.vx = a.x
      a.vy = a.y
      a.x = x
      a.y = y
      radiere(a)
    } else if (a.art === 'ziehen') {
      const erstmals = a.dx === 0 && a.dy === 0
      a.dx = tx - a.startX
      a.dy = ty - a.startY
      if (erstmals && (a.dx !== 0 || a.dy !== 0)) versteckeMit(a.originale)
      a.ziel = umhaengZiel(a.originale, tx, ty)
      andockPruefen(a)
    } else if (a.art === 'drehen') {
      if (a.x === a.startX && a.y === a.startY) versteckeMit(a.originale)
      a.x = tx
      a.y = ty
      a.winkel = drehwinkel(a.cx, a.cy, a.startX, a.startY, tx, ty, a.basis, e.shiftKey)
    } else if (a.art === 'skalieren') {
      if (!a.s) versteckeMit(a.originale)
      a.s = skalierung(a.griff, a.inhalt, tx - a.startX, ty - a.startY)
    } else if (a.art === 'biegen') {
      if (a.neu === a.f) setVersteckt(new Set([a.f.id]))
      a.neu = linieGezogen(a.f, a.punkt, tx, ty, k.zoom, e.shiftKey)
    } else if (a.art === 'abschnitt') {
      a.x2 = tx
      a.y2 = ty
    } else if (a.art === 'weiter') {
      a.x = tx
      a.y = ty
      if (Math.hypot(tx - a.sx, ty - a.sy) * k.zoom >= 3 * TIPP_WEG) a.weit = true
    } else if (a.art === 'verbiegen') {
      const el = stand.current.elemente
      const von = el.find((x) => x.id === a.v.von)
      const nach = el.find((x) => x.id === a.v.nach)
      if (von && nach) {
        if (a.neu === a.v) setVersteckt(new Set([a.v.id]))
        const biegung = biegungZu(von, nach, tx, ty, 6 / k.zoom)
        const ohne: Verbinder = { ...a.v }
        delete ohne.biegung
        a.neu = mitWeg(biegung === undefined ? ohne : { ...ohne, biegung }, von, nach)
      }
    } else if (a.art === 'spalte') {
      if (a.neu === a.t) setVersteckt(new Set([a.t.id]))
      a.neu = mitSpaltenbreite(a.t, a.spalte, a.breite + innen(a.t, tx, ty)[0] - a.startX)
    } else if (a.art === 'rahmen') {
      a.x2 = tx
      a.y2 = ty
      if (a.lasso) {
        const [lx, ly] = a.lasso[a.lasso.length - 1]
        if (Math.hypot(tx - lx, ty - ly) * k.zoom >= LASSO_SCHRITT) a.lasso.push([tx, ty])
      }
    } else if (a.art === 'form') {
      // Linie und Pfeil: Richtung rastet auf 15°-Schritte ein (mit Umschalt immer)
      const [x2, y2] = a.form.form === 'linie' || a.form.form === 'pfeil' ? rasteRichtung(a.form.x1, a.form.y1, tx, ty, e.shiftKey) : [tx, ty]
      a.form.x2 = x2
      a.form.y2 = y2
    } else if (a.art === 'zeigen') {
      const letzter = a.spur.punkte[a.spur.punkte.length - 1]
      if (Math.hypot(tx - letzter[0], ty - letzter[1]) * k.zoom >= 0.5) a.spur.punkte.push([tx, ty, Date.now()])
    } else {
      // Zwischenpunkte, die der Browser zusammengefasst hat, mitnehmen (glattere Linien bei schnellem Stift)
      const einzeln = e.nativeEvent.getCoalescedEvents?.() ?? []
      const r = rahmen.current!.getBoundingClientRect() // einmal je Meldung messen, nicht je Punkt
      for (const ev of einzeln.length ? einzeln : [e.nativeEvent]) {
        let [px, py] = zuTafel(k, ev.clientX - r.left, ev.clientY - r.top)
        if (a.kante) [px, py] = anKante(a.kante.i, a.kante.k, px, py, a.kante.abstand)
        const letzter = a.strich.punkte[a.strich.punkte.length - 1]
        if (Math.hypot(px - letzter[0], py - letzter[1]) * k.zoom < 0.5) continue
        a.strich.punkte.push([px, py, a.strich.druckEcht ? ev.pressure || letzter[2] : 0.5])
      }
      // Weiter als ein Zittern bewegt: die Haltezeit beginnt neu, eine schon erkannte Form gilt nicht mehr
      if (!a.kante && Math.hypot(x - a.halt.x, y - a.halt.y) > HALTE_TOLERANZ) {
        a.halt = { x, y }
        a.begradigt = null
        halteAn(a)
      }
    }
    plane()
  }

  function hoch(e: ReactPointerEvent<HTMLDivElement>, abgebrochen = false) {
    if (e.pointerType === 'pen') letzterStift = Date.now()
    if (druck.current?.zeiger === e.pointerId) lassDruckLos()
    // Bricht der Browser einen Stiftstrich ab (am iPad z. B. beim schnellen Wiederaufsetzen), gilt, was bis dahin
    // geschrieben war – sonst verschwände der Strich. Bei Fingern heißt ein Abbruch meist „Geste“: dort verwerfen.
    if (abgebrochen && e.pointerType === 'pen') abgebrochen = false
    if (!zeiger.current.delete(e.pointerId)) return
    if (kameraOffen.current) sofort() // die zuletzt verschobene Ansicht gilt ab jetzt
    const a = aktiv.current
    if (!a) return

    if (a.art === 'geste') {
      gesteBeginnen() // mit den verbleibenden Fingern weiter – oder Ende
      return
    }
    if (a.zeiger !== e.pointerId) return
    aktiv.current = null
    if (haltUhr.current) clearTimeout(haltUhr.current)
    haltUhr.current = null
    if (a.art === 'antippen') {
      const [x, y] = ort(e)
      if (!abgebrochen && istTipp(Math.hypot(x - a.x, y - a.y), jetzt() - a.t)) stand.current.beiStart?.(a.knopf)
      return
    }
    if (a.art === 'verbinden') {
      const [x, y] = ort(e)
      if (!abgebrochen && istTipp(Math.hypot(x - a.x, y - a.y), jetzt() - a.t)) stand.current.concept?.beiZiel(a.ziel)
      return
    }
    if (a.art === 'plakette') {
      const [x, y] = ort(e)
      if (!abgebrochen && istTipp(Math.hypot(x - a.x, y - a.y), jetzt() - a.t)) stand.current.mindmap?.beiKlapp(a.id)
      return
    }
    if (a.art === 'schwenken') {
      loslassen(a.roh, abgebrochen ? [] : a.proben)
      return
    }
    const k = stand.current.kamera
    // Fertiges sofort unten einzeichnen, damit es beim Leeren der oberen Ebene nicht kurz verschwindet
    const fest = (el: Element) => {
      const beginn = messBeginn()
      const ctx = unten.current?.getContext('2d')
      if (!ctx) return
      zeichne(ctx, el)
      schonFest.current.add(el)
      untenGezeichnet(beginn)
    }

    if (a.art === 'zeigen') {
      // nichts speichern, nichts in den Verlauf: die Spur verblasst nur
      a.spur.ende = Date.now()
      plane()
    }
    if (a.art === 'zeichnen' && !abgebrochen) {
      if (a.begradigt) {
        // zwei Schritte: Rückgängig bringt zuerst den freihändigen Strich zurück
        fest(a.begradigt)
        beiHinzu(a.strich)
        beiBefehl({ art: 'ersetzen', vorher: [a.strich], nachher: [a.begradigt] })
      } else {
        // Kritzeln: oft hin und her durchgestrichen → das Darunterliegende verschwindet, der Kritzel-Strich auch
        const weg = a.kante ? [] : kritzelZiele(a.strich, frei(stand.current.elemente), k.zoom)
        if (weg.length) {
          beiRadieren(weg)
          plane()
        } else {
          fest(a.strich)
          beiHinzu(a.strich)
        }
      }
    }
    if (a.art === 'form' && !abgebrochen && Math.hypot(a.form.x2 - a.form.x1, a.form.y2 - a.form.y1) * k.zoom >= 4) {
      const v = verbinderAusForm(a.form) // Anfang und Ende auf Elementen: ein Verbinder
      fest(v ?? a.form)
      beiHinzu(v ?? a.form)
    }
    if (a.art === 'abschnitt' && !abgebrochen) {
      // Bloßes Antippen: ein Abschnitt in Standardgröße um die Stelle
      const weit = Math.hypot(a.x2 - a.x1, a.y2 - a.y1) * k.zoom >= 3 * TIPP_WEG
      const [b, h] = ABSCHNITT_MASS
      const r = weit ? rechteckAus(a.x1, a.y1, a.x2, a.y2) : ([a.x1 - b / 2, a.y1 - h / 2, a.x1 + b / 2, a.y1 + h / 2] as Rechteck)
      const neu = neuerAbschnitt(r, stand.current.farbe)
      beiHinzu(neu)
      bearbeiteTitel(neu) // gleich den Titel schreiben
    }
    if (a.art === 'weiter' && !abgebrochen && stand.current.mindmap && a.block.art === 'form' && weiterZiel(a).block !== null && mindmapVon(stand.current.elemente, a.block.id)) {
      // Auf leerer Fläche losgelassen: ein Unterpunkt, der sich in die Mindmap ordnet (auf einem Element: Verbinder wie sonst)
      stand.current.mindmap.beiDazu(a.block.id, 'kind')
    } else if (a.art === 'weiter' && !abgebrochen) {
      const { block, ziel } = weiterZiel(a)
      const v = neuerVerbinder(a.block, ziel, weiterStil())
      beiBefehl({ art: 'hinzufuegen', elemente: block ? [block, v] : [v] })
      if (block) {
        beiAuswahl([block.id])
        bearbeiteBlock(block) // gleich beschreiben
      } else if (stand.current.concept?.istDrin(a.block.id) && stand.current.concept.istDrin(ziel.id)) {
        // Concept Map: gleich das Verbindungswort schreiben
        beiAuswahl([v.id])
        bearbeiteTitel(v)
      }
    }
    if (a.art === 'verbiegen') {
      if (!abgebrochen && a.neu !== a.v && JSON.stringify(a.neu) !== JSON.stringify(a.v)) beiErsetzen([a.v], [a.neu])
      else if (!abgebrochen && a.neu === a.v) letzterTipp.current = { id: a.v.id, zeit: Date.now() } // bloß angetippt
      setVersteckt(new Set())
    }
    if (a.art === 'radieren') {
      if (a.wisch) {
        const b = abgebrochen ? null : wischBefehl(stand.current.elemente, a.wisch)
        if (b) beiBefehl(b)
      } else if (a.ids.size && !abgebrochen) beiRadieren([...a.ids])
      setVersteckt(new Set())
    }
    if (a.art === 'ziehen') {
      window.clearTimeout(a.uhr)
      if (!abgebrochen && a.ziel && stand.current.mindmap) {
        // Mindmap: auf einen anderen Knoten gezogen – dort als Unterpunkt einreihen
        stand.current.mindmap.beiUmhaengen(a.originale[0].id, a.ziel)
      } else if (!abgebrochen && a.dock && stand.current.concept?.beiAndocken) {
        // Concept Map: an einen Begriff angedockt – auf Abstand rücken und verbinden
        stand.current.concept.beiAndocken(a.originale[0].id, a.dock, a.dx, a.dy)
      } else if (!abgebrochen && Math.hypot(a.dx, a.dy) * k.zoom >= 2) {
        const neu = a.originale.map((el) => verschoben(el, a.dx, a.dy))
        neu.forEach(fest)
        beiErsetzen(a.originale, neu)
      } else if (!abgebrochen && a.tipp) {
        // Bloßes Antippen: merken für den Doppeltipp; ein anderes Element im Auswahlrahmen wird allein ausgewählt
        letzterTipp.current = { id: a.tipp.id, zeit: Date.now() }
        if (!stand.current.auswahl.includes(a.tipp.id)) beiAuswahl(mitGruppen(stand.current.elemente, [a.tipp.id]))
      }
      setVersteckt(new Set())
    }
    if (a.art === 'drehen') {
      if (!abgebrochen && Math.abs(a.winkel) > 1e-6) {
        const neu = a.originale.map((el) => gedreht(el, a.cx, a.cy, a.winkel))
        neu.forEach(fest)
        beiErsetzen(a.originale, neu)
      }
      setVersteckt(new Set())
    }
    if (a.art === 'skalieren') {
      const s = a.s
      if (!abgebrochen && s && (Math.abs(s.sx - 1) > 1e-3 || Math.abs(s.sy - 1) > 1e-3)) {
        const neu = vorschau(a)
        neu.forEach(fest)
        beiErsetzen(a.originale, neu)
      }
      setVersteckt(new Set())
    }
    if (a.art === 'biegen') {
      if (!abgebrochen && a.neu !== a.f && JSON.stringify(a.neu) !== JSON.stringify(a.f)) {
        fest(a.neu)
        beiErsetzen([a.f], [a.neu])
      }
      setVersteckt(new Set())
    }
    if (a.art === 'spalte') {
      if (!abgebrochen && a.neu.spalten[a.spalte] !== a.t.spalten[a.spalte]) {
        fest(a.neu)
        beiErsetzen([a.t], [a.neu])
      }
      setVersteckt(new Set())
    }
    if (a.art === 'rahmen' && !abgebrochen) {
      const tipp = sperrTipp.current
      sperrTipp.current = null
      if (tipp && Math.hypot(a.x2 - tipp[0], a.y2 - tipp[1]) * k.zoom < TIPP_WEG && (!a.lasso || a.lasso.every(([x, y]) => Math.hypot(x - tipp[0], y - tipp[1]) * k.zoom < TIPP_WEG)))
        zeigeSchloss(tipp[0] * k.zoom + k.x, tipp[1] * k.zoom + k.y)
      const r = rechteckAus(a.x1, a.y1, a.x2, a.y2)
      let beruehrt: string[]
      if (a.lasso) {
        const lasso = a.lasso
        const weit = lasso.some(([x, y]) => Math.hypot(x - a.x1, y - a.y1) * k.zoom >= TIPP_WEG)
        beruehrt = weit ? frei(stand.current.elemente).filter((el) => imLasso(el, lasso)).map((el) => el.id) : []
      } else {
        const weit = Math.hypot(a.x2 - a.x1, a.y2 - a.y1) * k.zoom >= TIPP_WEG
        beruehrt = weit ? frei(stand.current.elemente).filter((el) => beruehrtRechteck(el, r)).map((el) => el.id) : []
      }
      const neu = mitGruppen(frei(stand.current.elemente), beruehrt).filter((id) => !a.dazu.includes(id))
      if (neu.length) beiAuswahl([...a.dazu, ...neu])
    }
    sofort()
  }

  // iPad: Setzt der Stift kurz ab und gleich wieder auf, hält Safari das trotz `touch-action: none` manchmal für
  // einen Doppeltipp (Zoomen, Text markieren) und bricht den zweiten Strich ab (pointercancel). Die Berührungen
  // selbst abzufangen verhindert das. Nur auf den Ebenen der Tafel – Eingabefeld und Feld „Tabelle einfügen“
  // brauchen ihr normales Tippen.
  useEffect(() => {
    const el = rahmen.current
    if (!el) return
    const halte = (e: TouchEvent) => {
      if (e.cancelable && e.target instanceof HTMLCanvasElement) e.preventDefault()
    }
    el.addEventListener('touchstart', halte, { passive: false })
    el.addEventListener('touchmove', halte, { passive: false })
    return () => {
      el.removeEventListener('touchstart', halte)
      el.removeEventListener('touchmove', halte)
    }
  }, [])

  // Mausrad: verschieben; mit Strg (oder Zwei-Finger-Zoom am Trackpad): zoomen
  useEffect(() => {
    const el = rahmen.current
    if (!el) return
    const rad = (e: WheelEvent) => {
      if ((e.target as HTMLElement).tagName === 'TEXTAREA') return
      e.preventDefault()
      halteLaufAn()
      const r = el.getBoundingClientRect()
      const k = stand.current.kamera
      const neu = stand.current.begrenze(e.ctrlKey || e.metaKey ? zoomeUm(k, e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.01)) : verschiebe(k, -e.deltaX, -e.deltaY))
      stand.current.kamera = neu
      kameraOffen.current = neu
      plane()
    }
    el.addEventListener('wheel', rad, { passive: false })
    return () => el.removeEventListener('wheel', rad)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const { b, h, dpr } = groesse
  const zeilen = editor ? editor.text.split('\n') : []
  const zelle = editor?.zelle ? { ...editor.zelle, l: zellLage(editor.zelle.t, editor.zelle.r, editor.zelle.s), rand: zellRand(editor.zelle.t) } : null
  const block = editor?.block ? blockLage(editor.block.vorher) : null
  const titel = editor?.titel ? { ...titelLage(editor.titel), abschnitt: editor.titel.art === 'abschnitt' } : null
  return (
    <div
      ref={rahmen}
      className={'zeichenflaeche werkzeug-' + werkzeug + (leertaste ? ' leertaste' : '')}
      role="img"
      aria-label="Tafel – Zeichenfläche"
      data-testid="zeichenflaeche"
      onPointerDown={runter}
      onPointerMove={bewegt}
      onPointerUp={(e) => hoch(e)}
      onPointerCancel={(e) => hoch(e, true)}
      onPointerLeave={() => {
        if (!schwebe.current) return
        schwebe.current = null
        plane()
      }}
      onContextMenu={(e) => {
        if ((e.target as HTMLElement).tagName === 'TEXTAREA') return // im Eingabefeld: das Menü des Browsers (Einfügen …)
        e.preventDefault()
        // Nur nach der Maus (Rechtsklick) oder der Menütaste: Finger haben ihr eigenes langes Drücken, und am
        // Stift ist Halten das Begradigen (Windows meldet langes Halten des Stifts sonst auch als Rechtsklick)
        if (letzterTyp.current === 'touch' || letzterTyp.current === 'pen') return
        const [x, y] = ort(e)
        oeffneMenue(x, y)
      }}
    >
      <canvas ref={unten} width={Math.round(b * dpr)} height={Math.round(h * dpr)} />
      <canvas ref={oben} width={Math.round(b * dpr)} height={Math.round(h * dpr)} />
      {editor && (
        <textarea
          className={zelle ? 'text-eingabe zell-eingabe' : block ? 'text-eingabe block-eingabe' : titel ? (titel.abschnitt ? 'text-eingabe titel-eingabe' : 'text-eingabe block-eingabe beschriftung-eingabe') : 'text-eingabe'}
          aria-label={zelle ? `Zelle ${zelle.r + 1}/${zelle.s + 1} der Tabelle` : block ? (editor.block!.vorher.art === 'zettel' ? 'Text auf dem Zettel' : 'Text in der Form') : titel ? (titel.abschnitt ? 'Titel des Abschnitts' : 'Beschriftung des Verbinders') : 'Text auf der Tafel'}
          autoFocus
          maxLength={zelle ? MAX_ZELLTEXT : block ? MAX_BLOCKTEXT : titel ? MAX_BESCHRIFTUNG : MAX_TEXT}
          value={editor.text}
          cols={zelle || block ? undefined : Math.max(8, ...zeilen.map((z) => z.length + 2))}
          rows={Math.max(1, zeilen.length)}
          style={titel ? {
            left: kamera.x + titel.x * kamera.zoom,
            top: kamera.y + titel.y * kamera.zoom,
            width: titel.b * kamera.zoom,
            height: titel.h * kamera.zoom,
            padding: `0 ${(titel.abschnitt ? 16 : 8) * kamera.zoom}px`,
            fontSize: editor.groesse * kamera.zoom,
            fontWeight: titel.abschnitt ? 600 : undefined,
            lineHeight: titel.abschnitt ? `${titel.h * kamera.zoom}px` : ZEILENHOEHE,
            color: editor.farbe,
            fontFamily: SCHRIFT,
          } : block ? {
            left: kamera.x + block.x * kamera.zoom,
            top: kamera.y + block.y * kamera.zoom,
            width: block.b * kamera.zoom,
            height: block.h * kamera.zoom,
            padding: block.rand * kamera.zoom,
            // wie auf der Tafel: lange Wörter machen die Schrift kleiner, statt mitten im Wort umzubrechen
            fontSize: wortPasst(editor.text, block.b - 2 * block.rand, editor.groesse) * kamera.zoom,
            lineHeight: ZEILENHOEHE,
            color: editor.farbe,
            fontFamily: SCHRIFT,
            background: block.grund,
            transform: block.drehung ? `rotate(${block.drehung}deg)` : undefined,
            transformOrigin: `${block.ox * kamera.zoom}px ${block.oy * kamera.zoom}px`,
          } : {
            left: kamera.x + editor.x * kamera.zoom,
            top: kamera.y + editor.y * kamera.zoom,
            fontSize: editor.groesse * kamera.zoom,
            lineHeight: ZEILENHOEHE,
            color: editor.farbe,
            fontFamily: SCHRIFT,
            ...(zelle
              ? {
                  width: zelle.l.b * kamera.zoom,
                  minHeight: zelle.l.h * kamera.zoom,
                  padding: zelle.rand * kamera.zoom,
                  fontWeight: zelle.t.kopf && zelle.r === 0 ? 700 : undefined,
                  transform: drehungVon(zelle.t) ? `rotate(${drehungVon(zelle.t)}deg)` : undefined,
                }
              : {}),
          }}
          onChange={(e) => setEditor({ ...editor, text: e.target.value })}
          onBlur={() => schliesseEditor()}
          onKeyDown={(e) => {
            e.stopPropagation() // Buchstaben sollen kein Werkzeug umschalten
            if (e.key === 'Escape') schliesseEditor(false)
            // Titel und Beschriftung: Eingabe schließt ab (Umschalt + Eingabe: neue Zeile in der Beschriftung)
            if (titel && e.key === 'Enter' && (titel.abschnitt || !e.shiftKey)) {
              e.preventDefault()
              schliesseEditor()
            }
            // Mindmap-Knoten: Tab = Unterpunkt, Eingabe = daneben (Umschalt + Eingabe: neue Zeile im Knoten)
            const mmBlock = editor.block?.vorher
            if (mmBlock?.art === 'form' && stand.current.mindmap && (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) && mindmapVon(stand.current.elemente, mmBlock.id)) {
              e.preventDefault()
              schliesseEditor(true, e.key === 'Tab' ? 'kind' : 'daneben')
            }
            if (zelle && (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey))) {
              e.preventDefault()
              zelleWeiter(e.key === 'Tab' && e.shiftKey ? -1 : 1)
            }
          }}
        />
      )}
      {editor && titel && !titel.abschnitt && concept?.istDrin(editor.id ?? '') && (
        <div
          className="wortvorschlaege"
          role="group"
          aria-label="Vorschläge für das Verbindungswort"
          style={{ left: kamera.x + titel.x * kamera.zoom, top: kamera.y + (titel.y + titel.h) * kamera.zoom + 8 }}
          onPointerDown={(e) => {
            // das Eingabefeld behält den Fokus, und die Tafel sieht den Druck nicht
            e.preventDefault()
            e.stopPropagation()
          }}
        >
          {concept.vorschlaege().map((w) => (
            <button
              key={w}
              type="button"
              className="wortvorschlag"
              // Schon beim Aufsetzen übernehmen: Safari (iPad) nimmt dem Eingabefeld beim Antippen den Fokus, das Feld
              // schließt sich – ein „click“ käme zu spät. Tastatur (Eingabe/Leertaste) löst weiter „click“ aus.
              onPointerDown={(e) => {
                e.preventDefault()
                e.stopPropagation()
                if (e.button === 0) nimmWort(w)
              }}
              onClick={(e) => {
                if (e.detail === 0) nimmWort(w)
              }}
            >
              {w}
            </button>
          ))}
        </div>
      )}
      {schloss && (
        <div key={schloss.n} className="schloss-hinweis" style={{ left: schloss.x, top: schloss.y }} aria-hidden="true">
          <Symbol name="schloss" />
        </div>
      )}
      {menue && menuepunkte.length > 0 && <Kontextmenue links={menue.x} oben={menue.y} punkte={menuepunkte} beiSchliessen={() => setMenue(null)} />}
      {wahl && <Tabellenwahl links={wahl.x} oben={wahl.y} beiFertig={legeTabelleAn} beiAbbrechen={() => setWahl(null)} namen={klassenNamen.length} beiNamen={legeNamenTabelleAn} />}
    </div>
  )
}
