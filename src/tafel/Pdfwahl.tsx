// Knopf „PDF ▾“ in der Kopfzeile: ein beschrifteter Knopf statt dreier Symbole, die man leicht verwechselt.
// Darunter ein Menü: PDF öffnen (jede Seite wird eine Tafelseite), als PDF speichern, als PDF teilen (wenn das Gerät
// teilen kann). Ein Wort ist bei selten gebrauchten Befehlen schneller erfasst als jedes Symbol.
import { useRef, useState } from 'react'
import { useSchliessenDraussen } from './handballen.ts'
import { Symbol } from '../ui/Symbol.tsx'

type Props = {
  /** Läuft gerade ein Import oder Export? Dann ist der Knopf gesperrt. */
  beschaeftigt: boolean
  teilbar: boolean
  beiOeffnen: () => void
  beiSpeichern: () => void
  beiTeilen: () => void
}

export function Pdfwahl({ beschaeftigt, teilbar, beiOeffnen, beiSpeichern, beiTeilen }: Props) {
  const [lage, setLage] = useState<{ rechts: number; oben: number } | null>(null)
  const knopf = useRef<HTMLButtonElement>(null)
  const feld = useRef<HTMLDivElement>(null)
  const offen = lage !== null

  useSchliessenDraussen(offen, () => [feld.current, knopf.current], () => setLage(null))

  const umschalten = () => {
    if (offen) return setLage(null)
    const r = knopf.current?.getBoundingClientRect()
    setLage({ rechts: Math.max(8, window.innerWidth - (r?.right ?? window.innerWidth - 8)), oben: (r?.bottom ?? 56) + 8 })
  }
  const waehle = (tun: () => void) => () => {
    setLage(null)
    tun()
  }

  return (
    <>
      <button ref={knopf} type="button" className="kopf-knopf breit kopf-menue" aria-label="PDF" aria-haspopup="menu" aria-expanded={offen} title="PDF öffnen, speichern oder teilen" disabled={beschaeftigt} onClick={umschalten}>
        PDF
        <Symbol name="runter" />
      </button>
      {lage && (
        <div ref={feld} className="aufklappfeld menuefeld" role="menu" aria-label="PDF" style={{ right: lage.rechts, top: lage.oben }}>
          <button type="button" role="menuitem" className="unterricht-eintrag" onClick={waehle(beiOeffnen)}>
            <Symbol name="pdfOeffnen" />
            <span>
              PDF öffnen …<small>Jede Seite wird eine Tafelseite zum Beschriften</small>
            </span>
          </button>
          <button type="button" role="menuitem" className="unterricht-eintrag" onClick={waehle(beiSpeichern)}>
            <Symbol name="pdfSpeichern" />
            <span>
              Als PDF speichern<small>Alle Seiten in eine Datei</small>
            </span>
          </button>
          {teilbar && (
            <button type="button" role="menuitem" className="unterricht-eintrag" onClick={waehle(beiTeilen)}>
              <Symbol name="teilen" />
              <span>
                Als PDF teilen …<small>Zum Beispiel an Goodnotes oder per Mail</small>
              </span>
            </button>
          )}
        </div>
      )}
    </>
  )
}
