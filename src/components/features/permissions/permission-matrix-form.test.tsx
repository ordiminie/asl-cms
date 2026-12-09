import {describe, expect, it, vi} from 'vitest'

import {render, screen, userEvent, waitFor} from '@/__tests__/customRender'
import type {PermissionMatrixFormState} from '@/app/[locale]/(bureau)/bureau/droits/actions'
import {buildPermissionMatrix} from '@/services/rules/action-permission-rules'
import {
  ACTION_MATRIX,
  ActionRoleOverride,
} from '@/services/types/domain/action-matrix-types'
import {ACTION_REGISTRY} from '@/services/types/domain/action-registry-types'
import {OrganizationRole} from '@/services/types/domain/organization-types'

import {
  PermissionMatrixForm,
  PermissionMatrixSaveAction,
} from './permission-matrix-form'

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const groupsWith = (overrides: ActionRoleOverride[] = []) =>
  buildPermissionMatrix(ACTION_REGISTRY, ACTION_MATRIX, overrides, [])

const saved = (): PermissionMatrixSaveAction =>
  vi.fn(async (): Promise<PermissionMatrixFormState> => ({
    success: true,
    message: 'Droits enregistrés.',
    details: ['Le Bureau peut désormais : « Modifier les droits par rôle ».'],
  }))

const renderForm = ({
  overrides = [],
  viewerRole = 'owner',
  saveAction = saved(),
}: {
  overrides?: ActionRoleOverride[]
  viewerRole?: OrganizationRole
  saveAction?: PermissionMatrixSaveAction
} = {}) => {
  render(
    <PermissionMatrixForm
      groups={groupsWith(overrides)}
      viewerRole={viewerRole}
      saveAction={saveAction}
    />
  )
  return saveAction
}

const submitButton = () =>
  screen.getByRole('button', {name: 'Enregistrer les droits'})

describe('PermissionMatrixForm — etat nominal (A)', () => {
  it('affiche les 26 lignes au defaut, sans badge ni changement', () => {
    renderForm()

    expect(screen.getAllByRole('rowheader')).toHaveLength(26)
    expect(screen.queryByText('Modifié')).toBeNull()
    expect(screen.getByText('Aucun changement à enregistrer.')).toHaveAttribute(
      'aria-live',
      'polite'
    )
    expect(submitButton()).toBeDisabled()
    expect(
      screen.queryByRole('button', {name: 'Tout rétablir par défaut'})
    ).toBeNull()
  })

  it('rend une carte par groupe, l espace membre en dernier', () => {
    renderForm()

    const titles = screen
      .getAllByRole('heading', {level: 3})
      .map((heading) => heading.textContent)
    expect(titles).toEqual([
      'Le site',
      'Propriétaires',
      'Documents',
      'Campagnes',
      'L’association',
      'Espace membre',
    ])
  })

  it('ecrit les dependances et la phrase anti-blocage sous le libelle', () => {
    renderForm()

    expect(
      screen.getAllByText(
        'Nécessite aussi « Gérer les fiches des propriétaires ».'
      ).length
    ).toBeGreaterThan(0)
    expect(
      screen.getByText(
        'Nécessite aussi « Déposer les documents nominatifs » et « Gérer les fiches des propriétaires ».'
      )
    ).toBeInTheDocument()
    expect(
      screen.getByText(/La présidence garde toujours ce droit/)
    ).toBeInTheDocument()
  })
})

describe('PermissionMatrixForm — cellules', () => {
  it('la colonne presidence est cochee et non modifiable', () => {
    renderForm()

    const owner = screen.getByRole('checkbox', {
      name: 'Président(e) — Modifier les droits par rôle',
    })
    expect(owner).toBeChecked()
    expect(owner).toBeDisabled()
    expect(screen.getAllByText('Toujours')).toHaveLength(26)
  })

  it('la colonne Membre ne se regle que dans l espace membre', () => {
    renderForm()

    expect(
      screen.getByRole('checkbox', {
        name: 'Membre — Consulter les documents partagés',
      })
    ).toBeEnabled()
    expect(
      screen.queryByRole('checkbox', {name: 'Membre — Publier les actualités'})
    ).toBeNull()
    expect(
      screen.getAllByLabelText(
        'Sans objet : le back-office n’est pas ouvert aux membres'
      )
    ).toHaveLength(25)
  })
})

