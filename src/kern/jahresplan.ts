// Jahresplanung (SPEC-jahresplanung, Etappe J1): Kalender eines Schuljahrs, Jahresplan je Klasse mit Reihen und
// Stundenkonto, Termine aus dem Notenbuch-Stundenplan, Verteilen der Reihen, Nachrücken bei Ausfall, Stand, KC-Abdeckung.
// Reine Logik ohne Browser. Keine Schülerdaten: nur Klasse (Kennung), Fach, Jahrgang, Themen, KC-Bezüge.
//
// Grundbegriffe
// - Termin = ein Platz im Stundenplan an einem Tag (meist eine Doppelstunde); zählt als eine Einheit im Stundenkonto.
// - Eingefroren: Termine bis `eingefrorenBis` stehen im Protokoll und ändern sich nicht mehr, auch wenn der Stundenplan
//   sich später ändert. Danach rechnet die App aus dem Stundenplan.
// - Ausgefallene Termine zählen nicht; alle Reihen rücken nach.
import { istDatum, isoWoche, lerngruppeAm, planAm, type Stundenplan } from './stundenplan.ts'

export const KALENDER_SCHEMA = 'lehrraum/kalender'
export const JAHRESPLAN_SCHEMA = 'lehrraum/jahresplan'
export const DATEI_SCHEMA = 'lehrraum/jahresplan-datei'
export const REIHE_DATEI_SCHEMA = 'lehrraum/reihe-datei'
const istBibId = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-f]{8,64}$/.test(x)

export type Ferien = { titel: string; von: string; bis: string }
export type FreierTag = { datum: string; titel: string }
export type Kalender = {
  schema: typeof KALENDER_SCHEMA
  version: 1
  /** „2026/27“ */
  schuljahr: string
  /** erster und letzter Schultag */
  von: string
  bis: string
  ferien: Ferien[]
  /** Feiertage, bewegliche Ferientage, Studientage */
  frei: FreierTag[]
}

export type Quelle = 'arbeitsplan' | 'kc' | 'eigen'
export type Reihe = {
  id: string
  titel: string
  /** Stundenkonto in Terminen */
  stunden: number
  farbe: string
  /** KC-Abschnitte, z. B. „QP 1.1“ */
  kc: string[]
  /** frühester Beginn */
  ab?: string
  /** optional je Stunde der Reihe */
  stichworte: string[]
  /** optional je Stunde: Kennung einer Stunde aus der Bibliothek ('' = keine; J5) */
  bibliothek?: string[]
  /** je Stunde: Tag, an dem sie abgehakt wurde ('' = offen; seit Version 2, SPEC-zeitstrahl Z6) */
  erledigt?: string[]
  quelle: Quelle
}
export type Sonderart = 'klausur' | 'ausfall' | 'sonstiges'
export type Sondertermin = { datum: string; titel: string; art: Sonderart }
/** Eintrag je Termin: ausgefallen oder (eingefroren) gehalten, dazu die Notiz. Welche Stunde lief, sagen die Haken der Reihen. */
export type Protokolleintrag = { status: 'gehalten' | 'ausgefallen'; notiz?: string }

export type Jahresplan = {
  schema: typeof JAHRESPLAN_SCHEMA
  /** Version 2: Fortschritt über abgehakte Stunden der Reihen (Version 1: über die Reihe eingefrorener Termine) */
  version: 2
  id: string
  schuljahr: string
  /** Kennung der Lehrraum-Klasse */
  klasseId: string
  fach: string
  jahrgang: string
  niveau?: 'gA' | 'eA'
  /** Erster geplanter Tag: frühere Termine gehören nicht zum Plan (Plan mitten im Schuljahr begonnen) */
  beginn?: string
  /** Letzter geplanter Tag (z. B. letzter Unterrichtstag vor dem Abitur) */
  ende?: string
  reihen: Reihe[]
  sondertermine: Sondertermin[]
  /** Schlüssel „JJJJ-MM-TT#<Platz>“ (Platz 0 = 1./2. Stunde) */
  protokoll: Record<string, Protokolleintrag>
  /** Termine bis einschließlich dieses Tages stehen fest im Protokoll */
  eingefrorenBis?: string
  geaendertAm: string
}

/** Datei, die Claude erzeugt: Kalender und Pläne; die Klasse steht als Bezeichnung darin (z. B. „Q1 Bio“) */
export type PlanInDatei = Omit<Jahresplan, 'klasseId' | 'protokoll' | 'eingefrorenBis' | 'geaendertAm'> & { klasse: string; klasseId?: string }
export type JahresplanDatei = { schema: typeof DATEI_SCHEMA; version: 1; kalender: Kalender; plaene: PlanInDatei[] }

export const GRENZEN_PLAN = {
  titel: 80, stichwort: 120, notiz: 200, kc: 20, kcJeReihe: 20, stichworte: 200, reihen: 40, stunden: 200,
  ferien: 30, frei: 80, sondertermine: 120, protokoll: 600, plaene: 40,
}
export const STANDARD_FARBE = '#0f5c47'

// ---------- Prüfung ----------
const text = (x: unknown, max: number) => (typeof x === 'string' ? x.trim().replace(/\s+/g, ' ').slice(0, max) : '')
const istObjekt = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const istId = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-z-]{2,64}$/i.test(x)
const istSchuljahr = (x: unknown): x is string => typeof x === 'string' && /^\d{4}\/\d{2}$/.test(x)
const istFarbe = (x: unknown): x is string => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x)
export const protokollSchluessel = (datum: string, platz: number) => `${datum}#${platz}`
const ausSchluessel = (k: string) => {
  const m = /^(\d{4}-\d{2}-\d{2})#(\d{1,2})$/.exec(k)
  return m && istDatum(m[1]) ? { datum: m[1], platz: Number(m[2]) } : null
}

export function pruefeKalender(roh: unknown): Kalender | null {
  if (!istObjekt(roh) || roh.schema !== KALENDER_SCHEMA || roh.version !== 1) return null
  if (!istSchuljahr(roh.schuljahr) || !istDatum(roh.von) || !istDatum(roh.bis) || roh.von > roh.bis) return null
  const ferien = (Array.isArray(roh.ferien) ? roh.ferien : []).flatMap((f): Ferien[] =>
    istObjekt(f) && istDatum(f.von) && istDatum(f.bis) && f.von <= f.bis ? [{ titel: text(f.titel, GRENZEN_PLAN.titel) || 'Ferien', von: f.von, bis: f.bis }] : [],
  )
  const frei = (Array.isArray(roh.frei) ? roh.frei : []).flatMap((f): FreierTag[] =>
    istObjekt(f) && istDatum(f.datum) ? [{ datum: f.datum, titel: text(f.titel, GRENZEN_PLAN.titel) || 'frei' }] : [],
  )
  return {
    schema: KALENDER_SCHEMA, version: 1, schuljahr: roh.schuljahr, von: roh.von, bis: roh.bis,
    ferien: ferien.slice(0, GRENZEN_PLAN.ferien), frei: frei.slice(0, GRENZEN_PLAN.frei),
  }
}

