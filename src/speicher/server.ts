// Alles, was Lehrraum vom Server braucht – an einer Stelle: Anmeldung (dieselben Konten wie Quizzo und
// Klassenfunk), Tresore, Tafeln und Dateien.
// Schülernamen gehen nur verschlüsselt über den Server (Tresore, siehe unten). In Tests wird dieses Modul ersetzt.
import type { AngebotOrdnung } from '../kern/material.ts'
import { kontoGewechselt, seitenKonto, sitzungsName } from './konto.ts'
import { db, supabase } from './supabase.ts'

export const serverVorhanden = (): boolean => supabase !== null

// ---------- Anmeldung der Lehrkraft ----------
/** Angemeldet – und zwar mit dem Konto, dessen Speicher diese Seite geöffnet hat (sonst nie abgleichen) */
export async function istAngemeldet(): Promise<boolean> {
  if (!supabase) return false
  const { data } = await supabase.auth.getSession()
  return data.session !== null && data.session.user.id === seitenKonto()
}
/** Vor jedem Schreiben: Hat sich inzwischen ein anderes Konto angemeldet, geht nichts dorthin. */
function nurEigenesKonto() {
  if (kontoGewechselt()) throw new Error('Inzwischen ist ein anderes Konto angemeldet.')
}

/** Meldet Änderungen der Anmeldung (auch aus einem anderen Tab). Liefert die Funktion zum Abbestellen. */
/** Liegt auf diesem Gerät eine Anmeldung? Ohne Server-Anfrage: Abmelden (hier, auf der Startseite, in Quizzo,
 * Klassenfunk oder im Notenbuch) entfernt diesen Eintrag – dann gehört auch der Schlüsselbund weg. */
export function sitzungGespeichert(): boolean {
  if (!supabase) return false
  try {
    const name = sitzungsName()
    return !name || window.localStorage.getItem(name) !== null
  } catch {
    return true // im Zweifel nichts löschen
  }
}

export function beiAnmeldung(tun: (angemeldet: boolean) => void): () => void {
  if (!supabase) return () => undefined
  const { data } = supabase.auth.onAuthStateChange((_ereignis, sitzung) => tun(sitzung !== null))
  return () => data.subscription.unsubscribe()
}

export async function melde_an(email: string, passwort: string): Promise<void> {
  const { error } = await db().auth.signInWithPassword({ email, password: passwort })
  if (error) throw error
}

/** Meldet auf diesem Gerät ab – für alle Anwendungen der Plattform; gelingt auch ohne Netz */
export async function melde_ab(): Promise<void> {
  if (supabase) await Promise.race([supabase.auth.signOut({ scope: 'local' }).catch(() => undefined), new Promise((ok) => setTimeout(ok, 4000))])
  try {
    const name = sitzungsName()
    if (name) window.localStorage.removeItem(name)
    window.sessionStorage.removeItem('lernen-sitzung') // eigene Anmeldung der Lernübersicht in diesem Tab
  } catch {
    /* ohne Speicher gibt es keine Anmeldung */
  }
}

// ---------- Tresore (lr_tresore): verschlüsselte Inhalte je Lehrkraft ----------
// „namen“ schreibt das Notenbuch (Lerngruppen und Namen), „klassen“ schreibt Lehrraum (Klassen aller Geräte).
// Der Server sieht nur Salz, IV und verschlüsselte Daten.
export type TresorArt = 'namen' | 'klassen'
export type TresorZeile = { rev: number; salt: string; iv: string; daten: string }

export class TresorKonflikt extends Error {
  constructor() {
    super('Der Inhalt wurde inzwischen auf einem anderen Gerät geändert.')
  }
}

/** Liest einen Tresor; „notenbuch“ nur, um beim ersten Passwort zu prüfen, ob es passt (geschrieben wird er nur vom Notenbuch). */
export async function ladeTresor(art: TresorArt | 'notenbuch'): Promise<TresorZeile | null> {
  const { data, error } = await db().from('lr_tresore').select('rev, salt, iv, daten').eq('art', art).maybeSingle()
  if (error) throw error
  return (data as TresorZeile | null) ?? null
}

