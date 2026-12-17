import { describe, expect, it } from 'vitest'
import { neueSeite, type Bild, type Strich } from '../kern/modell.ts'
import {
  MAX_GRUPPEN, MAX_SEITEN_JE_GRUPPE, mitAnzahl, nachGruppen, neuAufteilen, umbenennen, bereinigeGruppenSeiten, darfGruppeWaehlen, seitenFuerSchueler, dateienVonVerteilen, gleichmaessigAufteilen, gruppeVonPlatz,
  neueGruppen, neueVerteilung, platzZuteilen, pruefeVerteilen, seiteUmschalten, seitenDerGruppe, startSeitenDerGruppe,
  zufaelligZuteilen, type Gruppe, type Verteilen, fuerAlle, istFuerAlle, seitenBereich, ALLE_ID,
} from '../kern/verteilen.ts'
import {
  SITZUNG_VERSION, SITZUNG_VERSION_GRUPPEN, neueSitzungsdaten, neuerSitzungsSchluessel, oeffneAbgabe, oeffneSitzung,
  pruefeSchuelerSeite, pruefeSitzungsdaten, sitzungsSchluessel, verschluesseleAbgabe, verschluesseleGruppenAbgabe, verschluesseleSitzung,
} from '../kern/sitzung.ts'

const strich = (id: string): Strich => ({ art: 'strich', id, werkzeug: 'stift', farbe: '#0b1f4d', staerke: 6, druckEcht: false, punkte: [[0, 0, 0.5], [50, 10, 0.5]] })
const bild = (id: string, dateiId: string): Bild => ({ art: 'bild', id, dateiId, x: 0, y: 0, b: 100, h: 80 })
/** Zehn Seiten wie aus einem PDF (jede mit einem Strich) */
const seiten = Array.from({ length: 10 }, (_, i) => ({ ...neueSeite([strich(`s${i}`)]), id: `p${i + 1}` }))
const ids = seiten.map((s) => s.id)
const schueler = [
  { id: 'bea1', vorname: 'Bea', nachname: 'Zander' },
  { id: 'ant1', vorname: 'Anton', nachname: 'Adler' },
  { id: 'cem1', vorname: 'Cem', nachname: 'Berg' },
  { id: 'dia1', vorname: 'Dia', nachname: 'Kern' },
]

describe('Seiten aufteilen', () => {
  it('teilt der Reihe nach gleichmäßig auf', () => {
    expect(gleichmaessigAufteilen(ids, 5)).toEqual([['p1', 'p2'], ['p3', 'p4'], ['p5', 'p6'], ['p7', 'p8'], ['p9', 'p10']])
    expect(gleichmaessigAufteilen(ids, 4).map((t) => t.length)).toEqual([3, 3, 2, 2])
    expect(gleichmaessigAufteilen(ids, 4).flat()).toEqual(ids)
  })

  it('gibt bei weniger Seiten als Gruppen die Seiten reihum', () => {
    expect(gleichmaessigAufteilen(['a', 'b'], 4)).toEqual([['a'], ['b'], ['a'], ['b']])
    expect(gleichmaessigAufteilen([], 3)).toEqual([[], [], []])
    expect(gleichmaessigAufteilen(ids, 0)).toEqual([])
  })

  it('legt 2 bis 12 Gruppen mit Namen an', () => {
    const g = neueGruppen(5, ids)
    expect(g.map((x) => x.name)).toEqual(['Gruppe 1', 'Gruppe 2', 'Gruppe 3', 'Gruppe 4', 'Gruppe 5'])
    expect(g[1].seiten).toEqual(['p3', 'p4'])
    expect(neueGruppen(1, ids)).toHaveLength(2)
    expect(neueGruppen(99, ids)).toHaveLength(MAX_GRUPPEN)
  })

  it('schaltet Seiten an und aus, höchstens 10 je Gruppe', () => {
    let g = neueGruppen(2, ['p1'])
    g = seiteUmschalten(g, 'g1', 'p5')
    expect(g[0].seiten).toEqual(['p1', 'p5'])
    g = seiteUmschalten(g, 'g1', 'p1')
    expect(g[0].seiten).toEqual(['p5'])
    expect(g[1].seiten).toEqual(['p1'])
    for (let i = 0; i < 20; i++) g = seiteUmschalten(g, 'g2', `x${i}`)
    expect(g[1].seiten).toHaveLength(MAX_SEITEN_JE_GRUPPE)
  })
})