export function pruefeReihe(roh: unknown): Reihe | null {
  if (!istObjekt(roh) || !istId(roh.id)) return null
  const titel = text(roh.titel, GRENZEN_PLAN.titel)
  const stunden = typeof roh.stunden === 'number' && Number.isInteger(roh.stunden) ? roh.stunden : NaN
  if (!titel || !(stunden >= 1 && stunden <= GRENZEN_PLAN.stunden)) return null
  const kc = (Array.isArray(roh.kc) ? roh.kc : []).map((k) => text(k, GRENZEN_PLAN.kc)).filter(Boolean).slice(0, GRENZEN_PLAN.kcJeReihe)
  const stichworte = (Array.isArray(roh.stichworte) ? roh.stichworte : []).map((s) => text(s, GRENZEN_PLAN.stichwort)).slice(0, Math.min(stunden, GRENZEN_PLAN.stichworte))
  const bib = (Array.isArray(roh.bibliothek) ? roh.bibliothek : []).map((b) => (istBibId(b) ? b : '')).slice(0, Math.min(stunden, GRENZEN_PLAN.stichworte))
  while (bib.length && !bib[bib.length - 1]) bib.pop()
  const erledigt = (Array.isArray(roh.erledigt) ? roh.erledigt : []).map((d) => (istDatum(d) ? d : '')).slice(0, stunden)
  while (erledigt.length && !erledigt[erledigt.length - 1]) erledigt.pop()
  return {
    id: roh.id, titel, stunden,
    farbe: istFarbe(roh.farbe) ? roh.farbe.toLowerCase() : STANDARD_FARBE,
    kc: [...new Set(kc)],
    ...(istDatum(roh.ab) ? { ab: roh.ab } : {}),
    stichworte,
    ...(bib.length ? { bibliothek: bib } : {}),
    ...(erledigt.length ? { erledigt } : {}),
    quelle: roh.quelle === 'kc' || roh.quelle === 'eigen' ? roh.quelle : 'arbeitsplan',
  }
}

/** Gemeinsamer Teil von Plan und Plan in der Datei */
function pruefeKern(roh: Record<string, unknown>) {
  if (!istId(roh.id) || !istSchuljahr(roh.schuljahr)) return null
  const reihen: Reihe[] = []
  for (const r of Array.isArray(roh.reihen) ? roh.reihen : []) {
    const p = pruefeReihe(r)
    if (p && !reihen.some((x) => x.id === p.id)) reihen.push(p)
    if (reihen.length >= GRENZEN_PLAN.reihen) break
  }
  const sondertermine = (Array.isArray(roh.sondertermine) ? roh.sondertermine : []).flatMap((s): Sondertermin[] =>
    istObjekt(s) && istDatum(s.datum) && (s.art === 'klausur' || s.art === 'ausfall' || s.art === 'sonstiges')
      ? [{ datum: s.datum, titel: text(s.titel, GRENZEN_PLAN.titel), art: s.art }]
      : [],
  )
  return {
    id: roh.id, schuljahr: roh.schuljahr,
    fach: text(roh.fach, 40), jahrgang: text(roh.jahrgang, 10),
    ...(roh.niveau === 'gA' || roh.niveau === 'eA' ? { niveau: roh.niveau as 'gA' | 'eA' } : {}),
    ...(istDatum(roh.beginn) ? { beginn: roh.beginn } : {}),
    ...(istDatum(roh.ende) && !(istDatum(roh.beginn) && roh.ende < roh.beginn) ? { ende: roh.ende } : {}),
    reihen, sondertermine: sondertermine.slice(0, GRENZEN_PLAN.sondertermine),
  }
}

export function pruefeJahresplan(roh: unknown): Jahresplan | null {
  if (!istObjekt(roh) || roh.schema !== JAHRESPLAN_SCHEMA || (roh.version !== 1 && roh.version !== 2) || !istId(roh.klasseId)) return null
  const kern = pruefeKern(roh)
  if (!kern) return null
  const eingefrorenBis = istDatum(roh.eingefrorenBis) ? roh.eingefrorenBis : undefined
  const protokoll: Record<string, Protokolleintrag> = {}
  /** nur Version 1: Reihe gehaltener Termine, daraus werden Haken */
  const alteReihe: { k: string; reiheId: string }[] = []
  if (istObjekt(roh.protokoll)) {
    for (const [k, v] of Object.entries(roh.protokoll)) {
      if (Object.keys(protokoll).length >= GRENZEN_PLAN.protokoll) break
      const s = ausSchluessel(k)
      if (!s || !istObjekt(v) || (v.status !== 'gehalten' && v.status !== 'ausgefallen')) continue
      const notiz = text(v.notiz, GRENZEN_PLAN.notiz)
      if (roh.version === 1 && v.status === 'gehalten' && istId(v.reiheId)) alteReihe.push({ k, reiheId: v.reiheId })
      // „Nicht fertig“ (Version 1) hinterließ einen gehaltenen, nicht eingefrorenen Termin; ohne Notiz ist er überflüssig
      if (v.status === 'gehalten' && !notiz && !(eingefrorenBis && s.datum <= eingefrorenBis)) continue
      protokoll[k] = { status: v.status, ...(notiz ? { notiz } : {}) }
    }
  }
  const reihen = roh.version === 1 ? hakenAusVersion1(kern.reihen, alteReihe, eingefrorenBis) : kern.reihen
  return {
    schema: JAHRESPLAN_SCHEMA, version: 2, ...kern, reihen, klasseId: roh.klasseId, protokoll,
    ...(eingefrorenBis ? { eingefrorenBis } : {}),
    geaendertAm: typeof roh.geaendertAm === 'string' ? roh.geaendertAm : new Date().toISOString(),
  }
}

const vergleicheSchluessel = (a: string, b: string) => {
  const x = ausSchluessel(a)!
  const y = ausSchluessel(b)!
  return x.datum === y.datum ? x.platz - y.platz : x.datum < y.datum ? -1 : 1
}
/**
 * Umwandlung Version 1 → 2: Jede bis `eingefrorenBis` gehaltene Stunde einer Reihe gilt als abgehakt, am Tag ihres
 * Termins (der Reihe nach: der erste Termin einer Reihe hakt Stunde 1 ab, der zweite Stunde 2, …).
 */
function hakenAusVersion1(reihen: Reihe[], alte: readonly { k: string; reiheId: string }[], bis: string | undefined): Reihe[] {
  if (!bis) return reihen
  const je = new Map<string, string[]>()
  for (const { k, reiheId } of [...alte].sort((a, b) => vergleicheSchluessel(a.k, b.k))) {
    const d = ausSchluessel(k)!.datum
    if (d <= bis) je.set(reiheId, [...(je.get(reiheId) ?? []), d])
  }
  return reihen.map((r) => {
    const tage = (je.get(r.id) ?? []).slice(0, r.stunden)
    return tage.length ? { ...r, erledigt: tage } : r
  })
}
const ohneHaken = (r: Reihe): Reihe => {
  const { erledigt: _weg, ...ohne } = r
  void _weg
  return ohne
}

/** Prüft eine eingespielte Datei; null, wenn sie keine Jahresplan-Datei ist */
export function pruefeJahresplanDatei(roh: unknown): JahresplanDatei | null {
  if (!istObjekt(roh) || roh.schema !== DATEI_SCHEMA || roh.version !== 1) return null
  const kalender = pruefeKalender(roh.kalender)
  if (!kalender) return null
  const plaene: PlanInDatei[] = []
  for (const p of Array.isArray(roh.plaene) ? roh.plaene : []) {
    if (!istObjekt(p)) continue
    const kern = pruefeKern(p)
    const klasse = text(p.klasse, 30)
    if (!kern || !klasse || kern.schuljahr !== kalender.schuljahr || plaene.some((x) => x.id === kern.id)) continue
    const reihen = kern.reihen.map(ohneHaken) // Haken gehören zum Unterricht auf dem Gerät, nicht in die Datei
    plaene.push({ schema: JAHRESPLAN_SCHEMA, version: 2, ...kern, reihen, klasse, ...(istId(p.klasseId) ? { klasseId: p.klasseId } : {}) })
    if (plaene.length >= GRENZEN_PLAN.plaene) break
  }
  return { schema: DATEI_SCHEMA, version: 1, kalender, plaene }
}

