// Freigabe einer Klasse für Schülerseiten, Seite der Lehrkraft: starten, wiederfinden, Seiten der Schüler abrufen.
// Alles Verschlüsselte wird hier auf dem Gerät ver- und entschlüsselt; der Server sieht nur Code, Zeit und Platzkennungen.
import {
  MAX_BILD_BYTES, MAX_VORLAGE_BILDER, VORLAGE_PLATZ, abstimmenNachSammeln, endeMindestens, bildTyp, mitmachenAdresse, neueSitzungsdaten, neuerSitzungsCode, neuerSitzungsSchluessel, oeffneAbgabe, oeffneBild, oeffneSitzung, pruefeFreigabeMerk, sitzungsSchluessel, verschluesseleBild, verschluesseleSitzung, zeitraum,
  type FreigabeMerk, type Meldung, type Sitzungsdaten,
} from '../kern/sitzung.ts'
import type { Schueler } from '../kern/klassen.ts'
import type { Sammeln } from '../kern/sammeln.ts'
import type { Abstimmen } from '../kern/abstimmen.ts'
import { bereinigeGruppenSeiten, dateienVonVerteilen, type Verteilen } from '../kern/verteilen.ts'
import { benutzteDateien, type Seite } from '../kern/modell.ts'
import { bytesVon, ladeDatei, ladeDateiEintrag, legeDateiAb } from './dateien.ts'
import { MAX_MATERIAL, materialHinzu, pruefeMaterial } from '../kern/material.ts'
import { ladeAbgabeStaende, ladeAbgabeZeile, ladeBildZeile, ladeSitzungZeile, legeSitzungAn, loescheSitzung, mitmachenStand, setzeKlassenfunk, setzeMaterial, setzeQuizzo, setzeSitzungDaten, setzeSitzungEnde, vorlageBildLaden, vorlageBildSpeichern, type AbgabeStand } from './server.ts'

export type Freigabe = { code: string; schluesselText: string; schluessel: CryptoKey; daten: Sitzungsdaten; beginn: string; ende: string }

const merkName = (klasseId: string) => `lehrraum-freigabe-${klasseId}`

// ---------- Merken (nur auf diesem Gerät, nur Code und Schlüssel; beides wird mit der Freigabe wertlos) ----------
export function gemerkteFreigabe(klasseId: string): FreigabeMerk | null {
  try {
    return pruefeFreigabeMerk(JSON.parse(window.localStorage.getItem(merkName(klasseId)) ?? 'null'))
  } catch {
    return null
  }
}
export function merkeFreigabe(klasseId: string, m: FreigabeMerk): void {
  try {
    window.localStorage.setItem(merkName(klasseId), JSON.stringify(m))
  } catch {
    /* ohne Speicher findet die Lehrkraft die Freigabe nach dem Neuladen nicht wieder – der QR-Code funktioniert weiter */
  }
}
export function vergissFreigabe(klasseId: string): void {
  try {
    window.localStorage.removeItem(merkName(klasseId))
  } catch {
    /* nichts zu tun */
  }
}

/** Adresse der Schülerseite für den QR-Code: Schlüssel und Code stehen nur hinter dem # */
export const freigabeAdresse = (f: Pick<Freigabe, 'code' | 'schluesselText'>): string =>
  mitmachenAdresse(`${window.location.origin}${window.location.pathname}`, f.code, f.schluesselText)

