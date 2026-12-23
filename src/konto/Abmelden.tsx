// #/abmelden – hierher führt „Abmelden“ auf der Startseite: sichert alles, meldet ab und räumt das Gerät auf.
// Bleibt etwas ungesichert, wird gewarnt; ohne Antwort meldet die Seite nach 30 Sekunden trotzdem ab (die Lehrkraft
// könnte den PC schon verlassen haben). Gelöscht wird dabei nichts, was nicht auf dem Server liegt.
import { useEffect, useRef, useState } from 'react'
import { meldeAbUndRaeumeAuf, sichereAlles } from '../speicher/abmelden.ts'
import { seitenKonto } from '../speicher/konto.ts'
import '../klassen/klassen.css'

const SEKUNDEN = 30
const zurStartseite = () => window.location.replace('/')

export default function Abmelden({ fertig = zurStartseite }: { fertig?: () => void }) {
  const [offen, setOffen] = useState<string[] | null>(null) // null = arbeitet noch
  const [rest, setRest] = useState(SEKUNDEN)
  const gestartet = useRef(false)

  async function ab() {
    setOffen(null)
    await meldeAbUndRaeumeAuf()
    fertig()
  }
  async function sichern() {
    setOffen(null)
    const nochOffen = await sichereAlles().catch(() => ['Daten auf diesem Gerät'])
    if (!nochOffen.length) return ab()
    setRest(SEKUNDEN)
    setOffen(nochOffen)
  }
  useEffect(() => {
    if (gestartet.current) return
    gestartet.current = true
    if (seitenKonto()) void sichern()
    else void ab()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (!offen) return
    if (rest <= 0) return void ab()
    const uhr = setTimeout(() => setRest(rest - 1), 1000)
    return () => clearTimeout(uhr)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offen, rest])

  return (
    <div className="klassen-seite">
      <main>
        <section className="abgleich-hinweis" aria-label="Abmelden">
          <h2>Abmelden</h2>
          {!offen ? (
            <p role="status">Klassen und Tafeln werden gesichert, dann wirst du abgemeldet …</p>
          ) : (
            <>
              <p className="fehler" role="alert">
                Noch nicht gesichert: {offen.join(', ')}.
              </p>
              <p>
                Meldest du dich jetzt ab, bleiben deine Klassen und Tafeln auf diesem Gerät liegen. Zu sehen sind sie erst, wenn du dich hier wieder anmeldest – andere Konten sehen sie nicht.
              </p>
              <p>
                Ohne Antwort wirst du in {rest} {rest === 1 ? 'Sekunde' : 'Sekunden'} abgemeldet.
              </p>
              <div className="reihe">
                <button type="button" className="f-knopf haupt" onClick={() => void sichern()}>
                  Noch einmal sichern
                </button>
                <button type="button" className="f-knopf" onClick={() => void ab()}>
                  Jetzt abmelden
                </button>
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  )
}
