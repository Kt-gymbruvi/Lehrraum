// Mitmachen per QR-Code (SPEC-schuelerseiten.md, Etappe 1): reine Logik ohne React, Browser-Speicher und Server.
//
// Eine Sitzung gibt eine Klasse für kurze Zeit frei. Der Sitzungsschlüssel (AES-256-GCM) steckt im QR-Code hinter
// dem `#` der Adresse und geht nie an einen Server. Namensliste und Schülerseiten werden damit auf dem Gerät
// verschlüsselt; der Server sieht nur Platzkennungen (zufällig je Sitzung) und verschlüsselte Daten.

import { pruefeSammeln, type Sammeln } from './sammeln.ts'
import { pruefeAbstimmen, type Abstimmen } from './abstimmen.ts'
import { MAX_SEITEN_JE_GRUPPE, pruefeVerteilen, type Verteilen } from './verteilen.ts'
import { b64, entschluessele, unb64, verschluessele, type Box } from './tresor.ts'
import { kopiere } from './seiten.ts'
import { entsperreRahmen } from './conceptmap.ts'
import { neueId, neueSeite, neuesTafelbild, pruefeTafel, type Element, type Seite, type Text } from './modell.ts'
import { namenSortiert, pruefeSchueler, type Schueler } from './klassen.ts'

export const SITZUNG_SCHEMA = 'lehrraum/mitmachen'
export const ABGABE_SCHEMA = 'lehrraum/abgabe'
export const SITZUNG_VERSION = 1
/** Sitzungsdaten mit `verteilen` und Abgaben mit mehreren Seiten (Seiten an Gruppen verteilen, Etappe G1); ältere Geräte lehnen sie ab, statt sie falsch zu lesen */
export const SITZUNG_VERSION_GRUPPEN = 2
type Version = typeof SITZUNG_VERSION | typeof SITZUNG_VERSION_GRUPPEN
/** Plätze einer Freigabe: Schüler der Klasse und Gäste zusammen */
export const MAX_PLAETZE = 100
/** Plätze für Schüler, die nicht in der Liste stehen (Gast 1, Gast 2, …) */
export const MAX_GAESTE = 10
/** Bilder je Seite eines Schülers (die Lehrkraft-Seite zeigt sie alle) */
export const MAX_SCHUELER_BILDER = 8

// ---------- Zeit ----------
/** Zur Auswahl beim Freigeben (Minuten) */
export const DAUERN = [10, 20, 45, 90] as const
export const MAX_DAUER = 180
/** So lange bleiben die Seiten nach dem Ende zum Durchsehen auf dem Server (verschlüsselt), dann löscht der Server sie */
export const AUFBEWAHRUNG_STUNDEN = 48

export type Zeitraum = { beginn: string; ende: string }

const zeit = (iso: string): number => new Date(iso).getTime()
const minutenOk = (m: number): number => (Number.isFinite(m) ? Math.min(MAX_DAUER, Math.max(1, Math.round(m))) : DAUERN[0])

/** Zeitraum ab jetzt für so viele Minuten (1 bis MAX_DAUER) */
export function zeitraum(jetzt: Date, minuten: number): Zeitraum {
  const beginn = jetzt.getTime()
  return { beginn: new Date(beginn).toISOString(), ende: new Date(beginn + minutenOk(minuten) * 60_000).toISOString() }
}

/** Offen, solange das Ende nicht erreicht ist; ungültige Zeitangaben gelten als geschlossen */
export function istOffen(z: Zeitraum, jetzt: Date): boolean {
  const b = zeit(z.beginn)
  const e = zeit(z.ende)
  return Number.isFinite(b) && Number.isFinite(e) && jetzt.getTime() >= b && jetzt.getTime() < e
}

/** Verbleibende ganze Sekunden (nie negativ) */
export function restSekunden(z: Zeitraum, jetzt: Date): number {
  const e = zeit(z.ende)
  return Number.isFinite(e) ? Math.max(0, Math.ceil((e - jetzt.getTime()) / 1000)) : 0
}

