// Stunde als Datei (SPEC-stunden-und-startknoepfe, Etappe D): ausgewählte Seiten samt ihren Bildern und PDF-Seiten in
// eine Datei `<Titel>.lehrraum` packen und wieder einspielen. Reine Logik ohne Browser-Speicher.
//
// Aufbau der Datei (alles hintereinander, keine Kompression – Bilder sind schon komprimiert):
//   16 Bytes Kennung „LEHRRAUM-STUNDE\n“ · 4 Bytes Länge des Kopfs (big endian) · Kopf als JSON (UTF-8) ·
//   die Bytes der Dateien in der Reihenfolge, die der Kopf nennt.
// Die Datei ist NICHT verschlüsselt. Vornamen an eingeschickten Zetteln werden beim Packen entfernt.
import { benutzteDateien, FORMATE, istDateiId, MAX_SEITEN, neueId, pruefeTafel, TAFEL_SCHEMA, TAFEL_VERSION, type Format, type Seite } from './modell.ts'
import { kopiere } from './seiten.ts'
import { normiert, textVon } from './suche.ts'

export const STUNDE_SCHEMA = 'lehrraum/stunde'
export const STUNDE_VERSION = 1
export const STUNDE_ENDUNG = '.lehrraum'
/** Kennung am Anfang jeder Datei (genau 16 Bytes) */
const KENNUNG = 'LEHRRAUM-STUNDE\n'
/** Größte Datei, die eingespielt wird (ein Unterrichtsblock mit PDF passt gut hinein) */
export const MAX_STUNDE_BYTES = 150 * 1024 * 1024
const MAX_KOPF_BYTES = 20 * 1024 * 1024
/** Höchstens so viele Bilder bzw. PDF-Seiten je Stunde */
const MAX_DATEIEN = 400

export type Bildart = 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp'
export type Stundendatei = { id: string; typ: Bildart; bytes: Uint8Array }
export type Stunde = { titel: string; format: Format; seiten: Seite[]; dateien: Stundendatei[] }

/** Bildart an den ersten Bytes – nur echte Pixelbilder werden angenommen (nie SVG, nie Skripte) */
export function bildartAus(b: Uint8Array): Bildart | null {
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png'
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.length >= 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return 'image/gif'
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp'
  return null
}

/** Seiten von–bis (1-basiert, in beliebiger Reihenfolge eingegeben) als Bereich innerhalb der Tafel */
export function seitenBereich(von: number, bis: number, anzahl: number): { von: number; bis: number } {
  const g = (n: number) => Math.min(anzahl, Math.max(1, Math.round(Number.isFinite(n) ? n : 1)))
  const [a, b] = [g(von), g(bis)]
  return a <= b ? { von: a, bis: b } : { von: b, bis: a }
}

/** Was in die Datei kommt: Kopien der Seiten ohne Vornamen an Zetteln; dazu die Kennungen der nötigen Dateien */
export function stundeAus(seiten: Seite[]): { seiten: Seite[]; dateiIds: string[] } {
  const sauber = seiten.slice(0, MAX_SEITEN).map((s) => ({
    ...s,
    elemente: s.elemente.map((e) => {
      if (e.art !== 'zettel' || e.autor === undefined) return e
      const { autor: _weg, ...ohne } = e
      return ohne
    }),
  }))
  return { seiten: sauber, dateiIds: [...benutzteDateien(sauber)] }
}

/**
 * Seiten, auf denen getippter Text einen Namen der Klasse enthält (Seitennummern ab 1) – für den Hinweis beim
 * Speichern: die Datei ist unverschlüsselt. Gesucht wird nach Vor- und Nachnamen ab 3 Buchstaben als ganzes Wort.
 */
