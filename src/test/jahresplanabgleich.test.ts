// SPEC-zeitstrahl, Etappe Z3: Jahrespläne und Kalender verschlüsselt zwischen Geräten abgleichen
// (nachgebauter Server, nie der echte): Kennungen, Zusammenführen, Abgleich, Aufräumen.
import { Blob as NodeBlob } from 'node:buffer'
import { IDBFactory } from 'fake-indexeddb'
import {
  fuehreKalenderZusammen, fuehrePlaeneZusammen, kalenderKennung, markiere, notiere, planIdAus, planKennung, schuljahrAus,
  type Jahresplan, type Kalender, type Reihe,
} from '../kern/jahresplan.ts'
import { entsperre } from '../speicher/abgleich.ts'
import { schliesseFuerTests } from '../speicher/datenbank.ts'
import { ladeJahresplaene, ladeKalender, ladeSchulvorlagen, speichereJahresplan, speichereKalender, speichereSchulvorlage } from '../speicher/jahresplan.ts'
import type { Schulvorlage } from '../kern/schulvorlage.ts'
import { gleicheJahresplanAb } from '../speicher/jahresplanabgleich.ts'
import { raeumeServerAuf } from '../speicher/tafelabgleich.ts'

type Zeile = { rev: number; salt?: string; iv: string; daten: string }
const server = vi.hoisted(() => ({
  aktiv: true,
  tresore: new Map<string, Zeile>(),
  tafeln: new Map<string, Zeile>(),
  dateien: new Map<string, { daten: Blob; erstellt: string }>(),
}))
vi.mock('../speicher/server.ts', async (original) => {
  const echt = await original<typeof import('../speicher/server.ts')>()
  const speichere = (karte: Map<string, Zeile>, name: string, rev: number, zeile: Omit<Zeile, 'rev'>) => {
    const jetzt = karte.get(name)?.rev ?? 0
    if (jetzt !== rev) throw new echt.TresorKonflikt()
    karte.set(name, { rev: jetzt + 1, ...zeile })
    return jetzt + 1
  }
  return {
    ...echt,
    serverVorhanden: () => server.aktiv,
    istAngemeldet: async () => server.aktiv,
    sitzungGespeichert: () => server.aktiv,
    beiAnmeldung: () => () => undefined,
    ladeTresor: async (art: string) => server.tresore.get(art) ?? null,
    speichereTresor: async (art: string, rev: number, salt: string, iv: string, daten: string) => speichere(server.tresore, art, rev, { salt, iv, daten }),
    ladeTafelRev: async (t: string) => server.tafeln.get(t)?.rev ?? 0,
    ladeTafelRevs: async (p: string) => [...server.tafeln].filter(([t]) => t.startsWith(p)).map(([tafel, z]) => ({ tafel, rev: z.rev })),
    ladeTafelZeile: async (t: string) => server.tafeln.get(t) ?? null,
    ladeAlleTafelZeilen: async () => [...server.tafeln].map(([tafel, z]) => ({ tafel, ...z })),
    speichereTafelZeile: async (t: string, rev: number, iv: string, daten: string) => speichere(server.tafeln, t, rev, { iv, daten }),
    loescheTafelZeile: async (t: string) => void server.tafeln.delete(t),
    ladeDateiHoch: async (name: string, daten: Blob) => {
      if (!server.dateien.has(name)) server.dateien.set(name, { daten, erstellt: new Date().toISOString() })
    },
    holeDatei: async (name: string) => server.dateien.get(name)?.daten ?? null,
    listeDateien: async () => [...server.dateien].map(([name, d]) => ({ name, groesse: d.daten.size, erstellt: d.erstellt })),
    loescheDateien: async (namen: string[]) => namen.forEach((n) => server.dateien.delete(n)),
  }
})

