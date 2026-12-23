// Bibliothek der Stunden auf dem Gerät und verschlüsselt auf allen Geräten (SPEC-stunden-und-startknoepfe, Etappe B).
// Je Stunde eine Zeile in `lr_tafeln` mit der Kennung „k-stunde-<Kennung>“, verschlüsselt mit dem Tafel-Schlüssel;
// Bilder wie bei Tafeln im Speicherbereich `lr-dateien`. Die zuletzt geänderte Fassung gilt; Gelöschtes bleibt als
// Grabstein (ohne Seiten), damit es auf den anderen Geräten auch verschwindet.
import { bearbeitet, BIB_PRAEFIX, geloescht, idAusKennung, neueBibStunde, serverKennung, type BibStunde } from '../kern/bibliothek.ts'
import { entpacke, istStunde, MAX_STUNDE_BYTES, type Stunde } from '../kern/stunde.ts'
import { bytesVon, ladeDateiEintrag, legeDateiAb } from './dateien.ts'
import { b64 } from '../kern/tresor.ts'
import { ladeBibliothekLokal, ladeBibStundeLokal, speichereBibStundeLokal, vorgang } from './datenbank.ts'
import { ladeTafelRevs, ladeTafelZeile, speichereTafelZeile, TresorKonflikt } from './server.ts'
import { abgleichSchluessel, ladeDateienHoch, packeBib, packeBibAus, ZuNeu } from './tafelabgleich.ts'

export { ladeBibliothekLokal as ladeBibliothek }

const STAND = 'bibliothek-abgleich' // je Stunde: zuletzt abgeglichene Fassung und Prüfsumme
type Stand = Record<string, { rev: number; pruef: string }>

async function ladeStand(): Promise<Stand> {
  const s = await vorgang<unknown>('einstellungen', 'readonly', (l) => l.get(STAND))
  return typeof s === 'object' && s !== null ? (s as Stand) : {}
}
async function merkeStand(id: string, rev: number, pruef: string) {
  const s = await ladeStand()
  await vorgang('einstellungen', 'readwrite', (l) => l.put({ ...s, [id]: { rev, pruef } }, STAND))
}

/** Prüfsumme des Inhalts – ohne `benutztAm` (bleibt je Gerät) */
async function pruefsumme(s: BibStunde): Promise<string> {
  const inhalt = [s.titel, s.fach, s.jahrgang, s.format, s.seiten, s.geloescht ?? false, s.geaendertAm]
  return b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(inhalt))))
}

// ---------- Ändern (auf dem Gerät; danach `gleicheBibliothekAb`) ----------
export async function legeInBibliothek(s: BibStunde): Promise<void> {
  await speichereBibStundeLokal(s)
}
export async function bearbeiteBibStunde(id: string, e: { titel: string; fach: string; jahrgang: string }): Promise<BibStunde | null> {
  const s = await ladeBibStundeLokal(id)
  if (!s || s.geloescht) return null
  const neu = bearbeitet(s, e)
  await speichereBibStundeLokal(neu)
  return neu
}
export async function loescheBibStunde(id: string): Promise<void> {
  const s = await ladeBibStundeLokal(id)
  if (s && !s.geloescht) await speichereBibStundeLokal(geloescht(s))
}
/** Eingefügt: zuerst in der Liste (nur auf diesem Gerät) */
export async function merkeBenutzt(id: string, jetzt = new Date().toISOString()): Promise<void> {
  const s = await ladeBibStundeLokal(id)
  if (s && !s.geloescht) await speichereBibStundeLokal({ ...s, benutztAm: jetzt })
}

// ---------- Stunden-Datei in die Bibliothek (SPEC-zeitstrahl, Z5) ----------
/** Liest eine `.lehrraum`-Datei (am Inhalt erkannt, nicht an der Endung); wirft mit deutscher Meldung */
export async function leseStundendatei(datei: Blob): Promise<Stunde> {
  if (datei.size > MAX_STUNDE_BYTES) throw new Error('Die Datei ist zu groß (höchstens 150 MB).')
  const bytes = new Uint8Array(await bytesVon(datei))
  if (!istStunde(bytes.subarray(0, 16))) throw new Error('Das ist keine Lehrraum-Stunde (Dateien mit der Endung .lehrraum).')
  return entpacke(bytes)
}

/**
 * Legt eine gelesene Stunde in die Bibliothek (Bilder auf das Gerät, was schon da ist, bleibt). Liegt dieselbe
 * Stunde (gleicher Titel, gleiche Seiten) schon dort, wird sie wiederverwendet statt verdoppelt.
 */
export async function legeStundeInBibliothek(stunde: Stunde, angaben: { fach: string; jahrgang: string }): Promise<BibStunde> {
  for (const d of stunde.dateien) {
    if (!(await ladeDateiEintrag(d.id))) await legeDateiAb(d.id, new Blob([d.bytes as Uint8Array<ArrayBuffer>], { type: d.typ }))
  }
  const neu = neueBibStunde({ titel: stunde.titel, fach: angaben.fach, jahrgang: angaben.jahrgang, format: stunde.format, seiten: stunde.seiten })
  const gleich = (await ladeBibliothekLokal()).find((b) => !b.geloescht && b.titel === neu.titel && JSON.stringify(b.seiten) === JSON.stringify(neu.seiten))
  if (gleich) return gleich
  await speichereBibStundeLokal(neu)
  return neu
}

