// Mindmap und Concept Map an der Tafel (SPEC-maps, Etappen K1 und K2): Knopf „Map“ in der rechten Leiste, Anlegen, Unterpunkt/Daneben mit
// Knöpfen und Tastatur, leere Knoten verwerfen, Zuklappen mit Plakette, Löschen mit Unterpunkten, Rückgängig.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fuerSchueler } from '../kern/blatt.ts'
import { neueConceptMap, verbindeBefehl } from '../kern/conceptmap.ts'
import { baumAb, plaketten } from '../kern/mindmap.ts'
import { neueSeite, neuesTafelbild, type Abschnitt, type Element, type Form, type Verbinder } from '../kern/modell.ts'
import { ladeLetzteTafel, speichereTafel } from '../speicher/datenbank.ts'
import Tafel from '../tafel/Tafel.tsx'
import { vergissStift } from '../tafel/Zeichenflaeche.tsx'

beforeAll(() => {
  const ctx = new Proxy({}, { get: () => () => undefined, set: () => true })
  HTMLCanvasElement.prototype.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext']
  globalThis.Path2D = class {} as unknown as typeof Path2D
  HTMLElement.prototype.setPointerCapture = () => undefined
})
beforeEach(vergissStift)

const bereit = () => screen.findByText('Auf diesem Gerät gespeichert')
const elemente = async () => (await ladeLetzteTafel())!.seiten[0].elemente
const kernIn = (el: Element[]) => el.find((e): e is Form => e.art === 'form' && e.map === 'kern')!
const knopf = (name: string) => screen.getByRole('button', { name })
const auf = async (el: Element[] = []) => {
  await speichereTafel({ ...neuesTafelbild(), seiten: [neueSeite(el)] })
  render(<Tafel />)
  await bereit()
}
const feld = () => screen.findByRole('textbox', { name: 'Text in der Form' })

describe('Knopf „Map“', () => {
  it('steht in der rechten Leiste unter „Hintergrund“ und legt eine Mindmap mit dem Thema in die Mitte', async () => {
    const nutzer = userEvent.setup()
    await auf()
    const leiste = screen.getByRole('complementary', { name: 'Unterrichtswerkzeuge' })
    const namen = within(leiste).getAllByRole('button').map((b) => b.getAttribute('aria-label'))
    expect(namen.indexOf('Map')).toBe(namen.indexOf('Hintergrund') + 1)
    await nutzer.click(knopf('Map'))
    const dialog = screen.getByRole('dialog', { name: 'Map anlegen' })
    expect(within(within(dialog).getByRole('form', { name: 'Mindmap' })).getByRole('button', { name: 'Anlegen' })).toBeDisabled()
    expect(within(within(dialog).getByRole('form', { name: 'Concept Map' })).getByRole('button', { name: 'Anlegen' })).toBeEnabled()
    await nutzer.type(within(dialog).getByLabelText('Thema'), 'Fotosynthese{Enter}')
    await waitFor(async () => expect(kernIn(await elemente())).toBeTruthy())
    expect(kernIn(await elemente())).toMatchObject({ text: 'Fotosynthese', form: 'pille', gefuellt: true })
    expect(screen.queryByRole('dialog', { name: 'Map anlegen' })).toBeNull()
    // Der Kern ist ausgewählt: an der Auswahl steht „+ Ast“ (mit Beschriftung), kein „Daneben“
    expect(knopf('+ Ast')).toHaveTextContent('Ast')
    expect(screen.queryByRole('button', { name: '+ Daneben' })).toBeNull()
  })
})