/** Speichert nur, wenn auf dem Server noch die Fassung `revErwartet` liegt (0 = noch keine); sonst TresorKonflikt. */
export async function speichereTresor(art: TresorArt, revErwartet: number, salt: string, iv: string, daten: string): Promise<number> {
  nurEigenesKonto()
  const { data, error } = await db().rpc('lr_tresor_speichern', { p_art: art, p_rev_erwartet: revErwartet, p_salt: salt, p_iv: iv, p_daten: daten })
  if (error) {
    if (/konflikt/.test(error.message ?? '')) throw new TresorKonflikt()
    throw error
  }
  return data as number
}

/** Übersetzt typische Fehlermeldungen ins Deutsche. */
export function fehlerText(fehler: unknown): string {
  const msg = fehler instanceof Error ? fehler.message : typeof fehler === 'object' && fehler && 'message' in fehler ? String((fehler as { message: unknown }).message) : String(fehler)
  if (msg.startsWith('QUIZZO: ')) return msg.slice('QUIZZO: '.length) // Meldungen aus den Datenbank-Funktionen sind schon deutsch
  if (msg.startsWith('KF: ')) return msg.slice('KF: '.length) // ebenso die des Klassenfunks
  if (/invalid login credentials/i.test(msg)) return 'E-Mail-Adresse oder Passwort ist falsch.'
  if (/rate limit|too many/i.test(msg)) return 'Zu viele Versuche. Bitte warte einen Moment.'
  if (/failed to fetch|network/i.test(msg)) return 'Keine Verbindung zum Server.'
  if (/jwt|not authenticated|permission|row-level/i.test(msg)) return 'Die Anmeldung ist abgelaufen. Bitte neu anmelden.'
  if (/noch nicht eingerichtet/.test(msg)) return msg
  return 'Etwas ist schiefgelaufen: ' + msg
}

// ---------- Tafeln (lr_tafeln) und ihre Dateien (Speicherbereich lr-dateien) ----------
// Alles nur verschlüsselt (siehe tafelabgleich.ts). Kennung der Tafel: „frei“ oder „k-<Kennung der Klasse>“.
export type TafelZeile = { rev: number; iv: string; daten: string }
const BEREICH = 'lr-dateien'

/** Nur die Fassung (klein) – um zu sehen, ob sich etwas geändert hat; 0 = es gibt sie noch nicht */
export async function ladeTafelRev(tafel: string): Promise<number> {
  const { data, error } = await db().from('lr_tafeln').select('rev').eq('tafel', tafel).maybeSingle()
  if (error) throw error
  return (data as { rev: number } | null)?.rev ?? 0
}

/** Fassungen aller Tafeln, deren Kennung mit `praefix` beginnt (Bibliothek: „k-stunde-“) – ohne Inhalt */
export async function ladeTafelRevs(praefix: string): Promise<{ tafel: string; rev: number }[]> {
  const { data, error } = await db().from('lr_tafeln').select('tafel, rev').like('tafel', praefix.replace(/[%_\\]/g, '\\$&') + '%')
  if (error) throw error
  return (data ?? []) as { tafel: string; rev: number }[]
}

export async function ladeTafelZeile(tafel: string): Promise<TafelZeile | null> {
  const { data, error } = await db().from('lr_tafeln').select('rev, iv, daten').eq('tafel', tafel).maybeSingle()
  if (error) throw error
  return (data as TafelZeile | null) ?? null
}

/** Alle Tafeln der Lehrkraft (für das Aufräumen der Dateien) */
export async function ladeAlleTafelZeilen(): Promise<(TafelZeile & { tafel: string })[]> {
  const { data, error } = await db().from('lr_tafeln').select('tafel, rev, iv, daten')
  if (error) throw error
  return (data ?? []) as (TafelZeile & { tafel: string })[]
}

/** Speichert nur, wenn auf dem Server noch die Fassung `revErwartet` liegt (0 = noch keine); sonst TresorKonflikt. */
export async function speichereTafelZeile(tafel: string, revErwartet: number, iv: string, daten: string): Promise<number> {
  nurEigenesKonto()
  const { data, error } = await db().rpc('lr_tafel_speichern', { p_tafel: tafel, p_rev_erwartet: revErwartet, p_iv: iv, p_daten: daten })
  if (error) {
    if (/konflikt/.test(error.message ?? '')) throw new TresorKonflikt()
    throw error
  }
  return data as number
}

