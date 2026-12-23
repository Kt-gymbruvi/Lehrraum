// Lokaler Speicher der Tafel: IndexedDB auf diesem Gerät. Nichts davon wird an einen Server geschickt.
//   tafeln         – Tafelbilder (Schlüssel: id)
//   einstellungen  – einzelne Werte, z. B. welche Tafel zuletzt offen war, die Kopie zum Einfügen („ablage“)
//                    die eigenen Farbplätze („farbplaetze“) und das zuletzt benutzte Werkzeug mit Farbe, Stärke
//                    und Radierer („werkzeugwahl“)
//   dateien        – Bilder und importierte PDF-Seiten (siehe dateien.ts)
//   klassen        – Klassen der Lehrkraft (Schlüssel: id)
//   Die Bibliothek der Stunden liegt in „einstellungen“ unter „stunde:<Kennung>“ – so braucht es keine neue
//   Datenbank-Version (die Startseite öffnet dieselbe Datenbank).
// Jedes Lehrkraft-Konto hat auf dem Gerät eine eigene Datenbank (konto.ts).
// Die Startseite der Plattform liest „klassen“ mit (gleiche Adresse, gleiche Datenbank) – nur lesend.
import { pruefeAblage, type Ablage } from '../kern/ablage.ts'
import { neueEinstellungen, pruefeEinstellungen, type Einstellungen } from '../kern/einstellungen.ts'
import { neueFarbplaetze, pruefeFarbplaetze } from '../kern/farben.ts'
import { klassenName, pruefeKlasse, type Klasse } from '../kern/klassen.ts'
import { pruefeBibStunde, zumSpeichern, type BibStunde } from '../kern/bibliothek.ts'
import { neuesTafelbild, pruefeTafel, type Tafelbild } from '../kern/modell.ts'

import { GAST_DATENBANK, istGast, leereGastDatenbank } from './gast.ts'
import { speicherName, vergissKontoFuerTests } from './konto.ts'

const VERSION = 3
const LETZTE = 'letzte-tafel'
const FREIE = 'freie-tafel'

let offen: Promise<IDBDatabase> | null = null

function oeffne(): Promise<IDBDatabase> {
  offen ??= (istGast() ? leereGastDatenbank().then(() => GAST_DATENBANK) : speicherName()).then((name) => new Promise<IDBDatabase>((ok, fehler) => {
    const anfrage = indexedDB.open(name, VERSION)
    anfrage.onupgradeneeded = () => {
      const db = anfrage.result
      if (!db.objectStoreNames.contains('tafeln')) db.createObjectStore('tafeln', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('einstellungen')) db.createObjectStore('einstellungen')
      if (!db.objectStoreNames.contains('dateien')) db.createObjectStore('dateien', { keyPath: 'id' }) // seit Version 2
      if (!db.objectStoreNames.contains('klassen')) db.createObjectStore('klassen', { keyPath: 'id' }) // seit Version 3
    }
    anfrage.onsuccess = () => {
      // Will ein anderer Tab (oder eine neuere Fassung) die Datenbank umbauen, diese Verbindung freigeben
      anfrage.result.onversionchange = () => {
        anfrage.result.close()
        offen = null
      }
      ok(anfrage.result)
    }
    anfrage.onerror = () => {
      offen = null
      fehler(anfrage.error ?? new Error('Der Speicher dieses Geräts lässt sich nicht öffnen.'))
    }
  }))
  return offen
}

export function vorgang<T>(lager: string, art: IDBTransactionMode, tun: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return oeffne().then(
    (db) =>
      new Promise<T>((ok, fehler) => {
        const t = db.transaction(lager, art)
        const anfrage = tun(t.objectStore(lager))
        t.oncomplete = () => ok(anfrage.result)
        t.onerror = () => fehler(t.error ?? new Error('Speichern fehlgeschlagen.'))
        t.onabort = () => fehler(t.error ?? new Error('Speichern abgebrochen (Speicher voll?).'))
      }),
  )
}

export async function speichereTafel(t: Tafelbild): Promise<void> {
  await vorgang('tafeln', 'readwrite', (s) => s.put(t))
  await vorgang('einstellungen', 'readwrite', (s) => s.put(t.id, LETZTE))
}

export async function ladeTafel(id: string): Promise<Tafelbild | null> {
  return pruefeTafel(await vorgang<unknown>('tafeln', 'readonly', (s) => s.get(id)))
}

