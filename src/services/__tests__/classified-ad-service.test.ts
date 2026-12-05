import {beforeEach, describe, expect, it, vi} from 'vitest'

const scope = vi.hoisted(() => ({current: undefined as string | undefined}))

vi.mock('@/db/tenant-scope', () => ({
  withTenant: vi.fn(async (organizationId: string, callback: () => unknown) => {
    const outer = scope.current
    scope.current = organizationId
    try {
      return await callback()
    } finally {
      scope.current = outer
    }
  }),
}))
vi.mock('@/db/repositories/classified-ad-repository', () => ({
  createClassifiedAdDao: vi.fn(),
  deleteClassifiedAdDao: vi.fn(),
  getClassifiedAdByIdDao: vi.fn(),
  listClassifiedAdsOfProfilesDao: vi.fn(),
  listPublishedClassifiedAdsDao: vi.fn(),
  resubmitClassifiedAdDao: vi.fn(),
}))
vi.mock('@/db/repositories/association-category-repository', () => ({
  listActiveCategoriesDao: vi.fn(),
}))
vi.mock('../member-profile-access-service', () => ({
  getMyAccessibleProfiles: vi.fn(),
}))

import {listActiveCategoriesDao} from '@/db/repositories/association-category-repository'
import {
  createClassifiedAdDao,
  deleteClassifiedAdDao,
  getClassifiedAdByIdDao,
  listClassifiedAdsOfProfilesDao,
  listPublishedClassifiedAdsDao,
  resubmitClassifiedAdDao,
} from '@/db/repositories/classified-ad-repository'

import {
  canManageClassifiedAdsService,
  deleteMyClassifiedAdService,
  listMyClassifiedAdCategoriesService,
  listMyClassifiedAdsService,
  listPublishedClassifiedAdsService,
  resubmitMyClassifiedAdService,
  submitMyClassifiedAdService,
} from '../classified-ad-service'
import {AuthorizationError} from '../errors/authorization-error'
import {NotFoundError} from '../errors/not-found-error'
import {ValidationError} from '../errors/validation-error'
import {getMyAccessibleProfiles} from '../member-profile-access-service'
import {CategoryDomainConst} from '../types/domain/association-category-types'
import {OrganizationRole} from '../types/domain/organization-types'
import {User} from '../types/domain/user-types'
import {setupAuthUserMocked} from './helper-service-test'
import {userTest, userTestSuperAdmin} from './service-test-data'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const AD_ID = '22222222-2222-4222-8222-222222222222'
const PROFILE_ID = '33333333-3333-4333-8333-333333333333'
const SECOND_PROFILE_ID = '77777777-7777-4777-8777-777777777777'
const OTHER_PROFILE_ID = '55555555-5555-4555-8555-555555555555'
const CATEGORY_ID = '44444444-4444-4444-8444-444444444444'
const FOREIGN_CATEGORY_ID = '66666666-6666-4666-8666-666666666666'

const profile = (id = PROFILE_ID) =>
  ({id, organizationId: ORG_ID, name: 'Lucie Moreau'}) as never

const categoryRow = (overrides: Record<string, unknown> = {}) => ({
  id: CATEGORY_ID,
  organizationId: ORG_ID,
  domain: CategoryDomainConst.CLASSIFIED_AD,
  name: 'Services',
  routingEmail: null,
  createdAt: new Date('2026-11-01T08:00:00Z'),
  deletedAt: null,
  ...overrides,
})

const adRow = (overrides: Record<string, unknown> = {}) => ({
  id: AD_ID,
  organizationId: ORG_ID,
  memberId: PROFILE_ID,
  categoryId: CATEGORY_ID,
  title: 'Tondeuse à prêter',
  body: 'Disponible le week-end.',
  contactPhone: '06 12 34 56 78',
  contactEmail: null,
  status: 'pending',
  rejectionReason: null,
  rejectedAt: null,
  resubmittedAt: null,
  editedByBoard: false,
  submittedAt: new Date('2026-12-01T10:00:00Z'),
  publishedAt: null,
  updatedAt: new Date('2026-12-01T10:00:00Z'),
  categoryName: 'Services',
  categoryDeletedAt: null,
  memberName: 'Lucie Moreau',
  ...overrides,
})

const submission = (overrides: Record<string, unknown> = {}) => ({
  organizationId: ORG_ID,
  categoryId: CATEGORY_ID,
  title: 'Tondeuse à prêter',
  body: 'Disponible le week-end.',
  contactPhone: '06 12 34 56 78',
  contactEmail: '',
  ...overrides,
})

const allDaos = () => [
  createClassifiedAdDao,
  deleteClassifiedAdDao,
  getClassifiedAdByIdDao,
  listClassifiedAdsOfProfilesDao,
  listPublishedClassifiedAdsDao,
  resubmitClassifiedAdDao,
  listActiveCategoriesDao,
]

