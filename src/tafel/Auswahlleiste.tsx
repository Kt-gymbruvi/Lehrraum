// Kleine Leiste direkt an der Auswahl mit den Befehlen für das Ausgewählte (Spezifikation A8).
// Sie steht unter der Auswahl, sonst darüber (über dem Drehgriff) – nie auf der Auswahl und immer im sichtbaren Bereich.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { DREH_ABSTAND, GRIFF_TREFFER } from '../kern/auswahl.ts'
import type { Rechteck } from '../kern/geometrie.ts'
import { PLUS_ABSTAND, PLUS_ABSTAND_OBEN } from '../kern/verbinder.ts'
import { Symbol, type SymbolName } from '../ui/Symbol.tsx'

/** unter: ein Knopf mit eigener Reihe (z. B. Ausrichten) – Antippen zeigt sie an Stelle der Leiste */
/** text: kurze Beschriftung neben dem Symbol (für die wichtigsten Befehle, z. B. Mindmap „Unterpunkt“) */
export type Befehlsknopf = { name: string; symbol: SymbolName; titel: string; tun: () => void; unter?: Befehlsknopf[]; text?: string }

/** Abstand zu den Griffen und zum Rand der Tafelfläche (Pixel) */
const ABSTAND = 12
const RAND = 8

/** rahmen: der gezeichnete Auswahlrahmen in Pixeln der Tafelfläche; plus: der Block hat Plus-Griffe – die Leiste rückt hinter sie */
export function Auswahlleiste({ rahmen, knoepfe, plus = false }: { rahmen: Rechteck; knoepfe: Befehlsknopf[]; plus?: boolean }) {
  const leiste = useRef<HTMLDivElement>(null)
  const [offen, setOffen] = useState<string | null>(null)
  const unter = offen ? knoepfe.find((k) => k.name === offen)?.unter : undefined
  // Eine andere Auswahl (anderer Rahmen, andere Knöpfe) schließt die Unterreihe
  const schluessel = knoepfe.map((k) => k.name).join('|')
  useEffect(() => setOffen(null), [schluessel])

  useLayoutEffect(() => {
    const el = leiste.current
    const flaeche = el?.parentElement
    if (!el || !flaeche) return
    const [l, o, r, u] = rahmen
    const [b, h] = [el.offsetWidth, el.offsetHeight]
    const [breite, hoehe] = [flaeche.clientWidth, flaeche.clientHeight]
    const [mx, my] = [(l + r) / 2, (o + u) / 2]
    const halb = GRIFF_TREFFER / 2
    // Unter den unteren Griffen (bei kleinen Auswahlen rücken sie nach außen) – oder über dem Drehgriff
    // Mit Plus-Griffen: unter den unteren bzw. über den oberen Plus-Griff, damit er frei bleibt
    const unten = (plus ? u + PLUS_ABSTAND : Math.max(u, my + halb)) + halb + ABSTAND
    const oben = (plus ? o - PLUS_ABSTAND_OBEN : Math.min(o, my - halb) - DREH_ABSTAND) - halb - ABSTAND - h
    const y = unten + h <= hoehe - RAND ? unten : oben >= RAND ? oben : Math.max(RAND, Math.min(unten, hoehe - h - RAND))
    const x = Math.max(RAND, Math.min(mx - b / 2, breite - b - RAND))
    el.style.left = `${Math.round(x)}px`
    el.style.top = `${Math.round(y)}px`
  })

  return (
    <div ref={leiste} className="auswahlleiste" role="toolbar" aria-label="Befehle für die Auswahl">
      {unter ? (
        <>
          <button type="button" className="leisten-knopf" aria-label="Zurück" title="Zurück zu allen Befehlen" onClick={() => setOffen(null)}>
            <Symbol name="links" />
          </button>
          {unter.map((k) => (
            <button key={k.name} type="button" className="leisten-knopf" aria-label={k.name} title={k.titel} onClick={k.tun}>
              <Symbol name={k.symbol} />
            </button>
          ))}
        </>
      ) : (
        knoepfe.map((k) => (
          <button key={k.name} type="button" className={k.text ? 'leisten-knopf mit-beschriftung' : 'leisten-knopf'} aria-label={k.name} title={k.titel} aria-haspopup={k.unter ? 'true' : undefined} onClick={k.unter ? () => setOffen(k.name) : k.tun}>
            <Symbol name={k.symbol} />
            {k.text && <span>{k.text}</span>}
          </button>
        ))
      )}
    </div>
  )
}
