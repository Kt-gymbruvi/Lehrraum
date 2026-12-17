// Schülerseite (#/mitmachen/<Code>/<Schlüssel>): QR-Code scannen → Namen wählen → auf der eigenen Seite schreiben.
// Kein Konto. Der Schlüssel steht nur im #-Teil der Adresse; Namensliste und Seite werden auf dem Gerät ver- und
// entschlüsselt, der Server sieht nur Platzkennungen und verschlüsselte Daten (SPEC-schuelerseiten.md).
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { benutzteDateien, neueId, neueSeite, type Seite } from '../kern/modell.ts'
import { kopiere } from '../kern/seiten.ts'
import { MAX_SCHUELER_BILDER, VORLAGE_PLATZ, bildTyp, geheimnisHash, istSitzungsCode, istSitzungsSchluessel, neuesPlatzGeheimnis, oeffneAbgabe, oeffneBild, oeffneSitzung, platzName, restSekunden, sitzungsSchluessel, verschluesseleBild, type Meldung, type Platz, type Sitzungsdaten } from '../kern/sitzung.ts'
import { erzeugeAbgabeSpeicher, type AbgabeSpeicher, type SendeStand } from '../speicher/abgabe.ts'
import { bytesVon, ladeDatei, legeDateiAb } from '../speicher/dateien.ts'
import { abgabeLaden, bildSpeichern, bilderLaden, fehlerText, mitmachenLaden, mitmachenStand, platzBelegen, serverVorhanden, vorlageBildLaden } from '../speicher/server.ts'
import Tafel from '../tafel/Tafel.tsx'
import { exportierePdf, kannTeilen, ladeHerunter, pdfName, teile } from '../tafel/pdf.ts'
import { hellerTon } from '../kern/bloecke.ts'
import { MAX_ZETTEL_TEXT, SCHUELER_FARBEN, schuelerZettel, zettelAus, zettelSeite, type Sammeln } from '../kern/sammeln.ts'
import type { Zettel } from '../kern/modell.ts'
import { setzePunkt, stimmenAus, stimmSeite, vergeben, type Abstimmen, type Verteilung } from '../kern/abstimmen.ts'
import { darfGruppeWaehlen, gruppeVonPlatz, istFuerAlle, seitenFuerSchueler, type Verteilen } from '../kern/verteilen.ts'
import { Symbol } from '../ui/Symbol.tsx'
import { materialFuer, pruefeMaterial, type Material } from '../kern/material.ts'
import { KLASSENFUNK, KlassenfunkHinweis, MaterialBlatt, MaterialKnopf, QUIZZO } from './Materialblatt.tsx'
import { pruefePin } from '../kern/klassenfunk.ts'
import './schueler.css'

type Kontext = { schluessel: CryptoKey; daten: Sitzungsdaten; ende: string; belegt: Set<string> }
type Start = {
  platz: Platz
  geheimnis: string
  hash: string
  seite: Seite
  stand: number
  /** Fotos, die schon auf dem Server liegen */
  bilder: string[]
  /** Seiten an Gruppen verteilt: gewählte Gruppe (fehlt sie, kommt erst die Gruppenwahl) und deren Seiten */
  gruppe?: string
  seiten?: Seite[]
  /** gespeicherte Seiten vom Server, falls der Schüler seine Gruppe erst noch (wieder) wählt */
  gespeichert?: Seite[]
  /** „Fertig“ oder „Hilfe“, wie es schon auf dem Server liegt */
  meldung?: Meldung
}

/** Ist die Zeit um? Folgt dem Ende, wenn die Lehrkraft verlängert (das Ende kommt mit dem Stand der Freigabe) */
function useZeitUm(ende: string): [boolean, (x: boolean) => void] {
  const [zeitUm, setZeitUm] = useState(() => restSekunden({ beginn: '', ende }, new Date()) <= 0)
  useEffect(() => {
    if (restSekunden({ beginn: '', ende }, new Date()) > 0) setZeitUm(false)
  }, [ende])
  return [zeitUm, setZeitUm]
}

/** Gleiche belegte Plätze? (sonst bliebe der Kontext gleich und nichts wird neu gezeichnet) */
const gleicheBelegung = (alt: Set<string>, neu: { platz: string; belegt: boolean }[]) => {
  const b = neu.filter((p) => p.belegt)
  return b.length === alt.size && b.every((p) => alt.has(p.platz))
}

const SPEICHER_TEXT: Record<SendeStand, string> = {
  bereit: 'Bereit',
  wartet: 'Wird gesendet …',
  sendet: 'Wird gesendet …',
  gesendet: 'Gesendet',
  fehler: 'Keine Verbindung – ich versuche es weiter',
  'zeit-um': 'Die Zeit ist um',
  verloren: 'Dieser Name wird auf einem anderen Gerät benutzt',
  fotos: 'Zu viele oder zu große Fotos – bitte eines entfernen',
}

// ---------- Platz auf diesem Gerät merken (nur Platz und Geheimnis, nie Namen oder Inhalte) ----------
const merkeSchluessel = (code: string) => `lehrraum-mitmachen-${code}`
function gemerkt(code: string): { platz: string; geheimnis: string } | null {
  try {
    const w = JSON.parse(window.localStorage.getItem(merkeSchluessel(code)) ?? 'null')
    return w && typeof w.platz === 'string' && typeof w.geheimnis === 'string' ? w : null
  } catch {
    return null
  }
}
function merke(code: string, platz: string, geheimnis: string) {
  try {
    window.localStorage.setItem(merkeSchluessel(code), JSON.stringify({ platz, geheimnis }))
  } catch {
    /* ohne Speicher gilt der Platz nur bis zum Neuladen */
  }
}

