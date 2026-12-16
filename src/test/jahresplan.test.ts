// Jahresplanung, Etappe J1: Prüfung, Termine, Verteilen, Nachrücken, Einfrieren, Stand, KC-Abdeckung,
// Halbjahreswechsel, Einspielen und Speichern auf dem Gerät (SPEC-jahresplanung).
import { describe, expect, it } from 'vitest'
import {
  aendereReihe, entferneReihe, fuegeReiheEin, pruefeReiheDatei, setzeStunde, friereEin, istFrei, kcOhneReihe, kennungenMitVorgaengern, markiere, montagVon, neueReihe, notiere, ordneZu, verschiebeReihe, wochen, pruefeJahresplan, pruefeJahresplanDatei,
  pruefeKalender, stand, termine, uebertrageAufNachfolger, verteile, type Jahresplan, type Kalender, type Reihe,
} from '../kern/jahresplan.ts'
import { kennungAusNotenbuch, neueKlasse, type Klasse } from '../kern/klassen.ts'
import type { Stundenplan } from '../kern/stundenplan.ts'
import { speichereKlasse } from '../speicher/datenbank.ts'
import { ladeAusNotenbuch, ladeJahresplaene, ladeKalender, leseJahresplanDatei, merkeAusNotenbuch, rechne, speichereJahresplan, speichereKalender, spieleEin } from '../speicher/jahresplan.ts'

// Kalender: 11.01.–26.03.2027 (Mo 11.01. = KW 2, gerade), Ferien 01.–02.02., freier Tag Mo 01.03.
const kalender: Kalender = {
  schema: 'lehrraum/kalender', version: 1, schuljahr: '2026/27', von: '2027-01-11', bis: '2027-03-26',
  ferien: [{ titel: 'Halbjahresferien', von: '2027-02-01', bis: '2027-02-02' }],
  frei: [{ datum: '2027-03-01', titel: 'Studientag' }],
}
const stunden = [{ von: '07:45', bis: '09:15' }, { von: '09:40', bis: '11:10' }]
// Montag 1./2. jede Woche, Donnerstag 3./4. nur in gerader KW
const stundenplan: Stundenplan[] = [{ ab: null, stunden, plan: { 'Mo-0': 'nbeins', 'Do-1@g': 'nbeins', 'Di-0': 'andere' } }]
const reihe = (id: string, stundenZahl: number, mehr: Partial<Reihe> = {}): Reihe => ({ id, titel: 'Reihe ' + id, stunden: stundenZahl, farbe: '#0f5c47', kc: [], stichworte: [], quelle: 'arbeitsplan', ...mehr })
const plan = (reihen: Reihe[], mehr: Partial<Jahresplan> = {}): Jahresplan => ({
  schema: 'lehrraum/jahresplan', version: 2, id: 'plan1', schuljahr: '2026/27', klasseId: 'aaaa1111', fach: 'Biologie', jahrgang: '9',
  reihen, sondertermine: [], protokoll: {}, geaendertAm: '2026-12-15T00:00:00.000Z', ...mehr,
})
const nb1 = new Set(['nbeins'])
const daten = (p: Jahresplan) => termine(p, kalender, stundenplan, nb1).filter((t) => t.status === 'gehalten').map((t) => t.datum)