beforeEach(() => {
  vi.clearAllMocks()
  scope.current = undefined
  setupAuthUserMocked(userTest)
  vi.mocked(getMyAccessibleProfiles).mockResolvedValue([profile()])
  vi.mocked(listActiveCategoriesDao).mockResolvedValue([categoryRow()])
  vi.mocked(createClassifiedAdDao).mockImplementation(
    async (input) => adRow(input as never) as never
  )
  vi.mocked(listPublishedClassifiedAdsDao).mockResolvedValue([])
  vi.mocked(listClassifiedAdsOfProfilesDao).mockResolvedValue([])
  vi.mocked(getClassifiedAdByIdDao).mockResolvedValue(adRow() as never)
  vi.mocked(resubmitClassifiedAdDao).mockResolvedValue(
    adRow({status: 'pending'}) as never
  )
  vi.mocked(deleteClassifiedAdDao).mockResolvedValue(true)
})

describe('[GUEST] aucune lecture ni écriture sans session', () => {
  it('refuse toutes les opérations, sans appeler la base', async () => {
    setupAuthUserMocked(undefined)

    await expect(listPublishedClassifiedAdsService(ORG_ID)).rejects.toThrow(
      AuthorizationError
    )
    await expect(listMyClassifiedAdsService(ORG_ID)).rejects.toThrow(
      AuthorizationError
    )
    await expect(submitMyClassifiedAdService(submission())).rejects.toThrow(
      AuthorizationError
    )
    await expect(
      resubmitMyClassifiedAdService({...submission(), adId: AD_ID})
    ).rejects.toThrow(AuthorizationError)
    await expect(deleteMyClassifiedAdService(ORG_ID, AD_ID)).rejects.toThrow(
      AuthorizationError
    )
    allDaos().forEach((dao) => expect(dao).not.toHaveBeenCalled())
  })
})

describe('[ACCOUNT WITHOUT PROFILE] compte sans fiche accessible', () => {
  beforeEach(() => {
    vi.mocked(getMyAccessibleProfiles).mockResolvedValue([])
  })

  it('refuse la page des annonces et la soumission', async () => {
    await expect(listPublishedClassifiedAdsService(ORG_ID)).rejects.toThrow(
      AuthorizationError
    )
    await expect(submitMyClassifiedAdService(submission())).rejects.toThrow(
      AuthorizationError
    )
    expect(listPublishedClassifiedAdsDao).not.toHaveBeenCalled()
    expect(createClassifiedAdDao).not.toHaveBeenCalled()
  })

  it('n a pas d annonces à soi ni de catégories offertes', async () => {
    await expect(listMyClassifiedAdsService(ORG_ID)).resolves.toBeUndefined()
    await expect(
      listMyClassifiedAdCategoriesService(ORG_ID)
    ).resolves.toBeUndefined()
  })
})

describe('[MEMBER] submitMyClassifiedAdService (critère 1)', () => {
  it('écrit l annonce au nom de la première fiche accessible, sous le tenant', async () => {
    vi.mocked(getMyAccessibleProfiles).mockResolvedValue([
      profile(),
      profile(SECOND_PROFILE_ID),
    ])
    let writtenUnder: string | undefined
    vi.mocked(createClassifiedAdDao).mockImplementation(async (input) => {
      writtenUnder = scope.current
      return adRow(input as never) as never
    })

    const result = await submitMyClassifiedAdService(submission())

    expect(createClassifiedAdDao).toHaveBeenCalledWith({
      organizationId: ORG_ID,
      memberId: PROFILE_ID,
      categoryId: CATEGORY_ID,
      title: 'Tondeuse à prêter',
      body: 'Disponible le week-end.',
      contactPhone: '06 12 34 56 78',
      contactEmail: null,
    })
    expect(getMyAccessibleProfiles).toHaveBeenCalledWith(ORG_ID, userTest.id)
    expect(writtenUnder).toBe(ORG_ID)
    expect(result).toEqual({id: AD_ID})
  })

  it('ne lit jamais l identité de l entrée : un memberId glissé est ignoré', async () => {
    await submitMyClassifiedAdService({
      ...submission(),
      memberId: OTHER_PROFILE_ID,
    } as never)

    expect(createClassifiedAdDao).toHaveBeenCalledWith(
      expect.objectContaining({memberId: PROFILE_ID})
    )
  })

  it('soumise, elle est en attente et absente de la liste publique', async () => {
    await submitMyClassifiedAdService(submission())
    vi.mocked(listPublishedClassifiedAdsDao).mockResolvedValue([])

    const groups = await listPublishedClassifiedAdsService(ORG_ID)

    expect(createClassifiedAdDao).toHaveBeenCalledWith(
      expect.not.objectContaining({status: expect.anything()})
    )
    expect(groups).toEqual([])
  })

  it('lit la catégorie parmi les actives du domaine classified_ad, sous le tenant', async () => {
    let readUnder: string | undefined
    vi.mocked(listActiveCategoriesDao).mockImplementation(async () => {
      readUnder = scope.current
      return [categoryRow()]
    })

    await submitMyClassifiedAdService(submission())

    expect(listActiveCategoriesDao).toHaveBeenCalledWith(
      ORG_ID,
      CategoryDomainConst.CLASSIFIED_AD
    )
    expect(readUnder).toBe(ORG_ID)
  })

  it('refuse une catégorie supprimée ou d un autre tenant (invisible sous le tenant)', async () => {
    await expect(
      submitMyClassifiedAdService(submission({categoryId: FOREIGN_CATEGORY_ID}))
    ).rejects.toThrow(ValidationError)
    expect(createClassifiedAdDao).not.toHaveBeenCalled()
  })

  it('refuse une annonce sans coordonnée, sans écrire', async () => {
    await expect(
      submitMyClassifiedAdService(submission({contactPhone: ''}))
    ).rejects.toThrow()
    expect(createClassifiedAdDao).not.toHaveBeenCalled()
  })
})