describe('Mindmap bauen', () => {
  it('„+ Ast“ öffnet sofort das Schreibfeld; Tab legt einen Unterpunkt an, Eingabe einen daneben, leer verlassen verwirft', async () => {
    const nutzer = userEvent.setup()
    await auf()
    await nutzer.click(knopf('Map'))
    await nutzer.type(screen.getByLabelText('Thema'), 'Zelle{Enter}')
    await nutzer.click(await screen.findByRole('button', { name: '+ Ast' }))
    await nutzer.type(await feld(), 'Organellen')
    await nutzer.keyboard('{Tab}')
    await nutzer.type(await feld(), 'Mitochondrium')
    await nutzer.keyboard('{Enter}')
    await nutzer.type(await feld(), 'Chloroplast')
    await nutzer.keyboard('{Enter}') // noch ein Geschwister – leer gelassen …
    await feld()
    await nutzer.keyboard('{Escape}') // … und verworfen
    await waitFor(async () => {
      const el = await elemente()
      const b = baumAb(el, kernIn(el))
      const texte = (id: string) => (b.kinder.get(id) ?? []).map((k) => b.knoten.get(k)!.text)
      expect(texte(b.kern.id)).toEqual(['Organellen'])
      expect(texte(b.kinder.get(b.kern.id)![0])).toEqual(['Mitochondrium', 'Chloroplast'])
      expect(b.knoten.size).toBe(4) // kein leerer Knoten übrig
    })
    // Rückgängig nimmt den letzten echten Schritt (Text von „Chloroplast“), nicht den verworfenen leeren Knoten
    await nutzer.click(knopf('Rückgängig'))
    await waitFor(async () => {
      const el = await elemente()
      const b = baumAb(el, kernIn(el))
      expect([...b.knoten.values()].map((f) => f.text ?? '')).toContain('')
    })
  })

  it('Zuklappen zeigt eine Plakette; Antippen der Plakette klappt wieder auf; Löschen nimmt Unterpunkte mit', async () => {
    const nutzer = userEvent.setup()
    await auf()
    await nutzer.click(knopf('Map'))
    await nutzer.type(screen.getByLabelText('Thema'), 'Thema{Enter}')
    await nutzer.click(await screen.findByRole('button', { name: '+ Ast' }))
    await nutzer.type(await feld(), 'A')
    await nutzer.keyboard('{Tab}')
    await nutzer.type(await feld(), 'A1')
    await nutzer.keyboard('{Enter}')
    await nutzer.type(await feld(), 'A2')
    fireEvent.blur(await feld())
    let el: Element[] = []
    await waitFor(async () => {
      el = await elemente()
      expect(baumAb(el, kernIn(el)).knoten.size).toBe(4)
    })
    const b = baumAb(el, kernIn(el))
    const a = b.kinder.get(b.kern.id)![0]
    // A auswählen (über die Seite: Auswahl setzen durch Tipp auf A)
    const fa = b.knoten.get(a)!
    // Tafel-Ansicht: Kamera bei 0/0, Zoom 1 in der Testumgebung – Tafel-Koordinaten = Bildschirm
    const tipp = (x: number, y: number) => {
      fireEvent.pointerDown(screen.getByTestId('zeichenflaeche'), { pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: y })
      fireEvent.pointerUp(screen.getByTestId('zeichenflaeche'), { pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: y })
    }
    const kam = (await ladeLetzteTafel())!.kamera
    const bild = (x: number, y: number): [number, number] => [kam.x + x * kam.zoom, kam.y + y * kam.zoom]
    tipp(...bild((fa.x1 + fa.x2) / 2, (fa.y1 + fa.y2) / 2))
    await nutzer.click(await screen.findByRole('button', { name: 'Zuklappen' }))
    await waitFor(async () => expect(((await elemente()).find((e) => e.id === a) as Form).zu).toBe(true))
    const p = plaketten(await elemente())[0]
    expect(p.n).toBe(2)
    // Plakette antippen (mit dem Stift-Werkzeug): klappt auf
    fireEvent.keyDown(window, { key: 'p' })
    tipp(...bild(p.x, p.y))
    await waitFor(async () => expect(((await elemente()).find((e) => e.id === a) as Form).zu).toBeUndefined())
    // A löschen: A1 und A2 gehen mit
    await nutzer.click(knopf('Auswahl'))
    tipp(...bild((fa.x1 + fa.x2) / 2, (fa.y1 + fa.y2) / 2))
    await screen.findByRole('button', { name: '+ Unterpunkt' })
    fireEvent.keyDown(window, { key: 'Delete' })
    await waitFor(async () => {
      const danach = await elemente()
      expect(danach.filter((e) => e.art === 'form')).toHaveLength(1)
      expect(danach.filter((e) => e.art === 'verbinder')).toHaveLength(0)
    })
  })
})

