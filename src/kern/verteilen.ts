// Seiten an Gruppen verteilen (SPEC-gruppenseiten.md, Etappe G1): reine Logik ohne React, Browser-Speicher und Server.
//
// Die Lehrkraft gibt einzelne Seiten der Tafel an Gruppen: Jede Gruppe hat einen Namen, eine Auswahl von Seiten und –
// wenn die Lehrkraft zuteilt – ihre Plätze. Jeder Schüler bekommt die Seiten seiner Gruppe als eigene Kopie; die
// Seiten der Kopie behalten die Kennung der verteilten Seite, damit die Lehrkraft sie zuordnen kann. Alles liegt nur
// verschlüsselt in den Sitzungsdaten bzw. der Abgabe; der Server sieht keine Gruppen.

import { bildeGruppen, zufallBis, type Zufall } from './zufall.ts'
import { kopiere } from './seiten.ts'
import { benutzteDateien, type Element, type Seite } from './modell.ts'

export const MAX_GRUPPEN = 12
export const MIN_GRUPPEN = 2
export const START_GRUPPEN = 4
export const MAX_SEITEN_JE_GRUPPE = 10
/** Verschiedene Seiten je Freigabe (alle Gruppen zusammen) */
export const MAX_VERTEILTE_SEITEN = 30
export const MAX_GRUPPENNAME = 40

/** Wer bestimmt die Gruppe: die Lehrkraft im Freigabefenster oder der Schüler nach der Namenswahl */
export type Zuteilung = 'lehrkraft' | 'selbst'
export type Gruppe = { id: string; name: string; /** Kennungen aus `Verteilen.seiten`, in dieser Reihenfolge */ seiten: string[]; /** Plätze (nur bei Zuteilung durch die Lehrkraft) */ plaetze: string[] }
export type Verteilen = { zuteilung: Zuteilung; seiten: Seite[]; gruppen: Gruppe[] }

const KENNUNG = /^[0-9A-Za-z_-]{1,64}$/
const istKennung = (x: unknown): x is string => typeof x === 'string' && KENNUNG.test(x)

export const gruppenName = (i: number): string => `Gruppe ${i + 1}`

/**
 * Teilt Seiten der Reihe nach gleichmäßig auf: 10 Seiten an 5 Gruppen → je 2; 10 an 4 → 3, 3, 2, 2.
 * Gibt es weniger Seiten als Gruppen, bekommen die Gruppen die Seiten reihum (eine Seite dann mehrfach).
 */
export function gleichmaessigAufteilen(seitenIds: readonly string[], anzahl: number): string[][] {
  const n = Math.max(0, Math.floor(Number.isFinite(anzahl) ? anzahl : 0))
  if (!n) return []
  if (!seitenIds.length) return Array.from({ length: n }, () => [])
  if (seitenIds.length < n) return Array.from({ length: n }, (_, i) => [seitenIds[i % seitenIds.length]])
  const basis = Math.floor(seitenIds.length / n)
  const mehr = seitenIds.length % n
  const teile: string[][] = []
  let pos = 0
  for (let i = 0; i < n; i++) {
    const groesse = Math.min(basis + (i < mehr ? 1 : 0), MAX_SEITEN_JE_GRUPPE)
    teile.push(seitenIds.slice(pos, pos + groesse))
    pos += basis + (i < mehr ? 1 : 0)
  }
  return teile
}

/** Neue Gruppen (2 bis 12) mit den Seiten der Reihe nach aufgeteilt; Kennungen „g1“, „g2“, … */
export function neueGruppen(anzahl: number, seitenIds: readonly string[]): Gruppe[] {
  const n = Math.min(MAX_GRUPPEN, Math.max(MIN_GRUPPEN, Math.floor(Number.isFinite(anzahl) ? anzahl : START_GRUPPEN)))
  return gleichmaessigAufteilen(seitenIds, n).map((seiten, i) => ({ id: `g${i + 1}`, name: gruppenName(i), seiten, plaetze: [] }))
}