export function seitenMitNamen(seiten: Seite[], namen: readonly { vorname: string; nachname: string }[]): number[] {
  const woerter = [...new Set(namen.flatMap((n) => [n.vorname, n.nachname]).map((w) => normiert(w)).filter((w) => w.length >= 3))]
  if (!woerter.length) return []
  const muster = woerter.map((w) => new RegExp(`(^|[^\\p{L}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'u'))
  return seiten.flatMap((s, i) => {
    const text = normiert(s.elemente.map(textVon).join(' '))
    return text && muster.some((m) => m.test(text)) ? [i + 1] : []
  })
}

/** Dateiname aus dem Titel: ohne Zeichen, die Dateisysteme nicht mögen */
export function stundenName(titel: string): string {
  const name = titel.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
  return `${name || 'Stunde'}${STUNDE_ENDUNG}`
}

/** Packt Titel, Format, Seiten und Dateien in eine Datei */
export function packe(titel: string, format: Format, seiten: Seite[], dateien: { id: string; bytes: Uint8Array }[]): Uint8Array {
  const liste = dateien.flatMap((d) => {
    const typ = bildartAus(d.bytes)
    return typ && istDateiId(d.id) ? [{ id: d.id, typ, bytes: d.bytes }] : []
  })
  const kopf = {
    schema: STUNDE_SCHEMA,
    version: STUNDE_VERSION,
    tafelVersion: TAFEL_VERSION,
    titel: titel.trim().slice(0, 200) || 'Stunde',
    format,
    erstellt: new Date().toISOString(),
    seiten,
    dateien: liste.map((d) => ({ id: d.id, typ: d.typ, laenge: d.bytes.length })),
  }
  const json = new TextEncoder().encode(JSON.stringify(kopf))
  const gesamt = 16 + 4 + json.length + liste.reduce((n, d) => n + d.bytes.length, 0)
  const aus = new Uint8Array(gesamt)
  aus.set(new TextEncoder().encode(KENNUNG), 0)
  new DataView(aus.buffer).setUint32(16, json.length)
  aus.set(json, 20)
  let pos = 20 + json.length
  for (const d of liste) {
    aus.set(d.bytes, pos)
    pos += d.bytes.length
  }
  return aus
}

/** Beginnt der Inhalt mit der Kennung einer Stunde? (zum Erkennen beim Hineinziehen und Einfügen) */
export function istStunde(anfang: Uint8Array): boolean {
  return anfang.length >= 16 && new TextDecoder().decode(anfang.subarray(0, 16)) === KENNUNG
}

const kaputt = () => new Error('Diese Datei ist keine Lehrraum-Stunde oder beschädigt.')

/**
 * Liest eine Stunden-Datei. Alles wird geprüft: Kennung, Größen, Kopf (Seiten über `pruefeTafel`, ältere Fassungen
 * werden dabei umgewandelt), Dateien nur als echte Pixelbilder. Wirft einen Fehler mit deutscher Meldung.
 */
export function entpacke(daten: Uint8Array): Stunde {
  if (daten.length > MAX_STUNDE_BYTES) throw new Error('Die Datei ist zu groß (höchstens 150 MB).')
  if (!istStunde(daten) || daten.length < 20) throw kaputt()
  const laenge = new DataView(daten.buffer, daten.byteOffset, daten.byteLength).getUint32(16)
  if (laenge > MAX_KOPF_BYTES || 20 + laenge > daten.length) throw kaputt()
  let kopf: Record<string, unknown>
  try {
    kopf = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(daten.subarray(20, 20 + laenge)))
  } catch {
    throw kaputt()
  }
  if (typeof kopf !== 'object' || kopf === null || kopf.schema !== STUNDE_SCHEMA) throw kaputt()
  if (typeof kopf.version !== 'number' || typeof kopf.tafelVersion !== 'number') throw kaputt()
  if (kopf.version > STUNDE_VERSION || kopf.tafelVersion > TAFEL_VERSION) throw new Error('Die Stunde stammt aus einer neueren Fassung von Lehrraum. Bitte die Seite neu laden und noch einmal versuchen.')
  const format: Format = FORMATE.includes(kopf.format as Format) ? (kopf.format as Format) : '16:9'
  // Seiten wie eine Tafel prüfen – so gelten dieselben Regeln und Umwandlungen
  const tafel = pruefeTafel({ schema: TAFEL_SCHEMA, version: kopf.tafelVersion, id: 'stunde', format, seiten: kopf.seiten })
  if (!tafel || !Array.isArray(kopf.seiten) || !kopf.seiten.length) throw kaputt()
  const titel = typeof kopf.titel === 'string' && kopf.titel.trim() ? kopf.titel.trim().slice(0, 200) : 'Stunde'

  const dateien: Stundendatei[] = []
  let pos = 20 + laenge
  for (const d of (Array.isArray(kopf.dateien) ? kopf.dateien : []).slice(0, MAX_DATEIEN)) {
    const n = typeof d === 'object' && d && Number.isInteger((d as { laenge?: unknown }).laenge) ? (d as { laenge: number }).laenge : -1
    if (n < 0 || pos + n > daten.length) throw kaputt()
    const bytes = daten.slice(pos, pos + n)
    pos += n
    const id = (d as { id?: unknown }).id
    const typ = bildartAus(bytes)
    if (istDateiId(id) && typ) dateien.push({ id, typ, bytes }) // anderes wird übergangen (das Bild fehlt dann)
  }
  return { titel, format, seiten: tafel.seiten, dateien }
}

/**
 * Die Seiten zum Einfügen in eine Tafel: neue Kennungen für Seiten und Elemente (Gruppen und Verbinder bleiben
 * verbunden), eigene Kennung je eingespieltem PDF – so lassen sich zweimal eingespielte Stunden getrennt bearbeiten.
 * Die Kennungen der Dateien bleiben: dieselbe Datei wird auf dem Gerät nur einmal abgelegt.
 */
export function fuerTafel(seiten: Seite[]): Seite[] {
  const pdfs = new Map<string, string>()
  return seiten.slice(0, MAX_SEITEN).map((s) => ({
    ...s,
    id: neueId(),
    elemente: kopiere(s.elemente).map((e) => {
      if (e.art !== 'bild' || !e.pdf) return e
      if (!pdfs.has(e.pdf)) pdfs.set(e.pdf, neueId())
      return { ...e, pdf: pdfs.get(e.pdf)! }
    }),
  }))
}
