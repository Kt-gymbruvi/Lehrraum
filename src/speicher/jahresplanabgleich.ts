// Jahrespläne und Kalender verschlüsselt auf allen Geräten (SPEC-zeitstrahl, Etappe Z3).
// Je Plan eine Zeile `k-jahresplan-<Kennung>`, je Schuljahr `k-kalender-<JJJJ-JJ>` in `lr_tafeln`, verschlüsselt mit
// dem Tafel-Schlüssel. Haben zwei Geräte geändert, wird zusammengeführt (Feld für Feld, Protokoll je Termin, mit dem
// zuletzt abgeglichenen Stand als Grundlage). Stundenpläne kommen weiter je Gerät aus dem Notenbuch.
import {
  fuehreKalenderZusammen, fuehrePlaeneZusammen, KALENDER_PRAEFIX, kalenderKennung, PLAN_PRAEFIX, planIdAus, planKennung,
  pruefeJahresplan, pruefeKalender, schuljahrAus, stabil, type Jahresplan, type Kalender,
} from '../kern/jahresplan.ts'
import { vorgang } from './datenbank.ts'
import { ladeAlleKalender, ladeJahresplaene, speichereJahresplan, speichereKalender } from './jahresplan.ts'
import { ladeTafelRevs, ladeTafelZeile, speichereTafelZeile, TresorKonflikt } from './server.ts'
import { abgleichSchluessel, entschluesseleJson, Unlesbar, verschluesseleJson, ZuNeu } from './tafelabgleich.ts'

const STAND = 'jahresplan-abgleich' // je Kennung: Fassung auf dem Server und der dabei abgeglichene Inhalt
const VERSION = 1
type Art = 'plan' | 'kalender'
type Huelle = { schema: 'lehrraum/jahresplan-abgleich'; version: number; art: Art; inhalt: unknown }
type Stand = Record<string, { rev: number; basis: unknown }>

async function ladeStand(): Promise<Stand> {
  const s = await vorgang<unknown>('einstellungen', 'readonly', (l) => l.get(STAND))
  return typeof s === 'object' && s !== null ? (s as Stand) : {}
}
async function merkeStand(kennung: string, rev: number, basis: unknown) {
  const s = await ladeStand()
  await vorgang('einstellungen', 'readwrite', (l) => l.put({ ...s, [kennung]: { rev, basis } }, STAND))
}

const gleich = (a: unknown, b: unknown) => stabil(a) === stabil(b)

export type JahresplanAbgleich =
  | { art: 'nur-hier' }
  | { art: 'ueberall'; geaendert: boolean; hinweis?: string }
  | { art: 'fehler'; meldung: string }

let laeuft: Promise<JahresplanAbgleich> | null = null

/** Gleicht alle Jahrespläne und Kalender ab. Läuft schon ein Abgleich, wird auf ihn gewartet. */
export function gleicheJahresplanAb(): Promise<JahresplanAbgleich> {
  laeuft ??= abgleichen().finally(() => {
    laeuft = null
  })
  return laeuft
}

const KEINE_VERBINDUNG = 'Keine Verbindung – Jahresplanung nur auf diesem Gerät'