describe('Gruppen bearbeiten', () => {
  it('ändert die Zahl: vorhandene bleiben, neue kommen leer dazu, 2 bis 12', () => {
    let g = platzZuteilen(umbenennen(neueGruppen(3, ids), 'g2', 'Rot'), 'x', 'g2')
    g = mitAnzahl(g, 2)
    expect(g.map((x) => x.id)).toEqual(['g1', 'g2'])
    expect(g[1]).toMatchObject({ name: 'Rot', plaetze: ['x'] })
    g = mitAnzahl(g, 4)
    expect(g.map((x) => [x.id, x.name, x.seiten.length])).toEqual([['g1', 'Gruppe 1', 4], ['g2', 'Rot', 3], ['g3', 'Gruppe 3', 0], ['g4', 'Gruppe 4', 0]])
    expect(mitAnzahl(g, 1)).toHaveLength(2)
    expect(mitAnzahl(g, 50)).toHaveLength(MAX_GRUPPEN)
  })

  it('teilt neu auf und behält Namen und Plätze', () => {
    const g = neuAufteilen(platzZuteilen(umbenennen(mitAnzahl(neueGruppen(2, []), 2), 'g1', 'Blau'), 'x', 'g1'), ids)
    expect(g[0]).toMatchObject({ name: 'Blau', plaetze: ['x'], seiten: ['p1', 'p2', 'p3', 'p4', 'p5'] })
    expect(umbenennen(g, 'g1', 'x'.repeat(99))[0].name).toHaveLength(40)
  })
})

describe('Zuteilen', () => {
  it('setzt einen Platz in genau eine Gruppe', () => {
    let g = neueGruppen(3, ids)
    g = platzZuteilen(g, 'a', 'g1')
    g = platzZuteilen(g, 'a', 'g3')
    expect(g.map((x) => x.plaetze)).toEqual([[], [], ['a']])
    g = platzZuteilen(g, 'a', null)
    expect(g.flatMap((x) => x.plaetze)).toEqual([])
  })

  it('verteilt zufällig auf alle Gruppen, gleich groß bis auf eins', () => {
    const plaetze = ['a', 'b', 'c', 'd', 'e', 'f', 'g']
    const g = zufaelligZuteilen(neueGruppen(3, ids), plaetze, () => 0)
    expect(g.map((x) => x.plaetze.length).sort()).toEqual([2, 2, 3])
    expect(g.flatMap((x) => x.plaetze).sort()).toEqual(plaetze)
  })
})

