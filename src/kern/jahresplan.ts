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
  quelle: Quelle
}
export type Sonderart = 'klausur' | 'ausfall' | 'sonstiges'
export type Sondertermin = { datum: string; titel: string; art: Sonderart }
/** `verlaengert`: an diesem Termin „Nicht fertig“ – die Stunde `nr` der Reihe wird beim nächsten Termin fortgesetzt (Z2) */
export type Protokolleintrag = { status: 'gehalten' | 'ausgefallen'; reiheId?: string; notiz?: string; verlaengert?: { reiheId: string; nr: number } }

export type Jahresplan = {
  schema: typeof JAHRESPLAN_SCHEMA
  version: 1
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

function pruefeReihe(roh: unknown): Reihe | null {
  if (!istObjekt(roh) || !istId(roh.id)) return null
  const titel = text(roh.titel, GRENZEN_PLAN.titel)
  const stunden = typeof roh.stunden === 'number' && Number.isInteger(roh.stunden) ? roh.stunden : NaN
  if (!titel || !(stunden >= 1 && stunden <= GRENZEN_PLAN.stunden)) return null
  const kc = (Array.isArray(roh.kc) ? roh.kc : []).map((k) => text(k, GRENZEN_PLAN.kc)).filter(Boolean).slice(0, GRENZEN_PLAN.kcJeReihe)
  const stichworte = (Array.isArray(roh.stichworte) ? roh.stichworte : []).map((s) => text(s, GRENZEN_PLAN.stichwort)).slice(0, Math.min(stunden, GRENZEN_PLAN.stichworte))
  const bib = (Array.isArray(roh.bibliothek) ? roh.bibliothek : []).map((b) => (istBibId(b) ? b : '')).slice(0, Math.min(stunden, GRENZEN_PLAN.stichworte))
  while (bib.length && !bib[bib.length - 1]) bib.pop()
  return {
    id: roh.id, titel, stunden,
    farbe: istFarbe(roh.farbe) ? roh.farbe.toLowerCase() : STANDARD_FARBE,
    kc: [...new Set(kc)],
    ...(istDatum(roh.ab) ? { ab: roh.ab } : {}),
    stichworte,
    ...(bib.length ? { bibliothek: bib } : {}),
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
  if (!istObjekt(roh) || roh.schema !== JAHRESPLAN_SCHEMA || roh.version !== 1 || !istId(roh.klasseId)) return null
  const kern = pruefeKern(roh)
  if (!kern) return null
  const protokoll: Record<string, Protokolleintrag> = {}
  if (istObjekt(roh.protokoll)) {
    for (const [k, v] of Object.entries(roh.protokoll)) {
      if (Object.keys(protokoll).length >= GRENZEN_PLAN.protokoll) break
      if (!ausSchluessel(k) || !istObjekt(v) || (v.status !== 'gehalten' && v.status !== 'ausgefallen')) continue
      const notiz = text(v.notiz, GRENZEN_PLAN.notiz)
      const vl = istObjekt(v.verlaengert) && istId(v.verlaengert.reiheId) && Number.isInteger(v.verlaengert.nr) && (v.verlaengert.nr as number) >= 1
        ? { verlaengert: { reiheId: v.verlaengert.reiheId, nr: v.verlaengert.nr as number } }
        : {}
      protokoll[k] = { status: v.status, ...(istId(v.reiheId) ? { reiheId: v.reiheId } : {}), ...(notiz ? { notiz } : {}), ...vl }
    }
  }
  return {
    schema: JAHRESPLAN_SCHEMA, version: 1, ...kern, klasseId: roh.klasseId, protokoll,
    ...(istDatum(roh.eingefrorenBis) ? { eingefrorenBis: roh.eingefrorenBis } : {}),
    geaendertAm: typeof roh.geaendertAm === 'string' ? roh.geaendertAm : new Date().toISOString(),
  }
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
    plaene.push({ schema: JAHRESPLAN_SCHEMA, version: 1, ...kern, klasse, ...(istId(p.klasseId) ? { klasseId: p.klasseId } : {}) })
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
export type Termin = { datum: string; platz: number; status: Terminstatus; eingefroren: boolean; notiz?: string; reiheId?: string; sonder?: string; verlaengert?: boolean }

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
      liste.push({ datum: s.datum, platz: s.platz, status: e.status, eingefroren: true, ...(e.notiz ? { notiz: e.notiz } : {}), ...(e.reiheId ? { reiheId: e.reiheId } : {}) })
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
      liste.push({ datum: d, platz, status, eingefroren: false, ...(e?.notiz ? { notiz: e.notiz } : {}), ...(s ? { sonder: s.titel } : {}), ...(e?.verlaengert ? { verlaengert: true } : {}) })
    }
  }
  return liste.sort((a, b) => (a.datum === b.datum ? a.platz - b.platz : a.datum < b.datum ? -1 : 1))
}

