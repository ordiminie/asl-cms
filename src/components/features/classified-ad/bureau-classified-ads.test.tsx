import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('next/navigation', () => ({useRouter: () => ({push: vi.fn()})}))

import {render, screen, within} from '@/__tests__/customRender'
import type {
  BoardClassifiedAdDTO,
  BoardClassifiedAdsPageDTO,
} from '@/services/types/domain/classified-ad-types'

import {BureauClassifiedAds} from './bureau-classified-ads'

const ad = (
  overrides: Partial<BoardClassifiedAdDTO> = {}
): BoardClassifiedAdDTO => ({
  id: 'a1',
  memberId: 'm1',
  memberName: 'Lucie Moreau',
  categoryId: 'c1',
  categoryName: 'Prêt de matériel',
  categoryDeleted: false,
  title: 'Débroussailleuse à prêter le week-end',
  body: 'Texte',
  contactPhone: '06 00 00 00 02',
  contactEmail: null,
  status: 'pending',
  rejectionReason: null,
  rejectedAt: null,
  resubmittedAt: null,
  editedByBoard: false,
  submittedAt: new Date('2026-12-03T10:00:00Z'),
  publishedAt: null,
  ...overrides,
})

const publishedPage = (
  overrides: Partial<BoardClassifiedAdsPageDTO> = {}
): BoardClassifiedAdsPageDTO => ({
  items: [],
  page: 1,
  pageSize: 25,
  total: 0,
  totalPages: 1,
  ...overrides,
})

const deleteAction = vi.fn()

const renderScreen = (
  props: Partial<Parameters<typeof BureauClassifiedAds>[0]> = {}
) =>
  render(
    <BureauClassifiedAds
      pending={[]}
      published={publishedPage()}
      hasOpenCategories
      deleteAction={deleteAction}
      {...props}
    />
  )

beforeEach(() => {
  vi.clearAllMocks()
})

describe('BureauClassifiedAds — écran E', () => {
  it('titre, phrase et lien « Gérer les catégories »', () => {
    renderScreen()

    expect(
      screen.getByRole('heading', {level: 1, name: 'Petites annonces'})
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', {name: 'Gérer les catégories'})
    ).toHaveAttribute('href', '/bureau/annonces/categories')
  })

  it('E2 : file et publiées vides, sans action pour la file', () => {
    renderScreen()

    expect(
      screen.getByText(
        'Aucune annonce à modérer. Les nouvelles annonces des membres arrivent ici.'
      )
    ).toBeInTheDocument()
    expect(
      screen.getByText('Aucune annonce publiée pour l’instant.')
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('link', {name: 'Créer les catégories'})
    ).not.toBeInTheDocument()
  })

  it('E2 variante : sans catégorie, la phrase le dit et propose de les créer', () => {
    renderScreen({hasOpenCategories: false})

    expect(
      screen.getByText(
        'Aucune catégorie d’annonces : les membres ne peuvent pas encore publier.'
      )
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', {name: 'Créer les catégories'})
    ).toHaveAttribute('href', '/bureau/annonces/categories')
  })

  it('E1 : la file dit l’auteur, la catégorie et « Renvoyée après correction », avec une seule action « Examiner »', () => {
    renderScreen({
      pending: [
        ad({id: 'a1', resubmittedAt: new Date('2026-12-04T10:00:00Z')}),
        ad({id: 'a2', title: 'Garde de chats', memberName: 'Marc Lefèvre'}),
      ],
    })

    const queue = screen.getByRole('region', {name: 'À modérer (2)'})
    const table = within(queue).getByRole('table')
    expect(
      within(table).getAllByText('Renvoyée après correction')
    ).toHaveLength(1)
    expect(within(table).getByText('Marc Lefèvre')).toBeInTheDocument()
    expect(within(table).getAllByText('Prêt de matériel')).toHaveLength(2)
    const review = within(table).getAllByRole('link', {name: /Examiner/})
    expect(review.map((link) => link.getAttribute('href'))).toEqual([
      '/bureau/annonces/a1',
      '/bureau/annonces/a2',
    ])
    expect(within(table).queryByRole('button')).not.toBeInTheDocument()
  })

  it('E1 : les publiées, avec « Supprimer » pour seule action et la pagination écrite', () => {
    renderScreen({
      published: publishedPage({
        items: [
          ad({
            id: 'p1',
            status: 'published',
            publishedAt: new Date('2026-12-01T10:00:00Z'),
            memberName: 'Sophie Garnier',
            title: 'Covoiturage vers la gare',
          }),
        ],
        total: 30,
        totalPages: 2,
      }),
    })

    const published = screen.getByRole('region', {name: 'Publiées (30)'})
    const table = within(published).getByRole('table')
    expect(within(table).getByText('Sophie Garnier')).toBeInTheDocument()
    expect(within(table).getByText('01/12/2026')).toBeInTheDocument()
    expect(
      within(table).getByRole('button', {name: /Supprimer/})
    ).toBeInTheDocument()
    expect(
      within(published).getByRole('button', {name: 'Précédent'})
    ).toBeDisabled()
    expect(
      within(published).getByRole('link', {name: 'Suivant'})
    ).toHaveAttribute('href', '/bureau/annonces?page=2')
    expect(within(published).getByText('Page 1 sur 2')).toBeInTheDocument()
  })

  it('E3 : une acceptation est dite sous le titre, avec la catégorie', () => {
    renderScreen({
      notice: {
        kind: 'accepted',
        title: 'Débroussailleuse à prêter le week-end',
        category: 'Prêt de matériel',
      },
    })

    expect(screen.getByRole('status')).toHaveTextContent(
      'Annonce acceptée : « Débroussailleuse à prêter le week-end ». Elle est visible sur la page des annonces des membres, dans « Prêt de matériel ».'
    )
  })

  it('E3 : un rejet est dit sous le titre', () => {
    renderScreen({notice: {kind: 'rejected', title: 'Garde de chats'}})

    expect(screen.getByRole('status')).toHaveTextContent(
      'Annonce rejetée : « Garde de chats ». Son auteur lit votre motif dans son espace et peut la corriger.'
    )
  })

  it('E3 : une décision déjà prise est une erreur, rien n’a été modifié', () => {
    renderScreen({notice: {kind: 'already_decided'}})

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Cette annonce n’est plus à modérer. Un autre membre du bureau l’a déjà traitée, ou son auteur l’a supprimée. Rien n’a été modifié.'
    )
  })
})