/** Zahl der Stunden, deren Stand noch nicht auf dem Server liegt */
export async function ungesicherteStunden(): Promise<number> {
  const stand = await ladeStand()
  let n = 0
  for (const s of await ladeBibliothekLokal()) {
    const st = stand[s.id]
    if (st ? st.pruef !== (await pruefsumme(s)) : !s.geloescht) n++
  }
  return n
}

// ---------- Abgleich ----------
export type BibAbgleich =
  | { art: 'nur-hier' }
  | { art: 'ueberall'; geaendert: boolean; hinweis?: string }
  | { art: 'fehler'; meldung: string }

let laeuft: Promise<BibAbgleich> | null = null

/** Gleicht die ganze Bibliothek ab. Läuft schon ein Abgleich, wird auf ihn gewartet. */
export function gleicheBibliothekAb(): Promise<BibAbgleich> {
  laeuft ??= abgleichen().finally(() => {
    laeuft = null
  })
  return laeuft
}

async function abgleichen(): Promise<BibAbgleich> {
  let key: CryptoKey
  try {
    const k = await abgleichSchluessel()
    if (k === 'nur-hier') return { art: 'nur-hier' }
    if (k === 'fehler') return { art: 'fehler', meldung: 'Keine Verbindung – Bibliothek nur auf diesem Gerät' }
    key = k
  } catch {
    return { art: 'fehler', meldung: 'Keine Verbindung – Bibliothek nur auf diesem Gerät' }
  }

  for (let versuch = 0; versuch < 3; versuch++) {
    try {
      let geaendert = false
      let zuNeu = 0
      const lokal = new Map((await ladeBibliothekLokal()).map((s) => [s.id, s]))
      const stand = await ladeStand()
      const server = new Map<string, number>()
      for (const z of await ladeTafelRevs(BIB_PRAEFIX)) {
        const id = idAusKennung(z.tafel)
        if (id) server.set(id, z.rev)
      }

      const hochladen = async (s: BibStunde, erwartet: number, pruef: string) => {
        if (!s.geloescht) await ladeDateienHoch(key, s.seiten)
        const { iv, daten } = await packeBib(key, s)
        await merkeStand(s.id, await speichereTafelZeile(serverKennung(s.id), erwartet, iv, daten), pruef)
      }
      /** Stand vom Server holen; null, wenn er nicht lesbar ist (dann bleibt alles, wie es ist) */
      const holen = async (id: string): Promise<{ s: BibStunde; rev: number } | null> => {
        const z = await ladeTafelZeile(serverKennung(id))
        if (!z) return null
        try {
          return { s: await packeBibAus(key, z), rev: z.rev }
        } catch (e) {
          if (e instanceof ZuNeu) zuNeu++
          else console.warn('Stunde der Bibliothek nicht lesbar', id)
          return null
        }
      }
      const uebernehmen = async (neu: BibStunde, rev: number, alt?: BibStunde) => {
        await speichereBibStundeLokal(alt?.benutztAm && !neu.geloescht ? { ...neu, benutztAm: alt.benutztAm } : neu)
        await merkeStand(neu.id, rev, await pruefsumme(neu))
        geaendert = true
      }

      for (const id of new Set([...lokal.keys(), ...server.keys()])) {
        const l = lokal.get(id)
        const rev = server.get(id) ?? 0
        const st = stand[id]
        if (!l) {
          // nur auf dem Server: holen (auch Grabsteine, damit sie nicht wieder hochgeladen werden)
          if (st?.rev === rev) continue
          const h = await holen(id)
          if (h) await uebernehmen(h.s, h.rev)
          continue
        }
        const pruef = await pruefsumme(l)
        if (rev === 0) {
          // noch nicht auf dem Server – ein Grabstein von etwas, das nie oben war, bleibt hier
          if (!l.geloescht) await hochladen(l, 0, pruef)
          continue
        }
        if (st?.rev === rev) {
          if (st.pruef !== pruef) await hochladen(l, rev, pruef) // nur hier geändert
          continue
        }
        // auf dem Server ein anderer Stand
        const h = await holen(id)
        if (!h) continue
        const serverPruef = await pruefsumme(h.s)
        if (serverPruef === pruef) await merkeStand(id, h.rev, pruef)
        else if ((st && st.pruef === pruef) || h.s.geaendertAm >= l.geaendertAm) await uebernehmen(h.s, h.rev, l)
        else await hochladen(l, h.rev, pruef)
      }
      const hinweis = zuNeu ? `${zuNeu === 1 ? '1 Stunde stammt' : `${zuNeu} Stunden stammen`} aus einer neueren Fassung – bitte die Seite neu laden` : undefined
      return { art: 'ueberall', geaendert, ...(hinweis ? { hinweis } : {}) }
    } catch (e) {
      if (e instanceof TresorKonflikt) continue // ein anderes Gerät war schneller
      console.warn('Abgleich der Bibliothek fehlgeschlagen', e)
      return { art: 'fehler', meldung: 'Keine Verbindung – Bibliothek nur auf diesem Gerät' }
    }
  }
  return { art: 'fehler', meldung: 'Mehrere Geräte speichern gerade gleichzeitig' }
}
