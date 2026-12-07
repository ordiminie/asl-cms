import {beforeEach, describe, expect, it, vi} from 'vitest'

const scope = vi.hoisted(() => ({current: undefined as string | undefined}))

vi.mock('@/db/tenant-scope', () => ({
  withTenant: vi.fn(async (organizationId: string, callback: () => unknown) => {
    scope.current = organizationId
    try {
      return await callback()
    } finally {
      scope.current = undefined
    }
  }),
}))
vi.mock('@/db/repositories/incident-report-repository', () => ({
  countIncidentReportsByCategoryDao: vi.fn(),
}))
vi.mock('@/db/repositories/member-question-repository', () => ({
  countMemberQuestionsByCategoryDao: vi.fn(),
}))
vi.mock('@/db/repositories/shared-document-repository', () => ({
  countSharedDocumentsByCategoryDao: vi.fn(),
}))
vi.mock('@/db/repositories/member-document-repository', () => ({
  countMemberDocumentsByCategoryDao: vi.fn(),
}))
vi.mock('@/db/repositories/classified-ad-repository', () => ({
  countClassifiedAdsByCategoryDao: vi.fn(),
}))
vi.mock('@/db/repositories/voirie-repository', () => ({
  countVoirieItemsByStatusDao: vi.fn(),
}))
vi.mock('@/db/repositories/association-category-repository', () => ({
  createCategoryWithinLimitTxnDao: vi.fn(),
  getCategoryByIdDao: vi.fn(),
  listActiveCategoriesDao: vi.fn(),
  lockActiveCategoryForUpdateDao: vi.fn(),
  softDeleteCategoryDao: vi.fn(),
  updateCategoryTxnDao: vi.fn(),
}))

import {
  createCategoryWithinLimitTxnDao,
  getCategoryByIdDao,
  listActiveCategoriesDao,
  lockActiveCategoryForUpdateDao,
  softDeleteCategoryDao,
  updateCategoryTxnDao,
} from '@/db/repositories/association-category-repository'
import {countClassifiedAdsByCategoryDao} from '@/db/repositories/classified-ad-repository'
import {countIncidentReportsByCategoryDao} from '@/db/repositories/incident-report-repository'
import {countMemberDocumentsByCategoryDao} from '@/db/repositories/member-document-repository'
import {countMemberQuestionsByCategoryDao} from '@/db/repositories/member-question-repository'
import {countSharedDocumentsByCategoryDao} from '@/db/repositories/shared-document-repository'
import {countVoirieItemsByStatusDao} from '@/db/repositories/voirie-repository'
import {withTenant} from '@/db/tenant-scope'

import {
  createAssociationCategoryService,
  deleteAssociationCategoryService,
  listActiveReportCategoriesPublicService,
  listAssociationCategoriesService,
  updateAssociationCategoryService,
} from '../association-category-service'
import {AuthorizationError} from '../errors/authorization-error'
import {
  CategoryInUseError,
  CategoryLimitReachedError,
  DuplicateCategoryNameError,
} from '../errors/category-errors'
import {NotFoundError} from '../errors/not-found-error'
import {
  CategoryDomainConst,
  MAX_CATEGORIES_PER_DOMAIN,
} from '../types/domain/association-category-types'
import {UserOrganizationRoleConst} from '../types/domain/auth-types'
import {OrganizationRole} from '../types/domain/organization-types'
import {User} from '../types/domain/user-types'
import {setupAuthUserMocked} from './helper-service-test'
import {userTest} from './service-test-data'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const OTHER_ORG_ID = '22222222-2222-4222-8222-222222222222'
const CATEGORY_ID = '33333333-3333-4333-8333-333333333333'
const REPORT = CategoryDomainConst.REPORT
const QUESTION = CategoryDomainConst.QUESTION

const withRole = (role: OrganizationRole, organizationId = ORG_ID): User => ({
  ...userTest,
  organizations: [
    {
      id: 'membership',
      organizationId,
      userId: userTest.id,
      role,
      createdAt: new Date(),
    },
  ],
})

const categoryRow = (overrides: Record<string, unknown> = {}) => ({
  id: CATEGORY_ID,
  organizationId: ORG_ID,
  domain: REPORT,
  name: "Fuite d'eau",
  routingEmail: null,
  createdAt: new Date('2026-09-01T08:00:00Z'),
  deletedAt: null,
  ...overrides,
})

const writeDaos = () => [
  createCategoryWithinLimitTxnDao,
  updateCategoryTxnDao,
  softDeleteCategoryDao,
]

const allDaos = () => [
  ...writeDaos(),
  listActiveCategoriesDao,
  getCategoryByIdDao,
  lockActiveCategoryForUpdateDao,
  countIncidentReportsByCategoryDao,
]