describe('PermissionMatrixForm — modifications en cours (B)', () => {
  it('cocher une case annonce 1 changement et marque la ligne', async () => {
    const user = userEvent.setup()
    renderForm()

    await user.click(
      screen.getByRole('checkbox', {
        name: 'Bureau — Modifier les droits par rôle',
      })
    )

    expect(screen.getByText('1 changement à enregistrer.')).toBeInTheDocument()
    expect(submitButton()).toBeEnabled()
    expect(screen.getByText('Modifié')).toBeInTheDocument()
    expect(
      screen.getByText('Par défaut : présidence seule')
    ).toBeInTheDocument()
    expect(screen.getByText('1 ligne diffère du défaut.')).toBeInTheDocument()
  })

  it('« Rétablir le défaut » remet la ligne au defaut dans le formulaire', async () => {
    const user = userEvent.setup()
    renderForm({
      overrides: [{actionId: 'news.manage', role: 'board', allowed: false}],
    })

    expect(screen.getByText('Modifié')).toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Rétablir le défaut'}))

    expect(
      screen.getByRole('checkbox', {name: 'Bureau — Publier les actualités'})
    ).toBeChecked()
    expect(screen.queryByText('Modifié')).toBeNull()
    expect(screen.getByText('1 changement à enregistrer.')).toBeInTheDocument()
  })

  it('« Tout rétablir par défaut » remet toutes les lignes', async () => {
    const user = userEvent.setup()
    renderForm({
      overrides: [
        {actionId: 'news.manage', role: 'board', allowed: false},
        {actionId: 'shared.document.read', role: 'member', allowed: false},
      ],
    })

    expect(
      screen.getByText('2 lignes diffèrent du défaut.')
    ).toBeInTheDocument()
    await user.click(
      screen.getByRole('button', {name: 'Tout rétablir par défaut'})
    )

    expect(screen.queryByText('Modifié')).toBeNull()
    expect(screen.getByText('2 changements à enregistrer.')).toBeInTheDocument()
  })
})

describe('PermissionMatrixForm — enregistrement', () => {
  it('envoie toutes les cases reglables et affiche le succes (D)', async () => {
    const user = userEvent.setup()
    const saveAction = renderForm()

    await user.click(
      screen.getByRole('checkbox', {name: 'Bureau — Publier les actualités'})
    )
    await user.click(submitButton())

    await waitFor(() => expect(saveAction).toHaveBeenCalledTimes(1))
    const formData = vi.mocked(saveAction).mock.calls[0][1]
    expect(formData.get('board:news.manage')).toBe('false')
    expect(formData.get('board:page.manage')).toBe('true')
    expect(formData.get('member:shared.document.read')).toBe('true')
    expect(formData.has('owner:news.manage')).toBe(false)
    expect(formData.has('member:news.manage')).toBe(false)
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Droits enregistrés.'
    )
    expect(
      screen.getByText('Aucun changement à enregistrer.')
    ).toBeInTheDocument()
  })

  it('affiche l echec et garde les choix (E)', async () => {
    const user = userEvent.setup()
    const saveAction = vi.fn(async (): Promise<PermissionMatrixFormState> => ({
      success: false,
      message: 'Les droits n’ont pas pu être enregistrés.',
    }))
    renderForm({saveAction})

    await user.click(
      screen.getByRole('checkbox', {name: 'Bureau — Publier les actualités'})
    )
    await user.click(submitButton())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Les droits n’ont pas pu être enregistrés.'
    )
    expect(
      screen.getByRole('checkbox', {name: 'Bureau — Publier les actualités'})
    ).not.toBeChecked()
    expect(screen.getByText('1 changement à enregistrer.')).toBeInTheDocument()
  })
})

const OPEN_TO_BOARD: ActionRoleOverride[] = [
  {actionId: 'association.permissions.manage', role: 'board', allowed: true},
]

describe('PermissionMatrixForm — confirmation (G)', () => {
  it('demande confirmation a un Bureau qui retire son propre droit', async () => {
    const user = userEvent.setup()
    const saveAction = renderForm({
      overrides: OPEN_TO_BOARD,
      viewerRole: 'board',
    })

    await user.click(
      screen.getByRole('checkbox', {
        name: 'Bureau — Modifier les droits par rôle',
      })
    )
    await user.click(submitButton())

    expect(
      await screen.findByRole('alertdialog', {
        name: 'Retirer ce droit à votre propre rôle ?',
      })
    ).toBeInTheDocument()
    expect(saveAction).not.toHaveBeenCalled()

    await user.click(
      screen.getByRole('button', {name: 'Retirer et enregistrer'})
    )
    await waitFor(() => expect(saveAction).toHaveBeenCalledTimes(1))
  })

  it('« Garder ce droit » n enregistre rien', async () => {
    const user = userEvent.setup()
    const saveAction = renderForm({
      overrides: OPEN_TO_BOARD,
      viewerRole: 'board',
    })

    await user.click(
      screen.getByRole('checkbox', {
        name: 'Bureau — Modifier les droits par rôle',
      })
    )
    await user.click(submitButton())
    await user.click(
      await screen.findByRole('button', {name: 'Garder ce droit'})
    )

    expect(saveAction).not.toHaveBeenCalled()
  })

  it('ne demande rien a la presidente', async () => {
    const user = userEvent.setup()
    const saveAction = renderForm({overrides: OPEN_TO_BOARD})

    await user.click(
      screen.getByRole('checkbox', {
        name: 'Bureau — Modifier les droits par rôle',
      })
    )
    await user.click(submitButton())

    await waitFor(() => expect(saveAction).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })
})
