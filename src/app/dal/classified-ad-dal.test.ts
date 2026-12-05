import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/app/dal/tenant-dal', () => ({
  requireCurrentTenantDal: vi.fn(),
  requireEnabledModuleDal: vi.fn(),
}))
vi.mock('@/services/facades/classified-ad-service-facade', () => ({
  listMyClassifiedAdCategoriesService: vi.fn(),
  listMyClassifiedAdsService: vi.fn(),
  listPublishedClassifiedAdsService: vi.fn(),
}))

import {
  requireCurrentTenantDal,
  requireEnabledModuleDal,
} from '@/app/dal/tenant-dal'
import {
  listMyClassifiedAdsService,
  listPublishedClassifiedAdsService,
} from '@/services/facades/classified-ad-service-facade'
import type {MyClassifiedAdDTO} from '@/services/types/domain/classified-ad-types'

import {
  getClassifiedAdsPageDal,
  getMyClassifiedAdsSummaryDal,
  getMyRejectedClassifiedAdDal,
} from './classified-ad-dal'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'
const AD_ID = '22222222-2222-4222-8222-222222222222'

const tenantWith = (enabledModules: string[]) =>
  ({id: TENANT_ID, enabledModules}) as never

const mine = (
  overrides: Partial<MyClassifiedAdDTO> = {}
): MyClassifiedAdDTO => ({
  id: AD_ID,
  categoryId: 'c1',
  categoryName: 'Services',
  categoryDeleted: false,
  title: 'Tondeuse',
  body: 'Texte',
  contactPhone: '0612345678',
  contactEmail: null,
  status: 'pending',
  rejectionReason: null,
  rejectedAt: null,
  editedByBoard: false,
  submittedAt: new Date('2026-12-01T10:00:00Z'),
  publishedAt: null,
  ...overrides,
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireCurrentTenantDal).mockResolvedValue(tenantWith(['annonces']))
  vi.mocked(requireEnabledModuleDal).mockResolvedValue(tenantWith(['annonces']))
  vi.mocked(listMyClassifiedAdsService).mockResolvedValue([])
  vi.mocked(listPublishedClassifiedAdsService).mockResolvedValue([])
})

describe('getMyClassifiedAdsSummaryDal — la carte du hub (ADR 081)', () => {
  it('ne rend rien quand le module annonces est inactif, sans lire les annonces', async () => {
    vi.mocked(requireCurrentTenantDal).mockResolvedValue(tenantWith(['voirie']))

    await expect(getMyClassifiedAdsSummaryDal()).resolves.toBeUndefined()
    expect(listMyClassifiedAdsService).not.toHaveBeenCalled()
  })

  it('ne rend rien pour un compte sans fiche', async () => {
    vi.mocked(listMyClassifiedAdsService).mockResolvedValue(undefined)

    await expect(getMyClassifiedAdsSummaryDal()).resolves.toBeUndefined()
  })

  it('dit si une annonce du membre a été rejetée', async () => {
    vi.mocked(listMyClassifiedAdsService).mockResolvedValue([
      mine(),
      mine({status: 'rejected'}),
    ])

    await expect(getMyClassifiedAdsSummaryDal()).resolves.toEqual({
      hasRejected: true,
    })
    expect(listMyClassifiedAdsService).toHaveBeenCalledWith(TENANT_ID)
  })

  it('rend la carte sans alerte quand rien n est rejeté', async () => {
    await expect(getMyClassifiedAdsSummaryDal()).resolves.toEqual({
      hasRejected: false,
    })
  })
})

describe('getClassifiedAdsPageDal', () => {
  it('passe par la garde du module, puis lit les annonces publiées et les siennes', async () => {
    vi.mocked(listMyClassifiedAdsService).mockResolvedValue([mine()])

    const page = await getClassifiedAdsPageDal()

    expect(requireEnabledModuleDal).toHaveBeenCalledWith('annonces')
    expect(page).toEqual({groups: [], mine: [mine()]})
  })

  it('ne rend rien pour un compte sans fiche', async () => {
    vi.mocked(listMyClassifiedAdsService).mockResolvedValue(undefined)

    await expect(getClassifiedAdsPageDal()).resolves.toBeUndefined()
    expect(listPublishedClassifiedAdsService).not.toHaveBeenCalled()
  })
})

describe('getMyRejectedClassifiedAdDal — la page de correction', () => {
  it('rend une annonce rejetée du membre', async () => {
    vi.mocked(listMyClassifiedAdsService).mockResolvedValue([
      mine({status: 'rejected'}),
    ])

    await expect(getMyRejectedClassifiedAdDal(AD_ID)).resolves.toEqual(
      expect.objectContaining({id: AD_ID, status: 'rejected'})
    )
  })

  it.each(['pending', 'published'] as const)(
    'ne rend rien pour une annonce %s',
    async (status) => {
      vi.mocked(listMyClassifiedAdsService).mockResolvedValue([mine({status})])

      await expect(getMyRejectedClassifiedAdDal(AD_ID)).resolves.toBeUndefined()
    }
  )

  it('ne rend rien pour une annonce qui n est pas à lui', async () => {
    vi.mocked(listMyClassifiedAdsService).mockResolvedValue([])

    await expect(getMyRejectedClassifiedAdDal(AD_ID)).resolves.toBeUndefined()
  })
})
