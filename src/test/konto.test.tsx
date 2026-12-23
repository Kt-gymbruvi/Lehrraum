// Zwei Lehrkräfte am selben Gerät: jedes Konto hat seinen eigenen Speicher, Abmelden räumt auf.
import 'fake-indexeddb/auto'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { neueKlasse, namenAusText } from '../kern/klassen.ts'
import { neueElementTafel } from './konto-hilfe.ts'
import { Altbestand } from '../klassen/Altbestand.tsx'
import Abmelden from '../konto/Abmelden.tsx'
import { hole } from '../konto/Holen.tsx'
import { abgleichInfo, entsperre, gleicheAb, merkeGeloescht } from '../speicher/abgleich.ts'
import { meldeAbUndRaeumeAuf, sichereAlles, ungesichertes } from '../speicher/abmelden.ts'
import { ladeFarbplaetze, ladeFreieTafel, ladeKlassen, loescheKlasse, merkeFarbplaetze, merkeFreieTafel, schliesseFuerTests, speichereKlasse, speichereTafel } from '../speicher/datenbank.ts'
import { seitenKonto, speicherName } from '../speicher/konto.ts'
import { ladeBund, speichereBund } from '../speicher/schluesselbund.ts'
import { gleicheTafelAb } from '../speicher/tafelabgleich.ts'

const NAME = 'sb-probe-auth-token'
type Zeile = { rev: number; salt?: string; iv: string; daten: string }
const welt = vi.hoisted(() => ({ konten: {} as Record<string, { tresore: Map<string, unknown>; tafeln: Map<string, unknown> }>, netz: true }))
const ich = () => (JSON.parse(localStorage.getItem('sb-probe-auth-token') ?? 'null') as { user: { id: string } } | null)?.user.id ?? null

// Nachgebaute Datenbank unter dem echten server.ts: jedes Konto sieht nur seine Zeilen (wie die Zugriffsregeln)
vi.mock('../speicher/supabase.ts', () => {
  const konto = () => {
    const id = (JSON.parse(localStorage.getItem('sb-probe-auth-token') ?? 'null') as { user: { id: string } } | null)?.user.id
    if (!id) throw new Error('nicht angemeldet')
    return (welt.konten[id] ??= { tresore: new Map(), tafeln: new Map() })
  }
  const client = {
    auth: {
      getSession: async () => ({ data: { session: JSON.parse(localStorage.getItem('sb-probe-auth-token') ?? 'null') } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
      signOut: async () => (localStorage.removeItem('sb-probe-auth-token'), { error: null }),
    },
    from: (tabelle: string) => {
      const m = () => (tabelle === 'lr_tresore' ? konto().tresore : konto().tafeln)
      const spalte = tabelle === 'lr_tresore' ? 'art' : 'tafel'
      const antwort = (tun: () => unknown) => (welt.netz ? { data: tun(), error: null } : { data: null, error: new Error('Failed to fetch') })
      return {
        select: () => ({
          eq: (_: string, w: string) => ({ maybeSingle: async () => antwort(() => m().get(w) ?? null) }),
          like: async (_: string, w: string) => antwort(() => [...m()].filter(([k]) => k.startsWith(w.slice(0, -1).replace(/\\/g, ''))).map(([k, z]) => ({ [spalte]: k, ...(z as object) }))),
        }),
        delete: () => ({ eq: async (_: string, w: string) => antwort(() => m().delete(w)) }),
      }
    },
    rpc: async (fn: string, p: Record<string, unknown>) => {
      if (!welt.netz) return { data: null, error: new Error('Failed to fetch') }
      const [m, id] = fn === 'lr_tresor_speichern' ? [konto().tresore, p.p_art as string] : [konto().tafeln, p.p_tafel as string]
      const rev = (m.get(id) as { rev: number } | undefined)?.rev ?? 0
      if (rev !== p.p_rev_erwartet) return { data: null, error: new Error('konflikt') }
      m.set(id, { rev: rev + 1, salt: p.p_salt, iv: p.p_iv, daten: p.p_daten })
      return { data: rev + 1, error: null }
    },
    storage: { from: () => ({ list: async () => ({ data: [], error: null }), upload: async () => ({ error: null }), remove: async () => ({ error: null }) }) },
  }
  return { supabase: client, db: () => client }
})

const melde = async (id: string | null) => {
  if (id) localStorage.setItem(NAME, JSON.stringify({ access_token: 'x', user: { id } }))
  else localStorage.removeItem(NAME)
  await schliesseFuerTests() // wie ein Neuladen der Seite
}
const klasse = (bezeichnung: string) => ({ ...neueKlasse({ bezeichnung, fach: 'Biologie', jahrgang: '7' }), schueler: namenAusText('Muster, Anna') })
const namen = async () => (await ladeKlassen()).map((k) => k.bezeichnung)

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://probe.example.test')
  welt.konten = {}
  welt.netz = true
})
afterEach(() => vi.unstubAllEnvs())