describe('Prüfen', () => {
  const v = (gruppen: Gruppe[], zuteilung: 'lehrkraft' | 'selbst' = 'lehrkraft'): Verteilen | null => pruefeVerteilen({ zuteilung, seiten, gruppen }, pruefeSchuelerSeite)

  it('behält Gruppen mit Seiten und nur die benutzten Seiten', () => {
    const r = v([{ id: 'g1', name: '  Rot ', seiten: ['p1', 'p2'], plaetze: [] }, { id: 'g2', name: '', seiten: ['p2', 'p9'], plaetze: [] }, { id: 'g3', name: 'leer', seiten: [], plaetze: [] }])!
    expect(r.gruppen.map((g) => [g.id, g.name])).toEqual([['g1', 'Rot'], ['g2', 'Gruppe 2']])
    expect(r.seiten.map((s) => s.id)).toEqual(['p1', 'p2', 'p9'])
  })

  it('verwirft fremde Seiten, doppelte Kennungen und Doppel-Zuteilungen', () => {
    const r = v([
      { id: 'g1', name: 'A', seiten: ['p1', 'p1', 'gibtsnicht'], plaetze: ['x', 'y'] },
      { id: 'g1', name: 'doppelt', seiten: ['p3'], plaetze: [] },
      { id: 'g2', name: 'B', seiten: ['p3'], plaetze: ['y', 'z', 'ung ültig'] },
    ])!
    expect(r.gruppen).toEqual([
      { id: 'g1', name: 'A', seiten: ['p1'], plaetze: ['x', 'y'] },
      { id: 'g2', name: 'B', seiten: ['p3'], plaetze: ['z'] },
    ])
  })

  it('ohne Zuteilung der Lehrkraft gibt es keine Plätze', () => {
    expect(v([{ id: 'g1', name: 'A', seiten: ['p1'], plaetze: ['x'] }], 'selbst')!.gruppen[0].plaetze).toEqual([])
  })

  it('weist Unbrauchbares ab', () => {
    expect(v([])).toBeNull()
    expect(v([{ id: 'g1', name: 'A', seiten: [], plaetze: [] }])).toBeNull()
    expect(pruefeVerteilen({ zuteilung: 'irgendwie', seiten, gruppen: [] }, pruefeSchuelerSeite)).toBeNull()
    expect(pruefeVerteilen(null, pruefeSchuelerSeite)).toBeNull()
  })

  it('baut die Verteilung aus der Tafel in Reihenfolge der Tafel', () => {
    const g = neueGruppen(2, ['p7', 'p2'])
    const r = neueVerteilung('selbst', seiten, g)!
    expect(r.seiten.map((s) => s.id)).toEqual(['p2', 'p7'])
    expect(seitenDerGruppe(r, 'g1').map((s) => s.id)).toEqual(['p7'])
    expect(neueVerteilung('selbst', seiten, neueGruppen(2, []))).toBeNull()
  })

  it('zählt die Dateien der verteilten Seiten', () => {
    const mitBild = [{ ...neueSeite([bild('b1', 'datei1')]), id: 'q1' }, { ...neueSeite(), id: 'q2', hintergrund: { dateiId: 'pdf2', x: 0, y: 0, b: 800, h: 600 } }]
    const r = neueVerteilung('selbst', mitBild, neueGruppen(2, ['q1', 'q2']))!
    expect([...dateienVonVerteilen(r)].sort()).toEqual(['datei1', 'pdf2'])
  })
})

describe('Seiten eines Schülers', () => {
  const r = neueVerteilung('lehrkraft', seiten, platzZuteilen(neueGruppen(5, ids), 'platzA', 'g2'))!

  it('findet die Gruppe eines Platzes nur bei Zuteilung der Lehrkraft', () => {
    expect(gruppeVonPlatz(r, 'platzA')?.id).toBe('g2')
    expect(gruppeVonPlatz(r, 'andere')).toBeNull()
    expect(gruppeVonPlatz({ ...r, zuteilung: 'selbst' }, 'platzA')).toBeNull()
  })

  it('gibt Kopien mit gleicher Seitenkennung und neuen Elementkennungen', () => {
    const st = startSeitenDerGruppe(r, 'g2')
    expect(st.map((s) => s.id)).toEqual(['p3', 'p4'])
    expect(st[0].elemente[0].id).not.toBe('s2')
    expect(startSeitenDerGruppe(r, 'gibtsnicht')).toEqual([])
  })

  it('nimmt Gespeichertes und ergänzt fehlende Seiten als frische Kopie', () => {
    const eigene = { ...seiten[3], elemente: [strich('a'), strich('b')] }
    const st = seitenFuerSchueler(r, 'g2', [eigene, { ...neueSeite(), id: 'p9' }])
    expect(st.map((s) => s.id)).toEqual(['p3', 'p4'])
    expect(st[1]).toBe(eigene)
    expect(st[0].elemente).toHaveLength(1)
  })

  it('lässt die Gruppe wählen bei Selbstwahl oder ohne Zuteilung', () => {
    expect(darfGruppeWaehlen(r, 'platzA')).toBe(false)
    expect(darfGruppeWaehlen(r, 'gast')).toBe(true)
    expect(darfGruppeWaehlen({ ...r, zuteilung: 'selbst' }, 'platzA')).toBe(true)
  })

  it('bereinigt eine Abgabe: nur Seiten der Gruppe, je einmal, in ihrer Reihenfolge', () => {
    const fremd = { ...neueSeite(), id: 'p9' }
    const b = bereinigeGruppenSeiten(r, 'g2', [seiten[3], fremd, seiten[2], seiten[3]])
    expect(b.map((s) => s.id)).toEqual(['p3', 'p4'])
    expect(bereinigeGruppenSeiten(r, 'gibtsnicht', seiten)).toEqual([])
  })
})

