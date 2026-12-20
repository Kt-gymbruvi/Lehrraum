// Mindmap an der Tafel (SPEC-maps, Etappe K1): Knopf „Map“ in der rechten Leiste, Anlegen, Unterpunkt/Daneben mit
// Knöpfen und Tastatur, leere Knoten verwerfen, Zuklappen mit Plakette, Löschen mit Unterpunkten, Rückgängig.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { baumAb, plaketten } from '../kern/mindmap.ts'
import { neueSeite, neuesTafelbild, type Element, type Form } from '../kern/modell.ts'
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
    expect(within(dialog).getByRole('button', { name: 'Anlegen' })).toBeDisabled()
    expect(within(dialog).getByLabelText('Concept Map')).toHaveAttribute('aria-disabled', 'true')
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