// ---------- Verteilen ----------
export type Zuteilung = { termin: Termin; reiheId: string | null; nr: number; von: number; stichwort?: string; bibliothek?: string }

/**
 * Verteilt die Reihen der Reihe nach auf die Termine, die zählen. Eingefrorene Termine behalten ihre Reihe und
 * zählen dort; die restlichen Stunden jeder Reihe gehen auf die übrigen Termine (Nachrücken). Eine Reihe mit `ab`
 * beginnt nicht vorher – Termine davor bleiben frei (Puffer). Was nach allen Reihen übrig ist, ist Reserve
 * (`reiheId: null`).
 */
export function verteile(plan: Jahresplan, liste: readonly Termin[]): Zuteilung[] {
  const reihen = new Map(plan.reihen.map((r) => [r.id, r]))
  const erg: Zuteilung[] = []
  // laufende Nummer je Reihe; eingefrorene Termine liegen alle vor den übrigen und sind daher zuerst gezählt
  const seit = new Map<string, number>()
  const rest = (r: Reihe) => r.stunden - (seit.get(r.id) ?? 0)
  let i = 0
  for (const t of liste) {
    if (t.status !== 'gehalten') { erg.push({ termin: t, reiheId: null, nr: 0, von: 0 }); continue }
    let reihe: Reihe | undefined
    if (t.eingefroren) reihe = t.reiheId ? reihen.get(t.reiheId) : undefined
    else {
      while (i < plan.reihen.length && rest(plan.reihen[i]) <= 0) i++
      const kandidat = plan.reihen[i]
      if (kandidat && !(kandidat.ab && t.datum < kandidat.ab)) reihe = kandidat
    }
    if (!reihe) { erg.push({ termin: t, reiheId: null, nr: 0, von: 0 }); continue }
    const nr = (seit.get(reihe.id) ?? 0) + 1
    seit.set(reihe.id, nr)
    const stichwort = reihe.stichworte[nr - 1]
    const bib = reihe.bibliothek?.[nr - 1]
    erg.push({ termin: t, reiheId: reihe.id, nr, von: reihe.stunden, ...(stichwort ? { stichwort } : {}), ...(bib ? { bibliothek: bib } : {}) })
  }
  return erg
}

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
    protokoll[k] = { status: t.status, ...(z.reiheId ? { reiheId: z.reiheId } : {}), ...(alt?.notiz ? { notiz: alt.notiz } : {}) }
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
  else if (eingefroren || alt?.notiz || alt?.verlaengert) protokoll[k] = { ...(alt ?? {}), status: 'gehalten' }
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
  const untergebracht = new Map<string, number>()
  for (const z of zaehlt) if (z.reiheId) untergebracht.set(z.reiheId, (untergebracht.get(z.reiheId) ?? 0) + 1)
  return {
    naechster: zaehlt.find((z) => z.termin.datum >= heute) ?? null,
    verfuegbar: zaehlt.length,
    geplant,
    reserve: zaehlt.length - geplant,
    passtNicht: plan.reihen.filter((r) => (untergebracht.get(r.id) ?? 0) < r.stunden).map((r) => r.id),
  }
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
export type ReihenTeil = Partial<Pick<Reihe, 'titel' | 'stunden' | 'farbe' | 'kc' | 'ab' | 'stichworte' | 'bibliothek'>>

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