/** Ändert die Zahl der Gruppen (2 bis 12): vorhandene bleiben mit Namen, Seiten und Plätzen, neue kommen leer dazu */
export function mitAnzahl(gruppen: readonly Gruppe[], anzahl: number): Gruppe[] {
  const n = Math.min(MAX_GRUPPEN, Math.max(MIN_GRUPPEN, Math.floor(Number.isFinite(anzahl) ? anzahl : START_GRUPPEN)))
  const vorhanden = gruppen.slice(0, n)
  const ids = new Set(vorhanden.map((g) => g.id))
  const neu: Gruppe[] = []
  for (let i = 1; vorhanden.length + neu.length < n; i++) {
    const id = `g${i}`
    if (ids.has(id)) continue
    ids.add(id)
    neu.push({ id, name: gruppenName(vorhanden.length + neu.length), seiten: [], plaetze: [] })
  }
  return [...vorhanden, ...neu]
}

/** Verteilt die Seiten neu der Reihe nach auf die Gruppen; Namen und Plätze bleiben */
export function neuAufteilen(gruppen: readonly Gruppe[], seitenIds: readonly string[]): Gruppe[] {
  const teile = gleichmaessigAufteilen(seitenIds, gruppen.length)
  return gruppen.map((g, i) => ({ ...g, seiten: teile[i] ?? [] }))
}

/** Benennt eine Gruppe um (höchstens MAX_GRUPPENNAME Zeichen; leer bleibt erlaubt, bis zum Start) */
export const umbenennen = (gruppen: readonly Gruppe[], gruppeId: string, name: string): Gruppe[] => gruppen.map((g) => (g.id === gruppeId ? { ...g, name: name.slice(0, MAX_GRUPPENNAME) } : g))

/** Schaltet eine Seite in einer Gruppe an oder aus (angehängt am Ende; höchstens MAX_SEITEN_JE_GRUPPE) */
export function seiteUmschalten(gruppen: readonly Gruppe[], gruppeId: string, seiteId: string): Gruppe[] {
  return gruppen.map((g) => {
    if (g.id !== gruppeId) return g
    if (g.seiten.includes(seiteId)) return { ...g, seiten: g.seiten.filter((s) => s !== seiteId) }
    return g.seiten.length >= MAX_SEITEN_JE_GRUPPE ? g : { ...g, seiten: [...g.seiten, seiteId] }
  })
}

/** Setzt einen Platz in eine Gruppe (null: in keine); ein Platz gehört höchstens einer Gruppe */
export function platzZuteilen(gruppen: readonly Gruppe[], platz: string, gruppeId: string | null): Gruppe[] {
  return gruppen.map((g) => {
    const ohne = g.plaetze.filter((p) => p !== platz)
    return { ...g, plaetze: g.id === gruppeId ? [...ohne, platz] : ohne }
  })
}

/** Verteilt die Plätze zufällig auf alle Gruppen (Größen unterscheiden sich höchstens um eins); alte Zuteilung fällt weg */
export function zufaelligZuteilen(gruppen: readonly Gruppe[], plaetze: readonly string[], zufall: Zufall = zufallBis): Gruppe[] {
  if (!gruppen.length) return []
  const teile = bildeGruppen(plaetze, 'anzahl', gruppen.length, zufall)
  return gruppen.map((g, i) => ({ ...g, plaetze: teile[i] ?? [] }))
}

/** Gruppe eines Platzes bei Zuteilung durch die Lehrkraft; gibt es nur eine Gruppe, gehört jeder Platz (auch Gäste) zu ihr; sonst null */
export function gruppeVonPlatz(v: Verteilen, platz: string): Gruppe | null {
  if (v.gruppen.length === 1) return v.gruppen[0]
  if (v.zuteilung !== 'lehrkraft') return null
  return v.gruppen.find((g) => g.plaetze.includes(platz)) ?? null
}

/** Die verteilten Seiten einer Gruppe in ihrer Reihenfolge (leer bei unbekannter Gruppe) */
export function seitenDerGruppe(v: Verteilen, gruppeId: string): Seite[] {
  const g = v.gruppen.find((x) => x.id === gruppeId)
  if (!g) return []
  const nachId = new Map(v.seiten.map((s) => [s.id, s]))
  return g.seiten.map((id) => nachId.get(id)).filter((s): s is Seite => !!s)
}

/** Startseiten eines Schülers: Kopien der Gruppenseiten (Seitenkennung bleibt, Elemente bekommen neue Kennungen) */
export const startSeitenDerGruppe = (v: Verteilen, gruppeId: string): Seite[] =>
  seitenDerGruppe(v, gruppeId).map((s) => ({ ...s, elemente: kopiere(s.elemente) as Element[] }))

/**
 * Die Seiten, mit denen ein Schüler (weiter)schreibt: je Seite der Gruppe die schon gespeicherte, sonst eine frische
 * Kopie. Gespeichertes, das nicht zur Gruppe gehört, fällt weg.
 */
