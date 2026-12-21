// Mitmachen freigeben (Lehrkraft, Tafel einer Klasse): QR-Code für die Schüler zeigen, Zeit steuern, die Seiten der
// Schüler ansehen, ausgewählte auf die Klassentafel kopieren, den Rest löschen (SPEC-schuelerseiten.md, Etappe 4).
// Namen und Zeichnungen werden nur auf diesem Gerät entschlüsselt; der Server sieht nur Platzkennungen.
import { useEffect, useMemo, useRef, useState } from 'react'
import { DAUERN, MAX_GAESTE, MAX_VORLAGE_BILDER, beendet, loeschzeit, platzZeilen, restSekunden, seitenFuerKlassentafel, verlaengert, type AbgabeStandZeile } from '../kern/sitzung.ts'
import { klassenName, type Klasse } from '../kern/klassen.ts'
import { hellerTon } from '../kern/bloecke.ts'
import { MAX_FRAGE, ZETTEL_ANZAHLEN, ZETTEL_VORGABE, neuesSammeln, zettelAus, zettelSchluessel, type Sammeln } from '../kern/sammeln.ts'
import type { Zettel } from '../kern/modell.ts'
import { MAX_OPTIONEN, PUNKTE_ANZAHLEN, PUNKTE_VORGABE, neuesAbstimmen, rangliste, stimmenAus, vergeben, zaehle, type Option } from '../kern/abstimmen.ts'
import { benutzteDateien, type Format, type Seite } from '../kern/modell.ts'
import { MAX_SEITEN_JE_GRUPPE, START_GRUPPEN, fuerAlle, istFuerAlle, nachGruppen, neueGruppen, neueVerteilung, seitenBereich, type Gruppe, type Zuteilung } from '../kern/verteilen.ts'
import { Verteilenwahl, verteilenProblem } from './Verteilenwahl.tsx'
import { Materialwahl } from './Materialwahl.tsx'
import { Klassenfunkwahl } from './Klassenfunkwahl.tsx'
import { Quizzowahl } from './Quizzowahl.tsx'
import { pruefePin } from '../kern/klassenfunk.ts'
import { pruefeMaterial, stufeAusKlasse, type Material } from '../kern/material.ts'
import { qrPfad } from '../kern/qrcode.ts'
import { aendereEnde, aktualisiereAbgaben, beendeUndLoesche, freigabeAdresse, gemerkteGelegte, ladeFreigabe, merkeGelegte, starteFreigabe, wechsleZumAbstimmen, type AbgabeCache, type Freigabe } from '../speicher/freigabe.ts'
import { fehlerText, gibPlatzFrei, istAngemeldet, mitmachenStand, serverVorhanden, setzeKlassenfunk, setzeMaterial, setzePause, setzeQuizzo } from '../speicher/server.ts'
import { conceptStand, istConcept, standKurz } from '../kern/conceptmap.ts'
import { Symbol } from '../ui/Symbol.tsx'
import { Vorschau } from '../tafel/Seitenuebersicht.tsx'
import './schueler.css'

const ABRUF_MS = 5000
const STATUS_TEXT = { frei: 'noch nicht dabei', angemeldet: 'angemeldet', schreibt: 'schreibt gerade', 'hat-geschrieben': 'hat geschrieben' } as const

/** Filter der Übersicht: alle, wer noch nichts geschickt hat, wer Hilfe braucht, wer fertig ist */
type Filter = 'alle' | 'leer' | 'hilfe' | 'fertig'
const FILTER: { wert: Filter; text: string }[] = [
  { wert: 'alle', text: 'Alle' },
  { wert: 'hilfe', text: 'Hilfe' },
  { wert: 'fertig', text: 'Fertig' },
  { wert: 'leer', text: 'Noch nichts' },
]

/** Fehlt Migration 022 auf dem Server, sagt die Meldung das statt einer Datenbank-Meldung */
const pausenFehler = (e: unknown) => {
  const t = fehlerText(e)
  return /lr_sitzung_pause|function|Funktion|schema cache/i.test(t) ? 'Dafür fehlt auf dem Server noch Migration 022 (Pause und Stand). Bitte im SQL-Editor von Supabase ausführen.' : t
}

/** Fehlt Migration 024 auf dem Server, sagt die Meldung das */
const quizzoFehler = (e: unknown) => {
  const t = fehlerText(e)
  return /lr_sitzung_quizzo|function|Funktion|schema cache/i.test(t) ? 'Dafür fehlt auf dem Server noch Migration 024 (Quizzo über Mitmachen). Bitte im SQL-Editor von Supabase ausführen.' : t
}

/** Fehlt Migration 023 auf dem Server, sagt die Meldung das */
const materialFehler = (e: unknown) => {
  const t = fehlerText(e)
  return /lr_sitzung_material|lr_sitzung_klassenfunk|function|Funktion|schema cache/i.test(t) ? 'Dafür fehlt auf dem Server noch Migration 023 (Material und Klassenfunk). Bitte im SQL-Editor von Supabase ausführen.' : t
}

/** Fehlt Migration 026 auf dem Server, sagt die Meldung das */
const datenFehler = (e: unknown) => {
  const t = fehlerText(e)
  return /lr_sitzung_daten|function|Funktion|schema cache/i.test(t) ? 'Dafür fehlt auf dem Server noch Migration 026 (Abstimmen im Anschluss). Bitte im SQL-Editor von Supabase ausführen.' : t
}

type Phase = 'laedt' | 'ohne-server' | 'abgemeldet' | 'neu' | 'laeuft'

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

type Props = {
  klasse: Klasse
  /** Die gezeigte Seite der Tafel – auf Wunsch das Aufgabenblatt für die Schüler */
  seite: Seite
  /** Alle Seiten der Tafel als Aufgabenblatt (für „Seiten verteilen“) und das Format der Tafel (für die Vorschau) */
  seiten?: Seite[]
  format?: Format
  /** Ausgewählte Schülerseiten (schon mit Beschriftung) – die Tafel hängt sie an */
  beiUebernehmen: (seiten: Seite[]) => void
  /** Eingeschickte Zettel auf die Tafel legen (Raster in einem Abschnitt, rücknehmbar) */
  beiZettel?: (eingang: { vorname: string; zettel: Zettel[] }[], sammeln: Sammeln) => Zettel[] | void
  /**
   * „Jetzt abstimmen“ (SPEC-sammeln-dann-abstimmen): was von den in dieser Freigabe gelegten Zetteln (Kennungen an der
   * Tafel) noch auf der Tafel liegt, mit jetzigem Text – dazu eben gelegte. Fehlt: kein „Jetzt abstimmen“.
   */
  gelegteOptionen?: (ids: string[], dazu: Zettel[]) => Option[]
  /** Zettel für eine Abstimmung: die ausgewählten (auch in ausgewählten Abschnitten), sonst alle der Seite */
  abstimmung?: { optionen: Option[]; titel: string }
  /** Punkte an die Zettel der gezeigten Seite schreiben (auf Wunsch danach nach Punkten ordnen); Anzahl der gefundenen Zettel */
  beiPunkte?: (summen: Map<string, number>, ordnen: boolean) => number
  beiSchliessen: () => void
  /**
   * Auftrag eines Start-Knopfs „Zettel sammeln“ (SPEC-mitmachen-knoepfe, Etappe M1): läuft noch nichts, startet das Fenster
   * sofort mit diesen Einstellungen; läuft schon ein Mitmachen, bleibt es und es gibt nur einen Hinweis. Ein neues Objekt
   * (neuer Tipp) wird wieder ausgeführt.
   */
  auftrag?: Zettelauftrag | null
  /** „Zettel sammeln“ für später vorbereiten: Frage, Zettel je Schüler und Namen als Knopf auf die Tafel legen (fehlt: kein Knopf) */
  beiKnopf?: (z: Zettelauftrag) => void
  /** Abstand der Abrufe in Millisekunden (nur für Tests anders) */
  abrufMs?: number
}