// ---------- Starten und Wiederfinden ----------
/** Legt eine Freigabe an: Namensliste (und Vorlage) verschlüsselt, Plätze zufällig, Zeit in Minuten ab jetzt */
/** gaeste: zusätzliche Plätze „Gast 1“, „Gast 2“ … für Schüler, die nicht in der Liste stehen */
/** sammeln: statt einer Seite zum Bearbeiten schicken die Schüler Zettel zu einer Frage ein (dann ohne Aufgabenblatt) */
/** abstimmen: die Schüler verteilen Punkte auf Zettel der Tafel (dann ohne Aufgabenblatt) */
/** verteilen: einzelne Seiten an Gruppen (Zuteilung mit Schüler-Kennungen; dann ohne einzelnes Aufgabenblatt) */
export async function starteFreigabe(klasseId: string, klasse: string, schueler: Schueler[], minuten: number, vorlage?: Seite, gaeste = 0, sammeln?: Sammeln, abstimmen?: Abstimmen, verteilen?: Verteilen): Promise<Freigabe> {
  const code = neuerSitzungsCode()
  const schluesselText = neuerSitzungsSchluessel()
  const schluessel = await sitzungsSchluessel(schluesselText)
  const daten = neueSitzungsdaten(klasse, schueler, vorlage, gaeste, sammeln, abstimmen, verteilen)
  if (!daten.plaetze.length) throw new Error('Die Klasse hat noch keine Namen.')
  if (verteilen && !daten.verteilen) throw new Error('Keine Gruppe hat eine Seite.')
  // Bilder und PDF-Seiten des Aufgabenblatts bzw. der verteilten Seiten: zuerst alle verschlüsseln (so scheitert zu Große schon vor dem Anlegen)
  const dateiIds = daten.vorlage ? [...benutzteDateien([daten.vorlage])] : daten.verteilen ? [...dateienVonVerteilen(daten.verteilen)] : []
  if (dateiIds.length > MAX_VORLAGE_BILDER) throw new Error(`Zu viele Bilder und PDF-Seiten (höchstens ${MAX_VORLAGE_BILDER} je Freigabe). Wähle weniger Seiten.`)
  const bilder: { id: string; iv: string; daten: string }[] = []
  for (const id of dateiIds) {
    const blob = await ladeDatei(id)
    if (!blob) throw new Error('Ein Bild des Aufgabenblatts ist auf diesem Gerät nicht verfügbar.')
    // zu große Bilder (z. B. PDF-Seiten in hoher Auflösung) nur für die Schüler verkleinern – auf der Tafel bleiben sie, wie sie sind
    let bytes = await bytesVon(blob)
    if (bytes.byteLength > MAX_BILD_BYTES) {
      const { verkleinereFuerFreigabe } = await import('../tafel/bilder.ts')
      bytes = await bytesVon(await verkleinereFuerFreigabe(blob, MAX_BILD_BYTES))
    }
    bilder.push({ id, ...(await verschluesseleBild(schluessel, VORLAGE_PLATZ, id, bytes)) })
  }
  const z = zeitraum(new Date(), minuten)
  const box = await verschluesseleSitzung(schluessel, daten)
  await legeSitzungAn(code, z.ende, box.iv, box.daten, daten.plaetze.map((p) => p.platz))
  try {
    for (const b of bilder) await vorlageBildSpeichern(code, b.id, b.iv, b.daten)
  } catch (fehler) {
    await loescheSitzung(code).catch(() => undefined) // lieber keine Freigabe als eine mit unvollständigem Aufgabenblatt
    throw fehler
  }
  merkeFreigabe(klasseId, { code, schluessel: schluesselText })
  return { code, schluesselText, schluessel, daten, beginn: z.beginn, ende: z.ende }
}

/** Lädt eine gemerkte Freigabe vom Server; null (und vergessen), wenn es sie nicht mehr gibt */
export async function ladeFreigabe(klasseId: string): Promise<Freigabe | null> {
  const m = gemerkteFreigabe(klasseId)
  if (!m) return null
  const zeile = await ladeSitzungZeile(m.code)
  const schluessel = await sitzungsSchluessel(m.schluessel)
  const daten = zeile && (await oeffneSitzung(schluessel, { iv: zeile.iv, daten: zeile.daten }))
  if (!zeile || !daten) {
    vergissFreigabe(klasseId)
    return null
  }
  return { code: m.code, schluesselText: m.schluessel, schluessel, daten, beginn: zeile.beginn, ende: zeile.ende }
}

/**
 * Schnellstart (Etappe S7): Läuft in dieser Klasse gerade eine Freigabe, bekommt sie die PIN des eben gestarteten
 * Klassenfunks – die Schüler sehen „Zum Klassenfunk“. true = an die Freigabe gegeben. Ohne Freigabe, nach ihrem Ende oder
 * ohne Migration 023 geschieht nichts (der QR-Code am Beamer reicht).
 */
export function klassenfunkAnFreigabe(klasseId: string, pin: string, jetzt = Date.now()): Promise<boolean> {
  return pinAnFreigabe(klasseId, jetzt, (code) => setzeKlassenfunk(code, pin))
}