/** Die zuletzt benutzte Tafel (für die Wiederherstellung nach dem Schließen) oder null */
export async function ladeLetzteTafel(): Promise<Tafelbild | null> {
  const id = await vorgang<unknown>('einstellungen', 'readonly', (s) => s.get(LETZTE))
  return typeof id === 'string' ? ladeTafel(id) : null
}

/** Alle gespeicherten Tafelbilder (z. B. um festzustellen, welche Bilddateien noch gebraucht werden) */
export async function ladeAlleTafeln(): Promise<Tafelbild[]> {
  const alle = await vorgang<unknown[]>('tafeln', 'readonly', (s) => s.getAll())
  return alle.map(pruefeTafel).filter((t): t is Tafelbild => t !== null)
}

export async function loescheTafel(id: string): Promise<void> {
  await vorgang('tafeln', 'readwrite', (s) => s.delete(id))
}

/**
 * Die freie Tafel (ohne Klasse). Gibt es noch keine Festlegung, gilt die zuletzt benutzte Tafel –
 * so bleibt erhalten, was vor der Einführung der Klassen gezeichnet wurde.
 */
export async function ladeFreieTafel(): Promise<Tafelbild | null> {
  const id = await vorgang<unknown>('einstellungen', 'readonly', (s) => s.get(FREIE))
  if (typeof id === 'string') return ladeTafel(id)
  const letzte = await ladeLetzteTafel()
  // Die zuletzt benutzte Tafel kann die einer Klasse sein – die ist nicht die freie Tafel
  if (!letzte || (await ladeKlassen()).some((k) => k.tafelId === letzte.id)) return null
  await merkeFreieTafel(letzte.id)
  return letzte
}
export async function merkeFreieTafel(id: string): Promise<void> {
  await vorgang('einstellungen', 'readwrite', (s) => s.put(id, FREIE))
}

// ---------- Kopie (Ablage) für Kopieren und Einfügen zwischen den Tafeln ----------
const ABLAGE = 'ablage'

/** Was zuletzt kopiert wurde (für alle Tafeln dieses Geräts) oder null */
export async function ladeAblage(): Promise<Ablage | null> {
  return pruefeAblage(await vorgang<unknown>('einstellungen', 'readonly', (s) => s.get(ABLAGE)))
}
/** Ersetzt die vorige Kopie */
export async function merkeAblage(a: Ablage): Promise<void> {
  await vorgang('einstellungen', 'readwrite', (s) => s.put(a, ABLAGE))
}

// ---------- Eigene Farbplätze (je Gerät, für alle Tafeln) ----------
const FARBPLAETZE = 'farbplaetze'

export async function ladeFarbplaetze(): Promise<string[]> {
  return pruefeFarbplaetze(await vorgang<unknown>('einstellungen', 'readonly', (s) => s.get(FARBPLAETZE)))
}
export async function merkeFarbplaetze(farben: string[]): Promise<void> {
  await vorgang('einstellungen', 'readwrite', (s) => s.put(neueFarbplaetze(farben), FARBPLAETZE))
}

// ---------- Zuletzt benutzt: Werkzeug, Farbe, Stärke, Radierer (je Gerät, für alle Tafeln) ----------
const WERKZEUGWAHL = 'werkzeugwahl'

export async function ladeEinstellungen(): Promise<Einstellungen> {
  return pruefeEinstellungen(await vorgang<unknown>('einstellungen', 'readonly', (s) => s.get(WERKZEUGWAHL)))
}
export async function merkeEinstellungen(e: Einstellungen): Promise<void> {
  await vorgang('einstellungen', 'readwrite', (s) => s.put(neueEinstellungen(e), WERKZEUGWAHL))
}

// ---------- Klassen ----------
export async function ladeKlassen(): Promise<Klasse[]> {
  const alle = await vorgang<unknown[]>('klassen', 'readonly', (s) => s.getAll())
  return alle.map(pruefeKlasse).filter((k): k is Klasse => k !== null)
}
export async function ladeKlasse(id: string): Promise<Klasse | null> {
  return pruefeKlasse(await vorgang<unknown>('klassen', 'readonly', (s) => s.get(id)))
}
export async function speichereKlasse(k: Klasse): Promise<void> {
  await vorgang('klassen', 'readwrite', (s) => s.put(k))
}
/** Löscht die Klasse und ihre Tafel. Bilder der Tafel räumt das nächste Öffnen einer Tafel weg. */
export async function loescheKlasse(k: Klasse): Promise<void> {
  await vorgang('klassen', 'readwrite', (s) => s.delete(k.id))
  if (k.tafelId) await loescheTafel(k.tafelId)
}