// ---------- Einspielen ----------
type KlasseKurz = { id: string; bezeichnung: string; archiviert: boolean; fach?: string }
const gleich = (a: string, b: string) => a.trim().toLocaleLowerCase('de') === b.trim().toLocaleLowerCase('de')

/**
 * Klassen zu einer Bezeichnung aus einer Datei: „7g2“ oder „7g2 Biologie“, nur nicht archivierte; gibt es die
 * Bezeichnung mehrfach (Biologie und Sport), entscheidet das Fach. Zugeordnet wird nur bei genau einem Treffer.
 */
export function findeKlassen(klassen: readonly KlasseKurz[], klasse: string, fach: string): string[] {
  const aktiv = klassen.filter((k) => !k.archiviert && (gleich(k.bezeichnung, klasse) || (!!k.fach && gleich(`${k.bezeichnung} ${k.fach}`, klasse))))
  const mitFach = aktiv.length > 1 ? aktiv.filter((k) => !!k.fach && gleich(k.fach, fach)) : aktiv
  return mitFach.map((k) => k.id)
}

/**
 * Ordnet die Pläne einer Datei den Klassen zu: über `klasseId`, sonst über die Bezeichnung (nur nicht archivierte,
 * nur eindeutig). Liefert fertige Pläne (leeres Protokoll) und die Bezeichnungen, die keiner Klasse zuzuordnen waren.
 */
export function ordneZu(datei: JahresplanDatei, klassen: readonly KlasseKurz[], jetzt = new Date().toISOString()) {
  const plaene: Jahresplan[] = []
  const offen: string[] = []
  for (const p of datei.plaene) {
    const { klasse, klasseId, ...rest } = p
    const treffer = klasseId && klassen.some((k) => k.id === klasseId) ? [klasseId] : findeKlassen(klassen, klasse, rest.fach)
    if (treffer.length !== 1) { offen.push(klasse); continue }
    plaene.push({ ...rest, klasseId: treffer[0], protokoll: {}, geaendertAm: jetzt })
  }
  return { plaene, offen }
}

// ---------- Termine ----------
export type Terminstatus = 'gehalten' | 'ausgefallen' | 'klausur'
export type Termin = { datum: string; platz: number; status: Terminstatus; eingefroren: boolean; notiz?: string; sonder?: string }

const tagNach = (datum: string) => {
  const [j, m, t] = datum.split('-').map(Number)
  const d = new Date(Date.UTC(j, m - 1, t + 1))
  return d.toISOString().slice(0, 10)
}
const wochentag = (datum: string) => {
  const [j, m, t] = datum.split('-').map(Number)
  return new Date(Date.UTC(j, m - 1, t)).getUTCDay()
}

/** Unterrichtsfreier Tag laut Kalender (Wochenende, Ferien, freie Tage) */
export function istFrei(kalender: Kalender, datum: string): boolean {
  const wt = wochentag(datum)
  if (wt === 0 || wt === 6 || datum < kalender.von || datum > kalender.bis) return true
  return kalender.ferien.some((f) => f.von <= datum && datum <= f.bis) || kalender.frei.some((f) => f.datum === datum)
}

/**
 * Alle Termine einer Klasse im Schuljahr. `kennungen`: Notenbuch-Kennungen der Lerngruppe samt Vorgängern.
 * Bis `eingefrorenBis` gelten nur die Einträge im Protokoll; danach der Stundenplan ohne Ferien und freie Tage.
 * Sondertermine „ausfall“ und „klausur“ nehmen den Tag aus dem Stundenkonto; ein Protokolleintrag „ausgefallen“
 * auch einen künftigen Termin.
 */
export function termine(plan: Jahresplan, kalender: Kalender, stundenplaene: readonly Stundenplan[], kennungen: ReadonlySet<string>): Termin[] {
  const liste: Termin[] = []
  const grenze = plan.eingefrorenBis
  if (grenze) {
    for (const [k, e] of Object.entries(plan.protokoll)) {
      const s = ausSchluessel(k)
      if (!s || s.datum > grenze) continue
      liste.push({ datum: s.datum, platz: s.platz, status: e.status, eingefroren: true, ...(e.notiz ? { notiz: e.notiz } : {}) })
    }
  }
  const sonder = new Map(plan.sondertermine.filter((s) => s.art !== 'sonstiges').map((s) => [s.datum, s]))
  let start = grenze && grenze >= kalender.von ? tagNach(grenze) : kalender.von
  if (plan.beginn && plan.beginn > start) start = plan.beginn
  const schluss = plan.ende && plan.ende < kalender.bis ? plan.ende : kalender.bis
  for (let d = start, n = 0; d <= schluss && n < 400; d = tagNach(d), n++) {
    if (istFrei(kalender, d)) continue
    const p = planAm(stundenplaene, d)
    if (!p) continue
    for (let platz = 0; platz < p.stunden.length; platz++) {
      const id = lerngruppeAm(stundenplaene, d, platz)
      if (!id || !kennungen.has(id)) continue
      const e = plan.protokoll[protokollSchluessel(d, platz)]
      const s = sonder.get(d)
      const status: Terminstatus = s ? (s.art === 'klausur' ? 'klausur' : 'ausgefallen') : e?.status === 'ausgefallen' ? 'ausgefallen' : 'gehalten'
      liste.push({ datum: d, platz, status, eingefroren: false, ...(e?.notiz ? { notiz: e.notiz } : {}), ...(s ? { sonder: s.titel } : {}) })
    }
  }
  return liste.sort((a, b) => (a.datum === b.datum ? a.platz - b.platz : a.datum < b.datum ? -1 : 1))
}

// ---------- Verteilen ----------
/**
 * `erledigt`: die Stunde ist abgehakt (an diesem Termin bzw. Tag); `vergangen`: Termin vor heute – dort steht nur, was
 * an seinem Tag abgehakt wurde (sonst `reiheId: null`, „nichts abgehakt“).
 */
export type Zuteilung = { termin: Termin; reiheId: string | null; nr: number; von: number; stichwort?: string; bibliothek?: string; erledigt?: true; vergangen?: true }

type Stelle = { r: Reihe; nr: number }
const zuteilungAus = (t: Termin, x: Stelle, extra: Partial<Zuteilung> = {}): Zuteilung => {
  const stichwort = x.r.stichworte[x.nr - 1]
  const bib = x.r.bibliothek?.[x.nr - 1]
  return { termin: t, reiheId: x.r.id, nr: x.nr, von: x.r.stunden, ...(stichwort ? { stichwort } : {}), ...(bib ? { bibliothek: bib } : {}), ...extra }
}

/** Offene (nicht abgehakte) Stunden aller Reihen in der Reihenfolge des Plans */
export function offeneStunden(plan: Jahresplan): Stelle[] {
  return plan.reihen.flatMap((r) => Array.from({ length: r.stunden }, (_, i) => i + 1).filter((nr) => !r.erledigt?.[nr - 1]).map((nr) => ({ r, nr })))
}

/**
 * Ordnet den Terminen Stunden zu (SPEC-zeitstrahl, Z6 „Abhaken“):
 * - Termine bis heute zeigen, was an ihrem Tag abgehakt wurde (hat ein Tag mehrere Termine: die letzten Haken des
 *   Tages der Reihe nach). Ein vergangener Termin ohne Haken bleibt leer.
 * - Ab heute bekommen die übrigen Termine die offenen Stunden der Reihe nach (Nachrücken) – heute zuerst, solange heute
 *   noch nichts abgehakt ist. Eine Reihe mit `ab` beginnt nicht vorher; der Termin bleibt frei. Was übrig ist, ist
 *   Reserve (`reiheId: null`).
 * Ohne `heute` gilt jeder Termin als künftig.
 */
