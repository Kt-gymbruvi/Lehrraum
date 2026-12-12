// Material auf der Schülerseite (SPEC-unterricht-steuern, Etappe M3): Knopf „Material“ in der Kopfzeile und das
// Lernangebot als Blatt über der eigenen Seite. Die Seite darunter bleibt, was geschrieben ist, wird weiter gespeichert.
// Die Adresse entsteht nur aus dem geprüften Ordnernamen (`materialAdresse`), nie aus einer Angabe des Servers.
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { materialAdresse } from '../kern/material.ts'
import { klassenfunkBeitritt } from '../kern/klassenfunk.ts'
import { quizzoBeitritt } from '../kern/quizzo.ts'
import { ladeLernangebote } from '../speicher/lernangebote.ts'
import { Symbol } from '../ui/Symbol.tsx'

export function MaterialKnopf({ anzahl, neu, beiTippen }: { anzahl: number; neu: boolean; beiTippen: () => void }) {
  return (
    <button
      type="button"
      className={neu ? 'f-knopf schueler-material neu' : 'f-knopf schueler-material'}
      aria-label={neu ? `Material (${anzahl}, neu)` : `Material (${anzahl})`}
      title="Material von der Lehrkraft"
      onClick={beiTippen}
    >
      <Symbol name="buch" />
      <span className="lang">Material</span>
      {neu && <span className="schueler-material-punkt" aria-hidden="true" />}
    </button>
  )
}

/** Titel der Lernangebote (aus `angebote.js`); ohne Liste gilt der Ordnername */
function useTitel(brauche: boolean): Map<string, string> {
  const [titel, setTitel] = useState<Map<string, string>>(new Map())
  useEffect(() => {
    if (!brauche || titel.size > 0) return
    let weg = false
    ladeLernangebote().then(
      (l) => !weg && setTitel(new Map(l.angebote.map((a) => [a.ordner, a.titel]))),
      () => undefined,
    )
    return () => {
      weg = true
    }
  }, [brauche, titel])
  return titel
}

/** Kennungen von Klassenfunk und Quizzo in der Liste (kein gültiger Ordnername, können also nicht mit einem Angebot zusammenfallen) */
export const KLASSENFUNK = ':klassenfunk'
export const QUIZZO = ':quizzo'

/** Blatt über der Seite: Liste (bei mehreren) oder das Angebot, der Klassenfunk bzw. Quizzo selbst */
export function MaterialBlatt({ ordner: angebote, klassenfunk, quizzo, gezeigt, beiZeigen, beiSchliessen }: { ordner: string[]; /** PIN eines laufenden Klassenfunks */ klassenfunk?: string | null; /** PIN eines laufenden Quiz */ quizzo?: string | null; gezeigt: string | 'liste'; beiZeigen: (o: string) => void; beiSchliessen: () => void }) {
  const titel = useTitel(angebote.length > 0)
  const ordner = [...(quizzo ? [QUIZZO] : []), ...(klassenfunk ? [KLASSENFUNK] : []), ...angebote]
  const name = (o: string) => (o === KLASSENFUNK ? 'Klassenfunk' : o === QUIZZO ? 'Quizzo' : (titel.get(o) ?? o))
  const adresse = (o: string) => (o === KLASSENFUNK && klassenfunk ? klassenfunkBeitritt(klassenfunk) : o === QUIZZO && quizzo ? quizzoBeitritt(quizzo) : materialAdresse(o))
  const zurueck = gezeigt !== 'liste' && ordner.length > 1 ? () => beiZeigen('liste') : beiSchliessen
  return createPortal(
    <div className="schueler-materialblatt" role="dialog" aria-modal="true" aria-label={gezeigt === 'liste' ? 'Material' : name(gezeigt)}>
      <div className="schueler-materialleiste">
        <button type="button" className="f-knopf" onClick={zurueck}>
          <Symbol name="links" />
          {gezeigt !== 'liste' && ordner.length > 1 ? 'Material' : 'Zurück zum Blatt'}
        </button>
        <strong>{gezeigt === 'liste' ? 'Material' : name(gezeigt)}</strong>
        {gezeigt !== 'liste' && ordner.length > 1 && (
          <button type="button" className="f-knopf" onClick={beiSchliessen}>
            Zurück zum Blatt
          </button>
        )}
      </div>
      {gezeigt === 'liste' ? (
        <ul className="schueler-materialliste" aria-label="Material von der Lehrkraft">
          {ordner.map((o) => (
            <li key={o}>
              <button type="button" className="f-knopf" onClick={() => beiZeigen(o)}>
                <Symbol name={o === KLASSENFUNK ? 'funk' : o === QUIZZO ? 'quiz' : 'buch'} />
                <span>{name(o)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <iframe className="schueler-materialrahmen" src={adresse(gezeigt)} title={name(gezeigt)} />
      )}
    </div>,
    document.body,
  )
}

/** Hinweis unten, sobald die Lehrkraft einen Klassenfunk bzw. ein Quiz startet; „Später“ – dann über „Material“ erreichbar */
export function KlassenfunkHinweis({ art = 'klassenfunk', beiOeffnen, beiSpaeter }: { art?: 'klassenfunk' | 'quizzo'; beiOeffnen: () => void; beiSpaeter: () => void }) {
  const quiz = art === 'quizzo'
  return createPortal(
    <div className="schueler-funkhinweis" role="status" aria-label={quiz ? 'Quiz gestartet' : 'Klassenfunk gestartet'}>
      <Symbol name={quiz ? 'quiz' : 'funk'} />
      <span>{quiz ? 'Das Quiz ist gestartet.' : 'Der Klassenfunk ist gestartet.'}</span>
      <button type="button" className="f-knopf haupt" onClick={beiOeffnen}>
        {quiz ? 'Zum Quizzo' : 'Zum Klassenfunk'}
      </button>
      <button type="button" className="f-knopf" onClick={beiSpaeter}>
        Später
      </button>
    </div>,
    document.body,
  )
}
