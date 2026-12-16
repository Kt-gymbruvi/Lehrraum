// Jahresplanung auf dem Gerät (SPEC-jahresplanung, Etappe J1): im Lager „einstellungen“ unter `jahresplan:<Kennung>`,
// `kalender:<Schuljahr>` und `notenbuch-stundenplan` (Stundenpläne und Vorgänger aus dem Auszug „namen“, nur hier
// auf dem Gerät; kommt bei jedem Abgleich neu). Pläne und Kalender gleicht `jahresplanabgleich.ts` zwischen Geräten ab.
import {
  findeKlassen, friereEin, fuegeReiheEin, kennungenMitVorgaengern, ordneZu, pruefeJahresplan, pruefeJahresplanDatei, pruefeKalender,
  pruefeReiheDatei, termine, uebertrageAufNachfolger, verteile, type Jahresplan, type Kalender, type ReiheDatei, type Termin, type Zuteilung,
} from '../kern/jahresplan.ts'
import { kennungAusNotenbuch, klassenName, pruefeNamensliste, type Klasse } from '../kern/klassen.ts'
import { pruefeStundenplaene, type Stundenplan } from '../kern/stundenplan.ts'
import { automatischePlaene, pruefeSchulvorlage, pruefeSchulvorlagenDatei, type Schulvorlage } from '../kern/schulvorlage.ts'
import { laufendesSchuljahr, passeAnTermine } from '../kern/jahresplan.ts'
import { ladeKlassen, vorgang } from './datenbank.ts'
import { pruefeThemen, themenAus, THEMEN_SCHLUESSEL, type Themen } from '../kern/startseite.ts'

const PLAN = 'jahresplan:'
const KALENDER = 'kalender:'
const AUS_NOTENBUCH = 'notenbuch-stundenplan'
const VORLAGE = 'schulvorlage:'
const bereich = (p: string) => IDBKeyRange.bound(p, p + '￿')

export type AusNotenbuch = { stundenplaene: Stundenplan[]; vorgaenger: Record<string, string> }

// ---------- Pläne und Kalender ----------
export async function ladeJahresplaene(): Promise<Jahresplan[]> {
  const alle = await vorgang<unknown[]>('einstellungen', 'readonly', (l) => l.getAll(bereich(PLAN)))
  return alle.flatMap((x) => pruefeJahresplan(x) ?? [])
}
export async function speichereJahresplan(p: Jahresplan): Promise<void> {
  await vorgang('einstellungen', 'readwrite', (l) => l.put(p, PLAN + p.id))
}
export async function ladeKalender(schuljahr: string): Promise<Kalender | null> {
  return pruefeKalender(await vorgang<unknown>('einstellungen', 'readonly', (l) => l.get(KALENDER + schuljahr)))
}
export async function ladeAlleKalender(): Promise<Kalender[]> {
  const alle = await vorgang<unknown[]>('einstellungen', 'readonly', (l) => l.getAll(bereich(KALENDER)))
  return alle.flatMap((x) => pruefeKalender(x) ?? [])
}
export async function speichereKalender(k: Kalender): Promise<void> {
  await vorgang('einstellungen', 'readwrite', (l) => l.put(k, KALENDER + k.schuljahr))
}

// ---------- Schulvorlagen (Z8) ----------
export async function ladeSchulvorlagen(): Promise<Schulvorlage[]> {
  const alle = await vorgang<unknown[]>('einstellungen', 'readonly', (l) => l.getAll(bereich(VORLAGE)))
  return alle.flatMap((x) => pruefeSchulvorlage(x) ?? [])
}
export async function speichereSchulvorlage(v: Schulvorlage): Promise<void> {
  await vorgang('einstellungen', 'readwrite', (l) => l.put(v, VORLAGE + v.id))
}

/**
 * Legt für Klassen ohne Plan im laufenden Schuljahr den Plan aus der einen passenden Schulvorlage an. Übergangen werden
 * Lerngruppen mit Vorgänger im Notenbuch (die bekommen beim Halbjahreswechsel den Plan des Vorgängers). Liefert die Zahl.
 */
