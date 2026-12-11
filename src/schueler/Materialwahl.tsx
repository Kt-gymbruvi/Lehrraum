// Material freigeben (Lehrkraft, im Fenster „Mitmachen“, solange die Zeit läuft): Lernangebote der Startseite auf
// die Schülergeräte schieben – an alle oder bei „Seiten verteilen“ an eine Gruppe (SPEC-unterricht-steuern, Etappe M2).
import { useEffect, useMemo, useState } from 'react'
import { MAX_MATERIAL, filtereAngebote, materialHinzu, materialWeg, type Lernangebot, type Material } from '../kern/material.ts'
import { ladeLernangebote, type Angebotsliste } from '../speicher/lernangebote.ts'
import { fehlerText } from '../speicher/server.ts'
import { Symbol } from '../ui/Symbol.tsx'

const ALLE = ''
const TREFFER = 30

type Props = {
  material: Material[]
  /** Gruppen bei „Seiten verteilen“ (sonst keine Wahl der Empfänger) */
  gruppen?: { id: string; name: string }[]
  /** Jahrgang der Klasse als Vorbelegung des Filters */
  stufe: string | null
  arbeitet: boolean
  beiAendern: (neu: Material[]) => void
}

export function Materialwahl({ material, gruppen = [], stufe, arbeitet, beiAendern }: Props) {
  const [offen, setOffen] = useState(false)
  const [liste, setListe] = useState<Angebotsliste | null>(null)
  const [fehler, setFehler] = useState('')
  const [fach, setFach] = useState(ALLE)
  const [jahrgang, setJahrgang] = useState(stufe ?? ALLE)
  const [suche, setSuche] = useState('')
  const [an, setAn] = useState(ALLE)

  // Liste erst laden, wenn sie gebraucht wird (Auswahl offen oder schon Material da – für die Titel)
  const brauche = offen || material.length > 0
  useEffect(() => {
    if (!brauche || liste) return
    let weg = false
    ladeLernangebote().then(
      (l) => !weg && (setListe(l), setFehler('')),
      (e) => !weg && setFehler(fehlerText(e)),
    )
    return () => {
      weg = true
    }
  }, [brauche, liste])

  const nachOrdner = useMemo(() => new Map((liste?.angebote ?? []).map((a) => [a.ordner, a])), [liste])
  const treffer = useMemo(() => (liste ? filtereAngebote(liste.angebote, { fach: fach || null, stufe: jahrgang || null, suche }) : []), [liste, fach, jahrgang, suche])
  const gruppenName = (id?: string) => (id === undefined ? 'für alle' : `nur ${gruppen.find((g) => g.id === id)?.name ?? 'eine Gruppe'}`)
  const empfaenger = an === ALLE ? undefined : an
  const schonDa = (a: Lernangebot) => material.some((m) => m.ordner === a.ordner && (m.gruppe === undefined || m.gruppe === empfaenger))
  const voll = material.length >= MAX_MATERIAL

  return (
    <section className="fg-material" aria-label="Material für die Schüler">
      <div className="fg-leiste">
        <h2>Material</h2>
        <span className="klein">Lernangebote erscheinen auf den Schülergeräten unter „Material“ (nach höchstens 5 Sekunden).</span>
        <button type="button" className={offen ? 'f-knopf haupt' : 'f-knopf'} aria-expanded={offen} onClick={() => setOffen(!offen)}>
          <Symbol name="buch" />
          {offen ? 'Auswahl schließen' : 'Material freigeben'}
        </button>
      </div>

      {material.length > 0 && (
        <ul className="fg-material-liste" aria-label="Freigegebenes Material">
          {material.map((m) => (
            <li key={m.ordner + (m.gruppe ?? '')}>
              <span>
                <strong>{nachOrdner.get(m.ordner)?.titel ?? m.ordner}</strong>
                <span className="klein"> · {gruppenName(m.gruppe)}</span>
              </span>
              <button type="button" className="f-knopf" disabled={arbeitet} onClick={() => beiAendern(materialWeg(material, m))}>
                Zurücknehmen
              </button>
            </li>
          ))}
        </ul>
      )}

      {offen && (
        <div className="fg-material-wahl">
          {fehler && (
            <p className="schueler-hinweis" role="alert">
              {fehler}
            </p>
          )}
          {!liste && !fehler && <p className="klein">Lernangebote werden geladen …</p>}
          {liste && (
            <>
              <div className="fg-wechsel">
                <label>
                  <span className="klein">Fach</span>
                  <select value={fach} onChange={(e) => setFach(e.target.value)} aria-label="Fach">
                    <option value={ALLE}>Alle Fächer</option>
                    {liste.faecher.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="klein">Jahrgang</span>
                  <select value={jahrgang} onChange={(e) => setJahrgang(e.target.value)} aria-label="Jahrgang">
                    <option value={ALLE}>Alle Jahrgänge</option>
                    {liste.stufen.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="klein">Suche</span>
                  <input type="search" value={suche} onChange={(e) => setSuche(e.target.value)} placeholder="Titel oder Stichwort" aria-label="Lernangebote durchsuchen" />
                </label>
                {gruppen.length > 0 && (
                  <label>
                    <span className="klein">An wen?</span>
                    <select value={an} onChange={(e) => setAn(e.target.value)} aria-label="Empfänger">
                      <option value={ALLE}>Alle</option>
                      {gruppen.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              {voll && <p className="klein">Höchstens {MAX_MATERIAL} Einträge – nimm erst etwas zurück.</p>}
              {treffer.length === 0 ? (
                <p className="klein">Kein Lernangebot passt zu diesem Filter.</p>
              ) : (
                <ul className="fg-material-liste" aria-label="Lernangebote">
                  {treffer.slice(0, TREFFER).map((a) => (
                    <li key={a.ordner}>
                      <span>
                        <strong>{a.titel}</strong>
                        {a.text && <span className="klein"> · {a.text}</span>}
                      </span>
                      <button type="button" className="f-knopf" disabled={arbeitet || voll || schonDa(a)} aria-label={`${a.titel} freigeben`} onClick={() => beiAendern(materialHinzu(material, a.ordner, empfaenger))}>
                        {schonDa(a) ? 'Freigegeben' : 'Freigeben'}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {treffer.length > TREFFER && <p className="klein">{treffer.length - TREFFER} weitere – Filter oder Suche eingrenzen.</p>}
            </>
          )}
        </div>
      )}
    </section>
  )
}
