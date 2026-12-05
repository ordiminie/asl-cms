import {beforeEach, describe, expect, it, vi} from 'vitest'

const router = vi.hoisted(() => ({push: vi.fn()}))
vi.mock('next/navigation', () => ({useRouter: () => router}))

import {
  fireEvent,
  render,
  screen,
  userEvent,
  within,
} from '@/__tests__/customRender'
import type {BoardClassifiedAdDTO} from '@/services/types/domain/classified-ad-types'

import {ClassifiedAdReview} from './classified-ad-review'

const ad = (
  overrides: Partial<BoardClassifiedAdDTO> = {}
): BoardClassifiedAdDTO => ({
  id: 'a1',
  memberId: 'm1',
  memberName: 'Lucie Moreau',
  categoryId: 'c1',
  categoryName: 'Services',
  categoryDeleted: false,
  title: 'Garde de chats pendant les vacances',
  body: 'Je peux passer nourrir vos chats.',
  contactPhone: null,
  contactEmail: 'lucie.moreau@exemple.fr',
  status: 'pending',
  rejectionReason: null,
  rejectedAt: null,
  resubmittedAt: null,
  editedByBoard: false,
  submittedAt: new Date('2026-12-04T08:12:00Z'),
  publishedAt: null,
  ...overrides,
})

const acceptAction = vi.fn()
const rejectAction = vi.fn()
const deleteAction = vi.fn()

const renderReview = (overrides: Partial<BoardClassifiedAdDTO> = {}) =>
  render(
    <ClassifiedAdReview
      ad={ad(overrides)}
      acceptAction={acceptAction}
      rejectAction={rejectAction}
      deleteAction={deleteAction}
    />
  )

beforeEach(() => {
  vi.clearAllMocks()
  acceptAction.mockResolvedValue({status: 'error', message: 'Échec'})
  rejectAction.mockResolvedValue({status: 'idle'})
})

describe('ClassifiedAdReview — écran F1', () => {
  it('dit l’auteur (lien vers sa fiche), la catégorie et la date de réception', () => {
    renderReview()

    expect(
      screen.getByRole('heading', {level: 1, name: 'Examiner l’annonce'})
    ).toBeInTheDocument()
    expect(screen.getByRole('link', {name: 'Lucie Moreau'})).toHaveAttribute(
      'href',
      '/bureau/proprietaires/m1'
    )
    expect(screen.getByText('Services')).toBeInTheDocument()
    expect(screen.getByText('04/12/2026 09:12')).toBeInTheDocument()
    expect(screen.queryByText('Historique')).not.toBeInTheDocument()
  })

  it('historique d’une annonce renvoyée, SANS le nom du décideur', () => {
    renderReview({
      rejectionReason: 'Merci de retirer le tarif horaire.',
      rejectedAt: new Date('2026-11-28T10:00:00Z'),
      resubmittedAt: new Date('2026-12-04T08:12:00Z'),
    })

    const history = screen.getByText(/Rejetée le/)
    expect(history).toHaveTextContent(
      'Rejetée le 28/11/2026 : « Merci de retirer le tarif horaire. », puis renvoyée après correction.'
    )
    expect(history.textContent).not.toMatch(/ par /)
  })

  it('aperçu identique à la page des annonces : sans identité de l’auteur', () => {
    renderReview()

    const preview = screen.getByRole('region', {
      name: 'Ce que les membres liront',
    })
    expect(
      within(preview).getByRole('heading', {
        level: 3,
        name: 'Garde de chats pendant les vacances',
      })
    ).toBeInTheDocument()
    expect(
      within(preview).getByRole('link', {name: 'lucie.moreau@exemple.fr'})
    ).toHaveAttribute('href', 'mailto:lucie.moreau@exemple.fr')
    expect(within(preview).queryByText('Lucie Moreau')).not.toBeInTheDocument()
  })

  it('trois décisions : accepter (seul bouton principal), modifier, rejeter', () => {
    renderReview()

    expect(
      screen.getByRole('button', {name: 'Accepter telle quelle'})
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', {name: 'Modifier puis accepter'})
    ).toHaveAttribute('href', '/bureau/annonces/a1/modifier')
    expect(screen.getByRole('button', {name: 'Rejeter'})).toBeInTheDocument()
  })

  it('accepter appelle l’action ; un échec est dit, sans quitter la page', async () => {
    renderReview()

    await userEvent.click(
      screen.getByRole('button', {name: 'Accepter telle quelle'})
    )

    expect(acceptAction).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('Échec')).toBeInTheDocument()
  })
})