// ---------- „Nicht fertig“ (SPEC-zeitstrahl, Z2) ----------
const fortsetzung = (s: string) => (s ? text(`${s.replace(/ \(Fortsetzung\)$/, '')} (Fortsetzung)`, GRENZEN_PLAN.stichwort) : '')
/** Fügt `wert` hinter Stelle `nr` (ab 1) ein; die Liste wird bis dahin mit '' aufgefüllt */
function einschieben(liste: readonly string[], nr: number, wert: string): string[] {
  const l = Array.from({ length: Math.max(liste.length, nr) }, (_, i) => liste[i] ?? '')
  l.splice(nr, 0, wert)
  return l
}

/**
 * „Nicht fertig“ am Termin `datum`/`platz`, an dem Stunde `nr` der Reihe `reiheId` lief: Die Reihe bekommt eine
 * Stunde mehr, hinter Stunde `nr` wird eine Fortsetzung eingeschoben (gleiches Stichwort mit „(Fortsetzung)“,
 * gleiche Bibliotheksstunde). Alles Folgende rückt nach. Nur für Termine, die noch nicht eingefroren sind.
 */
export function verlaengere(plan: Jahresplan, datum: string, platz: number, reiheId: string, nr: number, jetzt = new Date().toISOString()): Jahresplan {
  const k = protokollSchluessel(datum, platz)
  const alt = plan.protokoll[k]
  const r = plan.reihen.find((x) => x.id === reiheId)
  if (!r || alt?.verlaengert || alt?.status === 'ausgefallen' || r.stunden >= GRENZEN_PLAN.stunden || !Number.isInteger(nr) || nr < 1 || nr > r.stunden) return plan
  if (plan.eingefrorenBis && datum <= plan.eingefrorenBis) return plan
  const teil: ReihenTeil = { stunden: r.stunden + 1, stichworte: einschieben(r.stichworte, nr, fortsetzung(r.stichworte[nr - 1] ?? '')) }
  if (r.bibliothek?.length) teil.bibliothek = einschieben(r.bibliothek, nr, r.bibliothek[nr - 1] ?? '')
  const neu = aendereReihe(plan, reiheId, teil, jetzt)
  return { ...neu, protokoll: { ...neu.protokoll, [k]: { ...(alt ?? {}), status: 'gehalten', verlaengert: { reiheId, nr } } } }
}

/** „Doch fertig“: nimmt `verlaengere` am selben Termin zurück (solange er nicht eingefroren ist) */
export function nimmVerlaengerungZurueck(plan: Jahresplan, datum: string, platz: number, jetzt = new Date().toISOString()): Jahresplan {
  const k = protokollSchluessel(datum, platz)
  const alt = plan.protokoll[k]
  if (!alt?.verlaengert || (plan.eingefrorenBis && datum <= plan.eingefrorenBis)) return plan
  const { reiheId, nr } = alt.verlaengert
  const r = plan.reihen.find((x) => x.id === reiheId)
  let neu = plan
  if (r && r.stunden > 1 && nr < r.stunden) {
    const weg = (l: readonly string[]) => l.filter((_, i) => i !== nr)
    const teil: ReihenTeil = { stunden: r.stunden - 1, stichworte: weg(r.stichworte) }
    if (r.bibliothek) teil.bibliothek = weg(r.bibliothek)
    neu = aendereReihe(plan, reiheId, teil, jetzt)
  }
  const { verlaengert: _weg, ...ohne } = alt
  void _weg
  const protokoll = { ...neu.protokoll }
  if (ohne.notiz || ohne.status === 'ausgefallen') protokoll[k] = ohne
  else delete protokoll[k]
  return { ...neu, protokoll, geaendertAm: jetzt }
}

// ---------- „Wir sind bei …“ (SPEC-zeitstrahl, Z4) ----------
/**
 * Termin, an dem sich der Stand setzen lässt: der erste gehaltene, noch nicht eingefrorene Termin, vor dem nur
 * Eingefrorenes liegt (sonst ließen sich die Stunden davor nicht zuordnen). -1, wenn es keinen gibt.
 */