/** Bilder und PDF-Seiten des Aufgabenblatts bzw. der verteilten Seiten, soweit die Seiten sie (noch) brauchen; sie gehören nicht zu den eigenen Fotos */
async function holeVorlageBilder(code: string, k: Kontext, seiten: Seite[], bilder: string[]): Promise<void> {
  const quelle = k.daten.vorlage ? [k.daten.vorlage] : (k.daten.verteilen?.seiten ?? [])
  const vorlageIds = benutzteDateien(quelle)
  for (const id of benutzteDateien(seiten)) {
    if (!vorlageIds.has(id) || bilder.includes(id)) continue
    const z = await vorlageBildLaden(code, id)
    const bytes = z && (await oeffneBild(k.schluessel, { iv: z.iv, daten: z.daten }, VORLAGE_PLATZ, id))
    if (!bytes) throw new Error('Das Aufgabenblatt konnte nicht vollständig geladen werden. Bitte lade die Seite neu.')
    await legeDateiAb(id, new Blob([bytes], { type: bildTyp(bytes) }))
    bilder.push(id) // liegt schon auf dem Server, wird nicht noch einmal hochgeladen
  }
}

/** Startzustand mit den Seiten einer Gruppe (gespeicherte, sonst frische Kopien) */
async function mitGruppe(code: string, k: Kontext, v: Verteilen, start: Start, gruppe: string): Promise<Start> {
  const seiten = seitenFuerSchueler(v, gruppe, start.gespeichert)
  if (!seiten.length) throw new Error('Diese Gruppe hat keine Seiten. Sag der Lehrkraft Bescheid.')
  const bilder = [...start.bilder]
  await holeVorlageBilder(code, k, seiten, bilder)
  return { ...start, gruppe, seiten, seite: seiten[0], bilder }
}

/** Die erste Seite: Vorlage der Lehrkraft (als Kopie mit neuen Kennungen) oder eine leere Seite */
function startSeite(daten: Sitzungsdaten): Seite {
  const v = daten.vorlage
  if (!v) return neueSeite()
  return { ...v, id: neueId(), elemente: kopiere(v.elemente) }
}

/** Wie oft die Namensliste neu geholt wird, solange sie offen ist */
const LISTE_MS = 5000