async function abgleichen(): Promise<JahresplanAbgleich> {
  let key: CryptoKey
  try {
    const k = await abgleichSchluessel()
    if (k === 'nur-hier') return { art: 'nur-hier' }
    if (k === 'fehler') return { art: 'fehler', meldung: KEINE_VERBINDUNG }
    key = k
  } catch {
    return { art: 'fehler', meldung: KEINE_VERBINDUNG }
  }

  for (let versuch = 0; versuch < 3; versuch++) {
    try {
      let geaendert = false
      let zuNeu = 0
      const stand = await ladeStand()

      // Gerät: Kennung → Inhalt
      const lokal = new Map<string, { art: Art; wert: Jahresplan | Kalender }>()
      for (const p of await ladeJahresplaene()) {
        const k = planKennung(p.id)
        if (k) lokal.set(k, { art: 'plan', wert: p })
      }
      for (const kal of await ladeAlleKalender()) lokal.set(kalenderKennung(kal.schuljahr), { art: 'kalender', wert: kal })
      // Server: Kennung → Fassung
      const server = new Map<string, number>()
      for (const z of [...(await ladeTafelRevs(PLAN_PRAEFIX)), ...(await ladeTafelRevs(KALENDER_PRAEFIX))]) {
        if (planIdAus(z.tafel) || schuljahrAus(z.tafel)) server.set(z.tafel, z.rev)
      }

      const hochladen = async (kennung: string, art: Art, wert: Jahresplan | Kalender, erwartet: number) => {
        const h: Huelle = { schema: 'lehrraum/jahresplan-abgleich', version: VERSION, art, inhalt: wert }
        const { iv, daten } = await verschluesseleJson(key, h)
        await merkeStand(kennung, await speichereTafelZeile(kennung, erwartet, iv, daten), wert)
      }
      /** Stand vom Server; null, wenn er fehlt oder nicht lesbar ist (dann bleibt alles, wie es ist) */
      const holen = async (kennung: string, art: Art): Promise<{ wert: Jahresplan | Kalender; rev: number } | null> => {
        const z = await ladeTafelZeile(kennung)
        if (!z) return null
        try {
          const h = (await entschluesseleJson(key, z)) as Huelle
          if (typeof h !== 'object' || h === null || h.schema !== 'lehrraum/jahresplan-abgleich' || typeof h.version !== 'number') throw new Unlesbar()
          if (h.version > VERSION) throw new ZuNeu()
          const wert = art === 'plan' ? pruefeJahresplan(h.inhalt) : pruefeKalender(h.inhalt)
          if (!wert || h.art !== art) throw new Unlesbar()
          // die Kennung muss zur Zeile passen (sonst könnte ein Plan einen anderen überschreiben)
          const passt = art === 'plan' ? planKennung((wert as Jahresplan).id) === kennung : kalenderKennung((wert as Kalender).schuljahr) === kennung
          if (!passt) throw new Unlesbar()
          return { wert, rev: z.rev }
        } catch (e) {
          if (e instanceof ZuNeu) zuNeu++
          else console.warn('Jahresplan nicht lesbar', kennung)
          return null
        }
      }
      const speichern = async (art: Art, wert: Jahresplan | Kalender) => {
        if (art === 'plan') await speichereJahresplan(wert as Jahresplan)
        else await speichereKalender(wert as Kalender)
        geaendert = true
      }

      for (const kennung of new Set([...lokal.keys(), ...server.keys()])) {
        const art: Art = kennung.startsWith(PLAN_PRAEFIX) ? 'plan' : 'kalender'
        const l = lokal.get(kennung)?.wert
        const rev = server.get(kennung) ?? 0
        const st = stand[kennung]
        if (!l) {
          // nur auf dem Server: holen
          if (st?.rev === rev) continue
          const h = await holen(kennung, art)
          if (!h) continue
          await speichern(art, h.wert)
          await merkeStand(kennung, h.rev, h.wert)
          continue
        }
        if (rev === 0) {
          await hochladen(kennung, art, l, 0)
          continue
        }
        if (st?.rev === rev) {
          if (!gleich(st.basis, l)) await hochladen(kennung, art, l, rev) // nur hier geändert
          continue
        }
        // auf dem Server ein anderer Stand: zusammenführen
        const h = await holen(kennung, art)
        if (!h) continue
        const basis = st?.basis ?? null
        const neu: Jahresplan | Kalender =
          art === 'plan'
            ? fuehrePlaeneZusammen(pruefeJahresplan(basis), l as Jahresplan, h.wert as Jahresplan)
            : fuehreKalenderZusammen(pruefeKalender(basis), l as Kalender, h.wert as Kalender)
        if (!gleich(neu, l)) await speichern(art, neu)
        if (gleich(neu, h.wert)) await merkeStand(kennung, h.rev, neu)
        else await hochladen(kennung, art, neu, h.rev)
      }
      const hinweis = zuNeu ? 'Ein Jahresplan stammt aus einer neueren Fassung – bitte die Seite neu laden' : undefined
      return { art: 'ueberall', geaendert, ...(hinweis ? { hinweis } : {}) }
    } catch (e) {
      if (e instanceof TresorKonflikt) continue // ein anderes Gerät war schneller
      console.warn('Abgleich der Jahresplanung fehlgeschlagen', e)
      return { art: 'fehler', meldung: KEINE_VERBINDUNG }
    }
  }
  return { art: 'fehler', meldung: 'Mehrere Geräte speichern gerade gleichzeitig' }
}
