// Klassen und Tafeln aus der Zeit, als alle Konten auf einem Gerät denselben Speicher hatten: Ließ sich nicht von selbst
// feststellen, wem sie gehören, entscheidet die Lehrkraft. Gezeigt wird vorher nichts daraus (konto.ts).
import { useEffect, useState } from 'react'
import { ungesichertes } from '../speicher/abmelden.ts'
import { altbestandHerrenlos, ordneAltbestandZu, seitenKonto } from '../speicher/konto.ts'

export function Altbestand({ neuLaden = () => window.location.reload() }: { neuLaden?: () => void }) {
  const [da, setDa] = useState(false)
  const [frage, setFrage] = useState(false)
  const [fehler, setFehler] = useState('')
  useEffect(() => {
    let weg = false
    void altbestandHerrenlos().then((x) => !weg && setDa(x))
    return () => {
      weg = true
    }
  }, [])
  if (!da) return null
  if (!seitenKonto())
    return (
      <section className="abgleich-hinweis" aria-label="Ältere Klassen">
        <p>Auf diesem Gerät liegen noch Klassen oder Tafeln ohne Konto. Sie erscheinen wieder, wenn sich die Lehrkraft anmeldet, der sie gehören.</p>
      </section>
    )
  async function zuordnen() {
    // Was in diesem Konto hier schon entstanden ist, muss vorher auf dem Server liegen – danach gilt der ältere Speicher
    if ((await ungesichertes()).length) return setFehler('Bitte zuerst oben das Notenbuch-Passwort eingeben und warten, bis „Klassen synchronisiert“ erscheint.')
    if (ordneAltbestandZu()) neuLaden()
    else setFehler('Das hat nicht geklappt. Bitte die Seite neu laden.')
  }
  return (
    <section className="abgleich-hinweis" aria-label="Ältere Klassen">
      <h2>Ältere Klassen auf diesem Gerät</h2>
      <p>
        Hier liegen Klassen oder Tafeln aus der Zeit, bevor die Konten getrennt wurden. Ordne sie nur zu, wenn <b>du</b> an diesem Gerät schon mit der Tafel gearbeitet hast. Sonst gehören sie einer
        anderen Lehrkraft.
      </p>
      {frage ? (
        <div className="reihe" role="group" aria-label="Zuordnen bestätigen">
          <span className="rueckfrage">Gehören sie wirklich dir? Sie kommen dann in dein Konto.</span>
          <button type="button" className="f-knopf haupt" onClick={() => void zuordnen()}>
            Ja, meine Klassen
          </button>
          <button type="button" className="f-knopf" onClick={() => setFrage(false)}>
            Nein
          </button>
        </div>
      ) : (
        <button type="button" className="f-knopf" onClick={() => setFrage(true)}>
          Meinem Konto zuordnen
        </button>
      )}
      {fehler && (
        <p className="fehler" role="alert">
          {fehler}
        </p>
      )}
    </section>
  )
}