export function verteile(plan: Jahresplan, liste: readonly Termin[], heute = ''): Zuteilung[] {
  const haken = new Map<string, Stelle[]>()
  for (const r of plan.reihen) r.erledigt?.forEach((d, i) => {
    if (d && i < r.stunden) haken.set(d, [...(haken.get(d) ?? []), { r, nr: i + 1 }])
  })
  const proTag = new Map<string, number>()
  for (const t of liste) if (t.status === 'gehalten') proTag.set(t.datum, (proTag.get(t.datum) ?? 0) + 1)
  const schon = new Map<string, number>()
  const offen = offeneStunden(plan)
  let k = 0
  const erg: Zuteilung[] = []
  for (const t of liste) {
    if (t.status !== 'gehalten') { erg.push({ termin: t, reiheId: null, nr: 0, von: 0 }); continue }
    const vergangen = !!heute && t.datum < heute
    if (heute && t.datum <= heute) {
      const j = schon.get(t.datum) ?? 0
      schon.set(t.datum, j + 1)
      const h = haken.get(t.datum) ?? []
      const x = h.slice(Math.max(0, h.length - proTag.get(t.datum)!))[j]
      if (x) { erg.push(zuteilungAus(t, x, { erledigt: true, ...(vergangen ? { vergangen: true } : {}) })); continue }
      if (vergangen) { erg.push({ termin: t, reiheId: null, nr: 0, von: 0, vergangen: true }); continue }
    }
    const x = offen[k]
    if (!x || (x.r.ab && t.datum < x.r.ab)) { erg.push({ termin: t, reiheId: null, nr: 0, von: 0 }); continue }
    k++
    erg.push(zuteilungAus(t, x))
  }
  return erg
}

// ---------- Abhaken (Z6) ----------
/** Hakt Stunde `nr` der Reihe am Tag `datum` ab oder nimmt den Haken weg (`null`) */
export function hakeAb(plan: Jahresplan, reiheId: string, nr: number, datum: string | null, jetzt = new Date().toISOString()): Jahresplan {
  const r = plan.reihen.find((x) => x.id === reiheId)
  if (!r || !Number.isInteger(nr) || nr < 1 || nr > r.stunden || (datum !== null && !istDatum(datum))) return plan
  if ((r.erledigt?.[nr - 1] || null) === datum) return plan
  const e = Array.from({ length: Math.max(r.erledigt?.length ?? 0, nr) }, (_, i) => r.erledigt?.[i] ?? '')
  e[nr - 1] = datum ?? ''
  return aendereReihe(plan, reiheId, { erledigt: e }, jetzt)
}

/** Tag für einen Haken ohne bestimmten Termin: der letzte gehaltene Termin bis heute (meist heute), sonst heute */
export function abhakDatum(zuteilung: readonly Zuteilung[], heute: string): string {
  let d = ''
  for (const z of zuteilung) if (z.termin.status === 'gehalten' && z.termin.datum <= heute && z.termin.datum > d) d = z.termin.datum
  return d || heute
}

/** Erste offene Stunde einer Reihe (ab 1); 0, wenn alle abgehakt sind */
export function ersteOffene(r: Reihe): number {
  for (let nr = 1; nr <= r.stunden; nr++) if (!r.erledigt?.[nr - 1]) return nr
  return 0
}
/** Zahl der abgehakten Stunden einer Reihe */
export const abgehakt = (r: Reihe): number => (r.erledigt ?? []).slice(0, r.stunden).filter(Boolean).length
/** Die Reihe mit der ersten offenen Stunde des Plans („aktuell“) */
export const aktuelleReihe = (plan: Jahresplan): Reihe | undefined => offeneStunden(plan)[0]?.r

// ---------- Einfrieren ----------
/**
 * Schreibt alle Termine vor `heute` mit ihrer Reihe ins Protokoll und setzt `eingefrorenBis` auf den Vortag.
 * Danach ändern spätere Änderungen am Stundenplan die Vergangenheit nicht mehr. Unverändert → derselbe Plan.
 */
export function friereEin(plan: Jahresplan, zuteilung: readonly Zuteilung[], heute: string, jetzt = new Date().toISOString()): Jahresplan {
  const bis = vortag(heute)
  if (plan.eingefrorenBis && plan.eingefrorenBis >= bis) return plan
  const protokoll = { ...plan.protokoll }
  let neu = false
  for (const z of zuteilung) {
    const t = z.termin
    if (t.eingefroren || t.datum > bis || t.status === 'klausur') continue
    const k = protokollSchluessel(t.datum, t.platz)
    const alt = protokoll[k]
    protokoll[k] = { status: t.status, ...(alt?.notiz ? { notiz: alt.notiz } : {}) }
    neu = true
  }
  return { ...plan, protokoll, eingefrorenBis: bis, geaendertAm: neu || plan.eingefrorenBis !== bis ? jetzt : plan.geaendertAm }
}
function vortag(datum: string) {
  const [j, m, t] = datum.split('-').map(Number)
  return new Date(Date.UTC(j, m - 1, t - 1)).toISOString().slice(0, 10)
}

/** Termin als ausgefallen markieren oder zurücknehmen (auch künftige); Notiz bleibt */
export function markiere(plan: Jahresplan, datum: string, platz: number, ausgefallen: boolean, jetzt = new Date().toISOString()): Jahresplan {
  const k = protokollSchluessel(datum, platz)
  const alt = plan.protokoll[k]
  const protokoll = { ...plan.protokoll }
  const eingefroren = !!plan.eingefrorenBis && datum <= plan.eingefrorenBis
  if (ausgefallen) protokoll[k] = { ...(alt ?? {}), status: 'ausgefallen' }
  else if (eingefroren || alt?.notiz) protokoll[k] = { ...(alt ?? {}), status: 'gehalten' }
  else delete protokoll[k]
  return { ...plan, protokoll, geaendertAm: jetzt }
}

// ---------- Stand ----------
export type Stand = {
  /** nächster zählender Termin ab heute (oder heute) */
  naechster: Zuteilung | null
  /** Termine im Schuljahr, die zählen (nicht ausgefallen, keine Klausur) */
  verfuegbar: number
  geplant: number
  /** > 0 Reserve, < 0 Rückstand (Stunden, die bis Schuljahresende fehlen) */
  reserve: number
  /** Reihen, die bis zum Ende nicht ganz untergebracht sind */
  passtNicht: string[]
}

export function stand(plan: Jahresplan, zuteilung: readonly Zuteilung[], heute: string): Stand {
  const zaehlt = zuteilung.filter((z) => z.termin.status === 'gehalten')
  const geplant = plan.reihen.reduce((s, r) => s + r.stunden, 0)
  // Plätze für offene Stunden: Termine ab heute, an denen nicht schon Abgehaktes steht
  const plaetze = zaehlt.filter((z) => z.termin.datum >= heute && !z.erledigt)
  const untergebracht = new Map<string, number>()
  for (const z of plaetze) if (z.reiheId) untergebracht.set(z.reiheId, (untergebracht.get(z.reiheId) ?? 0) + 1)
  return {
    naechster: zaehlt.find((z) => z.termin.datum >= heute) ?? null,
    verfuegbar: zaehlt.length,
    geplant,
    reserve: plaetze.length - offeneStunden(plan).length,
    passtNicht: plan.reihen.filter((r) => (untergebracht.get(r.id) ?? 0) < r.stunden - abgehakt(r)).map((r) => r.id),
  }
}