export function seitenFuerSchueler(v: Verteilen, gruppeId: string, gespeichert: readonly Seite[] = []): Seite[] {
  const da = new Map(bereinigeGruppenSeiten(v, gruppeId, gespeichert).map((s) => [s.id, s]))
  return startSeitenDerGruppe(v, gruppeId).map((s) => da.get(s.id) ?? s)
}

/** Darf der Schüler seine Gruppe (noch) wählen? Bei nur einer Gruppe nie; bei Selbstwahl immer, sonst nur, wenn ihn die Lehrkraft keiner Gruppe gegeben hat (z. B. Gäste). */
export const darfGruppeWaehlen = (v: Verteilen, platz: string): boolean => v.gruppen.length > 1 && (v.zuteilung === 'selbst' || !gruppeVonPlatz(v, platz))

/** Alle Dateien (Bilder, PDF-Seiten) der verteilten Seiten – sie gehen verschlüsselt mit der Freigabe */
export const dateienVonVerteilen = (v: Verteilen): Set<string> => benutzteDateien(v.seiten)

/**
 * Seiten einer Abgabe bereinigen: nur Seiten, die zur Gruppe gehören, jede einmal, in der Reihenfolge der Gruppe.
 * Eine Abgabe kann so keine fremden Seiten unterschieben.
 */
export function bereinigeGruppenSeiten(v: Verteilen, gruppeId: string, seiten: readonly Seite[]): Seite[] {
  const g = v.gruppen.find((x) => x.id === gruppeId)
  if (!g) return []
  const nachId = new Map<string, Seite>()
  for (const s of seiten) if (g.seiten.includes(s.id) && !nachId.has(s.id)) nachId.set(s.id, s)
  return g.seiten.map((id) => nachId.get(id)).filter((s): s is Seite => !!s)
}

/** Gruppen, die man verteilen kann: mit mindestens einer Seite. Für den Knopf „Starten“. */
export const verteilbar = (gruppen: readonly Gruppe[]): boolean => gruppen.filter((g) => g.seiten.length > 0).length >= 1

/**
 * Baut die Verteilung aus den Seiten der Tafel: nur Seiten, die eine Gruppe benutzt (in Reihenfolge der Tafel),
 * Gruppen ohne Seiten fallen weg, bei „selbst“ keine Plätze. Null, wenn nichts zu verteilen ist oder es zu viele Seiten sind.
 */
export function neueVerteilung(zuteilung: Zuteilung, tafelSeiten: readonly Seite[], gruppen: readonly Gruppe[]): Verteilen | null {
  const benutzt = new Set(gruppen.flatMap((g) => g.seiten))
  const seiten = tafelSeiten.filter((s) => benutzt.has(s.id))
  if (seiten.length > MAX_VERTEILTE_SEITEN) return null
  const ids = new Set(seiten.map((s) => s.id))
  const roh = { zuteilung, seiten, gruppen: gruppen.map((g) => ({ ...g, seiten: g.seiten.filter((s) => ids.has(s)) })) }
  return pruefeVerteilen(roh, (s) => s as Seite)
}

/**
 * Prüft eine Verteilung aus entschlüsselten Sitzungsdaten. `pruefeSeite` ist die Prüfung der Schülerseiten aus
 * `sitzung.ts` (hier übergeben, damit sich die Module nicht gegenseitig brauchen). Null bei allem Unbrauchbaren.
 */