/** Verlängert um Minuten ab dem späteren von Ende und jetzt, höchstens MAX_DAUER ab jetzt */
export function verlaengert(z: Zeitraum, minuten: number, jetzt: Date): Zeitraum {
  const alt = Math.max(zeit(z.ende), jetzt.getTime())
  const neu = Math.min(alt + minutenOk(minuten) * 60_000, jetzt.getTime() + MAX_DAUER * 60_000)
  return { ...z, ende: new Date(Math.max(neu, zeit(z.ende))).toISOString() }
}

/** Beim Wechsel zum Abstimmen bleiben mindestens so viele Minuten (SPEC-sammeln-dann-abstimmen) */
export const MIN_ABSTIMMEN_MINUTEN = 5

/** Neues Ende, wenn weniger als `minuten` übrig sind (dann jetzt + `minuten`); sonst null = Ende bleibt */
export function endeMindestens(ende: string, jetzt: Date, minuten = MIN_ABSTIMMEN_MINUTEN): string | null {
  const soll = jetzt.getTime() + minuten * 60_000
  return zeit(ende) < soll ? new Date(soll).toISOString() : null
}

/** Beendet sofort (ein schon abgelaufener Zeitraum bleibt, wie er ist) */
export const beendet = (z: Zeitraum, jetzt: Date): Zeitraum => (istOffen(z, jetzt) ? { ...z, ende: jetzt.toISOString() } : z)

/** Zeitpunkt, ab dem der Server die Sitzung samt Seiten löscht */
export const loeschzeit = (ende: string): string => new Date(zeit(ende) + AUFBEWAHRUNG_STUNDEN * 3_600_000).toISOString()

// ---------- Kennungen und Schlüssel ----------
const b64url = (daten: Uint8Array | ArrayBuffer): string => b64(daten).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64url = (s: string): Uint8Array<ArrayBuffer> => {
  const t = s.replace(/-/g, '+').replace(/_/g, '/')
  return unb64(t + '='.repeat((4 - (t.length % 4)) % 4))
}

const CODE = /^[A-Za-z0-9_-]{22}$/
const SCHLUESSEL = /^[A-Za-z0-9_-]{43}$/
const KENNUNG = /^[0-9A-Za-z_-]{1,64}$/

export const istSitzungsCode = (x: unknown): x is string => typeof x === 'string' && CODE.test(x)
export const istSitzungsSchluessel = (x: unknown): x is string => typeof x === 'string' && SCHLUESSEL.test(x)

/** Zufälliger Sitzungscode (128 Bit): findet die Sitzung auf dem Server, entschlüsselt nichts */
export const neuerSitzungsCode = (): string => b64url(crypto.getRandomValues(new Uint8Array(16)))

/** Zufälliger Sitzungsschlüssel (256 Bit) als Text für den QR-Code; er verlässt das Gerät der Lehrkraft nur im `#`-Teil der Adresse */
export const neuerSitzungsSchluessel = (): string => b64url(crypto.getRandomValues(new Uint8Array(32)))

/** Schlüssel aus dem Text im QR-Code; nicht exportierbar. Wirft bei ungültigem Text. */
export async function sitzungsSchluessel(text: string): Promise<CryptoKey> {
  if (!istSitzungsSchluessel(text)) throw new Error('Ungültiger Sitzungsschlüssel')
  return crypto.subtle.importKey('raw', unb64url(text), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

/** Geheimnis eines belegten Platzes: Das Gerät des Schülers behält es, der Server nur den Hash davon */
export const neuesPlatzGeheimnis = (): string => b64url(crypto.getRandomValues(new Uint8Array(16)))

export async function geheimnisHash(geheimnis: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(geheimnis)))
  return Array.from(h, (x) => x.toString(16).padStart(2, '0')).join('')
}

// ---------- Adresse im QR-Code ----------
/** Adresse der Schülerseite; Code und Schlüssel stehen hinter dem `#` und gehen nie an einen Server */
export function mitmachenAdresse(basis: string, code: string, schluessel: string): string {
  return `${basis.split('#')[0]}#/mitmachen/${code}/${schluessel}`
}

/** Liest Code und Schlüssel aus dem `#`-Teil der Adresse; sonst null */
export function liesMitmachen(hash: string): { code: string; schluessel: string } | null {
  const m = /^#?\/?mitmachen\/([^/]+)\/([^/]+)\/?$/.exec(hash)
  return m && istSitzungsCode(m[1]) && istSitzungsSchluessel(m[2]) ? { code: m[1], schluessel: m[2] } : null
}

