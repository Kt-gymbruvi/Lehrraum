// Die Tafel: Kopfzeile, linke Werkzeugleiste, Zeichenfläche mit Fenstern darüber, rechte Schnellzugriffsleiste,
// unten die Seiten. Speichert automatisch auf diesem Gerät und stellt beim Öffnen die zuletzt benutzte Tafel wieder her.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ZeigerEreignis, type ReactNode } from 'react'
import { Fensterebene, Schnellleiste } from '../fenster/Fensterebene.tsx'
import { AbdeckEbene, ScheinwerferEbene } from '../fenster/Zeigen.tsx'
import { neuesInstrument, type Instrument, type InstrumentArt } from '../kern/instrumente.ts'
import { nurVorhandene, schalteAbdeckung, setzeAbdeckung, SCHEINWERFER_START, type Abdeckungen, type Scheinwerfer } from '../kern/zeigen.ts'
import { einzufuegen, neueAblage, type Ablage } from '../kern/ablage.ts'
import { eingefuegterText, KOPIE_HINWEIS, textZumEinfuegen, wasEinfuegen } from '../kern/einfuegen.ts'
import type { Menuepunkt } from './Kontextmenue.tsx'
import { AUSWAHL_RAND, geloest, gruppiert, istEineGruppe, type AuswahlArt } from '../kern/auswahl.ts'
import { zeigtPlus } from '../kern/verbinder.ts'
import { schriftStufe, schriftVon } from '../kern/schrift.ts'
import { anwenden, ausfuehrenAuf, inhaltVon, leererVerlauf, ordnenBefehl, rueckgaengigAuf, wiederholenAuf, type Befehl, type Inhalt, type Verlauf } from '../kern/befehle.ts'
import type { FensterZustand } from '../kern/fenster.ts'
import { einpassen, gesamtRahmen, rahmen, textMass, zoomeUm, zuTafel, type Rechteck } from '../kern/geometrie.ts'
import { alsPdfSchritte, buehnenTaste, PRAESENTATION_ENDUNGEN, PRAESENTATION_NAME, praesentationsart, randTipp, schalteVerdunkelt, startTaste, zielSeite, type Praesentationsart, type Verdunkelt } from '../kern/buehne.ts'
import { alsHintergrundBefehl, aufBlatt, aufsBlattBefehl, begrenzt, bildHintergrund, bildHintergrundBefehl, blattVon, eingepasst, fuerSchueler, istEingepasst, seitenMitUeberstand, weichBegrenzt, type Blatt } from '../kern/blatt.ts'
import { geaendert, klassenName, vorlageAus, type Klasse } from '../kern/klassen.ts'
import { benutzteDateien, istFuellbar, LINIENARTEN, MAX_SEITEN, type Form, MAX_TEXT, neueId, neuesTafelbild, schriftgroesse, TABELLE_MAX_SPALTEN, TABELLE_MAX_ZEILEN, type Bild, type Startknopf, type Element, type Format, type Kamera, type Muster, type Seite, type Tabelle, type Tafelbild, type Verbinder, type Zettel } from '../kern/modell.ts'
import { gleichesMuster } from '../kern/muster.ts'
import type { Radierer } from '../kern/radieren.ts'
import { istFarbwert, mitEigenerFarbe, normiereFarbe } from '../kern/farben.ts'
import { drehBefehl, gehe, hintergrundWegBefehl, inReihenfolge, kopiere, pdfSeiten, pdfWeg, seiteDazu, seiteDoppelt, seiteDoppeltBei, seitenDazu, seiteSchieben, seiteVerschieben, seiteWeg, seiteWegBei, type Buch as Seitenfolge } from '../kern/seiten.ts'
import { Freigabefenster, type Zettelauftrag } from '../schueler/Freigabefenster.tsx'
import { Seitenuebersicht } from './Seitenuebersicht.tsx'
import { STANDARD_EINSTELLUNGEN, type Formwahl } from '../kern/einstellungen.ts'
import { mitSchrift, naechstesWaermebild, spalteDazu, spalteWeg, zeileDazu, zeileWeg } from '../kern/tabelle.ts'
import { bitteUmDauerhaftenSpeicher, ladeAblage, ladeKlasse, ladeTafel, speichereKlasse, ladeAlleTafeln, ladeEinstellungen, ladeFarbplaetze, ladeFreieTafel, merkeAblage, merkeEinstellungen, merkeFarbplaetze, merkeFreieTafel, oeffneKlassenTafel, speichereTafel } from '../speicher/datenbank.ts'
import { bytesVon, ladeDatei, ladeDateiEintrag, legeDateiAb, raeumeDateienAuf } from '../speicher/dateien.ts'
import { gleicheAb } from '../speicher/abgleich.ts'
import { gleicheTafelAb, kennungFuer, raeumeServerAuf } from '../speicher/tafelabgleich.ts'
import { istBilddatei, nimmBild, SCHUELER_BILD } from './bilder.ts'
import { exportierePdf, importierePdf, istPdf, kannTeilen, ladeHerunter, pdfName, teile } from './pdf.ts'
import { Symbol } from '../ui/Symbol.tsx'
import { Suche } from './Suche.tsx'
import { ZETTEL_VORGABE, zettelAufDieTafel, type Sammeln } from '../kern/sammeln.ts'
import { kannText } from '../kern/bloecke.ts'
import { kannNachPunktenOrdnen, mitPunkten, nachPunktenOrdnen, ohnePunkte, optionenAus, optionenAusGelegten } from '../kern/abstimmen.ts'
import type { Fund } from '../kern/suche.ts'
import { frei, gesperrtBei, sperre } from '../kern/sperren.ts'
import { kannAufraeumen, raeumeAuf, type Aufraeumen } from '../kern/ausrichten.ts'
import { Auswahlleiste, type Befehlsknopf } from './Auswahlleiste.tsx'
import { Qrkarte } from './Qrkarte.tsx'
import { Formatwahl } from './Formatwahl.tsx'
import { Dateiwahl } from './Dateiwahl.tsx'
import { Stundenfeld, type StundenAngaben } from './Stundenfeld.tsx'
import { Bibliotheksfeld } from './Bibliotheksfeld.tsx'
import { neueBibStunde, vorschlagAusKlasse, type BibStunde } from '../kern/bibliothek.ts'
import { bearbeiteBibStunde, gleicheBibliothekAb, ladeBibliothek, legeInBibliothek, loescheBibStunde, merkeBenutzt } from '../speicher/bibliothek.ts'
import { entpacke, fuerTafel, istStunde, MAX_STUNDE_BYTES, packe, STUNDE_ENDUNG, stundeAus, stundenName } from '../kern/stunde.ts'
import { FORMAT_NAME } from '../kern/blatt.ts'
import { Zoomwahl } from './Zoomwahl.tsx'
import { Unterrichtwahl } from './Unterrichtwahl.tsx'
import { Zeitstrahl } from './Zeitstrahl.tsx'
import { imNeuenTab, neuerTab, praesentationStarten, quizStarten } from './starten.ts'
import { fehlerText, istAngemeldet } from '../speicher/server.ts'
import { neuerStartknopf, umverknuepft, zielName, type Startzusatz } from '../kern/startknopf.ts'
import { VIDEO_TITEL, youtubeAusText, type Videoangabe } from '../kern/video.ts'
import { Videospieler } from './Videospieler.tsx'
import { istOrdner, lernangebotAdresse, lernangebotLink, MAX_MATERIAL } from '../kern/material.ts'
import { mitRueckweg } from '../kern/quizzo.ts'
import { lernangebotAnFreigabe } from '../speicher/freigabe.ts'
import { ZETTEL_KNOPF_ID, type Startziel } from '../kern/modell.ts'
import { Hintergrundwahl } from './Hintergrundwahl.tsx'
import { Mapwahl } from './Mapwahl.tsx'
import { andockenBefehl, aufraeumenBefehl, conceptStand, conceptVon, fragen as conceptFragen, standText, istBegriff, neueConceptMap, verbindeBefehl, vorschlaege as conceptVorschlaege, type Frage } from '../kern/conceptmap.ts'
import { astFarbe, baumAb, istKern, ueberDemBlatt, umhaengenBefehl, klappBefehl, knotenDazu, loeschBefehl, mindmapVon, neueMindmap, ordnenBefehl as mindmapOrdnen, plaketten, sichtbar, textBefehl, type Wie } from '../kern/mindmap.ts'
import type { Plakette } from './Zeichenflaeche.tsx'
import { Instrumente } from './Instrumente.tsx'

/** Steht nach dem Kopieren in der Zwischenablage des Systems (eingefügt wird in der Tafel die Kopie selbst) */
import { Pruefansicht } from './Pruefansicht.tsx'
import { Seitenleiste } from './Seitenleiste.tsx'
import { Bearbeiten, Kontextkapsel, WERKZEUGE, Werkzeugleiste } from './Werkzeugleiste.tsx'
import { Zeichenflaeche, type Werkzeug } from './Zeichenflaeche.tsx'

type Ort = { x: number; y: number }
type Speicherstand = 'laedt' | 'gespeichert' | 'ungespeichert' | 'fehler'
const SPEICHERTEXT: Record<Speicherstand, string> = {
  laedt: 'Wird geladen …',
  gespeichert: 'Auf diesem Gerät gespeichert',
  ungespeichert: 'Wird gespeichert …',
  fehler: 'Speichern fehlgeschlagen',
}

/** Abgleich mit den anderen Geräten (Etappe C) */
type Abgleichstand = 'nur-hier' | 'laeuft' | 'ueberall' | 'fehler'
const ABGLEICHTEXT: Record<Abgleichstand, string> = {
  'nur-hier': 'Auf diesem Gerät gespeichert',
  laeuft: 'Wird hochgeladen …',
  ueberall: 'Gespeichert · auf allen Geräten',
  fehler: 'Nur auf diesem Gerät gespeichert',
}

/** So lange nach der letzten Änderung warten, bevor gespeichert wird */
const SPEICHERN_NACH_MS = 700
/** So lange nach dem Speichern warten, bevor hochgeladen wird (mehrere Striche in einem Rutsch) */
const HOCHLADEN_NACH_MS = 2500
/** So oft nachsehen, ob ein anderes Gerät die Tafel geändert hat */
const NACHSEHEN_MS = 30_000

/** Seiten, gezeigte Seite und der Rückgängig-Verlauf je Seite (der Verlauf wird nicht gespeichert) */
type Buch = Seitenfolge & { verlaeufe: Record<string, Verlauf> }
const LEER: Seite = { id: '', elemente: [] }
/** Seite mit neuem Inhalt; Kennung und eigenes Blattmaß (PDF-Seite) bleiben */
const alsSeite = (s: Seite, i: Inhalt): Seite => ({ id: s.id, ...inhaltVon(i), ...(s.blatt ? { blatt: s.blatt } : {}) })

/**
 * Ohne `klasseId` öffnet sich die freie Tafel, sonst die Tafel dieser Klasse (wird beim ersten Öffnen angelegt).
 * `pruefen` blendet die Prüfansicht ein (Messwerte zum Schreiben am Gerät).
 */
/**
 * Schülermodus (Mitmachen per QR-Code): genau eine Seite, ohne Klassen, Fenster, PDF, Bilder, Seitenleiste und
 * Abgleich. Nichts wird auf dem Gerät gespeichert; jede Änderung geht an `beiAenderung` (dort wird verschlüsselt gesendet).
 */
export type SchuelerModus = {
  /** Startseite: die eigene gespeicherte Seite oder die Vorlage */
  seite: Seite
  titel: string
  beiAenderung: (seite: Seite) => void
  /** Zeit um (oder Platz verloren): nichts mehr ändern */
  gesperrt?: boolean
  gesperrtText?: string
  /** Anzeige neben dem Titel, z. B. Restzeit */
  kopfzeile?: ReactNode
  /** Zustand des Sendens für die Kopfzeile */
  speicherText: string
  /** Höchstzahl Fotos auf der Seite */
  maxBilder: number
}

