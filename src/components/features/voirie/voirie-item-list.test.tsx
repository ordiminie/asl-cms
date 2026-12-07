import {describe, expect, it, vi} from 'vitest'

import {render, screen, userEvent, within} from '@/__tests__/customRender'
import type {BureauVoirieItemDTO} from '@/services/types/domain/voirie-types'

import {VoirieItemList} from './voirie-item-list'

const item = (id: string, rank: number, name: string): BureauVoirieItemDTO => ({
  id,
  kind: 'path',
  rank,
  name,
  statusId: 's1',
  statusName: 'Bon état',
  message: null,
})

const ITEMS = [
  item('p1', 0, 'Allée des Mésanges'),
  item('p2', 1, 'Chemin du Moulin-Bas'),
]

const names = () =>
  screen
    .getAllByRole('listitem')
    .map((row) => within(row).getAllByText(/Allée|Chemin/)[0].textContent)

describe('VoirieItemList — une liste ordonnable (s34)', () => {
  it('« Descendre » écrit l ordre de cette seule liste, avec son type', async () => {
    const reorder = vi.fn(async () => ({status: 'ok' as const}))
    render(<VoirieItemList kind="path" items={ITEMS} reorderAction={reorder} />)

    await userEvent.click(screen.getAllByRole('button', {name: 'Descendre'})[0])

    expect(reorder).toHaveBeenCalledWith('path', ['p2', 'p1'])
    expect(names()).toEqual(['Chemin du Moulin-Bas', 'Allée des Mésanges'])
  })

  it('un ordre refusé remet l ordre précédent et le dit au-dessus de la liste', async () => {
    const reorder = vi.fn(async () => ({
      status: 'error' as const,
      message: 'refus',
    }))
    render(<VoirieItemList kind="path" items={ITEMS} reorderAction={reorder} />)

    await userEvent.click(screen.getAllByRole('button', {name: 'Descendre'})[0])

    expect(
      await screen.findByText("L'ordre des chemins n'a pas pu être enregistré.")
    ).toBeInTheDocument()
    expect(names()).toEqual(['Allée des Mésanges', 'Chemin du Moulin-Bas'])
  })

  it('vide : le dit, avec une action outline', () => {
    render(<VoirieItemList kind="gate" items={[]} reorderAction={vi.fn()} />)

    expect(
      screen.getByRole('heading', {level: 2, name: 'Portails (0)'})
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', {name: 'Ajouter le premier portail'})
    ).toHaveAttribute('href', '/bureau/voirie/nouveau')
  })
})
