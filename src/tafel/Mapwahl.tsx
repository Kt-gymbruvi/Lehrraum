// Knopf „Map“ in der rechten Leiste (SPEC-maps): Mindmap oder Concept Map anlegen. Das Feld öffnet sich links neben
// der Leiste wie „Hintergrund“. Etappe K1: Mindmap; Etappe K2: Concept Map mit Leitfrage und Begriffspool.
import { useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { MAX_THEMA } from '../kern/mindmap.ts'
import { begriffsListe, MAX_BEGRIFFE, MAX_LEITFRAGE } from '../kern/conceptmap.ts'
import { useSchliessenDraussen } from './handballen.ts'
import { Symbol } from '../ui/Symbol.tsx'

type Props = {
  /** Mindmap mit diesem Thema in der Mitte der Ansicht anlegen */
  beiMindmap: (thema: string) => void
  /** Concept Map mit Leitfrage (darf leer sein) und Begriffspool in der Mitte der Ansicht anlegen */
  beiConceptMap: (leitfrage: string, begriffe: string[]) => void
}

export function Mapwahl({ beiMindmap, beiConceptMap }: Props) {
  const [lage, setLage] = useState<{ rechts: number; oben: number } | null>(null)
  const [thema, setThema] = useState('')
  const [leitfrage, setLeitfrage] = useState('')
  const [begriffe, setBegriffe] = useState('')
  const liste = begriffsListe(begriffe)
  const zuViele = begriffe.split(/\r?\n/).filter((z) => z.trim()).length > MAX_BEGRIFFE
  const knopf = useRef<HTMLButtonElement>(null)
  const feld = useRef<HTMLDivElement>(null)
  const offen = lage !== null

  useSchliessenDraussen(offen, () => [feld.current, knopf.current], () => setLage(null))

  const umschalten = () => {
    if (offen) return setLage(null)
    const leiste = knopf.current?.closest('aside')?.getBoundingClientRect()
    const r = knopf.current?.getBoundingClientRect()
    setLage({ rechts: window.innerWidth - (leiste?.left ?? window.innerWidth - 100) + 8, oben: Math.max(8, Math.min(r?.top ?? 8, window.innerHeight - 560)) })
  }

  const anlegen = (e: FormEvent) => {
    e.preventDefault()
    const t = thema.trim()
    if (!t) return
    beiMindmap(t)
    setThema('')
    setLage(null)
  }
  const anlegenConcept = (e: FormEvent) => {
    e.preventDefault()
    beiConceptMap(leitfrage.trim(), liste)
    setLeitfrage('')
    setBegriffe('')
    setLage(null)
  }

  return (
    <>
      <button ref={knopf} type="button" className="leisten-knopf mit-text" aria-label="Map" aria-expanded={offen} title="Mindmap oder Concept Map anlegen" onClick={umschalten}>
        <Symbol name="map" />
        <span>Map</span>
      </button>
      {lage &&
        createPortal(
          <div ref={feld} className="aufklappfeld mapfeld" role="dialog" aria-label="Map anlegen" style={{ right: lage.rechts, top: lage.oben, maxHeight: window.innerHeight - lage.oben - 8 }}>
            <form className="map-kachel" onSubmit={anlegen} aria-label="Mindmap">
              <div className="map-kopf">
                <Symbol name="map" />
                <div>
                  <p className="map-name">Mindmap</p>
                  <p className="feld-hinweis">Ein Thema in der Mitte, Äste und Unterpunkte – ordnet sich von selbst.</p>
                </div>
              </div>
              <label className="map-eingabe">
                <span>Thema</span>
                <input value={thema} onChange={(e) => setThema(e.target.value)} placeholder="z. B. Fotosynthese" maxLength={MAX_THEMA} autoComplete="off" autoFocus enterKeyHint="done" />
              </label>
              <button type="submit" className="f-knopf haupt breit" disabled={!thema.trim()}>
                Anlegen
              </button>
            </form>
            <form className="map-kachel" onSubmit={anlegenConcept} aria-label="Concept Map">
              <div className="map-kopf">
                <Symbol name="conceptmap" />
                <div>
                  <p className="map-name">Concept Map</p>
                  <p className="feld-hinweis">Begriffe mit beschrifteten Pfeilen verbinden – Querverbindungen erlaubt.</p>
                </div>
              </div>
              <label className="map-eingabe">
                <span>Leitfrage (optional)</span>
                <input value={leitfrage} onChange={(e) => setLeitfrage(e.target.value)} placeholder="z. B. Wie baut die Pflanze Zucker auf?" maxLength={MAX_LEITFRAGE} autoComplete="off" />
              </label>
              <label className="map-eingabe">
                <span>Begriffe (einer pro Zeile, optional)</span>
                <textarea value={begriffe} onChange={(e) => setBegriffe(e.target.value)} rows={5} placeholder={'Chloroplast\nLicht\nGlucose'} />
              </label>
              <p className="feld-hinweis" aria-live="polite">
                {zuViele ? `Höchstens ${MAX_BEGRIFFE} Begriffe – der Rest wird weggelassen.` : liste.length ? `${liste.length} Begriff${liste.length === 1 ? '' : 'e'} für den Begriffspool` : 'Ohne Begriffe: ein leerer Begriff zum Losschreiben.'}
              </p>
              <button type="submit" className="f-knopf haupt breit">
                Anlegen
              </button>
            </form>
          </div>,
          document.body,
        )}
    </>
  )
}