/** Was ein Knopf „Zettel sammeln“ dem Fenster mitgibt */
export type Zettelauftrag = { frage: string; anzahl: number; namen: boolean; /** danach abstimmen mit so vielen Punkten je Schüler (vorbereitet am Knopf) */ abstimmen?: number }

/** Restzeit für sich, damit nicht die ganze Übersicht jede Sekunde neu gezeichnet wird */
function Restzeit({ ende }: { ende: string }) {
  const [rest, setRest] = useState(() => restSekunden({ beginn: '', ende }, new Date()))
  useEffect(() => {
    setRest(restSekunden({ beginn: '', ende }, new Date()))
    const uhr = window.setInterval(() => setRest(restSekunden({ beginn: '', ende }, new Date())), 1000)
    return () => window.clearInterval(uhr)
  }, [ende])
  return rest > 0 ? <strong className="fg-rest">noch {mmss(rest)}</strong> : <strong className="fg-rest aus">Zeit ist um</strong>
}

export function Freigabefenster({ klasse, seite, seiten = [], format = 'a4-quer', beiUebernehmen, beiZettel, abstimmung, beiPunkte, gelegteOptionen, beiSchliessen, auftrag, beiKnopf, abrufMs = ABRUF_MS }: Props) {
  const [phase, setPhase] = useState<Phase>('laedt')
  const [f, setF] = useState<Freigabe | null>(null)
  const [fehler, setFehler] = useState('')
  const [meldung, setMeldung] = useState('')
  const [arbeitet, setArbeitet] = useState(false)
  // Einstellungen für eine neue Freigabe
  const [minuten, setMinuten] = useState<number>(20)
  // Liegt eine Concept Map auf der gezeigten Seite, ist sie gemeint: dann gleich als Aufgabenblatt (sonst leeres Blatt)
  const mitMap = seite.elemente.some(istConcept)
  const [mitVorlage, setMitVorlage] = useState(mitMap)
  // Aufgabenblatt mit mehreren Seiten: von–bis (Zählung ab 1; null = die gezeigte Seite)
  const [von, setVon] = useState<number | null>(null)
  const [bis, setBis] = useState<number | null>(null)
  const [gaeste, setGaeste] = useState(2)
  // Zettel sammeln (statt Seite bearbeiten)
  const [art, setArt] = useState<'seite' | 'zettel' | 'abstimmen' | 'verteilen'>('seite')
  // Seiten an Gruppen verteilen: Zuteilung und Gruppen (Plätze hier noch als Schüler-Kennungen)
  const [zuteilung, setZuteilung] = useState<Zuteilung>('lehrkraft')
  const [gruppen, setGruppen] = useState<Gruppe[]>([])
  const [frage, setFrage] = useState('')
  const [punkte, setPunkte] = useState<number>(PUNKTE_VORGABE)
  const [anzahl, setAnzahl] = useState<number>(ZETTEL_VORGABE)
  const [namen, setNamen] = useState(false)
  /** schon auf die Tafel gelegte Zettel (Platz, Kennung, Text) – nur neue kommen beim nächsten Mal dazu */
  const [gelegt, setGelegt] = useState<Set<string>>(new Set())
  /** Kennungen der Zettel, die dieses Sammeln auf die Tafel gelegt hat (für „Jetzt abstimmen“) */
  const [tafelIds, setTafelIds] = useState<string[]>([])
  /** Punkte je Schüler für „Jetzt abstimmen“ (vorbelegt vom Knopf) */
  const [danachPunkte, setDanachPunkte] = useState<number>(PUNKTE_VORGABE)
  /** am vorbereiteten Knopf: danach abstimmen */
  const [knopfAbstimmen, setKnopfAbstimmen] = useState(false)
  // laufende Freigabe
  const [staende, setStaende] = useState<AbgabeStandZeile[]>([])
  const cache = useRef<AbgabeCache>(new Map())
  const [gewaehlt, setGewaehlt] = useState<Set<string>>(new Set())
  const [gross, setGross] = useState<string | null>(null)
  const [loeschFrage, setLoeschFrage] = useState(false)
  /** Platz, der wieder frei werden soll (Gerät gewechselt) */
  const [freiWahl, setFreiWahl] = useState('')
  /** Filter der Übersicht (nur Seiten) */
  const [filter, setFilter] = useState<Filter>('alle')
  /** „Alle Augen nach vorn“ – Schülergeräte zeigen dann nur diesen Hinweis */
  const [pause, setPauseZustand] = useState(false)
  /** eigene Fehlermeldung der Pause (die allgemeine löscht der nächste Abruf gleich wieder) */
  const [pauseFehler, setPauseFehler] = useState('')
  /** Freigegebenes Material (Migration 023) und eigene Fehlermeldung */
  const [material, setMaterial] = useState<Material[]>([])
  const [materialMeldung, setMaterialMeldung] = useState('')
  /** PIN eines aus der Tafel gestarteten Klassenfunks an dieser Freigabe (Migration 023) */
  const [funkPin, setFunkPin] = useState<string | null>(null)
  /** Spiel-PIN eines aus der Tafel gestarteten Quiz an dieser Freigabe (Migration 024) */
  const [quizPin, setQuizPin] = useState<string | null>(null)

  // Beim Öffnen: Server da? angemeldet? läuft schon eine Freigabe dieser Klasse?
  useEffect(() => {
    let weg = false
    void (async () => {
      try {
        if (!serverVorhanden()) return setPhase('ohne-server')
        if (!(await istAngemeldet())) return setPhase('abgemeldet')
        const alt = await ladeFreigabe(klasse.id)
        if (weg) return
        setF(alt)
        setPhase(alt ? 'laeuft' : 'neu')
      } catch (e) {
        if (!weg) {
          setFehler(fehlerText(e))
          setPhase('neu')
        }
      }
    })()
    return () => {
      weg = true
    }
  }, [klasse.id])

  // Gelegte Zettel dieser Freigabe: beim Öffnen vom Gerät holen, damit nichts doppelt auf die Tafel kommt
  const code = f?.code
  useEffect(() => {
    if (!code) return
    const g = gemerkteGelegte(code)
    setGelegt(new Set(g.schluessel))
    setTafelIds(g.tafel)
  }, [code])
  const merkeAuchGelegt = (schluessel: string[], tafel: string[]) => {
    const neuS = new Set([...gelegt, ...schluessel])
    const neuT = [...tafelIds, ...tafel.filter((id) => !tafelIds.includes(id))]
    setGelegt(neuS)
    setTafelIds(neuT)
    if (f) merkeGelegte(f.code, { schluessel: [...neuS], tafel: neuT })
    return neuT
  }

  // Pause einer laufenden Freigabe übernehmen (nach dem Neuladen); ohne Migration 022 gilt: keine Pause
  useEffect(() => {
    if (phase !== 'laeuft' || !f) return
    let weg = false
    mitmachenStand(f.code).then(
      (st) => {
        if (weg) return
        setPauseZustand(st.pause)
        setMaterial(pruefeMaterial(st.material))
        setFunkPin(pruefePin(st.klassenfunk))
        setQuizPin(pruefePin(st.quizzo))
      },
      () => undefined,
    )
    return () => {
      weg = true
    }
  }, [phase, f])

  // Abrufen: alle paar Sekunden, solange das Fenster offen und sichtbar ist
  useEffect(() => {
    if (phase !== 'laeuft' || !f) return
    let weg = false
    let laeuft = false
    const holen = async () => {
      if (laeuft || document.visibilityState === 'hidden') return
      laeuft = true
      try {
        const s = await aktualisiereAbgaben(f, cache.current)
        if (!weg) {
          setStaende(s)
          setFehler('')
        }
      } catch (e) {
        if (!weg) setFehler(fehlerText(e))
      } finally {
        laeuft = false
      }
    }
    void holen()
    const uhr = window.setInterval(() => void holen(), abrufMs)
    return () => {
      weg = true
      window.clearInterval(uhr)
    }
  }, [phase, f, abrufMs])

  // Escape schließt (erst die große Ansicht)
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (gross) setGross(null)
      else beiSchliessen()
    }
    window.addEventListener('keydown', taste)
    return () => window.removeEventListener('keydown', taste)
  }, [gross, beiSchliessen])

  // Auftrag eines Zettel-Knopfs: einmal je Tipp ausführen, sobald feststeht, ob schon etwas läuft
  const erledigt = useRef<Zettelauftrag | null>(null)
  useEffect(() => {
    if (!auftrag || erledigt.current === auftrag || arbeitet) return
    if (auftrag.abstimmen) setDanachPunkte(auftrag.abstimmen)
    if (phase === 'laeuft') {
      erledigt.current = auftrag
      setMeldung('Mitmachen ist schon offen. Zum Zettel sammeln erst übernehmen, was du brauchst, dann „Fertig – Rest löschen“ – und den Knopf noch einmal antippen.')
      return
    }
    if (phase !== 'neu') return
    erledigt.current = auftrag
    if (!klasse.schueler.length) return
    setArt('zettel')
    setFrage(auftrag.frage)
    setAnzahl(auftrag.anzahl)
    setNamen(auftrag.namen)
    setMeldung('')
    void los(auftrag)
    // `los` liest nur den Zustand, der hier ersetzt wird
  }, [auftrag, phase, arbeitet, klasse.schueler.length]) // eslint-disable-line react-hooks/exhaustive-deps

  const adresse = f ? freigabeAdresse(f) : ''
  const qr = useMemo(() => {
    if (!adresse) return null
    try {
      return qrPfad(adresse)
    } catch {
      return null
    }
  }, [adresse])

  const verteilenFehler = art === 'verteilen' ? verteilenProblem(seiten, gruppen) : ''
  // „Seite bearbeiten“ mit Aufgabenblatt: die gezeigte Seite oder Seiten von–bis (alle Schüler bekommen dieselben)
  const gezeigt = Math.max(1, seiten.findIndex((x) => x.id === seite.id) + 1)
  const [vonNr, bisNr] = [von ?? gezeigt, bis ?? gezeigt]
  const bereich = seiten.length ? seitenBereich(seiten, vonNr, bisNr) : [seite]
  const bereichBilder = benutzteDateien(bereich).size
  const bereichFehler = art === 'seite' && mitVorlage && bereich.length > 1 && bereichBilder > MAX_VORLAGE_BILDER ? `Die gewählten Seiten haben ${bereichBilder} Bilder und PDF-Seiten, höchstens ${MAX_VORLAGE_BILDER} gehen mit. Wähle weniger Seiten.` : ''
  const hatBilder = bereich.some((x) => x.hintergrund !== undefined || x.elemente.some((e) => e.art === 'bild'))

  /** Startet die Freigabe mit den Einstellungen des Fensters – oder sofort mit denen eines Zettel-Knopfs */
  async function los(knopf?: Zettelauftrag) {
    setArbeitet(true)
    setFehler('')
    try {
      cache.current = new Map()
      setStaende([])
      setGewaehlt(new Set())
      setGelegt(new Set())
      const sammeln = knopf ? neuesSammeln(knopf.frage, knopf.anzahl, knopf.namen) : art === 'zettel' ? neuesSammeln(frage, anzahl, namen) : undefined
      const abstimmen = art === 'abstimmen' && abstimmung ? neuesAbstimmen(frage, punkte, abstimmung.optionen) : undefined
      if (!knopf && art === 'abstimmen' && !abstimmen?.optionen.length) throw new Error('Es gibt keine Zettel zum Abstimmen.')
      // mehrere Seiten für alle: dieselbe Technik wie „Seiten verteilen“, nur mit einer Gruppe
      const mehrere = !knopf && art === 'seite' && mitVorlage && bereich.length > 1
      if (mehrere && bereichFehler) throw new Error(bereichFehler)
      const verteilen = art === 'verteilen' ? neueVerteilung(zuteilung, seiten, gruppen) : mehrere ? fuerAlle(bereich) : undefined
      if (!knopf && art === 'verteilen' && !verteilen) throw new Error(verteilenProblem(seiten, gruppen) || 'Keine Gruppe hat eine Seite.')
      const vorlage = !knopf && art === 'seite' && mitVorlage && !mehrere ? (bereich[0] ?? seite) : undefined
      setF(await starteFreigabe(klasse.id, klassenName(klasse), klasse.schueler, minuten, vorlage, gaeste, sammeln, knopf ? undefined : abstimmen, knopf ? undefined : (verteilen ?? undefined)))
      setPhase('laeuft')
    } catch (e) {
      setFehler(fehlerText(e))
    } finally {
      setArbeitet(false)
    }
  }

  async function aendereZeit(neu: (z: { beginn: string; ende: string }) => { beginn: string; ende: string }) {
    if (!f) return
    setArbeitet(true)
    try {
      const z = neu({ beginn: f.beginn, ende: f.ende })
      await aendereEnde(f, z.ende)
      setF({ ...f, ende: z.ende })
      setFehler('')
    } catch (e) {
      setFehler(fehlerText(e))
    } finally {
      setArbeitet(false)
    }
  }

  /** Gibt einen belegten Namen wieder frei (Gerät gewechselt): Die Seite bleibt, das neue Gerät tippt den Namen an
   *  und schreibt darauf weiter; das alte Gerät kann ab jetzt nichts mehr senden. */
  async function gibFrei() {
    if (!f || !freiWahl) return
    const platz = freiWahl
    const name = zeilen.find((z) => z.platz === platz)?.name ?? 'Der Name'
    setArbeitet(true)
    try {
      await gibPlatzFrei(f.code, platz)
      setStaende((alt) => alt.map((s) => (s.platz === platz ? { ...s, belegt: false } : s)))
      setFreiWahl('')
      setFehler('')
      setMeldung(`„${name}“ ist wieder frei. Auf dem neuen Gerät den Namen antippen – die Seite ist noch da.`)
    } catch (e) {
      setFehler(fehlerText(e))
    } finally {
      setArbeitet(false)
    }
  }

  async function schaltePause(neu: boolean) {
    if (!f) return
    setArbeitet(true)
    try {
      await setzePause(f.code, neu)
      setPauseZustand(neu)
      setPauseFehler('')
      setMeldung(neu ? 'Alle Schülergeräte zeigen „Alle Augen nach vorn“ (nach höchstens 5 Sekunden).' : 'Die Schüler können weiterschreiben.')
    } catch (e) {
      setPauseFehler(pausenFehler(e))
    } finally {
      setArbeitet(false)
    }
  }

  async function aendereMaterial(neu: Material[]) {
    if (!f) return
    setArbeitet(true)
    try {
      await setzeMaterial(f.code, neu)
      setMaterial(neu)
      setMaterialMeldung('')
      setMeldung(neu.length > material.length ? 'Freigegeben – die Schüler sehen es nach höchstens 5 Sekunden unter „Material“.' : 'Zurückgenommen.')
    } catch (e) {
      setMaterialMeldung(materialFehler(e))
    } finally {
      setArbeitet(false)
    }
  }

  /** PIN setzen oder entfernen; wirft weiter, damit das Klassenfunk-Feld den Fehler zeigt */
  async function aendereFunk(pin: string | null) {
    if (!f) return
    try {
      await setzeKlassenfunk(f.code, pin)
    } catch (e) {
      throw new Error(materialFehler(e))
    }
    setFunkPin(pin)
    setMeldung(pin ? `Klassenfunk läuft (PIN ${pin}) – die Schüler sehen nach höchstens 5 Sekunden „Zum Klassenfunk“.` : 'Der Klassenfunk ist für die Schüler ausgeblendet.')
  }

  /** Spiel-PIN setzen oder entfernen; wirft weiter, damit das Quizzo-Feld den Fehler zeigt */
  async function aendereQuiz(pin: string | null) {
    if (!f) return
    try {
      await setzeQuizzo(f.code, pin)
    } catch (e) {
      throw new Error(quizzoFehler(e))
    }
    setQuizPin(pin)
    setMeldung(pin ? `Quiz läuft (PIN ${pin}) – die Schüler sehen nach höchstens 5 Sekunden „Zum Quizzo“.` : 'Das Quiz ist für die Schüler ausgeblendet.')
  }

  async function allesLoeschen() {
    if (!f) return
    setArbeitet(true)
    try {
      await beendeUndLoesche(klasse.id, f)
      cache.current = new Map()
      setF(null)
      setStaende([])
      setGewaehlt(new Set())
      setLoeschFrage(false)
      setMeldung('Alles gelöscht.')
      setPhase('neu')
    } catch (e) {
      setFehler(fehlerText(e))
    } finally {
      setArbeitet(false)
    }
  }

  const uebernehme = () => {
    if (!f) return
    // bei verteilten Seiten alle Seiten des Schülers (Beschriftung mit Gruppe und Seitennummer)
    const gruppenName = (id?: string) => f.daten.verteilen?.gruppen.find((g) => g.id === id)?.name
    const gewaehlteSeiten = zeilen
      .filter((z) => gewaehlt.has(z.platz) && cache.current.has(z.platz))
      .flatMap((z) => {
        const e = cache.current.get(z.platz)!
        const g = istFuerAlle(f.daten.verteilen) ? undefined : gruppenName(e.gruppe)
        const liste = e.seiten ?? [e.seite]
        const nr = (i: number) => (liste.length > 1 ? `, S. ${i + 1}` : '')
        return liste.map((seite, i) => ({ name: g ? `${z.name} – ${g}${nr(i)}` : `${z.name}${nr(i)}`, seite }))
      })
    if (!gewaehlteSeiten.length) return
    beiUebernehmen(seitenFuerKlassentafel(gewaehlteSeiten, new Date()))
    setGewaehlt(new Set())
    setMeldung(`${gewaehlteSeiten.length === 1 ? '1 Seite' : `${gewaehlteSeiten.length} Seiten`} auf die Klassentafel kopiert.`)
  }

  const zeilen = f ? platzZeilen(f.daten.plaetze, staende, new Date()) : []
  // Gast-Plätze, die niemand benutzt, bleiben unsichtbar
  const sichtbar = zeilen.filter((z) => !z.gast || z.status !== 'frei')
  const belegte = sichtbar.filter((z) => z.status !== 'frei')
  const dabei = belegte.length
  const mitSeite = zeilen.filter((z) => cache.current.has(z.platz))
  const wechsle = (platz: string) =>
    setGewaehlt((alt) => {
      const neu = new Set(alt)
      if (neu.has(platz)) neu.delete(platz)
      else neu.add(platz)
      return neu
    })
  const grossZeile = gross ? zeilen.find((z) => z.platz === gross) : undefined
  const grossSeite = gross ? cache.current.get(gross)?.seite : undefined
  const offen = f ? restSekunden({ beginn: '', ende: f.ende }, new Date()) > 0 : false
  // Zettel sammeln: die Zettel je Platz (nur Text, höchstens die erlaubte Zahl)
  const sammeln = f?.daten.sammeln
  const eingang = sammeln && f
    ? sichtbar.flatMap((z) => {
        const e = cache.current.get(z.platz)
        const p = f.daten.plaetze.find((x) => x.platz === z.platz)
        const zettel = e ? zettelAus(e.seite, sammeln.max) : []
        return zettel.length && p ? [{ platz: z.platz, name: z.name, vorname: p.gast ? z.name : p.vorname, zettel }] : []
      })
    : []
  const alleZettel = eingang.reduce((n, x) => n + x.zettel.length, 0)
  const neueZettel = eingang.map((x) => ({ ...x, zettel: x.zettel.filter((z) => !gelegt.has(zettelSchluessel(x.platz, z))) })).filter((x) => x.zettel.length)
  const anzahlNeu = neueZettel.reduce((n, x) => n + x.zettel.length, 0)
  /** Legt die neuen Zettel auf die Tafel; die gelegten Zettel der Tafel (leer, wenn nichts neu war) */
  const legeNeue = (): Zettel[] => {
    if (!sammeln || !beiZettel || !anzahlNeu) return []
    const tafel = beiZettel(neueZettel.map(({ vorname, zettel }) => ({ vorname, zettel })), sammeln) || []
    merkeAuchGelegt(neueZettel.flatMap((x) => x.zettel.map((z) => zettelSchluessel(x.platz, z))), tafel.map((z) => z.id))
    return tafel
  }
  const legeAufTafel = () => {
    if (!sammeln || !beiZettel || !anzahlNeu) return
    legeNeue()
    setMeldung(`${anzahlNeu === 1 ? '1 Zettel' : `${anzahlNeu} Zettel`} auf die Tafel gelegt${sammeln.namen ? ' (mit Vornamen)' : ' (ohne Namen)'}.`)
  }
  // „Jetzt abstimmen“: erst die restlichen Zettel legen, dann dieselbe Freigabe zum Abstimmen über genau diese Zettel
  const kannAbstimmen = !!sammeln && offen && !!beiZettel && !!gelegteOptionen && (anzahlNeu > 0 || gelegteOptionen(tafelIds, []).length > 0)
  const jetztAbstimmen = async () => {
    if (!f || !sammeln || !gelegteOptionen || arbeitet) return
    setArbeitet(true)
    setMeldung('')
    try {
      const dazu = legeNeue()
      const optionen = gelegteOptionen(tafelIds, dazu)
      if (!optionen.length) throw new Error('Auf der Tafel liegen keine Zettel aus diesem Sammeln mehr.')
      const ohne = optionen.length >= MAX_OPTIONEN && tafelIds.length + dazu.length > MAX_OPTIONEN
      setF(await wechsleZumAbstimmen(f, neuesAbstimmen(sammeln.frage, danachPunkte, optionen)))
      setMeldung(`Jetzt wird abgestimmt – die Schüler sehen es in wenigen Sekunden.${ohne ? ` Zur Wahl stehen die ersten ${MAX_OPTIONEN} Zettel.` : ''}`)
    } catch (e) {
      setMeldung(datenFehler(e))
    } finally {
      setArbeitet(false)
    }
  }
  // Abstimmen: nur Summen, nie wer wofür (die einzelnen Abgaben bleiben im Speicher dieses Fensters)
  const abstimmen = f?.daten.abstimmen
  const stimmen = abstimmen ? sichtbar.map((z) => cache.current.get(z.platz)).filter((e) => !!e).map((e) => stimmenAus(e.seite, abstimmen)).filter((v) => vergeben(v) > 0) : []
  const summen = abstimmen ? zaehle(stimmen, abstimmen) : new Map<string, number>()
  const ergebnis = abstimmen ? rangliste(abstimmen, summen) : []
  const hoechste = Math.max(1, ...ergebnis.map((o) => o.punkte))
  const vergebenGesamt = ergebnis.reduce((n, o) => n + o.punkte, 0)
  const schreibePunkte = (ordnen: boolean) => {
    if (!abstimmen || !beiPunkte) return
    const n = beiPunkte(summen, ordnen)
    setMeldung(n ? `Punkte stehen an ${n === 1 ? '1 Zettel' : `${n} Zetteln`}${ordnen ? ', nach Punkten geordnet' : ''}.` : 'Die Zettel der Abstimmung liegen nicht auf der gezeigten Seite. Schließe das Fenster, wechsle zur Seite mit den Zetteln und öffne „Mitmachen“ wieder.')
  }

  // Seiten an Gruppen verteilt: Übersicht nach Gruppen, je Schüler alle Seiten klein
  // bekommen alle dieselben Seiten (eine Gruppe), gibt es keine Gruppen in der Übersicht
  const verteilt = istFuerAlle(f?.daten.verteilen) ? undefined : f?.daten.verteilen
  const verteiltNr = new Map((verteilt?.seiten ?? []).map((x, i) => [x.id, i]))
  const gewaehlteGruppen = new Map<string, string>()
  for (const [platz, e] of cache.current) if (e.gruppe) gewaehlteGruppen.set(platz, e.gruppe)
  const passt = (z: (typeof sichtbar)[number]) => {
    const e = cache.current.get(z.platz)
    return filter === 'alle' || (filter === 'leer' ? !e : e?.meldung === filter)
  }
  const anzahlIm = (w: Filter) => (w === 'alle' ? sichtbar.length : sichtbar.filter((z) => (w === 'leer' ? !cache.current.has(z.platz) : cache.current.get(z.platz)?.meldung === w)).length)
  const gefiltert = sichtbar.filter(passt)
  const kachel = (z: (typeof sichtbar)[number]) => {
    const e = cache.current.get(z.platz)
    const liste = e ? (e.seiten ?? [e.seite]) : []
    const m = e?.meldung
    // Concept Map: verbundene Begriffe und Pfeile ohne Wort, über alle Seiten des Schülers (SPEC-maps K3)
    const staende = liste.map((x) => conceptStand(x.elemente)).filter((x) => x !== null)
    const karte = staende.length ? standKurz(staende.reduce((a, b) => ({ begriffe: a.begriffe + b.begriffe, ohnePfeil: a.ohnePfeil + b.ohnePfeil, pfeile: a.pfeile + b.pfeile, ohneWort: a.ohneWort + b.ohneWort }))) : null
    return (
      <li key={z.platz} className={'fg-kachel ' + z.status + (m ? ` meldung-${m}` : '')}>
        <label className="fg-wahl">
          <input type="checkbox" disabled={!e} checked={gewaehlt.has(z.platz)} onChange={() => wechsle(z.platz)} aria-label={`${z.name} auswählen`} />
          <span>
            <strong>{z.name}</strong>
            <small className="schueler-vergeben">{STATUS_TEXT[z.status]}</small>
            {karte && <small className="fg-concept">{karte}</small>}
            {m && (
              <span className={'fg-meldung ' + m}>
                <Symbol name={m === 'hilfe' ? 'hand' : 'haken'} />
                {m === 'hilfe' ? 'braucht Hilfe' : 'fertig'}
              </span>
            )}
          </span>
        </label>
        {e ? (
          <button type="button" className={liste.length > 1 ? 'fg-bild mehrere' : 'fg-bild'} aria-label={liste.length > 1 ? `${liste.length} Seiten von ${z.name} groß ansehen` : `Seite von ${z.name} groß ansehen`} onClick={() => setGross(z.platz)}>
            {liste.map((x) => (
              <Vorschau key={x.id} seite={x} format="a4-quer" breite={liste.length > 1 ? 124 : 260} />
            ))}
          </button>
        ) : (
          <div className="fg-leer">noch nichts</div>
        )}
      </li>
    )
  }

  return (
    <div className="freigabe" role="dialog" aria-label="Mitmachen freigeben">
      <header className="fg-kopf">
        <h1>Mitmachen · {klassenName(klasse)}</h1>
        <button type="button" className="f-knopf" onClick={beiSchliessen}>
          Schließen
        </button>
      </header>

      {fehler && (
        <p className="schueler-hinweis" role="alert">
          {fehler}
        </p>
      )}
      {meldung && <p role="status">{meldung}</p>}

      {phase === 'laedt' && <p>Einen Moment …</p>}
      {phase === 'ohne-server' && <p>Der Server ist noch nicht eingerichtet. Mitmachen braucht eine Verbindung.</p>}
      {phase === 'abgemeldet' && (
        <p>
          Zum Freigeben musst du angemeldet sein. <a href="#/klassen">Zu „Meine Klassen“</a> – dort kannst du dich anmelden.
        </p>
      )}

      {phase === 'neu' && (
        <section className="fg-neu">
          {klasse.schueler.length === 0 ? (
            <p>Diese Klasse hat noch keine Namen. Trage sie unter „Meine Klassen“ ein oder hole sie aus dem Notenbuch.</p>
          ) : (
            <>
              <h2>Was sollen die Schüler tun?</h2>
              <div className="fg-dauern" role="group" aria-label="Art">
                <button type="button" className="f-knopf" aria-pressed={art === 'seite'} onClick={() => setArt('seite')}>
                  Seite bearbeiten
                </button>
                <button type="button" className="f-knopf" aria-pressed={art === 'zettel'} onClick={() => setArt('zettel')}>
                  Zettel sammeln
                </button>
                <button
                  type="button"
                  className="f-knopf"
                  aria-pressed={art === 'abstimmen'}
                  onClick={() => {
                    if (art !== 'abstimmen' && !frage.trim() && abstimmung?.titel) setFrage(abstimmung.titel)
                    setArt('abstimmen')
                  }}
                >
                  Abstimmen
                </button>
                <button
                  type="button"
                  className="f-knopf"
                  aria-pressed={art === 'verteilen'}
                  disabled={!seiten.length}
                  onClick={() => {
                    if (!gruppen.length) setGruppen(neueGruppen(Math.min(START_GRUPPEN, Math.max(2, seiten.length)), seiten.map((x) => x.id)))
                    setArt('verteilen')
                  }}
                >
                  Seiten verteilen
                </button>
              </div>
              {art === 'abstimmen' ? (
                <>
                  <p>Die Schüler scannen einen QR-Code, wählen ihren Namen und verteilen Punkte auf Zettel deiner Tafel – auch mehrere auf denselben. Du siehst nur die Summen, nie wer wofür gestimmt hat.</p>
                  {abstimmung?.optionen.length ? (
                    <>
                      <p className="klein">
                        {abstimmung.optionen.length === 1 ? '1 Zettel steht' : `${abstimmung.optionen.length} Zettel stehen`} zur Wahl: die ausgewählten Zettel und Abschnitte, ohne Auswahl alle Zettel der Seite.
                      </p>
                      <ul className="fg-zettel">
                        {abstimmung.optionen.map((o) => (
                          <li key={o.id} style={{ background: hellerTon(o.farbe) }}>
                            {o.text}
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className="schueler-hinweis">Auf dieser Seite gibt es keine Zettel mit Text. Lege erst Zettel an (oder sammle sie mit „Zettel sammeln“) und wähle sie oder ihren Abschnitt aus.</p>
                  )}
                  <label className="fg-feld">
                    <span>Frage</span>
                    <input type="text" value={frage} maxLength={MAX_FRAGE} placeholder="z. B. Welche Idee wollen wir zuerst ausprobieren?" onChange={(e) => setFrage(e.target.value)} />
                  </label>
                  <h2>Punkte je Schüler</h2>
                  <div className="fg-dauern" role="group" aria-label="Punkte je Schüler">
                    {PUNKTE_ANZAHLEN.map((n) => (
                      <button key={n} type="button" className="f-knopf" aria-pressed={punkte === n} onClick={() => setPunkte(n)}>
                        {n === 1 ? '1 Punkt' : `${n} Punkte`}
                      </button>
                    ))}
                  </div>
                </>
              ) : art === 'verteilen' ? (
                <Verteilenwahl seiten={seiten} format={format} schueler={klasse.schueler} zuteilung={zuteilung} gruppen={gruppen} beiZuteilung={setZuteilung} beiGruppen={setGruppen} />
              ) : art === 'seite' ? (
                <p>Die Schüler scannen einen QR-Code, wählen ihren Namen und schreiben auf einer eigenen Seite. Du siehst alle Seiten und kannst die besten auf die Tafel der Klasse kopieren. Alles andere wird gelöscht.</p>
              ) : (
                <>
                  <p>Die Schüler scannen einen QR-Code, wählen ihren Namen und schicken kurze Zettel zu deiner Frage ein. Du legst sie mit einem Knopf als Raster auf die Tafel und sortierst sie dort.</p>
                  <label className="fg-feld">
                    <span>Frage</span>
                    <input type="text" value={frage} maxLength={MAX_FRAGE} placeholder="z. B. Was braucht eine Pflanze zum Wachsen?" onChange={(e) => setFrage(e.target.value)} />
                  </label>
                  <h2>Zettel je Schüler</h2>
                  <div className="fg-dauern" role="group" aria-label="Zettel je Schüler">
                    {ZETTEL_ANZAHLEN.map((n) => (
                      <button key={n} type="button" className="f-knopf" aria-pressed={anzahl === n} onClick={() => setAnzahl(n)}>
                        {n === 1 ? '1 Zettel' : `bis zu ${n}`}
                      </button>
                    ))}
                  </div>
                  <h2>Namen an der Tafel</h2>
                  <div className="fg-dauern" role="group" aria-label="Namen an der Tafel">
                    <button type="button" className="f-knopf" aria-pressed={!namen} onClick={() => setNamen(false)}>
                      Ohne Namen
                    </button>
                    <button type="button" className="f-knopf" aria-pressed={namen} onClick={() => setNamen(true)}>
                      Mit Vornamen
                    </button>
                  </div>
                  <p className="klein">{namen ? 'Auf jedem Zettel steht an der Tafel unten klein der Vorname.' : 'An der Tafel steht kein Name auf den Zetteln. Hier im Fenster siehst nur du, von wem ein Zettel ist.'}</p>
                  {beiKnopf && (
                    <div className="fg-vorbereiten">
                      <h2>Für später vorbereiten</h2>
                      <p className="klein">Legt Frage, Zettel je Schüler und Namen als Knopf auf die Seite. Im Unterricht startet ein Tipp darauf dieses Sammeln sofort.</p>
                      <label className="fg-wahl">
                        <input type="checkbox" checked={knopfAbstimmen} onChange={(e) => setKnopfAbstimmen(e.target.checked)} />
                        Danach abstimmen
                      </label>
                      {knopfAbstimmen && (
                        <div className="fg-dauern" role="group" aria-label="Punkte je Schüler beim späteren Abstimmen">
                          {PUNKTE_ANZAHLEN.map((n) => (
                            <button key={n} type="button" className="f-knopf" aria-pressed={danachPunkte === n} onClick={() => setDanachPunkte(n)}>
                              {n === 1 ? '1 Punkt' : `${n} Punkte`}
                            </button>
                          ))}
                        </div>
                      )}
                      <button
                        type="button"
                        className="f-knopf"
                        disabled={arbeitet}
                        onClick={() => {
                          beiKnopf({ frage: frage.trim(), anzahl, namen, ...(knopfAbstimmen ? { abstimmen: danachPunkte } : {}) })
                          beiSchliessen()
                        }}
                      >
                        <Symbol name="zettel" />
                        Als Knopf auf die Tafel
                      </button>
                    </div>
                  )}
                </>
              )}
              <h2>Wie lange?</h2>
              <div className="fg-dauern" role="group" aria-label="Dauer">
                {DAUERN.map((m) => (
                  <button key={m} type="button" className="f-knopf" aria-pressed={minuten === m} onClick={() => setMinuten(m)}>
                    {m} Minuten
                  </button>
                ))}
              </div>
              <h2>Plätze für Gäste</h2>
              <p className="klein">Wer nicht in der Liste steht, kann als „Gast 1“, „Gast 2“ … mitmachen.</p>
              <div className="fg-dauern" role="group" aria-label="Gäste">
                {[0, 2, 5, MAX_GAESTE].map((n) => (
                  <button key={n} type="button" className="f-knopf" aria-pressed={gaeste === n} onClick={() => setGaeste(n)}>
                    {n === 0 ? 'Keine Gäste' : `${n} Gäste`}
                  </button>
                ))}
              </div>
              {art === 'seite' && (
                <>
                  <label className="fg-wahl">
                    <input type="checkbox" checked={mitVorlage} onChange={(e) => setMitVorlage(e.target.checked)} />
                    {seiten.length > 1 ? 'Seiten der Tafel als Aufgabenblatt mitschicken' : 'Die gezeigte Seite als Aufgabenblatt mitschicken'}
                  </label>
                  {mitVorlage && seiten.length > 1 && (
                    <>
                      <div className="fg-dauern fg-bereich" role="group" aria-label="Seiten für die Schüler">
                        <label>
                          <span>Von Seite</span>
                          <select value={vonNr} onChange={(e) => setVon(Number(e.target.value))}>
                            {seiten.map((x, i) => (
                              <option key={x.id} value={i + 1}>
                                {i + 1}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          <span>bis Seite</span>
                          <select value={bisNr} onChange={(e) => setBis(Number(e.target.value))}>
                            {seiten.map((x, i) => (
                              <option key={x.id} value={i + 1}>
                                {i + 1}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                      <p className="klein" role="status">
                        {bereich.length === 1 ? `Alle bekommen Seite ${Math.min(vonNr, bisNr)}.` : `Alle bekommen ${bereich.length} Seiten (${Math.min(vonNr, bisNr)}–${Math.min(vonNr, bisNr) + bereich.length - 1}) und blättern zwischen ihnen.`}
                        {Math.abs(bisNr - vonNr) + 1 > MAX_SEITEN_JE_GRUPPE && ` Höchstens ${MAX_SEITEN_JE_GRUPPE} Seiten je Freigabe.`}
                      </p>
                    </>
                  )}
                  {!mitVorlage && mitMap && (
                    <p className="schueler-hinweis" role="status">
                      Ohne Häkchen bekommen die Schüler ein leeres Blatt – die Concept Map dieser Seite geht nur mit Häkchen mit.
                    </p>
                  )}
                  {mitVorlage && hatBilder && <p className="klein">Bilder und PDF-Seiten gehen verschlüsselt mit (höchstens {MAX_VORLAGE_BILDER} je Freigabe).</p>}
                  {mitVorlage && <p className="klein">Die Schüler bekommen eine Kopie, die sie ändern können. Was du vorher gesperrt hast, bleibt bei ihnen fest.</p>}
                </>
              )}
              {(verteilenFehler || bereichFehler) && (
                <p className="schueler-hinweis" role="alert">
                  {verteilenFehler || bereichFehler}
                </p>
              )}
              <button type="button" className="f-knopf haupt" disabled={arbeitet || (art === 'abstimmen' && !abstimmung?.optionen.length) || !!verteilenFehler || !!bereichFehler} onClick={() => void los()}>
                {arbeitet ? 'Wird angelegt …' : 'QR-Code erzeugen'}
              </button>
            </>
          )}
        </section>
      )}

      {phase === 'laeuft' && f && (
        <>
          <section className="fg-oben">
            <div className="fg-qr">
              {qr && (
                <svg className="qr-bild" viewBox={`0 0 ${qr.groesse} ${qr.groesse}`} role="img" aria-label="QR-Code zum Mitmachen" shapeRendering="crispEdges">
                  <rect width={qr.groesse} height={qr.groesse} fill="#ffffff" />
                  <path d={qr.pfad} fill="#000000" />
                </svg>
              )}
            </div>
            <div className="fg-info">
              <p className="fg-gross">
                <Restzeit ende={f.ende} />
              </p>
              <p>
                {dabei} von {sichtbar.length} dabei
              </p>
              {!offen && <p className="klein">Die Seiten bleiben noch bis {new Date(loeschzeit(f.ende)).toLocaleString('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit' })} Uhr zum Ansehen, dann werden sie gelöscht.</p>}
              <div className="fg-knoepfe">
                <button type="button" className="f-knopf" disabled={arbeitet} onClick={() => void aendereZeit((z) => verlaengert(z, 10, new Date()))}>
                  10 Minuten mehr
                </button>
                {offen && (
                  <button type="button" className="f-knopf" disabled={arbeitet} onClick={() => void aendereZeit((z) => beendet(z, new Date()))}>
                    Jetzt beenden
                  </button>
                )}
                {offen && (
                  <button type="button" className={pause ? 'f-knopf haupt' : 'f-knopf'} aria-pressed={pause} disabled={arbeitet} onClick={() => void schaltePause(!pause)}>
                    <Symbol name={pause ? 'start' : 'auge'} />
                    {pause ? 'Weiterschreiben lassen' : 'Alle Augen nach vorn'}
                  </button>
                )}
                <button type="button" className="f-knopf" onClick={() => void navigator.clipboard?.writeText(adresse).then(() => setMeldung('Adresse kopiert.'), () => setMeldung('Kopieren hat nicht geklappt.'))}>
                  Adresse kopieren
                </button>
              </div>
              {pauseFehler && (
                <p className="schueler-hinweis" role="alert">
                  {pauseFehler}
                </p>
              )}
              {offen && belegte.length > 0 && (
                <div className="fg-wechsel">
                  <label>
                    <span className="klein">Gerät gewechselt? Namen freigeben – die Seite bleibt.</span>
                    <select value={belegte.some((z) => z.platz === freiWahl) ? freiWahl : ''} onChange={(e) => setFreiWahl(e.target.value)} aria-label="Namen zum Freigeben wählen">
                      <option value="">Name wählen …</option>
                      {belegte.map((z) => (
                        <option key={z.platz} value={z.platz}>
                          {z.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button type="button" className="f-knopf" disabled={arbeitet || !belegte.some((z) => z.platz === freiWahl)} onClick={() => void gibFrei()}>
                    Namen freigeben
                  </button>
                </div>
              )}
            </div>
          </section>

          {offen && (
            <>
              <Materialwahl
                material={material}
                gruppen={istFuerAlle(f.daten.verteilen) ? undefined : f.daten.verteilen?.gruppen.map((g) => ({ id: g.id, name: g.name }))}
                stufe={stufeAusKlasse(klassenName(klasse))}
                arbeitet={arbeitet}
                beiAendern={(neu) => void aendereMaterial(neu)}
              />
              <Klassenfunkwahl klasseId={klasse.id} pin={funkPin} arbeitet={arbeitet} beiPin={aendereFunk} />
              <Quizzowahl klasseId={klasse.id} pin={quizPin} arbeitet={arbeitet} beiPin={aendereQuiz} />
              {materialMeldung && (
                <p className="schueler-hinweis" role="alert">
                  {materialMeldung}
                </p>
              )}
            </>
          )}

          {abstimmen ? (
          <section aria-label="Ergebnis der Abstimmung">
            <div className="fg-leiste">
              <h2>{abstimmen.frage || 'Abstimmung'}</h2>
              <span className="klein">
                {stimmen.length === 1 ? '1 Schüler hat' : `${stimmen.length} Schüler haben`} abgestimmt · {vergebenGesamt === 1 ? '1 Punkt' : `${vergebenGesamt} Punkte`} · je {abstimmen.punkte === 1 ? '1 Punkt' : `${abstimmen.punkte} Punkte`}
              </span>
              <button type="button" className="f-knopf" disabled={!beiPunkte} onClick={() => schreibePunkte(false)}>
                Punkte an die Zettel
              </button>
              <button type="button" className="f-knopf haupt" disabled={!beiPunkte} onClick={() => schreibePunkte(true)}>
                Punkte an die Zettel und ordnen
              </button>
            </div>
            <ol className="fg-rangliste">
              {ergebnis.map((o) => (
                <li key={o.id} style={{ background: hellerTon(o.farbe) }}>
                  <span>{o.text}</span>
                  <span className="fg-balken" aria-hidden="true">
                    <span style={{ width: `${(o.punkte / hoechste) * 100}%` }} />
                  </span>
                  <strong aria-label={`${o.punkte === 1 ? '1 Punkt' : `${o.punkte} Punkte`}`}>{o.punkte}</strong>
                </li>
              ))}
            </ol>
            <p className="klein">Wer mitmacht: {sichtbar.filter((z) => z.status !== 'frei').map((z) => z.name).join(', ') || 'noch niemand'}. Wofür jemand gestimmt hat, wird nirgends gezeigt.</p>
          </section>
          ) : sammeln ? (
          <section aria-label="Eingeschickte Zettel">
            <div className="fg-leiste">
              <h2>{sammeln.frage || 'Eingeschickte Zettel'}</h2>
              <span className="klein">
                {alleZettel === 1 ? '1 Zettel' : `${alleZettel} Zettel`} von {eingang.length === 1 ? '1 Schüler' : `${eingang.length} Schülern`} · {sammeln.namen ? 'mit Vornamen' : 'ohne Namen'}
              </span>
              <button type="button" className="f-knopf haupt" disabled={!anzahlNeu || !beiZettel} onClick={legeAufTafel}>
                {alleZettel > 0 && !anzahlNeu ? 'Alle liegen auf der Tafel' : `Auf die Tafel (${anzahlNeu})`}
              </button>
            </div>
            <ul className="fg-raster">
              {sichtbar.map((z) => {
                const x = eingang.find((e) => e.platz === z.platz)
                return (
                  <li key={z.platz} className={'fg-kachel ' + z.status}>
                    <p className="fg-name">
                      <strong>{z.name}</strong>
                      <small className="schueler-vergeben">{x ? (x.zettel.length === 1 ? '1 Zettel' : `${x.zettel.length} Zettel`) : STATUS_TEXT[z.status]}</small>
                    </p>
                    {x ? (
                      <ul className="fg-zettel">
                        {x.zettel.map((zz) => (
                          <li key={zz.id} style={{ background: hellerTon(zz.farbe) }} className={gelegt.has(zettelSchluessel(z.platz, zz)) ? 'gelegt' : undefined}>
                            {zz.text}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="fg-leer">noch nichts</div>
                    )}
                  </li>
                )
              })}
            </ul>
            {gelegteOptionen && beiZettel && offen && (
              <div className="fg-vorbereiten" role="group" aria-label="Danach abstimmen">
                <h2>Danach abstimmen</h2>
                <p className="klein">Gleicher QR-Code, die Schüler bleiben angemeldet. Zettel, die noch nicht auf der Tafel liegen, werden vorher gelegt; zur Wahl stehen die Zettel aus diesem Sammeln.</p>
                <div className="fg-dauern" role="group" aria-label="Punkte je Schüler beim Abstimmen">
                  {PUNKTE_ANZAHLEN.map((n) => (
                    <button key={n} type="button" className="f-knopf" aria-pressed={danachPunkte === n} onClick={() => setDanachPunkte(n)}>
                      {n === 1 ? '1 Punkt' : `${n} Punkte`}
                    </button>
                  ))}
                </div>
                <button type="button" className="f-knopf haupt" disabled={!kannAbstimmen || arbeitet} onClick={() => void jetztAbstimmen()}>
                  {arbeitet ? 'Wird umgestellt …' : 'Jetzt abstimmen'}
                </button>
              </div>
            )}
          </section>
          ) : (
          <section aria-label="Seiten der Schüler">
            <div className="fg-leiste">
              <h2>Seiten der Schüler</h2>
              <button type="button" className="f-knopf" disabled={!mitSeite.length} onClick={() => setGewaehlt(new Set(mitSeite.map((z) => z.platz)))}>
                Alle auswählen
              </button>
              <button type="button" className="f-knopf haupt" disabled={![...gewaehlt].some((p) => cache.current.has(p))} onClick={uebernehme}>
                Auf die Klassentafel kopieren ({[...gewaehlt].filter((p) => cache.current.has(p)).length})
              </button>
            </div>
            <div className="fg-filter" role="group" aria-label="Übersicht filtern">
              {FILTER.map((x) => (
                <button key={x.wert} type="button" className="f-knopf" aria-pressed={filter === x.wert} onClick={() => setFilter(x.wert)}>
                  {x.text} ({anzahlIm(x.wert)})
                </button>
              ))}
            </div>
            {filter !== 'alle' && !gefiltert.length && <p className="klein">Gerade niemand.</p>}
            {verteilt ? (
              nachGruppen(verteilt, gefiltert, gewaehlteGruppen).map(({ gruppe, zeilen: gz }) => {
                const mitAbgabe = gz.filter((z) => cache.current.has(z.platz))
                const titel = gruppe ? gruppe.name : 'Noch ohne Gruppe'
                return (
                  <section key={gruppe?.id ?? 'ohne'} className="fg-gruppenteil" aria-label={titel}>
                    <div className="fg-leiste">
                      <h3>{titel}</h3>
                      <span className="klein">
                        {gruppe ? `Seiten ${gruppe.seiten.map((id) => (verteiltNr.get(id) ?? 0) + 1).join(', ')} · ` : ''}
                        {gz.length === 1 ? '1 Schüler' : `${gz.length} Schüler`}
                      </span>
                      {gruppe && mitAbgabe.length > 0 && (
                        <button type="button" className="f-knopf" onClick={() => setGewaehlt((alt) => new Set([...alt, ...mitAbgabe.map((z) => z.platz)]))}>
                          Gruppe auswählen
                        </button>
                      )}
                    </div>
                    {gz.length ? <ul className="fg-raster">{gz.map(kachel)}</ul> : <p className="klein">Noch niemand.</p>}
                  </section>
                )
              })
            ) : (
              <ul className="fg-raster">{gefiltert.map(kachel)}</ul>
            )}
          </section>
          )}

          <section className="fg-ende">
            {loeschFrage ? (
              <>
                <p role="alert">{abstimmen ? 'Alles löschen? Das Ergebnis ist dann weg – schreib die Punkte vorher an die Zettel.' : sammeln ? 'Alles löschen? Zettel, die du nicht auf die Tafel gelegt hast, sind dann endgültig weg.' : 'Alles löschen? Seiten, die du nicht auf die Klassentafel kopiert hast, sind dann endgültig weg.'}</p>
                <div className="fg-knoepfe">
                  <button type="button" className="f-knopf haupt" disabled={arbeitet} onClick={() => void allesLoeschen()}>
                    Ja, alles löschen
                  </button>
                  <button type="button" className="f-knopf" onClick={() => setLoeschFrage(false)}>
                    Abbrechen
                  </button>
                </div>
              </>
            ) : (
              <button type="button" className="f-knopf" onClick={() => setLoeschFrage(true)}>
                Fertig – Rest löschen
              </button>
            )}
          </section>
        </>
      )}

      {grossZeile && grossSeite && (
        <div className="fg-gross-ansicht" role="dialog" aria-label={`Seite von ${grossZeile.name}`}>
          <header className="fg-kopf">
            <h2>{grossZeile.name}</h2>
            <button type="button" className="f-knopf" aria-pressed={gewaehlt.has(grossZeile.platz)} onClick={() => wechsle(grossZeile.platz)}>
              {gewaehlt.has(grossZeile.platz) ? 'Ausgewählt' : 'Auswählen'}
            </button>
            <button type="button" className="f-knopf" onClick={() => setGross(null)}>
              Zurück
            </button>
          </header>
          {(cache.current.get(grossZeile.platz)?.seiten ?? [grossSeite]).map((x, i, alle) => (
            <figure key={x.id} className="fg-gross-seite">
              {alle.length > 1 && <figcaption>Seite {i + 1} von {alle.length}</figcaption>}
              <Vorschau seite={x} format="a4-quer" breite={Math.min(1100, Math.max(320, window.innerWidth - 48))} />
            </figure>
          ))}
        </div>
      )}
    </div>
  )
}