export async function loescheTafelZeile(tafel: string): Promise<void> {
  nurEigenesKonto()
  const { error } = await db().from('lr_tafeln').delete().eq('tafel', tafel)
  if (error) throw error
}

async function ordner(): Promise<string> {
  nurEigenesKonto()
  const { data } = await db().auth.getSession()
  const id = data.session?.user.id
  if (!id) throw new Error('nicht angemeldet')
  return id
}

/** Lädt eine (verschlüsselte) Datei hoch. Gibt es sie schon, ist das auch recht. */
export async function ladeDateiHoch(name: string, daten: Blob): Promise<void> {
  const { error } = await db().storage.from(BEREICH).upload(`${await ordner()}/${name}`, daten, { upsert: false, contentType: 'application/octet-stream' })
  if (error && !/exist|duplicate|409/i.test(`${error.message} ${(error as { statusCode?: string }).statusCode ?? ''}`)) throw error
}

/** Holt eine (verschlüsselte) Datei; null, wenn es sie nicht gibt */
export async function holeDatei(name: string): Promise<Blob | null> {
  const { data, error } = await db().storage.from(BEREICH).download(`${await ordner()}/${name}`)
  if (error) {
    if (/not found|404|400/i.test(`${error.message} ${(error as { statusCode?: string }).statusCode ?? ''}`)) return null
    throw error
  }
  return data
}

export type ServerDatei = { name: string; groesse: number; erstellt: string }

export async function listeDateien(): Promise<ServerDatei[]> {
  const pfad = await ordner()
  const alle: ServerDatei[] = []
  for (let ab = 0; ab < 100_000; ab += 1000) {
    const { data, error } = await db().storage.from(BEREICH).list(pfad, { limit: 1000, offset: ab })
    if (error) throw error
    for (const d of data ?? []) {
      const m = (d.metadata ?? {}) as { size?: number }
      alle.push({ name: d.name, groesse: typeof m.size === 'number' ? m.size : 0, erstellt: d.created_at ?? '' })
    }
    if ((data ?? []).length < 1000) break
  }
  return alle
}

export async function loescheDateien(namen: string[]): Promise<void> {
  if (!namen.length) return
  const pfad = await ordner()
  for (let i = 0; i < namen.length; i += 100) {
    const { error } = await db().storage.from(BEREICH).remove(namen.slice(i, i + 100).map((n) => `${pfad}/${n}`))
    if (error) throw error
  }
}

// ---------- Schülerseiten (lr_sitzungen, lr_abgaben): Mitmachen per QR-Code ----------
// Alles nur verschlüsselt (siehe kern/sitzung.ts); der Server kennt Code, Zeitraum, zufällige Platzkennungen und
// verschlüsselte Daten – nie Namen oder Zeichnungen. Schüler haben kein Konto und gehen nur über die vier
// Funktionen unter „Schüler“ weiter (Migration ../Quizzo/supabase/migrations/017_schuelerseiten.sql).
// Bei lr_abgaben immer die Spalten nennen, nie „*“: Das Geheimnis-Hash der Plätze darf die Lehrkraft nicht lesen.
export type SitzungInfo = { code: string; beginn: string; ende: string; loeschen_am: string }
export type SitzungZeile = SitzungInfo & { iv: string; daten: string }
export type AbgabeStand = { platz: string; belegt: boolean; stand: number; geaendert_am: string }
export type AbgabeZeile = { stand: number; iv: string | null; daten: string | null }

// ----- Lehrkraft (angemeldet) -----
/** Legt Freigabe und alle Plätze zusammen an (höchstens 3 Stunden ab jetzt, 60 Plätze). */
export async function legeSitzungAn(code: string, ende: string, iv: string, daten: string, plaetze: string[]): Promise<void> {
  const { error } = await db().rpc('lr_sitzung_anlegen', { p_code: code, p_ende: ende, p_iv: iv, p_daten: daten, p_plaetze: plaetze })
  if (error) throw error
}

/** Eigene Freigaben, die noch nicht gelöscht sind (ohne Inhalt) */
export async function ladeMeineSitzungen(): Promise<SitzungInfo[]> {
  const { data, error } = await db().from('lr_sitzungen').select('code, beginn, ende, loeschen_am').order('beginn', { ascending: false })
  if (error) throw error
  return (data ?? []) as SitzungInfo[]
}

