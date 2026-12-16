// Zeitstrahl der Jahresplanung an der Tafel (SPEC-zeitstrahl, Etappe Z1): reine Logik ohne React.
// Aus den verteilten Terminen eines Plans wird eine Zeile von links nach rechts: je Doppelstunde ein Kästchen,
// Ferien als Lücke, Monatsnamen beim ersten Termin eines Monats, Reihen als zusammenhängende Abschnitte.
import type { Jahresplan, Kalender, Zuteilung } from './jahresplan.ts'

const zwei = (n: number) => String(n).padStart(2, '0')
/** Heute als JJJJ-MM-TT (Ortszeit) */
export const heuteISO = (d = new Date()) => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`

const MONATE = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
export const monatName = (datum: string) => MONATE[Number(datum.slice(5, 7)) - 1] ?? ''

export type Strahlteil =
  | { art: 'termin'; z: Zuteilung; monat?: string }
  | { art: 'ferien'; titel: string; von: string; bis: string }

/**
 * Teile des Zeitstrahls in zeitlicher Folge. Ferien erscheinen nur zwischen zwei Terminen (davor und danach gibt es
 * nichts zu trennen); ein Monatsname steht am ersten Termin eines Monats.
 */
export function strahl(kalender: Kalender, zuteilung: readonly Zuteilung[]): Strahlteil[] {
  const teile: Strahlteil[] = []
  let vorher: string | null = null
  const ferien = [...kalender.ferien].sort((a, b) => (a.von < b.von ? -1 : 1))
  for (const z of zuteilung) {
    const d = z.termin.datum
    if (vorher !== null) {
      for (const f of ferien) if (f.von > vorher && f.von <= d) teile.push({ art: 'ferien', titel: f.titel, von: f.von, bis: f.bis })
    }
    const neuerMonat = vorher === null || vorher.slice(0, 7) !== d.slice(0, 7)
    teile.push({ art: 'termin', z, ...(neuerMonat ? { monat: monatName(d) } : {}) })
    vorher = d
  }
  return teile
}

/**
 * „Du bist hier“: Index des heutigen bzw. nächsten Termins, der zählt (nicht ausgefallen, keine Klausur);
 * gibt es keinen mehr, der letzte Termin überhaupt; ohne Termine -1.
 */
export function hierIndex(teile: readonly Strahlteil[], heute: string): number {
  let letzter = -1
  for (let i = 0; i < teile.length; i++) {
    const t = teile[i]
    if (t.art !== 'termin') continue
    letzter = i
    if (t.z.termin.datum >= heute && t.z.termin.status === 'gehalten') return i
  }
  return letzter
}

/** `leer`: vergangene Termine, an denen nichts abgehakt wurde (statt „Reserve“) */
export type Abschnitt = { reiheId: string | null; von: number; bis: number; leer?: true }

/** Zusammenhängende Kästchen derselben Reihe (Ferien und Ausfälle unterbrechen nicht), für die Titel über dem Strahl */
export function abschnitte(teile: readonly Strahlteil[]): Abschnitt[] {
  const erg: Abschnitt[] = []
  for (let i = 0; i < teile.length; i++) {
    const t = teile[i]
    if (t.art !== 'termin' || t.z.termin.status !== 'gehalten') continue
    const id = t.z.reiheId
    const leer = !id && !!t.z.vergangen
    const letzter = erg[erg.length - 1]
    if (letzter && letzter.reiheId === id && !!letzter.leer === leer) letzter.bis = i
    else erg.push({ reiheId: id, von: i, bis: i, ...(leer ? { leer: true as const } : {}) })
  }
  return erg
}

/** Der Plan einer Klasse für heute: der, dessen Kalender heute umfasst; sonst der nächste künftige, sonst der letzte */
export function planFuer<T extends { plan: Jahresplan; kalender: Kalender }>(kandidaten: readonly T[], heute: string): T | null {
  const sortiert = [...kandidaten].sort((a, b) => (a.kalender.von < b.kalender.von ? -1 : 1))
  return (
    sortiert.find((k) => k.kalender.von <= heute && heute <= k.kalender.bis) ??
    sortiert.find((k) => k.kalender.von > heute) ??
    sortiert[sortiert.length - 1] ??
    null
  )
}

/** Text „Ernährung · Stunde 3/4 · Enzyme“ (abgehakt mit „· abgehakt“; ohne Notiz – die steht am Beamer nur nach einem Tipp) */
export function beschriftung(plan: Jahresplan, z: Zuteilung): string {
  if (z.termin.status === 'klausur') return z.termin.sonder ? `Klausur – ${z.termin.sonder}` : 'Klausur'
  if (z.termin.status === 'ausgefallen') return z.termin.sonder ? `fällt aus – ${z.termin.sonder}` : 'fällt aus'
  const r = z.reiheId ? plan.reihen.find((x) => x.id === z.reiheId) : undefined
  if (!r) return z.vergangen ? 'nichts abgehakt' : 'Reserve'
  return `${r.titel} · Stunde ${z.nr}/${z.von}${z.stichwort ? ` · ${z.stichwort}` : ''}${z.erledigt ? ' · abgehakt' : ''}`
}
