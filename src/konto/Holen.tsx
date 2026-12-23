// #/holen – lädt die Startseite unsichtbar (iframe), wenn nach dem Anmelden noch keine Klassen auf dem Gerät liegen
// (Abmelden leert es): Klassen und Jahresplanung vom Server holen, Thema der Stunde rechnen und der Startseite Bescheid
// geben. Verschickt werden nur die Wörter „klassen“ und „fertig“/„fehler“, keine Inhalte – die liest sie selbst vom Gerät.
import { useEffect, useRef } from 'react'
import { heuteISO } from '../kern/zeitstrahl.ts'
import { abgleichInfo, gleicheAb } from '../speicher/abgleich.ts'
import { merkeThemen } from '../speicher/jahresplan.ts'
import { gleicheJahresplanAb } from '../speicher/jahresplanabgleich.ts'

export type HolenStand = 'klassen' | 'fertig' | 'fehler'
const melde = (stand: HolenStand) => window.parent !== window && window.parent.postMessage({ lehrraumHolen: stand }, window.location.origin)

export async function hole(sag: (stand: HolenStand) => void): Promise<void> {
  await gleicheAb()
  if (abgleichInfo().stand !== 'bereit') return sag('fehler')
  sag('klassen')
  try {
    await gleicheJahresplanAb()
    await merkeThemen(heuteISO())
  } catch (e) {
    console.warn('Jahresplanung nicht geholt', e) // die Klassen sind trotzdem da
  }
  sag('fertig')
}

export default function Holen({ sag = melde }: { sag?: (stand: HolenStand) => void }) {
  const gestartet = useRef(false)
  useEffect(() => {
    if (gestartet.current) return
    gestartet.current = true
    void hole(sag)
  }, [sag])
  return null
}
