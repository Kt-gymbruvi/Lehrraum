// Bilder und importierte PDF-Seiten: liegen als Dateien (Blob) in IndexedDB auf diesem Gerät, getrennt vom
// Tafelbild, das nur ihre Kennung nennt. Mit dem Tafel-Abgleich (tafelabgleich.ts) gehen sie zusätzlich
// verschlüsselt auf den Server; fehlt eine Datei hier, wird sie von dort geholt.
import { neueId } from '../kern/modell.ts'
import { vorgang } from './datenbank.ts'

export type Datei = { id: string; typ: string; daten: Blob }
/** So liegt eine Datei im Gerätespeicher: als Bytes (seit 12.12.2026), ältere Einträge als Blob */
type Eintrag = { id: string; typ: string; daten: Blob | ArrayBuffer }

/**
 * Legt die Datei als Bytes ab, nicht als Blob: Safari verliert Blobs in IndexedDB gelegentlich (sie lassen sich
 * nach einem Neuladen nicht mehr lesen). Die Bytes werden dabei einmal gelesen – ist die Datei kaputt, fällt es hier auf.
 */
async function lege(d: Datei): Promise<void> {
  const eintrag: Eintrag = { id: d.id, typ: d.typ, daten: await bytesVon(d.daten) }
  await vorgang('dateien', 'readwrite', (s) => s.put(eintrag))
}

export async function speichereDatei(daten: Blob): Promise<string> {
  const id = neueId()
  await lege({ id, typ: daten.type || 'application/octet-stream', daten })
  return id
}

/** Legt eine Datei unter einer vorgegebenen Kennung ab (Fotos der Schüler: die Seite nennt ihre Kennung schon) */
export async function legeDateiAb(id: string, daten: Blob): Promise<void> {
  await lege({ id, typ: daten.type || 'application/octet-stream', daten })
}

/** Bytes eines Blobs (jsdom kennt arrayBuffer() nicht überall) */
export const bytesVon = (b: Blob): Promise<ArrayBuffer> =>
  typeof b.arrayBuffer === 'function'
    ? b.arrayBuffer()
    : new Promise((ok, fehler) => {
        const l = new FileReader()
        l.onload = () => ok(l.result as ArrayBuffer)
        l.onerror = () => fehler(l.error)
        l.readAsArrayBuffer(b)
      })

/** Holt eine fehlende Datei (vom Server) – wird vom Tafel-Abgleich gesetzt. Ein Text statt der Datei sagt, warum es nicht ging. */
let nachladen: ((id: string) => Promise<Datei | string>) | null = null
export function setzeNachladen(tun: typeof nachladen) {
  nachladen = tun
}

export async function ladeDateiEintrag(id: string): Promise<Datei | null> {
  const d = await vorgang<Eintrag | undefined>('dateien', 'readonly', (s) => s.get(id))
  if (!d) return null
  if (Object.prototype.toString.call(d.daten) === '[object ArrayBuffer]') return { id: d.id, typ: d.typ, daten: new Blob([d.daten as ArrayBuffer], { type: d.typ }) }
  return d.daten instanceof Blob ? { id: d.id, typ: d.typ, daten: d.daten } : null
}

const gruende = new Map<string, string>()
/** Warum eine Datei zuletzt nicht geholt werden konnte (für den Platzhalter auf der Tafel) */
export const fehlgrund = (id: string): string | undefined => gruende.get(id)

/** Holt eine Datei – aus dem Gerätespeicher, sonst vom Server. `vomServer`: die Kopie hier übergehen (sie ist kaputt). */
export async function ladeDatei(id: string, { vomServer = false }: { vomServer?: boolean } = {}): Promise<Blob | null> {
  const d = vomServer ? null : await ladeDateiEintrag(id)
  if (d) return d.daten
  const geholt = nachladen ? await nachladen(id).catch((e: unknown) => 'Fehler: ' + String((e as Error)?.message ?? e).slice(0, 80)) : 'ohne Server'
  if (typeof geholt === 'string') {
    gruende.set(id, geholt)
    return null
  }
  gruende.delete(id)
  await lege(geholt)
  return geholt.daten
}

/**
 * Löscht Dateien, die kein Tafelbild mehr braucht. Wird nur beim Öffnen der Tafel aufgerufen – dann gibt es
 * keinen Rückgängig-Verlauf, der ein gelöschtes Bild zurückholen könnte.
 */
export async function raeumeDateienAuf(benutzt: ReadonlySet<string>): Promise<number> {
  const alle = await vorgang<IDBValidKey[]>('dateien', 'readonly', (s) => s.getAllKeys())
  const weg = alle.filter((k): k is string => typeof k === 'string' && !benutzt.has(k))
  for (const id of weg) await vorgang('dateien', 'readwrite', (s) => s.delete(id))
  return weg.length
}