export async function legePlaeneAusVorlagenAn(heute: string): Promise<number> {
  const vorlagen = await ladeSchulvorlagen()
  if (!vorlagen.length) return 0
  const schuljahr = laufendesSchuljahr(await ladeAlleKalender(), heute)
  const kalender = schuljahr ? await ladeKalender(schuljahr) : null
  if (!kalender) return 0
  const [klassen, plaene, nb] = await Promise.all([ladeKlassen(), ladeJahresplaene(), ladeAusNotenbuch()])
  const nachfolger = new Set(Object.keys(nb.vorgaenger))
  const ohneVorgaenger = klassen.filter((k) => !(k.herkunft && nachfolger.has(k.herkunft.notenbuch)))
  const neu = automatischePlaene(ohneVorgaenger, plaene, vorlagen, kalender, heute)
  for (const p of neu) await speichereJahresplan(p)
  return neu.length
}

/**
 * Stunden der Reihen eines gespeicherten Plans an die Termine aus dem Stundenplan anpassen (`passeAnTermine`).
 * Ohne Stundenplan oder Kalender bleibt der Plan, wie er ist. Liefert, ob sich etwas geändert hat.
 */
export async function passePlanAn(id: string, heute: string): Promise<boolean> {
  const plan = (await ladeJahresplaene()).find((p) => p.id === id)
  if (!plan) return false
  const r = await rechne(plan, heute)
  if (!r) return false
  const neu = passeAnTermine(r.plan, r.zuteilung, heute)
  if (neu === r.plan) return false
  await speichereJahresplan(neu)
  return true
}

// ---------- Stundenplan aus dem Notenbuch ----------
export async function ladeAusNotenbuch(): Promise<AusNotenbuch> {
  const roh = await vorgang<unknown>('einstellungen', 'readonly', (l) => l.get(AUS_NOTENBUCH))
  const r = (typeof roh === 'object' && roh !== null ? roh : {}) as Partial<AusNotenbuch>
  // Gespeichert ist schon Geprüftes; zur Sicherheit noch einmal als Auszug Version 2 prüfen
  const stundenplaene = pruefeStundenplaene({ schema: 'notenbuch/namen', version: 2, stundenplaene: r.stundenplaene ?? [] })
  const vorgaenger: Record<string, string> = {}
  for (const [k, v] of Object.entries(typeof r.vorgaenger === 'object' && r.vorgaenger ? r.vorgaenger : {})) if (typeof v === 'string') vorgaenger[k] = v
  return { stundenplaene, vorgaenger }
}

/**
 * Nach dem Lesen des Auszugs „namen“ (speicher/abgleich.ts): Stundenpläne und Vorgänger auf dem Gerät merken und
 * Jahrespläne von Klassen mit Nachfolger auf den Nachfolger übertragen (Halbjahreswechsel im Notenbuch).
 */
export async function merkeAusNotenbuch(auszug: unknown): Promise<void> {
  const klassen = pruefeNamensliste(auszug)
  if (!klassen) return
  const vorgaenger: Record<string, string> = {}
  for (const k of klassen) if (k.vorgaenger) vorgaenger[k.id] = k.vorgaenger
  const daten: AusNotenbuch = { stundenplaene: pruefeStundenplaene(auszug), vorgaenger }
  await vorgang('einstellungen', 'readwrite', (l) => l.put(daten, AUS_NOTENBUCH))
  if (!Object.keys(vorgaenger).length) return
  const lokal = await ladeKlassen()
  const lehrraumId = (nbId: string) => lokal.find((k) => k.herkunft?.notenbuch === nbId)?.id ?? kennungAusNotenbuch(nbId)
  const nachfolger = new Map(Object.entries(vorgaenger).map(([neu, alt]) => [lehrraumId(alt), lehrraumId(neu)]))
  for (const p of uebertrageAufNachfolger(await ladeJahresplaene(), nachfolger)) await speichereJahresplan(p)
}

// ---------- Einspielen ----------
export type Einspielergebnis = { kalender: Kalender; plaene: Jahresplan[]; offen: string[]; ersetzt: number }

