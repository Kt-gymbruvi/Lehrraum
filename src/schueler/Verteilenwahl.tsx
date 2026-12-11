// Seiten an Gruppen verteilen – Einstellungen im Freigabefenster (SPEC-gruppenseiten.md, Etappe G3): wer die Gruppe
// bestimmt, wie viele Gruppen, welche Seiten jede Gruppe bekommt, und (bei Zuteilung durch die Lehrkraft) wer in
// welcher Gruppe ist. Die Logik liegt in `kern/verteilen.ts`; hier nur die Bedienung.
import { useMemo } from 'react'
import type { Format } from '../kern/modell.ts'
import { benutzteDateien, type Seite } from '../kern/modell.ts'
import { namenSortiert, type Schueler } from '../kern/klassen.ts'
import { MAX_VORLAGE_BILDER } from '../kern/sitzung.ts'
import { MAX_GRUPPEN, MAX_GRUPPENNAME, MAX_SEITEN_JE_GRUPPE, MAX_VERTEILTE_SEITEN, MIN_GRUPPEN, mitAnzahl, neuAufteilen, platzZuteilen, seiteUmschalten, umbenennen, zufaelligZuteilen, type Gruppe, type Zuteilung } from '../kern/verteilen.ts'
import { Vorschau } from '../tafel/Seitenuebersicht.tsx'

type Props = {
  /** Alle Seiten der Tafel, schon als Aufgabenblatt für Schüler aufbereitet (`fuerSchueler`) */
  seiten: Seite[]
  format: Format
  schueler: Schueler[]
  zuteilung: Zuteilung
  gruppen: Gruppe[]
  beiZuteilung: (z: Zuteilung) => void
  beiGruppen: (g: Gruppe[]) => void
}

/** Was gegen das Starten spricht (leer: alles in Ordnung) */
export function verteilenProblem(seiten: Seite[], gruppen: Gruppe[]): string {
  const benutzt = new Set(gruppen.flatMap((g) => g.seiten))
  if (!benutzt.size) return 'Gib mindestens einer Gruppe eine Seite.'
  if (benutzt.size > MAX_VERTEILTE_SEITEN) return `Höchstens ${MAX_VERTEILTE_SEITEN} verschiedene Seiten je Freigabe.`
  const bilder = benutzteDateien(seiten.filter((s) => benutzt.has(s.id))).size
  if (bilder > MAX_VORLAGE_BILDER) return `Die gewählten Seiten haben ${bilder} Bilder und PDF-Seiten, höchstens ${MAX_VORLAGE_BILDER} gehen mit. Wähle weniger Seiten.`
  return ''
}