beforeEach(() => {
  vi.clearAllMocks()
  scope.current = undefined
  vi.mocked(listActiveCategoriesDao).mockResolvedValue([categoryRow()])
  vi.mocked(countIncidentReportsByCategoryDao).mockResolvedValue({})
  vi.mocked(countMemberQuestionsByCategoryDao).mockResolvedValue({})
  vi.mocked(countSharedDocumentsByCategoryDao).mockResolvedValue({})
  vi.mocked(countVoirieItemsByStatusDao).mockResolvedValue({})
  vi.mocked(getCategoryByIdDao).mockResolvedValue(categoryRow())
  vi.mocked(lockActiveCategoryForUpdateDao).mockResolvedValue(true)
  vi.mocked(createCategoryWithinLimitTxnDao).mockResolvedValue({
    status: 'created',
    row: categoryRow(),
  })
  vi.mocked(updateCategoryTxnDao).mockResolvedValue({
    status: 'updated',
    row: categoryRow(),
  })
  vi.mocked(softDeleteCategoryDao).mockResolvedValue(
    categoryRow({deletedAt: new Date()})
  )
})

describe.each([
  ['[ORGANIZATION OWNER]', UserOrganizationRoleConst.OWNER],
  ['[ORGANIZATION ADMIN]', UserOrganizationRoleConst.ADMIN],
])('%s administre les catégories (critères 4, 5, 6)', (_label, role) => {
  beforeEach(() => {
    setupAuthUserMocked(withRole(role))
  })

  it('should list the active categories of the domain under the tenant scope', async () => {
    let readUnder: string | undefined
    vi.mocked(listActiveCategoriesDao).mockImplementation(async () => {
      readUnder = scope.current
      return [categoryRow()]
    })

    const list = await listAssociationCategoriesService(ORG_ID, REPORT)

    expect(list.max).toBe(MAX_CATEGORIES_PER_DOMAIN)
    expect(list.items).toEqual([
      expect.objectContaining({name: "Fuite d'eau", routingEmail: null}),
    ])
    expect(listActiveCategoriesDao).toHaveBeenCalledWith(ORG_ID, REPORT)
    expect(readUnder).toBe(ORG_ID)
  })

  it('should tell, for each report category, how many reports it keeps (critère 5)', async () => {
    const other = '99999999-9999-4999-8999-999999999999'
    vi.mocked(listActiveCategoriesDao).mockResolvedValue([
      categoryRow(),
      categoryRow({id: other, name: 'Nuisance'}),
    ])
    let countedUnder: string | undefined
    vi.mocked(countIncidentReportsByCategoryDao).mockImplementation(
      async () => {
        countedUnder = scope.current
        return {[CATEGORY_ID]: 3}
      }
    )

    const list = await listAssociationCategoriesService(ORG_ID, REPORT)

    expect(list.items.map((item) => item.usageCount)).toEqual([3, 0])
    expect(countIncidentReportsByCategoryDao).toHaveBeenCalledWith(ORG_ID)
    expect(countedUnder).toBe(ORG_ID)
  })

  it('should create a category within the limit, under the tenant scope', async () => {
    let writtenUnder: string | undefined
    vi.mocked(createCategoryWithinLimitTxnDao).mockImplementation(async () => {
      writtenUnder = scope.current
      return {status: 'created', row: categoryRow()}
    })

    await createAssociationCategoryService({
      organizationId: ORG_ID,
      domain: REPORT,
      name: "  Fuite d'eau ",
    })

    expect(createCategoryWithinLimitTxnDao).toHaveBeenCalledWith(
      {
        organizationId: ORG_ID,
        domain: REPORT,
        name: "Fuite d'eau",
        routingEmail: null,
      },
      MAX_CATEGORIES_PER_DOMAIN
    )
    expect(writtenUnder).toBe(ORG_ID)
  })

  it.each([
    ['vide', ''],
    ['faite d espaces', '   '],
  ])(
    'should store an address left %s as absent (critère 6)',
    async (_label, routingEmail) => {
      await createAssociationCategoryService({
        organizationId: ORG_ID,
        domain: REPORT,
        name: 'Voirie',
        routingEmail,
      })

      expect(createCategoryWithinLimitTxnDao).toHaveBeenCalledWith(
        expect.objectContaining({routingEmail: null}),
        MAX_CATEGORIES_PER_DOMAIN
      )
    }
  )

  it('should store a filled address unchanged (critère 6)', async () => {
    await createAssociationCategoryService({
      organizationId: ORG_ID,
      domain: REPORT,
      name: 'Voirie',
      routingEmail: 'voirie@amis-etang.test',
    })

    expect(createCategoryWithinLimitTxnDao).toHaveBeenCalledWith(
      expect.objectContaining({routingEmail: 'voirie@amis-etang.test'}),
      MAX_CATEGORIES_PER_DOMAIN
    )
  })

  it('should refuse the 11th category with a dedicated error (critère 4)', async () => {
    vi.mocked(createCategoryWithinLimitTxnDao).mockResolvedValue({
      status: 'limit_reached',
    })

    await expect(
      createAssociationCategoryService({
        organizationId: ORG_ID,
        domain: REPORT,
        name: 'Onzième',
      })
    ).rejects.toThrow(CategoryLimitReachedError)
  })

  it('should refuse a duplicate name with a dedicated error', async () => {
    vi.mocked(createCategoryWithinLimitTxnDao).mockResolvedValue({
      status: 'duplicate_name',
    })

    await expect(
      createAssociationCategoryService({
        organizationId: ORG_ID,
        domain: REPORT,
        name: 'Nuisance',
      })
    ).rejects.toThrow(DuplicateCategoryNameError)
  })

  it('should update a category, empty address stored as absent', async () => {
    await updateAssociationCategoryService({
      organizationId: ORG_ID,
      domain: REPORT,
      categoryId: CATEGORY_ID,
      name: 'Voirie et chemins',
      routingEmail: ' ',
    })

    expect(updateCategoryTxnDao).toHaveBeenCalledWith(CATEGORY_ID, REPORT, {
      name: 'Voirie et chemins',
      routingEmail: null,
    })
  })

  it('should refuse a duplicate name on update', async () => {
    vi.mocked(updateCategoryTxnDao).mockResolvedValue({
      status: 'duplicate_name',
    })

    await expect(
      updateAssociationCategoryService({
        organizationId: ORG_ID,
        domain: REPORT,
        categoryId: CATEGORY_ID,
        name: 'Nuisance',
      })
    ).rejects.toThrow(DuplicateCategoryNameError)
  })

  it('should say not found when updating a missing or deleted category', async () => {
    vi.mocked(updateCategoryTxnDao).mockResolvedValue({status: 'not_found'})

    await expect(
      updateAssociationCategoryService({
        organizationId: ORG_ID,
        domain: REPORT,
        categoryId: CATEGORY_ID,
        name: 'Nuisance',
      })
    ).rejects.toThrow(NotFoundError)
  })

  it('should delete logically, never physically (critère 5)', async () => {
    let deletedUnder: string | undefined
    vi.mocked(softDeleteCategoryDao).mockImplementation(async () => {
      deletedUnder = scope.current
      return categoryRow({deletedAt: new Date()})
    })

    await deleteAssociationCategoryService({
      organizationId: ORG_ID,
      domain: REPORT,
      categoryId: CATEGORY_ID,
    })

    expect(softDeleteCategoryDao).toHaveBeenCalledWith(CATEGORY_ID, REPORT)
    expect(deletedUnder).toBe(ORG_ID)
  })

  it('should say not found when deleting a missing category', async () => {
    vi.mocked(softDeleteCategoryDao).mockResolvedValue(undefined)

    await expect(
      deleteAssociationCategoryService({
        organizationId: ORG_ID,
        domain: REPORT,
        categoryId: CATEGORY_ID,
      })
    ).rejects.toThrow(NotFoundError)
  })
})