// ---------- An Termine anpassen ----------
/** Teil der freien Termine, der beim Anpassen als Puffer frei bleibt */
export const PUFFER = 0.1

/** `gesamt` auf ganze Zahlen im Verhältnis von `gewichte` aufteilen (größter Rest), jede mindestens `min` */
function teileAuf(gewichte: readonly number[], gesamt: number, min: number): number[] {
  const n = gewichte.length
  if (!n) return []
  const frei = Math.max(0, gesamt - min * n)
  const summe = gewichte.reduce((s, g) => s + g, 0) || 1
  const roh = gewichte.map((g) => (frei * g) / summe)
  const erg = roh.map((x) => Math.floor(x))
  const rest = roh.map((x, i) => ({ i, r: x - erg[i] })).sort((a, b) => b.r - a.r || a.i - b.i)
  for (let k = 0, fehlt = frei - erg.reduce((s, x) => s + x, 0); k < fehlt; k++) erg[rest[k % n].i]++
  return erg.map((x) => x + min)
}

/** Stunden eines offenen Endes neu auf `n` Stunden verteilen: Stichworte und Bibliothek strecken bzw. zusammenlegen */
function verteileEnde(stich: readonly string[], bib: readonly string[], n: number): { stich: string[]; bib: string[] } {
  const alt = stich.length
  const s = Array.from({ length: n }, () => '')
  const b = Array.from({ length: n }, () => '')
  if (n >= alt) {
    // Strecken: Stunde i an die Stelle i·n/alt – dazwischen bleiben neue Stunden ohne Stichwort
    for (let i = 0; i < alt; i++) {
      const j = Math.floor((i * n) / alt)
      s[j] = stich[i]
      b[j] = bib[i]
    }
  } else {
    // Kürzen: benachbarte Stunden zusammenlegen, kein Stichwort geht verloren
    for (let j = 0; j < n; j++) {
      const teil = Array.from({ length: Math.floor(((j + 1) * alt) / n) - Math.floor((j * alt) / n) }, (_, k) => Math.floor((j * alt) / n) + k)
      s[j] = teil.map((i) => stich[i].trim()).filter(Boolean).join(' · ')
      b[j] = teil.map((i) => bib[i]).find(Boolean) ?? ''
    }
  }
  return { stich: s, bib: b }
}

/**
 * Stunden der Reihen an die Termine anpassen (Wunsch der Lehrkraft, 16.12.2026): Die offenen Stunden nach der letzten
 * abgehakten Stunde jeder Reihe werden im Verhältnis auf die freien Termine ab heute verteilt; `PUFFER` bleibt frei,
 * jede Reihe mit offenen Stunden behält mindestens eine. Abgehaktes und offene Lücken davor bleiben, wie sie sind.
 * Stichworte und Stunden der Bibliothek werden mitgestreckt bzw. zusammengelegt.
 */
export function passeAnTermine(plan: Jahresplan, zuteilung: readonly Zuteilung[], heute: string, jetzt = new Date().toISOString()): Jahresplan {
  const plaetze = zuteilung.filter((z) => z.termin.status === 'gehalten' && z.termin.datum >= heute && !z.erledigt).length
  const teile = plan.reihen.map((r) => {
    let letzter = 0
    for (let nr = 1; nr <= r.stunden; nr++) if (r.erledigt?.[nr - 1]) letzter = nr
    const luecken = letzter - abgehakt(r)
    return { r, letzter, luecken, ende: r.stunden - letzter }
  })
  const mitEnde = teile.filter((t) => t.ende > 0)
  if (!mitEnde.length || plaetze <= 0) return plan
  const ziel = plaetze - Math.round(plaetze * PUFFER) - teile.reduce((s, t) => s + t.luecken, 0)
  const neu = teileAuf(mitEnde.map((t) => t.ende), Math.max(ziel, mitEnde.length), 1)
  const reihen = plan.reihen.map((r) => {
    const i = mitEnde.findIndex((t) => t.r === r)
    if (i < 0) return r
    const t = mitEnde[i]
    const n = Math.min(neu[i], GRENZEN_PLAN.stunden - t.letzter)
    if (n === t.ende) return r
    const stich = Array.from({ length: r.stunden }, (_, k) => r.stichworte[k] ?? '')
    const bib = Array.from({ length: r.stunden }, (_, k) => r.bibliothek?.[k] ?? '')
    const v = verteileEnde(stich.slice(t.letzter), bib.slice(t.letzter), n)
    return pruefeReihe({ ...r, stunden: t.letzter + n, stichworte: [...stich.slice(0, t.letzter), ...v.stich], bibliothek: [...bib.slice(0, t.letzter), ...v.bib] }) ?? r
  })
  return reihen.every((r, k) => r === plan.reihen[k]) ? plan : { ...plan, reihen, geaendertAm: jetzt }
}

/** KC-Abschnitte (z. B. aus `kc-biologie.js` der Startseite), die keine Reihe nennt */
export function kcOhneReihe(plan: Jahresplan, abschnitte: readonly string[]): string[] {
  const da = new Set(plan.reihen.flatMap((r) => r.kc.map((k) => k.replace(/\s+/g, ' ').trim())))
  return abschnitte.filter((a) => !da.has(a.replace(/\s+/g, ' ').trim()))
}

// ---------- Halbjahreswechsel ----------
/**
 * Notenbuch-Kennungen einer Lerngruppe samt Vorgängern (`vorgaenger` aus dem Auszug „namen“ Version 2).
 * Stundenpläne vergangener Halbjahre nennen noch die alte Kennung.
 */
export function kennungenMitVorgaengern(notenbuchId: string, vorgaenger: Readonly<Record<string, string>>): Set<string> {
  const ids = new Set<string>([notenbuchId])
  for (let id = vorgaenger[notenbuchId]; id && !ids.has(id) && ids.size < 20; id = vorgaenger[id]) ids.add(id)
  return ids
}

/**
 * Pläne, deren Klasse einen Nachfolger hat (neue Lerngruppe mit `vorgaenger` = alte), wandern im selben Schuljahr zum
 * Nachfolger – sofern der noch keinen eigenen Plan dieses Schuljahrs hat. `nachfolger`: alte → neue Lehrraum-Kennung.
 */
export function uebertrageAufNachfolger(plaene: readonly Jahresplan[], nachfolger: ReadonlyMap<string, string>, jetzt = new Date().toISOString()): Jahresplan[] {
  const geaendert: Jahresplan[] = []
  const belegt = new Set(plaene.map((p) => `${p.klasseId}|${p.schuljahr}`))
  for (const p of plaene) {
    let ziel = p.klasseId
    for (let n = 0, x = nachfolger.get(ziel); x && n < 20; n++, x = nachfolger.get(ziel)) ziel = x
    if (ziel === p.klasseId || belegt.has(`${ziel}|${p.schuljahr}`)) continue
    belegt.add(`${ziel}|${p.schuljahr}`)
    geaendert.push({ ...p, klasseId: ziel, geaendertAm: jetzt })
  }
  return geaendert
}

// ---------- Bearbeiten (für die Oberfläche; jede Änderung setzt `geaendertAm`) ----------
export type ReihenTeil = Partial<Pick<Reihe, 'titel' | 'stunden' | 'farbe' | 'kc' | 'ab' | 'stichworte' | 'bibliothek' | 'erledigt'>>