/**
 * Etappe S9: wie beim Klassenfunk – läuft in dieser Klasse gerade eine Freigabe, bekommt sie die Spiel-PIN des eben
 * gestarteten Quiz; die Schüler sehen „Zum Quizzo“. Ohne Freigabe, nach ihrem Ende oder ohne Migration 024 geschieht
 * nichts (der QR-Code am Beamer reicht).
 */
export function quizzoAnFreigabe(klasseId: string, pin: string, jetzt = Date.now()): Promise<boolean> {
  return pinAnFreigabe(klasseId, jetzt, (code) => setzeQuizzo(code, pin))
}

async function pinAnFreigabe(klasseId: string, jetzt: number, setze: (code: string) => Promise<void>): Promise<boolean> {
  const m = gemerkteFreigabe(klasseId)
  if (!m) return false
  try {
    const stand = await mitmachenStand(m.code)
    if (!(Date.parse(stand.ende) > jetzt)) return false
    await setze(m.code)
    return true
  } catch {
    return false
  }
}

/**
 * Lernangebot-Knopf auf der Tafel (SPEC-stunden-und-startknoepfe, Etappe L): Läuft in dieser Klasse gerade eine
 * Freigabe, wird das Lernangebot für alle unter „Material“ freigegeben (zu dem, was schon freigegeben ist).
 * 'keine' = keine laufende Freigabe (oder ohne Migration 023 bzw. ohne Verbindung) – der Beamer reicht dann.
 */
export async function lernangebotAnFreigabe(klasseId: string, ordner: string, jetzt = Date.now()): Promise<'freigegeben' | 'schon' | 'voll' | 'keine'> {
  const m = gemerkteFreigabe(klasseId)
  if (!m) return 'keine'
  try {
    const stand = await mitmachenStand(m.code)
    if (!(Date.parse(stand.ende) > jetzt)) return 'keine'
    const bisher = pruefeMaterial(stand.material)
    if (bisher.some((x) => x.ordner === ordner && x.gruppe === undefined)) return 'schon'
    const neu = materialHinzu(bisher, ordner)
    if (!neu.some((x) => x.ordner === ordner && x.gruppe === undefined)) return bisher.length >= MAX_MATERIAL ? 'voll' : 'keine'
    await setzeMaterial(m.code, neu)
    return 'freigegeben'
  } catch {
    return 'keine'
  }
}

/** Neues Ende (verlängern oder jetzt beenden) */
export const aendereEnde = (f: Freigabe, ende: string): Promise<void> => setzeSitzungEnde(f.code, ende)

/** Löscht die Freigabe samt aller Schülerseiten sofort und vergisst sie auf diesem Gerät */
export async function beendeUndLoesche(klasseId: string, f: Freigabe): Promise<void> {
  await loescheSitzung(f.code)
  vergissFreigabe(klasseId)
  vergissGelegte(f.code)
}

/**
 * „Jetzt abstimmen“ (SPEC-sammeln-dann-abstimmen): dieselbe Freigabe wechselt von „Zettel sammeln“ zu „Abstimmen“.
 * Neue Sitzungsdaten verschlüsselt mit demselben Schlüssel (Migration 026); sind weniger als 5 Minuten übrig, wird auf
 * 5 Minuten verlängert. Die Schülergeräte merken es an der Runde im kleinen Stand.
 */
export async function wechsleZumAbstimmen(f: Freigabe, abstimmen: Abstimmen, jetzt = new Date()): Promise<Freigabe> {
  const daten = abstimmenNachSammeln(f.daten, abstimmen)
  if (!daten) throw new Error('Es gibt keine Zettel zum Abstimmen.')
  const box = await verschluesseleSitzung(f.schluessel, daten)
  await setzeSitzungDaten(f.code, box.iv, box.daten)
  const ende = endeMindestens(f.ende, jetzt)
  if (ende) await setzeSitzungEnde(f.code, ende)
  return { ...f, daten, ende: ende ?? f.ende }
}