// ---------- Seiten von Schülern ----------
/** Obergrenze für die Größe einer verschlüsselten Seite (Zeichen des JSON) */
export const MAX_ABGABE_ZEICHEN = 2_000_000

/**
 * Prüft eine Seite mit der Prüfung der Tafel. Bilder, Hintergrundbild und PDF-Seiten bleiben erhalten, aber nur als
 * Kennung der Datei: Die Bytes gehen getrennt und verschlüsselt über den Server (Fotos der Schüler, Bilder des
 * Aufgabenblatts).
 */
function pruefeSeite(roh: unknown): Seite | null {
  // pruefeTafel wirft Ungültiges still weg und ersetzt es durch eine leere Seite: also Form und Kennung vorher prüfen
  if (typeof roh !== 'object' || roh === null) return null
  const r = roh as Record<string, unknown>
  if (typeof r.id !== 'string' || !r.id || !Array.isArray(r.elemente)) return null
  const t = pruefeTafel({ ...neuesTafelbild(), seiten: [roh] })
  const s = t?.seiten[0]
  if (!s || s.id !== r.id) return null
  return s
}

/** Aufgabenblatt der Lehrkraft: Striche, Texte, Formen, Tabellen, Bilder, Hintergrund (Dateien nur als Kennung) */
export const pruefeSchuelerSeite = (roh: unknown): Seite | null => pruefeSeite(roh)
/** Seite eines Schülers: wie das Aufgabenblatt, dazu seine Fotos (als Bild-Elemente mit Kennung der Datei) */
/** Seite eines Schülers prüfen – Start-Knöpfe fallen weg (sie gehören nur auf die Tafel der Lehrkraft) */
export function pruefeAbgabeSeite(roh: unknown): Seite | null {
  const s = pruefeSeite(roh)
  return s && s.elemente.some((e) => e.art === 'start') ? { ...s, elemente: s.elemente.filter((e) => e.art !== 'start') } : s
}

export type Platz = { platz: string; vorname: string; nachname: string; /** Platz für Schüler, die nicht in der Liste stehen */ gast?: true }

/**
 * Inhalt der verschlüsselten Sitzungsdaten: Klasse, Plätze mit Namen, auf Wunsch eine Vorlage als Hintergrund –
 * oder (statt einer Seite zum Bearbeiten) eine Sammlung von Zetteln zu einer Frage (`sammeln`, Etappe W4) oder eine
 * Abstimmung mit Punkten über Zettel der Tafel (`abstimmen`, Etappe W5) oder einzelne Seiten für Gruppen
 * (`verteilen`, Etappe G1; dann Version 2). Es gilt immer nur eine Art.
 */
export type Sitzungsdaten = { schema: typeof SITZUNG_SCHEMA; version: Version; klasse: string; plaetze: Platz[]; vorlage?: Seite; sammeln?: Sammeln; abstimmen?: Abstimmen; verteilen?: Verteilen }

/** Plätze für alle Schüler der Klasse (nach Namen sortiert), jeder mit neuer, zufälliger Platzkennung – nicht die Schülerkennung */
export function neuePlaetze(schueler: Schueler[], gaeste = 0): Platz[] {
  const namen = namenSortiert(pruefeSchueler(schueler)).map((s): Platz => ({ platz: neueId(), vorname: s.vorname, nachname: s.nachname }))
  const anzahl = Math.max(0, Math.min(MAX_GAESTE, Math.floor(Number.isFinite(gaeste) ? gaeste : 0)))
  const gaesteListe = Array.from({ length: anzahl }, (_, i): Platz => ({ platz: neueId(), vorname: 'Gast', nachname: String(i + 1), gast: true }))
  return [...namen, ...gaesteListe]
}