export function Verteilenwahl({ seiten, format, schueler, zuteilung, gruppen, beiZuteilung, beiGruppen }: Props) {
  const ids = useMemo(() => seiten.map((s) => s.id), [seiten])
  const nummer = useMemo(() => new Map(seiten.map((s, i) => [s.id, i + 1])), [seiten])
  const sortiert = useMemo(() => namenSortiert(schueler), [schueler])
  const gruppeVon = (id: string) => gruppen.find((g) => g.plaetze.includes(id))?.id ?? ''
  const ohneGruppe = sortiert.filter((s) => !gruppeVon(s.id)).length
  const seitenText = (n: number) => (n === 1 ? '1 Seite' : `${n} Seiten`)

  return (
    <div className="fg-verteilen">
      <p>Jede Gruppe bekommt nur ihre Seiten als eigene Kopie für jeden Schüler. Die Schüler blättern zwischen den Seiten ihrer Gruppe; du siehst danach alle Seiten aller Schüler.</p>

      <h2>Seiten der Tafel</h2>
      <ol className="fg-seitenstreifen" aria-label="Seiten der Tafel">
        {seiten.map((s, i) => (
          <li key={s.id}>
            <Vorschau seite={s} format={format} breite={96} />
            <span>{i + 1}</span>
          </li>
        ))}
      </ol>

      <h2>Wer bestimmt die Gruppe?</h2>
      <div className="fg-dauern" role="group" aria-label="Wer bestimmt die Gruppe">
        <button type="button" className="f-knopf" aria-pressed={zuteilung === 'lehrkraft'} onClick={() => beiZuteilung('lehrkraft')}>
          Ich teile zu
        </button>
        <button type="button" className="f-knopf" aria-pressed={zuteilung === 'selbst'} onClick={() => beiZuteilung('selbst')}>
          Schüler wählen selbst
        </button>
      </div>
      <p className="klein">{zuteilung === 'lehrkraft' ? 'Wen du keiner Gruppe gibst (auch Gäste), wählt nach dem Scannen selbst.' : 'Nach der Namenswahl tippt jeder seine Gruppe an. Solange er noch nichts geschrieben hat, kann er wechseln.'}</p>

      <h2>Gruppen</h2>
      <div className="fg-dauern" role="group" aria-label="Zahl der Gruppen">
        <button type="button" className="f-knopf" aria-label="Eine Gruppe weniger" disabled={gruppen.length <= MIN_GRUPPEN} onClick={() => beiGruppen(mitAnzahl(gruppen, gruppen.length - 1))}>
          −
        </button>
        <span className="fg-zahl" role="status" aria-label={`${gruppen.length} Gruppen`}>
          {gruppen.length} Gruppen
        </span>
        <button type="button" className="f-knopf" aria-label="Eine Gruppe mehr" disabled={gruppen.length >= MAX_GRUPPEN} onClick={() => beiGruppen(mitAnzahl(gruppen, gruppen.length + 1))}>
          +
        </button>
        <button type="button" className="f-knopf" onClick={() => beiGruppen(neuAufteilen(gruppen, ids))}>
          Der Reihe nach aufteilen
        </button>
      </div>

      <ul className="fg-gruppen">
        {gruppen.map((g, gi) => (
          <li key={g.id} className="fg-gruppe">
            <div className="fg-gruppe-kopf">
              <input type="text" value={g.name} maxLength={MAX_GRUPPENNAME} aria-label={`Name von Gruppe ${gi + 1}`} placeholder={`Gruppe ${gi + 1}`} onChange={(e) => beiGruppen(umbenennen(gruppen, g.id, e.target.value))} />
              <span className="klein">
                {seitenText(g.seiten.length)}
                {zuteilung === 'lehrkraft' && ` · ${g.plaetze.length === 1 ? '1 Schüler' : `${g.plaetze.length} Schüler`}`}
              </span>
            </div>
            <div className="fg-seitenwahl" role="group" aria-label={`Seiten für ${g.name || `Gruppe ${gi + 1}`}`}>
              {seiten.map((s, i) => {
                const an = g.seiten.includes(s.id)
                return (
                  <button
                    key={s.id}
                    type="button"
                    className="f-knopf fg-seitenknopf"
                    aria-pressed={an}
                    aria-label={`Seite ${i + 1}`}
                    disabled={!an && g.seiten.length >= MAX_SEITEN_JE_GRUPPE}
                    onClick={() => beiGruppen(seiteUmschalten(gruppen, g.id, s.id))}
                  >
                    {i + 1}
                  </button>
                )
              })}
            </div>
            {g.seiten.length > 1 && <p className="klein">Reihenfolge für die Schüler: {g.seiten.map((id) => nummer.get(id)).join(', ')}</p>}
          </li>
        ))}
      </ul>

      {zuteilung === 'lehrkraft' && (
        <>
          <h2>Wer ist in welcher Gruppe?</h2>
          <div className="fg-knoepfe">
            <button type="button" className="f-knopf" onClick={() => beiGruppen(zufaelligZuteilen(gruppen, sortiert.map((s) => s.id)))}>
              Zufällig verteilen
            </button>
            <button type="button" className="f-knopf" disabled={ohneGruppe === sortiert.length} onClick={() => beiGruppen(gruppen.map((g) => ({ ...g, plaetze: [] })))}>
              Alle entfernen
            </button>
          </div>
          <p className="klein">Fehlt jemand? Nach dem Verteilen auf „wählt selbst“ stellen. {ohneGruppe > 0 && `${ohneGruppe === 1 ? '1 Schüler wählt' : `${ohneGruppe} Schüler wählen`} selbst.`}</p>
          <ul className="fg-zuteilung">
            {sortiert.map((s) => (
              <li key={s.id}>
                <label>
                  <span>
                    {s.vorname} {s.nachname}
                  </span>
                  <select value={gruppeVon(s.id)} onChange={(e) => beiGruppen(platzZuteilen(gruppen, s.id, e.target.value || null))}>
                    <option value="">wählt selbst</option>
                    {gruppen.map((g, gi) => (
                      <option key={g.id} value={g.id}>
                        {g.name || `Gruppe ${gi + 1}`}
                      </option>
                    ))}
                  </select>
                </label>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