export default function Tafel({ klasseId, pruefen = false, gast: gastRoh = false, schueler }: { klasseId?: string; pruefen?: boolean; gast?: boolean; schueler?: SchuelerModus }) {
  const gast = gastRoh || !!schueler // Schüler arbeiten wie Gäste: nichts bleibt auf dem Gerät, kein Abgleich
  const schuelerRef = useRef(schueler)
  schuelerRef.current = schueler
  const [kopf, setKopf] = useState<Pick<Tafelbild, 'schema' | 'version' | 'id' | 'titel'> | null>(null)
  const [buch, setBuch] = useState<Buch>({ seiten: [LEER], nr: 0, verlaeufe: {} })
  const [kamera, setKameraRoh] = useState<Kamera>({ x: 0, y: 0, zoom: 1 })
  const [format, setFormat] = useState<Format>('unendlich')
  const [fenster, setFenster] = useState<FensterZustand[]>([])
  // Abdecken, Scheinwerfer und Geometrie-Werkzeuge: nur Ansicht, nie gespeichert, ändern die Tafel nicht.
  // Abdeckungen gelten je Seite (Kennung der Seite), der Scheinwerfer für die ganze Tafel.
  const [abdeckungen, setAbdeckungen] = useState<Abdeckungen>({})
  const [scheinwerfer, setScheinwerfer] = useState<Scheinwerfer | null>(null)
  const [instrumente, setInstrumente] = useState<Instrument[]>([])
  // Geometrie gewählt: die Kapsel zeigt die Instrumente; geschrieben wird weiter mit Stift oder Textmarker
  const [geometrie, setGeometrie] = useState(false)
  const [werkzeug, setWerkzeug] = useState<Werkzeug>(STANDARD_EINSTELLUNGEN.werkzeug)
  const [farbe, setFarbe] = useState<string>(STANDARD_EINSTELLUNGEN.farbe)
  const [staerke, setStaerke] = useState<number>(STANDARD_EINSTELLUNGEN.staerke)
  const [radierer, setRadierer] = useState<Radierer>(STANDARD_EINSTELLUNGEN.radierer)
  const [auswahlArt, setAuswahlArt] = useState<AuswahlArt>(STANDARD_EINSTELLUNGEN.auswahl)
  const [formwahl, setFormwahl] = useState<Formwahl>({ gefuellt: STANDARD_EINSTELLUNGEN.gefuellt, hell: STANDARD_EINSTELLUNGEN.hell, linienart: STANDARD_EINSTELLUNGEN.linienart, beidseitig: STANDARD_EINSTELLUNGEN.beidseitig })
  const [eigeneFarben, setEigeneFarben] = useState<string[]>([])
  const [auswahlRoh, setAuswahl] = useState<string[]>([])
  /** Auftrag an die Zeichenfläche: dieses Element beschreiben (Knopf „T“ an der Auswahl) */
  const [bearbeiten, setBearbeiten] = useState<{ id: string; n: number; neu?: boolean } | null>(null)
  /** Concept Map: „Verbinden“ ist gedrückt – der nächste Tipp auf einen Begriff legt den Pfeil von diesem aus */
  const [verbindenVon, setVerbindenVon] = useState<string | null>(null)
  const [speicher, setSpeicher] = useState<Speicherstand>('laedt')
  const [abgleich, setAbgleich] = useState<Abgleichstand>('nur-hier')
  const [abgleichFehler, setAbgleichFehler] = useState('')
  /** Die Klasse aus der Adresse gibt es auf diesem Gerät nicht */
  const [fehlt, setFehlt] = useState(false)
  /** Hinweis in der Kopfzeile: Fortschritt, Erfolg oder Fehler bei Bildern und PDF */
  const [meldung, setMeldung] = useState<{ text: string; fehler?: boolean; laeuft?: boolean } | null>(null)
  const flaeche = useRef<HTMLDivElement>(null)
  const bildWahl = useRef<HTMLInputElement>(null)
  const pdfWahl = useRef<HTMLInputElement>(null)
  const stundeWahl = useRef<HTMLInputElement>(null)
  const [stundeOffen, setStundeOffen] = useState(false)
  const [teilbarStunde] = useState(() => kannTeilen('stunde.lehrraum', 'application/octet-stream'))
  const [teilbar] = useState(kannTeilen)
  /** Die Klasse dieser Tafel (für ihre Vorlage); null bei der freien Tafel */
  const [klasse, setKlasse] = useState<Klasse | null>(null)
  const hintergrundBildWahl = useRef<HTMLInputElement>(null)
  const hintergrundFuerAlle = useRef(false)

  const seite = buch.seiten[buch.nr] ?? LEER
  const abdeckung = abdeckungen[seite.id] ?? null
  // Abdeckungen gelöschter Seiten vergessen
  useEffect(() => setAbdeckungen((a) => nurVorhandene(a, buch.seiten)), [buch.seiten])
  const verlauf = buch.verlaeufe[seite.id] ?? leererVerlauf()
  // Ausgewählt kann nur sein, was es auf der gezeigten Seite (noch) gibt
  const auswahl = auswahlRoh.filter((id) => seite.elemente.some((e) => e.id === id))
  const gewaehlte = seite.elemente.filter((e) => auswahl.includes(e.id))

  // ---------- Blatt: Seiten mit fester Größe ----------
  // Größe der Fläche (für Einpassen und Begrenzen der Ansicht)
  const [mass, setMass] = useState({ b: 0, h: 0 })
  useLayoutEffect(() => {
    const el = flaeche.current
    if (!el) return
    const messen = () => setMass((alt) => (alt.b === el.clientWidth && alt.h === el.clientHeight ? alt : { b: el.clientWidth, h: el.clientHeight }))
    messen()
    if (typeof ResizeObserver === 'undefined') return
    const beobachter = new ResizeObserver(messen)
    beobachter.observe(el)
    return () => beobachter.disconnect()
  }, [fehlt])
  const blattB = blattVon(format, seite)?.[0]
  const blattH = blattVon(format, seite)?.[1]
  // dasselbe Blatt behält dieselbe Liste – sonst zeichnete die Fläche bei jedem Durchlauf ganz neu
  const blatt = useMemo<Blatt | null>(() => (blattB !== undefined && blattH !== undefined ? [blattB, blattH] : null), [blattB, blattH])
  const begrenze = useCallback((k: Kamera) => begrenzt(k, blatt, mass.b, mass.h), [blatt, mass])
  const setKamera = useCallback((k: Kamera | ((alt: Kamera) => Kamera)) => setKameraRoh((alt) => begrenze(typeof k === 'function' ? k(alt) : k)), [begrenze])
  /** Beim Schieben über den Rand gibt die Ansicht gedämpft nach (Gummiband); die Zeichenfläche federt danach zurück */
  const dehne = useCallback((k: Kamera) => weichBegrenzt(k, blatt, mass.b, mass.h), [blatt, mass])
  /** Sanfte Fahrt der Ansicht zu einem Ziel (die Zeichenfläche fährt; mit „Bewegung reduzieren“ springt sie) */
  const [fahrtZiel, setFahrtZiel] = useState<{ kamera: Kamera; n: number } | null>(null)
  const fahreZu = useCallback((k: Kamera) => setFahrtZiel((f) => ({ kamera: begrenze(k), n: (f?.n ?? 0) + 1 })), [begrenze])
  const passeEin = useCallback(() => {
    if (blatt && mass.b > 0 && mass.h > 0) setKameraRoh(eingepasst(blatt, mass.b, mass.h))
  }, [blatt, mass])
  // Neue Seite, anderes Blatt oder anderes Format: das ganze Blatt zeigen
  useEffect(passeEin, [seite.id, blatt, format]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- Suchen ----------
  const [sucheOffen, setSucheOffen] = useState(false)
  /** Der Fund, zu dem gesprungen wird (n zählt jeden Sprung, damit derselbe Fund noch einmal aufleuchtet) */
  const [suchZiel, setSuchZiel] = useState<{ id: string; n: number } | null>(null)
  const springeZu = (f: Fund) => {
    if (f.seite !== buch.nr) blaettern((b) => gehe(b, f.seite))
    else setAuswahl([])
    setSuchZiel((alt) => ({ id: f.id, n: (alt?.n ?? 0) + 1 }))
  }
  // Nach dem Seitenwechsel (und dem Einpassen dort): liegt der Fund nicht ganz im Bild, die Ansicht zu ihm führen –
  // auf derselben Seite als sanfte Fahrt, nach einem Seitenwechsel gleich (dort ist die Ansicht ohnehin neu)
  const sprungSeite = useRef(seite.id)
  useEffect(() => {
    const gewechselt = sprungSeite.current !== seite.id
    sprungSeite.current = seite.id
    if (!suchZiel || mass.b <= 0) return
    const e = seite.elemente.find((x) => x.id === suchZiel.id)
    if (!e) return
    const [l, o, r, u] = rahmen(e)
    const hin = (k: Kamera): Kamera => {
      const [vl, vo] = zuTafel(k, 0, 0)
      const [vr, vu] = zuTafel(k, mass.b, mass.h)
      if (l >= vl && r <= vr && o >= vo && u <= vu) return k
      const zoom = Math.min(k.zoom, (0.8 * mass.b) / Math.max(1, r - l), (0.8 * mass.h) / Math.max(1, u - o))
      return { zoom, x: mass.b / 2 - ((l + r) / 2) * zoom, y: mass.h / 2 - ((o + u) / 2) * zoom }
    }
    if (gewechselt) setKamera(hin)
    else {
      const ziel = hin(kamera)
      if (ziel !== kamera) fahreZu(ziel)
    }
    const t = setTimeout(() => setSuchZiel((z) => (z === suchZiel ? null : z)), 1800)
    return () => clearTimeout(t)
  }, [suchZiel, seite.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const suchElement = suchZiel ? seite.elemente.find((x) => x.id === suchZiel.id) : undefined
  const suchRing = suchElement
    ? (() => {
        const [l, o, r, u] = rahmen(suchElement)
        const d = 8
        return { left: l * kamera.zoom + kamera.x - d, top: o * kamera.zoom + kamera.y - d, width: (r - l) * kamera.zoom + 2 * d, height: (u - o) * kamera.zoom + 2 * d }
      })()
    : null
  // Andere Größe der Fläche: war das ganze Blatt zu sehen, bleibt es so; sonst nur begrenzen
  const altesMass = useRef(mass)
  useEffect(() => {
    const vorher = altesMass.current
    altesMass.current = mass
    if (!blatt) return
    setKameraRoh((k) => (vorher.b <= 0 || istEingepasst(k, blatt, vorher.b, vorher.h) ? (mass.b > 0 ? eingepasst(blatt, mass.b, mass.h) : k) : begrenzt(k, blatt, mass.b, mass.h)))
  }, [mass]) // eslint-disable-line react-hooks/exhaustive-deps
  const ueberstand = useMemo(() => (format === 'unendlich' ? 0 : seitenMitUeberstand(buch.seiten, format)), [buch.seiten, format])
  /** Holt auf allen Seiten den Inhalt aufs Blatt – je Seite ein Schritt in ihrem Verlauf */
  const inhaltEinpassen = () =>
    setBuch((alt) => {
      const verlaeufe = { ...alt.verlaeufe }
      const seiten = alt.seiten.map((s) => {
        const b = blattVon(format, s)
        const befehl = b && aufsBlattBefehl(s, b)
        if (!befehl) return s
        const neu = ausfuehrenAuf(inhaltVon(s), alt.verlaeufe[s.id] ?? leererVerlauf(), befehl)
        verlaeufe[s.id] = neu.verlauf
        return { ...s, elemente: neu.inhalt.elemente }
      })
      return { ...alt, seiten, verlaeufe }
    })

  // ---------- Einstellungen merken (je Gerät): erst nach dem Laden, und ohne den Speicherstand der Tafel zu berühren ----------
  const einstellungenDa = useRef(false)
  useEffect(() => {
    if (!einstellungenDa.current) return
    merkeEinstellungen({ werkzeug, farbe, staerke, radierer, auswahl: auswahlArt, ...formwahl }).catch(() => undefined) // misslingt es, startet die Tafel eben wie neu
  }, [werkzeug, farbe, staerke, radierer, auswahlArt, formwahl])

  // ---------- Laden: zuletzt benutzte Tafel oder eine neue ----------
  useEffect(() => {
    const s = schuelerRef.current
    if (s) {
      // Schülerseite: nichts laden, die Seite kommt von außen (Einstellungen bleiben Standard und werden nicht gemerkt)
      const t = neuesTafelbild(s.titel)
      setKopf({ schema: t.schema, version: t.version, id: t.id, titel: t.titel })
      setFormat('a4-quer')
      const seiten = [s.seite]
      inhaltStand.current = { seiten, format: 'a4-quer', titel: t.titel, am: '' }
      setBuch({ seiten, nr: 0, verlaeufe: {} })
      setSpeicher('gespeichert')
      // Concept Map auf dem Blatt: gleich mit der Auswahl, damit ein Tipp den Begriff greift (SPEC-maps, K3)
      if (conceptStand(s.seite.elemente)) setWerkzeug('auswahl')
      return
    }
    let abgebrochen = false
    // Die zuletzt benutzten Einstellungen kommen zusammen mit der Tafel – so ist alles da, bevor gezeichnet wird
    Promise.all([(klasseId ? oeffneKlassenTafel(klasseId) : ladeFreieTafel()).catch(() => null), ladeEinstellungen().catch(() => STANDARD_EINSTELLUNGEN)])
      .then(async ([gefunden, e]) => {
        if (abgebrochen) return
        if (klasseId && !gefunden) {
          setFehlt(true)
          return
        }
        if (klasseId) {
          const holeKlasse = () => ladeKlasse(klasseId).then((k) => !abgebrochen && k && setKlasse(k), () => undefined)
          void holeKlasse()
          // Neue Namen aus dem Notenbuch oder von anderen Geräten (still im Hintergrund)
          void gleicheAb().then(holeKlasse)
        }
        setWerkzeug(e.werkzeug)
        setFarbe(e.farbe)
        setStaerke(e.staerke)
        setRadierer(e.radierer)
        setAuswahlArt(e.auswahl)
        setFormwahl({ gefuellt: e.gefuellt, hell: e.hell, linienart: e.linienart, beidseitig: e.beidseitig })
        einstellungenDa.current = true
        const t = gefunden ?? neuesTafelbild()
        if (!gefunden) void merkeFreieTafel(t.id).catch(() => undefined) // neue freie Tafel: gleich festhalten, welche es ist
        setKopf({ schema: t.schema, version: t.version, id: t.id, titel: t.titel })
        setFormat(t.format)
        inhaltStand.current = { seiten: t.seiten, format: t.format, titel: t.titel, am: t.geaendertAm }
        setBuch({ seiten: t.seiten, nr: t.seiteNr, verlaeufe: {} })
        setKameraRoh(t.kamera) // mit festem Format wird gleich danach eingepasst
        setFenster(t.fenster)
        setSpeicher('gespeichert')
        // Bilder wegräumen, die keine Tafel mehr braucht – dabei ALLE Tafeln berücksichtigen, nicht nur diese,
        // und die Kopie zum Einfügen (ein kopiertes Bild bleibt einfügbar, auch wenn das Original gelöscht ist)
        void Promise.all([ladeAlleTafeln(), ladeAblage().catch(() => null), ladeBibliothek()])
          .then(([alle, kopie, bibliothek]) => {
            if (abgebrochen) return // Tafel schon wieder geschlossen: beim nächsten Öffnen wird aufgeräumt
            const seiten = [...alle, t, ...bibliothek].flatMap((x) => x.seiten) // auch die Bilder der Bibliothek
            if (kopie) seiten.push({ id: '', elemente: kopie.elemente })
            return raeumeDateienAuf(benutzteDateien(seiten))
          })
          .catch(() => undefined)
      })
    return () => {
      abgebrochen = true
    }
  }, [klasseId])

  // ---------- Automatisch speichern ----------
  const aktuell = useRef<Tafelbild | null>(null)
  const offen = useRef(false) // gibt es Ungespeichertes?
  const geladen = useRef(false)

  /** Zeitpunkt der letzten Änderung am Inhalt (nicht an Ansicht oder Fenstern) – entscheidet bei Änderungen auf zwei Geräten */
  const inhaltStand = useRef<{ seiten: Seite[]; format: Format; titel: string; am: string } | null>(null)
  const zuletztGeaendert = useRef(0) // wann hier zuletzt etwas geändert wurde (ms)
  const hochladenUhr = useRef<ReturnType<typeof setTimeout> | null>(null)
  const abgleichen = useRef<() => void>(() => undefined)

  const jetztSpeichern = useCallback(() => {
    const t = aktuell.current
    if (!t || !offen.current) return
    offen.current = false
    speichereTafel(t).then(
      () => {
        setSpeicher(offen.current ? 'ungespeichert' : 'gespeichert')
        // nach dem Speichern auch auf die anderen Geräte (gebündelt)
        if (hochladenUhr.current) clearTimeout(hochladenUhr.current)
        hochladenUhr.current = setTimeout(() => abgleichen.current(), HOCHLADEN_NACH_MS)
      },
      () => {
        offen.current = true
        setSpeicher('fehler')
      },
    )
  }, [])

  useEffect(() => {
    if (!kopf) return
    const i = inhaltStand.current
    if (!i || i.seiten !== buch.seiten || i.format !== format || i.titel !== kopf.titel) inhaltStand.current = { seiten: buch.seiten, format, titel: kopf.titel, am: i ? new Date().toISOString() : '' }
    aktuell.current = { ...kopf, format, seiten: buch.seiten, seiteNr: buch.nr, kamera, fenster, geaendertAm: inhaltStand.current?.am ?? '' }
    if (!geladen.current) {
      geladen.current = true // der erste Durchlauf ist das Laden selbst, keine Änderung
      return
    }
    if (schuelerRef.current) {
      // Schülerseite: nur Änderungen am Inhalt gehen hinaus (nicht Ansicht), und nie auf das Gerät
      if (i && i.seiten === buch.seiten) return // `i` ist der Stand vor diesem Durchlauf: gleiche Seiten = nur die Ansicht hat sich geändert
      if (buch.seiten[0]) schuelerRef.current.beiAenderung(buch.seiten[0])
      return
    }
    offen.current = true
    zuletztGeaendert.current = Date.now()
    setSpeicher('ungespeichert')
    const warten = setTimeout(jetztSpeichern, SPEICHERN_NACH_MS)
    return () => clearTimeout(warten)
  }, [kopf, format, buch.seiten, buch.nr, kamera, fenster, jetztSpeichern])

  // ---------- Abgleich mit den anderen Geräten (Etappe C) ----------
  // Nach dem Speichern, beim Öffnen, beim Zurückkehren zur Seite, wieder mit Netz und alle 30 Sekunden.
  // Abgeglichen wird nur, wenn hier gerade nichts ungespeichert ist; ein neuerer Stand ersetzt die Seiten (ohne Verlauf).
  const abgleichLaeuft = useRef(false)
  const aufgeraeumt = useRef(false)
  abgleichen.current = () => {
    const id = aktuell.current?.id
    if (gast || !id || abgleichLaeuft.current || offen.current) return // Gäste: nie mit dem Server abgleichen
    abgleichLaeuft.current = true
    const vorher = zuletztGeaendert.current
    void (async () => {
      try {
        // zuletzt gespeicherter Stand; eine neue, noch nie gespeicherte Tafel gibt es nur im Arbeitsspeicher
        const lokal = (await ladeTafel(id)) ?? aktuell.current
        if (!lokal) return
        if (hochladenUhr.current) setAbgleich((a) => (a === 'nur-hier' ? a : 'laeuft'))
        const erg = await gleicheTafelAb(kennungFuer(klasseId), lokal)
        if (aktuell.current?.id !== id) return // inzwischen andere Tafel
        if (erg.art === 'neu') {
          // Inzwischen hier geändert: nichts ersetzen – die nächste Runde entscheidet (die zuletzt geänderte gilt)
          if (offen.current || zuletztGeaendert.current !== vorher) return
          inhaltStand.current = { seiten: erg.inhalt.seiten, format: erg.inhalt.format, titel: erg.inhalt.titel, am: erg.inhalt.geaendertAm }
          setKopf((k) => (k ? { ...k, titel: erg.inhalt.titel } : k))
          setFormat(erg.inhalt.format)
          setBuch((alt) => ({ seiten: erg.inhalt.seiten, nr: Math.min(alt.nr, erg.inhalt.seiten.length - 1), verlaeufe: {} }))
          setAuswahl([])
          await erg.bestaetige()
          setMeldung({ text: erg.meldung })
          setAbgleich('ueberall')
        } else if (erg.art === 'gleich') setAbgleich('ueberall')
        else if (erg.art === 'nur-hier') setAbgleich('nur-hier')
        else {
          setAbgleich('fehler')
          setAbgleichFehler(erg.meldung)
        }
        if ((erg.art === 'gleich' || erg.art === 'neu') && !aufgeraeumt.current) {
          aufgeraeumt.current = true
          void raeumeServerAuf()
        }
      } catch (e) {
        console.warn('Abgleich der Tafel fehlgeschlagen', e)
        setAbgleich('fehler')
        setAbgleichFehler('Keine Verbindung – nur auf diesem Gerät gespeichert')
      } finally {
        hochladenUhr.current = null
        abgleichLaeuft.current = false
      }
    })()
  }
  useEffect(() => {
    if (!kopf?.id) return
    abgleichen.current()
    const nachsehen = () => {
      // nicht mitten im Schreiben (kurz nach einer Änderung) – dann kommt der Abgleich ohnehin nach dem Speichern
      if (document.visibilityState === 'visible' && Date.now() - zuletztGeaendert.current > 3000) abgleichen.current()
    }
    const uhr = window.setInterval(nachsehen, NACHSEHEN_MS)
    document.addEventListener('visibilitychange', nachsehen)
    window.addEventListener('online', nachsehen)
    return () => {
      window.clearInterval(uhr)
      document.removeEventListener('visibilitychange', nachsehen)
      window.removeEventListener('online', nachsehen)
    }
  }, [kopf?.id])

  // Beim Verlassen oder Wegschalten sofort speichern (Schutz vor versehentlichem Schließen)
  useEffect(() => {
    const sichern = () => {
      if (document.visibilityState === 'hidden') jetztSpeichern()
    }
    document.addEventListener('visibilitychange', sichern)
    window.addEventListener('pagehide', jetztSpeichern)
    return () => {
      document.removeEventListener('visibilitychange', sichern)
      window.removeEventListener('pagehide', jetztSpeichern)
    }
  }, [jetztSpeichern])

  // ---------- Änderungen an der gezeigten Seite ----------
  /** Wendet eine Änderung (Elemente, Hintergrund und Verlauf) auf die gezeigte Seite an. */
  const aendereSeite = useCallback((tun: (inhalt: Inhalt, verlauf: Verlauf) => { inhalt: Inhalt; verlauf: Verlauf }) => {
    if (schuelerRef.current?.gesperrt) return // Schüler: Zeit um, nichts mehr ändern
    setBuch((alt) => {
      const s = alt.seiten[alt.nr]
      if (!s) return alt
      const neu = tun(inhaltVon(s), alt.verlaeufe[s.id] ?? leererVerlauf())
      if (neu.inhalt.elemente === s.elemente && neu.inhalt.hintergrund === s.hintergrund && neu.inhalt.muster === s.muster) return alt
      const seite = alsSeite(s, neu.inhalt)
      return { ...alt, seiten: alt.seiten.map((x) => (x === s ? seite : x)), verlaeufe: { ...alt.verlaeufe, [s.id]: neu.verlauf } }
    })
  }, [])
  const fuehreAus = useCallback((b: Befehl | null) => b && aendereSeite((i, v) => ausfuehrenAuf(i, v, b)), [aendereSeite])

  const dauerhaftGefragt = useRef(false)
  const beiHinzu = useCallback(
    (e: Element) => {
      fuehreAus({ art: 'hinzufuegen', elemente: [e] })
      if (!dauerhaftGefragt.current && !gast) {
        dauerhaftGefragt.current = true
        void bitteUmDauerhaftenSpeicher()
      }
    },
    [fuehreAus, gast],
  )
  const entferne = useCallback(
    (ids: string[]) =>
      aendereSeite((i, v) => {
        const b = loeschBefehl(i.elemente, ids) // Mindmap: Unterpunkte gehen mit, danach ordnet sie sich neu
        return b ? ausfuehrenAuf(i, v, b) : { inhalt: i, verlauf: v }
      }),
    [aendereSeite],
  )
  const beiErsetzen = useCallback((vorher: Element[], nachher: Element[]) => fuehreAus({ art: 'ersetzen', vorher, nachher }), [fuehreAus])
  // Seiten übernehmen (Mitmachen) ist ein Schritt im Verlauf der Tafel: Rückgängig nimmt die Seiten wieder weg, Wiederholen bringt
  // sie zurück. Das gilt, solange danach nichts anderes an den Seiten geändert wurde (dann beginnt der Verlauf der Seiten neu).
  type SeitenSchritt = { vorher: Seitenfolge; nachher: Seitenfolge }
  const seitenSchritte = useRef<{ zurueck: SeitenSchritt[]; vor: SeitenSchritt[] }>({ zurueck: [], vor: [] })
  const bekannteSeiten = useRef<Seite[] | null>(null)
  const [, seitenSchrittGeaendert] = useState(0)
  useEffect(() => {
    if (bekannteSeiten.current && buch.seiten !== bekannteSeiten.current) {
      bekannteSeiten.current = null
      seitenSchritte.current = { zurueck: [], vor: [] }
      seitenSchrittGeaendert((n) => n + 1)
    }
  }, [buch.seiten])
  const zeigeSeiten = (f: Seitenfolge) => {
    bekannteSeiten.current = f.seiten
    setAuswahl([])
    setBuch((alt) => ({ ...alt, seiten: f.seiten, nr: f.nr }))
    seitenSchrittGeaendert((n) => n + 1)
  }
  const zurueck = useCallback(() => {
    const s = seitenSchritte.current.zurueck.pop()
    if (!s) return aendereSeite(rueckgaengigAuf)
    seitenSchritte.current.vor.push(s)
    zeigeSeiten(s.vorher)
  }, [aendereSeite]) // eslint-disable-line react-hooks/exhaustive-deps
  const vor = useCallback(() => {
    const s = seitenSchritte.current.vor.pop()
    if (!s) return aendereSeite(wiederholenAuf)
    seitenSchritte.current.zurueck.push(s)
    zeigeSeiten(s.nachher)
  }, [aendereSeite]) // eslint-disable-line react-hooks/exhaustive-deps
  /** Hängt Seiten hinten an (Mitmachen) – als Schritt, den Rückgängig wieder wegnimmt */
  const uebernimmSeiten = (neue: Seite[]) => {
    const vorher: Seitenfolge = { seiten: buch.seiten, nr: buch.nr }
    const nachher = seitenDazu(vorher, neue)
    if (nachher.seiten === vorher.seiten) return
    seitenSchritte.current = { zurueck: [...seitenSchritte.current.zurueck, { vorher, nachher }], vor: [] }
    zeigeSeiten(nachher)
  }

  const loescheAuswahl = () => {
    entferne(auswahl)
    setAuswahl([])
  }
  const dopple = () => {
    if (!gewaehlte.length) return
    const kopien = kopiere(gewaehlte, 24, 24) // eine kopierte Gruppe ist wieder eine (eigene) Gruppe
    fuehreAus({ art: 'hinzufuegen', elemente: kopien })
    setAuswahl(kopien.map((e) => e.id))
  }

  // ---------- Kopieren, Ausschneiden, Einfügen (auch zwischen Tafeln; die Kopie liegt nur auf dem Gerät) ----------
  const [ablage, setAblage] = useState<Ablage | null>(null)
  useEffect(() => {
    let weg = false
    ladeAblage()
      .then((a) => {
        if (!weg && a) setAblage((jetzt) => jetzt ?? a)
      })
      .catch(() => undefined)
    return () => {
      weg = true
    }
  }, [])
  /**
   * Kopiert die Auswahl in die Ablage. Zusätzlich kommt ein kurzer Hinweis in die Zwischenablage des Systems –
   * sonst läge dort noch ein früher kopiertes Bild, und Strg + V würde dieses statt der Kopie einfügen.
   * (Beim Kopieren mit Strg + C setzt das Kopieren-Ereignis den Hinweis selbst.)
   */
  const kopiereAuswahl = (hinweisSchonGesetzt = false) => {
    if (!gewaehlte.length) return
    if (!hinweisSchonGesetzt) navigator.clipboard?.writeText(KOPIE_HINWEIS).catch(() => undefined)
    const a = neueAblage(gewaehlte)
    setAblage(a)
    merkeAblage(a).catch(() => setMeldung({ text: 'Die Kopie ließ sich auf diesem Gerät nicht speichern.', fehler: true }))
  }
  const schneideAus = (hinweisSchonGesetzt = false) => {
    kopiereAuswahl(hinweisSchonGesetzt)
    loescheAuswahl()
  }
  /** Schreibt einen Text (z. B. die Gruppen aus „Zufall & Gruppen“) in die Mitte des sichtbaren Ausschnitts und wählt ihn aus */
  const schreibeText = (text: string) => {
    const [mx, my] = zuTafel(kamera, (flaeche.current?.clientWidth || 800) / 2, (flaeche.current?.clientHeight || 600) / 2)
    const e: Element = { art: 'text', id: neueId(), x: 0, y: 0, text: text.slice(0, MAX_TEXT), groesse: 36, farbe }
    const [b, h] = textMass(e)
    const neu = { ...e, x: Math.round(mx - b / 2), y: Math.round(my - h / 2) }
    fuehreAus({ art: 'hinzufuegen', elemente: [neu] })
    setWerkzeug('auswahl')
    setAuswahl([neu.id])
  }
  /** Mitte des sichtbaren Ausschnitts (Tafel-Koordinaten) */
  const sichtMitte = () => zuTafel(kamera, (flaeche.current?.clientWidth || 800) / 2, (flaeche.current?.clientHeight || 600) / 2)

  // ---------- Mindmap (SPEC-maps, Etappe K1) ----------
  /** Zugeklappte Unterpunkte werden nicht gezeigt; die Plaketten zeigen, wie viele es sind (gleiche Liste, solange sich nichts ändert) */
  const sichtbareElemente = useMemo(() => sichtbar(seite.elemente), [seite.elemente])
  const plakettenMerk = useRef<Plakette[]>([])
  const mapPlaketten = useMemo(() => {
    const neu = seite.elemente.some((e) => e.art === 'form' && e.zu) ? plaketten(seite.elemente) : []
    if (JSON.stringify(neu) !== JSON.stringify(plakettenMerk.current)) plakettenMerk.current = neu
    return plakettenMerk.current
  }, [seite.elemente])
  /** Der zuletzt angelegte, noch leere Knoten: wird er leer verlassen, verschwindet er, ohne Spur im Verlauf */
  const letzterKnoten = useRef<Befehl | null>(null)
  const legeMindmap = (thema: string) => {
    const kern = neueMindmap(thema, sichtMitte())
    fuehreAus({ art: 'hinzufuegen', elemente: [kern] })
    setWerkzeug('auswahl')
    setAuswahl([kern.id])
    setMeldung({ text: 'Mindmap angelegt. „+ Ast“ an der Auswahl – beim Schreiben: Tab für einen Unterpunkt, Eingabe für einen daneben.' })
  }
  /** Neuer Knoten; oeffnen: gleich das Schreibfeld öffnen (sonst öffnet es die Zeichenfläche selbst – ohne Lücke im Fokus) */
  const mindmapDazu = (id: string, wie: Wie, el: Element[] = seite.elemente, oeffnen = true): Form | null => {
    const r = knotenDazu(el, id, wie)
    if (!r) return null
    letzterKnoten.current = r.befehl
    fuehreAus(r.befehl)
    setWerkzeug('auswahl')
    setAuswahl([r.id])
    if (oeffnen) setBearbeiten((b) => ({ id: r.id, n: (b?.n ?? 0) + 1, neu: true }))
    return r.knoten
  }
  const verwirfKnoten = (id: string) => {
    aendereSeite((i, v) => {
      const oben = v.zurueck[v.zurueck.length - 1]
      if (oben && oben === letzterKnoten.current) {
        const r = rueckgaengigAuf(i, v)
        return { inhalt: r.inhalt, verlauf: { zurueck: r.verlauf.zurueck, vor: v.vor } }
      }
      const b = loeschBefehl(i.elemente, [id])
      return b ? ausfuehrenAuf(i, v, b) : { inhalt: i, verlauf: v }
    })
    letzterKnoten.current = null
    setAuswahl((a) => a.filter((x) => x !== id))
  }
  const mindmapText = (id: string, text: string, neu: boolean, weiter?: Wie): Form | null => {
    if (neu && !text.trim()) {
      verwirfKnoten(id)
      return null
    }
    let el = seite.elemente
    const b = textBefehl(el, id, text)
    if (b) {
      el = anwenden(el, b)
      fuehreAus(b)
    }
    return weiter ? mindmapDazu(id, weiter, el, false) : null
  }
  const mindmapKlapp = (id: string) => {
    const b = klappBefehl(seite.elemente, id)
    if (b) fuehreAus(b)
  }
  // Ragt eine Mindmap über das Blatt (feste Formate schneiden dort ab), einmal je Mindmap darauf hinweisen
  const gewarnt = useRef(new Set<string>())
  useEffect(() => {
    if (!blatt || schueler) return
    const neu = ueberDemBlatt(seite.elemente, blatt).filter((k) => !gewarnt.current.has(k))
    if (!neu.length) return
    neu.forEach((k) => gewarnt.current.add(k))
    setMeldung({ text: 'Die Mindmap ragt über den Rand des Blatts. Mehr Platz: „Format“ → „Unendlich“ – oder Äste zuklappen.' })
  }, [seite.elemente, blatt, schueler])
  const mindmapUmhaengen = (id: string, zielId: string) => {
    const b = umhaengenBefehl(seite.elemente, id, zielId)
    if (!b) return
    fuehreAus(b)
    setAuswahl([id])
  }
  const mindmapAnbindung = { beiText: mindmapText, beiDazu: (id: string, wie: Wie) => mindmapDazu(id, wie), beiKlapp: mindmapKlapp, beiUmhaengen: mindmapUmhaengen, plaketten: mapPlaketten }

  // ---------- Concept Map (SPEC-maps, Etappe K2) ----------
  const legeConceptMap = (leitfrage: string, begriffe: string[]) => {
    const m = neueConceptMap(leitfrage, begriffe, sichtMitte())
    const dazu = [...m.begriffe, ...(m.leer ? [m.leer] : [])]
    // der Abschnitt ganz nach hinten, die Begriffe obenauf – ein Schritt zum Zurücknehmen
    fuehreAus({ art: 'mehrere', schritte: [{ art: 'hinzufuegen', elemente: [m.abschnitt], stelle: 0 }, { art: 'hinzufuegen', elemente: dazu }] })
    setWerkzeug('auswahl')
    if (m.leer) {
      const id = m.leer.id
      setAuswahl([id])
      setBearbeiten((b) => ({ id, n: (b?.n ?? 0) + 1 }))
    } else setAuswahl([])
    setMeldung({ text: m.leer ? 'Concept Map angelegt. Ersten Begriff schreiben – „+“-Griffe für weitere, „Verbinden“ für Pfeile.' : 'Concept Map angelegt. Begriffe in die Fläche ziehen; Begriff antippen → „Verbinden“ → Ziel antippen.' })
  }
  /** Fragezeichen an unbeschrifteten Pfeilen (gleiche Liste, solange sich nichts ändert) */
  const fragenMerk = useRef<Frage[]>([])
  const mapFragen = useMemo(() => {
    const neu = conceptFragen(seite.elemente)
    if (JSON.stringify(neu) !== JSON.stringify(fragenMerk.current)) fragenMerk.current = neu
    return fragenMerk.current
  }, [seite.elemente])
  // „Verbinden“ endet, wenn der Begriff verschwindet oder die Seite wechselt
  useEffect(() => {
    if (verbindenVon && !seite.elemente.some((e) => e.id === verbindenVon)) setVerbindenVon(null)
  }, [seite.elemente, verbindenVon])
  const verbindeZu = (ziel: string | null) => {
    const von = verbindenVon
    setVerbindenVon(null)
    setMeldung(null)
    if (!von || !ziel) return
    const r = verbindeBefehl(seite.elemente, von, ziel)
    if (!r) {
      if (ziel !== von) setMeldung({ text: 'Diese Verbindung gibt es schon.' })
      return
    }
    fuehreAus(r.befehl)
    setAuswahl([r.verbinder.id])
    // gleich das Verbindungswort schreiben (mit Vorschlägen)
    setBearbeiten((b) => ({ id: r.verbinder.id, n: (b?.n ?? 0) + 1 }))
  }
  /** Schülergerät: was in der Concept Map noch fehlt (nur gezählt, SPEC-maps K3) */
  const schuelerStand = useMemo(() => {
    if (!schueler) return null
    const st = conceptStand(seite.elemente)
    return st ? { text: standText(st), fertig: st.begriffe > 0 && !st.ohnePfeil && !st.ohneWort } : null
  }, [schueler, seite.elemente])
  /** Begriff an einen anderen angedockt: auf Abstand, Pfeil, gleich das Verbindungswort schreiben */
  const dockeAn = (id: string, zielId: string, dx: number, dy: number) => {
    const r = andockenBefehl(seite.elemente, id, zielId, dx, dy)
    if (!r) return
    fuehreAus(r.befehl)
    setAuswahl([r.verbinder.id])
    setBearbeiten((b) => ({ id: r.verbinder.id, n: (b?.n ?? 0) + 1 }))
  }
  const conceptAnbindung = {
    beiAndocken: dockeAn,
    fragen: mapFragen,
    verbinden: verbindenVon,
    beiZiel: verbindeZu,
    istDrin: (id: string) => conceptVon(seite.elemente, id) !== null,
    vorschlaege: () => conceptVorschlaege(seite.elemente),
  }

  // ---------- Start-Knöpfe (SPEC-stunden-und-startknoepfe, Etappe K) ----------
  /** Kennung der Klasse für Rückweg und Klassenfunk-PIN an die Freigabe – wie beim Feld „Unterricht“ */
  const startKlasse = klasseId && klasse ? klasseId : undefined
  const knopfAllein = gewaehlte.length === 1 && gewaehlte[0].art === 'start' ? gewaehlte[0] : null
  /** Knopf auf die Seite legen (Mitte der Ansicht) – oder den einen ausgewählten neu verknüpfen */
  const legeStartknopf = (ziel: Startziel, id: string, titel: string, zusatz: Startzusatz) => {
    if (knopfAllein) {
      beiErsetzen([knopfAllein], [umverknuepft(knopfAllein, ziel, id, titel, zusatz)])
      setMeldung({ text: ziel === 'video' ? `Der Knopf spielt jetzt „${titel}“ ab.` : ziel === 'zettel' ? 'Der Knopf „Zettel sammeln“ ist geändert.' : `Der Knopf startet jetzt „${titel}“.` })
      return
    }
    const [mx, my] = sichtMitte()
    const k = neuerStartknopf(ziel, id, titel, mx, my, zusatz)
    fuehreAus({ art: 'hinzufuegen', elemente: [k] })
    setWerkzeug('auswahl')
    setAuswahl([k.id])
    setMeldung({ text: ziel === 'video' ? 'Video-Knopf liegt auf der Seite – ein Tipp darauf spielt es ab.' : ziel === 'zettel' ? (startKlasse ? 'Knopf „Zettel sammeln“ liegt auf der Seite – ein Tipp darauf startet „Mitmachen“ mit dieser Frage.' : 'Knopf „Zettel sammeln“ liegt auf der Seite – er startet in der Tafel einer Klasse (Seite als Stunde dorthin mitnehmen).') : 'Start-Knopf liegt auf der Seite – ein Tipp darauf startet im Unterricht sofort.' })
  }
  /** YouTube-Link eingefügt: Video-Knopf an der Stelle `ort` (sonst mittig), Titel und Zeiten später unter „Unterricht“ */
  const legeVideo = (v: Videoangabe, ort?: Ort) => {
    const [mx, my] = ort ? [ort.x, ort.y] : sichtMitte()
    const k = neuerStartknopf('video', v.id, VIDEO_TITEL, mx, my, { von: v.von })
    fuehreAus({ art: 'hinzufuegen', elemente: [k] })
    setWerkzeug('auswahl')
    setAuswahl([k.id])
    setMeldung({ text: 'Video-Knopf liegt auf der Seite – ein Tipp darauf spielt es ab. Titel und Zeiten: „Unterricht“ → „YouTube-Video“.' })
  }
  /** Video, das gerade groß über der Tafel läuft */
  const [video, setVideo] = useState<Startknopf | null>(null)
  /** Lernangebot, dessen QR-Code gerade groß über der Tafel steht (Schüler scannen ihn und öffnen es selbst) */
  const [qrKnopf, setQrKnopf] = useState<Startknopf | null>(null)
  const knopfStartet = useRef(false)
  /** Lobbys, deren Tab der Browser gesperrt hat: der nächste Tipp auf denselben Knopf öffnet sie (je Knopf) */
  const gesperrteLobby = useRef(new Map<string, string>())
  const starteKnopf = async (k: Startknopf) => {
    if (k.ziel === 'video') return void setVideo(k)
    if (k.ziel === 'zettel') return starteZettelKnopf(k)
    const titel = k.titel || zielName(k.ziel)
    const wartet = gesperrteLobby.current.get(k.id)
    if (wartet) {
      gesperrteLobby.current.delete(k.id)
      neuerTab(wartet)
      return
    }
    if (knopfStartet.current) return // zweimal schnell getippt: nur ein Spiel
    if (k.ziel === 'lernangebot') return void starteLernangebot(k, titel)
    knopfStartet.current = true
    setMeldung({ text: `„${titel}“ startet …`, laeuft: true })
    let angemeldet = true
    try {
      const erg = await imNeuenTab(async () => {
        angemeldet = await istAngemeldet()
        if (!angemeldet) throw new Error(`Nicht angemeldet – bitte in ${zielName(k.ziel)} anmelden, dann startet der Knopf.`)
        return k.ziel === 'quizzo' ? quizStarten(k.zielId, k.teams, startKlasse) : praesentationStarten(k.zielId, k.titel, startKlasse)
      })
      if (erg.offen) setMeldung({ text: `„${titel}“ läuft – QR-Code im neuen Tab.` })
      else {
        gesperrteLobby.current.set(k.id, erg.adresse)
        setMeldung({ text: `„${titel}“ läuft, aber der Browser hat den neuen Tab gesperrt – Knopf noch einmal antippen.`, fehler: true })
      }
    } catch (e) {
      const art = k.ziel === 'quizzo' ? 'das Quiz' : 'die Präsentation'
      setMeldung({ text: angemeldet ? `„${titel}“ ließ sich nicht starten: ${fehlerText(e)} Gibt es ${art} noch in deinem Konto?` : (e as Error).message, fehler: true })
    } finally {
      knopfStartet.current = false
    }
  }
  /**
   * „Zettel sammeln“ (SPEC-mitmachen-knoepfe, Etappe M1): in der Klassentafel öffnet sich „Mitmachen“ und startet sofort mit
   * Frage, Zettel je Schüler und Namen des Knopfs; „Präsentieren“ endet dafür, damit QR-Code und Zettel zu sehen sind.
   */
  const starteZettelKnopf = (k: Startknopf) => {
    if (!startKlasse || !klasse) return setMeldung({ text: 'Zettel sammeln geht nur in der Tafel einer Klasse – dort startet ein Tipp auf diesen Knopf „Mitmachen“ mit seiner Frage.', fehler: true })
    if (buehne) verlasseBuehne()
    setZettelauftrag({ frage: k.titel, anzahl: k.zettel ?? ZETTEL_VORGABE, namen: k.namen === true, ...(k.abstimmen ? { abstimmen: k.abstimmen } : {}) })
    setFreigabeOffen(true)
  }
  /** Knopf „Zettel sammeln“ aus dem Fenster „Mitmachen“ vorbereiten: immer ein neuer Knopf in der Mitte der Ansicht */
  const legeZettelKnopf = (z: Zettelauftrag) => {
    const [mx, my] = sichtMitte()
    const k = neuerStartknopf('zettel', ZETTEL_KNOPF_ID, z.frage, mx, my, { zettel: z.anzahl, namen: z.namen, abstimmen: z.abstimmen ?? null })
    fuehreAus({ art: 'hinzufuegen', elemente: [k] })
    setWerkzeug('auswahl')
    setAuswahl([k.id])
    setMeldung({ text: 'Knopf „Zettel sammeln“ liegt auf der Seite – ein Tipp darauf startet „Mitmachen“ mit dieser Frage.' })
  }
  /** Lernangebot: sofort am Beamer (neuer Tab, ohne Anmeldung), bei laufendem Mitmachen auch an alle Schülergeräte */
  const starteLernangebot = async (k: Startknopf, titel: string) => {
    knopfStartet.current = true
    try {
      neuerTab(mitRueckweg(lernangebotAdresse(k.zielId), startKlasse))
      if (!startKlasse) return setMeldung({ text: `„${titel}“ ist am Beamer offen (neuer Tab).` })
      setMeldung({ text: `„${titel}“ ist am Beamer offen …`, laeuft: true })
      const an = await lernangebotAnFreigabe(startKlasse, k.zielId)
      setMeldung(
        an === 'freigegeben' ? { text: `„${titel}“ ist am Beamer offen und auf den Schülergeräten unter „Material“.` }
        : an === 'schon' ? { text: `„${titel}“ ist am Beamer offen – auf den Schülergeräten war es schon freigegeben.` }
        : an === 'voll' ? { text: `„${titel}“ ist am Beamer offen. Für die Schüler ist kein Platz mehr: höchstens ${MAX_MATERIAL} Lernangebote – unter „Mitmachen“ eines zurücknehmen.`, fehler: true }
        : { text: `„${titel}“ ist am Beamer offen (neuer Tab).` },
      )
    } finally {
      knopfStartet.current = false
    }
  }
  /** Fügt die Kopie ein – mittig um `ort` (langes Drücken, Rechtsklick), sonst in der Mitte des Ausschnitts – und wählt sie aus */
  const fuegeEin = (ort?: Ort) => {
    if (!ablage) return
    const [mx, my] = ort ? [ort.x, ort.y] : sichtMitte()
    const neu = einzufuegen(ablage, mx, my)
    if (!neu.length) return
    fuehreAus({ art: 'hinzufuegen', elemente: neu })
    setWerkzeug('auswahl')
    setAuswahl(neu.map((e) => e.id))
  }

  /** Text von außen (Zwischenablage): in Farbe und Größe des Textwerkzeugs; an der Stelle `ort` oder mittig */
  const fuegeTextEin = (roh: string, ort?: Ort) => {
    if (schueler) return setMeldung({ text: 'Hier gehen nur Fotos und Bilder.', fehler: true })
    const v = youtubeAusText(roh)
    if (v) return legeVideo(v, ort)
    const text = textZumEinfuegen(roh)
    if (!text) return
    const neu = eingefuegterText(text, schriftgroesse(staerke), farbe, neueId(), ort ?? null, sichtMitte(), textMass)
    fuehreAus({ art: 'hinzufuegen', elemente: [neu] })
    setWerkzeug('auswahl')
    setAuswahl([neu.id])
  }
  /**
   * Menüpunkt „Einfügen“ (langes Drücken, Rechtsklick): liest die Zwischenablage des Systems und fügt an der Stelle
   * ein. Safari fragt dabei mit einer eigenen kleinen Blase „Einfügen“ nach; Chrome einmal um Erlaubnis. Das Lesen
   * muss direkt im Antippen beginnen – deshalb wird `read()` vor jedem `await` aufgerufen.
   */
  const fuegeAusZwischenablageEin = (ort: Ort) => {
    const ablageDa = !!ablage
    const nichts = () => setMeldung({ text: 'In der Zwischenablage ist nichts, was sich hier einfügen lässt.', fehler: true })
    const lesen = navigator.clipboard?.read?.bind(navigator.clipboard)
    if (!lesen) {
      if (ablageDa) return fuegeEin(ort)
      return setMeldung({ text: 'Dieser Browser lässt die Zwischenablage nicht lesen – bitte mit Strg + V einfügen.', fehler: true })
    }
    lesen()
      .then(async (inhalte) => {
        const typen = inhalte.flatMap((i) => [...i.types])
        const mit = (art: (t: string) => boolean) => inhalte.find((i) => i.types.some(art))
        const textInhalt = mit((t) => t === 'text/plain')
        const text = textInhalt ? await (await textInhalt.getType('text/plain')).text() : null
        const was = wasEinfuegen(typen, text, ablageDa)
        if (was === 'ablage') fuegeEin(ort)
        else if (was === 'text' && text) fuegeTextEin(text, ort)
        else if (was === 'pdf' || was === 'bild') {
          const art = was === 'pdf' ? (t: string) => t === 'application/pdf' : (t: string) => t.startsWith('image/')
          const inhalt = mit(art)
          const typ = inhalt?.types.find(art)
          if (!inhalt || !typ) return nichts()
          const blob = await inhalt.getType(typ)
          dateien.current([new File([blob], was === 'pdf' ? 'Eingefügt.pdf' : 'Eingefügt', { type: typ })], ort)
        } else nichts()
      })
      .catch(() => {
        // Abgelehnt (Blase weggetippt, keine Erlaubnis): dann wenigstens die Kopie aus der Tafel
        if (ablageDa) fuegeEin(ort)
        else setMeldung({ text: 'Die Zwischenablage ließ sich nicht lesen. Am PC geht auch Strg + V.', fehler: true })
      })
  }
  /** Stelle des Menüpunkts „Bild oder PDF wählen …“ – dort kommt das gewählte Bild hin */
  const dateiOrt = useRef<Ort | null>(null)
  const dateiWahl = useRef<HTMLInputElement>(null)
  const kontextPunkte = (tx: number, ty: number): Menuepunkt[] => {
    // Schüler entsperren nicht: so bleibt ein gesperrtes Aufgabenblatt auf ihrer Seite fest
    const zu = schueler ? null : gesperrtBei(seite.elemente, tx, ty, 12 / kamera.zoom)
    return [
    ...(zu
      ? [{ name: 'Entsperren', symbol: 'schlossOffen' as const, tun: () => {
          const { vorher, nachher } = sperre(seite.elemente, [zu.id], false)
          if (vorher.length) {
            beiErsetzen(vorher, nachher)
            setWerkzeug('auswahl')
            setAuswahl(nachher.map((e) => e.id))
          }
        } }]
      : []),
    { name: 'Einfügen', symbol: 'einfuegen', tun: () => fuegeAusZwischenablageEin({ x: tx, y: ty }) },
    {
      name: schueler ? 'Foto oder Bild wählen …' : 'Bild oder PDF wählen …',
      symbol: 'bild',
      tun: () => {
        dateiOrt.current = { x: tx, y: ty }
        dateiWahl.current?.click()
      },
    },
  ]
  }

  // ---------- Gruppieren und Reihenfolge ----------
  const eineGruppe = istEineGruppe(gewaehlte)
  const gruppiereOderLoese = () => {
    if (gewaehlte.length < 2) return
    beiErsetzen(gewaehlte, eineGruppe ? geloest(gewaehlte) : gruppiert(gewaehlte, neueId()))
  }
  const ordne = (richtung: 'vorne' | 'hinten') => fuehreAus(ordnenBefehl(seite.elemente, auswahl, richtung))
  /** Farbe wählen: gilt für Neues – und färbt die Auswahl um */
  const waehleFarbe = (f: string) => {
    setFarbe(f)
    if (werkzeug === 'radierer' || werkzeug === 'laser') setWerkzeug('stift')
    // Ein Knoten einer Mindmap allein: sein Ast (Unterpunkte und Äste) färbt sich mit
    if (gewaehlte.length === 1 && gewaehlte[0].art === 'form' && !istKern(gewaehlte[0]) && mindmapVon(seite.elemente, gewaehlte[0].id)) {
      const { vorher, nachher } = astFarbe(seite.elemente, gewaehlte[0].id, f)
      if (vorher.length) beiErsetzen(vorher, nachher)
      return
    }
    const andere = gewaehlte.filter((e): e is Exclude<Element, Bild | Startknopf> => e.art !== 'bild' && e.art !== 'start' && e.farbe !== f)
    if (andere.length) beiErsetzen(andere, andere.map((e) => ({ ...e, farbe: f })))
  }
  // Eigene Farbplätze (je Gerät): laden; eine Farbe aus dem Farbwähler kommt vorne dazu
  useEffect(() => {
    let weg = false
    ladeFarbplaetze()
      .then((f) => !weg && setEigeneFarben((jetzt) => (jetzt.length ? jetzt : f)))
      .catch(() => undefined)
    return () => {
      weg = true
    }
  }, [])
  const waehleEigeneFarbe = (f: string) => {
    if (!istFarbwert(f)) return
    waehleFarbe(normiereFarbe(f))
    const neu = mitEigenerFarbe(eigeneFarben, f)
    if (neu === eigeneFarben) return
    setEigeneFarben(neu)
    merkeFarbplaetze(neu).catch(() => setMeldung({ text: 'Die Farbe ließ sich auf diesem Gerät nicht merken.', fehler: true }))
  }
  /** Stärke wählen: gilt für Neues – und ändert Strichbreite bzw. Schriftgröße der Auswahl */
  const waehleStaerke = (s: number) => {
    setStaerke(s)
    const neu = gewaehlte.map((e): Element => (e.art === 'bild' || e.art === 'zettel' || e.art === 'abschnitt' || e.art === 'start' ? e : e.art === 'text' || e.art === 'tabelle' ? mitSchrift(e, schriftgroesse(s)) : { ...e, staerke: s }))
    const geaendert = gewaehlte.filter((e, i) => JSON.stringify(e) !== JSON.stringify(neu[i]))
    if (geaendert.length) beiErsetzen(geaendert, neu.filter((_, i) => geaendert.includes(gewaehlte[i])))
  }
  const waehleWerkzeug = (w: Werkzeug) => {
    setGeometrie(false)
    setWerkzeug(w)
    if (w !== 'auswahl') setAuswahl([])
  }
  /** Strg + A: alles auf der Seite auswählen (der Hintergrund gehört nicht dazu) */
  const waehleAlles = () => {
    setWerkzeug('auswahl')
    setAuswahl(frei(seite.elemente).map((e) => e.id))
  }

  // ---------- Muster (Hintergrund) ----------
  const [ohneMusterExport, setOhneMusterExport] = useState(false)
  /** Muster für die gezeigte Seite oder alle Seiten (ohne PDF/Bild-Hintergrund) – je Seite ein Schritt im Verlauf */
  const setzeMuster = (m: Muster | undefined, alleSeiten: boolean) =>
    setBuch((alt) => {
      const verlaeufe = { ...alt.verlaeufe }
      const seiten = alt.seiten.map((s, i) => {
        if ((!alleSeiten && i !== alt.nr) || s.hintergrund || gleichesMuster(s.muster, m)) return s
        const neu = ausfuehrenAuf(inhaltVon(s), alt.verlaeufe[s.id] ?? leererVerlauf(), { art: 'muster', vorher: s.muster, nachher: m })
        verlaeufe[s.id] = neu.verlauf
        return alsSeite(s, neu.inhalt)
      })
      return { ...alt, seiten, verlaeufe }
    })

  /** Ein eigenes Bild wird Hintergrund dieser Seite oder aller Seiten (PDF-Seiten bleiben) – je Seite ein Schritt */
  async function setzeBildHintergrund(datei: Blob, alleSeiten: boolean) {
    setMeldung({ text: 'Bild wird eingesetzt …', laeuft: true })
    try {
      const h = bildHintergrund(await nimmBild(datei), format)
      setBuch((alt) => {
        const verlaeufe = { ...alt.verlaeufe }
        const seiten = alt.seiten.map((s, i) => {
          const befehl = (i === alt.nr || (alleSeiten && !s.blatt)) && bildHintergrundBefehl(s, h) // „alle“ lässt PDF-Seiten aus
          if (!befehl) return s
          const neu = ausfuehrenAuf(inhaltVon(s), alt.verlaeufe[s.id] ?? leererVerlauf(), befehl)
          verlaeufe[s.id] = neu.verlauf
          return alsSeite(s, neu.inhalt)
        })
        return { ...alt, seiten, verlaeufe }
      })
      setMeldung(null)
    } catch (e) {
      fehlerMeldung(e)
    }
  }
  /** Format der Tafel und Muster dieser Seite als Vorlage der Klasse merken */
  const merkeVorlage = () => {
    if (!klasse) return
    const neu = geaendert(klasse, { vorlage: vorlageAus(format, seite.muster) })
    speichereKlasse(neu).then(
      () => setKlasse(neu),
      () => setMeldung({ text: 'Die Vorlage ließ sich auf diesem Gerät nicht speichern.', fehler: true }),
    )
  }
  const vorlageGemerkt = !!klasse && JSON.stringify(klasse.vorlage ?? null) === JSON.stringify(vorlageAus(format, seite.muster) ?? null)
  /** Neue Seite: mit Vorlage der Klasse deren Muster, sonst das Muster der gezeigten Seite */
  const neueSeiteAnlegen = (amEnde = false) =>
    blaettern((b) => seiteDazu(amEnde ? gehe(b, b.seiten.length - 1) : b, klasse?.vorlage ? { muster: klasse.vorlage.muster } : undefined))
  /** Seitenübersicht offen? (dann gelten die Tastenkürzel der Tafel nicht) */
  // ---------- Lineal, Geodreieck, Winkelmesser ----------
  /** Legt ein Werkzeug mitten in die sichtbare Fläche – oder nimmt es weg, wenn es schon liegt */
  function schalteInstrument(art: InstrumentArt) {
    setInstrumente((alt) => {
      if (alt.some((i) => i.art === art)) return alt.filter((i) => i.art !== art)
      // weitere Werkzeuge etwas versetzt, damit sie sich nicht genau überdecken
      const versatz = alt.length * 56
      const [mx, my] = zuTafel(kamera, (flaeche.current?.clientWidth || 800) / 2 + versatz, (flaeche.current?.clientHeight || 600) / 2 + versatz)
      return [...alt, neuesInstrument(art, mx, my)]
    })
  }
  /** Knopf „Geometrie“: Kapsel umschalten; zum Anlegen am Lineal wird mit dem Stift geschrieben */
  const schalteGeometrie = () => {
    if (geometrie) return setGeometrie(false)
    if (werkzeug !== 'stift' && werkzeug !== 'marker') waehleWerkzeug('stift')
    setGeometrie(true)
  }
  const aendereInstrument = useCallback((art: InstrumentArt, neu: Instrument | null) => {
    setInstrumente((alt) => (neu ? alt.map((i) => (i.art === art ? neu : i)) : alt.filter((i) => i.art !== art)))
  }, [])

  const [uebersicht, setUebersicht] = useState(false)
  // Leisten einklappen: mehr Platz zum Beschriften. Wird je Gerät gemerkt.
  const [leistenZu, setLeistenZu] = useState<{ links: boolean; rechts: boolean }>(() => {
    try {
      const w = JSON.parse(window.localStorage.getItem('lehrraum-leisten') ?? '{}')
      return { links: w?.links === true, rechts: w?.rechts === true }
    } catch {
      return { links: false, rechts: false }
    }
  })
  const schalteLeiste = (seite: 'links' | 'rechts') =>
    setLeistenZu((alt) => {
      const neu = { ...alt, [seite]: !alt[seite] }
      try {
        window.localStorage.setItem('lehrraum-leisten', JSON.stringify(neu))
      } catch {
        /* Speicher gesperrt – dann gilt die Wahl nur bis zum Neuladen */
      }
      return neu
    })
  const [freigabeOffen, setFreigabeOffen] = useState(false) // „Mitmachen“ (Schülerseiten per QR-Code)
  /** Auftrag des zuletzt angetippten Knopfs „Zettel sammeln“ – gilt, bis „Mitmachen“ geschlossen wird */
  const [zettelauftrag, setZettelauftrag] = useState<Zettelauftrag | null>(null)
  // Zeitstrahl der Jahresplanung (SPEC-zeitstrahl): je Klasse gemerkt, nur auf diesem Gerät (Ansicht, nicht abgeglichen)
  const zeitstrahlSchluessel = klasseId ? `lehrraum-zeitstrahl:${klasseId}` : ''
  const [zeitstrahlOffen, setZeitstrahlOffen] = useState(() => {
    try {
      return !!zeitstrahlSchluessel && localStorage.getItem(zeitstrahlSchluessel) === '1'
    } catch {
      return false
    }
  })
  function schalteZeitstrahl() {
    const neu = !zeitstrahlOffen
    setZeitstrahlOffen(neu)
    try {
      if (neu) localStorage.setItem(zeitstrahlSchluessel, '1')
      else localStorage.removeItem(zeitstrahlSchluessel)
    } catch {
      /* ohne localStorage nur für diese Sitzung */
    }
  }
  // ---------- Bühne (Präsentieren): dunkle Umgebung, großes Blatt, nur Stift, Radierer und Laser ----------
  // Nur Ansicht: nichts wird gespeichert. Wo möglich im Vollbild; wer das Vollbild verlässt (Esc), verlässt die Bühne.
  const [buehne, setBuehne] = useState(false)
  // Schwarzes oder weißes Bild wie in PowerPoint (B / W): jede Taste und jedes Antippen bringt das Blatt zurück
  const [verdunkelt, setVerdunkelt] = useState<Verdunkelt>(null)
  // Hinweis, wenn eine Präsentationsdatei statt eines PDFs kommt
  const [praesentationsHinweis, setPraesentationsHinweis] = useState<Praesentationsart | null>(null)
  const vollbild = useRef(false)
  const betreteBuehne = () => {
    setAuswahl([])
    setGeometrie(false)
    setBuehne(true)
    const el = document.documentElement
    if (el.requestFullscreen && !document.fullscreenElement)
      el.requestFullscreen()
        .then(() => {
          vollbild.current = true
        })
        .catch(() => undefined) // ohne Vollbild (z. B. iPhone) geht es auch
  }
  const verlasseBuehne = () => {
    setBuehne(false)
    setVerdunkelt(null)
    if (vollbild.current && document.fullscreenElement) document.exitFullscreen?.().catch(() => undefined)
    vollbild.current = false
  }
  useEffect(() => {
    const wechsel = () => {
      if (!document.fullscreenElement && vollbild.current) {
        vollbild.current = false
        setBuehne(false)
        setVerdunkelt(null)
      }
    }
    document.addEventListener('fullscreenchange', wechsel)
    return () => document.removeEventListener('fullscreenchange', wechsel)
  }, [])
  const uebersichtOffen = useRef(false)
  uebersichtOffen.current = uebersicht || freigabeOffen
  // Alle Seiten als Aufgabenblatt für „Seiten verteilen“ – nur bei offenem Fenster und nur bei neuem Inhalt neu berechnet
  const seitenFuerFreigabe = useMemo(() => (freigabeOffen ? buch.seiten.map((x) => fuerSchueler(x, format)) : []), [freigabeOffen, buch.seiten, format])

  // ---------- Eingeschickte Zettel (Mitmachen „Zettel sammeln“) ----------
  /** Legt die Zettel als Raster in einem Abschnitt in die Mitte des sichtbaren Ausschnitts – ein Schritt im Verlauf */
  const legeZettel = (eingang: { vorname: string; zettel: Zettel[] }[], sammeln: Sammeln) => {
    const b = flaeche.current?.clientWidth || 800
    const h = flaeche.current?.clientHeight || 600
    const [mx, my] = zuTafel(kamera, b / 2, h / 2)
    const neu = zettelAufDieTafel(eingang, sammeln, mx, my, '#1d4fc4')
    if (!neu.length) return []
    fuehreAus({ art: 'hinzufuegen', elemente: neu })
    return neu.filter((e): e is Zettel => e.art === 'zettel')
  }
  /** „Jetzt abstimmen“: die gelegten Zettel dieses Sammelns, wie sie jetzt auf allen Seiten liegen, dazu eben gelegte */
  const gelegteOptionen = (ids: string[], dazu: Zettel[]) => optionenAusGelegten(buch.seiten, ids, dazu)

  // ---------- Abstimmen (Mitmachen „Abstimmen“) ----------
  /** Punkte an die Zettel der gezeigten Seite (auf Wunsch gleich nach Punkten ordnen) – ein Schritt im Verlauf */
  const schreibePunkte = (summen: Map<string, number>, ordnen: boolean): number => {
    const gefunden = seite.elemente.filter((e) => e.art === 'zettel' && summen.has(e.id))
    const { nachher } = mitPunkten(seite.elemente, summen)
    const neu = new Map(nachher.map((e) => [e.id, e]))
    if (ordnen) {
      const geordnet = nachPunktenOrdnen(gefunden.map((e) => neu.get(e.id) ?? e))
      for (const e of geordnet.nachher) neu.set(e.id, e)
    }
    const alt = seite.elemente.filter((e) => neu.has(e.id))
    if (alt.length) beiErsetzen(alt, alt.map((e) => neu.get(e.id)!))
    return gefunden.length
  }

  // ---------- Seiten ----------
  const blaettern = (tun: (b: Seitenfolge) => Seitenfolge) => {
    setAuswahl([])
    setBuch((alt) => ({ ...alt, ...tun(alt) }))
  }

  // Bühne: Antippen der dunklen Fläche neben dem Blatt blättert (links zurück, rechts weiter). Auf dem Blatt wird
  // geschrieben – dort blättert nichts (kern/buehne.ts). Die Zeichenfläche bekommt das Antippen trotzdem wie immer.
  const zeigerAuf = useRef(new Set<number>())
  const tipp = useRef<{ id: number; x: number; y: number; zeit: number; aufBlatt: boolean; mehrere: boolean } | null>(null)
  const ortInFlaeche = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = flaeche.current?.getBoundingClientRect()
    return r ? [e.clientX - r.left, e.clientY - r.top] : [e.clientX, e.clientY]
  }
  const tippBeginn = (e: ZeigerEreignis, aufFlaeche: boolean) => {
    zeigerAuf.current.add(e.pointerId)
    if (tipp.current) tipp.current.mehrere = true
    if (!buehne || !aufFlaeche || tipp.current) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const [x, y] = ortInFlaeche(e)
    const [tx, ty] = zuTafel(kamera, x, y)
    tipp.current = { id: e.pointerId, x, y, zeit: e.timeStamp, aufBlatt: !blatt || aufBlatt(blatt, tx, ty), mehrere: zeigerAuf.current.size > 1 }
  }
  const tippWeg = (id: number) => {
    zeigerAuf.current.delete(id)
    if (tipp.current?.id === id) tipp.current = null
  }
  const tippEnde = (e: ZeigerEreignis) => {
    const t = tipp.current
    tippWeg(e.pointerId)
    if (!t || t.id !== e.pointerId || !buehne) return
    const richtung = randTipp({ von: [t.x, t.y], bis: ortInFlaeche(e), dauer: e.timeStamp - t.zeit, breite: flaeche.current?.clientWidth ?? 0, aufBlatt: t.aufBlatt, mehrere: t.mehrere })
    if (richtung) blaettern((b) => gehe(b, zielSeite(richtung, b.nr, b.seiten.length)))
  }

  // ---------- Bilder und PDF ----------
  useEffect(() => {
    if (!meldung || meldung.laeuft) return
    const t = setTimeout(() => setMeldung(null), meldung.fehler ? 9000 : 5000)
    return () => clearTimeout(t)
  }, [meldung])
  const fehlerMeldung = (e: unknown) => setMeldung({ text: e instanceof Error ? e.message : 'Das hat nicht geklappt.', fehler: true })

  /** Legt Bilder mittig um `ort` oder in die Mitte des sichtbaren Ausschnitts (mehrere leicht versetzt) und wählt das letzte aus. */
  async function fuegeBilderEin(dateien: Blob[], ort?: Ort) {
    if (!dateien.length) return
    setMeldung({ text: dateien.length === 1 ? 'Bild wird eingefügt …' : 'Bilder werden eingefügt …', laeuft: true })
    try {
      const b = flaeche.current?.clientWidth || 800
      const h = flaeche.current?.clientHeight || 600
      const [mx, my] = ort ? [ort.x, ort.y] : zuTafel(kamera, b / 2, h / 2)
      let letzte = ''
      for (const [i, datei] of dateien.entries()) {
        const fertig = await nimmBild(datei, schueler ? SCHUELER_BILD : undefined)
        const [bb, bh] = einpassen(fertig.b, fertig.h, (b * 0.6) / kamera.zoom, (h * 0.6) / kamera.zoom)
        const bild: Bild = { art: 'bild', id: neueId(), x: Math.round(mx - bb / 2 + i * 24), y: Math.round(my - bh / 2 + i * 24), b: bb, h: bh, dateiId: fertig.dateiId }
        beiHinzu(bild)
        letzte = bild.id
      }
      setWerkzeug('auswahl')
      setAuswahl([letzte])
      setMeldung(null)
    } catch (e) {
      fehlerMeldung(e)
    }
  }

  async function oeffnePdf(datei: Blob) {
    const platz = buch.seiten.length === 1 && !seite.elemente.length && !seite.hintergrund ? MAX_SEITEN : MAX_SEITEN - buch.seiten.length
    if (platz <= 0) return setMeldung({ text: `Mehr als ${MAX_SEITEN} Seiten gehen nicht.`, fehler: true })
    setMeldung({ text: 'PDF wird geöffnet …', laeuft: true })
    try {
      const { seiten, ausgelassen } = await importierePdf(datei, platz, (nr, von) => setMeldung({ text: `PDF: Seite ${nr} von ${von} …`, laeuft: true }))
      blaettern((b) => seitenDazu(b, seiten))
      if (format === 'unendlich') setKamera({ x: 0, y: 0, zoom: 1 }) // sonst wird die neue Seite eingepasst
      setMeldung({ text: (seiten.length === 1 ? '1 Seite eingefügt.' : `${seiten.length} Seiten eingefügt.`) + (ausgelassen ? ` ${ausgelassen} weitere passen nicht mehr (höchstens ${MAX_SEITEN}).` : ''), fehler: ausgelassen > 0 })
    } catch (e) {
      fehlerMeldung(e)
    }
  }

  async function alsPdf(weitergeben: boolean) {
    setMeldung({ text: 'PDF wird erstellt …', laeuft: true })
    try {
      const titel = kopf?.titel ?? 'Tafel'
      const pdf = await exportierePdf(buch.seiten, titel, (nr, von) => setMeldung({ text: `PDF: Seite ${nr} von ${von} …`, laeuft: true }), format, !ohneMusterExport)
      if (weitergeben) {
        setMeldung(null)
        await teile(pdf, pdfName(titel), titel)
      } else {
        ladeHerunter(pdf, pdfName(titel))
        setMeldung({ text: 'PDF gespeichert.' })
      }
    } catch (e) {
      fehlerMeldung(e)
    }
  }

  // ---------- Stunde als Datei (SPEC-stunden-und-startknoepfe, Etappe D) ----------
  /** Seiten von–bis mit ihren Bildern und PDF-Seiten in eine Datei packen; speichern oder teilen */
  async function speichereStunde(von: number, bis: number, angaben: StundenAngaben, ziel: 'bibliothek' | 'datei' | 'teilen') {
    setStundeOffen(false)
    if (ziel === 'bibliothek') return legeStundeInBibliothek(von, bis, angaben)
    const { titel } = angaben
    const weitergeben = ziel === 'teilen'
    setMeldung({ text: 'Stunde wird gepackt …', laeuft: true })
    try {
      const { seiten, dateiIds } = stundeAus(buch.seiten.slice(von - 1, bis))
      const dateien: { id: string; bytes: Uint8Array }[] = []
      let fehlen = 0
      for (const [i, id] of dateiIds.entries()) {
        setMeldung({ text: `Stunde: Bild ${i + 1} von ${dateiIds.length} …`, laeuft: true })
        const blob = await ladeDatei(id) // fehlt es hier, wird es vom Server geholt
        if (blob) dateien.push({ id, bytes: new Uint8Array(await bytesVon(blob)) })
        else fehlen++
      }
      const daten = new Blob([packe(titel, format, seiten, dateien) as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' })
      const name = stundenName(titel)
      const luecke = fehlen ? ` ${fehlen === 1 ? '1 Bild fehlte' : `${fehlen} Bilder fehlten`} auf diesem Gerät und ist nicht in der Datei.` : ''
      if (weitergeben) {
        setMeldung(luecke ? { text: luecke.trim(), fehler: true } : null)
        await teile(daten, name, titel, 'application/octet-stream')
      } else {
        ladeHerunter(daten, name)
        setMeldung({ text: `Stunde „${name}“ gespeichert.${luecke}`, fehler: fehlen > 0 })
      }
    } catch (e) {
      fehlerMeldung(e)
    }
  }
  /** Stunde einspielen: Bilder ablegen (was schon da ist, bleibt), Seiten hinter der aktuellen einfügen – ein Schritt */
  async function spieleStundeEin(datei: Blob) {
    if (datei.size > MAX_STUNDE_BYTES) return setMeldung({ text: 'Die Datei ist zu groß (höchstens 150 MB).', fehler: true })
    setMeldung({ text: 'Stunde wird eingespielt …', laeuft: true })
    try {
      const stunde = entpacke(new Uint8Array(await bytesVon(datei)))
      if (!hatPlatz()) return
      for (const d of stunde.dateien) {
        if (!(await ladeDateiEintrag(d.id))) await legeDateiAb(d.id, new Blob([d.bytes as Uint8Array<ArrayBuffer>], { type: d.typ }))
      }
      fuegeStundeEin(stunde)
    } catch (e) {
      fehlerMeldung(e)
    }
  }
  const platzFuerSeiten = () => (buch.seiten.length === 1 && !seite.elemente.length && !seite.hintergrund ? MAX_SEITEN : MAX_SEITEN - buch.seiten.length)
  function hatPlatz(): boolean {
    if (platzFuerSeiten() > 0) return true
    setMeldung({ text: `Mehr als ${MAX_SEITEN} Seiten gehen nicht.`, fehler: true })
    return false
  }
  /** Seiten einer Stunde (Datei oder Bibliothek) hinter der aktuellen Seite einfügen – ein Schritt zum Zurücknehmen */
  function fuegeStundeEin(stunde: { titel: string; format: Format; seiten: Seite[] }) {
    const neue = fuerTafel(stunde.seiten).slice(0, platzFuerSeiten())
    uebernimmSeiten(neue)
    const weg = stunde.seiten.length - neue.length
    const anders = stunde.format !== format ? ` Die Stunde war für ${FORMAT_NAME[stunde.format]} gemacht.` : ''
    setMeldung({
      text: `„${stunde.titel}“: ${neue.length === 1 ? '1 Seite' : `${neue.length} Seiten`} eingefügt.${anders}${weg ? ` ${weg} weitere passen nicht mehr (höchstens ${MAX_SEITEN}).` : ''}`,
      fehler: weg > 0,
    })
  }

  // ---------- Bibliothek der Stunden (Etappe B) ----------
  const [bibOffen, setBibOffen] = useState(false)
  const [bibStunden, setBibStunden] = useState<BibStunde[]>([])
  const [bibStand, setBibStand] = useState('')
  const bibVorschlag = vorschlagAusKlasse(klasseId ? klasse : null)
  /** Bibliothek abgleichen und die Liste neu laden; liefert den Stand als kurzen Text */
  async function bibAbgleichen(): Promise<void> {
    setBibStand('Wird abgeglichen …')
    const erg = await gleicheBibliothekAb()
    setBibStand(erg.art === 'nur-hier' ? 'Nur auf diesem Gerät – mit Anmeldung auf allen Geräten' : erg.art === 'fehler' ? erg.meldung : (erg.hinweis ?? 'Auf allen Geräten'))
    setBibStunden(await ladeBibliothek())
  }
  async function oeffneBibliothek() {
    setBibStunden(await ladeBibliothek().catch(() => []))
    setBibOffen(true)
    void bibAbgleichen().catch(() => setBibStand('Keine Verbindung – Bibliothek nur auf diesem Gerät'))
  }
  async function legeStundeInBibliothek(von: number, bis: number, angaben: StundenAngaben) {
    try {
      const s = neueBibStunde({ ...angaben, format, seiten: buch.seiten.slice(von - 1, bis) })
      await legeInBibliothek(s)
      const n = s.seiten.length
      setMeldung({ text: `„${s.titel}“ (${n === 1 ? '1 Seite' : `${n} Seiten`}) liegt in der Bibliothek.` })
      void bibAbgleichen().catch(() => undefined)
    } catch (e) {
      fehlerMeldung(e)
    }
  }
  function ausBibliothekEinfuegen(s: BibStunde) {
    if (!hatPlatz()) return
    setBibOffen(false)
    fuegeStundeEin(s)
    void merkeBenutzt(s.id).catch(() => undefined)
  }
  async function bibBearbeiten(id: string, e: { titel: string; fach: string; jahrgang: string }) {
    await bearbeiteBibStunde(id, e)
    setBibStunden(await ladeBibliothek())
    void bibAbgleichen().catch(() => undefined)
  }
  async function bibLoeschen(id: string) {
    await loescheBibStunde(id)
    setBibStunden(await ladeBibliothek())
    void bibAbgleichen().catch(() => undefined)
  }
  const istStundendatei = (d: File) => d.name.toLowerCase().endsWith(STUNDE_ENDUNG)
  /** Datei aus „Stunde einspielen …“: am Inhalt erkennen (iPad und Mail ändern gern die Endung) */
  async function stundeGewaehlt(d: File) {
    if (istStundendatei(d) || istStunde(new Uint8Array(await bytesVon(d.slice(0, 16))))) return spieleStundeEin(d)
    setMeldung({ text: 'Das ist keine Lehrraum-Stunde (Dateien mit der Endung .lehrraum).', fehler: true })
  }

  /** Dateien aus Auswahl, Zwischenablage oder Hineinziehen: Bilder kommen auf die Seite, ein PDF wird zu neuen Seiten. */
  function nimmDateien(dateien: File[], ort?: Ort) {
    if (schueler) {
      // Schüler: nur Fotos und Bilder, höchstens `maxBilder` je Seite, klein gerechnet (sie gehen verschlüsselt über den Server)
      const bilder = dateien.filter(istBilddatei)
      if (!bilder.length) return setMeldung({ text: 'Hier gehen nur Fotos und Bilder.', fehler: true })
      const frei = schueler.maxBilder - seite.elemente.filter((e) => e.art === 'bild').length
      if (frei <= 0) return setMeldung({ text: `Höchstens ${schueler.maxBilder} Fotos je Seite.`, fehler: true })
      return void fuegeBilderEin(bilder.slice(0, frei), ort)
    }
    const pdf = dateien.find(istPdf)
    const bilder = dateien.filter(istBilddatei)
    const stunde = dateien.find(istStundendatei)
    const praesentation = dateien.map(praesentationsart).find((a) => a !== null)
    if (stunde) void spieleStundeEin(stunde)
    else if (pdf) void oeffnePdf(pdf)
    else if (bilder.length) void fuegeBilderEin(bilder, ort)
    else if (praesentation) setPraesentationsHinweis(praesentation) // PowerPoint & Co.: erklären, wie es als PDF geht
    else if (dateien.length) setMeldung({ text: 'Diese Datei lässt sich nicht einfügen (möglich sind Bilder, PDF und Lehrraum-Stunden).', fehler: true })
  }
  const dateien = useRef(nimmDateien)
  dateien.current = nimmDateien
  /**
   * Strg + C / X / V: Kommt danach kein Ereignis des Browsers (manche Geräte und Bildschirmtastaturen senden keins),
   * wird nach kurzer Zeit trotzdem kopiert, ausgeschnitten oder eingefügt – sonst erledigt das Ereignis es.
   */
  const ersatzGeplant = useRef<ReturnType<typeof setTimeout> | null>(null)
  const ersatzWeg = () => {
    if (ersatzGeplant.current) clearTimeout(ersatzGeplant.current)
    ersatzGeplant.current = null
  }
  // Textauswahl der Seite: nur in Eingabefeldern. Eine trotzdem entstandene Auswahl (langes Drücken mit dem
  // Handrücken) verschwindet, sobald der Stift aufsetzt – sonst blockiert sie das Schreiben am iPad.
  useEffect(() => {
    const imFeld = (ziel: EventTarget | null) => {
      const el = ziel instanceof Node ? (ziel instanceof HTMLElement ? ziel : ziel.parentElement) : null
      return !!el?.closest('input, textarea, [contenteditable="true"]')
    }
    const beginnt = (e: Event) => {
      if (!imFeld(e.target)) e.preventDefault()
    }
    const setztAuf = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || imFeld(e.target)) return
      const sel = window.getSelection()
      if (sel && !sel.isCollapsed) sel.removeAllRanges()
    }
    document.addEventListener('selectstart', beginnt)
    window.addEventListener('pointerdown', setztAuf, true)
    return () => {
      document.removeEventListener('selectstart', beginnt)
      window.removeEventListener('pointerdown', setztAuf, true)
    }
  }, [])
  // Strg + C / Strg + X: über die Ereignisse des Browsers, damit der Hinweis in die Zwischenablage des Systems kommt
  useEffect(() => {
    const kopieren = (e: ClipboardEvent) => {
      const ziel = e.target as HTMLElement | null
      if (ziel && (ziel.tagName === 'INPUT' || ziel.tagName === 'TEXTAREA' || ziel.isContentEditable)) return
      if (!tasten.current.auswahl.length) return
      ersatzWeg()
      e.preventDefault()
      e.clipboardData?.setData('text/plain', KOPIE_HINWEIS)
      if (e.type === 'cut') tasten.current.schneideAus(true)
      else tasten.current.kopiereAuswahl(true)
    }
    window.addEventListener('copy', kopieren)
    window.addEventListener('cut', kopieren)
    return () => {
      window.removeEventListener('copy', kopieren)
      window.removeEventListener('cut', kopieren)
    }
  }, [])
  useEffect(() => {
    const einfuegen = (e: ClipboardEvent) => {
      if (uebersichtOffen.current) return
      const ziel = e.target as HTMLElement | null
      if (ziel && (ziel.tagName === 'INPUT' || ziel.tagName === 'TEXTAREA')) return
      ersatzWeg()
      const gefunden = [...(e.clipboardData?.files ?? [])]
      const text = e.clipboardData?.getData?.('text/plain') || null
      e.preventDefault()
      // Text aus Word oder Excel bringt oft ein Bild der Auswahl mit – dann gilt der Text (kern/einfuegen.ts)
      const was = wasEinfuegen(gefunden.map((d) => (istPdf(d) ? 'application/pdf' : d.type)), text, true)
      if (was === 'text' && text) tasten.current.fuegeTextEin(text)
      else if (gefunden.length && was !== 'ablage') dateien.current(gefunden)
      else tasten.current.fuegeEin() // nichts von außen: die Kopie aus der Tafel einfügen
    }
    window.addEventListener('paste', einfuegen)
    return () => window.removeEventListener('paste', einfuegen)
  }, [])

  // ---------- Tastatur ----------
  const tastenWerte = { zurueck, vor, loescheAuswahl, dopple, waehleWerkzeug, waehleAlles, kopiereAuswahl, schneideAus, fuegeEin, fuegeTextEin, gruppiereOderLoese, auswahl, buehne, betreteBuehne, verlasseBuehne, verdunkelt, hinweis: praesentationsHinweis !== null, video: video !== null, schueler: !!schueler, verbinden: verbindenVon !== null }
  const tasten = useRef(tastenWerte)
  tasten.current = tastenWerte
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if (uebersichtOffen.current) return
      const ziel = e.target as HTMLElement | null
      if (ziel && (ziel.tagName === 'INPUT' || ziel.tagName === 'TEXTAREA' || ziel.tagName === 'SELECT' || ziel.isContentEditable)) return
      const t = tasten.current
      const k = e.key.toLowerCase()
      // Schwarzes/weißes Bild: jede Taste bringt das Blatt zurück (sonst tut sie nichts) – nur Umschalt & Co. allein nicht
      if (t.verdunkelt) {
        if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return
        e.preventDefault()
        setVerdunkelt(null)
        return
      }
      if (t.hinweis && e.key === 'Escape') return setPraesentationsHinweis(null)
      // Läuft ein Video, blättern Presenter-Tasten nicht weiter; Esc schließt es
      if (t.video) {
        if (e.key === 'Escape') setVideo(null)
        return
      }
      // F5 wie in PowerPoint (auch der Start-Knopf vieler Presenter): von vorn bzw. mit Umschalt ab hier präsentieren.
      // Auf der Bühne tut F5 nichts – sonst lädt der Browser neu und die Bühne wäre weg.
      if (e.key === 'F5' && !e.ctrlKey && !e.metaKey && !e.altKey && !t.schueler) {
        e.preventDefault()
        if (t.buehne) return
        if (startTaste(e.key, e.shiftKey) === 'anfang') blaettern((b) => gehe(b, 0))
        t.betreteBuehne()
        return
      }
      if (e.ctrlKey || e.metaKey) {
        if (k === 'z' && !e.shiftKey) t.zurueck()
        else if (k === 'y' || (k === 'z' && e.shiftKey)) t.vor()
        else if (k === 'd' && t.auswahl.length) t.dopple()
        else if (k === 'a') t.waehleAlles()
        else if (k === 'f' && !t.buehne && !t.schueler) setSucheOffen(true)
        else if (k === 'g' && t.auswahl.length > 1) t.gruppiereOderLoese()
        else if (k === 'v' || ((k === 'c' || k === 'x') && t.auswahl.length)) {
          // nicht verhindern: sonst käme kein Ereignis des Browsers (und kein Bild aus der Zwischenablage) mehr
          ersatzWeg()
          ersatzGeplant.current = setTimeout(() => {
            ersatzGeplant.current = null
            const jetzt = tasten.current
            if (k === 'v') jetzt.fuegeEin()
            else if (k === 'x') jetzt.schneideAus()
            else jetzt.kopiereAuswahl()
          }, 150)
          return
        } else return
        e.preventDefault()
        return
      }
      if (e.altKey) return
      if ((e.key === 'Delete' || e.key === 'Backspace') && t.auswahl.length) {
        e.preventDefault()
        t.loescheAuswahl()
      } else if (e.key === 'Escape' && t.verbinden) {
        setVerbindenVon(null)
        setMeldung(null)
      }
      else if (e.key === 'Escape' && t.auswahl.length) setAuswahl([])
      else if (t.buehne && buehnenTaste(e.key)) {
        // Bühne: Tastatur und Presenter (kern/buehne.ts)
        const a = buehnenTaste(e.key)!
        e.preventDefault()
        if (a === 'beenden') t.verlasseBuehne()
        else if (a === 'schwarz' || a === 'weiss') setVerdunkelt((v) => schalteVerdunkelt(v, a))
        else blaettern((b) => gehe(b, zielSeite(a, b.nr, b.seiten.length)))
      } else if (e.key === 'PageDown') blaettern((b) => gehe(b, b.nr + 1))
      else if (e.key === 'PageUp') blaettern((b) => gehe(b, b.nr - 1))
      else {
        const w = WERKZEUGE.find((x) => x.taste.toLowerCase() === k) ?? (k === 'e' ? WERKZEUGE.find((x) => x.wert === 'radierer') : undefined)
        if (w) t.waehleWerkzeug(w.wert)
      }
    }
    window.addEventListener('keydown', taste)
    return () => {
      window.removeEventListener('keydown', taste)
      ersatzWeg()
    }
  }, [])

  // ---------- Auswahlleiste ----------
  // Solange auf der Fläche gezogen wird (Verschieben, Drehen, Größe), steht die Leiste nicht im Weg
  const [zieht, setZieht] = useState(false)
  const inhalt = werkzeug === 'auswahl' && !zieht ? gesamtRahmen(gewaehlte) : null
  const leistenRahmen: Rechteck | null = inhalt && [
    kamera.x + inhalt[0] * kamera.zoom - AUSWAHL_RAND,
    kamera.y + inhalt[1] * kamera.zoom - AUSWAHL_RAND,
    kamera.x + inhalt[2] * kamera.zoom + AUSWAHL_RAND,
    kamera.y + inhalt[3] * kamera.zoom + AUSWAHL_RAND,
  ]
  // Ausgewählte geschlossene Formen: Fläche der Reihe nach umschalten – nur Umriss → hell → ausgefüllt → nur Umriss (alle zusammen)
  const fuellbare = gewaehlte.filter(istFuellbar)
  const alleGefuellt = fuellbare.length > 0 && fuellbare.every((f) => f.gefuellt)
  const alleHell = fuellbare.length > 0 && fuellbare.every((f) => f.hell)
  const fuelle = () => {
    const neu = fuellbare.map((f) => {
      const { gefuellt: _g, hell: _h, ...rest } = f
      return alleGefuellt ? rest : alleHell ? { ...rest, gefuellt: true as const } : { ...rest, hell: true as const }
    })
    beiErsetzen(fuellbare, neu)
  }
  // Ausgewählte Formen: Linienart der Reihe nach umschalten (durchgezogen → gestrichelt → gepunktet)
  const formen = gewaehlte.filter((e): e is Form => e.art === 'form')
  // Linienart gilt für Formen und Verbinder
  const mitLinienart = gewaehlte.filter((e): e is Form | Verbinder => e.art === 'form' || e.art === 'verbinder')
  const naechsteLinie = mitLinienart.length ? LINIENARTEN[(LINIENARTEN.indexOf(mitLinienart[0].linie ?? 'voll') + 1) % LINIENARTEN.length] : 'voll'
  const mitLinie = <T extends Form | Verbinder>(f: T): T => {
    const { linie: _weg, ...rest } = f
    return (naechsteLinie === 'voll' ? rest : { ...rest, linie: naechsteLinie }) as T
  }
  // Ausgewählte Verbinder: Spitzen der Reihe nach (am Ende → an beiden Enden → keine), Richtung, gerade oder eckig
  const verbinder = gewaehlte.filter((e): e is Verbinder => e.art === 'verbinder')
  const SPITZEN_FOLGE = ['ende', 'beide', 'keine'] as const
  const SPITZEN_TEXT = { ende: 'Spitze am Ende', beide: 'Spitzen an beiden Enden', keine: 'keine Spitzen' } as const
  const naechsteSpitzen = verbinder.length ? SPITZEN_FOLGE[(SPITZEN_FOLGE.indexOf(verbinder[0].spitzen ?? 'ende') + 1) % 3] : 'ende'
  const alleEckig = verbinder.length > 0 && verbinder.every((v) => v.eckig)
  const aendereVerbinder = (f: (v: Verbinder) => Verbinder) => beiErsetzen(verbinder, verbinder.map(f))
  const verbinderKnoepfe: Befehlsknopf[] = verbinder.length
    ? [
        {
          name: 'Spitzen',
          symbol: naechsteSpitzen === 'beide' ? 'pfeilBeide' : naechsteSpitzen === 'keine' ? 'linie' : 'pfeil',
          titel: `Spitzen ändern – als Nächstes: ${SPITZEN_TEXT[naechsteSpitzen]}`,
          tun: () =>
            aendereVerbinder((v) => {
              const { spitzen: _weg, ...rest } = v
              return naechsteSpitzen === 'ende' ? rest : { ...rest, spitzen: naechsteSpitzen }
            }),
        },
        {
          name: 'Richtung umkehren',
          symbol: 'umkehren',
          titel: 'Verbinder umdrehen – die Spitze wechselt ans andere Ende',
          tun: () => aendereVerbinder((v) => ({ ...v, von: v.nach, nach: v.von, punkte: [...v.punkte].reverse(), ...(v.biegung ? { biegung: -v.biegung } : {}) })),
        },
        {
          name: alleEckig ? 'Gerade führen' : 'Eckig führen',
          symbol: alleEckig ? 'linie' : 'eckig',
          titel: alleEckig ? 'Verbinder gerade führen (lässt sich dann biegen)' : 'Verbinder rechtwinklig um die Ecke führen',
          tun: () =>
            aendereVerbinder((v) => {
              const { eckig: _e, biegung: _b, ...rest } = v
              return alleEckig ? rest : { ...rest, eckig: true }
            }),
        },
      ]
    : []
  // Ausgewählte Pfeile: zwei Spitzen an/aus, Richtung umkehren
  const pfeile = formen.filter((f) => f.form === 'pfeil')
  const alleBeidseitig = pfeile.length > 0 && pfeile.every((f) => f.beidseitig)
  const schalteSpitzen = () =>
    beiErsetzen(
      pfeile,
      pfeile.map((f) => {
        const { beidseitig: _weg, ...rest } = f
        return alleBeidseitig ? rest : { ...rest, beidseitig: true as const }
      }),
    )
  const kehreUm = () => beiErsetzen(pfeile, pfeile.map((f) => ({ ...f, x1: f.x2, y1: f.y2, x2: f.x1, y2: f.y1 })))
  // Schrift der Auswahl eine Stufe kleiner oder größer (Text, Tabelle, Zettel, Text in Formen, Beschriftung, Titel)
  const mitText = gewaehlte.filter((e) => schriftVon(e) !== null)
  const schrift = (richtung: 1 | -1) => {
    const { vorher, nachher } = schriftStufe(mitText, richtung)
    if (vorher.length) beiErsetzen(vorher, nachher)
  }
  const jetzt = mitText.length === 1 ? ` (jetzt ${Math.round(schriftVon(mitText[0])!)})` : ''
  const schriftKnoepfe: Befehlsknopf[] = mitText.length
    ? [
        { name: 'Schrift kleiner', symbol: 'schriftKleiner', titel: `Schrift kleiner${jetzt}`, tun: () => schrift(-1) },
        { name: 'Schrift größer', symbol: 'schriftGroesser', titel: `Schrift größer${jetzt}`, tun: () => schrift(1) },
      ]
    : []
  const LINIEN_TEXT = { voll: 'durchgezogen', gestrichelt: 'gestrichelt', gepunktet: 'gepunktet' } as const
  const eineTabelle = gewaehlte.length === 1 && gewaehlte[0].art === 'tabelle' ? gewaehlte[0] : null
  /** Befehle für eine ausgewählte Tabelle; jeder ist ein Schritt im Verlauf (Zeilen und Spalten am Ende) */
  const tabellenKnoepfe = (t: Tabelle): Befehlsknopf[] => {
    const aendere = (neu: Tabelle | null) => neu && beiErsetzen([t], [neu])
    const knoepfe: (Befehlsknopf | false)[] = [
      t.zellen.length < TABELLE_MAX_ZEILEN && { name: 'Zeile hinzufügen', symbol: 'zeileDazu', titel: 'Zeile unten anfügen', tun: () => aendere(zeileDazu(t, t.zellen.length - 1)) },
      t.zellen.length > 1 && { name: 'Letzte Zeile entfernen', symbol: 'zeileWeg', titel: 'Letzte Zeile entfernen (lässt sich rückgängig machen)', tun: () => aendere(zeileWeg(t, t.zellen.length - 1)) },
      t.spalten.length < TABELLE_MAX_SPALTEN && { name: 'Spalte hinzufügen', symbol: 'spalteDazu', titel: 'Spalte rechts anfügen', tun: () => aendere(spalteDazu(t, t.spalten.length - 1)) },
      t.spalten.length > 1 && { name: 'Letzte Spalte entfernen', symbol: 'spalteWeg', titel: 'Letzte Spalte entfernen (lässt sich rückgängig machen)', tun: () => aendere(spalteWeg(t, t.spalten.length - 1)) },
      {
        name: t.kopf ? 'Kopfzeile aus' : 'Kopfzeile an',
        symbol: 'kopfzeile',
        titel: t.kopf ? 'Erste Zeile nicht mehr hervorheben' : 'Erste Zeile als Kopfzeile hervorheben (fett, hinterlegt)',
        tun: () => {
          const { kopf: _, ...ohne } = t
          aendere(t.kopf ? ohne : { ...t, kopf: true })
        },
      },
      {
        name: !t.waerme ? 'Wärmebild je Spalte' : t.waerme === 'spalten' ? 'Wärmebild je Zeile' : 'Wärmebild aus',
        symbol: 'waerme',
        titel: !t.waerme
          ? 'Wärmebild: Zahlen jeder Spalte nach Größe einfärben (klein hell, groß rot)'
          : t.waerme === 'spalten'
            ? 'Wärmebild je Zeile statt je Spalte'
            : 'Wärmebild ausschalten (eigene Zellfarben bleiben)',
        tun: () => aendere(naechstesWaermebild(t)),
      },
    ]
    return knoepfe.filter((k): k is Befehlsknopf => !!k)
  }
  // Ausrichten und Aufräumen (ab zwei Elementen bzw. Gruppen)
  const AUFRAEUMEN: { wie: Aufraeumen; name: string; symbol: Befehlsknopf['symbol']; titel: string }[] = [
    { wie: 'links', name: 'Links ausrichten', symbol: 'linksbuendig', titel: 'Linke Kanten auf eine Linie' },
    { wie: 'mitteX', name: 'Waagrecht mittig', symbol: 'mittigWaagrecht', titel: 'Mitten untereinander' },
    { wie: 'rechts', name: 'Rechts ausrichten', symbol: 'rechtsbuendig', titel: 'Rechte Kanten auf eine Linie' },
    { wie: 'oben', name: 'Oben ausrichten', symbol: 'obenbuendig', titel: 'Obere Kanten auf eine Linie' },
    { wie: 'mitteY', name: 'Senkrecht mittig', symbol: 'mittigSenkrecht', titel: 'Mitten nebeneinander' },
    { wie: 'unten', name: 'Unten ausrichten', symbol: 'untenbuendig', titel: 'Untere Kanten auf eine Linie' },
    { wie: 'verteilenX', name: 'Waagrecht verteilen', symbol: 'verteilenWaagrecht', titel: 'Gleiche Abstände von links nach rechts (ab drei)' },
    { wie: 'verteilenY', name: 'Senkrecht verteilen', symbol: 'verteilenSenkrecht', titel: 'Gleiche Abstände von oben nach unten (ab drei)' },
    { wie: 'raster', name: 'Als Raster ordnen', symbol: 'raster', titel: 'In Reihen mit gleichem Abstand ordnen' },
  ]
  const raeume = (wie: Aufraeumen) => {
    const { vorher, nachher } = raeumeAuf(gewaehlte, wie)
    if (vorher.length) beiErsetzen(vorher, nachher)
  }
  const punkteOrdnen: Befehlsknopf = {
    name: 'Nach Punkten ordnen',
    symbol: 'nachPunkten',
    titel: 'Zettel mit Punkten als Raster ordnen – die meisten Punkte oben links',
    tun: () => {
      const { vorher, nachher } = nachPunktenOrdnen(gewaehlte)
      if (vorher.length) beiErsetzen(vorher, nachher)
    },
  }
  const aufraeumKnoepfe: Befehlsknopf[] = kannAufraeumen(gewaehlte, 'links')
    ? [{
        name: 'Ausrichten',
        symbol: 'ausrichten',
        titel: 'Ausrichten, verteilen, als Raster ordnen',
        tun: () => undefined,
        unter: [
          ...AUFRAEUMEN.filter((a) => kannAufraeumen(gewaehlte, a.wie)).map((a) => ({ name: a.name, symbol: a.symbol, titel: a.titel, tun: () => raeume(a.wie) })),
          ...(kannNachPunktenOrdnen(gewaehlte) ? [punkteOrdnen] : []),
        ],
      }]
    : []
  const punkteWegKnoepfe: Befehlsknopf[] = gewaehlte.some((e) => e.art === 'zettel' && e.punkte !== undefined)
    ? [{
        name: 'Punkte entfernen',
        symbol: 'punkteWeg',
        titel: 'Die Punkte der Abstimmung von den Zetteln nehmen',
        tun: () => {
          const { vorher, nachher } = ohnePunkte(gewaehlte)
          if (vorher.length) beiErsetzen(vorher, nachher)
        },
      }]
    : []
  const sperrKnopf: Befehlsknopf = {
    name: 'Sperren',
    symbol: 'schloss',
    titel: 'Sperren – lässt sich dann nicht mehr auswählen, verschieben oder radieren (Entsperren: lange drücken oder Rechtsklick)',
    tun: () => {
      const { vorher, nachher } = sperre(seite.elemente, auswahl, true)
      if (vorher.length) beiErsetzen(vorher, nachher)
      setAuswahl([])
      setMeldung({ text: 'Gesperrt. Entsperren: lange drücken oder rechts klicken.' })
    },
  }
  // Knopf „T“: Text, Titel oder Beschriftung des einen ausgewählten Elements schreiben (statt Doppeltippen)
  const einzeln = gewaehlte.length === 1 ? gewaehlte[0] : null
  const beschreibbar = einzeln && !einzeln.gesperrt && (einzeln.art === 'text' || einzeln.art === 'zettel' || einzeln.art === 'abschnitt' || einzeln.art === 'verbinder' || (einzeln.art === 'form' && kannText(einzeln))) ? einzeln : null
  const textKnoepfe: Befehlsknopf[] = beschreibbar
    ? [{
        name: beschreibbar.art === 'abschnitt' ? 'Titel bearbeiten' : beschreibbar.art === 'verbinder' ? 'Beschriftung bearbeiten' : 'Text bearbeiten',
        symbol: 'text',
        titel: beschreibbar.art === 'abschnitt' ? 'Titel des Abschnitts schreiben oder ändern' : beschreibbar.art === 'verbinder' ? 'Beschriftung des Verbinders schreiben oder ändern' : 'Text schreiben oder ändern (geht auch mit Doppeltippen)',
        tun: () => setBearbeiten((b) => ({ id: beschreibbar.id, n: (b?.n ?? 0) + 1 })),
      }]
    : []
  const startKnoepfe: Befehlsknopf[] = knopfAllein && !schueler
    ? [{ name: 'Starten', symbol: 'praesentieren', titel: knopfAllein.ziel === 'video' ? 'Video abspielen – groß über der Tafel; geht auch mit einem Tipp auf den Knopf (ohne Auswahlwerkzeug)' : knopfAllein.ziel === 'zettel' ? 'Zettel sammeln – startet „Mitmachen“ mit der Frage des Knopfs; geht auch mit einem Tipp auf den Knopf (ohne Auswahlwerkzeug)' : knopfAllein.ziel === 'lernangebot' ? 'Lernangebot öffnen – am Beamer, bei laufendem Mitmachen auch auf den Schülergeräten; geht auch mit einem Tipp auf den Knopf (ohne Auswahlwerkzeug)' : `${zielName(knopfAllein.ziel)} starten – geht auch mit einem Tipp auf den Knopf (ohne Auswahlwerkzeug)`, tun: () => void starteKnopf(knopfAllein) },
        ...(knopfAllein.ziel === 'lernangebot' && istOrdner(knopfAllein.zielId)
          ? [{ name: 'QR-Code', symbol: 'qr' as const, titel: 'QR-Code des Lernangebots zeigen – die Schüler öffnen es damit auf dem eigenen Gerät', tun: () => setQrKnopf(knopfAllein) }]
          : [])]
    : []
  // Ein Knoten einer Mindmap: Unterpunkt, daneben, zu-/aufklappen, ordnen
  const mmKnoten = einzeln && einzeln.art === 'form' && !einzeln.gesperrt ? mindmapVon(seite.elemente, einzeln.id) : null
  const mindmapKnoepfe: Befehlsknopf[] = mmKnoten && einzeln
    ? (() => {
        const amKern = einzeln.id === mmKnoten.kern.id
        const hatKinder = (baumAb(seite.elemente, mmKnoten.kern).kinder.get(einzeln.id) ?? []).length > 0
        const zu = einzeln.art === 'form' && einzeln.zu === true
        const k: Befehlsknopf[] = [
          { name: amKern ? '+ Ast' : '+ Unterpunkt', text: amKern ? 'Ast' : 'Unterpunkt', symbol: 'unterpunkt', titel: amKern ? 'Neuer Ast am Thema (beim Schreiben: Tab)' : 'Neuer Unterpunkt (beim Schreiben: Tab)', tun: () => mindmapDazu(einzeln.id, 'kind') },
        ]
        if (!amKern) k.push({ name: '+ Daneben', text: 'Daneben', symbol: 'daneben', titel: 'Neuer Punkt daneben (beim Schreiben: Eingabe)', tun: () => mindmapDazu(einzeln.id, 'daneben') })
        if (hatKinder) k.push({ name: zu ? 'Aufklappen' : 'Zuklappen', symbol: zu ? 'aufklappen' : 'zuklappen', titel: zu ? 'Unterpunkte wieder zeigen' : 'Unterpunkte verbergen (zum schrittweisen Aufdecken)', tun: () => mindmapKlapp(einzeln.id) })
        k.push({
          name: 'Mindmap ordnen',
          symbol: 'ordnen',
          titel: 'Mindmap neu ordnen (von Hand verschobene Punkte kommen an ihren Platz)',
          tun: () => {
            const b = mindmapOrdnen(seite.elemente, einzeln.id)
            if (b) fuehreAus(b)
          },
        })
        return k
      })()
    : []
  const conceptMap = einzeln && !mmKnoten ? conceptVon(seite.elemente, einzeln.id) : null
  const conceptKnoepfe: Befehlsknopf[] = conceptMap && einzeln
    ? [
        ...(istBegriff(seite.elemente, einzeln.id) && !einzeln.gesperrt
          ? [{ name: 'Verbinden', text: 'Verbinden', symbol: 'verbinden' as const, titel: 'Pfeil zu einem anderen Begriff: danach den Zielbegriff antippen (Esc bricht ab)', tun: () => {
              setVerbindenVon(einzeln.id)
              setMeldung({ text: 'Jetzt den Begriff antippen, zu dem der Pfeil zeigen soll. Tipp daneben oder Esc bricht ab.' })
            } }]
          : []),
        {
          name: 'Aufräumen',
          symbol: 'ordnen' as const,
          titel: 'Verbundene Begriffe übersichtlich anordnen – die Pfeile bleiben, der Begriffspool bleibt liegen',
          tun: () => {
            const b = aufraeumenBefehl(seite.elemente, einzeln.id)
            if (b) fuehreAus(b)
            else setMeldung({ text: 'Zum Aufräumen braucht es mindestens zwei verbundene Begriffe.' })
          },
        },
      ]
    : []
  const auswahlKnoepfe: Befehlsknopf[] = [
    ...mindmapKnoepfe,
    ...conceptKnoepfe,
    ...startKnoepfe,
    ...textKnoepfe,
    { name: 'Kopieren', symbol: 'kopieren', titel: 'Kopieren – einfügen lässt es sich auch in einer anderen Tafel (Strg + C)', tun: () => kopiereAuswahl() },
    { name: 'Ausschneiden', symbol: 'ausschneiden', titel: 'Ausschneiden (Strg + X)', tun: () => schneideAus() },
    { name: 'Auswahl duplizieren', symbol: 'duplizieren', titel: 'Duplizieren (Strg + D)', tun: dopple },
    ...(gewaehlte.length > 1
      ? [
          eineGruppe
            ? { name: 'Gruppe lösen', symbol: 'loesen' as const, titel: 'Gruppe lösen (Strg + G)', tun: gruppiereOderLoese }
            : { name: 'Gruppieren', symbol: 'gruppieren' as const, titel: 'Gruppieren – Antippen wählt dann alles zusammen (Strg + G)', tun: gruppiereOderLoese },
        ]
      : []),
    { name: 'Ganz nach vorne', symbol: 'ganzVorne', titel: 'Ganz nach vorne – liegt über allem anderen', tun: () => ordne('vorne') },
    { name: 'Ganz nach hinten', symbol: 'ganzHinten', titel: 'Ganz nach hinten – liegt unter allem anderen', tun: () => ordne('hinten') },
    ...(gewaehlte.length === 1 && gewaehlte[0].art === 'bild' && !schueler
      ? [
          {
            name: 'Als Hintergrund',
            symbol: 'hintergrund' as const,
            titel: 'Als Hintergrund festlegen – liegt dann fest unter allem (lässt sich rückgängig machen)',
            tun: () => {
              fuehreAus(alsHintergrundBefehl(seite, gewaehlte[0] as Bild, format))
              setAuswahl([])
            },
          },
        ]
      : []),
    ...(fuellbare.length
      ? [
          alleGefuellt
            ? { name: 'Nur Umriss', symbol: 'rechteck' as const, titel: 'Füllung entfernen – nur der Umriss bleibt', tun: fuelle }
            : alleHell
              ? { name: 'Ausfüllen', symbol: 'fuellen' as const, titel: 'Innen kräftig mit der Farbe ausfüllen', tun: fuelle }
              : { name: 'Hell füllen', symbol: 'flaecheHell' as const, titel: 'Innen hell in einem Ton der Farbe füllen – Text bleibt lesbar', tun: fuelle },
        ]
      : []),
    ...(mitLinienart.length
      ? [
          {
            name: 'Linienart',
            symbol: naechsteLinie === 'voll' ? ('linie' as const) : naechsteLinie === 'gestrichelt' ? ('linieGestrichelt' as const) : ('liniePunkte' as const),
            titel: `Linienart ändern – als Nächstes ${LINIEN_TEXT[naechsteLinie]}`,
            tun: () => beiErsetzen(mitLinienart, mitLinienart.map(mitLinie)),
          },
        ]
      : []),
    ...(pfeile.length
      ? [
          alleBeidseitig
            ? { name: 'Eine Spitze', symbol: 'pfeil' as const, titel: 'Nur am Ende eine Spitze', tun: schalteSpitzen }
            : { name: 'Zwei Spitzen', symbol: 'pfeilBeide' as const, titel: 'Pfeil in beide Richtungen', tun: schalteSpitzen },
          { name: 'Richtung umkehren', symbol: 'umkehren' as const, titel: 'Pfeil umdrehen – die Spitze wechselt ans andere Ende', tun: kehreUm },
        ]
      : []),
    ...schriftKnoepfe,
    ...verbinderKnoepfe,
    ...(eineTabelle ? tabellenKnoepfe(eineTabelle) : []),
    ...aufraeumKnoepfe,
    ...punkteWegKnoepfe,
    ...(schueler ? [] : [sperrKnopf]),
    { name: 'Löschen', symbol: 'leeren', titel: 'Löschen (Entf)', tun: loescheAuswahl },
  ]

  /** Gemeinsame Werte der linken Leiste und der Kapsel */
  const leistenWerte = {
    werkzeug,
    farbe,
    staerke,
    radierer,
    beiRadierer: setRadierer,
    auswahlArt,
    beiAuswahlArt: setAuswahlArt,
    formwahl,
    beiFormwahl: setFormwahl,
    eigeneFarben,
    beiEigeneFarbe: waehleEigeneFarbe,
    leer: frei(seite.elemente).length === 0,
    gewaehlt: auswahl.length,
    beiWerkzeug: waehleWerkzeug,
    beiFarbe: waehleFarbe,
    beiStaerke: waehleStaerke,
    beiLeeren: () => entferne(frei(seite.elemente).map((e) => e.id)), // Gesperrtes bleibt
    kannEinfuegen: ablage !== null,
    beiEinfuegen: () => fuegeEin(),
    beiLoeschen: loescheAuswahl,
    beiBild: () => bildWahl.current?.click(),
    instrumente: instrumente.map((i) => i.art),
    beiInstrument: schalteInstrument,
    geometrie,
    beiGeometrie: schalteGeometrie,
  }

  const zoomen = (faktor: number) => setKamera((k) => zoomeUm(k, (mass.b || window.innerWidth) / 2, (mass.h || window.innerHeight) / 2, faktor))
  const ansichtZurueck = () => (blatt ? mass.b > 0 && mass.h > 0 && fahreZu(eingepasst(blatt, mass.b, mass.h)) : fahreZu({ x: 0, y: 0, zoom: 1 }))

  if (fehlt) {
    return (
      <main className="hinweisseite">
        <h1>Diese Klasse gibt es auf diesem Gerät nicht</h1>
        <p>Klassen und ihre Tafeln kommen auf dieses Gerät, sobald du angemeldet bist und das Notenbuch-Passwort eingegeben hast (unter „Meine Klassen“).</p>
        <p>
          <a className="f-knopf haupt" href="#/klassen">
            Zu meinen Klassen
          </a>{' '}
          <a className="f-knopf" href="#/tafel">
            Freie Tafel öffnen
          </a>
        </p>
      </main>
    )
  }

  return (
    <div className={buehne ? 'tafel buehne' : 'tafel'}>
      {buehne ? (
        <header className="tafel-kopf buehne-kopf">
          <div className="buehne-schild" role="status">
            <span className="buehne-punkt" aria-hidden="true" />
            <strong>Präsentieren</strong>
            <span>
              Seite {buch.nr + 1} von {buch.seiten.length}
            </span>
            <button type="button" className="buehne-ende" aria-label="Präsentieren beenden" title="Präsentieren beenden (Esc)" onClick={verlasseBuehne}>
              Beenden
            </button>
          </div>
        </header>
      ) : (
      <header className={schueler ? 'tafel-kopf schueler-kopf' : 'tafel-kopf lehrkraft-kopf'}>
        <div className="kopf-seite links">
          <div className="zoom" role="group" aria-label="Navigation">
            <button type="button" className="kopf-knopf" aria-label={leistenZu.links ? 'Linke Werkzeugleiste einblenden' : 'Linke Werkzeugleiste einklappen'} aria-pressed={!leistenZu.links} title={leistenZu.links ? 'Werkzeugleiste links einblenden' : 'Werkzeugleiste links einklappen – mehr Platz zum Schreiben'} onClick={() => schalteLeiste('links')}>
              <Symbol name="leisteLinks" />
            </button>
            {!schueler && (
              <a className="kopf-knopf" href="/" aria-label="Zur Startseite Lehrraum" title="Zur Startseite">
                <Symbol name="haus" />
              </a>
            )}
            {!gast && (
              <a className="kopf-knopf" href="#/klassen" aria-label="Meine Klassen" title="Meine Klassen">
                <Symbol name="klassen" />
              </a>
            )}
            <span className="kopf-trenner" aria-hidden="true" />
            <button type="button" className="kopf-knopf" disabled={verlauf.zurueck.length === 0 && seitenSchritte.current.zurueck.length === 0} aria-label="Rückgängig" title="Rückgängig (Strg + Z)" onClick={zurueck}>
              <Symbol name="zurueck" />
            </button>
            <button type="button" className="kopf-knopf" disabled={verlauf.vor.length === 0 && seitenSchritte.current.vor.length === 0} aria-label="Wiederholen" title="Wiederholen (Strg + Y)" onClick={vor}>
              <Symbol name="vor" />
            </button>
            {!schueler && (
              <>
                <span className="kopf-trenner" aria-hidden="true" />
                <Suche seiten={buch.seiten} offen={sucheOffen} beiOeffnen={setSucheOffen} beiSprung={springeZu} />
              </>
            )}
          </div>
        </div>
        <div className="kopf-titel">
          <h1>{kopf?.titel ?? 'Tafel'}</h1>
          <p
            className={'speicherstand ' + (meldung ? (meldung.fehler ? 'fehler' : 'hinweis') : speicher)}
            role="status"
            title={!meldung && speicher === 'gespeichert' && abgleich === 'fehler' ? abgleichFehler : undefined}
          >
            {meldung?.text ?? (schueler ? schueler.speicherText : gast ? 'Gast – wird nicht gespeichert' : speicher === 'gespeichert' ? ABGLEICHTEXT[abgleich] : SPEICHERTEXT[speicher])}
          </p>
        </div>
        <div className="kopf-seite rechts">
          {schueler?.kopfzeile}
          <input
            ref={dateiWahl}
            type="file"
            accept={schueler ? 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml' : 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml,application/pdf,.pdf,.lehrraum,' + PRAESENTATION_ENDUNGEN.join(',')}
            hidden
            aria-label={schueler ? 'Foto oder Bild wählen' : 'Bild oder PDF wählen'}
            onChange={(e) => {
              nimmDateien([...(e.target.files ?? [])], dateiOrt.current ?? undefined)
              dateiOrt.current = null
              e.target.value = ''
            }}
          />
          <input ref={bildWahl} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" multiple hidden aria-label="Bilddatei wählen" onChange={(e) => { nimmDateien([...(e.target.files ?? [])]); e.target.value = '' }} />
          {!schueler && (
            <>
              <Dateiwahl
                beschaeftigt={!!meldung?.laeuft}
                teilbar={teilbar}
                beiOeffnen={() => pdfWahl.current?.click()}
                beiSpeichern={() => void alsPdf(false)}
                beiTeilen={() => void alsPdf(true)}
                beiBibliothek={() => void oeffneBibliothek()}
                beiStundeSpeichern={() => setStundeOffen(true)}
                beiStundeEinspielen={() => stundeWahl.current?.click()}
              />
              {/* ohne accept: am iPad wären Dateien mit unbekannter Endung (.lehrraum) sonst nicht wählbar */}
              <input ref={stundeWahl} type="file" hidden aria-label="Stunde wählen" onChange={(e) => { const d = e.target.files?.[0]; if (d) void stundeGewaehlt(d); e.target.value = '' }} />
              <input ref={pdfWahl} type="file" accept={'application/pdf,.pdf,' + PRAESENTATION_ENDUNGEN.join(',')} hidden aria-label="PDF-Datei wählen" onChange={(e) => { nimmDateien([...(e.target.files ?? [])]); e.target.value = '' }} />
              <input
                ref={hintergrundBildWahl}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                hidden
                aria-label="Bild für den Hintergrund wählen"
                onChange={(e) => {
                  const datei = e.target.files?.[0]
                  if (datei) void setzeBildHintergrund(datei, hintergrundFuerAlle.current)
                  e.target.value = ''
                }}
              />
              <Formatwahl format={format} ueberstand={ueberstand} beiFormat={setFormat} beiEinpassen={inhaltEinpassen} />
            </>
          )}
          <Zoomwahl zoom={kamera.zoom} blatt={!!blatt} beiZoom={zoomen} beiZurueck={ansichtZurueck} />
          {!schueler && (
            <button type="button" className="kopf-knopf" aria-label="Präsentieren" title="Präsentieren: dunkle Bühne, großes Blatt, nur Stift, Radierer und Laser (Esc beendet)" onClick={betreteBuehne}>
              <Symbol name="praesentieren" />
            </button>
          )}
          {!schueler && <Unterrichtwahl klassenName={klasse ? klassenName(klasse) : undefined} klasseId={startKlasse} beiAufTafel={legeStartknopf} knopf={knopfAllein} />}
          {!schueler && klasseId && klasse && (
            <button type="button" className="kopf-knopf" aria-label="Jahresplan" aria-pressed={zeitstrahlOffen} title={zeitstrahlOffen ? 'Zeitstrahl der Jahresplanung ausblenden' : 'Zeitstrahl der Jahresplanung einblenden: wo die Klasse gerade steht'} onClick={schalteZeitstrahl}>
              <Symbol name="zeitstrahl" />
            </button>
          )}
          {!schueler && klasseId && klasse && (
            <button type="button" className="kopf-haupt" aria-label="Mitmachen freigeben" title="Die Klasse schreibt auf eigenen Seiten mit: QR-Code zeigen, Seiten ansehen und übernehmen" onClick={() => setFreigabeOffen(true)}>
              <Symbol name="mitmachen" />
              <span>Mitmachen</span>
            </button>
          )}
          {!schueler && (
            <button type="button" className="kopf-knopf" aria-label={leistenZu.rechts ? 'Rechte Werkzeugleiste einblenden' : 'Rechte Werkzeugleiste einklappen'} aria-pressed={!leistenZu.rechts} title={leistenZu.rechts ? 'Werkzeugleiste rechts einblenden' : 'Werkzeugleiste rechts einklappen – mehr Platz zum Schreiben'} onClick={() => schalteLeiste('rechts')}>
              <Symbol name="leisteRechts" />
            </button>
          )}
        </div>
      </header>
      )}
      {!schueler && !buehne && klasseId && klasse && zeitstrahlOffen && <Zeitstrahl klasse={klasse} beiStunde={ausBibliothekEinfuegen} />}
      <div className={'tafel-mitte' + (format === 'unendlich' ? ' unendlich' : '') + (leistenZu.links ? ' links-zu' : '') + (leistenZu.rechts ? ' rechts-zu' : '')}>
        <Werkzeugleiste {...leistenWerte} buehne={buehne} beiBuehneEnde={verlasseBuehne} beiZurueck={zurueck} kannZurueck={verlauf.zurueck.length > 0 || seitenSchritte.current.zurueck.length > 0} />
        <div className="tafel-spalte">
          <Kontextkapsel {...leistenWerte} buehne={buehne} geometrie={buehne ? false : leistenWerte.geometrie} ohneBearbeiten={!schueler || buehne} />
          <div
            className={blatt ? 'tafel-flaeche mit-blatt' : 'tafel-flaeche'}
            ref={flaeche}
            onPointerDown={(e) => {
              const aufFlaeche = !!(e.target as HTMLElement).closest('[data-testid="zeichenflaeche"]')
              if (aufFlaeche) setZieht(true)
              tippBeginn(e, aufFlaeche)
            }}
            onPointerUp={(e) => {
              setZieht(false)
              tippEnde(e)
            }}
            onPointerCancel={(e) => {
              setZieht(false)
              tippWeg(e.pointerId)
            }}
            onDragOver={(e) => e.dataTransfer.types.includes('Files') && e.preventDefault()}
            onDrop={(e) => {
              if (!e.dataTransfer.files.length) return
              e.preventDefault()
              nimmDateien([...e.dataTransfer.files])
            }}
          >
            <Zeichenflaeche
              key={seite.id}
              elemente={sichtbareElemente}
              hintergrund={seite.hintergrund}
              muster={seite.muster}
              kamera={kamera}
              werkzeug={werkzeug}
              farbe={farbe}
              staerke={staerke}
              radierer={radierer}
              auswahlArt={auswahlArt}
              formwahl={formwahl}
              auswahl={auswahl}
              beiHinzu={beiHinzu}
              beiRadieren={entferne}
              beiBefehl={fuehreAus}
              beiErsetzen={beiErsetzen}
              beiHinweis={(text) => setMeldung({ text, fehler: true })}
              beiAuswahl={setAuswahl}
              beiKamera={setKameraRoh}
              blatt={blatt}
              begrenze={begrenze}
              dehne={dehne}
              fahrtZiel={fahrtZiel}
              instrumente={instrumente}
              kontext={buehne || schueler?.gesperrt ? undefined : { punkte: kontextPunkte, tabelle: !schueler }}
              bearbeiten={bearbeiten ?? undefined}
              klassenNamen={!schueler && klasseId ? klasse?.schueler : undefined}
              beiStart={schueler ? undefined : (k) => void starteKnopf(k)}
              mindmap={mindmapAnbindung}
              concept={conceptAnbindung}
            />
            {instrumente.length > 0 && <Instrumente liste={instrumente} kamera={kamera} beiAendern={aendereInstrument} />}
            {suchRing && suchZiel && <div key={suchZiel.n} className="such-ring" style={suchRing} aria-hidden="true" />}
            {leistenRahmen && !verbindenVon && <Auswahlleiste rahmen={leistenRahmen} knoepfe={auswahlKnoepfe} plus={gewaehlte.length === 1 && zeigtPlus(gewaehlte[0])} />}
            {abdeckung && <AbdeckEbene key={seite.id} wert={abdeckung} beiAendern={(a) => setAbdeckungen((alle) => setzeAbdeckung(alle, seite.id, a))} beiSchliessen={() => setAbdeckungen((alle) => setzeAbdeckung(alle, seite.id, null))} />}
            {scheinwerfer && <ScheinwerferEbene wert={scheinwerfer} beiAendern={setScheinwerfer} beiSchliessen={() => setScheinwerfer(null)} />}
            {!schueler && <Fensterebene fenster={fenster} beiAendern={setFenster} schueler={klasseId ? (klasse?.schueler ?? []) : null} beiText={schreibeText} />}
            {pruefen && <Pruefansicht elemente={seite.elemente.length} />}
            {schuelerStand && !schueler?.gesperrt && (
              <p className={'concept-stand' + (schuelerStand.fertig ? ' fertig' : '')} role="status">
                {schuelerStand.text}
              </p>
            )}
            {schueler?.gesperrt && (
              <div className="schueler-gesperrt" role="alert">
                <p>{schueler.gesperrtText ?? 'Die Zeit ist um.'}</p>
              </div>
            )}
            {video && !schueler && <Videospieler knopf={video} beiSchliessen={() => setVideo(null)} />}
            {qrKnopf && !schueler && <Qrkarte titel={qrKnopf.titel || zielName(qrKnopf.ziel)} adresse={lernangebotLink(qrKnopf.zielId, window.location.origin)} beiSchliessen={() => setQrKnopf(null)} />}
            {praesentationsHinweis && (
              <div className="praesentation-hinweis" role="dialog" aria-modal="false" aria-labelledby="praesentation-titel">
                <h2 id="praesentation-titel">{PRAESENTATION_NAME[praesentationsHinweis]}-Datei als PDF öffnen</h2>
                <p>Präsentationsdateien lassen sich in der Tafel nicht direkt öffnen. Als PDF wird jede Folie eine Seite zum Beschriften – und mit „Präsentieren“ zeigst du sie Folie für Folie.</p>
                <ol>
                  {alsPdfSchritte(praesentationsHinweis).map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
                <p className="praesentation-klein">Animationen, Übergänge und Videos gehen dabei verloren.</p>
                <div className="praesentation-knoepfe">
                  <button type="button" className="f-knopf" onClick={() => setPraesentationsHinweis(null)}>
                    Schließen
                  </button>
                  <button
                    type="button"
                    className="f-knopf haupt"
                    onClick={() => {
                      setPraesentationsHinweis(null)
                      pdfWahl.current?.click()
                    }}
                  >
                    PDF wählen
                  </button>
                </div>
              </div>
            )}
          </div>
          {buehne && verdunkelt && (
            <div
              className={'buehne-dunkel ' + verdunkelt}
              role="button"
              tabIndex={-1}
              aria-label="Zurück zum Blatt"
              title="Antippen oder eine Taste drücken: zurück zum Blatt"
              onPointerDown={(e) => {
                e.preventDefault()
                setVerdunkelt(null)
              }}
            />
          )}
          {buehne && (
            <nav className="buehne-seiten" aria-label="Seiten">
              <button type="button" className="s-knopf" disabled={buch.nr === 0} aria-label="Vorige Seite" onClick={() => blaettern((b) => gehe(b, b.nr - 1))}>
                <Symbol name="links" />
              </button>
              <span className="buehne-nr">
                {buch.nr + 1} / {buch.seiten.length}
              </span>
              <button type="button" className="s-knopf" disabled={buch.nr === buch.seiten.length - 1} aria-label="Nächste Seite" onClick={() => blaettern((b) => gehe(b, b.nr + 1))}>
                <Symbol name="rechts" />
              </button>
              <span className="kopf-trenner" aria-hidden="true" />
              <button type="button" className="s-knopf" aria-label="Bild schwarz" title="Bild schwarz (B) – antippen oder Taste drücken bringt das Blatt zurück" onClick={() => setVerdunkelt('schwarz')}>
                <Symbol name="leinwand" />
              </button>
              <button type="button" className="s-knopf" aria-label="Bild weiß" title="Bild weiß (W) – antippen oder Taste drücken bringt das Blatt zurück" onClick={() => setVerdunkelt('weiss')}>
                <Symbol name="leinwand" voll />
              </button>
            </nav>
          )}
          {!schueler && !buehne && (
          <Seitenleiste
            seiten={buch.seiten}
            format={format}
            nr={buch.nr}
            anzahl={buch.seiten.length}
            beschrieben={seite.elemente.length > 0 || seite.hintergrund !== undefined}
            beiGehe={(nr) => blaettern((b) => gehe(b, nr))}
            weiterMitNeu={format !== 'unendlich'}
            beiNeu={() => neueSeiteAnlegen()}
            beiDoppelt={() => blaettern(seiteDoppelt)}
            beiSchieben={(r) => blaettern((b) => seiteSchieben(b, r))}
            beiLoeschen={() => blaettern(seiteWeg)}
            pdfAnzahl={pdfSeiten(buch).length}
            beiPdfLoeschen={() => blaettern(pdfWeg)}
            hintergrund={!!seite.hintergrund}
            beiDrehen={(r) => fuehreAus(drehBefehl(seite, r))}
            beiHintergrundWeg={() => fuehreAus(hintergrundWegBefehl(seite))}
            beiUebersicht={() => {
              setAuswahl([])
              setUebersicht(true)
            }}
            bearbeiten={<Bearbeiten {...leistenWerte} knopf="s-knopf" />}
          />
          )}
        </div>
        {!schueler && !buehne && (
        <Schnellleiste
          fenster={fenster}
          beiAendern={setFenster}
          klasse={!!klasseId}
          zeigen={{
            abdecken: abdeckung !== null,
            scheinwerfer: scheinwerfer !== null,
            beiAbdecken: () => setAbdeckungen((alle) => schalteAbdeckung(alle, seite.id)),
            beiScheinwerfer: () => setScheinwerfer((s) => (s ? null : SCHEINWERFER_START)),
          }}
          vorne={
            <>
            <Hintergrundwahl
              format={format}
              muster={seite.muster}
              hintergrund={!!seite.hintergrund}
              beiMuster={setzeMuster}
              beiBild={(alleSeiten) => {
                hintergrundFuerAlle.current = alleSeiten
                hintergrundBildWahl.current?.click()
              }}
              klasse={klasse ? { name: klasse.bezeichnung, gemerkt: vorlageGemerkt } : undefined}
              beiVorlage={merkeVorlage}
              ohneMusterExport={ohneMusterExport}
              beiOhneMusterExport={setOhneMusterExport}
            />
            <Mapwahl beiMindmap={legeMindmap} beiConceptMap={legeConceptMap} />
            </>
          }
        />
        )}
      </div>
      {freigabeOffen && klasse && (
        <Freigabefenster
          klasse={klasse}
          seite={fuerSchueler(seite, format)}
          seiten={seitenFuerFreigabe}
          format={format}
          beiUebernehmen={uebernimmSeiten}
          beiZettel={legeZettel}
          abstimmung={optionenAus(seite.elemente, auswahl)}
          beiPunkte={schreibePunkte}
          gelegteOptionen={gelegteOptionen}
          auftrag={zettelauftrag}
          beiKnopf={legeZettelKnopf}
          beiSchliessen={() => {
            setFreigabeOffen(false)
            setZettelauftrag(null)
          }}
        />
      )}
      {bibOffen && !schueler && (
        <Bibliotheksfeld
          stunden={bibStunden}
          stand={bibStand}
          fach={bibVorschlag.fach}
          jahrgang={bibVorschlag.jahrgang}
          beiEinfuegen={ausBibliothekEinfuegen}
          beiBearbeiten={(id, e) => void bibBearbeiten(id, e)}
          beiLoeschen={(id) => void bibLoeschen(id)}
          beiSchliessen={() => setBibOffen(false)}
        />
      )}
      {stundeOffen && !schueler && (
        <Stundenfeld
          seiten={buch.seiten}
          format={format}
          titel={kopf?.titel ?? 'Stunde'}
          namen={klasseId ? klasse?.schueler : undefined}
          fach={bibVorschlag.fach}
          jahrgang={bibVorschlag.jahrgang}
          teilbar={teilbarStunde}
          beiSpeichern={(von, bis, angaben, ziel) => void speichereStunde(von, bis, angaben, ziel)}
          beiSchliessen={() => setStundeOffen(false)}
        />
      )}
      {uebersicht && !schueler && (
        <Seitenuebersicht
          seiten={buch.seiten}
          nr={buch.nr}
          format={format}
          beiGehe={(nr) => {
            blaettern((b) => gehe(b, nr))
            setUebersicht(false)
          }}
          beiVerschieben={(von, nach) => blaettern((b) => seiteVerschieben(b, von, nach))}
          beiReihenfolge={(ids) => blaettern((b) => inReihenfolge(b, ids))}
          beiDoppelt={(nr) => blaettern((b) => seiteDoppeltBei(b, nr))}
          beiLoeschen={(nr) => blaettern((b) => seiteWegBei(b, nr))}
          beiNeu={() => neueSeiteAnlegen(true)}
          beiSchliessen={() => setUebersicht(false)}
        />
      )}
    </div>
  )
}
