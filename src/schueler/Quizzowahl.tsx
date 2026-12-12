// Quizzo über Mitmachen (Lehrkraft, im Fenster „Mitmachen“, solange die Zeit läuft; SPEC-unterricht-steuern, Etappe S9):
// eigenes Quiz wählen → Spiel starten → Lobby im neuen Tab; die Spiel-PIN geht an die Schülergeräte der Freigabe.
// Teams gibt es über „Unterricht“ → Quizzo (die PIN kommt auch dann an die Freigabe).
import { useEffect, useState } from 'react'
import { filtereNachTitel, pruefeLaufendeSpiele, pruefeQuizze, pruefeSpiel, quizzoLeiten, mitRueckweg, sortiereQuizze, type LaufendesSpiel, type Quiz } from '../kern/quizzo.ts'
import { fehlerText, ladeQuizze, ladeQuizzoSpiele, merkeQuizBenutzt, starteQuizzo } from '../speicher/server.ts'
import { Symbol } from '../ui/Symbol.tsx'

type Props = {
  /** Klasse der Tafel: Quizzo bzw. Klassenfunk zeigen damit „‹ Tafel“ (Etappe S8) */
  klasseId?: string
  /** Spiel-PIN an der Freigabe (vom Server), sonst null */
  pin: string | null
  arbeitet: boolean
  /** PIN an der Freigabe setzen oder entfernen; wirft bei einem Fehler */
  beiPin: (pin: string | null) => Promise<void>
}

/** Das Fenster wird schon beim Tippen geöffnet, sonst sperrt der Browser es nach dem Warten auf den Server */
function neuerTab(): Window | null {
  return window.open('', '_blank')
}

export function Quizzowahl({ klasseId, pin, arbeitet, beiPin }: Props) {
  const [offen, setOffen] = useState(false)
  const [quizze, setQuizze] = useState<Quiz[] | null>(null)
  const [laufend, setLaufend] = useState<LaufendesSpiel[]>([])
  const [suche, setSuche] = useState('')
  const [fehler, setFehler] = useState('')
  const [startet, setStartet] = useState(false)

  // Listen laden, sobald sie gebraucht werden (Auswahl offen oder PIN gesetzt – für „Am Beamer öffnen“)
  const brauche = offen || pin !== null
  useEffect(() => {
    if (!brauche) return
    let weg = false
    Promise.all([ladeQuizze(), ladeQuizzoSpiele()]).then(
      ([q, s]) => {
        if (weg) return
        setQuizze(sortiereQuizze(pruefeQuizze(q)))
        setLaufend(pruefeLaufendeSpiele(s))
        setFehler('')
      },
      (e) => !weg && setFehler(fehlerText(e)),
    )
    return () => {
      weg = true
    }
  }, [brauche, pin])

  const aktiv = pin ? laufend.find((s) => s.pin === pin) : undefined

  async function starte(q: Quiz) {
    const tab = neuerTab()
    setStartet(true)
    setFehler('')
    let pin: string
    try {
      const spiel = pruefeSpiel(await starteQuizzo(q.id, 'klassisch', null))
      if (!spiel?.pin) throw new Error('Quizzo hat kein Spiel gestartet.')
      void merkeQuizBenutzt(q.id)
      pin = spiel.pin
      setLaufend((l) => [{ id: spiel.id, pin, titel: q.titel }, ...l])
      if (tab) tab.location.href = mitRueckweg(quizzoLeiten(spiel.id), klasseId)
    } catch (e) {
      tab?.close()
      setFehler(fehlerText(e))
      setStartet(false)
      return
    }
    // Das Spiel läuft schon (Lobby bleibt offen); klappt nur die Weitergabe der PIN nicht, steht der Grund hier
    try {
      await beiPin(pin)
      setOffen(false)
    } catch (e) {
      setFehler(fehlerText(e))
    } finally {
      setStartet(false)
    }
  }

  async function holeDazu(s: LaufendesSpiel) {
    setFehler('')
    try {
      await beiPin(s.pin)
      setOffen(false)
    } catch (e) {
      setFehler(fehlerText(e))
    }
  }

  const zeigeAmBeamer = (s: LaufendesSpiel) => {
    const tab = neuerTab()
    if (tab) tab.location.href = mitRueckweg(quizzoLeiten(s.id), klasseId)
  }

  const gefiltert = quizze ? filtereNachTitel(quizze, suche) : []

  return (
    <section className="fg-material" aria-label="Quizzo">
      <div className="fg-leiste">
        <h2>Quizzo</h2>
        {pin ? (
          <span className="klein">
            {aktiv ? `„${aktiv.titel}“` : 'Quiz'} · PIN {pin} – die Schüler sehen „Zum Quizzo“.
          </span>
        ) : (
          <span className="klein">Quiz starten: Lobby im neuen Tab, die Schüler kommen ohne neuen QR-Code hinein.</span>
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
            <Symbol name="quiz" />
            {offen ? 'Auswahl schließen' : 'Quiz starten'}
          </button>
        )}
      </div>
      {pin && quizze && !aktiv && <p className="klein">Dieses Quiz läuft nicht mehr. Blende es für die Schüler aus.</p>}
      {fehler && (
        <p className="schueler-hinweis" role="alert">
          {fehler}
        </p>
      )}
      {offen && !pin && (
        <div className="fg-material-wahl">
          {!quizze && !fehler && <p className="klein">Quizze werden geladen …</p>}
          {laufend.length > 0 && (
            <ul className="fg-material-liste" aria-label="Laufende Quizze">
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
          {quizze && quizze.length === 0 && <p className="klein">Du hast noch kein Quiz in Quizzo.</p>}
          {quizze && quizze.length > 5 && (
            <input type="search" placeholder="Quiz suchen …" aria-label="Quiz suchen" value={suche} onChange={(e) => setSuche(e.target.value)} />
          )}
          {quizze && quizze.length > 0 && (
            <>
              <ul className="fg-material-liste" aria-label="Quizze">
                {gefiltert.map((q) => (
                  <li key={q.id}>
                    <span>
                      <strong>{q.titel}</strong>
                      {q.ordner && <span className="klein"> · {q.ordner}</span>}
                    </span>
                    <button type="button" className="f-knopf" disabled={arbeitet || startet} aria-label={`„${q.titel}“ starten`} onClick={() => void starte(q)}>
                      Starten
                    </button>
                  </li>
                ))}
              </ul>
              <p className="klein">Startet einzeln. Mit Teams: über „Unterricht“ → Quizzo – die Schüler bekommen die PIN auch dann.</p>
            </>
          )}
        </div>
      )}
    </section>
  )
}