describe('Jahresplan – Prüfung', () => {
  it('nimmt gültige Kalender und Pläne an und verwirft Kaputtes', () => {
    expect(pruefeKalender(kalender)).toEqual(kalender)
    expect(pruefeKalender({ ...kalender, von: '2027-04-01' })).toBeNull() // Anfang nach Ende
    expect(pruefeKalender({ ...kalender, ferien: [{ von: '2027-02-05', bis: '2027-02-01' }, { von: '2027-02-01', bis: '2027-02-02' }] })?.ferien).toEqual([{ titel: 'Ferien', von: '2027-02-01', bis: '2027-02-02' }])
    const roh = {
      ...plan([reihe('r-a', 3), { ...reihe('r-b', 0) }, reihe('r-a', 5), { ...reihe('r-c', 2), farbe: 'rot', ab: '2027-13-01', quelle: 'x' as Reihe['quelle'], stichworte: ['eins', 'zwei', 'drei'] }]),
      niveau: 'eA', protokoll: { '2027-01-11#0': { status: 'gehalten', reiheId: 'r-a', notiz: 'gut' }, 'falsch': { status: 'gehalten' }, '2027-01-12#0': { status: 'vielleicht' } },
    }
    const p = pruefeJahresplan(roh)!
    expect(p.reihen.map((r) => r.id)).toEqual(['r-a', 'r-c']) // 0 Stunden und doppelte Kennung fallen weg
    expect(p.reihen[1]).toEqual({ id: 'r-c', titel: 'Reihe r-c', stunden: 2, farbe: '#0f5c47', kc: [], stichworte: ['eins', 'zwei'], quelle: 'arbeitsplan' })
    expect(p.niveau).toBe('eA')
    expect(Object.keys(p.protokoll)).toEqual(['2027-01-11#0'])
    expect(pruefeJahresplan({ ...roh, schema: 'anders' })).toBeNull()
    expect(pruefeJahresplan({ ...roh, version: 3 })).toBeNull()
  })

  it('liest eine Datei und ordnet die Pläne den Klassen zu', () => {
    const inDatei = (id: string, klasse: string, schuljahr = '2026/27') => ({ ...plan([reihe('r-a', 2)]), id, klasse, schuljahr })
    const datei = pruefeJahresplanDatei({ schema: 'lehrraum/jahresplan-datei', version: 1, kalender, plaene: [inDatei('p-9a', ' q1 bio '), inDatei('p-7b', '7b'), inDatei('p-alt', '9a', '2025/26'), inDatei('p-zz', 'Unbekannt')] })!
    expect(datei.plaene.map((p) => p.id)).toEqual(['p-9a', 'p-7b', 'p-zz']) // anderes Schuljahr fällt weg
    const klassen = [
      { id: 'k-q1', bezeichnung: 'Q1 Bio', archiviert: false },
      { id: 'k-7b', bezeichnung: '7b', archiviert: false },
      { id: 'k-7b2', bezeichnung: '7B', archiviert: false }, // nicht eindeutig
      { id: 'k-alt', bezeichnung: 'Unbekannt', archiviert: true },
    ]
    const { plaene, offen } = ordneZu(datei, klassen, 'jetzt')
    expect(plaene.map((p) => [p.id, p.klasseId])).toEqual([['p-9a', 'k-q1']])
    expect(offen).toEqual(['7b', 'Unbekannt'])
    expect(plaene[0]).toMatchObject({ protokoll: {}, geaendertAm: 'jetzt' })
    expect(plaene[0]).not.toHaveProperty('klasse')
    expect(pruefeJahresplanDatei({ schema: 'lehrraum/jahresplan-datei', version: 1, kalender: {}, plaene: [] })).toBeNull()
  })
})

describe('Jahresplan – Termine', () => {
  it('nimmt die Termine der Klasse aus dem Stundenplan, ohne Wochenende, Ferien und freie Tage', () => {
    expect(istFrei(kalender, '2027-01-16')).toBe(true) // Samstag
    expect(istFrei(kalender, '2027-02-01')).toBe(true)
    expect(istFrei(kalender, '2027-03-01')).toBe(true)
    expect(istFrei(kalender, '2027-03-29')).toBe(true) // nach Schuljahresende im Kalender
    const d = daten(plan([]))
    // Montage: 11.01., 18.01., 25.01., (01.02. Ferien), 08.02., 15.02., 22.02., (01.03. frei), 08.03., 15.03., 22.03. = 9
    // Donnerstage gerader KW (2, 4, 6, 8, 10, 12): 14.01., 28.01., 11.02., 25.02., 11.03., 25.03. = 6
    expect(d).toHaveLength(15)
    expect(d.slice(0, 4)).toEqual(['2027-01-11', '2027-01-14', '2027-01-18', '2027-01-25'])
    expect(d).not.toContain('2027-01-21') // ungerade KW
  })

  it('nimmt Sondertermine und ausgefallene Termine aus dem Stundenkonto', () => {
    const p = markiere(plan([], { sondertermine: [{ datum: '2027-01-18', titel: 'Klausur', art: 'klausur' }, { datum: '2027-01-25', titel: 'Wandertag', art: 'ausfall' }, { datum: '2027-02-08', titel: 'Elternabend', art: 'sonstiges' }] }), '2027-02-15', 0, true, 'jetzt')
    const t = termine(p, kalender, stundenplan, nb1)
    const st = (d: string) => t.find((x) => x.datum === d)?.status
    expect([st('2027-01-18'), st('2027-01-25'), st('2027-02-08'), st('2027-02-15')]).toEqual(['klausur', 'ausgefallen', 'gehalten', 'ausgefallen'])
    expect(daten(p)).toHaveLength(12)
    // Zurücknehmen entfernt den Eintrag wieder
    expect(markiere(p, '2027-02-15', 0, false, 'jetzt').protokoll).toEqual({})
  })
})

