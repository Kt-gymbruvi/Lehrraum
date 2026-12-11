// Schickt die Seite (bei verteilten Seiten: die Seiten der Gruppe) eines Schülers verschlüsselt an den Server: gebündelt (nach kurzer Ruhe), mit steigendem Stand,
// bei Netzproblemen mit Wiederholung. Nichts davon bleibt auf dem Gerät. Der Server wird nur über server.ts erreicht.
import { verschluesseleAbgabe, verschluesseleGruppenAbgabe } from '../kern/sitzung.ts'
import type { Seite } from '../kern/modell.ts'
import { abgabeSpeichern } from './server.ts'

export type SendeStand = 'bereit' | 'wartet' | 'sendet' | 'gesendet' | 'fehler' | 'zeit-um' | 'verloren' | 'fotos'

export type AbgabeSpeicher = {
  /** Neuer Stand der Seite (mit Gruppe: aller Seiten der Gruppe): wird nach kurzer Ruhe gesendet */
  melde: (inhalt: Seite | Seite[]) => void
  /** Sofort senden (z. B. beim Verlassen der Seite oder am Ende der Zeit) */
  sendeJetzt: () => Promise<void>
  /** Nichts mehr senden */
  stoppe: () => void
}

export type AbgabeOptionen = {
  code: string
  platz: string
  hash: string
  schluessel: CryptoKey
  /** Stand, der schon auf dem Server liegt (0 = noch nichts) */
  stand0: number
  beiStand: (s: SendeStand) => void
  /** Seiten an Gruppen verteilt: Kennung der Gruppe; gesendet werden dann alle Seiten zusammen (Abgabe Version 2) */
  gruppe?: string
  /** Vor dem Senden: z. B. neue Fotos hochladen (die Seiten nennen nur ihre Kennungen). Ein Fehler bricht das Senden ab. */
  vorbereiten?: (seiten: Seite[]) => Promise<void>
  /** So lange nach der letzten Änderung warten (ms) */
  ruhe?: number
  /** So lange nach einem Fehler bis zum nächsten Versuch (ms) */
  wiederholung?: number
}

/** Stand, der nie kleiner wird: Sekunden seit 1.1.2026, mindestens eins mehr als der letzte */
const sekundenStand = () => Math.floor((Date.now() - Date.UTC(2026, 0, 1)) / 1000)

export function erzeugeAbgabeSpeicher(o: AbgabeOptionen): AbgabeSpeicher {
  const ruhe = o.ruhe ?? 1500
  const wiederholung = o.wiederholung ?? 5000
  let offen: Seite[] | null = null // noch nicht bestätigt
  let stand = o.stand0
  let uhr: ReturnType<typeof setTimeout> | null = null
  let laeuft: Promise<void> | null = null
  let aus = false
  let blockiert = false // Fotos zu viele/zu groß: erst nach einer neuen Änderung wieder versuchen

  const plane = (ms: number) => {
    if (uhr) clearTimeout(uhr)
    uhr = setTimeout(() => void sendeJetzt(), ms)
  }

  async function sendeJetzt(): Promise<void> {
    if (uhr) clearTimeout(uhr)
    uhr = null
    if (laeuft) return laeuft // läuft schon; danach wird nachgesehen, ob wieder etwas offen ist
    if (aus || blockiert || !offen) return
    laeuft = (async () => {
      const seiten = offen
      if (!seiten) return
      o.beiStand('sendet')
      try {
        await o.vorbereiten?.(seiten)
        stand = Math.max(stand + 1, sekundenStand())
        const box = o.gruppe ? await verschluesseleGruppenAbgabe(o.schluessel, o.platz, o.gruppe, seiten, stand) : await verschluesseleAbgabe(o.schluessel, o.platz, seiten[0], stand)
        stand = await abgabeSpeichern(o.code, o.platz, o.hash, stand, box.iv, box.daten)
        if (offen === seiten) offen = null
        if (!offen) o.beiStand('gesendet')
      } catch (e) {
        const text = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : ''
        if (/Zeit ist um|gibt es nicht/.test(text)) {
          aus = true
          o.beiStand('zeit-um')
        } else if (/anderen Gerät/.test(text)) {
          aus = true
          o.beiStand('verloren')
        } else if (/Zu viele Fotos|zu groß|zusammen/.test(text)) {
          // nicht wiederholen: erst eine neue Änderung (z. B. ein Foto weniger) sendet wieder
          blockiert = true
          o.beiStand('fotos')
        } else {
          o.beiStand('fehler')
          if (!aus) plane(wiederholung)
        }
      } finally {
        laeuft = null
      }
      if (!aus && !blockiert && offen && !uhr) plane(ruhe) // währenddessen kam Neues dazu
    })()
    return laeuft
  }

  return {
    melde(inhalt) {
      if (aus) return
      offen = Array.isArray(inhalt) ? inhalt : [inhalt]
      blockiert = false
      o.beiStand('wartet')
      plane(ruhe)
    },
    sendeJetzt,
    stoppe() {
      aus = true
      if (uhr) clearTimeout(uhr)
      uhr = null
    },
  }
}