export async function ladeSitzungZeile(code: string): Promise<SitzungZeile | null> {
  const { data, error } = await db().from('lr_sitzungen').select('code, beginn, ende, loeschen_am, iv, daten').eq('code', code).maybeSingle()
  if (error) throw error
  return (data as SitzungZeile | null) ?? null
}

/** Ändert das Ende (verlängern oder sofort beenden); gelöscht wird 48 Stunden danach. */
export async function setzeSitzungEnde(code: string, ende: string): Promise<void> {
  const { error } = await db().rpc('lr_sitzung_zeit', { p_code: code, p_ende: ende })
  if (error) throw error
}

/** „Alle Augen nach vorn“ ein- oder ausschalten (Migration 022) */
export async function setzePause(code: string, pause: boolean): Promise<void> {
  const { error } = await db().rpc('lr_sitzung_pause', { p_code: code, p_pause: pause })
  if (error) throw error
}

/** Material (Lernangebote) der laufenden Freigabe als Ganzes setzen (Migration 023) */
export async function setzeMaterial(code: string, material: readonly { ordner: string; gruppe?: string }[]): Promise<void> {
  const { error } = await db().rpc('lr_sitzung_material', { p_code: code, p_material: material })
  if (error) throw error
}

/** Ordnung der Lernangebote von der Startseite (Tabelle `lernangebote`, Migration 009; lesen darf jeder) */
export async function ladeLernangebotOrdnung(): Promise<AngebotOrdnung[]> {
  const { data, error } = await db().from('lernangebote').select('ordner, titel, text, fach, stufen, thema, sichtbar')
  if (error) throw error
  return (data ?? []) as AngebotOrdnung[]
}

/** PIN eines gestarteten Klassenfunks an der laufenden Freigabe setzen oder entfernen (Migration 023) */
export async function setzeKlassenfunk(code: string, pin: string | null): Promise<void> {
  const { error } = await db().rpc('lr_sitzung_klassenfunk', { p_code: code, p_pin: pin })
  if (error) throw error
}

/** Verschlüsselte Einstellungen der eigenen, laufenden Freigabe ersetzen, z. B. von Zettel sammeln zu Abstimmen (Migration 026); neue Runde */
export async function setzeSitzungDaten(code: string, iv: string, daten: string): Promise<number> {
  const { data, error } = await db().rpc('lr_sitzung_daten', { p_code: code, p_iv: iv, p_daten: daten })
  if (error) throw error
  return typeof data === 'number' ? data : 0
}

/** Spiel-PIN eines gestarteten Quiz an der laufenden Freigabe setzen oder entfernen (Migration 024) */
export async function setzeQuizzo(code: string, pin: string | null): Promise<void> {
  const { error } = await db().rpc('lr_sitzung_quizzo', { p_code: code, p_pin: pin })
  if (error) throw error
}

/** Eigene, noch nicht beendete Quizzo-Spiele mit Titel des Quiz, neueste zuerst (ungeprüft – `pruefeLaufendeSpiele`) */
export async function ladeQuizzoSpiele(): Promise<unknown> {
  const { data, error } = await db().from('spiele').select('id, pin, status, quizze(titel)').neq('status', 'ende').order('erstellt_am', { ascending: false }).limit(20)
  if (error) throw error
  return data
}

// ----- Klassenfunk (gleiche Datenbank und Konten; Tabellen und Funktionen gehören dem Klassenfunk) -----
/** Eigene Präsentationen, zuletzt geänderte zuerst (ungeprüft – `pruefePraesentationen`) */
export async function ladeKlassenfunkPraesentationen(): Promise<unknown> {
  const { data, error } = await db().from('kf_praesentationen').select('id, titel').order('geaendert_am', { ascending: false })
  if (error) throw error
  return data
}

/** Eigene laufende Klassenfunk-Sitzungen (ungeprüft – `pruefeSitzungen`) */
export async function ladeKlassenfunkSitzungen(): Promise<unknown> {
  const { data, error } = await db().from('kf_sitzungen').select('id, titel, pin').order('erstellt_am', { ascending: false })
  if (error) throw error
  return data
}