describe('Jahresplan – Verteilen und Nachrücken', () => {
  it('verteilt die Reihen der Reihe nach; Rest ist Reserve; Stichworte je Stunde', () => {
    const p = plan([reihe('r-a', 4, { stichworte: ['Einstieg', 'Versuch'] }), reihe('r-b', 3)])
    const z = verteile(p, termine(p, kalender, stundenplan, nb1))
    expect(z.slice(0, 5).map((x) => [x.reiheId, x.nr, x.von])).toEqual([['r-a', 1, 4], ['r-a', 2, 4], ['r-a', 3, 4], ['r-a', 4, 4], ['r-b', 1, 3]])
    expect(z[0].stichwort).toBe('Einstieg')
    expect(z[1].stichwort).toBe('Versuch')
    expect(z[2]).not.toHaveProperty('stichwort')
    expect(z.filter((x) => x.reiheId === null)).toHaveLength(15 - 7)
    // ab dem 12.01. (11.01. vorbei, nichts abgehakt): 14 Termine für 7 offene Stunden
    const s = stand(p, verteile(p, termine(p, kalender, stundenplan, nb1), '2027-01-12'), '2027-01-12')
    expect(s).toMatchObject({ verfuegbar: 15, geplant: 7, reserve: 7, passtNicht: [] })
    expect(s.naechster?.termin.datum).toBe('2027-01-14')
  })

  it('rückt bei Ausfall nach', () => {
    const p = plan([reihe('r-a', 2), reihe('r-b', 2)])
    const vorher = verteile(p, termine(p, kalender, stundenplan, nb1)).filter((x) => x.reiheId === 'r-b').map((x) => x.termin.datum)
    const mitAusfall = markiere(p, '2027-01-14', 1, true, 'jetzt')
    const nachher = verteile(mitAusfall, termine(mitAusfall, kalender, stundenplan, nb1)).filter((x) => x.reiheId === 'r-b').map((x) => x.termin.datum)
    expect(vorher).toEqual(['2027-01-18', '2027-01-25'])
    expect(nachher).toEqual(['2027-01-25', '2027-01-28'])
  })

  it('beginnt eine Reihe nicht vor „ab“ – Termine davor bleiben frei', () => {
    const p = plan([reihe('r-a', 2), reihe('r-b', 2, { ab: '2027-02-08' })])
    const z = verteile(p, termine(p, kalender, stundenplan, nb1))
    // 18.01., 25.01. und 28.01. bleiben Puffer
    expect(z.slice(0, 6).map((x) => x.reiheId)).toEqual(['r-a', 'r-a', null, null, null, 'r-b'])
    expect(z.find((x) => x.reiheId === 'r-b')?.termin.datum).toBe('2027-02-08')
  })

  it('meldet Rückstand, wenn die Reihen nicht ins Schuljahr passen', () => {
    const p = plan([reihe('r-a', 10), reihe('r-b', 10)])
    const s = stand(p, verteile(p, termine(p, kalender, stundenplan, nb1)), '2027-01-11')
    expect(s).toMatchObject({ verfuegbar: 15, geplant: 20, reserve: -5, passtNicht: ['r-b'] })
  })

  it('findet KC-Abschnitte ohne Reihe', () => {
    const p = plan([reihe('r-a', 2, { kc: ['QP 1.1', 'QP  1.2'] })])
    expect(kcOhneReihe(p, ['QP 1.1', 'QP 1.2', 'QP 1.3'])).toEqual(['QP 1.3'])
  })
})

