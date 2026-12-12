// Feld „Bibliothek“ (SPEC-stunden-und-startknoepfe, Etappe B; Datei ▾ → „Bibliothek …“): gespeicherte Stunden mit
// Filter nach Fach und Jahrgang und Suche; je Stunde Einfügen, Bearbeiten (Titel, Fach, Jahrgang) und Löschen.
// Laden, Speichern und Abgleichen übernimmt `Tafel.tsx` – das Feld zeigt nur an und meldet Wünsche.
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { BIB_GRENZEN, bibZeile, filterwerte, gefiltert, geordnet, type BibStunde } from '../kern/bibliothek.ts'
import { Vorschau } from './Seitenuebersicht.tsx'

/** So viele Einträge zeigt die Liste auf einmal (mehr über Filter und Suche) */
const SICHTBAR = 60

type Props = {
  stunden: BibStunde[]
  /** Stand des Abgleichs als kurzer Text, z. B. „Auf allen Geräten“ */
  stand: string
  /** Vorbelegung des Filters (Klassentafel) */
  fach?: string
  jahrgang?: string
  beiEinfuegen: (s: BibStunde) => void
  beiBearbeiten: (id: string, e: { titel: string; fach: string; jahrgang: string }) => void
  beiLoeschen: (id: string) => void
  beiSchliessen: () => void
}

