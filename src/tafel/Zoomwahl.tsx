// Zoom in der Kopfzeile: nur die Anzeige „47 %“. Ein Tipp öffnet ein kleines Menü – ganzes Blatt (bzw. Ansicht
// zurücksetzen), 100 %, vergrößern, verkleinern. Das Menü bleibt beim Vergrößern/Verkleinern offen, damit man mehrmals
// tippen kann. Zoomen mit zwei Fingern geht wie immer; die Kopfzeile spart zwei Knöpfe.
import { useRef, useState } from 'react'
import { useSchliessenDraussen } from './handballen.ts'
import { Symbol } from '../ui/Symbol.tsx'

type Props = {
  zoom: number
  /** Feste Seite? Dann heißt „zurücksetzen“ „Ganzes Blatt zeigen“. */
  blatt: boolean
  beiZoom: (faktor: number) => void
  beiZurueck: () => void
}

export function Zoomwahl({ zoom, blatt, beiZoom, beiZurueck }: Props) {
  const [lage, setLage] = useState<{ rechts: number; oben: number } | null>(null)
  const knopf = useRef<HTMLButtonElement>(null)
  const feld = useRef<HTMLDivElement>(null)
  const offen = lage !== null
  const prozent = Math.round(zoom * 100)

  useSchliessenDraussen(offen, () => [feld.current, knopf.current], () => setLage(null))

  const umschalten = () => {
    if (offen) return setLage(null)
    const r = knopf.current?.getBoundingClientRect()
    setLage({ rechts: Math.max(8, window.innerWidth - (r?.right ?? window.innerWidth - 8)), oben: (r?.bottom ?? 56) + 8 })
  }
  const zurueckName = blatt ? 'Ganzes Blatt zeigen' : 'Ansicht zurücksetzen'

  return (
    <>
      <button ref={knopf} type="button" className="kopf-knopf breit kopf-menue" aria-label={`Zoom ${prozent} %`} aria-haspopup="menu" aria-expanded={offen} title="Zoom: ganzes Blatt, 100 %, vergrößern, verkleinern" onClick={umschalten}>
        {prozent} %
        <Symbol name="runter" />
      </button>
      {lage && (
        <div ref={feld} className="aufklappfeld menuefeld zoomfeld" role="menu" aria-label="Zoom" style={{ right: lage.rechts, top: lage.oben }}>
          <button
            type="button"
            role="menuitem"
            className="unterricht-eintrag"
            onClick={() => {
              setLage(null)
              beiZurueck()
            }}
          >
            <Symbol name="leistenZeigen" />
            <span>{zurueckName}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="unterricht-eintrag"
            disabled={prozent === 100}
            onClick={() => {
              setLage(null)
              beiZoom(1 / zoom)
            }}
          >
            <span className="zoom-zahl" aria-hidden="true">1:1</span>
            <span>Originalgröße (100 %)</span>
          </button>
          <div className="zoom-schritte">
            <button type="button" role="menuitem" className="kopf-knopf" aria-label="Verkleinern" onClick={() => beiZoom(1 / 1.25)}>
              −
            </button>
            <span aria-live="polite">{prozent} %</span>
            <button type="button" role="menuitem" className="kopf-knopf" aria-label="Vergrößern" onClick={() => beiZoom(1.25)}>
              +
            </button>
          </div>
        </div>
      )}
    </>
  )
}