describe('Jahresplan – Einfrieren', () => {
  it('hält vergangene Termine fest: späterer Stundenplan ändert sie nicht; was lief, sagen die Haken', () => {
    const p = plan([reihe('r-a', 3, { erledigt: ['2027-01-11', '2027-01-14'] }), reihe('r-b', 3)])
    const fest = friereEin(p, verteile(p, termine(p, kalender, stundenplan, nb1), '2027-01-19'), '2027-01-19', 'jetzt')
    expect(fest.eingefrorenBis).toBe('2027-01-18')
    expect(fest.protokoll).toEqual({
      '2027-01-11#0': { status: 'gehalten' },
      '2027-01-14#1': { status: 'gehalten' },
      '2027-01-18#0': { status: 'gehalten' },
    })
    expect(friereEin(fest, [], '2027-01-19')).toBe(fest) // nichts Neues
    // Neuer Stundenplan rückwirkend (Montag weg) und Reihen getauscht
    const anders: Stundenplan[] = [{ ab: null, stunden, plan: { 'Di-0': 'nbeins' } }]
    const getauscht = { ...fest, reihen: [fest.reihen[1], fest.reihen[0]] }
    const z = verteile(getauscht, termine(getauscht, kalender, anders, nb1), '2027-01-19')
    // 18.01. lief, wurde aber nicht abgehakt
    expect(z.slice(0, 3).map((x) => [x.termin.datum, x.reiheId, x.nr])).toEqual([['2027-01-11', 'r-a', 1], ['2027-01-14', 'r-a', 2], ['2027-01-18', null, 0]])
    // danach: r-b ganz, dann die offene Stunde 3 von r-a
    expect(z.slice(3, 7).map((x) => [x.termin.datum, x.reiheId])).toEqual([['2027-01-19', 'r-b'], ['2027-01-26', 'r-b'], ['2027-02-09', 'r-b'], ['2027-02-16', 'r-a']])
  })
})

describe('Jahresplan – Halbjahreswechsel', () => {
  it('folgt den Vorgängern und überträgt den Plan auf den Nachfolger', () => {
    expect([...kennungenMitVorgaengern('neu2', { neu2: 'neu1', neu1: 'alt', alt: 'neu2' })]).toEqual(['neu2', 'neu1', 'alt']) // Kreis endet
    // Bis Januar „alt“, ab 01.02. „neu“ – mit Vorgängern zählen beide
    const plaene: Stundenplan[] = [{ ab: null, stunden, plan: { 'Mo-0': 'alt' } }, { ab: '2027-02-01', stunden, plan: { 'Mo-0': 'neu' } }]
    const p = plan([])
    expect(termine(p, kalender, plaene, new Set(['neu'])).length).toBe(6)
    expect(termine(p, kalender, plaene, kennungenMitVorgaengern('neu', { neu: 'alt' })).length).toBe(9)
    const ueber = uebertrageAufNachfolger([p, { ...p, id: 'plan2', schuljahr: '2025/26' }], new Map([['aaaa1111', 'bbbb2222']]), 'jetzt')
    expect(ueber.map((x) => [x.id, x.klasseId])).toEqual([['plan1', 'bbbb2222'], ['plan2', 'bbbb2222']])
    // Hat der Nachfolger schon einen Plan dieses Schuljahrs, bleibt alles
    expect(uebertrageAufNachfolger([p, { ...p, id: 'plan3', klasseId: 'bbbb2222' }], new Map([['aaaa1111', 'bbbb2222']]))).toEqual([])
  })
})