export function Bibliotheksfeld({ stunden, stand, fach: vorFach = '', jahrgang: vorJahrgang = '', beiEinfuegen, beiBearbeiten, beiLoeschen, beiSchliessen }: Props) {
  const faecher = useMemo(() => filterwerte(stunden, 'fach'), [stunden])
  const jahrgaenge = useMemo(() => filterwerte(stunden, 'jahrgang'), [stunden])
  // Vorbelegung nur, wenn es dazu überhaupt Stunden gibt – sonst wäre die Liste ohne Grund leer
  const [fach, setFach] = useState(() => faecher.find((f) => f.toLocaleLowerCase('de') === vorFach.toLocaleLowerCase('de')) ?? '')
  const [jahrgang, setJahrgang] = useState(() => (fach ? (jahrgaenge.find((j) => j === vorJahrgang) ?? '') : ''))
  const [suche, setSuche] = useState('')
  const [bearbeiten, setBearbeiten] = useState<{ id: string; titel: string; fach: string; jahrgang: string } | null>(null)
  const [loeschen, setLoeschen] = useState<string | null>(null)
  const kennung = useId()
  const feld = useRef<HTMLDivElement>(null)

  const alle = geordnet(stunden)
  const liste = gefiltert(stunden, { fach, jahrgang, suche })

  const schliessen = useRef(beiSchliessen)
  schliessen.current = beiSchliessen
  useEffect(() => {
    feld.current?.querySelector<HTMLInputElement>('input[type=search]')?.focus({ preventScroll: true })
    const taste = (e: KeyboardEvent) => e.key === 'Escape' && schliessen.current()
    window.addEventListener('keydown', taste)
    return () => window.removeEventListener('keydown', taste)
  }, [])

  return (
    <div className="stunde-huelle" onPointerDown={(e) => e.target === e.currentTarget && beiSchliessen()}>
      <div ref={feld} className="aufklappfeld stundenfeld bibliotheksfeld" role="dialog" aria-modal="true" aria-labelledby={`${kennung}-t`}>
        <div className="bib-kopf">
          <p id={`${kennung}-t`} className="feld-titel">
            Bibliothek
          </p>
          <span className="bib-stand">{stand}</span>
          <button type="button" className="f-knopf" onClick={beiSchliessen}>
            Fertig
          </button>
        </div>
        {alle.length > 0 && (
          <div className="bib-filter">
            <input type="search" className="unterricht-suche" value={suche} onChange={(e) => setSuche(e.target.value)} placeholder="Suchen" aria-label="Stunden suchen" />
            <select value={fach} onChange={(e) => setFach(e.target.value)} aria-label="Fach">
              <option value="">Alle Fächer</option>
              {faecher.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
            <select value={jahrgang} onChange={(e) => setJahrgang(e.target.value)} aria-label="Jahrgang">
              <option value="">Alle Jahrgänge</option>
              {jahrgaenge.map((j) => (
                <option key={j}>{j}</option>
              ))}
            </select>
          </div>
        )}
        {alle.length === 0 ? (
          <p className="unterricht-hinweis bib-leer">Noch keine Stunden. „Datei ▾ → Als Stunde speichern …“ legt die gewählten Seiten in die Bibliothek.</p>
        ) : liste.length === 0 ? (
          <p className="unterricht-hinweis bib-leer">Keine Stunde passt zu Filter und Suche.</p>
        ) : (
          <ul className="bib-liste" aria-label="Stunden">
            {liste.slice(0, SICHTBAR).map((s) => (
              <li key={s.id} className="bib-eintrag">
                <Vorschau seite={s.seiten[0]} format={s.format} breite={112} />
                {bearbeiten?.id === s.id ? (
                  <form
                    ref={(f) => f?.scrollIntoView?.({ block: 'nearest' })}
                    className="bib-bearbeiten"
                    onSubmit={(e) => {
                      e.preventDefault()
                      beiBearbeiten(s.id, bearbeiten)
                      setBearbeiten(null)
                    }}
                  >
                    <input className="unterricht-suche" aria-label="Titel" value={bearbeiten.titel} maxLength={BIB_GRENZEN.titel} onChange={(e) => setBearbeiten({ ...bearbeiten, titel: e.target.value })} autoFocus />
                    <div className="stunde-paar">
                      <input className="unterricht-suche" aria-label="Fach" placeholder="Fach" value={bearbeiten.fach} maxLength={BIB_GRENZEN.fach} onChange={(e) => setBearbeiten({ ...bearbeiten, fach: e.target.value })} />
                      <input className="unterricht-suche" aria-label="Jahrgang" placeholder="Jahrgang" value={bearbeiten.jahrgang} maxLength={BIB_GRENZEN.jahrgang} onChange={(e) => setBearbeiten({ ...bearbeiten, jahrgang: e.target.value })} />
                    </div>
                    <div className="stunde-knoepfe">
                      <button type="button" className="f-knopf" onClick={() => setBearbeiten(null)}>
                        Abbrechen
                      </button>
                      <button type="submit" className="f-knopf haupt">
                        Übernehmen
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="bib-text">
                    <strong>{s.titel}</strong>
                    <small>{bibZeile(s)}</small>
                    <div className="bib-knoepfe">
                      <button type="button" className="f-knopf haupt" onClick={() => beiEinfuegen(s)} aria-label={`„${s.titel}“ einfügen`}>
                        Einfügen
                      </button>
                      <button
                        type="button"
                        className="f-knopf"
                        aria-label={`„${s.titel}“ bearbeiten`}
                        onClick={() => {
                          setLoeschen(null)
                          setBearbeiten({ id: s.id, titel: s.titel, fach: s.fach, jahrgang: s.jahrgang })
                        }}
                      >
                        Bearbeiten
                      </button>
                      {loeschen === s.id ? (
                        <button type="button" className="f-knopf gefahr" onClick={() => beiLoeschen(s.id)} aria-label={`„${s.titel}“ wirklich löschen`}>
                          Wirklich löschen?
                        </button>
                      ) : (
                        <button type="button" className="f-knopf" onClick={() => setLoeschen(s.id)} aria-label={`„${s.titel}“ löschen`}>
                          Löschen
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </li>
            ))}
            {liste.length > SICHTBAR && <li className="unterricht-hinweis">… und {liste.length - SICHTBAR} weitere – Filter oder Suche benutzen.</li>}
          </ul>
        )}
      </div>
    </div>
  )
}