describe('ClassifiedAdReview — rejet (F2)', () => {
  const openDialog = async () => {
    await userEvent.click(screen.getByRole('button', {name: 'Rejeter'}))
    return screen.getByRole('dialog', {
      name: 'Rejeter « Garde de chats pendant les vacances »',
    })
  }

  it('motif vide : résumé et message, le dialog reste ouvert, rien n’est envoyé', async () => {
    renderReview()
    const dialog = await openDialog()

    await userEvent.click(
      within(dialog).getByRole('button', {name: 'Rejeter l’annonce'})
    )

    expect(within(dialog).getByText('Un point à corriger.')).toBeInTheDocument()
    expect(
      within(dialog).getAllByText(
        'Écrivez le motif : l’auteur en a besoin pour corriger son annonce.'
      ).length
    ).toBeGreaterThan(0)
    expect(rejectAction).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('le mousedown de « Rejeter l’annonce » ne retire pas le focus au motif (le premier clic soumet)', async () => {
    renderReview()
    const dialog = await openDialog()
    const submit = within(dialog).getByRole('button', {
      name: 'Rejeter l’annonce',
    })
    const cancel = within(dialog).getByRole('button', {name: 'Annuler'})

    expect(fireEvent.mouseDown(submit)).toBe(false)
    expect(fireEvent.mouseDown(cancel)).toBe(true)
  })

  it('envoie le motif saisi, avec son compteur sur 500', async () => {
    renderReview()
    const dialog = await openDialog()

    await userEvent.type(
      within(dialog).getByLabelText('Motif du rejet'),
      'Merci de préciser le lieu.'
    )
    expect(within(dialog).getByText('26 / 500')).toBeInTheDocument()
    await userEvent.click(
      within(dialog).getByRole('button', {name: 'Rejeter l’annonce'})
    )

    expect(rejectAction).toHaveBeenCalledTimes(1)
    const [, formData] = rejectAction.mock.calls[0] as [unknown, FormData]
    expect(formData.get('reason')).toBe('Merci de préciser le lieu.')
  })

  it('un refus du serveur s’écrit en tête du dialog, qui reste ouvert', async () => {
    rejectAction.mockResolvedValue({
      status: 'error',
      message: 'La décision n’a pas été enregistrée.',
    })
    renderReview()
    const dialog = await openDialog()

    await userEvent.type(within(dialog).getByLabelText('Motif du rejet'), 'x')
    await userEvent.click(
      within(dialog).getByRole('button', {name: 'Rejeter l’annonce'})
    )

    expect(
      await within(dialog).findByText('La décision n’a pas été enregistrée.')
    ).toBeInTheDocument()
  })
})

describe('ClassifiedAdReview — suppression par le bureau (critère 3)', () => {
  it('propose « Supprimer l’annonce » sous un filet, confirmé par un alert-dialog qui nomme l’auteur', async () => {
    renderReview()

    await userEvent.click(
      screen.getByRole('button', {name: /Supprimer l’annonce/})
    )

    expect(
      screen.getByRole('alertdialog', {
        name: 'Supprimer « Garde de chats pendant les vacances » ?',
      })
    ).toHaveTextContent('L’annonce de Lucie Moreau disparaît tout de suite')
  })
})
