// Knopf „Unterricht“ in der Kopfzeile der Tafel (SPEC-unterricht-steuern, Etappen S2 und S7): von der Tafel aus die
// anderen Anwendungen der Plattform starten. Schnellstart (S7): „Quizzo“ bzw. „Klassenfunk“ listet die eigenen Quizze bzw.
// Präsentationen; Antippen startet das Spiel bzw. die Sitzung sofort, und der neue Tab zeigt gleich die Lobby mit QR-Code
// und PIN. Läuft in der Klasse eine Mitmachen-Freigabe, bekommt sie die Klassenfunk-PIN automatisch. Nichts wird in die
// Tafel eingebettet (Entscheidung vom 18.11.2026); Quizzo und Klassenfunk bleiben unverändert.
// Start-Knöpfe (SPEC-stunden-und-startknoepfe, Etappe K): neben jedem Eintrag legt „Auf die Tafel“ einen Knopf auf die
// Seite, der genau dieses Quiz (mit dem gewählten Modus) bzw. diese Präsentation startet; ist ein Knopf ausgewählt,
// wird er stattdessen neu verknüpft. „Zettel sammeln“ (SPEC-mitmachen-knoepfe, Etappe M1): Frage, Zettel je Schüler und
// Namen beim Planen festlegen; der Knopf startet im Unterricht „Mitmachen“ damit.
import { useEffect, useMemo, useRef, useState } from 'react'
import { filtereAngebote, lernangebotAdresse, stufeAusKlasse } from '../kern/material.ts'
import { pruefePraesentationen, type Praesentation } from '../kern/klassenfunk.ts'
import { filtereNachTitel, mitRueckweg, pruefeQuizze, sortiereQuizze, TEAMS_MAX, TEAMS_MIN, type Quiz } from '../kern/quizzo.ts'
import { MAX_STARTFRAGE, STARTPUNKTE, STARTZETTEL, STARTZETTEL_VORGABE, ZETTEL_KNOPF_ID, type Startknopf, type Startziel } from '../kern/modell.ts'
import type { Startzusatz } from '../kern/startknopf.ts'
import { pruefeZeiten, VIDEO_TITEL, youtubeAusText, zeitText } from '../kern/video.ts'
import { ladeLernangebote, type Angebotsliste } from '../speicher/lernangebote.ts'
import { fehlerText, istAngemeldet, ladeKlassenfunkPraesentationen, ladeQuizze } from '../speicher/server.ts'
import { imNeuenTab, neuerTab, praesentationStarten, quizStarten } from './starten.ts'
import { useSchliessenDraussen } from './handballen.ts'
import { Symbol } from '../ui/Symbol.tsx'

export const KLASSENFUNK_LEITEN = '/Klassenfunk/#/leiten'
export const QUIZZO_LEITEN = '/Quizzo/#/leiten'
const TREFFER = 12
const TEAM_ZAHLEN = Array.from({ length: TEAMS_MAX - TEAMS_MIN + 1 }, (_, i) => TEAMS_MIN + i)

type Props = {
  /** Name der Klasse (Vorbelegung des Jahrgangs); fehlt in der freien Tafel */
  klassenName?: string
  /** Kennung der Klasse: eine laufende Mitmachen-Freigabe bekommt die Klassenfunk-PIN; fehlt in der freien Tafel */
  klasseId?: string
  /** Knopf auf die Tafel legen (fehlt: kein Knopf „Auf die Tafel“, z. B. ohne bearbeitbare Tafel) */
  beiAufTafel?: (ziel: Startziel, id: string, titel: string, zusatz: Startzusatz) => void
  /** Der eine ausgewählte Start-Knopf: „Auf die Tafel“ verknüpft dann ihn neu, statt einen weiteren anzulegen */
  knopf?: Startknopf | null
}

type Ansicht = 'start' | 'lernen' | 'quizzo' | 'klassenfunk' | 'video' | 'zettel'
type Liste<T> = { stand: 'laedt' } | { stand: 'abgemeldet' } | { stand: 'fehler'; text: string } | { stand: 'da'; eintraege: T[] }