describe('validation des catégories', () => {
  beforeEach(() => {
    setupAuthUserMocked(withRole(UserOrganizationRoleConst.OWNER))
  })

  it.each([
    ['un nom vide', {name: ''}],
    ['un nom fait d espaces', {name: '   '}],
    ['un nom de plus de 40 caractères', {name: 'a'.repeat(41)}],
    ['une adresse mal formée', {name: 'Voirie', routingEmail: 'voirie@'}],
    ['un domaine inconnu', {name: 'Voirie', domain: 'annonce'}],
    ['une association invalide', {name: 'Voirie', organizationId: 'x'}],
  ])('should reject %s without writing', async (_label, overrides) => {
    await expect(
      createAssociationCategoryService({
        organizationId: ORG_ID,
        domain: REPORT,
        ...overrides,
      } as never)
    ).rejects.toThrow()

    expect(createCategoryWithinLimitTxnDao).not.toHaveBeenCalled()
  })

  it('should accept a 40 characters name', async () => {
    await expect(
      createAssociationCategoryService({
        organizationId: ORG_ID,
        domain: REPORT,
        name: 'a'.repeat(40),
      })
    ).resolves.toMatchObject({id: CATEGORY_ID})
  })
})

describe.each([
  ['[ORGANIZATION MEMBER]', () => withRole(UserOrganizationRoleConst.MEMBER)],
  [
    '[USER NOT IN ORGANIZATION]',
    () => withRole(UserOrganizationRoleConst.OWNER, OTHER_ORG_ID),
  ],
  ['[USER] sans association', () => userTest as User],
  ['[PUBLIC]', () => undefined],
])('%s n’administre rien', (_label, userOf) => {
  beforeEach(() => {
    setupAuthUserMocked(userOf())
  })

  it('should NOT list the categories', async () => {
    await expect(
      listAssociationCategoriesService(ORG_ID, REPORT)
    ).rejects.toThrow(AuthorizationError)
    allDaos().forEach((dao) => expect(dao).not.toHaveBeenCalled())
  })

  it('should NOT create a category', async () => {
    await expect(
      createAssociationCategoryService({
        organizationId: ORG_ID,
        domain: REPORT,
        name: 'Voirie',
      })
    ).rejects.toThrow(AuthorizationError)
    allDaos().forEach((dao) => expect(dao).not.toHaveBeenCalled())
  })

  it('should NOT update a category', async () => {
    await expect(
      updateAssociationCategoryService({
        organizationId: ORG_ID,
        domain: REPORT,
        categoryId: CATEGORY_ID,
        name: 'Voirie',
      })
    ).rejects.toThrow(AuthorizationError)
    allDaos().forEach((dao) => expect(dao).not.toHaveBeenCalled())
  })

  it('should NOT delete a category', async () => {
    await expect(
      deleteAssociationCategoryService({
        organizationId: ORG_ID,
        domain: REPORT,
        categoryId: CATEGORY_ID,
      })
    ).rejects.toThrow(AuthorizationError)
    allDaos().forEach((dao) => expect(dao).not.toHaveBeenCalled())
  })
})