describe('Übersicht nach Gruppen', () => {
  it('ordnet nach gewählter Gruppe, sonst nach Zuteilung, Rest am Ende', () => {
    const v = neueVerteilung('lehrkraft', seiten, platzZuteilen(neueGruppen(3, ids), 'a', 'g1'))!
    const zeilen = ['a', 'b', 'c', 'd'].map((platz) => ({ platz }))
    const t = nachGruppen(v, zeilen, new Map([['b', 'g3'], ['c', 'gibtsnicht']]))
    expect(t.map((x) => [x.gruppe?.id ?? null, x.zeilen.map((z) => z.platz)])).toEqual([['g1', ['a']], ['g2', []], ['g3', ['b']], [null, ['c', 'd']]])
    expect(nachGruppen(v, [{ platz: 'a' }], new Map())).toHaveLength(3) // ohne Rest kein Teil „ohne Gruppe“
  })
})

describe('Sitzungsdaten und Abgaben mit Gruppen', () => {
  it('macht aus Schüler-Kennungen Plätze und übersteht Verschlüsseln', async () => {
    const g = platzZuteilen(platzZuteilen(neueGruppen(2, ['p1', 'p2']), 'bea1', 'g1'), 'ant1', 'g2')
    const v = neueVerteilung('lehrkraft', seiten, g)!
    const d = neueSitzungsdaten('10G1', schueler, seiten[0], 1, undefined, undefined, v)
    expect(d.version).toBe(SITZUNG_VERSION_GRUPPEN)
    expect(d.vorlage).toBeUndefined() // es gilt nur eine Art
    const bea = d.plaetze.find((p) => p.vorname === 'Bea')!.platz
    const anton = d.plaetze.find((p) => p.vorname === 'Anton')!.platz
    expect(d.verteilen!.gruppen.map((x) => x.plaetze)).toEqual([[bea], [anton]])
    expect(JSON.stringify(d)).not.toContain('bea1') // Schüler-Kennungen gehen nie mit

    const k = await sitzungsSchluessel(neuerSitzungsSchluessel())
    const offen = await oeffneSitzung(k, await verschluesseleSitzung(k, d))
    expect(offen).toEqual(d)
  })

  it('ohne Verteilung bleibt es Version 1; Version 2 ohne Verteilung wird abgewiesen', () => {
    const d = neueSitzungsdaten('10G1', schueler, seiten[0])
    expect(d.version).toBe(SITZUNG_VERSION)
    expect(pruefeSitzungsdaten({ ...d, version: SITZUNG_VERSION_GRUPPEN })).toBeNull()
  })

  it('verwirft eine Zuteilung an Plätze, die es nicht gibt', () => {
    const v = neueVerteilung('lehrkraft', seiten, neueGruppen(2, ids))!
    const d = neueSitzungsdaten('10G1', schueler, undefined, 0, undefined, undefined, v)
    const roh = { ...d, verteilen: { ...d.verteilen!, gruppen: d.verteilen!.gruppen.map((g) => ({ ...g, plaetze: ['erfunden'] })) } }
    expect(pruefeSitzungsdaten(roh)!.verteilen!.gruppen.flatMap((g) => g.plaetze)).toEqual([])
  })

  it('verschlüsselt mehrere Seiten an Platz und Gruppe gebunden', async () => {
    const k = await sitzungsSchluessel(neuerSitzungsSchluessel())
    const box = await verschluesseleGruppenAbgabe(k, 'platzA', 'g2', [seiten[2], seiten[3]], 4)
    const a = (await oeffneAbgabe(k, box, 'platzA'))!
    expect(a.version).toBe(SITZUNG_VERSION_GRUPPEN)
    expect(a.gruppe).toBe('g2')
    expect(a.seiten!.map((s) => s.id)).toEqual(['p3', 'p4'])
    expect(a.seite.id).toBe('p3')
    expect(await oeffneAbgabe(k, box, 'platzB')).toBeNull()
  })

  it('wirft bei keiner oder zu vielen Seiten oder ungültiger Gruppe', async () => {
    const k = await sitzungsSchluessel(neuerSitzungsSchluessel())
    await expect(verschluesseleGruppenAbgabe(k, 'platzA', 'g1', [], 1)).rejects.toThrow()
    await expect(verschluesseleGruppenAbgabe(k, 'platzA', 'g1', [...seiten, { ...neueSeite(), id: 'p11' }], 1)).rejects.toThrow()
    await expect(verschluesseleGruppenAbgabe(k, 'platzA', 'g 1', [seiten[0]], 1)).rejects.toThrow()
  })

  it('liest Abgaben der Version 1 weiter', async () => {
    const k = await sitzungsSchluessel(neuerSitzungsSchluessel())
    const a = (await oeffneAbgabe(k, await verschluesseleAbgabe(k, 'platzA', seiten[0], 1), 'platzA'))!
    expect(a.version).toBe(SITZUNG_VERSION)
    expect(a.seite.id).toBe('p1')
    expect(a.seiten).toBeUndefined()
  })
})

