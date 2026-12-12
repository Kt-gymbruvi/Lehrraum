// Klassenfunk aus der Tafel (Lehrkraft, im Fenster „Mitmachen“, solange die Zeit läuft; SPEC-unterricht-steuern, Etappe S):
// Präsentation wählen → Sitzung starten → Beamer-Ansicht im neuen Tab; die PIN geht an die Schülergeräte der Freigabe.
import { useEffect, useState } from 'react'
import { klassenfunkLeiten, pruefePraesentationen, pruefeSitzungen, type KlassenfunkSitzung, type Praesentation } from '../kern/klassenfunk.ts'
import { mitRueckweg } from '../kern/quizzo.ts'
import { fehlerText, ladeKlassenfunkPraesentationen, ladeKlassenfunkSitzungen, starteKlassenfunk } from '../speicher/server.ts'
import { Symbol } from '../ui/Symbol.tsx'

type Props = {
  /** Klasse der Tafel: Quizzo bzw. Klassenfunk zeigen damit „‹ Tafel“ (Etappe S8) */
  klasseId?: string
  /** PIN an der Freigabe (vom Server), sonst null */
  pin: string | null
  arbeitet: boolean
  /** PIN an der Freigabe setzen oder entfernen; wirft bei einem Fehler */
  beiPin: (pin: string | null) => Promise<void>
}

/** Öffnet die Beamer-Ansicht; das Fenster wird schon beim Tippen geöffnet, sonst sperrt der Browser es nach dem Warten */
function neuerTab(): Window | null {
  return window.open('', '_blank')
}

export function Klassenfunkwahl({ klasseId, pin, arbeitet, beiPin }: Props) {
  const [offen, setOffen] = useState(false)
  const [praes, setPraes] = useState<Praesentation[] | null>(null)
  const [laufend, setLaufend] = useState<KlassenfunkSitzung[]>([])
  const [fehler, setFehler] = useState('')
  const [startet, setStartet] = useState(false)

  // Liste laden, sobald sie gebraucht wird (Auswahl offen oder PIN gesetzt – für „Am Beamer öffnen“)
  const brauche = offen || pin !== null
  useEffect(() => {
    if (!brauche) return
    let weg = false
    Promise.all([ladeKlassenfunkPraesentationen(), ladeKlassenfunkSitzungen()]).then(
      ([p, s]) => {
        if (weg) return
        setPraes(pruefePraesentationen(p))
        setLaufend(pruefeSitzungen(s))
        setFehler('')
      },
      (e) => !weg && setFehler(fehlerText(e)),
    )
    return () => {
      weg = true
    }
  }, [brauche, pin])

  const aktiv = pin ? laufend.find((s) => s.pin === pin) : undefined

  async function starte(p: Praesentation) {
    const tab = neuerTab()
    setStartet(true)
    setFehler('')
    try {
      const s = pruefeSitzungen([{ ...(await starteKlassenfunk(p.id) as object), titel: p.titel }])[0]
      if (!s) throw new Error('Der Klassenfunk hat keine Sitzung gestartet.')
      setLaufend((l) => [s, ...l])
      if (tab) tab.location.href = mitRueckweg(klassenfunkLeiten(s.id), klasseId)
      await beiPin(s.pin)
      setOffen(false)
    } catch (e) {
      tab?.close()
      setFehler(fehlerText(e))
    } finally {
      setStartet(false)
    }
  }

  async function holeDazu(s: KlassenfunkSitzung) {
    setFehler('')
    try {
      await beiPin(s.pin)
      setOffen(false)
    } catch (e) {
      setFehler(fehlerText(e))
    }
  }

  const zeigeAmBeamer = (s: KlassenfunkSitzung) => {
    const tab = neuerTab()
    if (tab) tab.location.href = mitRueckweg(klassenfunkLeiten(s.id), klasseId)
  }

  return (
    <section className="fg-material" aria-label="Klassenfunk">
      <div className="fg-leiste">
        <h2>Klassenfunk</h2>
        {pin ? (
          <span className="klein">
            {aktiv ? `„${aktiv.titel}“` : 'Klassenfunk'} · PIN {pin} – die Schüler sehen „Zum Klassenfunk“.
          </span>
        ) : (
          <span className="klein">Präsentation starten: Beamer-Ansicht im neuen Tab, die Schüler kommen ohne neuen QR-Code hinein.</span>
        )}
        {pin && aktiv && (
          <button type="button" className="f-knopf" onClick={() => zeigeAmBeamer(aktiv)}>
            Am Beamer öffnen
          </button>
        )}
        {pin && (
          <button type="button" className="f-knopf" disabled={arbeitet} onClick={() => void beiPin(null).catch((e) => setFehler(fehlerText(e)))}>
            Für Schüler ausblenden
          </button>
        )}
        {!pin && (
          <button type="button" className={offen ? 'f-knopf haupt' : 'f-knopf'} aria-expanded={offen} onClick={() => setOffen(!offen)}>
            <Symbol name="funk" />
            {offen ? 'Auswahl schließen' : 'Klassenfunk starten'}
          </button>
        )}
      </div>
      {pin && praes && !aktiv && <p className="klein">Diese Klassenfunk-Sitzung läuft nicht mehr. Blende sie für die Schüler aus.</p>}
      {fehler && (
        <p className="schueler-hinweis" role="alert">
          {fehler}
        </p>
      )}
      {offen && !pin && (
        <div className="fg-material-wahl">
          {!praes && !fehler && <p className="klein">Präsentationen werden geladen …</p>}
          {laufend.length > 0 && (
            <ul className="fg-material-liste" aria-label="Laufende Klassenfunk-Sitzungen">
              {laufend.map((s) => (
                <li key={s.id}>
                  <span>
                    <strong>{s.titel}</strong>
                    <span className="klein"> · läuft schon, PIN {s.pin}</span>
                  </span>
                  <button type="button" className="f-knopf" disabled={arbeitet} aria-label={`Schüler zu „${s.titel}“ holen`} onClick={() => void holeDazu(s)}>
                    Schüler dazuholen
                  </button>
                </li>
              ))}
            </ul>
          )}
          {praes && praes.length === 0 && <p className="klein">Du hast noch keine Präsentation im Klassenfunk.</p>}
          {praes && praes.length > 0 && (
            <ul className="fg-material-liste" aria-label="Präsentationen">
              {praes.map((p) => (
                <li key={p.id}>
                  <strong>{p.titel}</strong>
                  <button type="button" className="f-knopf" disabled={arbeitet || startet} aria-label={`„${p.titel}“ starten`} onClick={() => void starte(p)}>
                    Starten
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