const oeffnet = new Map<string, Promise<Tafelbild | null>>()

/**
 * Die Tafel einer Klasse; beim ersten Öffnen wird sie angelegt und in der Klasse vermerkt.
 * Liefert null, wenn es die Klasse auf diesem Gerät nicht gibt.
 * Gleichzeitige Aufrufe für dieselbe Klasse teilen sich ein Ergebnis – sonst entstünden zwei Tafeln.
 */
export function oeffneKlassenTafel(klasseId: string): Promise<Tafelbild | null> {
  let lauf = oeffnet.get(klasseId)
  if (!lauf) {
    lauf = (async () => {
      const klasse = await ladeKlasse(klasseId)
      if (!klasse) return null
      // Vorher festhalten, welche Tafel die freie ist – sonst gälte gleich die Klassentafel als zuletzt benutzt
      await ladeFreieTafel().catch(() => null)
      const vorhanden = klasse.tafelId ? await ladeTafel(klasse.tafelId) : null
      if (vorhanden) return vorhanden
      const neu = neuesTafelbild(klassenName(klasse), klasse.vorlage?.format)
      if (klasse.vorlage?.muster) neu.seiten[0] = { ...neu.seiten[0], muster: klasse.vorlage.muster }
      await speichereTafel(neu)
      // Die Tafel gehört nur zu diesem Gerät: kein neuer Änderungszeitpunkt (sonst gälte die Klasse beim Abgleich als neuer)
      await speichereKlasse({ ...klasse, tafelId: neu.id })
      return neu
    })().finally(() => oeffnet.delete(klasseId))
    oeffnet.set(klasseId, lauf)
  }
  return lauf
}

/** Bittet den Browser, den Speicher dieser Seite nicht von sich aus zu leeren. */
// ---------- Bibliothek der Stunden (Etappe B) ----------
const BIB = 'stunde:'
const bibBereich = () => IDBKeyRange.bound(BIB, BIB + '\uffff')

/** Alle Stunden der Bibliothek auf diesem Gerät, auch Grabsteine */
export async function ladeBibliothekLokal(): Promise<BibStunde[]> {
  const alle = await vorgang<unknown[]>('einstellungen', 'readonly', (l) => l.getAll(bibBereich()))
  return alle.flatMap((x) => pruefeBibStunde(x) ?? [])
}
export async function ladeBibStundeLokal(id: string): Promise<BibStunde | null> {
  return pruefeBibStunde(await vorgang<unknown>('einstellungen', 'readonly', (l) => l.get(BIB + id)))
}
export async function speichereBibStundeLokal(s: BibStunde): Promise<void> {
  await vorgang('einstellungen', 'readwrite', (l) => l.put(zumSpeichern(s), BIB + s.id))
}

export async function bitteUmDauerhaftenSpeicher(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false
  } catch {
    return false
  }
}

/**
 * Beim Abmelden: Klassen, Tafeln, Dateien, Bibliothek und Pläne dieses Kontos vom Gerät nehmen. Es bleiben nur die
 * Farbplätze und das zuletzt benutzte Werkzeug. Vorher prüfen, dass alles auf dem Server liegt (abmelden.ts).
 */
export async function leereSpeicher(): Promise<void> {
  const db = await oeffne()
  await new Promise<void>((ok, fehler) => {
    const t = db.transaction(['tafeln', 'einstellungen', 'dateien', 'klassen'], 'readwrite')
    for (const l of ['tafeln', 'dateien', 'klassen']) t.objectStore(l).clear()
    const e = t.objectStore('einstellungen')
    const alle = e.getAllKeys()
    alle.onsuccess = () => {
      for (const k of alle.result) if (k !== FARBPLAETZE && k !== WERKZEUGWAHL) e.delete(k)
    }
    t.oncomplete = () => ok()
    t.onerror = t.onabort = () => fehler(t.error ?? new Error('Aufräumen fehlgeschlagen.'))
  })
}

/** Nur für Tests: Verbindung schließen, damit die Datenbank gelöscht werden kann. */
export async function schliesseFuerTests(): Promise<void> {
  if (offen) (await offen).close()
  offen = null
  vergissKontoFuerTests()
}
