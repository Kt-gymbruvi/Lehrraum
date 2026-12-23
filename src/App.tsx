import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router-dom'
import { heuteISO } from './kern/zeitstrahl.ts'
import { merkeThemen } from './speicher/jahresplan.ts'
import Jahresplanung from './jahresplan/Jahresplanung.tsx'
import Klassen from './klassen/Klassen.tsx'
import Abmelden from './konto/Abmelden.tsx'
import Mitmachen from './schueler/Mitmachen.tsx'
import { istGast } from './speicher/gast.ts'
import Tafel from './tafel/Tafel.tsx'

/**
 * #/tafel öffnet die freie Tafel, #/tafel?klasse=<Kennung> die Tafel einer Klasse.
 * #/pruefen zeigt dieselbe Tafel mit der Prüfansicht (Messwerte zum Schreiben am Gerät, z. B. am Smartboard).
 */
function TafelSeite({ pruefen = false }: { pruefen?: boolean }) {
  const [suche] = useSearchParams()
  const klasse = suche.get('klasse')
  const gueltig = klasse && /^[0-9a-f]{8,64}$/.test(klasse) ? klasse : undefined
  // Gast: freie Tafel ohne Anmeldung, nichts wird gespeichert (keine Klassen)
  const gast = istGast()
  // key: beim Wechsel der Klasse die Tafel ganz neu aufbauen (eigener Verlauf, eigene Auswahl)
  return <Tafel key={gast ? 'gast' : (gueltig ?? 'frei')} klasseId={gast ? undefined : gueltig} pruefen={pruefen} gast={gast} />
}

// „Bibliothek“ und weitere Bereiche kommen als eigene Routen dazu, sobald sie gebaut sind.
export default function App() {
  const abmelden = useLocation().pathname === '/abmelden' // dort nichts mehr auf das Gerät schreiben
  // Thema der Stunde für die Startseite auf diesem Gerät auffrischen (SPEC-thema-startseite); nicht für Gäste und Schüler
  useEffect(() => {
    if (!istGast() && !abmelden) void merkeThemen(heuteISO()).catch(() => undefined)
  }, [abmelden])
  return (
    <Routes>
      <Route path="/tafel" element={<TafelSeite />} />
      <Route path="/pruefen" element={<TafelSeite pruefen />} />
      <Route path="/klassen" element={<Klassen />} />
      <Route path="/jahresplan" element={<Jahresplanung />} />
      <Route path="/abmelden" element={<Abmelden />} />
      <Route path="/mitmachen/:code/:schluessel" element={<Mitmachen />} />
      <Route path="*" element={<Navigate to="/tafel" replace />} />
    </Routes>
  )
}
