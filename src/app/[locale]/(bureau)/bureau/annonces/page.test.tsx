import {ReactElement} from 'react'
import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/navigation', () => ({useRouter: () => ({push: vi.fn()})}))
vi.mock('next-intl/server', async () => {
  const actual =
    await vi.importActual<typeof import('next-intl/server')>('next-intl/server')

  return {...actual, setRequestLocale: vi.fn()}
})
vi.mock('@/app/dal/tenant-dal', () => ({requireEnabledModuleDal: vi.fn()}))
vi.mock('@/app/dal/classified-ad-dal', () => ({
  canManageCurrentClassifiedAdsDal: vi.fn(),
  getClassifiedAdCategoriesForBoardDal: vi.fn(),
  getClassifiedAdForReviewDal: vi.fn(),
  getPendingClassifiedAdsForBureauDal: vi.fn(),
  getPublishedClassifiedAdsForBureauDal: vi.fn(),
}))
vi.mock('./actions', () => ({deleteClassifiedAdAction: vi.fn()}))

import {render, screen} from '@/__tests__/customRender'
import {
  canManageCurrentClassifiedAdsDal,
  getClassifiedAdCategoriesForBoardDal,
  getClassifiedAdForReviewDal,
  getPendingClassifiedAdsForBureauDal,
  getPublishedClassifiedAdsForBureauDal,
} from '@/app/dal/classified-ad-dal'
import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import type {BoardClassifiedAdDTO} from '@/services/types/domain/classified-ad-types'

import BureauClassifiedAdsPage from './page'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'
const AD_ID = '22222222-2222-4222-8222-222222222222'

const ad = (
  overrides: Partial<BoardClassifiedAdDTO> = {}
): BoardClassifiedAdDTO => ({
  id: AD_ID,
  memberId: 'm1',
  memberName: 'Lucie Moreau',
  categoryId: 'c1',
  categoryName: 'Prêt de matériel',
  categoryDeleted: false,
  title: 'Débroussailleuse',
  body: 'Texte',
  contactPhone: '0600000002',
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

const renderPage = async (
  searchParams: Record<string, string> = {}
): Promise<void> => {
  const element = (await BureauClassifiedAdsPage({
    params: Promise.resolve({locale: 'fr'}),
    searchParams: Promise.resolve(searchParams),
  })) as ReactElement<{children: ReactElement}>
  const section = element.props.children
  const type = section.type as (props: unknown) => Promise<ReactElement>

  render(await type(section.props))
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireEnabledModuleDal).mockResolvedValue({id: TENANT_ID} as never)
  vi.mocked(canManageCurrentClassifiedAdsDal).mockResolvedValue(true)
  vi.mocked(getPendingClassifiedAdsForBureauDal).mockResolvedValue([])
  vi.mocked(getPublishedClassifiedAdsForBureauDal).mockResolvedValue({
    items: [],
    page: 1,
    pageSize: 25,
    total: 0,
    totalPages: 1,
  })
  vi.mocked(getClassifiedAdCategoriesForBoardDal).mockResolvedValue([
    {id: 'c1', name: 'Prêt de matériel'},
  ])
  vi.mocked(getClassifiedAdForReviewDal).mockResolvedValue(undefined)
})

describe('/bureau/annonces — écran E (s35b)', () => {
  it('module inactif : introuvable avant toute lecture', async () => {
    vi.mocked(requireEnabledModuleDal).mockRejectedValue(
      new Error('NEXT_NOT_FOUND')
    )

    await expect(renderPage()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(requireEnabledModuleDal).toHaveBeenCalledWith('annonces')
    expect(canManageCurrentClassifiedAdsDal).not.toHaveBeenCalled()
    expect(getPendingClassifiedAdsForBureauDal).not.toHaveBeenCalled()
  })

  it('sans annonce.manage : le refus de s59, sans rien lire', async () => {
    vi.mocked(canManageCurrentClassifiedAdsDal).mockResolvedValue(false)

    await renderPage()

    expect(
      screen.getByText(
        'Cette page relève d’un droit qui n’est pas ouvert à votre rôle. Pour qu’il vous soit ouvert, adressez-vous à la présidence de l’association.'
      )
    ).toBeInTheDocument()
    expect(getPendingClassifiedAdsForBureauDal).not.toHaveBeenCalled()
    expect(getPublishedClassifiedAdsForBureauDal).not.toHaveBeenCalled()
  })

  it('E2 : file vide, lue à la page demandée', async () => {
    await renderPage({page: '3'})

    expect(
      screen.getByText(
        'Aucune annonce à modérer. Les nouvelles annonces des membres arrivent ici.'
      )
    ).toBeInTheDocument()
    expect(getPendingClassifiedAdsForBureauDal).toHaveBeenCalledWith(TENANT_ID)
    expect(getPublishedClassifiedAdsForBureauDal).toHaveBeenCalledWith(
      TENANT_ID,
      3
    )
  })

  it('une page invalide est ramenée à 1', async () => {
    await renderPage({page: '-2'})

    expect(getPublishedClassifiedAdsForBureauDal).toHaveBeenCalledWith(
      TENANT_ID,
      1
    )
  })

  it('E2 variante : sans catégorie ouverte, propose de les créer', async () => {
    vi.mocked(getClassifiedAdCategoriesForBoardDal).mockResolvedValue([])

    await renderPage()

    expect(
      screen.getByRole('link', {name: 'Créer les catégories'})
    ).toBeInTheDocument()
  })

  it('E1 : une annonce renvoyée après correction le dit dans la file', async () => {
    vi.mocked(getPendingClassifiedAdsForBureauDal).mockResolvedValue([
      ad({resubmittedAt: new Date('2026-12-04T10:00:00Z')}),
    ])

    await renderPage()

    expect(
      screen.getAllByText('Renvoyée après correction').length
    ).toBeGreaterThan(0)
  })

  it('E3 : après une acceptation, le titre et la catégorie sont dits', async () => {
    vi.mocked(getClassifiedAdForReviewDal).mockResolvedValue(
      ad({status: 'published', publishedAt: new Date()})
    )

    await renderPage({decision: 'acceptee', annonce: AD_ID})

    expect(getClassifiedAdForReviewDal).toHaveBeenCalledWith(TENANT_ID, AD_ID)
    expect(screen.getByRole('status')).toHaveTextContent(
      'Annonce acceptée : « Débroussailleuse ». Elle est visible sur la page des annonces des membres, dans « Prêt de matériel ».'
    )
  })

  it('E3 : après un rejet, le titre est dit', async () => {
    vi.mocked(getClassifiedAdForReviewDal).mockResolvedValue(
      ad({status: 'rejected'})
    )

    await renderPage({decision: 'rejetee', annonce: AD_ID})

    expect(screen.getByRole('status')).toHaveTextContent(
      'Annonce rejetée : « Débroussailleuse ».'
    )
  })

  it('E3 : une décision annoncée qui ne correspond pas à l’annonce n’est pas dite', async () => {
    vi.mocked(getClassifiedAdForReviewDal).mockResolvedValue(ad())

    await renderPage({decision: 'acceptee', annonce: AD_ID})

    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('E3 : une décision déjà prise est une erreur', async () => {
    await renderPage({decision: 'deja-traitee'})

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Cette annonce n’est plus à modérer.'
    )
    expect(getClassifiedAdForReviewDal).not.toHaveBeenCalled()
  })
})
