// Lernangebote der Startseite für „Material freigeben“: `lernen/angebote.js` derselben Adresse (als Skript der
// eigenen Plattform geladen, Entscheidung vom 11.11.2026) plus die Ordnung aus der Tabelle `lernangebote`.
// Tests ersetzen dieses Modul.
import { mitOrdnung, pruefeAngebote, pruefeWerte, type Auswahlwert, type Lernangebot } from '../kern/material.ts'
import { ladeLernangebotOrdnung } from './server.ts'

export type Angebotsliste = { angebote: Lernangebot[]; faecher: Auswahlwert[]; stufen: Auswahlwert[] }

let laden: Promise<Angebotsliste> | null = null

function skript(): Promise<void> {
  return new Promise((ok, nein) => {
    const s = document.createElement('script')
    s.src = new URL('/lernen/angebote.js', location.origin).href
    s.async = true
    s.onload = () => ok()
    s.onerror = () => nein(new Error('Die Liste der Lernangebote ließ sich nicht laden.'))
    document.head.appendChild(s)
  })
}

/** Einmal je Seitenaufruf; bei einem Fehler beim nächsten Mal neu versuchen */
export function ladeLernangebote(): Promise<Angebotsliste> {
  laden ??= (async () => {
    const w = window as unknown as { ANGEBOTE?: unknown; FAECHER?: unknown; STUFEN?: unknown }
    if (!w.ANGEBOTE) await skript()
    const angebote = pruefeAngebote(w.ANGEBOTE)
    if (angebote.length === 0) throw new Error('Keine Lernangebote gefunden.')
    const ordnung = await ladeLernangebotOrdnung().catch(() => [])
    return { angebote: mitOrdnung(angebote, ordnung), faecher: pruefeWerte(w.FAECHER), stufen: pruefeWerte(w.STUFEN) }
  })().catch((e) => {
    laden = null
    throw e
  })
  return laden
}
