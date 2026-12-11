// Knopf „Unterricht“ in der Kopfzeile der Tafel (SPEC-unterricht-steuern, Etappe S2): von der Tafel aus die anderen
// Anwendungen der Plattform starten – Mitmachen (nur in der Tafel einer Klasse), Klassenfunk, Quizzo und ein Lernangebot
// am Beamer. Alles öffnet sich in einem neuen Tab derselben Adresse; nichts wird in die Tafel eingebettet
// (Entscheidung vom 18.11.2026). Schüler ohne zweiten QR-Code: Klassenfunk im Fenster „Mitmachen“ starten.
import { useEffect, useMemo, useRef, useState } from 'react'
import { filtereAngebote, lernangebotAdresse, stufeAusKlasse } from '../kern/material.ts'
import { ladeLernangebote, type Angebotsliste } from '../speicher/lernangebote.ts'
import { fehlerText } from '../speicher/server.ts'
import { useSchliessenDraussen } from './handballen.ts'
import { Symbol } from '../ui/Symbol.tsx'

export const KLASSENFUNK_LEITEN = '/Klassenfunk/#/leiten'
export const QUIZZO_LEITEN = '/Quizzo/#/leiten'
const TREFFER = 12

type Props = {
  /** Name der Klasse (Vorbelegung des Jahrgangs); fehlt in der freien Tafel */
  klassenName?: string
  /** Fenster „Mitmachen“ öffnen – nur in der Tafel einer Klasse */
  beiMitmachen?: () => void
}

const neuerTab = (adresse: string) => void window.open(adresse, '_blank', 'noopener')

export function Unterrichtwahl({ klassenName, beiMitmachen }: Props) {
  const [lage, setLage] = useState<{ rechts: number; oben: number } | null>(null)
  const [ansicht, setAnsicht] = useState<'start' | 'lernen'>('start')
  const [liste, setListe] = useState<Angebotsliste | null>(null)
  const [fehler, setFehler] = useState('')
  const [suche, setSuche] = useState('')
  const [nurJahrgang, setNurJahrgang] = useState(true)
  const knopf = useRef<HTMLButtonElement>(null)
  const feld = useRef<HTMLDivElement>(null)
  const offen = lage !== null
  const stufe = klassenName ? stufeAusKlasse(klassenName) : null

  const schliessen = () => {
    setLage(null)
    setAnsicht('start')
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

  return (
    <>
      <button ref={knopf} type="button" className="kopf-knopf kopf-unterricht" aria-label="Unterricht" aria-expanded={offen} title="Unterricht: Mitmachen, Klassenfunk, Quizzo, Lernangebot am Beamer" onClick={umschalten}>
        <Symbol name="funk" />
      </button>
      {lage && (
        <div ref={feld} className="aufklappfeld unterrichtfeld" role="dialog" aria-label="Unterricht" style={{ right: lage.rechts, top: lage.oben }}>
          {ansicht === 'start' ? (
            <>
              <p className="feld-titel">Unterricht</p>
              {beiMitmachen && (
                <button type="button" className="unterricht-eintrag" onClick={tippe(beiMitmachen)}>
                  <Symbol name="mitmachen" />
                  <span>
                    <strong>Mitmachen</strong>
                    <small>Seiten, Zettel, Abstimmen, Material – ein QR-Code für die Stunde</small>
                  </span>
                </button>
              )}
              {beiMitmachen && (
                <button type="button" className="unterricht-eintrag" onClick={tippe(beiMitmachen)}>
                  <Symbol name="funk" />
                  <span>
                    <strong>Klassenfunk mit Mitmachen</strong>
                    <small>Im Fenster „Mitmachen“ starten – die Schüler kommen ohne neuen QR-Code hinein</small>
                  </span>
                </button>
              )}
              <button type="button" className="unterricht-eintrag" onClick={tippe(() => neuerTab(KLASSENFUNK_LEITEN))}>
                <Symbol name="funk" />
                <span>
                  <strong>{beiMitmachen ? 'Klassenfunk allein' : 'Klassenfunk'}</strong>
                  <small>Im neuen Tab, mit eigener PIN</small>
                </span>
              </button>
              <button type="button" className="unterricht-eintrag" onClick={tippe(() => neuerTab(QUIZZO_LEITEN))}>
                <Symbol name="quiz" />
                <span>
                  <strong>Quizzo</strong>
                  <small>Meine Quizze im neuen Tab</small>
                </span>
              </button>
              <button type="button" className="unterricht-eintrag" onClick={() => setAnsicht('lernen')}>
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
                <button type="button" className="kopf-knopf" aria-label="Zurück" onClick={() => setAnsicht('start')}>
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
