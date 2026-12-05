import {ReactElement} from 'react'
import {beforeEach, describe, expect, it, vi} from 'vitest'

import {render, screen, within} from '@/__tests__/customRender'
import type {
  ClassifiedAdCategoryGroupDTO,
  MyClassifiedAdDTO,
} from '@/services/types/domain/classified-ad-types'

vi.mock('server-only', () => ({}))
vi.mock('next/navigation', () => ({
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
  redirect: vi.fn(),
  forbidden: vi.fn(),
  useRouter: () => ({refresh: vi.fn()}),
}))
vi.mock('next-intl/server', async () => {
  const messages = (await import('../../../../../../messages/fr.json')).default

  return {
    getTranslations: async (namespace: string) => (key: string) =>
      [...namespace.split('.'), ...key.split('.')].reduce<unknown>(
        (node, part) => (node as Record<string, unknown>)?.[part],
        messages
      ) as string,
  }
})
vi.mock('@/services/authentication/auth-service', () => ({
  getAuthUser: vi.fn(async () => ({
    id: '3f5a0a5e-0000-4000-8000-000000000001',
    name: 'Lucie Moreau',
    email: 'lucie.moreau@exemple.fr',
    role: 'user',
    visibility: 'private',
  })),
  getSessionAuth: vi.fn(),
}))
vi.mock('@/app/dal/tenant-dal', () => ({
  requireEnabledModuleDal: vi.fn(),
}))
vi.mock('@/app/dal/classified-ad-dal', () => ({
  getClassifiedAdsPageDal: vi.fn(),
}))
vi.mock('./actions', () => ({deleteMyClassifiedAdAction: vi.fn()}))

import {getClassifiedAdsPageDal} from '@/app/dal/classified-ad-dal'
import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'

import ClassifiedAdsPage from './page'

const renderPage = async (searchParams: {annonce?: string} = {}) => {
  const outer = (await ClassifiedAdsPage({
    searchParams: Promise.resolve(searchParams),
  })) as ReactElement
  const type = outer.type as (props: unknown) => Promise<ReactElement>
  render(await type(outer.props))
}

const group = (
  overrides: Partial<ClassifiedAdCategoryGroupDTO> = {}
): ClassifiedAdCategoryGroupDTO => ({
  categoryId: 'c-pret',
  categoryName: 'Prêt de matériel',
  categoryDeleted: false,
  ads: [
    {
      id: 'a1',
      title: 'Remorque à prêter',
      body: 'Remorque bâchée 750 kg.\nÀ rendre propre.',
      contactPhone: '06 00 00 00 02',
      contactEmail: 'lucie.moreau@exemple.fr',
      publishedAt: new Date('2026-11-12T10:00:00Z'),
    },
    {
      id: 'a2',
      title: 'Échelle télescopique',
      body: '3,80 m.',
      contactPhone: null,
      contactEmail: 'p.ferrand@exemple.fr',
      publishedAt: new Date('2026-10-02T10:00:00Z'),
    },
  ],
  ...overrides,
})

const mine = (
  overrides: Partial<MyClassifiedAdDTO> = {}
): MyClassifiedAdDTO => ({
  id: 'm1',
  categoryId: 'c-pret',
  categoryName: 'Prêt de matériel',
  categoryDeleted: false,
  title: 'Débroussailleuse à prêter le week-end',
  body: 'Texte',
  contactPhone: '06 00 00 00 02',
  contactEmail: null,
  status: 'pending',
  rejectionReason: null,
  rejectedAt: null,
  editedByBoard: false,
  submittedAt: new Date('2026-12-03T10:00:00Z'),
  publishedAt: null,
  ...overrides,
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireEnabledModuleDal).mockResolvedValue({id: 't1'} as never)
  vi.mocked(getClassifiedAdsPageDal).mockResolvedValue({groups: [], mine: []})
})