/** Ändert eine Reihe; Werte werden geprüft wie beim Laden (leerer Titel und Stunden außerhalb 1–200 bleiben alt) */
export function aendereReihe(plan: Jahresplan, id: string, teil: ReihenTeil, jetzt = new Date().toISOString()): Jahresplan {
  const reihen = plan.reihen.map((r) => {
    if (r.id !== id) return r
    const roh: Record<string, unknown> = { ...r, ...teil }
    if ('ab' in teil && !teil.ab) delete roh.ab
    return pruefeReihe(roh) ?? r
  })
  return { ...plan, reihen, geaendertAm: jetzt }
}
/** Setzt Stichwort und/oder Bibliotheksstunde der Stunde `nr` (ab 1) einer Reihe; '' bzw. null entfernt */
export function setzeStunde(plan: Jahresplan, id: string, nr: number, teil: { stichwort?: string; bibliothek?: string | null }, jetzt = new Date().toISOString()): Jahresplan {
  const r = plan.reihen.find((x) => x.id === id)
  if (!r || !Number.isInteger(nr) || nr < 1 || nr > r.stunden) return plan
  const neu: ReihenTeil = {}
  if (teil.stichwort !== undefined) {
    const s = Array.from({ length: Math.max(r.stichworte.length, nr) }, (_, i) => r.stichworte[i] ?? '')
    s[nr - 1] = teil.stichwort
    while (s.length && !s[s.length - 1].trim()) s.pop()
    neu.stichworte = s
  }
  if (teil.bibliothek !== undefined) {
    const b = Array.from({ length: Math.max(r.bibliothek?.length ?? 0, nr) }, (_, i) => r.bibliothek?.[i] ?? '')
    b[nr - 1] = teil.bibliothek ?? ''
    neu.bibliothek = b
  }
  return aendereReihe(plan, id, neu, jetzt)
}

/** Dateinamen natürlich geordnet: „2_…“ vor „10_…“, Groß/klein egal */
export function nachDateiname<T extends { name: string }>(liste: readonly T[]): T[] {
  return [...liste].sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true, sensitivity: 'base' }))
}

/**
 * Verknüpft Stunden der Bibliothek der Reihe nach mit den Stunden `ab`, `ab + 1`, … der Reihe. Reichen die Stunden
 * der Reihe nicht, bekommt sie so viele mehr (höchstens bis zur Grenze; was darüber hinausgeht, bleibt weg).
 */
export function verknuepfeStunden(plan: Jahresplan, reiheId: string, ab: number, ids: readonly string[], jetzt = new Date().toISOString()): Jahresplan {
  const r = plan.reihen.find((x) => x.id === reiheId)
  if (!r || !Number.isInteger(ab) || ab < 1 || ab > r.stunden + 1 || !ids.length) return plan
  const stunden = Math.min(GRENZEN_PLAN.stunden, Math.max(r.stunden, ab - 1 + ids.length))
  const b = Array.from({ length: Math.max(r.bibliothek?.length ?? 0, stunden) }, (_, i) => r.bibliothek?.[i] ?? '').slice(0, stunden)
  ids.forEach((id, i) => {
    if (ab - 1 + i < stunden) b[ab - 1 + i] = id
  })
  return aendereReihe(plan, reiheId, { stunden, bibliothek: b }, jetzt)
}

// ---------- Reihe einspielen (Datei mit einer Reihe, J5) ----------
export type ReiheDatei = { schema: typeof REIHE_DATEI_SCHEMA; version: 1; schuljahr: string; klasse: string; fach: string; reihe: Reihe; farbeAngegeben: boolean }

/** Prüft eine Datei `lehrraum/reihe-datei` (eine Reihe für eine Klasse und ein Schuljahr) */
export function pruefeReiheDatei(roh: unknown): ReiheDatei | null {
  if (!istObjekt(roh) || roh.schema !== REIHE_DATEI_SCHEMA || roh.version !== 1 || !istSchuljahr(roh.schuljahr)) return null
  const klasse = text(roh.klasse, 30)
  const reihe = pruefeReihe(roh.reihe)
  if (!klasse || !reihe) return null
  return { schema: REIHE_DATEI_SCHEMA, version: 1, schuljahr: roh.schuljahr, klasse, fach: text(roh.fach, 40), reihe, farbeAngegeben: istObjekt(roh.reihe) && istFarbe(roh.reihe.farbe) }
}

/**
 * Setzt eine eingespielte Reihe in den Plan: gleiche Kennung oder gleicher Titel ersetzt die bisherige Reihe an ihrer
 * Stelle (Kennung bleibt – eingefrorene Termine zeigen weiter auf sie; ohne Farbe in der Datei bleibt die Farbe),
 * sonst kommt sie ans Ende. Die übrigen Reihen bleiben unverändert.
 */
export function fuegeReiheEin(plan: Jahresplan, d: Pick<ReiheDatei, 'reihe' | 'farbeAngegeben'>, jetzt = new Date().toISOString()): { plan: Jahresplan; ersetzt: Reihe | null } {
  const i = plan.reihen.findIndex((r) => r.id === d.reihe.id || gleich(r.titel, d.reihe.titel))
  if (i < 0) {
    if (plan.reihen.length >= GRENZEN_PLAN.reihen) return { plan, ersetzt: null }
    const farbeFrei = d.farbeAngegeben ? d.reihe.farbe : STANDARD_FARBE
    return { plan: { ...plan, reihen: [...plan.reihen, { ...ohneHaken(d.reihe), farbe: farbeFrei }], geaendertAm: jetzt }, ersetzt: null }
  }
  const alt = plan.reihen[i]
  const reihen = [...plan.reihen]
  const erledigt = (alt.erledigt ?? []).slice(0, d.reihe.stunden) // abgehakte Stunden bleiben abgehakt
  reihen[i] = { ...ohneHaken(d.reihe), id: alt.id, farbe: d.farbeAngegeben ? d.reihe.farbe : alt.farbe, ...(erledigt.some(Boolean) ? { erledigt } : {}) }
  return { plan: { ...plan, reihen, geaendertAm: jetzt }, ersetzt: alt }
}

/** Schiebt eine Reihe um `um` Plätze (−1 früher, +1 später) */
export function verschiebeReihe(plan: Jahresplan, id: string, um: number, jetzt = new Date().toISOString()): Jahresplan {
  const i = plan.reihen.findIndex((r) => r.id === id)
  const j = i + um
  if (i < 0 || j < 0 || j >= plan.reihen.length) return plan
  const reihen = [...plan.reihen]
  const [r] = reihen.splice(i, 1)
  reihen.splice(j, 0, r)
  return { ...plan, reihen, geaendertAm: jetzt }
}
export function neueReihe(plan: Jahresplan, id: string, farbe = STANDARD_FARBE, jetzt = new Date().toISOString()): Jahresplan {
  if (plan.reihen.length >= GRENZEN_PLAN.reihen) return plan
  const r: Reihe = { id, titel: 'Neue Reihe', stunden: 4, farbe, kc: [], stichworte: [], quelle: 'eigen' }
  return { ...plan, reihen: [...plan.reihen, r], geaendertAm: jetzt }
}
/** Entfernt eine Reihe; eingefrorene Termine behalten ihren Eintrag (sie zählen dann nur als vergangen) */
export function entferneReihe(plan: Jahresplan, id: string, jetzt = new Date().toISOString()): Jahresplan {
  return { ...plan, reihen: plan.reihen.filter((r) => r.id !== id), geaendertAm: jetzt }
}
/** Notiz an einem Termin (leer = entfernen) */
export function notiere(plan: Jahresplan, datum: string, platz: number, notiz: string, jetzt = new Date().toISOString()): Jahresplan {
  const k = protokollSchluessel(datum, platz)
  const alt = plan.protokoll[k]
  const n = text(notiz, GRENZEN_PLAN.notiz)
  const protokoll = { ...plan.protokoll }
  const eingefroren = !!plan.eingefrorenBis && datum <= plan.eingefrorenBis
  const status = alt?.status ?? 'gehalten'
  const { notiz: _weg, ...ohne } = alt ?? { status }
  void _weg
  if (n) protokoll[k] = { ...ohne, status, notiz: n }
  else if (alt && (eingefroren || alt.status === 'ausgefallen')) protokoll[k] = ohne
  else delete protokoll[k]
  return { ...plan, protokoll, geaendertAm: jetzt }
}