export function pruefeVerteilen(roh: unknown, pruefeSeite: (roh: unknown) => Seite | null): Verteilen | null {
  if (typeof roh !== 'object' || roh === null) return null
  const r = roh as Record<string, unknown>
  if ((r.zuteilung !== 'lehrkraft' && r.zuteilung !== 'selbst') || !Array.isArray(r.seiten) || !Array.isArray(r.gruppen)) return null
  const zuteilung: Zuteilung = r.zuteilung

  const seiten: Seite[] = []
  for (const x of r.seiten.slice(0, MAX_VERTEILTE_SEITEN)) {
    const s = pruefeSeite(x)
    if (s && !seiten.some((t) => t.id === s.id)) seiten.push(s)
  }
  const seitenIds = new Set(seiten.map((s) => s.id))

  const gruppen: Gruppe[] = []
  const vergeben = new Set<string>()
  for (const x of r.gruppen) {
    if (gruppen.length >= MAX_GRUPPEN) break
    if (typeof x !== 'object' || x === null) continue
    const g = x as Record<string, unknown>
    if (!istKennung(g.id) || gruppen.some((h) => h.id === g.id)) continue
    const gs = Array.isArray(g.seiten) ? [...new Set(g.seiten.filter((s): s is string => typeof s === 'string' && seitenIds.has(s)))].slice(0, MAX_SEITEN_JE_GRUPPE) : []
    if (!gs.length) continue
    const name = (typeof g.name === 'string' ? g.name.trim().slice(0, MAX_GRUPPENNAME) : '') || gruppenName(gruppen.length)
    const plaetze: string[] = []
    if (zuteilung === 'lehrkraft' && Array.isArray(g.plaetze)) {
      for (const p of g.plaetze) if (istKennung(p) && !vergeben.has(p)) (vergeben.add(p), plaetze.push(p))
    }
    gruppen.push({ id: g.id, name, seiten: gs, plaetze })
  }
  if (!gruppen.length) return null
  // nur Seiten behalten, die eine Gruppe benutzt
  const benutzt = new Set(gruppen.flatMap((g) => g.seiten))
  return { zuteilung, seiten: seiten.filter((s) => benutzt.has(s.id)), gruppen }
}

// ---------- Mehrere Seiten für alle („Seite bearbeiten“ mit Seiten von–bis) ----------
/** Kennung und Name der einen Gruppe, wenn alle Schüler dieselben Seiten bekommen */
export const ALLE_ID = 'alle'
export const ALLE_NAME = 'Alle'

/** Seiten „von“ bis „bis“ (Zählung ab 1, beide eingeschlossen, auch vertauscht) – höchstens MAX_SEITEN_JE_GRUPPE */
export function seitenBereich<T>(seiten: readonly T[], von: number, bis: number): T[] {
  if (!seiten.length) return []
  const fest = (n: number) => Math.min(seiten.length, Math.max(1, Math.floor(Number.isFinite(n) ? n : 1)))
  const [a, b] = [fest(von), fest(bis)].sort((x, y) => x - y)
  return seiten.slice(a - 1, Math.min(b, a - 1 + MAX_SEITEN_JE_GRUPPE))
}

/**
 * Dieselben Seiten für alle Schüler: eine Verteilung mit genau einer Gruppe, zu der jeder Platz gehört (auch Gäste,
 * siehe `gruppeVonPlatz`). So gilt dasselbe Format wie beim Verteilen an Gruppen (Sitzungsdaten und Abgabe Version 2).
 */
export const fuerAlle = (seiten: readonly Seite[]): Verteilen | null =>
  seiten.length ? neueVerteilung('lehrkraft', seiten, [{ id: ALLE_ID, name: ALLE_NAME, seiten: seiten.slice(0, MAX_SEITEN_JE_GRUPPE).map((s) => s.id), plaetze: [] }]) : null

/** Bekommen alle Schüler dieselben Seiten (nur eine Gruppe)? Dann zeigt die Oberfläche keine Gruppen. */
export const istFuerAlle = (v: Verteilen | undefined | null): boolean => !!v && v.gruppen.length === 1

/**
 * Übersicht der Lehrkraft: Plätze nach Gruppen geordnet, in der Reihenfolge der Gruppen. Es gilt die Gruppe der
 * Abgabe (`gewaehlt`, z. B. bei Selbstwahl), sonst die Zuteilung der Lehrkraft; wer noch keine hat, steht am Ende
 * unter `gruppe: null`. Gruppen ohne Plätze bleiben mit leerer Liste stehen (die Lehrkraft sieht, dass dort niemand ist).
 */
export function nachGruppen<T extends { platz: string }>(v: Verteilen, zeilen: readonly T[], gewaehlt: ReadonlyMap<string, string>): { gruppe: Gruppe | null; zeilen: T[] }[] {
  const ids = new Set(v.gruppen.map((g) => g.id))
  const gruppeVon = (platz: string): string | null => {
    const g = gewaehlt.get(platz)
    if (g && ids.has(g)) return g
    return gruppeVonPlatz(v, platz)?.id ?? null
  }
  const teile = v.gruppen.map((g) => ({ gruppe: g as Gruppe | null, zeilen: zeilen.filter((z) => gruppeVon(z.platz) === g.id) }))
  const ohne = zeilen.filter((z) => gruppeVon(z.platz) === null)
  return ohne.length ? [...teile, { gruppe: null, zeilen: ohne }] : teile
}