/** Startet eine Sitzung des Klassenfunks (dessen Funktion `kf_sitzung_starten`); liefert Kennung und PIN */
export async function starteKlassenfunk(praesentationId: string): Promise<unknown> {
  const { data, error } = await db().rpc('kf_sitzung_starten', { p_praesentation: praesentationId })
  if (error) throw error
  return data
}

// ----- Quizzo (gleiche Datenbank und Konten; Tabellen und Funktionen gehören Quizzo) -----
/** Eigene Quizze (ungeprüft – `pruefeQuizze`); ohne Migration 008 von Quizzo ohne Ordner und „zuletzt benutzt“ */
export async function ladeQuizze(): Promise<unknown> {
  const abfrage = (spalten: string) => db().from('quizze').select(spalten).order('geaendert_am', { ascending: false })
  let { data, error } = await abfrage('id, titel, ordner, zuletzt_benutzt, geaendert_am')
  if (error && /ordner|zuletzt_benutzt/.test(error.message ?? '')) ({ data, error } = await abfrage('id, titel, geaendert_am'))
  if (error) throw error
  return data
}

/** Startet ein Quizzo-Spiel (dessen Funktion `spiel_erstellen`); liefert Kennung und PIN */
export async function starteQuizzo(quizId: string, modus: 'klassisch' | 'team', teams: number | null): Promise<unknown> {
  const { data, error } = await db().rpc('spiel_erstellen', { p_quiz_id: quizId, p_modus: modus, p_teams: modus === 'team' ? teams : null })
  if (error) throw error
  return data
}

/** „Zuletzt benutzt“ am Quiz setzen, wie Quizzo es beim Starten tut (nur zum Sortieren; Fehler sind egal) */
export async function merkeQuizBenutzt(quizId: string): Promise<void> {
  try {
    await db().from('quizze').update({ zuletzt_benutzt: new Date().toISOString() }).eq('id', quizId)
  } catch {
    /* nur eine Komfortfunktion */
  }
}

/** Löscht die Freigabe samt aller Seiten sofort */
export async function loescheSitzung(code: string): Promise<void> {
  const { error } = await db().from('lr_sitzungen').delete().eq('code', code)
  if (error) throw error
}

/** Wer ist belegt, welcher Stand liegt vor – klein genug zum Abrufen alle paar Sekunden */
export async function ladeAbgabeStaende(code: string): Promise<AbgabeStand[]> {
  const { data, error } = await db().from('lr_abgaben').select('platz, belegt, stand, geaendert_am').eq('code', code)
  if (error) throw error
  return (data ?? []) as AbgabeStand[]
}

export async function ladeAbgabeZeile(code: string, platz: string): Promise<AbgabeZeile | null> {
  const { data, error } = await db().from('lr_abgaben').select('stand, iv, daten').eq('code', code).eq('platz', platz).maybeSingle()
  if (error) throw error
  return (data as AbgabeZeile | null) ?? null
}

export async function gibPlatzFrei(code: string, platz: string): Promise<void> {
  const { error } = await db().rpc('lr_platz_freigeben', { p_code: code, p_platz: platz })
  if (error) throw error
}

// ----- Schüler (ohne Konto) -----
export type MitmachenInfo = { iv: string; daten: string; beginn: string; ende: string; plaetze: { platz: string; belegt: boolean }[] }

/** Verschlüsselte Namensliste und Plätze; Fehler „Die Zeit ist um.“ oder „Diese Freigabe gibt es nicht (mehr).“ */
export async function mitmachenLaden(code: string): Promise<MitmachenInfo> {
  const { data, error } = await db().rpc('lr_mitmachen_laden', { p_code: code })
  if (error) throw error
  return data as MitmachenInfo
}

export type MitmachenStand = { ende: string; pause: boolean; plaetze: { platz: string; belegt: boolean }[]; /** Migration 023; ungeprüft – `pruefeMaterial` */ material: unknown; /** Migration 023; ungeprüft – `pruefePin` */ klassenfunk: unknown; /** Migration 024; ungeprüft – `pruefePin` */ quizzo: unknown; /** Migration 026; ohne sie null */ runde: number | null }

