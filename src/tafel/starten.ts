// Quizzo bzw. Klassenfunk aus der Tafel starten – gemeinsam für den Schnellstart im Feld „Unterricht“ (S7) und die
// Start-Knöpfe auf der Tafel (SPEC-stunden-und-startknoepfe, Etappe K). Der neue Tab wird schon beim Tippen geöffnet
// (sonst sperrt ihn der Browser nach dem Warten auf den Server, v. a. Safari) und danach auf die Lobby gelenkt.
import { klassenfunkLeiten, pruefeSitzungen } from '../kern/klassenfunk.ts'
import { mitRueckweg, pruefeSpiel, quizModus, quizzoLeiten } from '../kern/quizzo.ts'
import { klassenfunkAnFreigabe, quizzoAnFreigabe } from '../speicher/freigabe.ts'
import { merkeQuizBenutzt, starteKlassenfunk, starteQuizzo } from '../speicher/server.ts'

/** Leeren Tab schon beim Tippen öffnen */
export function leererTab(): Window | null {
  const tab = window.open('', '_blank')
  if (tab) tab.opener = null
  return tab
}

export const neuerTab = (adresse: string) => void window.open(adresse, '_blank', 'noopener')

/** Startet ein Quiz (teams: null = Einzeln) und liefert die Adresse der Lobby; läuft in der Klasse Mitmachen, bekommt es die PIN */
export async function quizStarten(quizId: string, teams: number | null | undefined, klasseId?: string): Promise<string> {
  const m = quizModus(teams ?? null)
  const spiel = pruefeSpiel(await starteQuizzo(quizId, m.modus, m.modus === 'team' ? m.teams : null))
  if (!spiel) throw new Error('Quizzo hat kein Spiel gestartet.')
  void merkeQuizBenutzt(quizId)
  if (klasseId && spiel.pin) await quizzoAnFreigabe(klasseId, spiel.pin)
  return mitRueckweg(quizzoLeiten(spiel.id), klasseId)
}

/** Startet eine Klassenfunk-Präsentation; läuft in der Klasse eine Mitmachen-Freigabe, bekommt sie die PIN */
export async function praesentationStarten(praesId: string, titel: string, klasseId?: string): Promise<string> {
  const s = pruefeSitzungen([{ ...((await starteKlassenfunk(praesId)) as object), titel }])[0]
  if (!s) throw new Error('Der Klassenfunk hat keine Sitzung gestartet.')
  if (klasseId) await klassenfunkAnFreigabe(klasseId, s.pin)
  return mitRueckweg(klassenfunkLeiten(s.id), klasseId)
}

/**
 * Tab vorab öffnen, starten, Tab auf die Lobby lenken. Ergebnis: 'offen' oder – wenn der Browser den Tab gesperrt
 * hat – die Adresse der schon laufenden Lobby. Bei einem Fehler wird der Tab wieder geschlossen und der Fehler geworfen.
 */
export async function imNeuenTab(los: () => Promise<string>): Promise<{ offen: true } | { offen: false; adresse: string }> {
  const tab = leererTab()
  try {
    const adresse = await los()
    if (tab && !tab.closed) {
      tab.location.href = adresse
      return { offen: true }
    }
    return { offen: false, adresse }
  } catch (e) {
    tab?.close()
    throw e
  }
}