describe('[PUBLIC] listActiveReportCategoriesPublicService — le formulaire du site', () => {
  beforeEach(() => {
    setupAuthUserMocked(undefined)
  })

  it('should read the active report categories without any session, id and name only', async () => {
    let readUnder: string | undefined
    vi.mocked(listActiveCategoriesDao).mockImplementation(async () => {
      readUnder = scope.current
      return [categoryRow({routingEmail: 'forage@amis-etang.test'})]
    })

    const categories = await listActiveReportCategoriesPublicService(ORG_ID)

    expect(categories).toEqual([{id: CATEGORY_ID, name: "Fuite d'eau"}])
    expect(listActiveCategoriesDao).toHaveBeenCalledWith(ORG_ID, REPORT)
    expect(readUnder).toBe(ORG_ID)
  })

  it('should refuse an invalid association id without reading', async () => {
    await expect(
      listActiveReportCategoriesPublicService('pas-un-uuid')
    ).rejects.toThrow()
    expect(listActiveCategoriesDao).not.toHaveBeenCalled()
  })
})

describe('[s23] domaine question — sujets des questions', () => {
  it.each([
    ['[ORGANIZATION OWNER]', UserOrganizationRoleConst.OWNER],
    ['[ORGANIZATION ADMIN]', UserOrganizationRoleConst.ADMIN],
  ])(
    '%s lists the question categories with their question counts',
    async (_label, role) => {
      setupAuthUserMocked(withRole(role))
      vi.mocked(listActiveCategoriesDao).mockResolvedValue([
        categoryRow({domain: QUESTION, name: 'Voirie'}),
      ])
      let countedUnder: string | undefined
      vi.mocked(countMemberQuestionsByCategoryDao).mockImplementation(
        async () => {
          countedUnder = scope.current
          return {[CATEGORY_ID]: 2}
        }
      )

      const list = await listAssociationCategoriesService(ORG_ID, QUESTION)

      expect(listActiveCategoriesDao).toHaveBeenCalledWith(ORG_ID, QUESTION)
      expect(list.items).toEqual([
        expect.objectContaining({domain: QUESTION, usageCount: 2}),
      ])
      expect(countMemberQuestionsByCategoryDao).toHaveBeenCalledWith(ORG_ID)
      expect(countIncidentReportsByCategoryDao).not.toHaveBeenCalled()
      expect(countedUnder).toBe(ORG_ID)
    }
  )

  it('[ORGANIZATION MEMBER] should NOT manage the question categories', async () => {
    setupAuthUserMocked(withRole(UserOrganizationRoleConst.MEMBER))

    await expect(
      listAssociationCategoriesService(ORG_ID, QUESTION)
    ).rejects.toThrow(AuthorizationError)
    await expect(
      createAssociationCategoryService({
        organizationId: ORG_ID,
        domain: QUESTION,
        name: 'Voirie',
      })
    ).rejects.toThrow(AuthorizationError)
    allDaos().forEach((dao) => expect(dao).not.toHaveBeenCalled())
    expect(countMemberQuestionsByCategoryDao).not.toHaveBeenCalled()
  })

  it('should create, update and delete within the question domain only', async () => {
    setupAuthUserMocked(withRole(UserOrganizationRoleConst.OWNER))

    await createAssociationCategoryService({
      organizationId: ORG_ID,
      domain: QUESTION,
      name: 'Voirie',
    })
    await updateAssociationCategoryService({
      organizationId: ORG_ID,
      domain: QUESTION,
      categoryId: CATEGORY_ID,
      name: 'Voirie',
    })
    await deleteAssociationCategoryService({
      organizationId: ORG_ID,
      domain: QUESTION,
      categoryId: CATEGORY_ID,
    })

    expect(createCategoryWithinLimitTxnDao).toHaveBeenCalledWith(
      expect.objectContaining({domain: QUESTION}),
      MAX_CATEGORIES_PER_DOMAIN
    )
    expect(updateCategoryTxnDao).toHaveBeenCalledWith(
      CATEGORY_ID,
      QUESTION,
      expect.anything()
    )
    expect(softDeleteCategoryDao).toHaveBeenCalledWith(CATEGORY_ID, QUESTION)
  })

  it('should refuse the 11th question category, the limit being per domain', async () => {
    setupAuthUserMocked(withRole(UserOrganizationRoleConst.OWNER))
    vi.mocked(createCategoryWithinLimitTxnDao).mockResolvedValue({
      status: 'limit_reached',
    })

    await expect(
      createAssociationCategoryService({
        organizationId: ORG_ID,
        domain: QUESTION,
        name: 'Onzième',
      })
    ).rejects.toThrow(CategoryLimitReachedError)
    expect(createCategoryWithinLimitTxnDao).toHaveBeenCalledWith(
      expect.objectContaining({domain: QUESTION}),
      MAX_CATEGORIES_PER_DOMAIN
    )
  })

  it('[PUBLIC] the public report form never reads the question domain', async () => {
    setupAuthUserMocked(undefined)

    await listActiveReportCategoriesPublicService(ORG_ID)

    expect(listActiveCategoriesDao).toHaveBeenCalledWith(ORG_ID, REPORT)
    expect(listActiveCategoriesDao).not.toHaveBeenCalledWith(ORG_ID, QUESTION)
  })
})

