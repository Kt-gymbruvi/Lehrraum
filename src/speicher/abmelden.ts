// Abmelden an einem gemeinsam genutzten Gerät: erst alles auf den Server bringen, dann abmelden, dann Klassen, Namen
// und Tafeln von diesem Gerät nehmen. Was sich nicht sichern lässt, wird nie gelöscht: Es bleibt im Speicher dieses
// Kontos (konto.ts) liegen und ist erst nach der nächsten Anmeldung hier wieder zu sehen.
import type { Tafelbild } from '../kern/modell.ts'
import { gleicheAb, klassenGesichert } from './abgleich.ts'
import { gleicheBibliothekAb, ungesicherteStunden } from './bibliothek.ts'
import { ladeFreieTafel, ladeKlassen, ladeTafel, leereSpeicher, vorgang } from './datenbank.ts'
import { gleicheJahresplanAb, ungesichertePlaene } from './jahresplanabgleich.ts'
import { loescheBund } from './schluesselbund.ts'
import { melde_ab } from './server.ts'
import { gleicheTafelAb, kennungFuer, tafelGesichert } from './tafelabgleich.ts'

const HOECHSTENS_MS = 25_000

/** Alle erreichbaren Tafeln (freie Tafel und die der Klassen), die noch nicht gesichert sind */
async function ungesicherteTafeln(): Promise<{ kennung: string; tafel: Tafelbild }[]> {
  const alle: { kennung: string; tafel: Tafelbild | null }[] = [{ kennung: kennungFuer(), tafel: await ladeFreieTafel() }]
  for (const k of await ladeKlassen()) if (k.tafelId) alle.push({ kennung: kennungFuer(k.id), tafel: await ladeTafel(k.tafelId) })
  const offen: { kennung: string; tafel: Tafelbild }[] = []
  for (const { kennung, tafel } of alle) if (tafel && !(await tafelGesichert(kennung, tafel))) offen.push({ kennung, tafel })
  return offen
}

const zahl = (n: number, eins: string, viele: string) => (n === 1 ? eins : `${n} ${viele}`)

/** Was noch nicht auf dem Server liegt, in Worten; leer = alles gesichert */
export async function ungesichertes(): Promise<string[]> {
  const [tafeln, stunden, plaene] = [(await ungesicherteTafeln()).length, await ungesicherteStunden(), await ungesichertePlaene()]
  return [
    ...((await klassenGesichert()) ? [] : ['Änderungen an Klassen']),
    ...(tafeln ? [zahl(tafeln, '1 Tafel', 'Tafeln')] : []),
    ...(stunden ? [zahl(stunden, '1 Stunde der Bibliothek', 'Stunden der Bibliothek')] : []),
    ...(plaene ? [zahl(plaene, '1 Teil der Jahresplanung', 'Teile der Jahresplanung')] : []),
  ]
}

/** Bringt alles auf den Server, was noch fehlt (höchstens 25 s), und sagt, was offen geblieben ist */
export async function sichereAlles(hoechstens = HOECHSTENS_MS): Promise<string[]> {
  const arbeit = async () => {
    await gleicheAb()
    for (const { kennung, tafel } of await ungesicherteTafeln()) {
      const erg = await gleicheTafelAb(kennung, tafel)
      if (erg.art !== 'neu') continue
      await vorgang('tafeln', 'readwrite', (l) => l.put({ ...tafel, ...erg.inhalt, seiteNr: 0 }))
      await erg.bestaetige()
    }
    await gleicheBibliothekAb()
    await gleicheJahresplanAb()
  }
  await Promise.race([arbeit().catch((e) => console.warn('Sichern vor dem Abmelden fehlgeschlagen', e)), new Promise((ok) => setTimeout(ok, hoechstens))])
  return ungesichertes()
}

/** Meldet ab. Geleert wird der Gerätespeicher nur, wenn danach noch immer alles gesichert ist. Liefert, ob er leer ist. */
export async function meldeAbUndRaeumeAuf(): Promise<boolean> {
  await loescheBund()
  await melde_ab()
  try {
    await new Promise((ok) => setTimeout(ok, 400)) // andere offene Tabs speichern noch und laden dann neu
    if ((await ungesichertes()).length) return false
    await leereSpeicher()
    return true
  } catch (e) {
    console.warn('Gerätespeicher nicht geleert', e)
    return false
  }
}