/** Lädt eine Liste der eigenen Einträge, sobald die Ansicht offen ist; ohne Anmeldung kein Abruf */
function useEigeneListe<T>(aktiv: boolean, laden: () => Promise<T[]>): Liste<T> {
  const [liste, setListe] = useState<Liste<T>>({ stand: 'laedt' })
  useEffect(() => {
    if (!aktiv) return
    let weg = false
    setListe({ stand: 'laedt' })
    istAngemeldet()
      .then(async (an) => {
        if (weg) return
        if (!an) return setListe({ stand: 'abgemeldet' })
        const eintraege = await laden()
        if (!weg) setListe({ stand: 'da', eintraege })
      })
      .catch((e) => !weg && setListe({ stand: 'fehler', text: fehlerText(e) }))
    return () => {
      weg = true
    }
    // `laden` ist je Ansicht fest (Modulfunktion)
  }, [aktiv, laden])
  return liste
}

const ladeQuizListe = async () => sortiereQuizze(pruefeQuizze(await ladeQuizze()))
const ladePraesListe = async () => pruefePraesentationen(await ladeKlassenfunkPraesentationen())

export function Unterrichtwahl({ klassenName, klasseId, beiAufTafel, knopf: gewaehlterKnopf }: Props) {
  const [lage, setLage] = useState<{ rechts: number; oben: number } | null>(null)
  const [ansicht, setAnsicht] = useState<Ansicht>('start')
  const [liste, setListe] = useState<Angebotsliste | null>(null)
  const [fehler, setFehler] = useState('')
  const [suche, setSuche] = useState('')
  const [nurJahrgang, setNurJahrgang] = useState(true)
  const [teams, setTeams] = useState<number | null>(null)
  const [startet, setStartet] = useState<string | null>(null)
  const [startFehler, setStartFehler] = useState('')
  /** Lobby, deren Tab der Browser gesperrt hat – ein Tipp auf den Knopf öffnet sie */
  const [gesperrt, setGesperrt] = useState<{ titel: string; adresse: string } | null>(null)
  /** Felder der Ansicht „YouTube-Video“ */
  const [vLink, setVLink] = useState('')
  const [vTitel, setVTitel] = useState('')
  const [vVon, setVVon] = useState('')
  const [vBis, setVBis] = useState('')
  const [vFehler, setVFehler] = useState('')
  /** Felder der Ansicht „Zettel sammeln“ */
  const [zFrage, setZFrage] = useState('')
  const [zAnzahl, setZAnzahl] = useState<number>(STARTZETTEL_VORGABE)
  const [zNamen, setZNamen] = useState(false)
  /** danach abstimmen: Punkte je Schüler, 0 = nicht vorbereitet */
  const [zAbstimmen, setZAbstimmen] = useState(0)
  const knopf = useRef<HTMLButtonElement>(null)
  const feld = useRef<HTMLDivElement>(null)
  const offen = lage !== null
  const stufe = klassenName ? stufeAusKlasse(klassenName) : null
  const quizze = useEigeneListe<Quiz>(offen && ansicht === 'quizzo', ladeQuizListe)
  const praes = useEigeneListe<Praesentation>(offen && ansicht === 'klassenfunk', ladePraesListe)

  const zeige = (a: Ansicht) => {
    if (a === 'video') {
      // Ist ein Video-Knopf ausgewählt, stehen seine Angaben schon in den Feldern
      const v = gewaehlterKnopf?.ziel === 'video' ? gewaehlterKnopf : null
      setVLink(v ? `https://youtu.be/${v.zielId}` : '')
      setVTitel(v && v.titel !== VIDEO_TITEL ? v.titel : '')
      setVVon(v?.von ? zeitText(v.von) : '')
      setVBis(v?.bis ? zeitText(v.bis) : '')
      setVFehler('')
    }
    if (a === 'zettel') {
      // Ist ein Zettel-Knopf ausgewählt, stehen seine Einstellungen schon in den Feldern
      const z = gewaehlterKnopf?.ziel === 'zettel' ? gewaehlterKnopf : null
      setZFrage(z?.titel ?? '')
      setZAnzahl(z?.zettel ?? STARTZETTEL_VORGABE)
      setZNamen(z?.namen === true)
      setZAbstimmen(z?.abstimmen ?? 0)
    }
    setAnsicht(a)
    setSuche('')
    setStartFehler('')
    setGesperrt(null)
  }
  const schliessen = () => {
    setLage(null)
    zeige('start')
  }
  useSchliessenDraussen(offen, () => [feld.current, knopf.current], schliessen)

  const umschalten = () => {
    if (offen) return schliessen()
    const r = knopf.current?.getBoundingClientRect()
    setLage({ rechts: Math.max(8, window.innerWidth - (r?.right ?? window.innerWidth - 8)), oben: (r?.bottom ?? 56) + 8 })
  }

  useEffect(() => {
    if (ansicht !== 'lernen' || liste) return
    let weg = false
    ladeLernangebote().then(
      (l) => !weg && (setListe(l), setFehler('')),
      (e) => !weg && setFehler(fehlerText(e)),
    )
    return () => {
      weg = true
    }
  }, [ansicht, liste])

  const treffer = useMemo(() => (liste ? filtereAngebote(liste.angebote, { stufe: nurJahrgang ? stufe : null, suche }) : []), [liste, nurJahrgang, stufe, suche])

  const tippe = (f: () => void) => () => {
    f()
    schliessen()
  }

  /** Gemeinsamer Ablauf: Tab vorab öffnen, starten, Tab auf die Lobby lenken; bei einem Fehler Tab wieder schließen */
  async function starte(id: string, titel: string, los: () => Promise<string>) {
    setStartet(id)
    setStartFehler('')
    try {
      const erg = await imNeuenTab(los)
      if (erg.offen) schliessen()
      else setGesperrt({ titel, adresse: erg.adresse })
    } catch (e) {
      setStartFehler(fehlerText(e))
    } finally {
      setStartet(null)
    }
  }

  const starteQuiz = (q: Quiz) => starte(q.id, q.titel, () => quizStarten(q.id, teams, klasseId))
  const startePraesentation = (p: Praesentation) => starte(p.id, p.titel, () => praesentationStarten(p.id, p.titel, klasseId))
  /** Start-Knopf auf die Tafel legen (bzw. den ausgewählten neu verknüpfen) – das Feld schließt sich */
  const legeAuf = (art: Startziel, x: { id: string; titel: string; fach?: string }) => {
    beiAufTafel?.(art, x.id, x.titel, art === 'quizzo' ? { teams } : art === 'lernangebot' ? { fach: x.fach } : {})
    schliessen()
  }
  const aufTafelText = gewaehlterKnopf ? 'Knopf verknüpfen' : 'Auf die Tafel'
  /** Video-Knopf aus den Feldern anlegen bzw. den ausgewählten Knopf ändern */
  const legeVideoAuf = () => {
    const v = youtubeAusText(vLink)
    if (!v) return setVFehler('Bitte einen Link zu einem YouTube-Video einfügen (youtube.com/watch?v=… oder youtu.be/…).')
    const zeiten = pruefeZeiten(vVon, vBis)
    if ('fehler' in zeiten) return setVFehler(zeiten.fehler)
    // Ohne eigenen Anfang gilt die Startzeit aus dem Link (…?t=90)
    beiAufTafel?.('video', v.id, vTitel.trim() || VIDEO_TITEL, { von: vVon.trim() ? zeiten.von : v.von, bis: zeiten.bis })
    schliessen()
  }

  /** Knopf „Zettel sammeln“ anlegen bzw. den ausgewählten Knopf ändern */
  const legeZettelAuf = () => {
    beiAufTafel?.('zettel', ZETTEL_KNOPF_ID, zFrage, { zettel: zAnzahl, namen: zNamen, abstimmen: zAbstimmen || null })
    schliessen()
  }

  /** Kopf, Suche, Zustände und Liste einer Schnellstart-Ansicht */
  function schnellstart<T extends { id: string; titel: string; ordner?: string | null }>(art: 'quizzo' | 'klassenfunk', l: Liste<T>, beiStart: (x: T) => void) {
    const name = art === 'quizzo' ? 'Quizzo' : 'Klassenfunk'
    const gefiltert = l.stand === 'da' ? filtereNachTitel(l.eintraege, suche) : []
    return (
      <>
        <div className="unterricht-kopf">
          <button type="button" className="kopf-knopf" aria-label="Zurück" onClick={() => zeige('start')}>
            <Symbol name="links" />
          </button>
          <p className="feld-titel">{art === 'quizzo' ? 'Quiz starten' : 'Klassenfunk starten'}</p>
        </div>
        {beiAufTafel && l.stand === 'da' && l.eintraege.length > 0 && (
          <p className="unterricht-hinweis">
            {gewaehlterKnopf
              ? `Ausgewählter Knopf „${gewaehlterKnopf.titel || 'Ohne Titel'}“: „Knopf verknüpfen“ legt fest, was er startet.`
              : '„Auf die Tafel“ legt einen Start-Knopf auf die Seite – im Unterricht startet ein Tipp darauf sofort.'}
          </p>
        )}
        {l.stand === 'da' && l.eintraege.length > 0 && (
          <input type="search" className="unterricht-suche" value={suche} onChange={(e) => setSuche(e.target.value)} placeholder="Titel suchen" aria-label={art === 'quizzo' ? 'Quizze durchsuchen' : 'Präsentationen durchsuchen'} />
        )}
        {art === 'quizzo' && l.stand === 'da' && l.eintraege.length > 0 && (
          <div className="unterricht-modus" role="group" aria-label="Spielmodus">
            <button type="button" className="unterricht-pille" aria-pressed={teams === null} onClick={() => setTeams(null)}>
              Einzeln
            </button>
            <span className="unterricht-modus-text" aria-hidden="true">
              Teams
            </span>
            {TEAM_ZAHLEN.map((n) => (
              <button key={n} type="button" className="unterricht-pille unterricht-zahl" aria-pressed={teams === n} aria-label={`${n} Teams`} onClick={() => setTeams(n)}>
                {n}
              </button>
            ))}
          </div>
        )}
        {l.stand === 'laedt' && <p className="unterricht-hinweis">{art === 'quizzo' ? 'Quizze' : 'Präsentationen'} werden geladen …</p>}
        {l.stand === 'abgemeldet' && <p className="unterricht-hinweis">Nicht angemeldet. Melde dich in {name} an – danach erscheinen hier deine {art === 'quizzo' ? 'Quizze' : 'Präsentationen'}.</p>}
        {l.stand === 'fehler' && (
          <p className="unterricht-hinweis" role="alert">
            {l.text}
          </p>
        )}
        {l.stand === 'da' && l.eintraege.length === 0 && <p className="unterricht-hinweis">Du hast in {name} noch {art === 'quizzo' ? 'kein Quiz' : 'keine Präsentation'}.</p>}
        {l.stand === 'da' && l.eintraege.length > 0 && gefiltert.length === 0 && <p className="unterricht-hinweis">Nichts passt zur Suche.</p>}
        {startFehler && (
          <p className="unterricht-hinweis" role="alert">
            {startFehler}
          </p>
        )}
        {gesperrt && (
          <button type="button" className="unterricht-eintrag unterricht-gesperrt" onClick={tippe(() => neuerTab(gesperrt.adresse))}>
            <Symbol name={art === 'quizzo' ? 'quiz' : 'funk'} />
            <span>
              <strong>Lobby von „{gesperrt.titel}“ öffnen</strong>
              <small>Läuft schon – der Browser hat den neuen Tab gesperrt.</small>
            </span>
          </button>
        )}
        {gefiltert.length > 0 && (
          <ul className="unterricht-liste" aria-label={art === 'quizzo' ? 'Quizze' : 'Präsentationen'}>
            {gefiltert.slice(0, TREFFER).map((x) => (
              <li key={x.id} className={beiAufTafel ? 'unterricht-zeile' : undefined}>
                <button type="button" className="unterricht-eintrag" disabled={startet !== null} aria-label={`„${x.titel}“ starten`} onClick={() => beiStart(x)}>
                  <Symbol name={art === 'quizzo' ? 'quiz' : 'funk'} />
                  <span>
                    <strong>{x.titel}</strong>
                    <small>{startet === x.id ? 'Startet …' : x.ordner ? x.ordner : 'Antippen startet – QR-Code im neuen Tab'}</small>
                  </span>
                </button>
                {beiAufTafel && (
                  <button
                    type="button"
                    className="unterricht-auftafel"
                    aria-label={`${aufTafelText}: „${x.titel}“${art === 'quizzo' ? (teams ? `, ${teams} Teams` : ', Einzeln') : ''}`}
                    title={gewaehlterKnopf ? 'Den ausgewählten Knopf mit diesem Eintrag verknüpfen' : 'Als Start-Knopf auf die Seite legen – ein Tipp darauf startet im Unterricht sofort'}
                    onClick={() => legeAuf(art, x)}
                  >
                    <Symbol name={gewaehlterKnopf ? 'haken' : 'plus'} />
                    <small>{aufTafelText}</small>
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {gefiltert.length > TREFFER && <p className="unterricht-hinweis">{gefiltert.length - TREFFER} weitere – Suche eingrenzen.</p>}
        <button type="button" className="unterricht-eintrag unterricht-app" onClick={tippe(() => neuerTab(mitRueckweg(art === 'quizzo' ? QUIZZO_LEITEN : KLASSENFUNK_LEITEN, klasseId)))}>
          <span>
            <strong>{name} öffnen</strong>
            <small>{art === 'quizzo' ? 'Bearbeiten, Aufgaben, Duell – im neuen Tab' : 'Präsentationen bearbeiten – im neuen Tab'}</small>
          </span>
        </button>
      </>
    )
  }

  return (
    <>
      <button ref={knopf} type="button" className="kopf-knopf kopf-unterricht" aria-label="Unterricht" aria-expanded={offen} title="Unterricht: Klassenfunk, Quizzo, Lernangebot am Beamer, Zettel sammeln, YouTube-Video" onClick={umschalten}>
        <Symbol name="funk" />
      </button>
      {lage && (
        <div ref={feld} className="aufklappfeld unterrichtfeld" role="dialog" aria-label="Unterricht" style={{ right: lage.rechts, top: lage.oben }}>
          {ansicht === 'quizzo' ? (
            schnellstart('quizzo', quizze, (q) => void starteQuiz(q))
          ) : ansicht === 'klassenfunk' ? (
            schnellstart('klassenfunk', praes, (p) => void startePraesentation(p))
          ) : ansicht === 'start' ? (
            <>
              <p className="feld-titel">Unterricht</p>
              <button type="button" className="unterricht-eintrag" onClick={() => zeige('quizzo')}>
                <Symbol name="quiz" />
                <span>
                  <strong>Quizzo</strong>
                  <small>Quiz wählen – startet sofort, QR-Code im neuen Tab</small>
                </span>
              </button>
              <button type="button" className="unterricht-eintrag" onClick={() => zeige('klassenfunk')}>
                <Symbol name="funk" />
                <span>
                  <strong>Klassenfunk</strong>
                  <small>{klasseId ? 'Präsentation wählen – QR-Code im neuen Tab, bei laufendem Mitmachen auch auf die Schülergeräte' : 'Präsentation wählen – startet sofort, QR-Code im neuen Tab'}</small>
                </span>
              </button>
              <button type="button" className="unterricht-eintrag" onClick={() => zeige('lernen')}>
                <Symbol name="buch" />
                <span>
                  <strong>Lernangebot am Beamer</strong>
                  <small>Im neuen Tab oder als Knopf auf die Tafel – auf die Schülergeräte über „Mitmachen“ → „Material“</small>
                </span>
              </button>
              {beiAufTafel && (
                <button type="button" className="unterricht-eintrag" onClick={() => zeige('zettel')}>
                  <Symbol name="zettel" />
                  <span>
                    <strong>Zettel sammeln</strong>
                    <small>Frage vorbereiten – ein Tipp auf den Knopf startet „Mitmachen“, die Schüler schicken Zettel</small>
                  </span>
                </button>
              )}
              {beiAufTafel && (
                <button type="button" className="unterricht-eintrag" onClick={() => zeige('video')}>
                  <Symbol name="video" />
                  <span>
                    <strong>YouTube-Video</strong>
                    <small>Als Knopf auf die Tafel – ein Tipp spielt es groß ab, auf Wunsch nur einen Ausschnitt</small>
                  </span>
                </button>
              )}
            </>
          ) : ansicht === 'zettel' ? (
            <form
              className="unterricht-video"
              aria-label="Zettel sammeln vorbereiten"
              onSubmit={(e) => {
                e.preventDefault()
                legeZettelAuf()
              }}
            >
              <div className="unterricht-kopf">
                <button type="button" className="kopf-knopf" aria-label="Zurück" onClick={() => zeige('start')}>
                  <Symbol name="links" />
                </button>
                <p className="feld-titel">Zettel sammeln</p>
              </div>
              <p className="unterricht-hinweis">
                {gewaehlterKnopf?.ziel === 'zettel'
                  ? 'Ändert den ausgewählten Knopf „Zettel sammeln“.'
                  : gewaehlterKnopf
                    ? `Der ausgewählte Knopf „${gewaehlterKnopf.titel || 'Ohne Titel'}“ sammelt danach Zettel.`
                    : klasseId
                      ? 'Legt einen Knopf auf die Seite. Ein Tipp darauf startet „Mitmachen“ mit dieser Frage – die Zettel kommen später als Abschnitt auf die Tafel.'
                      : 'Legt einen Knopf auf die Seite. Er startet in der Tafel einer Klasse „Mitmachen“ mit dieser Frage – zum Beispiel, wenn die Seite als Stunde dorthin kommt.'}
              </p>
              <label className="unterricht-feld">
                <span>Frage an die Klasse</span>
                <input className="unterricht-suche" value={zFrage} onChange={(e) => setZFrage(e.target.value)} placeholder="z. B. Was braucht eine Pflanze zum Wachsen?" maxLength={MAX_STARTFRAGE} autoComplete="off" />
              </label>
              <div className="unterricht-modus" role="group" aria-label="Zettel je Schüler">
                <span className="unterricht-modus-text" aria-hidden="true">
                  Zettel je Schüler
                </span>
                {STARTZETTEL.map((n) => (
                  <button key={n} type="button" className="unterricht-pille unterricht-zahl" aria-pressed={zAnzahl === n} aria-label={`${n} Zettel je Schüler`} onClick={() => setZAnzahl(n)}>
                    {n}
                  </button>
                ))}
              </div>
              <label className="unterricht-schalter">
                <input type="checkbox" checked={zNamen} onChange={(e) => setZNamen(e.target.checked)} />
                Namen an der Tafel
              </label>
              <label className="unterricht-schalter">
                <input type="checkbox" checked={zAbstimmen > 0} onChange={(e) => setZAbstimmen(e.target.checked ? 3 : 0)} />
                Danach abstimmen
              </label>
              {zAbstimmen > 0 && (
                <div className="unterricht-modus" role="group" aria-label="Punkte je Schüler beim Abstimmen">
                  <span className="unterricht-modus-text" aria-hidden="true">
                    Punkte je Schüler
                  </span>
                  {STARTPUNKTE.map((n) => (
                    <button key={n} type="button" className="unterricht-pille unterricht-zahl" aria-pressed={zAbstimmen === n} aria-label={`${n} ${n === 1 ? 'Punkt' : 'Punkte'} je Schüler`} onClick={() => setZAbstimmen(n)}>
                      {n}
                    </button>
                  ))}
                </div>
              )}
              <button type="submit" className="f-knopf haupt">
                {gewaehlterKnopf ? 'Knopf ändern' : 'Auf die Tafel'}
              </button>
            </form>
          ) : ansicht === 'video' ? (
            <form
              className="unterricht-video"
              onSubmit={(e) => {
                e.preventDefault()
                legeVideoAuf()
              }}
            >
              <div className="unterricht-kopf">
                <button type="button" className="kopf-knopf" aria-label="Zurück" onClick={() => zeige('start')}>
                  <Symbol name="links" />
                </button>
                <p className="feld-titel">YouTube-Video</p>
              </div>
              <p className="unterricht-hinweis">
                {gewaehlterKnopf
                  ? `Ausgewählter Knopf „${gewaehlterKnopf.titel || 'Ohne Titel'}“ spielt danach dieses Video ab.`
                  : 'Legt einen Video-Knopf auf die Seite. Tipp: Ein YouTube-Link lässt sich auch direkt mit Strg + V auf die Tafel einfügen.'}
              </p>
              <label className="unterricht-feld">
                <span>Link zum Video</span>
                <input className="unterricht-suche" value={vLink} onChange={(e) => setVLink(e.target.value)} placeholder="https://youtu.be/…" inputMode="url" autoComplete="off" spellCheck={false} />
              </label>
              <label className="unterricht-feld">
                <span>Titel auf dem Knopf</span>
                <input className="unterricht-suche" value={vTitel} onChange={(e) => setVTitel(e.target.value)} placeholder={VIDEO_TITEL} maxLength={120} />
              </label>
              <div className="unterricht-zeiten">
                <label className="unterricht-feld">
                  <span>Anfang</span>
                  <input className="unterricht-suche" value={vVon} onChange={(e) => setVVon(e.target.value)} placeholder="0:00" inputMode="numeric" autoComplete="off" />
                </label>
                <label className="unterricht-feld">
                  <span>Ende</span>
                  <input className="unterricht-suche" value={vBis} onChange={(e) => setVBis(e.target.value)} placeholder="Schluss" inputMode="numeric" autoComplete="off" />
                </label>
              </div>
              {vFehler && (
                <p className="unterricht-hinweis" role="alert">
                  {vFehler}
                </p>
              )}
              <p className="unterricht-hinweis">Abgespielt wird über youtube-nocookie.com – erst nach dem Tipp und nur auf diesem Gerät, nie auf den Schülergeräten.</p>
              <button type="submit" className="f-knopf haupt">
                {gewaehlterKnopf ? 'Knopf ändern' : 'Auf die Tafel'}
              </button>
            </form>
          ) : (
            <>
              <div className="unterricht-kopf">
                <button type="button" className="kopf-knopf" aria-label="Zurück" onClick={() => zeige('start')}>
                  <Symbol name="links" />
                </button>
                <p className="feld-titel">Lernangebot am Beamer</p>
              </div>
              {beiAufTafel && (
                <p className="unterricht-hinweis">
                  {gewaehlterKnopf
                    ? `Ausgewählter Knopf „${gewaehlterKnopf.titel || 'Ohne Titel'}“: „Knopf verknüpfen“ legt fest, was er öffnet.`
                    : '„Auf die Tafel“ legt einen Knopf auf die Seite – im Unterricht öffnet ein Tipp das Lernangebot am Beamer, bei laufendem Mitmachen auch auf den Schülergeräten.'}
                </p>
              )}
              <input type="search" className="unterricht-suche" value={suche} onChange={(e) => setSuche(e.target.value)} placeholder="Titel oder Stichwort" aria-label="Lernangebote durchsuchen" />
              {stufe && (
                <label className="unterricht-schalter">
                  <input type="checkbox" checked={nurJahrgang} onChange={(e) => setNurJahrgang(e.target.checked)} />
                  Nur passend zum Jahrgang der Klasse
                </label>
              )}
              {fehler && (
                <p className="unterricht-hinweis" role="alert">
                  {fehler}
                </p>
              )}
              {!liste && !fehler && <p className="unterricht-hinweis">Lernangebote werden geladen …</p>}
              {liste && treffer.length === 0 && <p className="unterricht-hinweis">Kein Lernangebot passt.</p>}
              {liste && treffer.length > 0 && (
                <ul className="unterricht-liste" aria-label="Lernangebote">
                  {treffer.slice(0, TREFFER).map((a) => (
                    <li key={a.ordner} className={beiAufTafel ? 'unterricht-zeile' : undefined}>
                      <button type="button" className="unterricht-eintrag" onClick={tippe(() => neuerTab(mitRueckweg(lernangebotAdresse(a.ordner), klasseId)))}>
                        <span>
                          <strong>{a.titel}</strong>
                          {a.text && <small>{a.text}</small>}
                        </span>
                      </button>
                      {beiAufTafel && (
                        <button
                          type="button"
                          className="unterricht-auftafel"
                          aria-label={`${aufTafelText}: „${a.titel}“`}
                          title={gewaehlterKnopf ? 'Den ausgewählten Knopf mit diesem Lernangebot verknüpfen' : 'Als Knopf auf die Seite legen – ein Tipp darauf öffnet es im Unterricht am Beamer und bei laufendem Mitmachen auf den Schülergeräten'}
                          onClick={() => legeAuf('lernangebot', { id: a.ordner, titel: a.titel, fach: a.fach })}
                        >
                          <Symbol name={gewaehlterKnopf ? 'haken' : 'plus'} />
                          <small>{aufTafelText}</small>
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {treffer.length > TREFFER && <p className="unterricht-hinweis">{treffer.length - TREFFER} weitere – Suche eingrenzen.</p>}
            </>
          )}
        </div>
      )}
    </>
  )
}