/** Kleiner Abruf alle paar Sekunden (Migration 022): Ende, Pause, belegte Plätze – ohne Namensliste */
export async function mitmachenStand(code: string): Promise<MitmachenStand> {
  const { data, error } = await db().rpc('lr_mitmachen_stand', { p_code: code })
  if (error) throw error
  const d = data as Partial<MitmachenStand> | null
  if (!d || typeof d.ende !== 'string' || !Array.isArray(d.plaetze)) throw new Error('Ungültige Antwort')
  return { ende: d.ende, pause: d.pause === true, plaetze: d.plaetze, material: d.material ?? [], klassenfunk: d.klassenfunk ?? null, quizzo: d.quizzo ?? null, runde: typeof d.runde === 'number' ? d.runde : null }
}

/** Belegt einen freien Platz (oder bestätigt den eigenen); false = gehört schon einem anderen Gerät */
export async function platzBelegen(code: string, platz: string, hash: string): Promise<boolean> {
  const { data, error } = await db().rpc('lr_platz_belegen', { p_code: code, p_platz: platz, p_hash: hash })
  if (error) throw error
  return data === true
}

/** Die eigene Seite (nach einem Neuladen); null, wenn der Platz einem anderen Gerät gehört */
export async function abgabeLaden(code: string, platz: string, hash: string): Promise<AbgabeZeile | null> {
  const { data, error } = await db().rpc('lr_abgabe_laden', { p_code: code, p_platz: platz, p_hash: hash })
  if (error) throw error
  return (data as AbgabeZeile | null) ?? null
}

/** Speichert die eigene Seite; nur ein höherer Stand ersetzt einen niedrigeren. Liefert den Stand auf dem Server. */
export async function abgabeSpeichern(code: string, platz: string, hash: string, stand: number, iv: string, daten: string): Promise<number> {
  const { data, error } = await db().rpc('lr_abgabe_speichern', { p_code: code, p_platz: platz, p_hash: hash, p_stand: stand, p_iv: iv, p_daten: daten })
  if (error) throw error
  return data as number
}

// ----- Fotos der Schüler (Migration 018): nur verschlüsselt, siehe kern/sitzung.ts -----
export type BildZeile = { bild: string; iv: string; daten: string }

/** Schüler: legt ein verschlüsseltes Foto ab (einmal je Kennung); Fehler „Zu viele Fotos.“, „Das Foto ist zu groß.“ */
export async function bildSpeichern(code: string, platz: string, hash: string, bild: string, iv: string, daten: string): Promise<void> {
  const { error } = await db().rpc('lr_bild_speichern', { p_code: code, p_platz: platz, p_hash: hash, p_bild: bild, p_iv: iv, p_daten: daten })
  if (error) throw error
}

/** Schüler: alle eigenen Fotos (nach einem Neuladen) */
export async function bilderLaden(code: string, platz: string, hash: string): Promise<BildZeile[]> {
  const { data, error } = await db().rpc('lr_bilder_laden', { p_code: code, p_platz: platz, p_hash: hash })
  if (error) throw error
  return (data ?? []) as BildZeile[]
}

/** Lehrkraft: ein Foto eines Platzes; null, wenn es (noch) nicht da ist */
export async function ladeBildZeile(code: string, platz: string, bild: string): Promise<BildZeile | null> {
  const { data, error } = await db().from('lr_bilder').select('bild, iv, daten').eq('code', code).eq('platz', platz).eq('bild', bild).maybeSingle()
  if (error) throw error
  return (data as BildZeile | null) ?? null
}

// ----- Bilder des Aufgabenblatts (Migration 019, Grenze 30 seit 021): nur verschlüsselt, siehe kern/sitzung.ts -----
/** Lehrkraft: legt ein verschlüsseltes Bild des Aufgabenblatts ab; Fehler „Das Aufgabenblatt hat zu viele Bilder.“ */
export async function vorlageBildSpeichern(code: string, bild: string, iv: string, daten: string): Promise<void> {
  const { error } = await db().rpc('lr_vorlagebild_speichern', { p_code: code, p_bild: bild, p_iv: iv, p_daten: daten })
  if (error) throw error
}

/** Schüler und Lehrkraft: ein Bild des Aufgabenblatts; null, wenn es nicht da ist */
export async function vorlageBildLaden(code: string, bild: string): Promise<BildZeile | null> {
  const { data, error } = await db().rpc('lr_vorlagebild_laden', { p_code: code, p_bild: bild })
  if (error) throw error
  return (data as BildZeile | null) ?? null
}