/** Liest eine Datei `jahresplan-….json`; wirft mit verständlicher Meldung, wenn sie nicht passt. Speichert nichts. */
export async function leseJahresplanDatei(inhalt: string): Promise<Einspielergebnis> {
  let roh: unknown
  try { roh = JSON.parse(inhalt) } catch { throw new Error('Die Datei ist kein gültiges JSON.') }
  const datei = pruefeJahresplanDatei(roh)
  if (!datei) throw new Error('Das ist keine Jahresplan-Datei von Lehrraum.')
  const klassen = await ladeKlassen()
  const { plaene, offen } = ordneZu(datei, klassen)
  const vorhanden = await ladeJahresplaene()
  const ersetzt = plaene.filter((p) => vorhanden.some((v) => v.klasseId === p.klasseId && v.schuljahr === p.schuljahr)).length
  return { kalender: datei.kalender, plaene, offen, ersetzt }
}

/** Speichert Gelesenes: Kalender ersetzen; je Klasse und Schuljahr ersetzt der neue Plan den alten (Protokoll und Haken bleiben) */
export async function spieleEin(e: Einspielergebnis): Promise<void> {
  await speichereKalender(e.kalender)
  const vorhanden = await ladeJahresplaene()
  for (const p of e.plaene) {
    const alt = vorhanden.find((v) => v.klasseId === p.klasseId && v.schuljahr === p.schuljahr)
    // die Kennung des alten Plans bleibt, damit er auf den anderen Geräten ersetzt wird (und kein zweiter entsteht)
    // abgehakte Stunden bleiben, wo die Reihe gleich heißt oder dieselbe Kennung hat
    const reihen = alt ? p.reihen.map((r) => {
      const vorher = alt.reihen.find((x) => x.id === r.id) ?? alt.reihen.find((x) => x.titel.trim().toLocaleLowerCase('de') === r.titel.trim().toLocaleLowerCase('de'))
      const erledigt = (vorher?.erledigt ?? []).slice(0, r.stunden)
      return erledigt.some(Boolean) ? { ...r, erledigt } : r
    }) : p.reihen
    await speichereJahresplan(alt ? { ...p, reihen, id: alt.id, protokoll: alt.protokoll, ...(alt.eingefrorenBis ? { eingefrorenBis: alt.eingefrorenBis } : {}) } : p)
  }
}

// ---------- Eine Reihe einspielen (J5) ----------
export type Reiheneinspielung = {
  datei: ReiheDatei
  /** Plan der Klasse in diesem Schuljahr; null = keiner (Klasse fehlt oder noch kein Jahresplan) */
  planId: string | null
  /** Name der zugeordneten Klasse („7g2 Biologie“) oder die Bezeichnung aus der Datei */
  klasse: string
  /** Titel der Reihe, die ersetzt wird; null = kommt neu ans Ende */
  ersetzt: string | null
}
export type Vorlageneinspielung = { vorlagen: Schulvorlage[]; ersetzt: number }
export type Einspielung = ({ art: 'jahresplan' } & Einspielergebnis) | ({ art: 'reihe' } & Reiheneinspielung) | ({ art: 'vorlagen' } & Vorlageneinspielung)

/** Liest eine Datei für „Datei einspielen“: ganzer Jahresplan oder eine einzelne Reihe. Speichert nichts. */
export async function leseEinspielDatei(inhalt: string): Promise<Einspielung> {
  let roh: unknown
  try { roh = JSON.parse(inhalt) } catch { throw new Error('Die Datei ist kein gültiges JSON.') }
  const sv = pruefeSchulvorlagenDatei(roh)
  if (sv) {
    const da = new Set((await ladeSchulvorlagen()).map((v) => v.id))
    return { art: 'vorlagen', vorlagen: sv.vorlagen, ersetzt: sv.vorlagen.filter((v) => da.has(v.id)).length }
  }
  const d = pruefeReiheDatei(roh)
  if (!d) return { art: 'jahresplan', ...(await leseJahresplanDatei(inhalt)) }
  const klassen = await ladeKlassen()
  const treffer = findeKlassen(klassen, d.klasse, d.fach)
  const k = treffer.length === 1 ? klassen.find((x) => x.id === treffer[0]) : undefined
  const plan = k ? (await ladeJahresplaene()).find((p) => p.klasseId === k.id && p.schuljahr === d.schuljahr) : undefined
  const ersetzt = plan ? fuegeReiheEin(plan, d).ersetzt : null
  return { art: 'reihe', datei: d, planId: plan?.id ?? null, klasse: k ? klassenName(k) : d.klasse, ersetzt: ersetzt?.titel ?? null }
}

