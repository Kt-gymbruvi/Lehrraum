// Welches Lehrkraft-Konto gehört zu dieser Seite, und in welcher Datenbank liegen seine Klassen und Tafeln?
// Jedes Konto hat auf dem Gerät einen eigenen Speicher – sonst sähe die nächste Lehrkraft am selben PC die Klassen der
// vorigen, und der Abgleich lüde sie in das falsche Konto (Prüfung vom 23.12.2026, docs/DECISIONS.md).
//   „lehrraum“               Speicher aus der Zeit vor der Trennung; gehört dem Konto in localStorage „lehrraum-altbestand“
//   „lehrraum-konto-<Konto>“ Speicher jedes weiteren Kontos auf diesem Gerät
//   „lehrraum-ohne-konto“    ohne Anmeldung (freie Tafel); wird nie in ein Konto übernommen
// Dieselben Regeln stehen für die Startseite in ../Kt-gymbruvi.github.io/gemeinsam/konto.js – immer beide ändern.
// Das Konto steht beim Laden der Seite fest. Wechselt es, lädt main.tsx die Seite neu.

export const ALTBESTAND = 'lehrraum'
export const OHNE_KONTO = 'lehrraum-ohne-konto'
const BESITZER = 'lehrraum-altbestand'
const NICHT_MEINS = 'lehrraum-altbestand-nein:' // + Konto: der Altbestand ließ sich diesem Konto nicht zuordnen
const WARTEN_MS = 6000

const lies = (name: string): string | null => {
  try {
    return window.localStorage.getItem(name)
  } catch {
    return null
  }
}
const schreibe = (name: string, wert: string) => {
  try {
    window.localStorage.setItem(name, wert)
  } catch {
    /* ohne localStorage gibt es auch keine Anmeldung */
  }
}

/** Gibt es überhaupt Konten? (In Tests und ohne Server nicht – dann gilt wie früher ein Speicher für alle.) */
export const mitKonten = (): boolean => !!(import.meta.env.VITE_SUPABASE_URL as string | undefined)

/** Unter diesem Namen legt supabase-js die Anmeldung ab (gemeinsam mit Quizzo, Klassenfunk, Notenbuch, Startseite) */
export function sitzungsName(): string | null {
  try {
    return `sb-${new URL(import.meta.env.VITE_SUPABASE_URL as string).hostname.split('.')[0]}-auth-token`
  } catch {
    return null
  }
}

/** Kennung des Kontos, das gerade auf diesem Gerät angemeldet ist, sonst null – ohne Server-Anfrage */
export function kontoJetzt(): string | null {
  const name = mitKonten() ? sitzungsName() : null
  if (!name) return null
  try {
    const id = (JSON.parse(lies(name) ?? 'null') as { user?: { id?: unknown } } | null)?.user?.id
    return typeof id === 'string' && /^[0-9a-zA-Z-]{1,64}$/.test(id) ? id : null
  } catch {
    return null
  }
}

let seite: string | null | undefined
/** Das Konto, zu dem diese Seite gehört (steht beim ersten Aufruf fest) */
export function seitenKonto(): string | null {
  if (seite === undefined) seite = kontoJetzt()
  return seite
}
/** Hat sich seit dem Laden jemand an-, ab- oder umgemeldet? */
export const kontoGewechselt = (): boolean => kontoJetzt() !== seitenKonto()

type Inhalt = { kennungen: string[]; zuletzt: string }
/**
 * Was in einer der Datenbanken liegt: Kennungen, wie sie auch auf dem Server stehen („k-…“), und die letzte Änderung;
 * null: nichts Eigenes darin
 */
function inhaltVon(datenbank: string): Promise<Inhalt | null> {
  return new Promise((ok, fehler) => {
    const a = indexedDB.open(datenbank) // ohne Version: nichts umbauen
    a.onerror = () => fehler(a.error)
    a.onsuccess = () => {
      const db = a.result
      const lager = ['klassen', 'tafeln', 'einstellungen'].filter((l) => db.objectStoreNames.contains(l))
      if (!lager.length) {
        db.close()
        return ok(null)
      }
      const t = db.transaction(lager, 'readonly')
      const kennungen: string[] = []
      let zuletzt = ''
      let leer = true
      const nimm = (x: unknown) => {
        leer = false
        const am = (x as { geaendertAm?: unknown } | null)?.geaendertAm
        if (typeof am === 'string' && am > zuletzt) zuletzt = am
      }
      for (const l of lager.filter((x) => x !== 'einstellungen')) {
        const r = t.objectStore(l).getAll()
        r.onsuccess = () =>
          r.result.forEach((x) => {
            nimm(x)
            if (l === 'klassen') kennungen.push('k-' + String((x as { id: unknown }).id))
          })
      }
      if (lager.includes('einstellungen')) {
        const r = t.objectStore('einstellungen').getAllKeys()
        r.onsuccess = () => {
          for (const k of r.result.map(String)) {
            const m = /^(stunde|jahresplan):(.+)$/.exec(k)
            if (m) {
              leer = false
              kennungen.push(`k-${m[1]}-${m[2]}`)
            }
          }
        }
      }
      t.oncomplete = () => {
        db.close()
        ok(leer ? null : { kennungen, zuletzt })
      }
      t.onerror = () => {
        db.close()
        fehler(t.error)
      }
    }
  })
}