describe('Mehrere Seiten für alle (Seite bearbeiten, von–bis)', () => {
  it('nimmt Seiten von–bis, auch vertauscht, begrenzt und höchstens MAX_SEITEN_JE_GRUPPE', () => {
    expect(seitenBereich(ids, 2, 4)).toEqual(['p2', 'p3', 'p4'])
    expect(seitenBereich(ids, 4, 2)).toEqual(['p2', 'p3', 'p4'])
    expect(seitenBereich(ids, 3, 3)).toEqual(['p3'])
    expect(seitenBereich(ids, 0, 99)).toHaveLength(MAX_SEITEN_JE_GRUPPE)
    expect(seitenBereich(ids, Number.NaN, 2)).toEqual(['p1', 'p2'])
    expect(seitenBereich([], 1, 3)).toEqual([])
  })

  it('macht eine Gruppe, zu der jeder Platz gehört – ohne Gruppenwahl', () => {
    const v = fuerAlle(seiten.slice(0, 3))!
    expect(v.gruppen).toHaveLength(1)
    expect(v.gruppen[0].id).toBe(ALLE_ID)
    expect(v.seiten.map((s) => s.id)).toEqual(['p1', 'p2', 'p3'])
    expect(istFuerAlle(v)).toBe(true)
    expect(gruppeVonPlatz(v, 'irgendeinPlatz')?.id).toBe(ALLE_ID)
    expect(darfGruppeWaehlen(v, 'irgendeinPlatz')).toBe(false)
    expect(seitenFuerSchueler(v, ALLE_ID).map((s) => s.id)).toEqual(['p1', 'p2', 'p3'])
    expect(fuerAlle([])).toBeNull()
  })

  it('übersteht Sitzungsdaten Version 2 und gibt jedem Platz (auch Gästen) die Seiten', async () => {
    const d = neueSitzungsdaten('5a', schueler, undefined, 2, undefined, undefined, fuerAlle(seiten.slice(0, 2))!)
    expect(d.version).toBe(SITZUNG_VERSION_GRUPPEN)
    const v = d.verteilen!
    for (const p of d.plaetze) expect(gruppeVonPlatz(v, p.platz)?.id).toBe(ALLE_ID)
    const k = await sitzungsSchluessel(neuerSitzungsSchluessel())
    const zurueck = await oeffneSitzung(k, await verschluesseleSitzung(k, d))
    expect(istFuerAlle(zurueck?.verteilen)).toBe(true)
  })

  it('lässt mehrere Gruppen unverändert', () => {
    const v = neueVerteilung('selbst', seiten, neueGruppen(2, ids))!
    expect(istFuerAlle(v)).toBe(false)
    expect(gruppeVonPlatz(v, 'x')).toBeNull()
    expect(darfGruppeWaehlen(v, 'x')).toBe(true)
  })
})