const minutenSekunden = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export default function Mitmachen() {
  const { code = '', schluessel = '' } = useParams()
  const gueltig = istSitzungsCode(code) && istSitzungsSchluessel(schluessel)
  const [kontext, setKontext] = useState<Kontext | null>(null)
  const [start, setStart] = useState<Start | null>(null)
  const [fehler, setFehler] = useState('')
  const [hinweis, setHinweis] = useState('')
  const [frage, setFrage] = useState<Platz | null>(null) // Name angetippt, wartet auf „Ja, das bin ich“
  const [arbeitet, setArbeitet] = useState(false)

  /** Plätze neu laden (wer ist inzwischen belegt?) */
  const ladeNeu = useCallback(async (key: CryptoKey): Promise<Kontext> => {
    const info = await mitmachenLaden(code)
    const daten = await oeffneSitzung(key, info)
    if (!daten) throw new Error('Dieser Link ist unvollständig. Bitte den QR-Code noch einmal scannen.')
    return { schluessel: key, daten, ende: info.ende, belegt: new Set(info.plaetze.filter((p) => p.belegt).map((p) => p.platz)) }
  }, [code])

  /** Belegt den Platz (oder bestätigt den eigenen) und holt die eigene Seite – oder die Vorlage */
  const beginne = useCallback(
    async (k: Kontext, platz: Platz, geheimnis: string): Promise<boolean> => {
      const hash = await geheimnisHash(geheimnis)
      if (!(await platzBelegen(code, platz.platz, hash))) return false
      merke(code, platz.platz, geheimnis)
      const zeile = await abgabeLaden(code, platz.platz, hash)
      const alt = zeile?.daten && zeile.iv ? await oeffneAbgabe(k.schluessel, { iv: zeile.iv, daten: zeile.daten }, platz.platz) : null
      // eigene Fotos vom Server auf dieses Gerät holen (der Gerätespeicher der Schülerseite wird bei jedem Start geleert)
      const bilder: string[] = []
      for (const b of await bilderLaden(code, platz.platz, hash)) {
        const bytes = await oeffneBild(k.schluessel, { iv: b.iv, daten: b.daten }, platz.platz, b.bild)
        if (!bytes) continue
        await legeDateiAb(b.bild, new Blob([bytes], { type: 'image/jpeg' }))
        bilder.push(b.bild)
      }
      const v = k.daten.verteilen
      if (v) {
        // Seiten an Gruppen: Zuteilung der Lehrkraft, sonst die schon gewählte Gruppe, sonst kommt die Gruppenwahl
        const basis: Start = { platz, geheimnis, hash, seite: neueSeite(), stand: zeile?.stand ?? 0, bilder, gespeichert: alt?.seiten ?? [], ...(alt?.meldung ? { meldung: alt.meldung } : {}) }
        const frueher = alt?.gruppe && v.gruppen.some((g) => g.id === alt.gruppe) && darfGruppeWaehlen(v, platz.platz) ? alt.gruppe : undefined
        const gruppe = gruppeVonPlatz(v, platz.platz)?.id ?? frueher
        setStart(gruppe ? await mitGruppe(code, k, v, basis, gruppe) : basis)
        return true
      }
      const seite = alt?.seite ?? startSeite(k.daten)
      await holeVorlageBilder(code, k, [seite], bilder)
      setStart({ platz, geheimnis, hash, seite, stand: zeile?.stand ?? 0, bilder, ...(alt?.meldung ? { meldung: alt.meldung } : {}) })
      return true
    },
    [code],
  )

  useEffect(() => {
    if (!gueltig) return
    let weg = false
    // anderer Link (anderer Code oder Schlüssel): von vorn anfangen
    setFehler('')
    setKontext(null)
    setStart(null)
    setFrage(null)
    void (async () => {
      try {
        if (!serverVorhanden()) throw new Error('Der Server ist noch nicht eingerichtet.')
        const k = await ladeNeu(await sitzungsSchluessel(schluessel))
        if (weg) return
        setKontext(k)
        // Dasselbe Gerät kommt zurück (Neuladen, Seite geschlossen): gleich weiterschreiben
        const alt = gemerkt(code)
        const platz = alt && k.daten.plaetze.find((p) => p.platz === alt.platz)
        if (alt && platz) await beginne(k, platz, alt.geheimnis)
      } catch (e) {
        if (!weg) setFehler(fehlerText(e))
      }
    })()
    return () => {
      weg = true
    }
  }, [gueltig, code, schluessel, ladeNeu, beginne])

  // Stand der Freigabe alle paar Sekunden: Ende (falls die Lehrkraft verlängert), „Alle Augen nach vorn“ und belegte
  // Namen (gibt die Lehrkraft einen Namen frei, wird er in der Liste von selbst antippbar)
  const [pause, setPause] = useState(false)
  // Material von der Lehrkraft (Migration 023): Liste, schon gesehene Ordner (für den Punkt „neu“), offenes Blatt
  const [material, setMaterial] = useState<Material[]>([])
  const [gesehen, setGesehen] = useState<string[]>([])
  const [blatt, setBlatt] = useState<string | null>(null)
  // Klassenfunk aus der Tafel: PIN und für welche PIN „Später“ getippt wurde
  const [funk, setFunk] = useState<string | null>(null)
  const [funkSpaeter, setFunkSpaeter] = useState<string | null>(null)
  // Quizzo aus der Tafel (Etappe S9, Migration 024): wie der Klassenfunk
  const [quiz, setQuiz] = useState<string | null>(null)
  const [quizSpaeter, setQuizSpaeter] = useState<string | null>(null)
  // Wann eine PIN neu hinzukam – laufen beide, zeigt der Hinweis das zuletzt Gestartete
  const neuSeit = useRef({ funk: { pin: null as string | null, am: 0 }, quiz: { pin: null as string | null, am: 0 } })
  const schluesselJetzt = kontext?.schluessel
  // Runde der Einstellungen (Migration 026): steigt sie, hat die Lehrkraft die Art gewechselt (Zettel → Abstimmen)
  const runde = useRef<number | null>(null)
  const [gewechselt, setGewechselt] = useState(false)
  const kontextJetzt = useRef(kontext)
  kontextJetzt.current = kontext
  useEffect(() => {
    if (!gewechselt) return
    const uhr = window.setTimeout(() => setGewechselt(false), 6000)
    return () => window.clearTimeout(uhr)
  }, [gewechselt])
  const listeOffen = useRef(false)
  listeOffen.current = !!kontext && !start && !frage
  useEffect(() => {
    if (!schluesselJetzt) return
    let weg = false
    let laeuft = false
    const holen = async () => {
      if (laeuft || document.visibilityState === 'hidden') return
      laeuft = true
      try {
        const st = await mitmachenStand(code)
        if (weg) return
        setPause(st.pause)
        const m = pruefeMaterial(st.material)
        setMaterial((alt) => (JSON.stringify(alt) === JSON.stringify(m) ? alt : m))
        const f = pruefePin(st.klassenfunk)
        const q = pruefePin(st.quizzo)
        const n = neuSeit.current
        if (f !== n.funk.pin) n.funk = { pin: f, am: Date.now() }
        if (q !== n.quiz.pin) n.quiz = { pin: q, am: Date.now() }
        setFunk(f)
        setQuiz(q)
        if (st.runde !== null && st.runde !== runde.current) {
          // erstes Mal: nur neu laden, wenn schon gewechselt wurde (vielleicht zwischen Laden und diesem Abruf)
          const erstes = runde.current === null
          runde.current = st.runde
          if (!erstes || st.runde > 0) {
            const k = await ladeNeu(schluesselJetzt)
            if (weg) return
            const alt = kontextJetzt.current
            if (alt && !alt.daten.abstimmen && k.daten.abstimmen) setGewechselt(true)
            setKontext(k)
            return
          }
        }
        setKontext((k) => (!k || (k.ende === st.ende && gleicheBelegung(k.belegt, st.plaetze)) ? k : { ...k, ende: st.ende, belegt: new Set(st.plaetze.filter((p) => p.belegt).map((p) => p.platz)) }))
      } catch {
        // Server noch ohne Migration 022 (oder kurz keine Verbindung): die Namensliste über den großen Abruf
        if (!listeOffen.current) return
        try {
          const k = await ladeNeu(schluesselJetzt)
          if (!weg) setKontext(k)
        } catch {
          /* nächster Versuch beim nächsten Mal; „Zeit ist um“ zeigt das Antippen */
        }
      } finally {
        laeuft = false
      }
    }
    const uhr = window.setInterval(() => void holen(), LISTE_MS)
    return () => {
      weg = true
      window.clearInterval(uhr)
    }
  }, [schluesselJetzt, code, ladeNeu])

  const bestaetige = async () => {
    if (!kontext || !frage) return
    setArbeitet(true)
    setHinweis('')
    try {
      if (!(await beginne(kontext, frage, neuesPlatzGeheimnis()))) {
        setHinweis(`„${platzName(frage)}“ ist schon vergeben. Bist du es doch und hast das Gerät gewechselt? Dann sag der Lehrkraft Bescheid – sie kann den Namen freigeben.`)
        setKontext(await ladeNeu(kontext.schluessel))
      }
    } catch (e) {
      setHinweis(fehlerText(e))
    } finally {
      setFrage(null)
      setArbeitet(false)
    }
  }

  if (!gueltig) return <Hinweis titel="Dieser Link stimmt nicht">Bitte scanne den QR-Code noch einmal.</Hinweis>
  if (fehler) return <Hinweis titel="Hier geht es nicht weiter">{fehler}</Hinweis>
  if (start && kontext) {
    const v = kontext.daten.verteilen
    // Material: alles für alle und das der eigenen Gruppe; ein Eintrag öffnet sich gleich, mehrere als Liste
    const angebote = materialFuer(material, start.gruppe ?? null)
    // in der Liste stehen ein laufendes Quiz und ein laufender Klassenfunk vorn
    const sichtbar = [...(quiz ? [QUIZZO] : []), ...(funk ? [KLASSENFUNK] : []), ...angebote]
    const gezeigt = blatt === 'liste' ? (sichtbar.length > 0 ? 'liste' : null) : blatt && sichtbar.includes(blatt) ? blatt : null
    const knopf: ReactNode = sichtbar.length > 0 && (
      <MaterialKnopf
        anzahl={sichtbar.length}
        neu={sichtbar.some((o) => !gesehen.includes(o))}
        beiTippen={() => {
          setGesehen(sichtbar)
          setBlatt(sichtbar.length === 1 ? sichtbar[0] : 'liste')
        }}
      />
    )
    // Hinweis: noch nicht „Später“ getippt; laufen beide, das zuletzt Gestartete
    const offenHinweise = [
      ...(funk && funk !== funkSpaeter ? [{ art: 'klassenfunk' as const, am: neuSeit.current.funk.am }] : []),
      ...(quiz && quiz !== quizSpaeter ? [{ art: 'quizzo' as const, am: neuSeit.current.quiz.am }] : []),
    ].sort((a, b) => b.am - a.am)
    const hinweis = !gezeigt && !pause ? offenHinweise[0]?.art : undefined
    const ansicht = kontext.daten.abstimmen ? (
      <Punkten code={code} kontext={kontext} start={start} abstimmen={kontext.daten.abstimmen} material={knopf} />
    ) : kontext.daten.sammeln ? (
      <Einschicken code={code} kontext={kontext} start={start} sammeln={kontext.daten.sammeln} material={knopf} />
    ) : v && !start.gruppe ? (
      <Gruppenwahl code={code} kontext={kontext} start={start} verteilen={v} beiStart={setStart} />
    ) : (
      <Schreiben code={code} kontext={kontext} start={start} material={knopf} beiGruppeWechseln={v && darfGruppeWaehlen(v, start.platz.platz) ? (gespeichert) => setStart({ ...start, gruppe: undefined, seiten: undefined, gespeichert }) : undefined} />
    )
    return (
      <>
        {ansicht}
        {gewechselt && kontext.daten.abstimmen && (
          <p className="schueler-wechsel" role="status">
            Jetzt wird abgestimmt. Das Einschicken ist vorbei.
          </p>
        )}
        {gezeigt && <MaterialBlatt ordner={angebote} klassenfunk={funk} quizzo={quiz} gezeigt={gezeigt} beiZeigen={setBlatt} beiSchliessen={() => setBlatt(null)} />}
        {hinweis === 'klassenfunk' && (
          <KlassenfunkHinweis
            beiOeffnen={() => {
              setFunkSpaeter(funk)
              setGesehen((g) => [...g, KLASSENFUNK])
              setBlatt(KLASSENFUNK)
            }}
            beiSpaeter={() => setFunkSpaeter(funk)}
          />
        )}
        {hinweis === 'quizzo' && (
          <KlassenfunkHinweis
            art="quizzo"
            beiOeffnen={() => {
              setQuizSpaeter(quiz)
              setGesehen((g) => [...g, QUIZZO])
              setBlatt(QUIZZO)
            }}
            beiSpaeter={() => setQuizSpaeter(quiz)}
          />
        )}
        {pause && <AugenNachVorn />}
      </>
    )
  }
  if (!kontext) return <Hinweis titel="Einen Moment …">Die Klasse wird geladen.</Hinweis>

  const gaeste = kontext.daten.plaetze.filter((p) => p.gast)
  const freierGast = gaeste.find((g) => !kontext.belegt.has(g.platz))
  return (
    <main className="schueler-seite">
      <h1>{kontext.daten.klasse || 'Mitmachen'}</h1>
      {frage ? (
        <section aria-live="polite">
          <p className="schueler-frage">{frage.gast ? `Du schreibst als ${platzName(frage)}.` : `Bist du ${platzName(frage)}?`}</p>
          <div className="schueler-knoepfe">
            <button type="button" className="f-knopf haupt" disabled={arbeitet} onClick={() => void bestaetige()}>
              {frage.gast ? 'Ja, los' : 'Ja, das bin ich'}
            </button>
            <button type="button" className="f-knopf" disabled={arbeitet} onClick={() => setFrage(null)}>
              Zurück
            </button>
          </div>
        </section>
      ) : (
        <>
          <p>Tippe auf deinen Namen.</p>
          {hinweis && (
            <p className="schueler-hinweis" role="alert">
              {hinweis}
            </p>
          )}
          <ul className="schueler-namen">
            {kontext.daten.plaetze
              .filter((p) => !p.gast)
              .map((p) => {
              const belegt = kontext.belegt.has(p.platz)
              return (
                <li key={p.platz}>
                  <button type="button" className="f-knopf" disabled={belegt} onClick={() => (setHinweis(''), setFrage(p))}>
                    <span>
                      {platzName(p)}
                      {belegt && <small className="schueler-vergeben">schon vergeben</small>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          {kontext.daten.plaetze.some((p) => !p.gast && kontext.belegt.has(p.platz)) && (
            <p className="schueler-klein">Du hast das Gerät gewechselt und dein Name ist gesperrt? Sag der Lehrkraft Bescheid. Sobald sie ihn freigibt, kannst du ihn hier antippen und auf deiner Seite weiterschreiben.</p>
          )}
          {gaeste.length > 0 && (
            <section className="schueler-gast">
              <p>Dein Name steht nicht in der Liste?</p>
              <button type="button" className="f-knopf" disabled={!freierGast} onClick={() => (setHinweis(''), freierGast && setFrage(freierGast))}>
                Als Gast mitmachen
              </button>
              {!freierGast && <p className="schueler-hinweis">Alle Gast-Plätze sind schon vergeben. Sag der Lehrkraft Bescheid.</p>}
            </section>
          )}
        </>
      )}
    </main>
  )
}

/** „Alle Augen nach vorn“: deckt die Seite ab, bis die Lehrkraft weitermachen lässt. Gespeichert wird trotzdem weiter. */
function AugenNachVorn() {
  return (
    <div className="schueler-pause" role="alertdialog" aria-modal="true" aria-label="Alle Augen nach vorn">
      <Symbol name="auge" />
      <p>Alle Augen nach vorn</p>
      <small>Gleich geht es weiter. Deine Seite ist sicher.</small>
    </div>
  )
}

function Hinweis({ titel, children }: { titel: string; children: React.ReactNode }) {
  return (
    <main className="schueler-seite">
      <h1>{titel}</h1>
      <p role="status">{children}</p>
    </main>
  )
}

// ---------- Schreiben ----------
/** Restzeit für sich: die Tafel wird dafür nicht jede Sekunde neu gezeichnet */
function Restzeit({ ende, beiDrei, beiNull }: { ende: string; beiDrei: () => void; beiNull: () => void }) {
  const [rest, setRest] = useState(() => restSekunden({ beginn: '', ende }, new Date()))
  const hilfe = useRef({ beiDrei, beiNull })
  hilfe.current = { beiDrei, beiNull }
  useEffect(() => {
    const uhr = window.setInterval(() => setRest(restSekunden({ beginn: '', ende }, new Date())), 1000)
    return () => window.clearInterval(uhr)
  }, [ende])
  useEffect(() => {
    if (rest === 3) hilfe.current.beiDrei() // kurz vor Schluss alles Offene senden – danach nimmt der Server nichts mehr an
    if (rest <= 0) hilfe.current.beiNull()
  }, [rest])
  return <span aria-label="Restzeit"> · noch {minutenSekunden(rest)}</span>
}

// ---------- Gruppe wählen (Seiten an Gruppen verteilt, Selbstwahl) ----------
function Gruppenwahl({ code, kontext, start, verteilen, beiStart }: { code: string; kontext: Kontext; start: Start; verteilen: Verteilen; beiStart: (s: Start) => void }) {
  const [arbeitet, setArbeitet] = useState(false)
  const [hinweis, setHinweis] = useState('')
  const waehle = async (gruppe: string) => {
    setArbeitet(true)
    setHinweis('')
    try {
      beiStart(await mitGruppe(code, kontext, verteilen, start, gruppe))
    } catch (e) {
      setHinweis(fehlerText(e))
      setArbeitet(false)
    }
  }
  const seitenText = (n: number) => (n === 1 ? '1 Seite' : `${n} Seiten`)
  return (
    <main className="schueler-seite">
      <p className="schueler-kopfzeile">
        <strong>{platzName(start.platz)}</strong>
      </p>
      <h1>In welcher Gruppe bist du?</h1>
      {hinweis && (
        <p className="schueler-hinweis" role="alert">
          {hinweis}
        </p>
      )}
      <ul className="schueler-namen">
        {verteilen.gruppen.map((g) => (
          <li key={g.id}>
            <button type="button" className="f-knopf" disabled={arbeitet} onClick={() => void waehle(g.id)}>
              <span>
                {g.name}
                <small className="schueler-vergeben">{seitenText(g.seiten.length)}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  )
}

function Schreiben({ code, kontext, start, material, beiGruppeWechseln }: { code: string; kontext: Kontext; start: Start; material?: ReactNode; /** nur bei Selbstwahl: zurück zur Gruppenwahl (mit den bisherigen Seiten) */ beiGruppeWechseln?: (gespeichert: Seite[]) => void }) {
  const [sende, setSende] = useState<SendeStand>('bereit')
  // Mehrere Seiten (an Gruppen verteilt): alle bleiben hier, die Tafel zeigt eine davon; gesendet werden alle zusammen
  const [seiten, setSeiten] = useState<Seite[]>(() => start.seiten ?? [start.seite])
  const seitenRef = useRef(seiten)
  const [nr, setNr] = useState(0)
  const [geaendert, setGeaendert] = useState(false)
  const [zeitUm, setZeitUm] = useZeitUm(kontext.ende)
  const speicher = useRef<AbgabeSpeicher | null>(null)
  const hochgeladen = useRef(new Set(start.bilder))

  useEffect(() => {
    const s = erzeugeAbgabeSpeicher({
      code,
      platz: start.platz.platz,
      hash: start.hash,
      schluessel: kontext.schluessel,
      stand0: start.stand,
      beiStand: setSende,
      inhalt0: start.gruppe ? (start.seiten ?? [start.seite]) : [start.seite],
      ...(start.meldung ? { meldung0: start.meldung } : {}),
      ...(start.gruppe ? { gruppe: start.gruppe } : {}),
      // Fotos gehen einzeln und verschlüsselt voraus; die Seiten nennen danach nur ihre Kennungen
      vorbereiten: async (zuSenden) => {
        for (const id of benutzteDateien(zuSenden)) {
          if (hochgeladen.current.has(id)) continue
          const blob = await ladeDatei(id)
          if (!blob) continue
          const box = await verschluesseleBild(kontext.schluessel, start.platz.platz, id, await bytesVon(blob))
          await bildSpeichern(code, start.platz.platz, start.hash, id, box.iv, box.daten)
          hochgeladen.current.add(id)
        }
      },
    })
    speicher.current = s
    // Beim Verlassen oder Wegschalten sofort senden
    const jetzt = () => void s.sendeJetzt()
    const sichtbar = () => document.visibilityState === 'hidden' && jetzt()
    document.addEventListener('visibilitychange', sichtbar)
    window.addEventListener('pagehide', jetzt)
    return () => {
      document.removeEventListener('visibilitychange', sichtbar)
      window.removeEventListener('pagehide', jetzt)
      s.stoppe()
      speicher.current = null
    }
  }, [code, start, kontext.schluessel])

  const aus = zeitUm || sende === 'zeit-um' || sende === 'verloren'
  const mehrere = seiten.length > 1
  // Eigene Seite(n) als PDF behalten, z. B. für GoodNotes – entsteht nur auf dem Gerät, auch nach Ablauf der Zeit
  const [teilbar] = useState(() => kannTeilen())
  const [pdfStand, setPdfStand] = useState<{ laeuft?: boolean; text?: string }>({})
  const alsPdf = async () => {
    const titel = kontext.daten.klasse || 'Mitmachen'
    setPdfStand({ laeuft: true })
    try {
      const pdf = await exportierePdf(seitenRef.current, titel, () => {}, 'a4-quer')
      const name = pdfName(`${titel} ${new Date().toLocaleDateString('de-DE').replace(/\./g, '-')}`)
      if (teilbar) {
        setPdfStand({})
        await teile(pdf, name, titel)
      } else {
        ladeHerunter(pdf, name)
        setPdfStand({ text: 'PDF gespeichert.' })
      }
    } catch {
      setPdfStand({ text: 'Das PDF ließ sich nicht erstellen.' })
    }
  }
  // „Fertig“ und „Hilfe“: noch einmal antippen nimmt es zurück; geht mit dem nächsten Stand der Seite (sofort)
  const [meldung, setMeldung] = useState<Meldung | undefined>(start.meldung)
  const zeige = (m: Meldung) => {
    const neu = meldung === m ? undefined : m
    setMeldung(neu)
    speicher.current?.setzeMeldung(neu)
  }
  const aenderung = (s: Seite) => {
    const neu = seitenRef.current.map((x, i) => (i === nr ? s : x))
    seitenRef.current = neu
    setSeiten(neu)
    setGeaendert(true)
    speicher.current?.melde(start.gruppe ? neu : s)
  }
  // Bilder des Aufgabenblatts bzw. der verteilten Seite zählen nicht mit: die acht Fotos sind die eigenen
  const vorlageSeite = kontext.daten.vorlage ?? kontext.daten.verteilen?.seiten.find((x) => x.id === seiten[nr]?.id)
  // Gruppe wechseln nur, solange noch nichts geschrieben ist
  const wechseln = beiGruppeWechseln && !geaendert && start.stand === 0 && !aus ? () => beiGruppeWechseln(seitenRef.current) : undefined
  // bekommen alle dieselben Seiten (nur eine Gruppe), steht kein Gruppenname da
  const fuerAlle = istFuerAlle(kontext.daten.verteilen)
  const gruppenName = start.gruppe && !fuerAlle ? kontext.daten.verteilen?.gruppen.find((g) => g.id === start.gruppe)?.name : undefined
  return (
    <Tafel
      key={`${start.gruppe ?? ''}/${nr}`}
      gast
      schueler={{
        seite: seiten[nr],
        titel: kontext.daten.klasse || 'Mitmachen',
        beiAenderung: aenderung,
        gesperrt: aus,
        maxBilder: MAX_SCHUELER_BILDER + (vorlageSeite?.elemente.filter((e) => e.art === 'bild').length ?? 0),
        gesperrtText: sende === 'verloren' ? 'Dieser Name wird auf einem anderen Gerät benutzt.' : 'Die Zeit ist um. Deine Seite ist gespeichert.',
        speicherText: zeitUm && sende !== 'verloren' ? 'Die Zeit ist um' : SPEICHER_TEXT[sende],
        kopfzeile: (
          <>
            {mehrere && (
              <nav className="schueler-blaettern" aria-label={fuerAlle ? 'Deine Seiten' : 'Seiten deiner Gruppe'}>
                <button type="button" className="kopf-knopf" disabled={nr === 0} aria-label="Vorige Seite" onClick={() => setNr(nr - 1)}>
                  <Symbol name="links" />
                </button>
                <span role="status" aria-label={`Seite ${nr + 1} von ${seiten.length}`}>
                  <span className="lang" aria-hidden="true">Seite {nr + 1} von {seiten.length}</span>
                  <span className="kurz" aria-hidden="true">{nr + 1}/{seiten.length}</span>
                </span>
                <button type="button" className="kopf-knopf" disabled={nr >= seiten.length - 1} aria-label="Nächste Seite" onClick={() => setNr(nr + 1)}>
                  <Symbol name="rechts" />
                </button>
              </nav>
            )}
            <p className="schueler-kopfzeile">
              <strong>{platzName(start.platz)}</strong>
              {gruppenName && <span className="schueler-gruppenname"> · {gruppenName}</span>}
              <Restzeit ende={kontext.ende} beiDrei={() => void speicher.current?.sendeJetzt()} beiNull={() => setZeitUm(true)} />
            </p>
            {material}
            <div className="schueler-meldung" role="group" aria-label="Der Lehrkraft zeigen">
              <button type="button" className="f-knopf" aria-pressed={meldung === 'fertig'} disabled={aus} aria-label="Fertig" title="Der Lehrkraft zeigen: Ich bin fertig" onClick={() => zeige('fertig')}>
                <Symbol name="haken" />
                <span className="lang">Fertig</span>
              </button>
              <button type="button" className="f-knopf" aria-pressed={meldung === 'hilfe'} disabled={aus} aria-label="Ich brauche Hilfe" title="Der Lehrkraft zeigen: Ich brauche Hilfe" onClick={() => zeige('hilfe')}>
                <Symbol name="hand" />
                <span className="lang">Hilfe</span>
              </button>
            </div>
            <button
              type="button"
              className="f-knopf schueler-pdf"
              disabled={pdfStand.laeuft}
              aria-label={mehrere ? 'Deine Seiten als PDF' : 'Deine Seite als PDF'}
              title={(teilbar ? 'Als PDF teilen, z. B. an GoodNotes' : 'Als PDF speichern') + (mehrere ? (fuerAlle ? ' (alle deine Seiten)' : ' (alle Seiten deiner Gruppe)') : '')}
              onClick={() => void alsPdf()}
            >
              <Symbol name={teilbar ? 'teilen' : 'pdfSpeichern'} />
              <span className="lang">{pdfStand.laeuft ? 'PDF …' : 'PDF'}</span>
            </button>
            {pdfStand.text && (
              <span className="schueler-pdf-stand" role="status">
                {pdfStand.text}
              </span>
            )}
            {wechseln && (
              <button type="button" className="f-knopf schueler-wechseln" aria-label="Andere Gruppe" title="Andere Gruppe wählen (nur, solange du noch nichts geschrieben hast)" onClick={wechseln}>
                <span className="lang">Andere Gruppe</span>
                <span className="kurz">Gruppe</span>
              </button>
            )}
          </>
        ),
      }}
    />
  )
}

/** Senden ohne Seite der Tafel (Zettel einschicken, Abstimmen): Speicher anlegen, beim Verlassen sofort senden */
function useAbgabe(code: string, kontext: Kontext, start: Start, setSende: (s: SendeStand) => void) {
  const speicher = useRef<AbgabeSpeicher | null>(null)
  useEffect(() => {
    const s = erzeugeAbgabeSpeicher({ code, platz: start.platz.platz, hash: start.hash, schluessel: kontext.schluessel, stand0: start.stand, beiStand: setSende })
    speicher.current = s
    const jetzt = () => void s.sendeJetzt()
    const sichtbar = () => document.visibilityState === 'hidden' && jetzt()
    document.addEventListener('visibilitychange', sichtbar)
    window.addEventListener('pagehide', jetzt)
    return () => {
      document.removeEventListener('visibilitychange', sichtbar)
      window.removeEventListener('pagehide', jetzt)
      s.stoppe()
      speicher.current = null
    }
  }, [code, start, kontext.schluessel, setSende])
  return speicher
}

// ---------- Abstimmen (Punkte auf Zettel der Tafel verteilen) ----------
function Punkten({ code, kontext, start, abstimmen, material }: { code: string; kontext: Kontext; start: Start; abstimmen: Abstimmen; material?: ReactNode }) {
  const [sende, setSende] = useState<SendeStand>('bereit')
  const [zeitUm, setZeitUm] = useZeitUm(kontext.ende)
  const [v, setV] = useState<Verteilung>(() => stimmenAus(start.seite, abstimmen))
  const speicher = useAbgabe(code, kontext, start, setSende)
  const aus = zeitUm || sende === 'zeit-um' || sende === 'verloren'
  const rest = abstimmen.punkte - vergeben(v)
  const setze = (id: string, plus: boolean) => {
    if (aus) return
    const neu = setzePunkt(v, id, plus, abstimmen)
    if (neu === v) return
    setV(neu)
    speicher.current?.melde(stimmSeite(start.seite.id, abstimmen, neu)) // gebündelt: mehrere Tipps hintereinander gehen zusammen
  }
  const punkteText = (n: number) => (n === 1 ? '1 Punkt' : `${n} Punkte`)
  return (
    <main className="schueler-seite einschicken abstimmen">
      <p className="schueler-kopfzeile">
        <strong>{platzName(start.platz)}</strong>
        <Restzeit ende={kontext.ende} beiDrei={() => void speicher.current?.sendeJetzt()} beiNull={() => setZeitUm(true)} />
        <span className="einschicken-stand" role="status"> · {zeitUm && sende !== 'verloren' ? 'Die Zeit ist um' : SPEICHER_TEXT[sende]}</span>
        {material}
      </p>
      <h1>{abstimmen.frage || 'Verteile deine Punkte'}</h1>
      <p className="abstimmen-rest" aria-live="polite">
        {aus ? `Du hast ${punkteText(abstimmen.punkte - rest)} vergeben.` : rest > 0 ? `Noch ${punkteText(rest)} von ${abstimmen.punkte} zu vergeben` : 'Alle Punkte vergeben – du kannst sie noch umverteilen.'}
      </p>
      {!aus && abstimmen.punkte > 1 && <p className="klein">Du kannst auch mehrere Punkte auf denselben Zettel setzen. Niemand sieht, wofür du gestimmt hast.</p>}
      {aus && (
        <p className="schueler-hinweis" role="alert">
          {sende === 'verloren' ? 'Dieser Name wird auf einem anderen Gerät benutzt.' : 'Die Zeit ist um. Deine Punkte sind angekommen.'}
        </p>
      )}
      <ul className="einschicken-liste abstimmen-liste">
        {abstimmen.optionen.map((o) => {
          const n = v[o.id] ?? 0
          const kurz = o.text.slice(0, 30)
          return (
            <li key={o.id} style={{ background: hellerTon(o.farbe) }} className={n ? 'hat-punkte' : undefined}>
              <p>{o.text}</p>
              <div className="abstimmen-zeile">
                <button type="button" className="f-knopf abstimmen-knopf" aria-label={`Einen Punkt weg von „${kurz}“`} disabled={aus || n === 0} onClick={() => setze(o.id, false)}>
                  −
                </button>
                <span className="abstimmen-punkte" aria-label={`${punkteText(n)} auf „${kurz}“`}>
                  {Array.from({ length: n }, (_, i) => (
                    <span key={i} className="abstimmen-punkt" aria-hidden="true" />
                  ))}
                  {n === 0 && <span className="klein">keine Punkte</span>}
                </span>
                <button type="button" className="f-knopf abstimmen-knopf" aria-label={`Einen Punkt auf „${kurz}“`} disabled={aus || rest <= 0} onClick={() => setze(o.id, true)}>
                  +
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </main>
  )
}

// ---------- Zettel einschicken (Lehrkraft sammelt Zettel zu einer Frage) ----------
const FARB_NAMEN: Record<string, string> = { '#e68a00': 'Gelb', '#c62828': 'Rosa', '#1b6b43': 'Grün', '#1d4fc4': 'Blau', '#6a1b9a': 'Violett' }

function Einschicken({ code, kontext, start, sammeln, material }: { code: string; kontext: Kontext; start: Start; sammeln: Sammeln; material?: ReactNode }) {
  const [sende, setSende] = useState<SendeStand>('bereit')
  const [zeitUm, setZeitUm] = useZeitUm(kontext.ende)
  const [zettel, setZettel] = useState<Zettel[]>(() => zettelAus(start.seite, sammeln.max))
  const [text, setText] = useState('')
  const [farbe, setFarbe] = useState<string>(SCHUELER_FARBEN[0])
  /** Kennung des Zettels, der gerade geändert wird (null: neuer Zettel) */
  const [aendert, setAendert] = useState<string | null>(null)
  const speicher = useAbgabe(code, kontext, start, setSende)

  const aus = zeitUm || sende === 'zeit-um' || sende === 'verloren'
  /** Neue Liste merken und gleich senden */
  const schicke = (neu: Zettel[]) => {
    setZettel(neu)
    speicher.current?.melde(zettelSeite(start.seite.id, neu))
    void speicher.current?.sendeJetzt()
  }
  const voll = !aendert && zettel.length >= sammeln.max
  const absenden = () => {
    const t = text.trim()
    if (!t || aus) return
    if (aendert) schicke(zettel.map((z) => (z.id === aendert ? { ...z, text: t.slice(0, MAX_ZETTEL_TEXT), farbe } : z)))
    else if (!voll) schicke([...zettel, schuelerZettel(t, farbe)])
    setText('')
    setAendert(null)
  }
  const aendere = (z: Zettel) => {
    setAendert(z.id)
    setText(z.text)
    setFarbe(z.farbe)
  }
  const zurueckziehen = (id: string) => {
    schicke(zettel.filter((z) => z.id !== id))
    if (aendert === id) {
      setAendert(null)
      setText('')
    }
  }

  return (
    <main className="schueler-seite einschicken">
      <p className="schueler-kopfzeile">
        <strong>{platzName(start.platz)}</strong>
        <Restzeit ende={kontext.ende} beiDrei={() => void speicher.current?.sendeJetzt()} beiNull={() => setZeitUm(true)} />
        <span className="einschicken-stand" role="status"> · {zeitUm && sende !== 'verloren' ? 'Die Zeit ist um' : SPEICHER_TEXT[sende]}</span>
        {material}
      </p>
      <h1>{sammeln.frage || 'Schreib deine Idee auf einen Zettel'}</h1>
      <p className="klein">
        {zettel.length} von {sammeln.max} {sammeln.max === 1 ? 'Zettel' : 'Zetteln'} · {sammeln.namen ? 'An der Tafel steht dein Vorname auf dem Zettel.' : 'An der Tafel steht kein Name auf dem Zettel.'}
      </p>
      {aus ? (
        <p className="schueler-hinweis" role="alert">
          {sende === 'verloren' ? 'Dieser Name wird auf einem anderen Gerät benutzt.' : 'Die Zeit ist um. Deine Zettel sind angekommen.'}
        </p>
      ) : (
        <section className="einschicken-neu" aria-label={aendert ? 'Zettel ändern' : 'Neuer Zettel'}>
          <textarea
            className="einschicken-text"
            style={{ background: hellerTon(farbe) }}
            aria-label="Text des Zettels"
            placeholder={voll ? 'Du hast alle Zettel geschrieben. Du kannst einen ändern oder zurückziehen.' : 'Deine Idee …'}
            maxLength={MAX_ZETTEL_TEXT}
            disabled={voll}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="einschicken-farben" role="radiogroup" aria-label="Farbe des Zettels">
            {SCHUELER_FARBEN.map((f) => (
              <button key={f} type="button" role="radio" aria-checked={farbe === f} aria-label={FARB_NAMEN[f]} className="einschicken-farbe" style={{ background: hellerTon(f) }} disabled={voll} onClick={() => setFarbe(f)} />
            ))}
          </div>
          <div className="schueler-knoepfe">
            <button type="button" className="f-knopf haupt" disabled={!text.trim() || voll} onClick={absenden}>
              {aendert ? 'Änderung senden' : 'Senden'}
            </button>
            {aendert && (
              <button type="button" className="f-knopf" onClick={() => (setAendert(null), setText(''))}>
                Abbrechen
              </button>
            )}
          </div>
        </section>
      )}
      {zettel.length > 0 && (
        <section aria-label="Deine Zettel">
          <h2>Deine Zettel</h2>
          <ul className="einschicken-liste">
            {zettel.map((z) => (
              <li key={z.id} style={{ background: hellerTon(z.farbe) }} className={aendert === z.id ? 'aendert' : undefined}>
                <p>{z.text}</p>
                {!aus && (
                  <div className="einschicken-zettelknoepfe">
                    <button type="button" className="f-knopf" aria-label={`„${z.text.slice(0, 30)}“ ändern`} onClick={() => aendere(z)}>
                      Ändern
                    </button>
                    <button type="button" className="f-knopf" aria-label={`„${z.text.slice(0, 30)}“ zurückziehen`} onClick={() => zurueckziehen(z.id)}>
                      Zurückziehen
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
