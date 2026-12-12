// Knopf „Unterricht“ in der Kopfzeile der Tafel (SPEC-unterricht-steuern, Etappen S2 und S7): von der Tafel aus die
// anderen Anwendungen der Plattform starten. Schnellstart (S7): „Quizzo“ bzw. „Klassenfunk“ listet die eigenen Quizze bzw.
// Präsentationen; Antippen startet das Spiel bzw. die Sitzung sofort, und der neue Tab zeigt gleich die Lobby mit QR-Code
// und PIN. Läuft in der Klasse eine Mitmachen-Freigabe, bekommt sie die Klassenfunk-PIN automatisch. Nichts wird in die
// Tafel eingebettet (Entscheidung vom 18.11.2026); Quizzo und Klassenfunk bleiben unverändert.
import { useEffect, useMemo, useRef, useState } from 'react'
import { filtereAngebote, lernangebotAdresse, stufeAusKlasse } from '../kern/material.ts'
import { klassenfunkLeiten, pruefePraesentationen, pruefeSitzungen, type Praesentation } from '../kern/klassenfunk.ts'
import { filtereNachTitel, mitRueckweg, pruefeQuizze, pruefeSpielStart, quizModus, quizzoLeiten, sortiereQuizze, TEAMS_MAX, TEAMS_MIN, type Quiz } from '../kern/quizzo.ts'
import { ladeLernangebote, type Angebotsliste } from '../speicher/lernangebote.ts'
import { klassenfunkAnFreigabe } from '../speicher/freigabe.ts'
import { fehlerText, istAngemeldet, ladeKlassenfunkPraesentationen, ladeQuizze, merkeQuizBenutzt, starteKlassenfunk, starteQuizzo } from '../speicher/server.ts'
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
}

type Ansicht = 'start' | 'lernen' | 'quizzo' | 'klassenfunk'
type Liste<T> = { stand: 'laedt' } | { stand: 'abgemeldet' } | { stand: 'fehler'; text: string } | { stand: 'da'; eintraege: T[] }

const neuerTab = (adresse: string) => void window.open(adresse, '_blank', 'noopener')

/** Leeren Tab schon beim Tippen öffnen – nach dem Warten auf den Server sperrt der Browser (v. a. Safari) ihn sonst */
function leererTab(): Window | null {
  const tab = window.open('', '_blank')
  if (tab) tab.opener = null
  return tab
}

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

export function Unterrichtwahl({ klassenName, klasseId }: Props) {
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
  const knopf = useRef<HTMLButtonElement>(null)
  const feld = useRef<HTMLDivElement>(null)
  const offen = lage !== null
  const stufe = klassenName ? stufeAusKlasse(klassenName) : null
  const quizze = useEigeneListe<Quiz>(offen && ansicht === 'quizzo', ladeQuizListe)
  const praes = useEigeneListe<Praesentation>(offen && ansicht === 'klassenfunk', ladePraesListe)

  const zeige = (a: Ansicht) => {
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
    const tab = leererTab()
    setStartet(id)
    setStartFehler('')
    try {
      const adresse = await los()
      if (tab && !tab.closed) {
        tab.location.href = adresse
        schliessen()
      } else setGesperrt({ titel, adresse })
    } catch (e) {
      tab?.close()
      setStartFehler(fehlerText(e))
    } finally {
      setStartet(null)
    }
  }

  const starteQuiz = (q: Quiz) =>
    starte(q.id, q.titel, async () => {
      const m = quizModus(teams)
      const spiel = pruefeSpielStart(await starteQuizzo(q.id, m.modus, m.modus === 'team' ? m.teams : null))
      if (!spiel) throw new Error('Quizzo hat kein Spiel gestartet.')
      void merkeQuizBenutzt(q.id)
      return mitRueckweg(quizzoLeiten(spiel), klasseId)
    })

  const startePraesentation = (p: Praesentation) =>
    starte(p.id, p.titel, async () => {
      const s = pruefeSitzungen([{ ...((await starteKlassenfunk(p.id)) as object), titel: p.titel }])[0]
      if (!s) throw new Error('Der Klassenfunk hat keine Sitzung gestartet.')
      if (klasseId) await klassenfunkAnFreigabe(klasseId, s.pin)
      return mitRueckweg(klassenfunkLeiten(s.id), klasseId)
    })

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
              <li key={x.id}>
                <button type="button" className="unterricht-eintrag" disabled={startet !== null} aria-label={`„${x.titel}“ starten`} onClick={() => beiStart(x)}>
                  <Symbol name={art === 'quizzo' ? 'quiz' : 'funk'} />
                  <span>
                    <strong>{x.titel}</strong>
                    <small>{startet === x.id ? 'Startet …' : x.ordner ? x.ordner : 'Antippen startet – QR-Code im neuen Tab'}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {gefiltert.length > TREFFER && <p className="unterricht-hinweis">{gefiltert.length - TREFFER} weitere – Suche eingrenzen.</p>}
        <button type="button" className="unterricht-eintrag unterricht-app" onClick={tippe(() => neuerTab(art === 'quizzo' ? QUIZZO_LEITEN : KLASSENFUNK_LEITEN))}>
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
      <button ref={knopf} type="button" className="kopf-knopf kopf-unterricht" aria-label="Unterricht" aria-expanded={offen} title="Unterricht: Klassenfunk, Quizzo, Lernangebot am Beamer" onClick={umschalten}>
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
                  <small>Im neuen Tab – auf die Schülergeräte über „Mitmachen“ → „Material“</small>
                </span>
              </button>
            </>
          ) : (
            <>
              <div className="unterricht-kopf">
                <button type="button" className="kopf-knopf" aria-label="Zurück" onClick={() => zeige('start')}>
                  <Symbol name="links" />
                </button>
                <p className="feld-titel">Lernangebot am Beamer</p>
              </div>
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
                    <li key={a.ordner}>
                      <button type="button" className="unterricht-eintrag" onClick={tippe(() => neuerTab(lernangebotAdresse(a.ordner)))}>
                        <span>
                          <strong>{a.titel}</strong>
                          {a.text && <small>{a.text}</small>}
                        </span>
                      </button>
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
