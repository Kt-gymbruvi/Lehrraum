// Lupe in der Kopfzeile (Strg + F): Feld zum Suchen von getipptem Text auf allen Seiten. Pfeile (oder Enter /
// Umschalt + Enter) springen von Fund zu Fund – die Tafel wechselt die Seite, führt die Ansicht hin und hebt den
// Fund kurz hervor. Ändert nichts an der Tafel.
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Seite } from '../kern/modell.ts'
import { suche, type Fund } from '../kern/suche.ts'
import { useSchliessenDraussen } from './handballen.ts'
import { Symbol } from '../ui/Symbol.tsx'

type Props = {
  seiten: Seite[]
  offen: boolean
  beiOeffnen: (offen: boolean) => void
  beiSprung: (f: Fund) => void
}

export function Suche({ seiten, offen, beiOeffnen, beiSprung }: Props) {
  const [begriff, setBegriff] = useState('')
  /** gezeigter Fund (−1: noch keiner) */
  const [nr, setNr] = useState(-1)
  const [lage, setLage] = useState<{ links: number; oben: number }>({ links: 8, oben: 64 })
  const knopf = useRef<HTMLButtonElement>(null)
  const feld = useRef<HTMLDivElement>(null)
  const eingabe = useRef<HTMLInputElement>(null)
  const funde = useMemo(() => suche(seiten, begriff), [seiten, begriff])

  useSchliessenDraussen(offen, () => [feld.current, knopf.current], () => beiOeffnen(false))

  useEffect(() => {
    if (!offen) return
    const r = knopf.current?.getBoundingClientRect()
    setLage({ links: Math.max(8, Math.min((r?.left ?? 8) - 8, window.innerWidth - 340)), oben: (r?.bottom ?? 56) + 8 })
    requestAnimationFrame(() => eingabe.current?.select())
  }, [offen])

  const springe = (i: number) => {
    if (!funde.length) return
    const n = (((i % funde.length) + funde.length) % funde.length)
    setNr(n)
    beiSprung(funde[n])
  }

  return (
    <>
      <button ref={knopf} type="button" className="kopf-knopf" aria-label="Suchen" aria-expanded={offen} title="Text auf allen Seiten suchen (Strg + F)" onClick={() => beiOeffnen(!offen)}>
        <Symbol name="lupe" />
      </button>
      {offen && createPortal(
        // an body: die Kopfgruppe hat eine Unschärfe, die ein festes Feld darin einschließen würde
        <div ref={feld} className="aufklappfeld suchfeld" role="search" aria-label="Suchen" style={{ left: lage.links, top: lage.oben }}>
          <input
            ref={eingabe}
            type="search"
            className="such-eingabe"
            placeholder="Text suchen"
            aria-label="Suchbegriff"
            value={begriff}
            enterKeyHint="search"
            onChange={(e) => {
              setBegriff(e.target.value)
              setNr(-1)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                springe(e.shiftKey ? nr - 1 : nr + 1)
              } else if (e.key === 'Escape') {
                e.preventDefault()
                beiOeffnen(false)
              }
            }}
          />
          <span className="such-anzahl" role="status" aria-live="polite">
            {!begriff.trim() ? '' : !funde.length ? 'nichts' : nr < 0 ? (funde.length === 1 ? '1 Fund' : `${funde.length} Funde`) : `${Math.min(nr, funde.length - 1) + 1} / ${funde.length}`}
          </span>
          <button type="button" className="leisten-knopf" aria-label="Voriger Fund" title="Voriger Fund (Umschalt + Enter)" disabled={!funde.length} onClick={() => springe(nr - 1)}>
            <Symbol name="hoch" />
          </button>
          <button type="button" className="leisten-knopf" aria-label="Nächster Fund" title="Nächster Fund (Enter)" disabled={!funde.length} onClick={() => springe(nr + 1)}>
            <Symbol name="runter" />
          </button>
        </div>,
        document.body,
      )}
    </>
  )
}