describe('[MEMBER] listPublishedClassifiedAdsService (critère 3 de s35)', () => {
  it('ne rend que les publiées, groupées par catégorie, sans identité de l auteur', async () => {
    vi.mocked(listPublishedClassifiedAdsDao).mockResolvedValue([
      adRow({
        id: 'a1',
        status: 'published',
        publishedAt: new Date('2026-11-01T10:00:00Z'),
      }),
      adRow({
        id: 'a2',
        status: 'published',
        publishedAt: new Date('2026-12-01T10:00:00Z'),
      }),
    ] as never)

    const groups = await listPublishedClassifiedAdsService(ORG_ID)

    expect(listPublishedClassifiedAdsDao).toHaveBeenCalledWith(ORG_ID)
    expect(groups).toHaveLength(1)
    expect(groups[0].categoryName).toBe('Services')
    expect(groups[0].ads.map((item) => item.id)).toEqual(['a2', 'a1'])
    expect(JSON.stringify(groups)).not.toContain('Lucie Moreau')
    expect(groups[0].ads[0]).not.toHaveProperty('memberId')
  })
})

describe('[MEMBER] listMyClassifiedAdsService', () => {
  it('rend les annonces de toutes les fiches accessibles du compte, avec statut et motif', async () => {
    vi.mocked(getMyAccessibleProfiles).mockResolvedValue([
      profile(),
      profile(SECOND_PROFILE_ID),
    ])
    vi.mocked(listClassifiedAdsOfProfilesDao).mockResolvedValue([
      adRow({
        status: 'rejected',
        rejectionReason: 'Merci de préciser le lieu.',
        rejectedAt: new Date('2026-12-02T10:00:00Z'),
      }),
    ] as never)

    const mine = await listMyClassifiedAdsService(ORG_ID)

    expect(listClassifiedAdsOfProfilesDao).toHaveBeenCalledWith([
      PROFILE_ID,
      SECOND_PROFILE_ID,
    ])
    expect(mine).toEqual([
      expect.objectContaining({
        id: AD_ID,
        status: 'rejected',
        rejectionReason: 'Merci de préciser le lieu.',
        editedByBoard: false,
        categoryDeleted: false,
      }),
    ])
  })
})