const PW = 'geheim-123'
const kalender: Kalender = {
  schema: 'lehrraum/kalender', version: 1, schuljahr: '2026/27', von: '2027-01-11', bis: '2027-03-26',
  ferien: [{ titel: 'Halbjahresferien', von: '2027-02-01', bis: '2027-02-02' }], frei: [],
}
const reihe = (id: string, stunden: number, mehr: Partial<Reihe> = {}): Reihe => ({ id, titel: 'Reihe ' + id, stunden, farbe: '#0f5c47', kc: [], stichworte: [], quelle: 'arbeitsplan', ...mehr })
const plan = (mehr: Partial<Jahresplan> = {}): Jahresplan => ({
  schema: 'lehrraum/jahresplan', version: 2, id: 'plan1', schuljahr: '2026/27', klasseId: 'aaaa1111', fach: 'Biologie', jahrgang: '9',
  reihen: [reihe('r-a', 4), reihe('r-b', 6)], sondertermine: [], protokoll: {}, geaendertAm: '2026-12-15T08:00:00.000Z', ...mehr,
})

const planEins = async () => (await ladeJahresplaene()).find((p) => p.id === 'plan1')!
async function auf(geraet: IDBFactory) {
  await schliesseFuerTests()
  globalThis.indexedDB = geraet
}
async function geraetWechseln() {
  await schliesseFuerTests()
  globalThis.indexedDB = new IDBFactory()
  expect(await entsperre(PW)).toBeNull()
}

describe('Jahresplan-Abgleich – Kennungen und Zusammenführen', () => {
  it('bildet Kennungen auf dem Server und liest sie zurück', () => {
    expect(planKennung('plan1')).toBe('k-jahresplan-plan1')
    expect(planKennung('Plan1')).toBeNull() // Großbuchstaben passen nicht zur Prüfung in lr_tafeln: bleibt hier
    expect(planKennung('x'.repeat(52))).toBeNull()
    expect(planIdAus('k-jahresplan-plan1')).toBe('plan1')
    expect(planIdAus('k-stunde-plan1')).toBeNull()
    expect(kalenderKennung('2026/27')).toBe('k-kalender-2026-27')
    expect(schuljahrAus('k-kalender-2026-27')).toBe('2026/27')
    expect(schuljahrAus('k-kalender-x')).toBeNull()
  })

  it('führt Änderungen zweier Geräte zusammen: Felder, Reihen und Termine getrennt', () => {
    const basis = plan()
    // Gerät A (später): Notiz am 11.01. und Reihe umbenannt
    const a = { ...notiere(basis, '2027-01-11', 0, 'Mikroskope', '2026-12-15T10:00:00.000Z'), reihen: [reihe('r-a', 4, { titel: 'Zelle' }), reihe('r-b', 6)] }
    // Gerät B (früher): Ausfall am 18.01., Niveau gesetzt
    const b = { ...markiere(basis, '2027-01-18', 0, true, '2026-12-15T09:00:00.000Z'), niveau: 'eA' as const }
    const m = fuehrePlaeneZusammen(basis, a, b)
    expect(m.protokoll['2027-01-11#0']).toMatchObject({ notiz: 'Mikroskope' })
    expect(m.protokoll['2027-01-18#0']).toMatchObject({ status: 'ausgefallen' })
    expect(m.reihen[0].titel).toBe('Zelle')
    expect(m.niveau).toBe('eA')
    expect(m.geaendertAm).toBe('2026-12-15T10:00:00.000Z')
    expect(fuehrePlaeneZusammen(basis, b, a)).toEqual(m) // egal, von welcher Seite
  })

  it('bei Änderung am selben Feld gilt die zuletzt geänderte Fassung; eingefroren bis zum späteren Tag', () => {
    const basis = plan()
    const a = { ...plan({ reihen: [reihe('r-a', 5)], geaendertAm: '2026-12-15T10:00:00.000Z' }), eingefrorenBis: '2027-01-12' }
    const b = { ...plan({ reihen: [reihe('r-a', 7)], geaendertAm: '2026-12-15T11:00:00.000Z' }), eingefrorenBis: '2027-01-18' }
    const m = fuehrePlaeneZusammen(basis, a, b)
    expect(m.reihen).toEqual([reihe('r-a', 7)])
    expect(m.eingefrorenBis).toBe('2027-01-18')
    // ohne Grundlage (erster Abgleich): die neuere Fassung je Feld, Termine beider Seiten
    const c = notiere(plan(), '2027-01-11', 0, 'nur hier', '2026-12-15T07:00:00.000Z')
    const ohne = fuehrePlaeneZusammen(null, c, b)
    expect(ohne.reihen).toEqual([reihe('r-a', 7)])
    expect(ohne.protokoll['2027-01-11#0']).toMatchObject({ notiz: 'nur hier' })
  })

  it('Kalender: nur eine Seite geändert → diese; beide → der Kalender dieses Geräts', () => {
    const neu = { ...kalender, bis: '2027-03-30' }
    expect(fuehreKalenderZusammen(kalender, kalender, neu)).toEqual(neu)
    expect(fuehreKalenderZusammen(kalender, neu, kalender)).toEqual(neu)
    const anders = { ...kalender, bis: '2027-03-29' }
    expect(fuehreKalenderZusammen(kalender, anders, neu)).toEqual(anders)
  })
})

