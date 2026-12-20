// Knopf „Map“ in der rechten Leiste (SPEC-maps): Mindmap oder Concept Map anlegen. Das Feld öffnet sich links neben
// der Leiste wie „Hintergrund“. Etappe K1: Mindmap; die Concept Map folgt mit K2 (Kachel ausgegraut).
import { useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { MAX_THEMA } from '../kern/mindmap.ts'
import { useSchliessenDraussen } from './handballen.ts'
import { Symbol } from '../ui/Symbol.tsx'

type Props = {
  /** Mindmap mit diesem Thema in der Mitte der Ansicht anlegen */
  beiMindmap: (thema: string) => void
}

export function Mapwahl({ beiMindmap }: Props) {
  const [lage, setLage] = useState<{ rechts: number; oben: number } | null>(null)
  const [thema, setThema] = useState('')
  const knopf = useRef<HTMLButtonElement>(null)
  const feld = useRef<HTMLDivElement>(null)
  const offen = lage !== null

  useSchliessenDraussen(offen, () => [feld.current, knopf.current], () => setLage(null))

  const umschalten = () => {
    if (offen) return setLage(null)
    const leiste = knopf.current?.closest('aside')?.getBoundingClientRect()
    const r = knopf.current?.getBoundingClientRect()
    setLage({ rechts: window.innerWidth - (leiste?.left ?? window.innerWidth - 100) + 8, oben: Math.max(8, Math.min(r?.top ?? 8, window.innerHeight - 360)) })
  }

  const anlegen = (e: FormEvent) => {
    e.preventDefault()
    const t = thema.trim()
    if (!t) return
    beiMindmap(t)
    setThema('')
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
            <div className="map-kachel" aria-label="Concept Map" aria-disabled="true">
              <div className="map-kopf">
                <Symbol name="conceptmap" />
                <div>
                  <p className="map-name">Concept Map <span className="map-folgt">folgt</span></p>
                  <p className="feld-hinweis">Begriffe mit beschrifteten Pfeilen verbinden. Bis dahin: Zettel mit den Plus-Griffen.</p>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