describe('Jahresplan – Beginn und Zuordnung nach Fach', () => {
  it('lässt Termine vor dem Beginn weg, auch für Bilanz und Reserve', () => {
    const p = pruefeJahresplan({ ...plan([reihe('r-a', 2)]), beginn: '2027-01-25' })!
    expect(p.beginn).toBe('2027-01-25')
    expect(pruefeJahresplan({ ...plan([]), beginn: '2027-13-01' })!.beginn).toBeUndefined()
    const liste = termine(p, kalender, stundenplan, nb1)
    expect(liste[0].datum).toBe('2027-01-25')
    const z = verteile(p, liste)
    expect(z.slice(0, 2).map((x) => x.reiheId)).toEqual(['r-a', 'r-a'])
    expect(stand(p, z, '2027-01-25').reserve).toBe(liste.length - 2)
    // Ende: danach keine Termine mehr; ein Ende vor dem Beginn wird verworfen
    const mitEnde = pruefeJahresplan({ ...p, ende: '2027-02-08' })!
    expect(termine(mitEnde, kalender, stundenplan, nb1).map((t) => t.datum)).toEqual(['2027-01-25', '2027-01-28', '2027-02-08'])
    expect(pruefeJahresplan({ ...p, ende: '2027-01-01' })!.ende).toBeUndefined()
  })

  it('ordnet bei gleicher Bezeichnung über das Fach zu und versteht „7g2 Biologie“', () => {
    const datei = pruefeJahresplanDatei({ schema: 'lehrraum/jahresplan-datei', version: 1, kalender, plaene: [
      { ...plan([reihe('r-a', 2)]), id: 'p-1', klasse: '7g2' },
      { ...plan([reihe('r-a', 2)]), id: 'p-2', klasse: '6g3 Biologie' },
      { ...plan([reihe('r-a', 2)]), id: 'p-3', klasse: '5a', fach: 'Chemie' },
    ] })!
    const klassen = [
      { id: 'k-bio', bezeichnung: '7g2', fach: 'Biologie', archiviert: false },
      { id: 'k-spo', bezeichnung: '7G2', fach: 'Sport', archiviert: false },
      { id: 'k-6', bezeichnung: '6g3', fach: 'Biologie', archiviert: false },
      { id: 'k-5b', bezeichnung: '5a', fach: 'Biologie', archiviert: false },
      { id: 'k-5s', bezeichnung: '5a', fach: 'Sport', archiviert: false },
    ]
    const { plaene, offen } = ordneZu(datei, klassen)
    expect(plaene.map((p) => [p.id, p.klasseId])).toEqual([['p-1', 'k-bio'], ['p-2', 'k-6']])
    expect(offen).toEqual(['5a'])
  })
})

describe('Jahresplan – Stunden einer Reihe und Reihe einspielen (J5)', () => {
  const bibA = 'aaaaaaaaaaaaaaaaaaaaaaaa'
  it('setzt Stichwort und Bibliotheksstunde je Stunde; Verteilen gibt beides weiter', () => {
    let p = plan([reihe('r-a', 3)])
    p = setzeStunde(p, 'r-a', 2, { stichwort: 'Enzyme' })
    expect(p.reihen[0].stichworte).toEqual(['', 'Enzyme'])
    p = setzeStunde(p, 'r-a', 3, { bibliothek: bibA })
    expect(p.reihen[0].bibliothek).toEqual(['', '', bibA])
    expect(setzeStunde(p, 'r-a', 4, { stichwort: 'zu weit' })).toBe(p) // nur Stunden der Reihe
    expect(pruefeJahresplan({ ...p, reihen: [{ ...p.reihen[0], bibliothek: ['kaputt!', bibA] }] })!.reihen[0].bibliothek).toEqual(['', bibA])
    const z = verteile(p, termine(p, kalender, stundenplan, nb1))
    expect(z.slice(0, 3).map((x) => [x.stichwort, x.bibliothek])).toEqual([[undefined, undefined], ['Enzyme', undefined], [undefined, bibA]])
    // Leeren entfernt wieder
    p = setzeStunde(setzeStunde(p, 'r-a', 2, { stichwort: ' ' }), 'r-a', 3, { bibliothek: null })
    expect(p.reihen[0].stichworte).toEqual([])
    expect(pruefeJahresplan(p)!.reihen[0].bibliothek).toBeUndefined()
  })

  it('prüft eine Reihe-Datei und ersetzt über Kennung oder Titel, sonst neu ans Ende', () => {
    const roh = { schema: 'lehrraum/reihe-datei', version: 1, schuljahr: '2026/27', klasse: '7g2', fach: 'Biologie', reihe: { id: 'r-neu', titel: 'reihe R-B', stunden: 2, stichworte: ['eins', 'zwei'] } }
    const d = pruefeReiheDatei(roh)!
    expect(d).toMatchObject({ klasse: '7g2', farbeAngegeben: false, reihe: { stunden: 2, stichworte: ['eins', 'zwei'] } })
    expect(pruefeReiheDatei({ ...roh, schema: 'lehrraum/jahresplan-datei' })).toBeNull()
    expect(pruefeReiheDatei({ ...roh, reihe: { id: 'r-x', titel: '', stunden: 2 } })).toBeNull()
    const p = plan([reihe('r-a', 3), { ...reihe('r-b', 5), farbe: '#ad1457' }, reihe('r-c', 1)])
    const { plan: q, ersetzt } = fuegeReiheEin(p, d)
    expect(ersetzt?.id).toBe('r-b')
    expect(q.reihen.map((r) => [r.id, r.stunden, r.farbe])).toEqual([['r-a', 3, '#0f5c47'], ['r-b', 2, '#ad1457'], ['r-c', 1, '#0f5c47']]) // Kennung und Farbe bleiben
    const neu = fuegeReiheEin(p, pruefeReiheDatei({ ...roh, reihe: { ...roh.reihe, titel: 'Ganz neu', farbe: '#00838F' } })!)
    expect(neu.ersetzt).toBeNull()
    expect(neu.plan.reihen.map((r) => r.id)).toEqual(['r-a', 'r-b', 'r-c', 'r-neu'])
    expect(neu.plan.reihen[3].farbe).toBe('#00838f')
  })
})