export function standIndex(zuteilung: readonly Zuteilung[]): number {
  for (let i = 0; i < zuteilung.length; i++) {
    const t = zuteilung[i].termin
    if (t.eingefroren) continue
    if (t.status !== 'gehalten') continue
    return zuteilung.slice(0, i).some((z) => z.termin.status === 'gehalten' && !z.termin.eingefroren) ? -1 : i
  }
  return -1
}

export type Standoption = { reiheId: string; titel: string; bis: number }

type Standlage = { t: Zuteilung; ix: number; vorher: Zuteilung[]; zahl: (id: string) => number }
function standLage(plan: Jahresplan, zuteilung: readonly Zuteilung[], index: number): Standlage | null {
  if (index < 0 || index !== standIndex(zuteilung)) return null
  const t = zuteilung[index]
  const ix = t.reiheId ? plan.reihen.findIndex((r) => r.id === t.reiheId) : plan.reihen.length
  if (ix < 0) return null
  const vorher = zuteilung.slice(0, index).filter((z) => z.termin.status === 'gehalten' && z.reiheId)
  return { t, ix, vorher, zahl: (id) => vorher.filter((z) => z.reiheId === id).length }
}

/**
 * Welche Reihe und Stunde man am Termin `index` wählen kann: die laufende Reihe und alle davor (man ist
 * hinterher), die laufende auch weiter vorn, und die nächste Reihe (man ist voraus), solange von der laufenden
 * mindestens eine Stunde bleibt. `bis` = höchste wählbare Stunde.
 */
export function standOptionen(plan: Jahresplan, zuteilung: readonly Zuteilung[], index: number): Standoption[] {
  const l = standLage(plan, zuteilung, index)
  if (!l) return []
  const erg: Standoption[] = []
  let summe = 0 // Stunden der Reihen ab hier bis zur laufenden, die schon gehalten sind
  if (l.ix < plan.reihen.length) summe = l.zahl(plan.reihen[l.ix].id)
  for (let j = Math.min(l.ix, plan.reihen.length - 1); j >= 0; j--) {
    const r = plan.reihen[j]
    if (j < l.ix) summe += l.zahl(r.id)
    const bis = j === l.ix ? r.stunden : Math.min(r.stunden, summe + 1)
    erg.unshift({ reiheId: r.id, titel: r.titel, bis })
  }
  const naechste = plan.reihen[l.ix + 1]
  const gehalten = l.t.reiheId ? l.t.nr - 1 : 0
  if (l.t.reiheId && naechste && gehalten >= 1 && !(naechste.ab && l.t.termin.datum < naechste.ab)) {
    erg.push({ reiheId: naechste.id, titel: naechste.titel, bis: Math.min(naechste.stunden, gehalten) })
  }
  return erg
}

/**
 * „Wir sind bei Stunde `nr` der Reihe `reiheId`“ am Termin `index`. Hinterher: die gehaltenen Stunden der Reihen
 * danach zählen zu dieser Reihe, sie bekommt so viele Stunden mehr (Platzhalter für die schon gehaltenen).
 * Voraus in derselben Reihe: übersprungene Stunden fallen weg. Voraus in die nächste Reihe: die letzten gehaltenen
 * Stunden zählen zu ihr, die laufende endet mit dem, was gehalten ist. Danach rückt alles nach. Unmöglich → derselbe Plan.
 */
