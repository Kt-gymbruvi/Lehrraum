/**
 * Material freigeben (Mitmachen, SPEC-unterricht-steuern, Etappe M): Lernangebote der Startseite, die die Lehrkraft
 * während einer Freigabe auf die Schülergeräte schiebt – an alle oder nur an eine Gruppe (bei „Seiten verteilen“).
 * Gespeichert werden nur Ordnernamen öffentlicher Lernangebote und Gruppenkennungen (Migration 023), keine Namen.
 * Die Adresse baut die Schülerseite selbst aus dem Ordner – nie eine Adresse vom Server übernehmen.
 */

export const MAX_MATERIAL = 10
const ORDNER = /^[a-z0-9-]{1,60}$/
const GRUPPE = /^[a-z0-9-]{1,20}$/

/** Ein freigegebenes Lernangebot; ohne `gruppe` für alle */
export type Material = { ordner: string; gruppe?: string }

/** Eintrag aus `lernen/angebote.js` der Startseite (nur die Felder, die hier gebraucht werden) */
export type Lernangebot = { ordner: string; titel: string; fach: string; stufen: string[]; thema?: string; text?: string }

export const istOrdner = (x: unknown): x is string => typeof x === 'string' && ORDNER.test(x)

/** Prüft eine Liste vom Server; Ungültiges fällt still weg, höchstens MAX_MATERIAL, keine Doppelten */
export function pruefeMaterial(roh: unknown): Material[] {
  if (!Array.isArray(roh)) return []
  const aus: Material[] = []
  for (const e of roh) {
    if (aus.length >= MAX_MATERIAL) break
    if (!e || typeof e !== 'object') continue
    const { ordner, gruppe } = e as Record<string, unknown>
    if (!istOrdner(ordner)) continue
    if (gruppe !== undefined && !(typeof gruppe === 'string' && GRUPPE.test(gruppe))) continue
    const m: Material = gruppe === undefined ? { ordner } : { ordner, gruppe }
    if (!aus.some((a) => gleich(a, m))) aus.push(m)
  }
  return aus
}

const gleich = (a: Material, b: Material): boolean => a.ordner === b.ordner && a.gruppe === b.gruppe

/** Was ein Schüler sieht: alles ohne Gruppe und das seiner Gruppe; jeder Ordner nur einmal, Reihenfolge bleibt */
export function materialFuer(material: readonly Material[], gruppe: string | null): string[] {
  const aus: string[] = []
  for (const m of material) if ((m.gruppe === undefined || m.gruppe === gruppe) && !aus.includes(m.ordner)) aus.push(m.ordner)
  return aus
}

/** Fügt ein Angebot hinzu (für alle oder eine Gruppe); „für alle“ ersetzt Einträge desselben Ordners für Gruppen */
export function materialHinzu(material: readonly Material[], ordner: string, gruppe?: string): Material[] {
  if (!istOrdner(ordner)) return [...material]
  const neu: Material = gruppe === undefined ? { ordner } : { ordner, gruppe }
  if (material.some((m) => gleich(m, neu) || (m.ordner === ordner && m.gruppe === undefined))) return [...material]
  const rest = gruppe === undefined ? material.filter((m) => m.ordner !== ordner) : [...material]
  return rest.length >= MAX_MATERIAL ? [...material] : [...rest, neu]
}

export const materialWeg = (material: readonly Material[], m: Material): Material[] => material.filter((x) => !gleich(x, m))

/** Adresse des Angebots im Blatt (gleiche Herkunft; `?blatt` blendet die Leiste „‹ Lernangebote“ aus) */
export const materialAdresse = (ordner: string, basis = '/'): string => `${basis}lernen/${ordner}/?blatt`

/** Adresse des Angebots im eigenen Tab (Beamer) – mit Leiste „‹ Lernangebote“ */
export const lernangebotAdresse = (ordner: string, basis = '/'): string => (istOrdner(ordner) ? `${basis}lernen/${ordner}/` : `${basis}lernen/`)

/** Volle Adresse des Angebots für den QR-Code der Schüler: Herkunft (z. B. https://kt-gymbruvi.github.io) davor, ohne Rückweg zur Tafel */
export const lernangebotLink = (ordner: string, ursprung: string): string => `${ursprung.replace(/\/+$/, '')}${lernangebotAdresse(ordner)}`