describe('Mindmap umhängen', () => {
  it('Knoten auf einen anderen ziehen und loslassen: wird dort Unterpunkt (mit seinen Unterpunkten)', async () => {
    const nutzer = userEvent.setup()
    await auf()
    await nutzer.click(knopf('Map'))
    await nutzer.type(screen.getByLabelText('Thema'), 'Ökologie{Enter}')
    await nutzer.click(await screen.findByRole('button', { name: '+ Ast' }))
    await nutzer.type(await feld(), 'Interspezifisch')
    await nutzer.keyboard('{Tab}')
    await nutzer.type(await feld(), 'Symbiose')
    fireEvent.blur(await feld())
    let el: Element[] = []
    await waitFor(async () => {
      el = await elemente()
      expect(baumAb(el, kernIn(el)).knoten.size).toBe(3)
    })
    // zweiter Hauptast über den Kern
    const kam0 = (await ladeLetzteTafel())!.kamera
    const bild = (x: number, y: number): [number, number] => [kam0.x + x * kam0.zoom, kam0.y + y * kam0.zoom]
    const zf = () => screen.getByTestId('zeichenflaeche')
    const tipp = (x: number, y: number) => {
      fireEvent.pointerDown(zf(), { pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: y })
      fireEvent.pointerUp(zf(), { pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: y })
    }
    const k = kernIn(el)
    tipp(...bild((k.x1 + k.x2) / 2, (k.y1 + k.y2) / 2))
    await nutzer.click(await screen.findByRole('button', { name: '+ Ast' }))
    await nutzer.type(await feld(), 'Biotisch')
    fireEvent.blur(await feld())
    await waitFor(async () => {
      el = await elemente()
      expect(baumAb(el, kernIn(el)).knoten.size).toBe(4)
    })
    const b = baumAb(el, kernIn(el))
    const name = (t: string) => [...b.knoten.values()].find((f) => f.text === t)!
    const inter = name('Interspezifisch')
    const bio = name('Biotisch')
    // Interspezifisch auf Biotisch ziehen
    const kam = (await ladeLetzteTafel())!.kamera
    const zuBild = (x: number, y: number): [number, number] => [kam.x + x * kam.zoom, kam.y + y * kam.zoom]
    const [sx, sy] = zuBild((inter.x1 + inter.x2) / 2, (inter.y1 + inter.y2) / 2)
    const [zx, zy] = zuBild((bio.x1 + bio.x2) / 2, (bio.y1 + bio.y2) / 2)
    fireEvent.pointerDown(zf(), { pointerId: 3, pointerType: 'mouse', button: 0, clientX: sx, clientY: sy })
    fireEvent.pointerMove(zf(), { pointerId: 3, pointerType: 'mouse', button: 0, buttons: 1, clientX: (sx + zx) / 2, clientY: (sy + zy) / 2 })
    fireEvent.pointerMove(zf(), { pointerId: 3, pointerType: 'mouse', button: 0, buttons: 1, clientX: zx, clientY: zy })
    fireEvent.pointerUp(zf(), { pointerId: 3, pointerType: 'mouse', button: 0, clientX: zx, clientY: zy })
    await waitFor(async () => {
      const danach = await elemente()
      const nb = baumAb(danach, kernIn(danach))
      expect(nb.eltern.get(inter.id)).toBe(bio.id)
      const sym = [...nb.knoten.values()].find((f) => f.text === 'Symbiose')!
      expect(nb.eltern.get(sym.id)).toBe(inter.id)
    })
  })
})