/** `verteilen.gruppen[].plaetze` nennt hier Schüler-Kennungen der Klasse (nicht Plätze); Gäste wählen ihre Gruppe selbst. */
export function neueSitzungsdaten(klasse: string, schueler: Schueler[], vorlage?: Seite, gaeste = 0, sammeln?: Sammeln, abstimmen?: Abstimmen, verteilen?: Verteilen): Sitzungsdaten {
  const a = abstimmen ? pruefeAbstimmen(abstimmen) : null
  const s = sammeln && !a ? pruefeSammeln(sammeln) : null
  const plaetze = neuePlaetze(schueler, gaeste)
  // Die Plätze entstehen erst hier mit neuen Kennungen: Die Lehrkraft teilt darum Schüler-Kennungen zu, die hier zu
  // Platzkennungen werden (neuePlaetze legt die Schüler in derselben Reihenfolge an). Schüler-Kennungen gehen nie mit.
  const platzVon = new Map(namenSortiert(pruefeSchueler(schueler)).map((x, i) => [x.id, plaetze[i].platz]))
  const mitPlaetzen = verteilen && { ...verteilen, gruppen: verteilen.gruppen.map((g) => ({ ...g, plaetze: g.plaetze.map((id) => platzVon.get(id)).filter((x): x is string => !!x) })) }
  const t = mitPlaetzen && !a && !s ? pruefeVerteilen(mitPlaetzen, pruefeSchuelerSeite) : null
  const v = vorlage && !s && !a && !t ? pruefeSchuelerSeite(vorlage) : null // beim Sammeln, Abstimmen und Verteilen gibt es kein einzelnes Aufgabenblatt
  return { schema: SITZUNG_SCHEMA, version: t ? SITZUNG_VERSION_GRUPPEN : SITZUNG_VERSION, klasse: klasse.slice(0, 80), plaetze, ...(v ? { vorlage: v } : {}), ...(s ? { sammeln: s } : {}), ...(a ? { abstimmen: a } : {}), ...(t ? { verteilen: t } : {}) }
}

/** Prüft entschlüsselte Sitzungsdaten; null bei allem Unbrauchbaren */
export function pruefeSitzungsdaten(roh: unknown): Sitzungsdaten | null {
  if (typeof roh !== 'object' || roh === null) return null
  const r = roh as Record<string, unknown>
  if (r.schema !== SITZUNG_SCHEMA || (r.version !== SITZUNG_VERSION && r.version !== SITZUNG_VERSION_GRUPPEN) || typeof r.klasse !== 'string' || !Array.isArray(r.plaetze)) return null
  const gesehen = new Set<string>()
  const plaetze: Platz[] = []
  for (const x of r.plaetze) {
    if (typeof x !== 'object' || x === null) continue
    const p = x as Record<string, unknown>
    if (typeof p.platz !== 'string' || !KENNUNG.test(p.platz) || gesehen.has(p.platz)) continue
    const vorname = typeof p.vorname === 'string' ? p.vorname.slice(0, 40) : ''
    const nachname = typeof p.nachname === 'string' ? p.nachname.slice(0, 40) : ''
    if (!vorname && !nachname) continue
    gesehen.add(p.platz)
    plaetze.push({ platz: p.platz, vorname, nachname, ...(p.gast === true ? { gast: true as const } : {}) })
    if (plaetze.length >= MAX_PLAETZE) break
  }
  const abstimmen = r.abstimmen === undefined ? null : pruefeAbstimmen(r.abstimmen)
  const sammeln = r.sammeln === undefined || abstimmen ? null : pruefeSammeln(r.sammeln)
  const vt = r.version === SITZUNG_VERSION_GRUPPEN && r.verteilen !== undefined && !sammeln && !abstimmen ? pruefeVerteilen(r.verteilen, pruefeSchuelerSeite) : null
  // Zuteilung nur an Plätze, die es gibt
  const platzIds = new Set(plaetze.map((p) => p.platz))
  const verteilen = vt ? { ...vt, gruppen: vt.gruppen.map((g) => ({ ...g, plaetze: g.plaetze.filter((p) => platzIds.has(p)) })) } : null
  if (r.version === SITZUNG_VERSION_GRUPPEN && !verteilen) return null // Version 2 gibt es nur mit Verteilung
  const vorlage = r.vorlage === undefined || sammeln || abstimmen || verteilen ? null : pruefeSchuelerSeite(r.vorlage)
  return { schema: SITZUNG_SCHEMA, version: verteilen ? SITZUNG_VERSION_GRUPPEN : SITZUNG_VERSION, klasse: r.klasse.slice(0, 80), plaetze, ...(vorlage ? { vorlage } : {}), ...(sammeln ? { sammeln } : {}), ...(abstimmen ? { abstimmen } : {}), ...(verteilen ? { verteilen } : {}) }
}