/** Prüft die Liste aus `angebote.js`; Ungültiges fällt weg */
export function pruefeAngebote(roh: unknown): Lernangebot[] {
  if (!Array.isArray(roh)) return []
  const aus: Lernangebot[] = []
  for (const e of roh) {
    if (!e || typeof e !== 'object') continue
    const a = e as Record<string, unknown>
    if (!istOrdner(a.ordner) || typeof a.titel !== 'string' || typeof a.fach !== 'string') continue
    const stufen = Array.isArray(a.stufen) ? a.stufen.filter((s): s is string => typeof s === 'string') : []
    aus.push({
      ordner: a.ordner, titel: a.titel.slice(0, 120), fach: a.fach, stufen,
      ...(typeof a.thema === 'string' ? { thema: a.thema } : {}),
      ...(typeof a.text === 'string' ? { text: a.text.slice(0, 300) } : {}),
    })
  }
  return aus
}

/** Jahrgang aus dem Namen einer Klasse („7b“ → „7“, „10a“ → „10“, „Q1“/„12“/„13“ → „sek2“); null, wenn unklar */
export function stufeAusKlasse(name: string): string | null {
  const t = name.trim().toLowerCase()
  if (/^(q[12]|e-?phase|1[23])/.test(t)) return 'sek2'
  const z = /^(\d{1,2})/.exec(t)
  if (!z) return null
  const n = Number(z[1])
  return n >= 5 && n <= 11 ? String(n) : null
}

/** Filter der Auswahl: Fach, Jahrgang (Angebote ohne Stufen gelten für alle), Suche im Titel und Text */
export function filtereAngebote(angebote: readonly Lernangebot[], f: { fach?: string | null; stufe?: string | null; suche?: string }): Lernangebot[] {
  const q = (f.suche ?? '').trim().toLowerCase()
  return angebote.filter((a) =>
    (!f.fach || a.fach === f.fach) &&
    (!f.stufe || a.stufen.length === 0 || a.stufen.includes(f.stufe)) &&
    (!q || a.titel.toLowerCase().includes(q) || (a.text ?? '').toLowerCase().includes(q)))
}

/** Zeile der Tabelle `lernangebote` (Ordnung, die die Lehrkraft auf der Startseite ändert) */
export type AngebotOrdnung = { ordner: string; titel?: string | null; text?: string | null; fach?: string | null; stufen?: string[] | null; thema?: string | null; sichtbar?: boolean | null }

/** Übernimmt die Ordnung aus der Datenbank wie die Startseite: Felder ersetzen, Ausgeblendetes fällt weg.
 *  Ein Angebot gibt es nur, wenn es in `angebote.js` steht (die Dateien müssen existieren). */
export function mitOrdnung(angebote: readonly Lernangebot[], ordnung: readonly AngebotOrdnung[]): Lernangebot[] {
  const nach = new Map(ordnung.map((o) => [o.ordner, o]))
  const aus: Lernangebot[] = []
  for (const a of angebote) {
    const o = nach.get(a.ordner)
    if (!o) {
      aus.push(a)
      continue
    }
    if (o.sichtbar === false) continue
    aus.push({
      ...a,
      ...(typeof o.titel === 'string' && o.titel ? { titel: o.titel.slice(0, 120) } : {}),
      ...(typeof o.text === 'string' ? { text: o.text.slice(0, 300) } : {}),
      ...(typeof o.fach === 'string' && o.fach ? { fach: o.fach } : {}),
      ...(Array.isArray(o.stufen) ? { stufen: o.stufen.filter((s): s is string => typeof s === 'string') } : {}),
      ...(typeof o.thema === 'string' ? { thema: o.thema } : {}),
    })
  }
  return aus
}

/** Fächer und Jahrgänge für die Filter (aus `angebote.js`) */
export type Auswahlwert = { id: string; name: string }
export function pruefeWerte(roh: unknown): Auswahlwert[] {
  if (!Array.isArray(roh)) return []
  return roh.flatMap((e) => (e && typeof e === 'object' && typeof (e as Auswahlwert).id === 'string' && typeof (e as Auswahlwert).name === 'string' ? [{ id: (e as Auswahlwert).id, name: (e as Auswahlwert).name }] : []))
}
