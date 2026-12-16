// „Wir sind bei …“ (SPEC-zeitstrahl, Z4): Reihe und Stunde wählen, an der man am heutigen Termin wirklich steht.
// Für die Karte im Zeitstrahl und die Woche auf der Seite „Jahresplanung“. Die Logik liegt in kern/jahresplan.ts.
import { useState } from 'react'
import { standOptionen, type Jahresplan, type Zuteilung } from '../kern/jahresplan.ts'
import './standwahl.css'

type Props = {
  plan: Jahresplan
  zuteilung: readonly Zuteilung[]
  index: number
  beiWahl: (reiheId: string, nr: number) => void
  abbrechen: () => void
}

export default function Standwahl({ plan, zuteilung, index, beiWahl, abbrechen }: Props) {
  const optionen = standOptionen(plan, zuteilung, index)
  const jetzt = zuteilung[index]
  const start = optionen.find((o) => o.reiheId === jetzt?.reiheId) ?? optionen[optionen.length - 1]
  const [reiheId, setReiheId] = useState(start?.reiheId ?? '')
  const [nr, setNr] = useState(start && jetzt?.reiheId === start.reiheId ? jetzt.nr : 1)
  if (!optionen.length) return null
  const opt = optionen.find((o) => o.reiheId === reiheId) ?? optionen[0]
  const reihe = plan.reihen.find((r) => r.id === opt.reiheId)
  const stunde = Math.min(nr, opt.bis)
  const unveraendert = jetzt?.reiheId === opt.reiheId && jetzt.nr === stunde
  return (
    <form
      className="standwahl"
      aria-label="Wir sind bei"
      onSubmit={(e) => {
        e.preventDefault()
        if (!unveraendert) beiWahl(opt.reiheId, stunde)
      }}
    >
      <p className="standwahl-titel">Wir sind bei …</p>
      <div className="standwahl-felder">
      <label>
        Reihe
        <select
          value={opt.reiheId}
          onChange={(e) => {
            const v = e.target.value // sofort lesen (gesteuertes Feld)
            setReiheId(v)
            setNr(v === jetzt?.reiheId ? jetzt.nr : 1)
          }}
        >
          {optionen.map((o) => (
            <option key={o.reiheId} value={o.reiheId}>
              {o.titel}
            </option>
          ))}
        </select>
      </label>
      <label>
        Stunde
        <select value={stunde} onChange={(e) => setNr(Number(e.target.value))}>
          {Array.from({ length: opt.bis }, (_, i) => i + 1).map((n) => {
            const s = reihe?.stichworte[n - 1]
            return (
              <option key={n} value={n}>
                {`${n} von ${reihe?.stunden ?? opt.bis}${s ? ` – ${s}` : ''}`}
              </option>
            )
          })}
        </select>
      </label>
      </div>
      <p className="standwahl-hinweis">Alles Weitere rückt nach. Vergangene Stunden zählen dann zu dieser Reihe.</p>
      <div className="standwahl-knoepfe">
        <button type="submit" className="f-knopf haupt" disabled={unveraendert}>
          Übernehmen
        </button>
        <button type="button" className="f-knopf" onClick={abbrechen}>
          Abbrechen
        </button>
      </div>
    </form>
  )
}
