import {describe, expect, it, vi} from 'vitest'

import {render, screen, userEvent} from '@/__tests__/customRender'

import {DeleteVoirieItemButton} from './delete-voirie-item-button'

const ITEM_ID = '22222222-2222-4222-8222-222222222222'

describe('DeleteVoirieItemButton — E3 (s34)', () => {
  it('demande confirmation avec un bouton qui nomme l acte, puis supprime', async () => {
    const action = vi.fn(async () => ({
      status: 'error' as const,
      message: 'x',
    }))
    render(
      <DeleteVoirieItemButton
        itemId={ITEM_ID}
        name="Chemin du Moulin-Bas"
        kind="path"
        deleteAction={action}
      />
    )

    await userEvent.click(
      screen.getByRole('button', {name: 'Supprimer « Chemin du Moulin-Bas »'})
    )

    expect(
      screen.getByRole('alertdialog', {
        name: 'Supprimer « Chemin du Moulin-Bas » ?',
      })
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Les autres chemins gardent leur ordre/)
    ).toBeInTheDocument()

    await userEvent.click(
      screen.getByRole('button', {name: 'Supprimer le chemin'})
    )

    expect(action).toHaveBeenCalledWith(ITEM_ID)
  })

  it('dit un échec sans quitter la page', async () => {
    const action = vi.fn(async () => ({
      status: 'error' as const,
      message: "La suppression a échoué. Rien n'est perdu : réessayez.",
    }))
    render(
      <DeleteVoirieItemButton
        itemId={ITEM_ID}
        name="Portail du lavoir"
        kind="gate"
        deleteAction={action}
      />
    )

    await userEvent.click(
      screen.getByRole('button', {name: 'Supprimer « Portail du lavoir »'})
    )
    await userEvent.click(
      screen.getByRole('button', {name: 'Supprimer le portail'})
    )

    expect(
      await screen.findByText(
        "La suppression a échoué. Rien n'est perdu : réessayez."
      )
    ).toBeInTheDocument()
  })
})