describe('[MEMBER] resubmitMyClassifiedAdService (D2)', () => {
  const resubmission = (overrides: Record<string, unknown> = {}) => ({
    ...submission({title: 'Titre corrigé'}),
    adId: AD_ID,
    ...overrides,
  })

  it('remet en attente une annonce rejetée de sa fiche', async () => {
    vi.mocked(getClassifiedAdByIdDao).mockResolvedValue(
      adRow({status: 'rejected'}) as never
    )

    await resubmitMyClassifiedAdService(resubmission())

    expect(resubmitClassifiedAdDao).toHaveBeenCalledWith({
      id: AD_ID,
      categoryId: CATEGORY_ID,
      title: 'Titre corrigé',
      body: 'Disponible le week-end.',
      contactPhone: '06 12 34 56 78',
      contactEmail: null,
    })
  })

  it('refuse l annonce d une autre fiche (NotFoundError)', async () => {
    vi.mocked(getClassifiedAdByIdDao).mockResolvedValue(
      adRow({status: 'rejected', memberId: OTHER_PROFILE_ID}) as never
    )

    await expect(resubmitMyClassifiedAdService(resubmission())).rejects.toThrow(
      NotFoundError
    )
    expect(resubmitClassifiedAdDao).not.toHaveBeenCalled()
  })

  it('refuse une annonce introuvable (NotFoundError)', async () => {
    vi.mocked(getClassifiedAdByIdDao).mockResolvedValue(undefined)

    await expect(resubmitMyClassifiedAdService(resubmission())).rejects.toThrow(
      NotFoundError
    )
  })

  it.each(['pending', 'published'])(
    'refuse la correction d une annonce %s',
    async (status) => {
      vi.mocked(getClassifiedAdByIdDao).mockResolvedValue(
        adRow({status}) as never
      )

      await expect(
        resubmitMyClassifiedAdService(resubmission())
      ).rejects.toThrow(NotFoundError)
      expect(resubmitClassifiedAdDao).not.toHaveBeenCalled()
    }
  )

  it('oblige à choisir une catégorie active (choix tranché 4)', async () => {
    vi.mocked(getClassifiedAdByIdDao).mockResolvedValue(
      adRow({status: 'rejected'}) as never
    )

    await expect(
      resubmitMyClassifiedAdService(
        resubmission({categoryId: FOREIGN_CATEGORY_ID})
      )
    ).rejects.toThrow(ValidationError)
    expect(resubmitClassifiedAdDao).not.toHaveBeenCalled()
  })

  it('lève NotFoundError si l annonce a changé d état entre lecture et écriture', async () => {
    vi.mocked(getClassifiedAdByIdDao).mockResolvedValue(
      adRow({status: 'rejected'}) as never
    )
    vi.mocked(resubmitClassifiedAdDao).mockResolvedValue(undefined)

    await expect(resubmitMyClassifiedAdService(resubmission())).rejects.toThrow(
      NotFoundError
    )
  })
})

describe('[MEMBER] deleteMyClassifiedAdService (critère 3)', () => {
  it.each(['pending', 'published', 'rejected'])(
    'supprime son annonce %s, sous le tenant',
    async (status) => {
      vi.mocked(getClassifiedAdByIdDao).mockResolvedValue(
        adRow({status}) as never
      )
      let deletedUnder: string | undefined
      vi.mocked(deleteClassifiedAdDao).mockImplementation(async () => {
        deletedUnder = scope.current
        return true
      })

      await deleteMyClassifiedAdService(ORG_ID, AD_ID)

      expect(deleteClassifiedAdDao).toHaveBeenCalledWith(AD_ID)
      expect(deletedUnder).toBe(ORG_ID)
    }
  )

  it('ne supprime pas l annonce d une autre fiche (NotFoundError)', async () => {
    vi.mocked(getClassifiedAdByIdDao).mockResolvedValue(
      adRow({memberId: OTHER_PROFILE_ID}) as never
    )

    await expect(deleteMyClassifiedAdService(ORG_ID, AD_ID)).rejects.toThrow(
      NotFoundError
    )
    expect(deleteClassifiedAdDao).not.toHaveBeenCalled()
  })

  it('refuse un identifiant invalide sans appeler la base', async () => {
    await expect(deleteMyClassifiedAdService(ORG_ID, '../x')).rejects.toThrow()
    expect(getClassifiedAdByIdDao).not.toHaveBeenCalled()
  })
})

describe('[MEMBER] listMyClassifiedAdCategoriesService', () => {
  it('offre les catégories actives du domaine : identifiant et nom seulement', async () => {
    await expect(listMyClassifiedAdCategoriesService(ORG_ID)).resolves.toEqual([
      {id: CATEGORY_ID, name: 'Services'},
    ])
    expect(listActiveCategoriesDao).toHaveBeenCalledWith(
      ORG_ID,
      CategoryDomainConst.CLASSIFIED_AD
    )
  })
})

describe('canManageClassifiedAdsService — annonce.manage (s35a, accès au back-office)', () => {
  const withRole = (role: OrganizationRole): User => ({
    ...userTest,
    organizations: [
      {
        id: 'membership',
        organizationId: ORG_ID,
        userId: userTest.id,
        role,
        createdAt: new Date(),
      },
    ],
  })

  it.each([
    ['[ORGANIZATION OWNER]', withRole('owner'), true],
    ['[ORGANIZATION BOARD]', withRole('board'), true],
    ['[SUPER_ADMIN]', userTestSuperAdmin, true],
    ['[ORGANIZATION MEMBER]', withRole('member'), false],
    ['[GUEST]', undefined, false],
  ])('%s → %s', async (_label, user, expected) => {
    setupAuthUserMocked(user)

    await expect(canManageClassifiedAdsService(ORG_ID)).resolves.toBe(expected)
  })

  it('refuse un identifiant invalide', async () => {
    setupAuthUserMocked(withRole('owner'))

    await expect(canManageClassifiedAdsService('../x')).resolves.toBe(false)
  })
})