describe('Jahresplan – auf dem Gerät', () => {
  const klasse = (nbId: string, bezeichnung: string): Klasse => ({ ...neueKlasse({ bezeichnung, fach: 'Biologie', jahrgang: '' }), id: kennungAusNotenbuch(nbId), herkunft: { notenbuch: nbId } })
  const auszug = (klassen: object[], stundenplaene: Stundenplan[]) => ({ schema: 'notenbuch/namen', version: 2, klassen, stundenplaene })
  const nbKlasse = (id: string, name: string, vorgaenger?: string) => ({ id, name, fach: 'Biologie', archiviert: false, schueler: [], ...(vorgaenger ? { vorgaenger } : {}) })

  it('spielt eine Datei ein, rechnet die Termine und friert Vergangenes ein', async () => {
    const k = klasse('nbeins', '9a')
    await speichereKlasse(k)
    await merkeAusNotenbuch(auszug([nbKlasse('nbeins', '9a')], stundenplan))
    expect((await ladeAusNotenbuch()).stundenplaene).toHaveLength(1)
    const datei = JSON.stringify({ schema: 'lehrraum/jahresplan-datei', version: 1, kalender, plaene: [{ ...plan([reihe('r-a', 3), reihe('r-b', 3)]), klasse: '9A' }] })
    await expect(leseJahresplanDatei('{kaputt')).rejects.toThrow('kein gültiges JSON')
    await expect(leseJahresplanDatei('{}')).rejects.toThrow('keine Jahresplan-Datei')
    const gelesen = await leseJahresplanDatei(datei)
    expect(gelesen).toMatchObject({ offen: [], ersetzt: 0 })
    await spieleEin(gelesen)
    expect(await ladeKalender('2026/27')).toEqual(kalender)
    const [p] = await ladeJahresplaene()
    expect(p.klasseId).toBe(k.id)
    const r = (await rechne(p, '2027-01-19'))!
    expect(r.plan.eingefrorenBis).toBe('2027-01-18')
    expect(r.zuteilung.find((z) => z.termin.datum === '2027-01-19')).toBeUndefined() // Dienstag ist nicht die Klasse
    expect((await ladeJahresplaene())[0].eingefrorenBis).toBe('2027-01-18') // gespeichert
    // Erneut einspielen: ersetzt den Plan, Protokoll bleibt
    const nochmal = await leseJahresplanDatei(datei.replace('"plan1"', '"plan9"'))
    expect(nochmal.ersetzt).toBe(1)
    await spieleEin(nochmal)
    const alle = await ladeJahresplaene()
    expect(alle.map((x) => x.id)).toEqual(['plan1']) // die alte Kennung bleibt (Abgleich zwischen Geräten)
    expect(Object.keys(alle[0].protokoll)).toHaveLength(3)
  })

  it('überträgt beim Halbjahreswechsel den Plan auf die neue Klasse', async () => {
    const alt = klasse('nbeins', 'Q1 Bio')
    const neu = klasse('nbzwei', 'Q1 Bio')
    await speichereKlasse({ ...alt, archiviert: true })
    await speichereKlasse(neu)
    await speichereJahresplan(plan([reihe('r-a', 3)], { klasseId: alt.id }))
    await merkeAusNotenbuch(auszug([nbKlasse('nbeins', 'Q1 Bio'), nbKlasse('nbzwei', 'Q1 Bio', 'nbeins')], stundenplan))
    const [p] = await ladeJahresplaene()
    expect(p.klasseId).toBe(neu.id)
    expect((await ladeAusNotenbuch()).vorgaenger).toEqual({ nbzwei: 'nbeins' })
    // Termine der neuen Klasse zählen auch die alte Kennung
    await speichereKalender(kalender)
    const r = (await rechne(p, '2027-01-11'))!
    expect(r.termine.length).toBe(15)
  })
})