describe('[s31] domaine document — catégories des documents partagés', () => {
  const DOCUMENT = CategoryDomainConst.DOCUMENT

  it.each([
    ['[ORGANIZATION OWNER]', UserOrganizationRoleConst.OWNER],
    ['[ORGANIZATION ADMIN]', UserOrganizationRoleConst.ADMIN],
  ])(
    '%s lists the document categories with their document counts',
    async (_label, role) => {
      setupAuthUserMocked(withRole(role))
      vi.mocked(listActiveCategoriesDao).mockResolvedValue([
        categoryRow({domain: DOCUMENT, name: 'Statuts'}),
      ])
      let countedUnder: string | undefined
      vi.mocked(countSharedDocumentsByCategoryDao).mockImplementation(
        async () => {
          countedUnder = scope.current
          return {[CATEGORY_ID]: 3}
        }
      )

      const list = await listAssociationCategoriesService(ORG_ID, DOCUMENT)

      expect(listActiveCategoriesDao).toHaveBeenCalledWith(ORG_ID, DOCUMENT)
      expect(list.items).toEqual([
        expect.objectContaining({domain: DOCUMENT, usageCount: 3}),
      ])
      expect(countIncidentReportsByCategoryDao).not.toHaveBeenCalled()
      expect(countMemberQuestionsByCategoryDao).not.toHaveBeenCalled()
      expect(countedUnder).toBe(ORG_ID)
    }
  )

  it('[ORGANIZATION MEMBER] should NOT manage the document categories (shared.document.manage)', async () => {
    setupAuthUserMocked(withRole(UserOrganizationRoleConst.MEMBER))

    await expect(
      listAssociationCategoriesService(ORG_ID, DOCUMENT)
    ).rejects.toThrow(AuthorizationError)
    await expect(
      createAssociationCategoryService({
        organizationId: ORG_ID,
        domain: DOCUMENT,
        name: 'Statuts',
      })
    ).rejects.toThrow(AuthorizationError)
    allDaos().forEach((dao) => expect(dao).not.toHaveBeenCalled())
    expect(countSharedDocumentsByCategoryDao).not.toHaveBeenCalled()
  })

  it('[OTHER ORGANIZATION OWNER] should NOT manage the document categories of another association', async () => {
    setupAuthUserMocked(withRole(UserOrganizationRoleConst.OWNER, OTHER_ORG_ID))

    await expect(
      listAssociationCategoriesService(ORG_ID, DOCUMENT)
    ).rejects.toThrow(AuthorizationError)
    expect(countSharedDocumentsByCategoryDao).not.toHaveBeenCalled()
  })
})

