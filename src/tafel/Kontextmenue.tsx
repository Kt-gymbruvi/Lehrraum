// Kleines Menü an der Stelle, an der lange mit dem Finger gedrückt (iPad) oder rechts geklickt wurde (PC):
// Einfügen aus der Zwischenablage, eine Datei wählen, eine Tabelle anlegen – jeweils genau dort.
import { useRef } from 'react'
import { Symbol, type SymbolName } from '../ui/Symbol.tsx'
import { useSchliessenDraussen } from './handballen.ts'

export type Menuepunkt = { name: string; symbol: SymbolName; tun: () => void }

type Props = {
  /** Lage in der Zeichenfläche (Bildschirm-Pixel) */
  links: number
  oben: number
  punkte: Menuepunkt[]
  beiSchliessen: () => void
}

export function Kontextmenue({ links, oben, punkte, beiSchliessen }: Props) {
  const feld = useRef<HTMLDivElement>(null)
  useSchliessenDraussen(true, () => [feld.current], beiSchliessen)
  return (
    <div
      ref={feld}
      className="aufklappfeld kontextmenue"
      role="menu"
      aria-label="Hier einfügen"
      style={{ left: links, top: oben }}
      onPointerDown={(e) => e.stopPropagation()} // Tippen im Menü zeichnet nicht auf der Tafel
      onContextMenu={(e) => {
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      {punkte.map((p) => (
        <button
          key={p.name}
          type="button"
          role="menuitem"
          className="kontext-knopf"
          onClick={() => {
            // erst ausführen, dann schließen: Safari erlaubt das Lesen der Zwischenablage nur direkt im Antippen
            p.tun()
            beiSchliessen()
          }}
        >
          <Symbol name={p.symbol} />
          <span>{p.name}</span>
        </button>
      ))}
    </div>
  )
}

/** Höhe und Breite des Menüs (Bildschirm-Pixel), um es in der Fläche zu halten */
export const menueMass = (anzahl: number): [number, number] => [272, anzahl * 56 + 12]
