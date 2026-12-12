// Feld „Als Stunde speichern“ (SPEC-stunden-und-startknoepfe, Etappe D; Entscheidung der Lehrkraft: von–bis mit
// Vorschau). Titel, Seiten von–bis (voreingestellt: alle), kleine Vorschauen der gewählten Seiten, Hinweise zum
// Datenschutz – die Datei ist nicht verschlüsselt. Gepackt und gespeichert wird in `Tafel.tsx`.
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { benutzteDateien, type Format, type Seite } from '../kern/modell.ts'
import { seitenBereich, seitenMitNamen } from '../kern/stunde.ts'
import { Vorschau } from './Seitenuebersicht.tsx'

/** So viele Vorschauen zeigt das Feld höchstens (der Rest wird gezählt) */
const VORSCHAUEN = 12

type Props = {
  seiten: Seite[]
  format: Format
  titel: string
  /** Namen der Klasse (Klassentafel) – für den Hinweis, wenn sie auf einer Seite stehen */
  namen?: readonly { vorname: string; nachname: string }[]
  teilbar: boolean
  beiSpeichern: (von: number, bis: number, titel: string, teilen: boolean) => void
  beiSchliessen: () => void
}

export function Stundenfeld({ seiten, format, titel: vorTitel, namen = [], teilbar, beiSpeichern, beiSchliessen }: Props) {
  const [titel, setTitel] = useState(vorTitel)
  const [von, setVon] = useState(1)
  const [bis, setBis] = useState(seiten.length)
  const feld = useRef<HTMLDivElement>(null)
  const kennung = useId()
  const bereich = seitenBereich(von, bis, seiten.length)
  const gewaehlt = useMemo(() => seiten.slice(bereich.von - 1, bereich.bis), [seiten, bereich.von, bereich.bis])
  const bilder = useMemo(() => benutzteDateien(gewaehlt).size, [gewaehlt])
  const mitNamen = useMemo(() => seitenMitNamen(gewaehlt, namen).map((n) => n + bereich.von - 1), [gewaehlt, namen, bereich.von])
  const nummern = seiten.map((_, i) => i + 1)

  const schliessen = useRef(beiSchliessen)
  schliessen.current = beiSchliessen
  useEffect(() => {
    feld.current?.querySelector<HTMLInputElement>('input')?.focus()
    const taste = (e: KeyboardEvent) => e.key === 'Escape' && schliessen.current()
    window.addEventListener('keydown', taste)
    return () => window.removeEventListener('keydown', taste)
  }, [])

  const speichern = (teilen: boolean) => beiSpeichern(bereich.von, bereich.bis, titel.trim() || vorTitel, teilen)
  const anzahl = bereich.bis - bereich.von + 1

  return (
    <div className="stunde-huelle" onPointerDown={(e) => e.target === e.currentTarget && beiSchliessen()}>
      <div ref={feld} className="aufklappfeld stundenfeld" role="dialog" aria-modal="true" aria-labelledby={`${kennung}-t`}>
        <p id={`${kennung}-t`} className="feld-titel">
          Als Stunde speichern
        </p>
        <label className="stunde-zeile">
          <span>Titel</span>
          <input className="unterricht-suche" value={titel} maxLength={200} onChange={(e) => setTitel(e.target.value)} placeholder="z. B. Doppelstunde Zellorganellen" />
        </label>
        <div className="stunde-zeile stunde-bereich">
          <label>
            <span>Seite</span>
            <select value={bereich.von} onChange={(e) => setVon(Number(e.target.value))} aria-label="Von Seite">
              {nummern.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>bis</span>
            <select value={bereich.bis} onChange={(e) => setBis(Number(e.target.value))} aria-label="Bis Seite">
              {nummern.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <span className="stunde-zahl">
            {anzahl === 1 ? '1 Seite' : `${anzahl} Seiten`}
            {bilder > 0 && ` · ${bilder === 1 ? '1 Bild' : `${bilder} Bilder`} bzw. PDF-Seiten`}
          </span>
        </div>
        <ol className="stunde-vorschau" aria-label="Gewählte Seiten">
          {gewaehlt.slice(0, VORSCHAUEN).map((s, i) => (
            <li key={s.id}>
              <Vorschau seite={s} format={format} breite={96} />
              <small>{bereich.von + i}</small>
            </li>
          ))}
          {anzahl > VORSCHAUEN && <li className="stunde-mehr">+ {anzahl - VORSCHAUEN}</li>}
        </ol>
        {mitNamen.length > 0 && (
          <p className="unterricht-hinweis stunde-warnung" role="alert">
            Auf {mitNamen.length === 1 ? `Seite ${mitNamen[0]}` : `den Seiten ${mitNamen.join(', ')}`} stehen Namen aus der Klasse. Die Datei ist nicht verschlüsselt – Namen besser vorher entfernen.
          </p>
        )}
        <p className="unterricht-hinweis">Die Datei ist nicht verschlüsselt. Vornamen an eingeschickten Zetteln werden weggelassen; Start-Knöpfe starten nur in deinem Konto.</p>
        <div className="stunde-knoepfe">
          <button type="button" className="f-knopf" onClick={beiSchliessen}>
            Abbrechen
          </button>
          {teilbar && (
            <button type="button" className="f-knopf" onClick={() => speichern(true)}>
              Teilen …
            </button>
          )}
          <button type="button" className="f-knopf haupt" onClick={() => speichern(false)}>
            Speichern
          </button>
        </div>
      </div>
    </div>
  )
}