describe('Concept Map', () => {
  const tippAuf = async (f: Form) => {
    const kam = (await ladeLetzteTafel())!.kamera
    const x = kam.x + ((f.x1 + f.x2) / 2) * kam.zoom
    const y = kam.y + ((f.y1 + f.y2) / 2) * kam.zoom
    fireEvent.pointerDown(screen.getByTestId('zeichenflaeche'), { pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: y })
    fireEvent.pointerUp(screen.getByTestId('zeichenflaeche'), { pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: y })
  }
  const anlegen = async (nutzer: ReturnType<typeof userEvent.setup>) => {
    await nutzer.click(knopf('Map'))
    const form = within(screen.getByRole('dialog', { name: 'Map anlegen' })).getByRole('form', { name: 'Concept Map' })
    await nutzer.type(within(form).getByLabelText('Leitfrage (optional)'), 'Wie entsteht Zucker?')
    await nutzer.type(within(form).getByLabelText('Begriffe (einer pro Zeile, optional)'), 'Licht{Enter}Glucose{Enter}Wasser')
    expect(within(form).getByText('3 Begriffe für den Begriffspool')).toBeTruthy()
    await nutzer.click(within(form).getByRole('button', { name: 'Anlegen' }))
    let el: Element[] = []
    await waitFor(async () => {
      el = await elemente()
      expect(el.filter((e) => e.art === 'form')).toHaveLength(3)
    })
    return el
  }

  it('legt Abschnitt mit Leitfrage und Begriffspool an – ein Rückgängig nimmt alles zurück', async () => {
    const nutzer = userEvent.setup()
    await auf()
    const el = await anlegen(nutzer)
    expect(el[0]).toMatchObject({ art: 'abschnitt', titel: 'Wie entsteht Zucker?', map: 'concept' })
    expect(el.filter((e): e is Form => e.art === 'form').map((f) => f.text)).toEqual(['Licht', 'Glucose', 'Wasser'])
    await nutzer.click(knopf('Rückgängig'))
    await waitFor(async () => expect(await elemente()).toHaveLength(0))
  })

  it('„Verbinden“, Tipp auf den Zielbegriff: Pfeil; Vorschlag antippen beschriftet ihn; Esc bricht „Verbinden“ ab', async () => {
    const nutzer = userEvent.setup()
    await auf()
    const el = await anlegen(nutzer)
    const [licht, glucose, wasser] = el.filter((e): e is Form => e.art === 'form')
    await tippAuf(licht)
    await nutzer.click(await screen.findByRole('button', { name: 'Verbinden' }))
    await tippAuf(glucose)
    const vorschlaege = await screen.findByRole('group', { name: 'Vorschläge für das Verbindungswort' })
    expect(screen.getByRole('textbox', { name: 'Beschriftung des Verbinders' })).toBeTruthy()
    await nutzer.click(within(vorschlaege).getByRole('button', { name: 'bewirkt' }))
    await waitFor(async () => {
      const v = (await elemente()).filter((e): e is Verbinder => e.art === 'verbinder')
      expect(v).toHaveLength(1)
      expect(v[0]).toMatchObject({ von: licht.id, nach: glucose.id, beschriftung: 'bewirkt' })
    })
    expect(screen.queryByRole('group', { name: 'Vorschläge für das Verbindungswort' })).toBeNull()
    // Wie Safari am iPad: nur Aufsetzen mit dem Finger, danach verliert das Feld den Fokus, kein „click“ – das Wort gilt trotzdem
    await tippAuf(glucose)
    await nutzer.click(await screen.findByRole('button', { name: 'Verbinden' }))
    await tippAuf(licht)
    const gruppe = await screen.findByRole('group', { name: 'Vorschläge für das Verbindungswort' })
    fireEvent.pointerDown(within(gruppe).getByRole('button', { name: 'hemmt' }), { pointerId: 2, pointerType: 'touch', button: 0 })
    const offen = screen.queryByRole('textbox', { name: 'Beschriftung des Verbinders' })
    if (offen) fireEvent.blur(offen)
    await waitFor(async () => {
      const v = (await elemente()).filter((e): e is Verbinder => e.art === 'verbinder')
      expect(v.find((x) => x.von === glucose.id)?.beschriftung).toBe('hemmt')
    })
    // Abbrechen: Verbinden, Esc, Tipp auf einen Begriff → kein neuer Pfeil
    await tippAuf(wasser)
    await nutzer.click(await screen.findByRole('button', { name: 'Verbinden' }))
    fireEvent.keyDown(window, { key: 'Escape' })
    await tippAuf(licht)
    await screen.findByRole('button', { name: 'Verbinden' })
    expect((await elemente()).filter((e) => e.art === 'verbinder')).toHaveLength(2)
    // „Aufräumen“ steht an jedem Begriff der Map
    expect(knopf('Aufräumen')).toBeTruthy()
    expect((await elemente()).find((e): e is Abschnitt => e.art === 'abschnitt')?.map).toBe('concept')
  })
})