/** Seit wann ist dieses Konto hier angemeldet (ISO-Zeit)? '' = unbekannt */
function angemeldetSeit(): string {
  try {
    const am = (JSON.parse(lies(sitzungsName() ?? '') ?? 'null') as { user?: { last_sign_in_at?: unknown } } | null)?.user?.last_sign_in_at
    return typeof am === 'string' && !Number.isNaN(Date.parse(am)) ? new Date(am).toISOString() : ''
  } catch {
    return ''
  }
}

/** Kennungen aller Tafeln, Stunden und Pläne dieses Kontos auf dem Server */
async function serverKennungen(): Promise<Set<string>> {
  const { ladeTafelRevs } = await import('./server.ts') // erst hier: server.ts braucht seinerseits diese Datei
  const zeilen = await Promise.race([ladeTafelRevs('k-'), new Promise<never>((_, nein) => setTimeout(() => nein(new Error('Zeit abgelaufen')), WARTEN_MS))])
  return new Set(zeilen.map((z) => z.tafel))
}

/**
 * Gehört der Altbestand dem angemeldeten Konto? 'ja', wenn er leer ist, wenn darin seit der Anmeldung etwas geändert
 * wurde (das kann nur diese Lehrkraft gewesen sein) oder wenn Kennungen daraus auf ihrem Server liegen.
 */
async function gehoertMir(): Promise<'ja' | 'nein' | 'unklar'> {
  try {
    const hier = await inhaltVon(ALTBESTAND)
    if (!hier) return 'ja'
    const seit = angemeldetSeit()
    if (seit && hier.zuletzt > seit) return 'ja'
    const dort = await serverKennungen()
    return hier.kennungen.some((k) => dort.has(k)) ? 'ja' : 'nein'
  } catch (e) {
    console.warn('Zuordnung des Speichers zum Konto nicht möglich', e)
    return 'unklar'
  }
}

async function bestimme(): Promise<string> {
  if (!mitKonten()) return ALTBESTAND
  const ich = seitenKonto()
  if (!ich) return OHNE_KONTO
  const eigener = 'lehrraum-konto-' + ich
  const besitzer = lies(BESITZER)
  if (besitzer) return besitzer === ich ? ALTBESTAND : eigener
  if (lies(NICHT_MEINS + ich)) return eigener
  const meins = await gehoertMir()
  if (meins === 'nein' && !kontoGewechselt()) schreibe(NICHT_MEINS + ich, '1')
  // Ist hier (z. B. einmal ohne Netz) schon etwas im eigenen Speicher entstanden, bleibt es dabei; dann fragt „Meine Klassen“
  if (meins !== 'ja' || kontoGewechselt() || (await inhaltVon(eigener).catch(() => null))) return eigener
  schreibe(BESITZER, ich)
  return ALTBESTAND
}

let name: Promise<string> | null = null
/** Name der Datenbank für diese Seite; bleibt bis zum Neuladen gleich */
export const speicherName = (): Promise<string> => (name ??= bestimme())

/** Liegt auf dem Gerät ein Altbestand mit Inhalt, der noch keinem Konto gehört? */
export async function altbestandHerrenlos(): Promise<boolean> {
  if (!mitKonten() || lies(BESITZER)) return false
  return (await inhaltVon(ALTBESTAND).catch(() => null)) !== null
}
/** Die Lehrkraft bestätigt, dass der Altbestand ihr gehört. Danach die Seite neu laden. */
export function ordneAltbestandZu(): boolean {
  const ich = seitenKonto()
  if (!ich || kontoGewechselt() || lies(BESITZER)) return false
  schreibe(BESITZER, ich)
  return true
}

/** Nur für Tests: wie ein Neuladen der Seite */
export function vergissKontoFuerTests(): void {
  seite = undefined
  name = null
}