describe('Speicher je Konto', () => {
  it('zeigt der zweiten Lehrkraft und ohne Anmeldung nichts von der ersten', async () => {
    await melde('ada')
    await speichereKlasse(klasse('7a'))
    expect(await speicherName()).toBe('lehrraum')
    await melde(null)
    expect(await speicherName()).toBe('lehrraum-ohne-konto')
    expect(await namen()).toEqual([])
    await melde('ben')
    expect(await speicherName()).toBe('lehrraum-konto-ben')
    expect(await namen()).toEqual([])
    await melde('ada')
    expect(await namen()).toEqual(['7a'])
  })

  it('lädt nichts von Ada in Bens Konto, und Ben kann bei Ada nichts löschen', async () => {
    await melde('ada')
    await entsperre('ada-geheim', { neu: true })
    const k = klasse('7a')
    await speichereKlasse(k)
    await gleicheAb()
    const vorher = JSON.stringify(welt.konten.ada.tresore.get('klassen'))
    await melde('ben')
    expect(await ladeBund()).toBeNull() // Adas Schlüsselbund gilt für Ben nicht
    await entsperre('ben-geheim', { neu: true })
    expect(abgleichInfo().stand).toBe('bereit')
    expect(await namen()).toEqual([])
    await merkeGeloescht(k.id)
    await gleicheAb()
    expect(JSON.stringify(welt.konten.ada.tresore.get('klassen'))).toBe(vorher)
    await melde('ada')
    await entsperre('ada-geheim')
    expect(await namen()).toEqual(['7a'])
  })

  it('schreibt nicht in ein Konto, das sich erst nach dem Laden der Seite angemeldet hat', async () => {
    await melde('ada')
    await entsperre('ada-geheim', { neu: true })
    await speichereKlasse(klasse('7a'))
    localStorage.setItem(NAME, JSON.stringify({ access_token: 'x', user: { id: 'ben' } })) // Seite noch nicht neu geladen
    expect(seitenKonto()).toBe('ada')
    await gleicheAb()
    expect(welt.konten.ben).toBeUndefined()
    expect(await gleicheTafelAb('frei', neueElementTafel())).toEqual({ art: 'nur-hier' })
  })
})

describe('Altbestand aus der Zeit vor der Trennung', () => {
  const alt = async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '') // wie die frühere Fassung: ein Speicher für alle
    await schliesseFuerTests()
    const k = klasse('7a')
    await speichereKlasse(k)
    vi.stubEnv('VITE_SUPABASE_URL', 'https://probe.example.test')
    return k
  }

  it('erkennt am Server, wem er gehört', async () => {
    const k = await alt()
    welt.konten.ada = { tresore: new Map(), tafeln: new Map([['k-' + k.id, { rev: 1, iv: '', daten: '' } satisfies Zeile]]) }
    await melde('ben')
    expect(await namen()).toEqual([])
    await melde('ada')
    expect(await namen()).toEqual(['7a'])
    expect(localStorage.getItem('lehrraum-altbestand')).toBe('ada')
  })

  it('fragt, wenn es sich nicht feststellen lässt, und zeigt vorher nichts', async () => {
    await alt()
    await melde('ada')
    expect(await namen()).toEqual([])
    const neu = vi.fn()
    render(<Altbestand neuLaden={neu} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Meinem Konto zuordnen' }))
    expect(document.body.textContent).not.toContain('7a')
    await userEvent.click(screen.getByRole('button', { name: 'Ja, meine Klassen' }))
    await vi.waitFor(() => expect(neu).toHaveBeenCalled())
    await melde('ada')
    expect(await namen()).toEqual(['7a'])
  })

  it('erkennt ihn ohne Netz daran, dass seit der Anmeldung etwas geändert wurde – sonst bleibt er verborgen', async () => {
    await alt()
    welt.netz = false
    await melde('ada')
    expect(await namen()).toEqual([])
    expect(localStorage.getItem('lehrraum-altbestand')).toBeNull()
    expect(localStorage.getItem('lehrraum-altbestand-nein:ada')).toBeNull() // beim nächsten Mal wieder prüfen
    await melde('ada')
    localStorage.setItem(NAME, JSON.stringify({ access_token: 'x', user: { id: 'ada', last_sign_in_at: '2026-01-01T08:00:00.123456Z' } }))
    expect(await namen()).toEqual(['7a'])
  })
})