describe('Concept Map auf dem Schülergerät (K3)', () => {
  const schuelerSeite = (el: Element[]) => fuerSchueler({ ...neueSeite(), elemente: el }, 'a4-quer')
  const modus = (seite: ReturnType<typeof neueSeite>) => ({ seite, titel: '7b', beiAenderung: () => undefined, maxBilder: 8, speicherText: 'Gespeichert' })

  it('startet mit der Auswahl und zeigt, was noch fehlt', async () => {
    const m = neueConceptMap('Wie baut die Pflanze Zucker auf?', ['Licht', 'Glucose', 'Wasser'], [400, 300])
    const pfeil = verbindeBefehl(m.elemente, m.begriffe[0].id, m.begriffe[1].id)!.verbinder
    render(<Tafel gast schueler={modus(schuelerSeite([...m.elemente, pfeil]))} />)
    expect(await screen.findByText('Noch 1 Begriff ohne Pfeil · 1 Pfeil ohne Wort')).toBeInTheDocument()
    expect(knopf('Auswahl')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('button', { name: 'Map' })).toBeNull()
  })

  it('ohne Concept Map: Stift wie bisher, keine Zeile', async () => {
    render(<Tafel gast schueler={modus(schuelerSeite([]))} />)
    await screen.findByText('Gespeichert')
    expect(knopf('Stift')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText(/ohne Pfeil|Begriffe verbunden/)).toBeNull()
  })
})

describe('Concept Map: Begriff andocken', () => {
  const lege = async () => {
    const m = neueConceptMap('Leitfrage', ['Licht', 'Glucose', 'Wasser'], [400, 300])
    const [a, b] = m.begriffe
    // b in die Arbeitsfläche
    const b2 = { ...b, x1: b.x1 + 500, x2: b.x2 + 500, y1: b.y1 + 120, y2: b.y2 + 120 }
    await auf(m.elemente.map((e) => (e.id === b.id ? b2 : e)))
    fireEvent.click(knopf('Auswahl'))
    const kam = (await ladeLetzteTafel())!.kamera
    const bild = (x: number, y: number): [number, number] => [kam.x + x * kam.zoom, kam.y + y * kam.zoom]
    const start = bild((a.x1 + a.x2) / 2, (a.y1 + a.y2) / 2)
    // Mitte von a knapp rechts neben b
    const ziel = bild(b2.x2 + 8 + (a.x2 - a.x1) / 2, (b2.y1 + b2.y2) / 2)
    const zf = () => screen.getByTestId('zeichenflaeche')
    const p = (x: number, y: number) => ({ pointerId: 4, pointerType: 'mouse', button: 0, buttons: 1, clientX: x, clientY: y })
    fireEvent.pointerDown(zf(), p(...start))
    fireEvent.pointerMove(zf(), p((start[0] + ziel[0]) / 2, (start[1] + ziel[1]) / 2))
    fireEvent.pointerMove(zf(), p(...ziel))
    return { a, b: b2, los: () => fireEvent.pointerUp(zf(), p(...ziel)) }
  }

  it('nah gezogen und kurz gehalten: Pfeil zum Ziel, Begriff rückt auf Abstand, Wortvorschläge gehen auf', async () => {
    const { a, b, los } = await lege()
    await new Promise((r) => setTimeout(r, 650))
    los()
    await screen.findByRole('group', { name: 'Vorschläge für das Verbindungswort' })
    fireEvent.blur(screen.getByRole('textbox', { name: 'Beschriftung des Verbinders' }))
    await waitFor(async () => {
      const el = await elemente()
      const v = el.find((e): e is Verbinder => e.art === 'verbinder')!
      expect(v).toMatchObject({ von: a.id, nach: b.id })
      const a2 = el.find((e) => e.id === a.id) as Form
      const luecke = Math.min(a2.x1, a2.x2) - Math.max(b.x1, b.x2) // Rahmen mit Strichbreite: 170 + 3
      expect(luecke).toBeGreaterThan(165)
      expect(luecke).toBeLessThan(180)
    })
  })

  it('nur vorbeigezogen (ohne Halten): kein Pfeil, der Begriff liegt einfach da', async () => {
    const { a, los } = await lege()
    los()
    await waitFor(async () => {
      const el = await elemente()
      expect((el.find((e) => e.id === a.id) as Form).x1).not.toBe(a.x1)
    })
    expect((await elemente()).some((e) => e.art === 'verbinder')).toBe(false)
    expect(screen.queryByRole('group', { name: 'Vorschläge für das Verbindungswort' })).toBeNull()
  })
})
