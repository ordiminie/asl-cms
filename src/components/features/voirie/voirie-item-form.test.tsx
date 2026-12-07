import {describe, expect, it, vi} from 'vitest'

import {
  fireEvent,
  render,
  screen,
  userEvent,
  waitFor,
} from '@/__tests__/customRender'
import type {VoirieStatusOptionDTO} from '@/services/types/domain/voirie-types'

import type {VoirieItemFormState} from './voirie-form-validation'
import {VoirieItemForm} from './voirie-item-form'

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const STATUSES: VoirieStatusOptionDTO[] = [
  {id: '44444444-4444-4444-8444-444444444441', name: 'À réparer'},
  {id: '44444444-4444-4444-8444-444444444442', name: 'Bon état'},
]

const idle = () =>
  vi.fn(async (): Promise<VoirieItemFormState> => ({status: 'idle'}))

describe('VoirieItemForm — ajout (E1, E2)', () => {
  it('E1 : « Chemin » coché, compteurs à zéro, message facultatif', () => {
    render(<VoirieItemForm statuses={STATUSES} action={idle()} />)

    expect(screen.getByRole('radio', {name: 'Chemin'})).toBeChecked()
    expect(screen.getByRole('radio', {name: 'Portail'})).not.toBeChecked()
    expect(screen.getByText('0 / 80')).toBeInTheDocument()
    expect(screen.getByText('0 / 500')).toBeInTheDocument()
    expect(screen.getByText(/Facultatif/)).toBeInTheDocument()
    expect(
      screen.getByRole('link', {name: '« Statuts de la voirie »'})
    ).toHaveAttribute('href', '/bureau/voirie/statuts')
    expect(
      screen.getByRole('button', {name: 'Ajouter à la liste'})
    ).toBeInTheDocument()
  })

  it('E2 : nom vide et message trop long — résumé, erreurs sous les champs, rien d envoyé', async () => {
    const action = idle()
    render(<VoirieItemForm statuses={STATUSES} action={action} />)

    fireEvent.change(screen.getByRole('textbox', {name: /Message/}), {
      target: {value: 'm'.repeat(523)},
    })
    await userEvent.click(
      screen.getByRole('button', {name: 'Ajouter à la liste'})
    )

    expect(
      await screen.findByText(
        "L'élément n'a pas été enregistré. 3 champs sont à corriger."
      )
    ).toBeInTheDocument()
    expect(
      screen.getAllByText('Indiquez le nom du chemin ou du portail.').length
    ).toBeGreaterThan(0)
    expect(
      screen.getAllByText('23 caractères de trop.').length
    ).toBeGreaterThan(0)
    expect(screen.getAllByText('Choisissez un statut.').length).toBeGreaterThan(
      0
    )
    expect(action).not.toHaveBeenCalled()
  })

  it('garde la saisie après un échec technique', async () => {
    const action = vi.fn(async (): Promise<VoirieItemFormState> => ({
      status: 'failed',
    }))
    render(
      <VoirieItemForm
        statuses={STATUSES}
        action={action}
        initialValues={{
          kind: 'gate',
          name: 'Portail du lavoir',
          statusId: STATUSES[1].id,
          message: 'Serrure changée.',
        }}
      />
    )

    await userEvent.click(
      screen.getByRole('button', {name: 'Ajouter à la liste'})
    )

    expect(
      await screen.findByText(
        "L'élément n'a pas été enregistré. Rien n'est perdu : réessayez."
      )
    ).toBeInTheDocument()
    expect(screen.getByRole('textbox', {name: /Nom/})).toHaveValue(
      'Portail du lavoir'
    )
    expect(screen.getByRole('radio', {name: 'Portail'})).toBeChecked()
    const sent = action.mock.calls[0] as unknown as [unknown, FormData]
    expect(Object.fromEntries(sent[1].entries())).toEqual({
      kind: 'gate',
      name: 'Portail du lavoir',
      statusId: STATUSES[1].id,
      message: 'Serrure changée.',
    })
  })

  it('rend les erreurs renvoyées par le serveur sous leur champ', async () => {
    const action = vi.fn(async (): Promise<VoirieItemFormState> => ({
      status: 'invalid',
      errors: [{field: 'statusId', message: 'Choisissez un statut.'}],
    }))
    render(
      <VoirieItemForm
        statuses={STATUSES}
        action={action}
        initialValues={{
          kind: 'path',
          name: 'Allée',
          statusId: STATUSES[0].id,
          message: '',
        }}
      />
    )

    await userEvent.click(
      screen.getByRole('button', {name: 'Ajouter à la liste'})
    )

    await waitFor(() =>
      expect(
        screen.getAllByText('Choisissez un statut.').length
      ).toBeGreaterThan(0)
    )
  })
})

describe('VoirieItemForm — aucun statut (E4)', () => {
  it('le dit avant le formulaire, renvoie aux statuts, le select est vide', () => {
    render(<VoirieItemForm statuses={[]} action={idle()} />)

    expect(
      screen.getByText(/Aucun statut n'existe : chaque chemin/)
    ).toBeInTheDocument()
    expect(screen.getByText('Aucun statut disponible')).toBeInTheDocument()
    expect(
      screen.getByRole('button', {name: 'Ajouter à la liste'})
    ).toBeEnabled()
  })
})

describe('VoirieItemForm — modification (E3)', () => {
  it('pré-remplit, porte l identifiant, et dit que changer de type place en fin de liste', async () => {
    const action = idle()
    render(
      <VoirieItemForm
        statuses={STATUSES}
        action={action}
        mode="edit"
        itemId="22222222-2222-4222-8222-222222222222"
        initialValues={{
          kind: 'path',
          name: 'Chemin du Moulin-Bas',
          statusId: STATUSES[0].id,
          message: 'Reprise de l enrobé.',
        }}
      />
    )

    expect(screen.getByRole('textbox', {name: /Nom/})).toHaveValue(
      'Chemin du Moulin-Bas'
    )
    expect(screen.getByText('20 / 80')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Passer en « Portail » le place à la fin de la liste des portails.'
      )
    ).toBeInTheDocument()

    await userEvent.click(
      screen.getByRole('button', {name: 'Enregistrer les modifications'})
    )

    const sent = action.mock.calls[0] as unknown as [unknown, FormData]
    expect(sent[1].get('itemId')).toBe('22222222-2222-4222-8222-222222222222')
  })
})