describe('[s32] domaine member_document — catégories des documents nominatifs', () => {
  const MEMBER_DOCUMENT = CategoryDomainConst.MEMBER_DOCUMENT

  it.each([
    ['[ORGANIZATION OWNER]', UserOrganizationRoleConst.OWNER],
    ['[ORGANIZATION ADMIN]', UserOrganizationRoleConst.ADMIN],
  ])(
    '%s lists the member document categories with their document counts',
    async (_label, role) => {
      setupAuthUserMocked(withRole(role))
      vi.mocked(listActiveCategoriesDao).mockResolvedValue([
        categoryRow({domain: MEMBER_DOCUMENT, name: 'Facture'}),
      ])
      vi.mocked(countMemberDocumentsByCategoryDao).mockResolvedValue({
        [CATEGORY_ID]: 5,
      })

      const list = await listAssociationCategoriesService(
        ORG_ID,
        MEMBER_DOCUMENT
      )

      expect(listActiveCategoriesDao).toHaveBeenCalledWith(
        ORG_ID,
        MEMBER_DOCUMENT
      )
      expect(list.items).toEqual([
        expect.objectContaining({domain: MEMBER_DOCUMENT, usageCount: 5}),
      ])
      expect(countSharedDocumentsByCategoryDao).not.toHaveBeenCalled()
    }
  )

  it('[ORGANIZATION MEMBER] should NOT manage the member document categories (member.document.manage)', async () => {
    setupAuthUserMocked(withRole(UserOrganizationRoleConst.MEMBER))

    await expect(
      listAssociationCategoriesService(ORG_ID, MEMBER_DOCUMENT)
    ).rejects.toThrow(AuthorizationError)
    await expect(
      createAssociationCategoryService({
        organizationId: ORG_ID,
        domain: MEMBER_DOCUMENT,
        name: 'Facture',
      })
    ).rejects.toThrow(AuthorizationError)
    allDaos().forEach((dao) => expect(dao).not.toHaveBeenCalled())
    expect(countMemberDocumentsByCategoryDao).not.toHaveBeenCalled()
  })
})

describe('[s35a] domaine classified_ad — catégories des petites annonces', () => {
  const CLASSIFIED_AD = CategoryDomainConst.CLASSIFIED_AD

  it('déclare le domaine classified_ad parmi les domaines', () => {
    expect(CLASSIFIED_AD).toBe('classified_ad')
  })

  it.each([
    ['[ORGANIZATION OWNER]', UserOrganizationRoleConst.OWNER],
    ['[ORGANIZATION ADMIN]', UserOrganizationRoleConst.ADMIN],
  ])(
    '%s lists the classified ad categories with their ad counts',
    async (_label, role) => {
      setupAuthUserMocked(withRole(role))
      vi.mocked(listActiveCategoriesDao).mockResolvedValue([
        categoryRow({domain: CLASSIFIED_AD, name: 'Services'}),
      ])
      let countedUnder: string | undefined
      vi.mocked(countClassifiedAdsByCategoryDao).mockImplementation(
        async () => {
          countedUnder = scope.current
          return {[CATEGORY_ID]: 4}
        }
      )

      const list = await listAssociationCategoriesService(ORG_ID, CLASSIFIED_AD)

      expect(listActiveCategoriesDao).toHaveBeenCalledWith(
        ORG_ID,
        CLASSIFIED_AD
      )
      expect(list.items).toEqual([
        expect.objectContaining({domain: CLASSIFIED_AD, usageCount: 4}),
      ])
      expect(countClassifiedAdsByCategoryDao).toHaveBeenCalledWith(ORG_ID)
      expect(countMemberQuestionsByCategoryDao).not.toHaveBeenCalled()
      expect(countIncidentReportsByCategoryDao).not.toHaveBeenCalled()
      expect(countedUnder).toBe(ORG_ID)
    }
  )

  it('[ORGANIZATION MEMBER] should NOT manage the classified ad categories (annonce.manage)', async () => {
    setupAuthUserMocked(withRole(UserOrganizationRoleConst.MEMBER))

    await expect(
      listAssociationCategoriesService(ORG_ID, CLASSIFIED_AD)
    ).rejects.toThrow(AuthorizationError)
    await expect(
      createAssociationCategoryService({
        organizationId: ORG_ID,
        domain: CLASSIFIED_AD,
        name: 'Services',
      })
    ).rejects.toThrow(AuthorizationError)
    allDaos().forEach((dao) => expect(dao).not.toHaveBeenCalled())
    expect(countClassifiedAdsByCategoryDao).not.toHaveBeenCalled()
  })

  it('should refuse the 11th classified ad category (critère 2)', async () => {
    setupAuthUserMocked(withRole(UserOrganizationRoleConst.ADMIN))
    vi.mocked(createCategoryWithinLimitTxnDao).mockResolvedValue({
      status: 'limit_reached',
    })

    await expect(
      createAssociationCategoryService({
        organizationId: ORG_ID,
        domain: CLASSIFIED_AD,
        name: 'Onzième',
      })
    ).rejects.toThrow(CategoryLimitReachedError)
    expect(createCategoryWithinLimitTxnDao).toHaveBeenCalledWith(
      expect.objectContaining({domain: CLASSIFIED_AD}),
      MAX_CATEGORIES_PER_DOMAIN
    )
  })

  it('should write and delete within the classified_ad domain only', async () => {
    setupAuthUserMocked(withRole(UserOrganizationRoleConst.OWNER))

    await updateAssociationCategoryService({
      organizationId: ORG_ID,
      domain: CLASSIFIED_AD,
      categoryId: CATEGORY_ID,
      name: 'Services',
    })
    await deleteAssociationCategoryService({
      organizationId: ORG_ID,
      domain: CLASSIFIED_AD,
      categoryId: CATEGORY_ID,
    })

    expect(updateCategoryTxnDao).toHaveBeenCalledWith(
      CATEGORY_ID,
      CLASSIFIED_AD,
      expect.anything()
    )
    expect(softDeleteCategoryDao).toHaveBeenCalledWith(
      CATEGORY_ID,
      CLASSIFIED_AD
    )
  })
})