export function setzeStand(plan: Jahresplan, zuteilung: readonly Zuteilung[], index: number, reiheId: string, nr: number, jetzt = new Date().toISOString()): Jahresplan {
  const l = standLage(plan, zuteilung, index)
  const opt = standOptionen(plan, zuteilung, index).find((o) => o.reiheId === reiheId)
  if (!l || !opt || !Number.isInteger(nr) || nr < 1 || nr > opt.bis) return plan
  if (l.t.reiheId === reiheId && l.t.nr === nr) return plan
  const ir = plan.reihen.findIndex((r) => r.id === reiheId)
  const r = plan.reihen[ir]
  const protokoll = { ...plan.protokoll }
  const umhaengen = (zs: readonly Zuteilung[], ziel: string) => {
    for (const z of zs) {
      const k = protokollSchluessel(z.termin.datum, z.termin.platz)
      if (protokoll[k]) protokoll[k] = { ...protokoll[k], reiheId: ziel }
    }
  }
  let neu: Jahresplan
  if (ir === l.ix + 1) {
    // voraus in die nächste Reihe: die letzten nr−1 Stunden der laufenden gehören schon zu ihr
    const x = plan.reihen[l.ix]
    const ihre = l.vorher.filter((z) => z.reiheId === x.id)
    umhaengen(ihre.slice(ihre.length - (nr - 1)), r.id)
    const bleibt = ihre.length - (nr - 1)
    const teil: ReihenTeil = { stunden: bleibt, stichworte: x.stichworte.slice(0, bleibt) }
    if (x.bibliothek) teil.bibliothek = x.bibliothek.slice(0, bleibt)
    neu = aendereReihe(plan, x.id, teil, jetzt)
  } else {
    // hinterher (oder voraus in derselben Reihe): alles Gehaltene von hier bis zur laufenden Reihe zählt zu r
    const spaeter = new Set(plan.reihen.slice(ir + 1, l.ix + 1).map((x) => x.id))
    umhaengen(l.vorher.filter((z) => spaeter.has(z.reiheId!)), r.id)
    const gehalten = l.vorher.filter((z) => z.reiheId === r.id || spaeter.has(z.reiheId!)).length
    const d = gehalten - (nr - 1)
    const voll = (liste: readonly string[]) => Array.from({ length: Math.max(liste.length, nr - 1) }, (_, i) => liste[i] ?? '')
    if (r.stunden + d > GRENZEN_PLAN.stunden) return plan
    let teil: ReihenTeil
    if (d >= 0) {
      const platz = Array.from({ length: d }, () => fortsetzung(r.stichworte[nr - 2] ?? ''))
      const s = voll(r.stichworte)
      s.splice(nr - 1, 0, ...platz)
      teil = { stunden: r.stunden + d, stichworte: s }
      if (r.bibliothek?.length) {
        const b = voll(r.bibliothek)
        b.splice(nr - 1, 0, ...platz.map(() => ''))
        teil.bibliothek = b
      }
    } else {
      const weg = (liste: readonly string[]) => liste.filter((_, i) => i < gehalten || i >= nr - 1)
      teil = { stunden: r.stunden + d, stichworte: weg(r.stichworte) }
      if (r.bibliothek) teil.bibliothek = weg(r.bibliothek)
    }
    neu = aendereReihe(plan, r.id, teil, jetzt)
  }
  return { ...neu, protokoll, geaendertAm: jetzt }
}

// ---------- Stunden aus Dateien (SPEC-zeitstrahl, Z5) ----------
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
    return { plan: { ...plan, reihen: [...plan.reihen, { ...d.reihe, farbe: farbeFrei }], geaendertAm: jetzt }, ersetzt: null }
  }
  const alt = plan.reihen[i]
  const reihen = [...plan.reihen]
  reihen[i] = { ...d.reihe, id: alt.id, farbe: d.farbeAngegeben ? d.reihe.farbe : alt.farbe }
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
  else if (alt && (eingefroren || alt.status === 'ausgefallen' || alt.verlaengert)) protokoll[k] = ohne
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
  const roh = {
    ...hier,
    klasseId: feld('klasseId'), fach: feld('fach'), jahrgang: feld('jahrgang'), niveau: feld('niveau'), beginn: feld('beginn'), ende: feld('ende'),
    reihen: feld('reihen'), sondertermine: feld('sondertermine'), protokoll,
    eingefrorenBis, geaendertAm: neuer.geaendertAm,
  }
  return pruefeJahresplan(JSON.parse(JSON.stringify(roh))) ?? neuer
}

/** Kalender haben keinen Zeitpunkt: nur hier geändert → hier, nur dort → dort, beides → hier (gerade eingespielt) */
export function fuehreKalenderZusammen(basis: Kalender | null, hier: Kalender, dort: Kalender): Kalender {
  return waehle(basis ?? undefined, hier, dort, hier, !!basis)
}