describe('Jahresplan-Abgleich – zwischen Geräten', () => {
  const JsdomBlob = globalThis.Blob
  beforeAll(() => {
    globalThis.Blob = NodeBlob as unknown as typeof Blob
  })
  afterAll(() => {
    globalThis.Blob = JsdomBlob
  })
  beforeEach(async () => {
    server.aktiv = true
    server.tresore.clear()
    server.tafeln.clear()
    server.dateien.clear()
    await schliesseFuerTests()
    globalThis.indexedDB = new IDBFactory()
    expect(await entsperre(PW, { neu: true })).toBeNull()
  })

  it('lädt verschlüsselt hoch, holt auf dem anderen Gerät und führt gleichzeitige Änderungen zusammen', async () => {
    await speichereKalender(kalender)
    await speichereJahresplan(plan())
    await speichereJahresplan(plan({ id: 'Gross', klasseId: 'bbbb2222' })) // passt nicht zur Kennung: bleibt hier
    expect(await gleicheJahresplanAb()).toEqual({ art: 'ueberall', geaendert: false })
    expect([...server.tafeln.keys()].sort()).toEqual(['k-jahresplan-plan1', 'k-kalender-2026-27'])
    const roh = [...server.tafeln.values()].map((z) => z.daten).join('')
    expect(roh).not.toContain('Reihe') // nur verschlüsselt
    expect(roh).not.toContain('Biologie')

    // Gerät B holt
    const geraetA = globalThis.indexedDB
    await geraetWechseln()
    expect(await gleicheJahresplanAb()).toMatchObject({ art: 'ueberall', geaendert: true })
    expect((await ladeJahresplaene()).map((p) => p.id)).toEqual(['plan1'])
    expect(await ladeKalender('2026/27')).toEqual(kalender)
    // nichts geändert → kein neuer Stand auf dem Server
    expect(await gleicheJahresplanAb()).toEqual({ art: 'ueberall', geaendert: false })
    expect(server.tafeln.get('k-jahresplan-plan1')!.rev).toBe(1)

    // gleichzeitig: B trägt eine Notiz ein, A einen Ausfall (beide kennen Stand 1)
    const geraetB = globalThis.indexedDB
    const pB = (await planEins())
    await speichereJahresplan(notiere(pB, '2027-01-11', 0, 'Mikroskope', '2026-12-15T10:00:00.000Z'))
    await auf(geraetA)
    const pA = (await planEins())
    await speichereJahresplan(markiere(pA, '2027-01-18', 0, true, '2026-12-15T11:00:00.000Z'))
    // B gleicht zuerst ab, dann A: A führt zusammen
    await auf(geraetB)
    await gleicheJahresplanAb()
    expect(server.tafeln.get('k-jahresplan-plan1')!.rev).toBe(2)
    await auf(geraetA)
    expect(await gleicheJahresplanAb()).toMatchObject({ art: 'ueberall', geaendert: true })
    const zusammen = (await planEins())
    expect(zusammen.protokoll['2027-01-11#0']).toMatchObject({ notiz: 'Mikroskope' })
    expect(zusammen.protokoll['2027-01-18#0']).toMatchObject({ status: 'ausgefallen' })
    expect(server.tafeln.get('k-jahresplan-plan1')!.rev).toBe(3) // Zusammengeführtes ist oben

    // und B bekommt beides
    await auf(geraetB)
    expect(await gleicheJahresplanAb()).toMatchObject({ art: 'ueberall', geaendert: true })
    expect((await planEins()).protokoll).toEqual(zusammen.protokoll)
  }, 30_000)

  it('gleicht Schulvorlagen ab: verschlüsselt, die zuletzt geänderte gilt; das Aufräumen übergeht sie (Z8)', async () => {
    const v: Schulvorlage = {
      schema: 'lehrraum/schulvorlage', version: 1, id: 'bio-10', fach: 'Biologie', jahrgang: '10', quelle: 'Curriculum',
      reihen: [reihe('r-zelle', 5)], geaendertAm: '2026-12-16T08:00:00.000Z',
    }
    await speichereSchulvorlage(v)
    await gleicheJahresplanAb()
    expect([...server.tafeln.keys()]).toEqual(['k-jpvorlage-bio-10'])
    expect([...server.tafeln.values()][0].daten).not.toContain('Biologie')
    const geraetA = globalThis.indexedDB
    await geraetWechseln()
    await gleicheJahresplanAb()
    expect(await ladeSchulvorlagen()).toEqual([v])
    // B ändert später als A: B gilt auf beiden
    const geraetB = globalThis.indexedDB
    await speichereSchulvorlage({ ...v, reihen: [reihe('r-zelle', 7)], geaendertAm: '2026-12-16T10:00:00.000Z' })
    await auf(geraetA)
    await speichereSchulvorlage({ ...v, reihen: [reihe('r-zelle', 6)], geaendertAm: '2026-12-16T09:00:00.000Z' })
    await auf(geraetB)
    await gleicheJahresplanAb()
    await auf(geraetA)
    await gleicheJahresplanAb()
    expect((await ladeSchulvorlagen())[0].reihen[0].stunden).toBe(7)
    server.dateien.set('cc33dd44', { daten: new Blob([new Uint8Array([1])]), erstellt: '2020-01-01T00:00:00.000Z' })
    expect(await raeumeServerAuf(Date.parse('2026-12-16T00:00:00Z'))).toBe(1)
  }, 30_000)

  it('ohne Anmeldung bleibt alles auf dem Gerät', async () => {
    server.aktiv = false
    await speichereJahresplan(plan())
    expect(await gleicheJahresplanAb()).toEqual({ art: 'nur-hier' })
    expect(server.tafeln.size).toBe(0)
  })

  it('das Aufräumen der Dateien übergeht Jahrespläne und Kalender (statt abzubrechen)', async () => {
    await speichereKalender(kalender)
    await speichereJahresplan(plan())
    await gleicheJahresplanAb()
    server.dateien.set('cc33dd44', { daten: new Blob([new Uint8Array([1, 2, 3])]), erstellt: '2020-01-01T00:00:00.000Z' })
    expect(await raeumeServerAuf(Date.parse('2026-12-16T00:00:00Z'))).toBe(1)
    expect(server.tafeln.size).toBe(2) // die Zeilen selbst bleiben
  }, 30_000)
})
