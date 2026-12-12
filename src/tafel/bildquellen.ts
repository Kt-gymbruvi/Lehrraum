// Bilder zum Zeichnen bereithalten: Die Zeichenfläche fragt nach einer Kennung; ist das Bild noch nicht im
// Arbeitsspeicher, wird es aus dem Gerätespeicher geladen und die Fläche danach neu gezeichnet.
import { bytesVon, fehlgrund, ladeDatei } from '../speicher/dateien.ts'

type Quelle = ImageBitmap | HTMLImageElement
const fertig = new Map<string, Quelle | null>() // null = Datei fehlt oder ist kein Bild
const unterwegs = new Map<string, Promise<Quelle | null>>()
const hoerer = new Set<() => void>()
const versuche = new Map<string, number>() // wie oft ein fehlendes Bild schon vergeblich geholt wurde
const keinBild = new Map<string, string>() // Datei da, aber nicht als Bild lesbar – mit Angaben dazu
const melde = () => hoerer.forEach((h) => h())

async function ueberImg(daten: Blob): Promise<HTMLImageElement> {
  const adresse = URL.createObjectURL(daten)
  try {
    const bild = new Image()
    bild.src = adresse
    await bild.decode()
    return bild
  } finally {
    URL.revokeObjectURL(adresse)
  }
}

/** Bildart an den ersten Bytes erkennen (der gespeicherte Typ kann fehlen oder falsch sein) */
export function bildartVon(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg'
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png'
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'image/gif'
  if (b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp'
  return null
}

class NichtLesbar extends Error {}

/**
 * Öffnet eine Bilddatei. Die Bytes werden erst gelesen und neu verpackt: Safari kann Blobs aus IndexedDB
 * manchmal nicht direkt öffnen. Geht createImageBitmap nicht, noch über ein <img>. Der Fehler nennt Typ, Größe
 * und Anfang der Datei.
 */
async function oeffne(daten: Blob): Promise<Quelle> {
  let bytes: Uint8Array<ArrayBuffer>
  try {
    bytes = new Uint8Array(await bytesVon(daten))
  } catch {
    throw new NichtLesbar('Datei auf dem Gerät nicht lesbar')
  }
  const frisch = new Blob([bytes], { type: bildartVon(bytes) ?? daten.type })
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(frisch)
    } catch {
      /* weiter mit <img> */
    }
  }
  try {
    return await ueberImg(frisch)
  } catch {
    const anfang = [...bytes.slice(0, 4)].map((x) => x.toString(16).padStart(2, '0')).join(' ')
    throw new NichtLesbar(`kein lesbares Bild: ${daten.type || 'ohne Typ'}, ${Math.round(bytes.length / 1024)} kB, ${anfang || 'leer'}`)
  }
}

/** Datei holen und öffnen; ist die Kopie auf dem Gerät kaputt, noch einmal vom Server */
async function holeUndOeffne(id: string): Promise<Quelle | null> {
  const daten = await ladeDatei(id)
  if (!daten) return null
  try {
    return await oeffne(daten)
  } catch (e) {
    const neu = await ladeDatei(id, { vomServer: true }).catch(() => null)
    if (neu) {
      try {
        return await oeffne(neu)
      } catch {
        /* auch die Kopie vom Server ist kein Bild */
      }
    }
    keinBild.set(id, e instanceof NichtLesbar ? e.message : 'kein lesbares Bild')
    return null
  }
}

/** Lädt ein Bild (einmal) und merkt es sich. Liefert null, wenn es die Datei nicht gibt. */
export function ladeBildquelle(id: string): Promise<Quelle | null> {
  if (fertig.has(id)) return Promise.resolve(fertig.get(id) ?? null)
  let p = unterwegs.get(id)
  if (!p) {
    p = holeUndOeffne(id)
      .catch(() => null)
      .then((q) => {
        fertig.set(id, q)
        // Fehlt die Datei, kommt sie vielleicht gleich vom Server (Verbindung, Abgleich): später noch einmal
        // versuchen – nach 20 s, dann immer seltener (höchstens alle 5 min). Danach neu zeichnen, damit die
        // Fläche das Bild wirklich noch einmal anfordert.
        if (q) {
          versuche.delete(id)
          keinBild.delete(id)
        }
        else {
          const n = (versuche.get(id) ?? 0) + 1
          versuche.set(id, n)
          setTimeout(() => {
            if (fertig.get(id) !== null) return
            fertig.delete(id)
            melde()
          }, Math.min(20_000 * 2 ** (n - 1), 300_000))
        }
        unterwegs.delete(id)
        melde()
        return q
      })
    unterwegs.set(id, p)
  }
  return p
}

/** Für das Zeichnen: das Bild, wenn es schon da ist – sonst undefined (lädt dann im Hintergrund) oder null (fehlt). */
export function bildquelle(id: string): Quelle | null | undefined {
  if (fertig.has(id)) return fertig.get(id)
  void ladeBildquelle(id)
  return undefined
}

/** Ein frisch eingefügtes Bild gleich bereitstellen, ohne es erst wieder aus dem Speicher zu lesen. */
export function merkeBildquelle(id: string, q: Quelle) {
  fertig.set(id, q)
}

/** Meldet, wenn ein Bild fertig geladen ist. Liefert die Funktion zum Abbestellen. */
export function beiBildGeladen(tun: () => void): () => void {
  hoerer.add(tun)
  return () => {
    hoerer.delete(tun)
  }
}

/** Warum ein Bild fehlt – für den Platzhalter */
export const bildFehltGrund = (id: string): string | undefined => (keinBild.get(id) ?? fehlgrund(id))

// Logos für Start-Knöpfe (Quizzo, Klassenfunk): mitgeliefert, einmal geladen, danach neu zeichnen
const logos = new Map<string, HTMLImageElement | null>()
/** Logo der Anwendung zum Zeichnen – undefined, solange es lädt (oder ohne Browser, z. B. in Tests) */
export function logoquelle(adresse: string): HTMLImageElement | undefined {
  const da = logos.get(adresse)
  if (da) return da
  if (da === null || typeof Image === 'undefined') return undefined
  logos.set(adresse, null)
  const bild = new Image()
  bild.onload = () => {
    logos.set(adresse, bild)
    melde()
  }
  bild.src = adresse
  return undefined
}