// ---------- Kalenderwochen ----------
export type Woche = { montag: string; kw: number; ferien: string | null }
const plusTage = (datum: string, n: number) => {
  const [j, m, t] = datum.split('-').map(Number)
  return new Date(Date.UTC(j, m - 1, t + n)).toISOString().slice(0, 10)
}
/** Montag der Woche eines Datums */
export const montagVon = (datum: string) => plusTage(datum, -((wochentag(datum) + 6) % 7))
export { plusTage }
/** Alle Wochen des Schuljahrs; `ferien`: Titel, wenn die ganze Woche (Mo–Fr) unterrichtsfrei ist */
export function wochen(kalender: Kalender): Woche[] {
  const liste: Woche[] = []
  for (let m = montagVon(kalender.von), n = 0; m <= kalender.bis && n < 60; m = plusTage(m, 7), n++) {
    const tage = [0, 1, 2, 3, 4].map((i) => plusTage(m, i))
    const frei = tage.every((d) => istFrei(kalender, d))
    const f = kalender.ferien.find((x) => tage.some((d) => x.von <= d && d <= x.bis))
    liste.push({ montag: m, kw: isoWoche(m), ferien: frei ? (f?.titel ?? 'frei') : null })
  }
  return liste
}

export { istDatum }

// ---------- Abgleich zwischen Geräten (SPEC-zeitstrahl, Z3) ----------
// Je Plan eine Zeile `k-jahresplan-<Kennung>`, je Schuljahr `k-kalender-<JJJJ-JJ>` in `lr_tafeln` (verschlüsselt).
export const PLAN_PRAEFIX = 'k-jahresplan-'
export const KALENDER_PRAEFIX = 'k-kalender-'
/** Kennung auf dem Server; null, wenn die Kennung des Plans nicht zur Prüfung von `lr_tafeln` passt (bleibt hier) */
export const planKennung = (id: string): string | null => (/^[0-9a-z-]{1,51}$/.test(id) ? PLAN_PRAEFIX + id : null)
export const kalenderKennung = (schuljahr: string): string => KALENDER_PRAEFIX + schuljahr.replace('/', '-')
export const planIdAus = (kennung: string): string | null => {
  const id = kennung.startsWith(PLAN_PRAEFIX) ? kennung.slice(PLAN_PRAEFIX.length) : ''
  return planKennung(id) ? id : null
}
export const schuljahrAus = (kennung: string): string | null => {
  const m = /^k-kalender-(\d{4})-(\d{2})$/.exec(kennung)
  return m ? `${m[1]}/${m[2]}` : null
}

/** JSON mit sortierten Schlüsseln: gleicher Inhalt ⇔ gleicher Text, egal in welcher Reihenfolge die Felder stehen */
export const stabil = (x: unknown): string =>
  JSON.stringify(x, (_k, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)) ?? ''
const gleichJ = (a: unknown, b: unknown) => stabil(a) === stabil(b)
/** Drei-Wege-Wahl: hat nur eine Seite seit dem letzten Abgleich (`basis`) geändert, gilt deren Wert; sonst `sonst` */
function waehle<T>(basis: T | undefined, hier: T, dort: T, sonst: T, mitBasis: boolean): T {
  if (gleichJ(hier, dort)) return hier
  if (mitBasis && gleichJ(hier, basis)) return dort
  if (mitBasis && gleichJ(dort, basis)) return hier
  return sonst
}

/**
 * Führt zwei Stände desselben Plans zusammen: Felder und Reihen nach dem Drei-Wege-Vergleich mit dem zuletzt
 * abgeglichenen Stand (`basis`), das Protokoll je Termin; ist beides geändert, gilt die zuletzt geänderte Fassung.
 * Eingefroren ist bis zum späteren Tag. So überschreibt das tägliche Einfrieren auf einem Gerät nicht die Änderungen
 * eines anderen.
 */
export function fuehrePlaeneZusammen(basis: Jahresplan | null, hier: Jahresplan, dort: Jahresplan): Jahresplan {
  const neuer = hier.geaendertAm >= dort.geaendertAm ? hier : dort
  const mb = !!basis
  const feld = <K extends keyof Jahresplan>(k: K): Jahresplan[K] => waehle(basis?.[k], hier[k], dort[k], neuer[k], mb)
  const protokoll: Record<string, Protokolleintrag> = {}
  for (const k of new Set([...Object.keys(hier.protokoll), ...Object.keys(dort.protokoll)])) {
    const e = waehle(basis?.protokoll[k], hier.protokoll[k], dort.protokoll[k], neuer.protokoll[k] ?? hier.protokoll[k] ?? dort.protokoll[k], mb)
    if (e) protokoll[k] = e
  }
  const eingefrorenBis = [hier.eingefrorenBis, dort.eingefrorenBis].filter((x): x is string => !!x).sort().pop()
  // Reihen ohne Haken nach dem Drei-Wege-Vergleich, die Haken je Stunde für sich (abhaken hier, Stichwort dort)
  const geruest = (p: Jahresplan) => p.reihen.map(ohneHaken)
  const haken = (p: Jahresplan | null, id: string) => p?.reihen.find((x) => x.id === id)?.erledigt ?? []
  const reihen = waehle(basis ? geruest(basis) : undefined, geruest(hier), geruest(dort), geruest(neuer), mb).map((r) => {
    const n = Math.max(haken(hier, r.id).length, haken(dort, r.id).length)
    const erledigt = Array.from({ length: n }, (_, i) => waehle(haken(basis, r.id)[i] ?? '', haken(hier, r.id)[i] ?? '', haken(dort, r.id)[i] ?? '', haken(neuer, r.id)[i] ?? '', mb))
    return erledigt.some(Boolean) ? { ...r, erledigt } : r
  })
  const roh = {
    ...hier,
    klasseId: feld('klasseId'), fach: feld('fach'), jahrgang: feld('jahrgang'), niveau: feld('niveau'), beginn: feld('beginn'), ende: feld('ende'),
    reihen, sondertermine: feld('sondertermine'), protokoll,
    eingefrorenBis, geaendertAm: neuer.geaendertAm,
  }
  return pruefeJahresplan(JSON.parse(JSON.stringify(roh))) ?? neuer
}

/** Kalender haben keinen Zeitpunkt: nur hier geändert → hier, nur dort → dort, beides → hier (gerade eingespielt) */
export function fuehreKalenderZusammen(basis: Kalender | null, hier: Kalender, dort: Kalender): Kalender {
  return waehle(basis ?? undefined, hier, dort, hier, !!basis)
}

// ---------- Plan für eine neue Klasse übernehmen (Z7) ----------
/** Schuljahr für neue Pläne: das, dessen Kalender heute umfasst; sonst das nächste, sonst das letzte */
export function laufendesSchuljahr(kalender: readonly Kalender[], heute: string): string | null {
  const s = [...kalender].sort((a, b) => (a.von < b.von ? -1 : 1))
  return (s.find((k) => k.von <= heute && heute <= k.bis) ?? s.find((k) => k.von > heute) ?? s[s.length - 1])?.schuljahr ?? null
}
export type KlasseFuerVorlage = { id: string; bezeichnung: string; fach: string; jahrgang: string; archiviert: boolean }