/** Setzt die Reihe in den gespeicherten Plan (frisch gelesen); die übrigen Reihen, Ausfälle und Notizen bleiben */
export async function spieleReiheEin(e: Reiheneinspielung): Promise<void> {
  if (!e.planId) throw new Error('Für diese Klasse gibt es in diesem Schuljahr noch keinen Jahresplan.')
  const plan = (await ladeJahresplaene()).find((p) => p.id === e.planId)
  if (!plan) throw new Error('Der Jahresplan ist nicht mehr da.')
  await speichereJahresplan(fuegeReiheEin(plan, e.datei).plan)
}

// ---------- Rechnen für eine Klasse ----------
export type Wochenstand = { plan: Jahresplan; kalender: Kalender; termine: Termin[]; zuteilung: Zuteilung[] }

/**
 * Termine und Zuteilung eines Plans für heute; friert dabei Vergangenes ein und speichert, wenn sich etwas ändert.
 * null ohne Kalender oder ohne Klasse aus dem Notenbuch.
 */
export async function rechne(plan: Jahresplan, heute: string, klasse?: Klasse): Promise<Wochenstand | null> {
  const kalender = await ladeKalender(plan.schuljahr)
  const k = klasse ?? (await ladeKlassen()).find((x) => x.id === plan.klasseId)
  if (!kalender || !k?.herkunft) return null
  const nb = await ladeAusNotenbuch()
  const kennungen = kennungenMitVorgaengern(k.herkunft.notenbuch, nb.vorgaenger)
  let p = plan
  let liste = termine(p, kalender, nb.stundenplaene, kennungen)
  let zuteilung = verteile(p, liste, heute)
  const eingefroren = friereEin(p, zuteilung, heute)
  if (eingefroren !== p) {
    p = eingefroren
    await speichereJahresplan(p)
    liste = termine(p, kalender, nb.stundenplaene, kennungen)
    zuteilung = verteile(p, liste, heute)
  }
  return { plan: p, kalender, termine: liste, zuteilung }
}

/** Speichert die Schulvorlagen einer Datei (gleiche Kennung ersetzt); geändert jetzt, damit der Abgleich sie weitergibt */
export async function spieleVorlagenEin(e: Vorlageneinspielung, jetzt = new Date().toISOString()): Promise<void> {
  for (const v of e.vorlagen) await speichereSchulvorlage({ ...v, geaendertAm: jetzt })
}

// ---------- Thema der Stunde für die Startseite (SPEC-thema-startseite, T1) ----------
/**
 * Vorschau der nächsten Tage für die Startseite schreiben: alle Pläne von Klassen aus dem Notenbuch, gerechnet wie auf
 * der Seite, aber ohne etwas am Plan zu speichern (das Einfrieren betrifft nur Vergangenes). Nur auf dem Gerät.
 */
export async function merkeThemen(heute: string, stand = new Date().toISOString()): Promise<Themen> {
  const [plaene, klassen, nb] = await Promise.all([ladeJahresplaene(), ladeKlassen(), ladeAusNotenbuch()])
  const eintraege: { plan: Jahresplan; notenbuch: string; zuteilung: Zuteilung[] }[] = []
  for (const plan of plaene) {
    const k = klassen.find((x) => x.id === plan.klasseId)
    if (!k?.herkunft || k.archiviert) continue
    const kalender = await ladeKalender(plan.schuljahr)
    if (!kalender) continue
    const liste = termine(plan, kalender, nb.stundenplaene, kennungenMitVorgaengern(k.herkunft.notenbuch, nb.vorgaenger))
    eintraege.push({ plan, notenbuch: k.herkunft.notenbuch, zuteilung: verteile(plan, liste, heute) })
  }
  const themen = themenAus(eintraege, nb.stundenplaene, heute, stand)
  await vorgang('einstellungen', 'readwrite', (l) => l.put(themen, THEMEN_SCHLUESSEL))
  return themen
}
export async function ladeThemen(): Promise<Themen | null> {
  return pruefeThemen(await vorgang<unknown>('einstellungen', 'readonly', (l) => l.get(THEMEN_SCHLUESSEL)))
}