/**
 * Sitzungsdaten für den Wechsel von „Zettel sammeln“ zu „Abstimmen“ in derselben Freigabe: gleiche Klasse und
 * Plätze (die Schüler bleiben angemeldet), ohne Sammeln, Aufgabenblatt und Verteilung, mit der Abstimmung.
 * null, wenn die Abstimmung nichts zur Wahl hat.
 */
export function abstimmenNachSammeln(daten: Sitzungsdaten, abstimmen: Abstimmen): Sitzungsdaten | null {
  const a = pruefeAbstimmen(abstimmen)
  if (!a) return null
  return { schema: SITZUNG_SCHEMA, version: SITZUNG_VERSION, klasse: daten.klasse, plaetze: daten.plaetze, abstimmen: a }
}

export const verschluesseleSitzung = (schluessel: CryptoKey, daten: Sitzungsdaten): Promise<Box> => verschluessele(schluessel, daten)

export async function oeffneSitzung(schluessel: CryptoKey, box: Box): Promise<Sitzungsdaten | null> {
  try {
    return pruefeSitzungsdaten(await entschluessele(schluessel, box))
  } catch {
    return null
  }
}

/** Anzeigename eines Platzes: „Vorname Nachname“ */
export const platzName = (p: Pick<Platz, 'vorname' | 'nachname'>): string => [p.vorname, p.nachname].filter(Boolean).join(' ')

/**
 * Abgabe eines Platzes. Version 1: eine Seite. Version 2 (Seiten an Gruppen verteilen): die Seiten der Gruppe in
 * `seiten` und die Kennung der Gruppe; `seite` ist dann die erste davon (für Stellen, die nur eine Seite zeigen).
 */
export type Abgabe = { schema: typeof ABGABE_SCHEMA; version: Version; platz: string; stand: number; seite: Seite; seiten?: Seite[]; gruppe?: string; meldung?: Meldung }

/** Was ein Schüler der Lehrkraft zeigt (Knöpfe „Fertig“ und „Hilfe“); fehlt sie, gilt nichts. Wird mit der Seite verschlüsselt. */
export type Meldung = 'fertig' | 'hilfe'
export const istMeldung = (x: unknown): x is Meldung => x === 'fertig' || x === 'hilfe'
const mitMeldung = (meldung?: Meldung) => (meldung ? { meldung } : {})

/**
 * Verschlüsselt die Seite eines Schülers. Die Platzkennung steckt im Inhalt, damit der Server keine Seite unter
 * einem fremden Platz unterschieben kann; `stand` zählt hoch, damit ein älterer Stand einen neueren nie ersetzt.
 * Wirft, wenn die Seite ungültig oder zu groß ist.
 */
export async function verschluesseleAbgabe(schluessel: CryptoKey, platz: string, seite: Seite, stand: number, meldung?: Meldung): Promise<Box> {
  const sauber = pruefeAbgabeSeite(seite)
  if (!sauber || !KENNUNG.test(platz)) throw new Error('Ungültige Seite')
  const abgabe: Abgabe = { schema: ABGABE_SCHEMA, version: SITZUNG_VERSION, platz, stand, seite: sauber, ...mitMeldung(meldung) }
  if (JSON.stringify(abgabe).length > MAX_ABGABE_ZEICHEN) throw new Error('Seite zu groß')
  return verschluessele(schluessel, abgabe)
}

/**
 * Verschlüsselt die Seiten eines Schülers einer Gruppe (Version 2). Wie `verschluesseleAbgabe`, dazu die Kennung der
 * Gruppe; höchstens MAX_SEITEN_JE_GRUPPE Seiten. Wirft bei ungültigen oder zu großen Seiten.
 */