/** Jahrgang einer Klasse: Feld „Jahrgang“, sonst aus der Bezeichnung („8b“ → „8“, „Q1“ → „12“, „Q2“ → „13“) */
export function jahrgangVon(k: Pick<KlasseFuerVorlage, 'bezeichnung' | 'jahrgang'>): string {
  const j = k.jahrgang.trim()
  if (j) return j
  const b = k.bezeichnung.trim()
  const q = /^q\s*([12])\b/i.exec(b)
  if (q) return String(10 + Number(q[1]) + 1)
  return /^(\d{1,2})(?!\d)/.exec(b)?.[1] ?? ''
}
const normFach = (f: string) => f.trim().toLocaleLowerCase('de')
/** „Bio“ passt zu „Biologie“ (mindestens drei Buchstaben gleich am Anfang) */
export const gleichesFach = (a: string, b: string) => {
  const x = normFach(a), y = normFach(b)
  return !!x && !!y && (x === y || (Math.min(x.length, y.length) >= 3 && (x.startsWith(y) || y.startsWith(x))))
}
export const gleicherJahrgang = (a: string, b: string) => {
  const teile = (s: string) => s.split(/[/,\-–\s]+/).filter(Boolean)
  const x = teile(a), y = teile(b)
  return x.length > 0 && y.length > 0 && x.some((t) => y.includes(t))
}
export const niveauAus = (bezeichnung: string): 'gA' | 'eA' | null => {
  const m = /\b(gA|eA)\b/i.exec(bezeichnung)
  return m ? (m[1].toLowerCase() === 'ga' ? 'gA' : 'eA') : null
}

/**
 * Pläne, die eine Klasse ohne Plan im Schuljahr `schuljahr` übernehmen könnte: gleiches Fach, gleicher Jahrgang
 * (und gleiches Niveau, wenn beide eins nennen), von einer anderen Klasse. Zuerst Parallelklassen dieses Schuljahrs,
 * dann frühere Jahre; innerhalb eines Jahres zuerst gleiches Niveau, dann zuletzt geändert. Leer, wenn die Klasse schon einen Plan hat.
 */
export function vorlagenFuer(klasse: KlasseFuerVorlage, plaene: readonly Jahresplan[], schuljahr: string): Jahresplan[] {
  if (klasse.archiviert || plaene.some((p) => p.klasseId === klasse.id && p.schuljahr === schuljahr)) return []
  const jahrgang = jahrgangVon(klasse)
  const niveau = niveauAus(klasse.bezeichnung)
  if (!jahrgang || !klasse.fach.trim()) return []
  return plaene
    .filter((p) => p.klasseId !== klasse.id && p.schuljahr <= schuljahr && p.reihen.length > 0)
    .filter((p) => gleichesFach(p.fach, klasse.fach) && gleicherJahrgang(p.jahrgang, jahrgang))
    .filter((p) => !niveau || !p.niveau || p.niveau === niveau)
    .sort((a, b) => {
      if (a.schuljahr !== b.schuljahr) return a.schuljahr < b.schuljahr ? 1 : -1
      const na = niveau && a.niveau === niveau ? 0 : 1, nb = niveau && b.niveau === niveau ? 0 : 1
      if (na !== nb) return na - nb
      return a.geaendertAm === b.geaendertAm ? 0 : a.geaendertAm < b.geaendertAm ? 1 : -1
    })
}

/**
 * Neuer Plan für `klasseId` im Schuljahr `schuljahr` aus einer Vorlage: Reihen mit Stunden, Stichworten, Stunden der
 * Bibliothek und KC; ohne Haken, Notizen, Ausfälle, Klausurtermine und Einfrieren. Aus einem anderen Schuljahr
 * entfallen alle Tage (frühester Beginn der Reihen, Beginn und Ende des Plans), weil sie dort nicht gelten.
 */
export function uebernehmeVorlage(vorlage: Jahresplan, klasseId: string, schuljahr: string, id: string, jetzt = new Date().toISOString()): Jahresplan {
  const gleichesJahr = vorlage.schuljahr === schuljahr
  const reihen = vorlage.reihen.map((r) => {
    const { erledigt: _e, ab, ...rest } = r
    return { ...rest, stichworte: [...r.stichworte], kc: [...r.kc], ...(r.bibliothek ? { bibliothek: [...r.bibliothek] } : {}), ...(gleichesJahr && ab ? { ab } : {}) }
  })
  const neu: Jahresplan = {
    schema: JAHRESPLAN_SCHEMA, version: 2, id, schuljahr, klasseId,
    fach: vorlage.fach, jahrgang: vorlage.jahrgang,
    ...(vorlage.niveau ? { niveau: vorlage.niveau } : {}),
    ...(gleichesJahr && vorlage.ende ? { ende: vorlage.ende } : {}),
    reihen, sondertermine: [], protokoll: {}, geaendertAm: jetzt,
  }
  return neu
}

/** Nicht archivierte Klassen ohne Plan im Schuljahr `schuljahr` */
export function klassenOhnePlan<K extends { id: string; archiviert: boolean }>(klassen: readonly K[], plaene: readonly Jahresplan[], schuljahr: string): K[] {
  return klassen.filter((k) => !k.archiviert && !plaene.some((p) => p.klasseId === k.id && p.schuljahr === schuljahr))
}

/**
 * Einen Plan ohne Reihen aus einer Vorlage füllen (Schulvorlage oder Plan einer anderen Klasse): Reihen, Fach, Jahrgang
 * und Niveau wie bei `uebernehmeVorlage`; Kennung, Klasse, Ausfälle, Notizen und Klausurtermine des Plans bleiben.
 * `beginn`: bei einer Schulvorlage mitten im Schuljahr heute (wie beim automatischen Anlegen). Hat der Plan schon
 * Reihen, bleibt er unverändert – nichts wird überschrieben.
 */
export function fuelleLeerenPlan(plan: Jahresplan, vorlage: Jahresplan, beginn: string | null, jetzt = new Date().toISOString()): Jahresplan {
  if (plan.reihen.length > 0 || vorlage.reihen.length === 0) return plan
  const q = uebernehmeVorlage(vorlage, plan.klasseId, plan.schuljahr, plan.id, jetzt)
  const { niveau: _n, ...ohneNiveau } = plan
  return {
    ...ohneNiveau,
    fach: q.fach, jahrgang: q.jahrgang,
    ...(q.niveau ? { niveau: q.niveau } : {}),
    ...(!plan.ende && q.ende ? { ende: q.ende } : {}),
    ...(!plan.beginn && beginn ? { beginn } : {}),
    reihen: q.reihen, geaendertAm: jetzt,
  }
}

/** Leerer Plan für eine Klasse (Reihen legt die Lehrkraft selbst an); Fach und Jahrgang aus der Klasse */
export function leererPlan(klasse: KlasseFuerVorlage, schuljahr: string, id: string, jetzt = new Date().toISOString()): Jahresplan {
  const niveau = niveauAus(klasse.bezeichnung)
  return {
    schema: JAHRESPLAN_SCHEMA, version: 2, id, schuljahr, klasseId: klasse.id,
    fach: klasse.fach.trim().slice(0, 40), jahrgang: jahrgangVon(klasse).slice(0, 10),
    ...(niveau ? { niveau } : {}),
    reihen: [], sondertermine: [], protokoll: {}, geaendertAm: jetzt,
  }
}