describe('Jahresplan – Bearbeiten und Wochen', () => {
  it('ändert, verschiebt, ergänzt und entfernt Reihen', () => {
    let p = plan([reihe('r-a', 3), reihe('r-b', 2)])
    p = aendereReihe(p, 'r-a', { titel: '  Ökologie  ', stunden: 5, kc: ['QP 3.1'], ab: '2027-02-08' }, 't1')
    expect(p.reihen[0]).toMatchObject({ titel: 'Ökologie', stunden: 5, kc: ['QP 3.1'], ab: '2027-02-08' })
    expect(p.geaendertAm).toBe('t1')
    expect(aendereReihe(p, 'r-a', { stunden: 0, titel: '' }).reihen[0]).toMatchObject({ titel: 'Ökologie', stunden: 5 }) // ungültig: bleibt
    expect(aendereReihe(p, 'r-a', { ab: '' }).reihen[0]).not.toHaveProperty('ab')
    expect(verschiebeReihe(p, 'r-b', -1).reihen.map((r) => r.id)).toEqual(['r-b', 'r-a'])
    expect(verschiebeReihe(p, 'r-b', 1)).toBe(p) // schon die letzte
    const mit = neueReihe(p, 'r-neu')
    expect(mit.reihen.at(-1)).toMatchObject({ id: 'r-neu', stunden: 4, quelle: 'eigen' })
    expect(entferneReihe(mit, 'r-a').reihen.map((r) => r.id)).toEqual(['r-b', 'r-neu'])
  })

  it('setzt und entfernt Notizen, ohne den Status zu verlieren', () => {
    let p = plan([])
    p = notiere(p, '2027-01-18', 0, 'Mikroskope fehlen')
    expect(p.protokoll['2027-01-18#0']).toEqual({ status: 'gehalten', notiz: 'Mikroskope fehlen' })
    p = markiere(p, '2027-01-18', 0, true)
    expect(p.protokoll['2027-01-18#0']).toEqual({ status: 'ausgefallen', notiz: 'Mikroskope fehlen' })
    p = notiere(p, '2027-01-18', 0, ' ')
    expect(p.protokoll['2027-01-18#0']).toEqual({ status: 'ausgefallen' })
    p = markiere(p, '2027-01-18', 0, false)
    expect(p.protokoll).toEqual({})
    expect(termine(notiere(plan([]), '2027-01-18', 0, 'x'), kalender, stundenplan, nb1).find((t) => t.datum === '2027-01-18')?.notiz).toBe('x')
  })

  it('listet die Wochen des Schuljahrs mit Ferienwochen', () => {
    const w = wochen({ ...kalender, ferien: [...kalender.ferien, { titel: 'Osterferien', von: '2027-03-15', bis: '2027-03-19' }] })
    expect(w[0]).toEqual({ montag: '2027-01-11', kw: 2, ferien: null })
    expect(w).toHaveLength(11)
    expect(w.find((x) => x.montag === '2027-02-01')?.ferien).toBeNull() // nur zwei Tage Ferien
    expect(w.find((x) => x.montag === '2027-03-15')?.ferien).toBe('Osterferien')
    expect(montagVon('2027-01-17')).toBe('2027-01-11')
  })
})