describe('Abmelden', () => {
  it('sichert Klassen und Tafeln, leert dann das Gerät und behält die Farben', async () => {
    await melde('ada')
    await entsperre('ada-geheim', { neu: true })
    await speichereKlasse(klasse('7a'))
    const t = neueElementTafel()
    await speichereTafel(t)
    await merkeFreieTafel(t.id)
    await merkeFarbplaetze(['#123456'])
    const farben = await ladeFarbplaetze()
    expect(await ungesichertes()).toEqual(['Änderungen an Klassen', '1 Tafel'])
    expect(await sichereAlles()).toEqual([])
    expect(await meldeAbUndRaeumeAuf()).toBe(true)
    expect(ich()).toBeNull()
    expect(await namen()).toEqual([])
    expect(await ladeFreieTafel()).toBeNull()
    expect(await ladeFarbplaetze()).toEqual(farben)
    // beim nächsten Anmelden kommt alles zurück
    await melde('ada')
    await entsperre('ada-geheim')
    expect(await namen()).toEqual(['7a'])
    expect(welt.konten.ada.tafeln.has('frei')).toBe(true)
  })

  it('holt nach dem nächsten Anmelden die Klassen für die Startseite, ohne dass „Meine Klassen“ geöffnet wird', async () => {
    await melde('ada')
    await entsperre('ada-geheim', { neu: true })
    await speichereKlasse(klasse('7a'))
    await sichereAlles()
    const bund = await ladeBund()
    await meldeAbUndRaeumeAuf()
    await melde('ada')
    const sag = vi.fn()
    await hole(sag) // noch ohne Passwort
    expect(sag.mock.calls).toEqual([['fehler']])
    await speichereBund(bund!.basis) // wie nach der Passworteingabe auf der Startseite
    sag.mockClear()
    await hole(sag)
    expect(sag.mock.calls).toEqual([['klassen'], ['fertig']])
    expect(await namen()).toEqual(['7a'])
  })

  it('warnt ohne Verbindung, löscht nichts und meldet trotzdem ab', async () => {
    await melde('ada')
    await entsperre('ada-geheim', { neu: true })
    await speichereKlasse(klasse('7a'))
    welt.netz = false
    const fertig = vi.fn()
    render(<Abmelden fertig={fertig} />)
    expect(await screen.findByText(/Noch nicht gesichert: Änderungen an Klassen/)).toBeInTheDocument()
    expect(ich()).toBe('ada')
    await userEvent.click(screen.getByRole('button', { name: 'Jetzt abmelden' }))
    await vi.waitFor(() => expect(fertig).toHaveBeenCalled())
    expect(ich()).toBeNull()
    await melde('ada')
    expect(await namen()).toEqual(['7a'])
  })

  it('hält auch gelöschte Klassen fest, bis der Server davon weiß', async () => {
    await melde('ada')
    await entsperre('ada-geheim', { neu: true })
    const k = klasse('7a')
    await speichereKlasse(k)
    await gleicheAb()
    expect(await ungesichertes()).toEqual([])
    await merkeGeloescht(k.id)
    await loescheKlasse(k)
    expect(await ungesichertes()).toEqual(['Änderungen an Klassen'])
  })
})