export async function verschluesseleGruppenAbgabe(schluessel: CryptoKey, platz: string, gruppe: string, seiten: Seite[], stand: number, meldung?: Meldung): Promise<Box> {
  const sauber = seiten.map(pruefeAbgabeSeite)
  if (!sauber.length || sauber.length > MAX_SEITEN_JE_GRUPPE || sauber.some((s) => !s) || !KENNUNG.test(platz) || !KENNUNG.test(gruppe)) throw new Error('Ungültige Seite')
  const ok = sauber as Seite[]
  const abgabe = { schema: ABGABE_SCHEMA, version: SITZUNG_VERSION_GRUPPEN, platz, stand, gruppe, seiten: ok, ...mitMeldung(meldung) }
  if (JSON.stringify(abgabe).length > MAX_ABGABE_ZEICHEN) throw new Error('Seite zu groß')
  return verschluessele(schluessel, abgabe)
}

/**
 * Entschlüsselt und prüft eine Abgabe; null bei falschem Schlüssel, veränderten Daten oder fremdem Platz. Ob die
 * Seiten einer Gruppen-Abgabe zur Gruppe gehören, prüft `bereinigeGruppenSeiten` (`kern/verteilen.ts`).
 */
export async function oeffneAbgabe(schluessel: CryptoKey, box: Box, platz: string): Promise<Abgabe | null> {
  try {
    const r = (await entschluessele(schluessel, box)) as Record<string, unknown> | null
    if (!r || r.schema !== ABGABE_SCHEMA || r.platz !== platz) return null
    if (typeof r.stand !== 'number' || !Number.isFinite(r.stand)) return null
    const meldung = mitMeldung(istMeldung(r.meldung) ? r.meldung : undefined)
    if (r.version === SITZUNG_VERSION_GRUPPEN) {
      if (typeof r.gruppe !== 'string' || !KENNUNG.test(r.gruppe) || !Array.isArray(r.seiten)) return null
      const seiten: Seite[] = []
      for (const x of r.seiten.slice(0, MAX_SEITEN_JE_GRUPPE)) {
        const s = pruefeAbgabeSeite(x)
        if (s && !seiten.some((t) => t.id === s.id)) seiten.push(s)
      }
      return seiten.length ? { schema: ABGABE_SCHEMA, version: SITZUNG_VERSION_GRUPPEN, platz, stand: r.stand, gruppe: r.gruppe, seite: seiten[0], seiten, ...meldung } : null
    }
    if (r.version !== SITZUNG_VERSION) return null
    const seite = pruefeAbgabeSeite(r.seite)
    return seite ? { schema: ABGABE_SCHEMA, version: SITZUNG_VERSION, platz, stand: r.stand, seite, ...meldung } : null
  } catch {
    return null
  }
}

// ---------- Fotos ----------
/** Obergrenze für ein verschlüsseltes Foto (Zeichen Base64); der Server prüft dasselbe */
export const MAX_BILD_ZEICHEN = 2_500_000
/** So viele Bytes darf ein Bild vor dem Verschlüsseln höchstens haben (Base64 macht aus 3 Bytes 4 Zeichen, dazu 16 Bytes Prüfsumme; mit Reserve) */
export const MAX_BILD_BYTES = Math.floor((MAX_BILD_ZEICHEN / 4) * 3) - 16 - 50_000

/** Bilder des Aufgabenblatts bzw. der verteilten Seiten: höchstens so viele je Freigabe, der Server prüft dasselbe (Migration 019: 12, Migration 021: 30) */
export const MAX_VORLAGE_BILDER = 30
/** Die Bilder des Aufgabenblatts sind an diesen festen „Platz“ gebunden (statt an den Platz eines Schülers) */
export const VORLAGE_PLATZ = 'vorlage'

/** Bildart nach den ersten Bytes (die Datei selbst trägt ihre Art nicht mit): PNG oder sonst JPEG */
export const bildTyp = (bytes: Uint8Array): string =>
  bytes.length > 3 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 ? 'image/png' : 'image/jpeg'

/**
 * Verschlüsselt die Bytes eines Fotos. Platz und Kennung des Bildes sind als zusätzliche Angabe gebunden: Der Server
 * kann ein Foto weder unter einem anderen Platz noch unter einer anderen Kennung unterschieben.
 */
export async function verschluesseleBild(schluessel: CryptoKey, platz: string, bildId: string, bytes: ArrayBuffer | Uint8Array): Promise<Box> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(`bild/${platz}/${bildId}`) }, schluessel, bytes as BufferSource)
  const box = { iv: b64(iv), daten: b64(ct) }
  if (box.daten.length > MAX_BILD_ZEICHEN) throw new Error('Das Foto ist zu groß.')
  return box
}