describe('[s34] domaine voirie_status — statuts de la voirie', () => {
  const VOIRIE_STATUS = CategoryDomainConst.VOIRIE_STATUS

  it('déclare le domaine voirie_status parmi les domaines', () => {
    expect(VOIRIE_STATUS).toBe('voirie_status')
  })

  it.each([
    ['[ORGANIZATION OWNER]', UserOrganizationRoleConst.OWNER],
    ['[ORGANIZATION ADMIN]', UserOrganizationRoleConst.ADMIN],
  ])(
    '%s lists the voirie statuses with how many items carry them',
    async (_label, role) => {
      setupAuthUserMocked(withRole(role))
      vi.mocked(listActiveCategoriesDao).mockResolvedValue([
        categoryRow({domain: VOIRIE_STATUS, name: 'Bon état'}),
      ])
      let countedUnder: string | undefined
      vi.mocked(countVoirieItemsByStatusDao).mockImplementation(async () => {
        countedUnder = scope.current
        return {[CATEGORY_ID]: 6}
      })

      const list = await listAssociationCategoriesService(ORG_ID, VOIRIE_STATUS)

      expect(listActiveCategoriesDao).toHaveBeenCalledWith(
        ORG_ID,
        VOIRIE_STATUS
      )
      expect(list.items).toEqual([
        expect.objectContaining({domain: VOIRIE_STATUS, usageCount: 6}),
      ])
      expect(countedUnder).toBe(ORG_ID)
      expect(countClassifiedAdsByCategoryDao).not.toHaveBeenCalled()
    }
  )

  it('[ORGANIZATION MEMBER] should NOT manage the voirie statuses (voirie.manage)', async () => {
    setupAuthUserMocked(withRole(UserOrganizationRoleConst.MEMBER))

    await expect(
      listAssociationCategoriesService(ORG_ID, VOIRIE_STATUS)
    ).rejects.toThrow(AuthorizationError)
    await expect(
      createAssociationCategoryService({
        organizationId: ORG_ID,
        domain: VOIRIE_STATUS,
        name: 'Bon état',
      })
    ).rejects.toThrow(AuthorizationError)
    await expect(
      deleteAssociationCategoryService({
        organizationId: ORG_ID,
        domain: VOIRIE_STATUS,
        categoryId: CATEGORY_ID,
      })
    ).rejects.toThrow(AuthorizationError)
    allDaos().forEach((dao) => expect(dao).not.toHaveBeenCalled())
    expect(countVoirieItemsByStatusDao).not.toHaveBeenCalled()
  })

  it('should refuse the 11th voirie status', async () => {
    setupAuthUserMocked(withRole(UserOrganizationRoleConst.ADMIN))
    vi.mocked(createCategoryWithinLimitTxnDao).mockResolvedValue({
      status: 'limit_reached',
    })

    await expect(
      createAssociationCategoryService({
        organizationId: ORG_ID,
        domain: VOIRIE_STATUS,
        name: 'Onzième',
      })
    ).rejects.toThrow(CategoryLimitReachedError)
  })

  it('A2 — refuses to delete a status still carried by items, and says how many', async () => {
    setupAuthUserMocked(withRole(UserOrganizationRoleConst.ADMIN))
    vi.mocked(countVoirieItemsByStatusDao).mockResolvedValue({
      [CATEGORY_ID]: 3,
    })

    const attempt = deleteAssociationCategoryService({
      organizationId: ORG_ID,
      domain: VOIRIE_STATUS,
      categoryId: CATEGORY_ID,
    })

    await expect(attempt).rejects.toThrow(CategoryInUseError)
    await expect(attempt).rejects.toMatchObject({usageCount: 3})
    expect(softDeleteCategoryDao).not.toHaveBeenCalled()
  })

  it('A2 — deletes a voirie status that no item carries', async () => {
    setupAuthUserMocked(withRole(UserOrganizationRoleConst.OWNER))
    vi.mocked(countVoirieItemsByStatusDao).mockResolvedValue({
      'another-status': 2,
    })

    await deleteAssociationCategoryService({
      organizationId: ORG_ID,
      domain: VOIRIE_STATUS,
      categoryId: CATEGORY_ID,
    })

    expect(softDeleteCategoryDao).toHaveBeenCalledWith(
      CATEGORY_ID,
      VOIRIE_STATUS
    )
  })

  it('revue M1 — locks the status FOR UPDATE, then counts, then deletes, in one tenant scope', async () => {
    setupAuthUserMocked(withRole(UserOrganizationRoleConst.OWNER))
    const steps: {step: string; scope: string | undefined}[] = []
    vi.mocked(lockActiveCategoryForUpdateDao).mockImplementation(async () => {
      steps.push({step: 'lock', scope: scope.current})
      return true
    })
    vi.mocked(countVoirieItemsByStatusDao).mockImplementation(async () => {
      steps.push({step: 'count', scope: scope.current})
      return {}
    })
    vi.mocked(softDeleteCategoryDao).mockImplementation(async () => {
      steps.push({step: 'delete', scope: scope.current})
      return categoryRow({domain: VOIRIE_STATUS, deletedAt: new Date()})
    })

    await deleteAssociationCategoryService({
      organizationId: ORG_ID,
      domain: VOIRIE_STATUS,
      categoryId: CATEGORY_ID,
    })

    expect(lockActiveCategoryForUpdateDao).toHaveBeenCalledWith(
      CATEGORY_ID,
      VOIRIE_STATUS
    )
    expect(steps).toEqual([
      {step: 'lock', scope: ORG_ID},
      {step: 'count', scope: ORG_ID},
      {step: 'delete', scope: ORG_ID},
    ])
    expect(withTenant).toHaveBeenCalledTimes(1)
  })

  it('revue M1 — says not found, without counting or writing, when the status is no longer active', async () => {
    setupAuthUserMocked(withRole(UserOrganizationRoleConst.OWNER))
    vi.mocked(lockActiveCategoryForUpdateDao).mockResolvedValue(false)

    await expect(
      deleteAssociationCategoryService({
        organizationId: ORG_ID,
        domain: VOIRIE_STATUS,
        categoryId: CATEGORY_ID,
      })
    ).rejects.toThrow(NotFoundError)
    expect(countVoirieItemsByStatusDao).not.toHaveBeenCalled()
    expect(softDeleteCategoryDao).not.toHaveBeenCalled()
  })

  it('revue M1 — takes no row lock in the other domains', async () => {
    setupAuthUserMocked(withRole(UserOrganizationRoleConst.OWNER))

    await deleteAssociationCategoryService({
      organizationId: ORG_ID,
      domain: CategoryDomainConst.REPORT,
      categoryId: CATEGORY_ID,
    })

    expect(lockActiveCategoryForUpdateDao).not.toHaveBeenCalled()
    expect(softDeleteCategoryDao).toHaveBeenCalledWith(
      CATEGORY_ID,
      CategoryDomainConst.REPORT
    )
  })

  it('A2 — keeps the logical deletion of a carried category in the other domains', async () => {
    setupAuthUserMocked(withRole(UserOrganizationRoleConst.OWNER))
    vi.mocked(countClassifiedAdsByCategoryDao).mockResolvedValue({
      [CATEGORY_ID]: 5,
    })
    vi.mocked(countIncidentReportsByCategoryDao).mockResolvedValue({
      [CATEGORY_ID]: 5,
    })

    for (const domain of [
      CategoryDomainConst.CLASSIFIED_AD,
      CategoryDomainConst.REPORT,
    ]) {
      await deleteAssociationCategoryService({
        organizationId: ORG_ID,
        domain,
        categoryId: CATEGORY_ID,
      })
      expect(softDeleteCategoryDao).toHaveBeenCalledWith(CATEGORY_ID, domain)
    }
  })
})