describe('/dashboard/annonces — garde du module (critère 4, ADR 081)', () => {
  it('rend la page introuvable quand le module est inactif, avant toute lecture', async () => {
    vi.mocked(requireEnabledModuleDal).mockRejectedValue(
      new Error('NEXT_NOT_FOUND')
    )

    await expect(renderPage()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(requireEnabledModuleDal).toHaveBeenCalledWith('annonces')
    expect(getClassifiedAdsPageDal).not.toHaveBeenCalled()
  })

  it('rend la page introuvable pour un compte sans fiche', async () => {
    vi.mocked(getClassifiedAdsPageDal).mockResolvedValue(undefined)

    await expect(renderPage()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})

describe('/dashboard/annonces — écran B', () => {
  it('B2 : en-tête, bouton unique « Publier une annonce » et état vide', async () => {
    await renderPage()

    expect(
      screen.getByRole('link', {name: 'Revenir à mon espace'})
    ).toHaveAttribute('href', '/dashboard')
    expect(
      screen.getByRole('heading', {level: 1, name: 'Petites annonces'})
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', {name: 'Publier une annonce'})
    ).toHaveAttribute('href', '/dashboard/annonces/nouvelle')
    expect(
      screen.getByText(/Aucune annonce publiée pour l’instant/)
    ).toBeInTheDocument()
    expect(screen.queryByRole('region', {name: 'Mes annonces'})).toBeNull()
  })

  it('B1 : une carte par catégorie, annonces dans l’ordre reçu, liens tel: et mailto:', async () => {
    vi.mocked(getClassifiedAdsPageDal).mockResolvedValue({
      groups: [group()],
      mine: [],
    })

    await renderPage()

    const card = screen.getByRole('region', {name: 'Prêt de matériel'})
    const titles = within(card)
      .getAllByRole('heading', {level: 3})
      .map((heading) => heading.textContent)
    expect(titles).toEqual(['Remorque à prêter', 'Échelle télescopique'])
    expect(
      within(card).getByRole('link', {name: '06 00 00 00 02'})
    ).toHaveAttribute('href', 'tel:0600000002')
    expect(
      within(card).getByRole('link', {name: 'p.ferrand@exemple.fr'})
    ).toHaveAttribute('href', 'mailto:p.ferrand@exemple.fr')
    expect(within(card).getAllByText('Téléphone')).toHaveLength(1)
    expect(within(card).getByText('12/11/2026')).toBeInTheDocument()
    expect(screen.queryByText(/Aucune annonce publiée/)).toBeNull()
  })

  it('n’affiche aucune identité de l’auteur', async () => {
    vi.mocked(getClassifiedAdsPageDal).mockResolvedValue({
      groups: [group()],
      mine: [],
    })

    await renderPage()

    expect(screen.queryByText(/Lucie Moreau/)).toBeNull()
    expect(screen.queryByText('Espace personnel')).toBeNull()
  })

  it('range une catégorie supprimée en dernier, sous son nom suivi de la mention', async () => {
    vi.mocked(getClassifiedAdsPageDal).mockResolvedValue({
      groups: [
        group({categoryId: 'c-services', categoryName: 'Services'}),
        group({
          categoryId: 'c-old',
          categoryName: 'Bricolage',
          categoryDeleted: true,
        }),
      ],
      mine: [],
    })

    await renderPage()

    const headings = screen
      .getAllByRole('heading', {level: 2})
      .map((heading) => heading.textContent)
    expect(headings).toEqual(['Services', 'Bricolage — catégorie supprimée'])
  })
})

describe('/dashboard/annonces — « Mes annonces » (écran C)', () => {
  const myAds = () => screen.getByRole('region', {name: 'Mes annonces'})

  it('liste les annonces du membre avec leur statut et une seule action par ligne', async () => {
    vi.mocked(getClassifiedAdsPageDal).mockResolvedValue({
      groups: [],
      mine: [
        mine(),
        mine({
          id: 'm2',
          title: 'Garde de chats',
          categoryName: 'Services',
          status: 'rejected',
          rejectionReason: 'Merci de retirer le tarif horaire.',
          rejectedAt: new Date('2026-11-28T10:00:00Z'),
        }),
        mine({
          id: 'm3',
          title: 'Remorque à prêter',
          status: 'published',
          editedByBoard: true,
          publishedAt: new Date('2026-11-12T10:00:00Z'),
        }),
      ],
    })

    await renderPage()

    const items = within(myAds()).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('En attente de modération')
    expect(items[0]).toHaveTextContent(
      'Prêt de matériel · envoyée le 03/12/2026'
    )
    expect(
      within(items[0]).getByRole('button', {name: /Supprimer/})
    ).toBeInTheDocument()

    expect(items[1]).toHaveTextContent('Rejetée')
    expect(items[1]).toHaveTextContent(
      'Motif du bureau : Merci de retirer le tarif horaire.'
    )
    expect(
      within(items[1]).getByRole('link', {name: 'Corriger l’annonce'})
    ).toHaveAttribute('href', '/dashboard/annonces/m2/corriger')
    expect(within(items[1]).queryByRole('button')).toBeNull()

    expect(items[2]).toHaveTextContent('Publiée')
    expect(items[2]).toHaveTextContent(
      'Prêt de matériel · publiée le 12/11/2026'
    )
    expect(items[2]).toHaveTextContent(
      'Publiée après modification par le bureau.'
    )
    expect(
      within(items[2]).getByRole('button', {name: /Supprimer/})
    ).toBeInTheDocument()
  })

  it('C1 : au retour d’un envoi, l’alerte de succès dans la carte', async () => {
    vi.mocked(getClassifiedAdsPageDal).mockResolvedValue({
      groups: [],
      mine: [mine()],
    })

    await renderPage({annonce: 'envoyee'})

    expect(within(myAds()).getByRole('status')).toHaveTextContent(
      'Annonce envoyée au bureau.'
    )
  })

  it('sans le paramètre, aucune alerte', async () => {
    vi.mocked(getClassifiedAdsPageDal).mockResolvedValue({
      groups: [],
      mine: [mine()],
    })

    await renderPage()

    expect(within(myAds()).queryByRole('status')).toBeNull()
  })
})