/** Entschlüsselt ein Foto; null bei falschem Schlüssel, veränderten Daten oder fremdem Platz */
export async function oeffneBild(schluessel: CryptoKey, box: Box, platz: string, bildId: string): Promise<Uint8Array<ArrayBuffer> | null> {
  try {
    const klar = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv), additionalData: new TextEncoder().encode(`bild/${platz}/${bildId}`) }, schluessel, unb64(box.daten))
    return new Uint8Array(klar)
  } catch {
    return null
  }
}

/** Neuer Stand gilt nur, wenn er höher ist als der gespeicherte */
export const istNeuerStand = (neu: number, alt: number | undefined): boolean => Number.isFinite(neu) && (alt === undefined || neu > alt)

// ---------- Übernehmen auf die Klassentafel ----------
const datumText = (d: Date): string => `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`

/**
 * Ausgewählte Schülerseiten als neue Seiten für die Klassentafel: alles mit neuen Kennungen, oben links die
 * Beschriftung „Name, Datum“ (kleine graue Schrift). Die Seiten selbst fügt die Tafel über `befehle.ts` ein.
 */
export function seitenFuerKlassentafel(abgaben: { name: string; seite: Seite }[], datum: Date): Seite[] {
  return abgaben.map(({ name, seite }) => {
    const beschriftung: Text = { art: 'text', id: neueId(), x: 24, y: 24, text: `${name}, ${datumText(datum)}`.slice(0, 120), groesse: 18, farbe: '#6b7280' }
    const { id: _id, elemente, ...rest } = seite
    // Rahmen von Concept Maps waren nur auf dem Schülergerät gesperrt (SPEC-maps, K3)
    const neu: Seite = { ...neueSeite(entsperreRahmen(kopiere(elemente) as Element[])), ...rest }
    return { ...neu, elemente: [...neu.elemente, beschriftung] }
  })
}

// ---------- Übersicht der Lehrkraft ----------
/** So lange nach der letzten Änderung gilt ein Platz als „schreibt gerade“ */
export const SCHREIBT_SEKUNDEN = 60

export type PlatzStatus = 'frei' | 'angemeldet' | 'schreibt' | 'hat-geschrieben'
export type PlatzZeile = { platz: string; name: string; status: PlatzStatus; stand: number; gast?: true }
export type AbgabeStandZeile = { platz: string; belegt: boolean; stand: number; geaendert_am: string }

/** Eine Zeile je Platz in der Reihenfolge der Namensliste: frei, angemeldet, schreibt gerade oder hat geschrieben */
export function platzZeilen(plaetze: Platz[], staende: AbgabeStandZeile[], jetzt: Date): PlatzZeile[] {
  const nachPlatz = new Map(staende.map((s) => [s.platz, s]))
  return plaetze.map((p) => {
    const s = nachPlatz.get(p.platz)
    const name = platzName(p)
    const gast = p.gast ? { gast: true as const } : {}
    if (!s || !s.belegt) return { platz: p.platz, name, status: 'frei', stand: s?.stand ?? 0, ...gast }
    if (s.stand <= 0) return { platz: p.platz, name, status: 'angemeldet', stand: 0, ...gast }
    const her = (jetzt.getTime() - new Date(s.geaendert_am).getTime()) / 1000
    return { platz: p.platz, name, status: her < SCHREIBT_SEKUNDEN ? 'schreibt' : 'hat-geschrieben', stand: s.stand, ...gast }
  })
}

/** Auf dem Gerät der Lehrkraft gemerkt, damit sie die Freigabe nach einem Neuladen wiederfindet (der Schlüssel steht sonst nur im QR-Code) */
export type FreigabeMerk = { code: string; schluessel: string }
export function pruefeFreigabeMerk(roh: unknown): FreigabeMerk | null {
  if (typeof roh !== 'object' || roh === null) return null
  const r = roh as Record<string, unknown>
  return istSitzungsCode(r.code) && istSitzungsSchluessel(r.schluessel) ? { code: r.code, schluessel: r.schluessel } : null
}
