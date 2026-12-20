// QR-Code eines Lernangebots groß über der Tafel: Die Schüler scannen ihn mit dem Handy und öffnen das Angebot selbst.
// Nur Anzeige – die Adresse ist die öffentliche Seite des Angebots (kein Schüler- oder Klassenbezug). Schließen: Knopf, Esc oder Tipp daneben.
import { useEffect, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import { qrPfad } from '../kern/qrcode.ts'
import { Symbol } from '../ui/Symbol.tsx'

type Props = { titel: string; adresse: string; beiSchliessen: () => void }

/** Adresse ohne „https://“ – so lässt sie sich notfalls abtippen */
const kurz = (a: string) => a.replace(/^https?:\/\//, '')

export function Qrkarte({ titel, adresse, beiSchliessen }: Props) {
  const zu = useRef<HTMLButtonElement>(null)
  useEffect(() => zu.current?.focus(), [])
  const qr = useMemo(() => {
    try {
      return qrPfad(adresse)
    } catch {
      return null
    }
  }, [adresse])
  return createPortal(
    <div
      className="qrkarte"
      role="dialog"
      aria-modal="true"
      aria-label={`QR-Code: ${titel}`}
      onPointerDown={(e) => {
        e.stopPropagation()
        if (e.target === e.currentTarget) beiSchliessen()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          beiSchliessen()
        }
      }}
    >
      <div className="qrkarte-rahmen">
        <div className="qrkarte-kopf">
          <p className="qrkarte-titel">
            <strong>{titel}</strong>
            <small>Zum Öffnen auf dem eigenen Gerät scannen</small>
          </p>
          <button ref={zu} type="button" className="kopf-knopf qrkarte-zu" aria-label="QR-Code schließen" title="Schließen (Esc)" onClick={beiSchliessen}>
            <Symbol name="schliessen" />
          </button>
        </div>
        <div className="qrkarte-bild">
          {qr ? (
            <svg viewBox={`0 0 ${qr.groesse} ${qr.groesse}`} role="img" aria-label={`QR-Code zu ${kurz(adresse)}`} shapeRendering="crispEdges">
              <rect width={qr.groesse} height={qr.groesse} fill="#ffffff" />
              <path d={qr.pfad} fill="#000000" />
            </svg>
          ) : (
            <p role="alert">Der QR-Code ließ sich nicht erzeugen.</p>
          )}
        </div>
        <p className="qrkarte-adresse">{kurz(adresse)}</p>
      </div>
    </div>,
    document.body,
  )
}
