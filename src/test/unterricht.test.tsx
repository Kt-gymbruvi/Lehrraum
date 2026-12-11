import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Unterrichtwahl } from '../tafel/Unterrichtwahl.tsx'

vi.mock('../speicher/lernangebote.ts', () => ({
  ladeLernangebote: async () => ({
    angebote: [
      { ordner: 'blut', titel: 'Blut und Kreislauf', fach: 'bio', stufen: ['10'], text: 'Herz' },
      { ordner: 'zellatmung', titel: 'Zellatmung', fach: 'bio', stufen: ['sek2'] },
    ],
    faecher: [],
    stufen: [],
  }),
}))

describe('Knopf „Unterricht“ in der Kopfzeile', () => {
  let oeffne: ReturnType<typeof vi.spyOn>
  beforeEach(() => {
    oeffne = vi.spyOn(window, 'open').mockReturnValue(null)
  })
  afterEach(() => oeffne.mockRestore())

  it('in der Klassentafel: Klassenfunk mit und ohne Mitmachen, Quizzo – kein doppeltes „Mitmachen“ (dafür gibt es den Knopf)', async () => {
    const mitmachen = vi.fn()
    render(<Unterrichtwahl klassenName="10G1" beiMitmachen={mitmachen} />)
    const nutzer = userEvent.setup()
    await nutzer.click(screen.getByRole('button', { name: 'Unterricht' }))
    const feld = screen.getByRole('dialog', { name: 'Unterricht' })
    expect(within(feld).queryByRole('button', { name: /^Mitmachen/ })).toBeNull()
    await nutzer.click(within(feld).getByRole('button', { name: /Klassenfunk mit Mitmachen/ }))
    expect(mitmachen).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
    await nutzer.click(screen.getByRole('button', { name: 'Unterricht' }))
    await nutzer.click(screen.getByRole('button', { name: /Klassenfunk allein/ }))
    expect(oeffne).toHaveBeenLastCalledWith('/Klassenfunk/#/leiten', '_blank', 'noopener')
    await nutzer.click(screen.getByRole('button', { name: 'Unterricht' }))
    await nutzer.click(screen.getByRole('button', { name: /Quizzo/ }))
    expect(oeffne).toHaveBeenLastCalledWith('/Quizzo/#/leiten', '_blank', 'noopener')
  })

  it('in der freien Tafel ohne Mitmachen', async () => {
    render(<Unterrichtwahl />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Unterricht' }))
    expect(screen.queryByRole('button', { name: /^Mitmachen/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Klassenfunk mit Mitmachen/ })).toBeNull()
    expect(screen.getByRole('button', { name: /^Klassenfunk/ })).toBeInTheDocument()
  })

  it('Lernangebot am Beamer: passend zum Jahrgang, abschaltbar, öffnet im neuen Tab mit Leiste', async () => {
    render(<Unterrichtwahl klassenName="10G1" beiMitmachen={() => undefined} />)
    const nutzer = userEvent.setup()
    await nutzer.click(screen.getByRole('button', { name: 'Unterricht' }))
    await nutzer.click(screen.getByRole('button', { name: /Lernangebot am Beamer/ }))
    const liste = await screen.findByRole('list', { name: 'Lernangebote' })
    expect(within(liste).queryByText('Zellatmung')).toBeNull()
    await nutzer.click(screen.getByRole('checkbox', { name: /Jahrgang/ }))
    await waitFor(() => expect(within(liste).getByText('Zellatmung')).toBeInTheDocument())
    await nutzer.click(within(liste).getByRole('button', { name: /Blut und Kreislauf/ }))
    expect(oeffne).toHaveBeenLastCalledWith('/lernen/blut/', '_blank', 'noopener')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