// ---------- Gelegte Zettel merken (nur auf diesem Gerät, je Freigabe) ----------
// Damit nach dem Schließen und Öffnen des Fensters nichts doppelt auf die Tafel kommt und „Jetzt abstimmen“ weiß,
// welche Zettel der Tafel aus diesem Sammeln stammen.
export type Gelegte = { schluessel: string[]; tafel: string[] }
const gelegtName = (code: string) => `lehrraum-gelegt-${code}`
export function gemerkteGelegte(code: string): Gelegte {
  try {
    const w = JSON.parse(window.localStorage.getItem(gelegtName(code)) ?? 'null') as Partial<Gelegte> | null
    const liste = (x: unknown) => (Array.isArray(x) ? x.filter((y): y is string => typeof y === 'string') : [])
    return { schluessel: liste(w?.schluessel), tafel: liste(w?.tafel) }
  } catch {
    return { schluessel: [], tafel: [] }
  }
}
export function merkeGelegte(code: string, g: Gelegte): void {
  try {
    window.localStorage.setItem(gelegtName(code), JSON.stringify(g))
  } catch {
    /* ohne Speicher gilt es nur, solange das Fenster offen ist */
  }
}
export function vergissGelegte(code: string): void {
  try {
    window.localStorage.removeItem(gelegtName(code))
  } catch {
    /* nichts zu tun */
  }
}

// ---------- Abrufen ----------
/**
 * Zuletzt entschlüsselte Seiten je Platz mit ihrem Stand – nur neuere Stände werden noch einmal geholt. Bei
 * verteilten Seiten dazu die Gruppe und alle Seiten (nur die der Gruppe); `seite` ist dann die erste.
 */
export type AbgabeCache = Map<string, { stand: number; seite: Seite; seiten?: Seite[]; gruppe?: string; meldung?: Meldung }>

/** Legt die Fotos einer Schülerseite im Gerätespeicher ab (entschlüsselt). true, wenn noch eines fehlt. */
async function holeFotos(f: Freigabe, platz: string, seiten: Seite[]): Promise<boolean> {
  let fehlt = false
  const vorlageIds = f.daten.vorlage ? benutzteDateien([f.daten.vorlage]) : f.daten.verteilen ? dateienVonVerteilen(f.daten.verteilen) : new Set<string>()
  for (const id of benutzteDateien(seiten)) {
    if (await ladeDateiEintrag(id)) continue
    // Bild des Aufgabenblatts, das hier nicht mehr liegt (etwa weil die Seite inzwischen gelöscht wurde): vom Server
    const vorlage = vorlageIds.has(id)
    const z = vorlage ? await vorlageBildLaden(f.code, id) : await ladeBildZeile(f.code, platz, id)
    const bytes = z && (await oeffneBild(f.schluessel, { iv: z.iv, daten: z.daten }, vorlage ? VORLAGE_PLATZ : platz, id))
    if (!bytes) {
      fehlt = true
      continue
    }
    await legeDateiAb(id, new Blob([bytes], { type: bildTyp(bytes) }))
  }
  return fehlt
}

/** Holt den Stand aller Plätze und lädt dazu nur die Seiten, die neuer sind als im Cache */
export async function aktualisiereAbgaben(f: Freigabe, cache: AbgabeCache): Promise<AbgabeStand[]> {
  const staende = await ladeAbgabeStaende(f.code)
  for (const s of staende) {
    if (s.stand <= 0 || s.stand <= (cache.get(s.platz)?.stand ?? 0)) continue
    const zeile = await ladeAbgabeZeile(f.code, s.platz)
    if (!zeile?.iv || !zeile.daten) continue
    const a = await oeffneAbgabe(f.schluessel, { iv: zeile.iv, daten: zeile.daten }, s.platz)
    if (!a) continue
    // Verteilte Seiten: nur Seiten der Gruppe gelten (eine Abgabe kann keine fremden Seiten unterschieben)
    const v = f.daten.verteilen
    const seiten = v && a.gruppe ? bereinigeGruppenSeiten(v, a.gruppe, a.seiten ?? []) : [a.seite]
    if (!seiten.length) continue
    // Fotos der Seiten zuerst auf dieses Gerät holen (sonst zeigt die Vorschau Lücken); fehlt eines, später noch einmal
    if (await holeFotos(f, s.platz, seiten)) continue
    const meldung = a.meldung ? { meldung: a.meldung } : {}
    cache.set(s.platz, v && a.gruppe ? { stand: a.stand, seite: seiten[0], seiten, gruppe: a.gruppe, ...meldung } : { stand: a.stand, seite: a.seite, ...meldung })
  }
  return staende
}
