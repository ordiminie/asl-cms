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
  decideClassifiedAdDao: vi.fn(),
  deleteClassifiedAdDao: vi.fn(),
  getClassifiedAdByIdDao: vi.fn(),
  getPublishedClassifiedAdsPageDao: vi.fn(),
  listClassifiedAdsOfProfilesDao: vi.fn(),
  listPendingClassifiedAdsDao: vi.fn(),
  listPublishedClassifiedAdsDao: vi.fn(),
  resubmitClassifiedAdDao: vi.fn(),
}))
vi.mock('@/db/repositories/association-category-repository', () => ({
  listActiveCategoriesDao: vi.fn(),
}))
vi.mock('@/db/repositories/scheduled-job-repository', () => ({
  enqueueScheduledJobTxnDao: vi.fn(),
}))
vi.mock('../member-profile-access-service', () => ({
  getMyAccessibleProfiles: vi.fn(),
}))

import {listActiveCategoriesDao} from '@/db/repositories/association-category-repository'
import {
  decideClassifiedAdDao,
  deleteClassifiedAdDao,
  getClassifiedAdByIdDao,
  getPublishedClassifiedAdsPageDao,
  listPendingClassifiedAdsDao,
} from '@/db/repositories/classified-ad-repository'
import {enqueueScheduledJobTxnDao} from '@/db/repositories/scheduled-job-repository'

import {
  acceptClassifiedAdService,
  deleteClassifiedAdService,
  editAndAcceptClassifiedAdService,
  getClassifiedAdForReviewService,
  getPublishedClassifiedAdsPageService,
  listClassifiedAdCategoriesForBoardService,
  listPendingClassifiedAdsService,
  rejectClassifiedAdService,
} from '../classified-ad-service'
import {AuthorizationError} from '../errors/authorization-error'
import {NotFoundError} from '../errors/not-found-error'
import {ValidationError} from '../errors/validation-error'
import {TenantActionOverrides} from '../types/domain/action-matrix-types'
import {ActionIdConst} from '../types/domain/action-registry-types'
import {CategoryDomainConst} from '../types/domain/association-category-types'
import {CLASSIFIED_ADS_BUREAU_PAGE_SIZE} from '../types/domain/classified-ad-types'
import {OrganizationRole} from '../types/domain/organization-types'
import {User} from '../types/domain/user-types'
import {setupAuthUserMocked} from './helper-service-test'
import {userTest, userTestSuperAdmin} from './service-test-data'

/**
 * Modération des petites annonces par le bureau (s35b), sous `annonce.manage`.
 * Les DAO sont mockés ; la RLS se prouve en e2e.
 */

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const AD_ID = '22222222-2222-4222-8222-222222222222'
const PROFILE_ID = '33333333-3333-4333-8333-333333333333'
const CATEGORY_ID = '44444444-4444-4444-8444-444444444444'
const FOREIGN_CATEGORY_ID = '66666666-6666-4666-8666-666666666666'

const withRole = (
  role: OrganizationRole,
  actionOverrides?: TenantActionOverrides
): User => ({
  ...userTest,
  organizations: [
    {
      id: `${ORG_ID}-${role}`,
      organizationId: ORG_ID,
      userId: userTest.id,
      role,
      createdAt: new Date(),
    },
  ],
  ...(actionOverrides ? {actionOverrides} : {}),
})

const boardWithoutRight = withRole('board', {
  organizationId: ORG_ID,
  overrides: [
    {
      actionId: ActionIdConst.CLASSIFIED_AD_MANAGE,
      role: 'board',
      allowed: false,
    },
  ],
})

const categoryRow = () => ({
  id: CATEGORY_ID,
  organizationId: ORG_ID,
  domain: CategoryDomainConst.CLASSIFIED_AD,
  name: 'Services',
  routingEmail: null,
  createdAt: new Date('2026-11-01T08:00:00Z'),
  deletedAt: null,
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

const edition = (overrides: Record<string, unknown> = {}) => ({
  organizationId: ORG_ID,
  adId: AD_ID,
  categoryId: CATEGORY_ID,
  title: 'Titre du bureau',
  body: 'Texte du bureau',
  contactPhone: '',
  contactEmail: 'lucie@example.org',
  ...overrides,
})

const rejection = (reason = 'Merci de préciser le lieu.') => ({
  organizationId: ORG_ID,
  adId: AD_ID,
  reason,
})

const boardDaos = () => [
  decideClassifiedAdDao,
  deleteClassifiedAdDao,
  getClassifiedAdByIdDao,
  getPublishedClassifiedAdsPageDao,
  listPendingClassifiedAdsDao,
  listActiveCategoriesDao,
]

/** Chaque opération du bureau, appelée sur la même annonce. */
const everyBoardOperation = () => [
  () => listPendingClassifiedAdsService(ORG_ID),
  () => getPublishedClassifiedAdsPageService(ORG_ID, 1),
  () => getClassifiedAdForReviewService(ORG_ID, AD_ID),
  () => listClassifiedAdCategoriesForBoardService(ORG_ID),
  () => acceptClassifiedAdService(ORG_ID, AD_ID),
  () => editAndAcceptClassifiedAdService(edition()),
  () => rejectClassifiedAdService(rejection()),
  () => deleteClassifiedAdService(ORG_ID, AD_ID),
]

beforeEach(() => {
  vi.clearAllMocks()
  scope.current = undefined
  setupAuthUserMocked(withRole('board'))
  vi.mocked(listActiveCategoriesDao).mockResolvedValue([categoryRow()])
  vi.mocked(listPendingClassifiedAdsDao).mockResolvedValue([])
  vi.mocked(getPublishedClassifiedAdsPageDao).mockResolvedValue({
    rows: [],
    total: 0,
  })
  vi.mocked(getClassifiedAdByIdDao).mockResolvedValue(adRow() as never)
  vi.mocked(decideClassifiedAdDao).mockResolvedValue(
    adRow({status: 'published'}) as never
  )
  vi.mocked(deleteClassifiedAdDao).mockResolvedValue(true)
})

describe('modération — refus sans annonce.manage', () => {
  it.each([
    ['[GUEST]', undefined],
    ['[ORGANIZATION MEMBER]', withRole('member')],
    ['[ORGANIZATION BOARD] privé du droit par surcharge', boardWithoutRight],
  ])(
    '%s : chaque opération est refusée sans toucher la base',
    async (_label, user) => {
      setupAuthUserMocked(user)

      for (const operation of everyBoardOperation()) {
        await expect(operation()).rejects.toThrow(AuthorizationError)
      }
      boardDaos().forEach((dao) => expect(dao).not.toHaveBeenCalled())
    }
  )

  it.each([
    ['[ORGANIZATION BOARD]', withRole('board')],
    ['[ORGANIZATION OWNER]', withRole('owner')],
    ['[SUPER_ADMIN]', userTestSuperAdmin],
  ])('%s : chaque opération passe le contrôle', async (_label, user) => {
    setupAuthUserMocked(user)

    for (const operation of everyBoardOperation()) {
      await expect(operation()).resolves.not.toThrow()
    }
  })
})

describe('listPendingClassifiedAdsService — file « À modérer »', () => {
  it('lit les annonces en attente sous le tenant, avec le nom de la fiche', async () => {
    let readUnder: string | undefined
    vi.mocked(listPendingClassifiedAdsDao).mockImplementation(async () => {
      readUnder = scope.current
      return [
        adRow({
          resubmittedAt: new Date('2026-12-03T10:00:00Z'),
          rejectionReason: 'Merci de préciser le lieu.',
          rejectedAt: new Date('2026-12-02T10:00:00Z'),
        }),
      ] as never
    })

    const queue = await listPendingClassifiedAdsService(ORG_ID)

    expect(listPendingClassifiedAdsDao).toHaveBeenCalledWith(ORG_ID)
    expect(readUnder).toBe(ORG_ID)
    expect(queue).toEqual([
      expect.objectContaining({
        id: AD_ID,
        memberId: PROFILE_ID,
        memberName: 'Lucie Moreau',
        categoryName: 'Services',
        categoryDeleted: false,
        status: 'pending',
        resubmittedAt: new Date('2026-12-03T10:00:00Z'),
        rejectionReason: 'Merci de préciser le lieu.',
      }),
    ])
  })
})

describe('getPublishedClassifiedAdsPageService — « Publiées », 25 par page', () => {
  it('lit la page demandée et dit le nombre de pages', async () => {
    vi.mocked(getPublishedClassifiedAdsPageDao).mockResolvedValue({
      rows: [adRow({status: 'published'})] as never,
      total: 30,
    })

    const page = await getPublishedClassifiedAdsPageService(ORG_ID, 2)

    expect(getPublishedClassifiedAdsPageDao).toHaveBeenCalledWith(
      ORG_ID,
      2,
      CLASSIFIED_ADS_BUREAU_PAGE_SIZE
    )
    expect(page).toEqual(
      expect.objectContaining({
        page: 2,
        pageSize: 25,
        total: 30,
        totalPages: 2,
      })
    )
    expect(page.items).toHaveLength(1)
  })

  it('ramène une page au-delà de la fin à la dernière', async () => {
    vi.mocked(getPublishedClassifiedAdsPageDao)
      .mockResolvedValueOnce({rows: [], total: 30})
      .mockResolvedValueOnce({rows: [adRow()] as never, total: 30})

    const page = await getPublishedClassifiedAdsPageService(ORG_ID, 9)

    expect(getPublishedClassifiedAdsPageDao).toHaveBeenLastCalledWith(
      ORG_ID,
      2,
      CLASSIFIED_ADS_BUREAU_PAGE_SIZE
    )
    expect(page.page).toBe(2)
  })

  it('refuse une page invalide', async () => {
    await expect(
      getPublishedClassifiedAdsPageService(ORG_ID, 0)
    ).rejects.toThrow()
    expect(getPublishedClassifiedAdsPageDao).not.toHaveBeenCalled()
  })
})

describe('getClassifiedAdForReviewService — examen', () => {
  it('rend l annonce et l historique de son dernier rejet', async () => {
    vi.mocked(getClassifiedAdByIdDao).mockResolvedValue(
      adRow({
        rejectionReason: 'Merci de préciser le lieu.',
        rejectedAt: new Date('2026-12-02T10:00:00Z'),
        resubmittedAt: new Date('2026-12-03T10:00:00Z'),
      }) as never
    )

    const ad = await getClassifiedAdForReviewService(ORG_ID, AD_ID)

    expect(ad).toEqual(
      expect.objectContaining({
        id: AD_ID,
        memberName: 'Lucie Moreau',
        rejectionReason: 'Merci de préciser le lieu.',
        rejectedAt: new Date('2026-12-02T10:00:00Z'),
        resubmittedAt: new Date('2026-12-03T10:00:00Z'),
      })
    )
  })

  it('une annonce introuvable (supprimée, autre tenant) lève NotFoundError', async () => {
    vi.mocked(getClassifiedAdByIdDao).mockResolvedValue(undefined)

    await expect(
      getClassifiedAdForReviewService(ORG_ID, AD_ID)
    ).rejects.toThrow(NotFoundError)
  })
})

describe('listClassifiedAdCategoriesForBoardService (choix 7)', () => {
  it('offre les catégories actives du domaine, même à un compte sans fiche', async () => {
    await expect(
      listClassifiedAdCategoriesForBoardService(ORG_ID)
    ).resolves.toEqual([{id: CATEGORY_ID, name: 'Services'}])
    expect(listActiveCategoriesDao).toHaveBeenCalledWith(
      ORG_ID,
      CategoryDomainConst.CLASSIFIED_AD
    )
  })
})

describe('acceptClassifiedAdService (critères 1 et 2)', () => {
  it('publie l annonce en attente, sous le tenant, sans rien d autre', async () => {
    let writtenUnder: string | undefined
    vi.mocked(decideClassifiedAdDao).mockImplementation(async () => {
      writtenUnder = scope.current
      return adRow({
        status: 'published',
        publishedAt: new Date('2026-12-04T10:00:00Z'),
      }) as never
    })

    await expect(acceptClassifiedAdService(ORG_ID, AD_ID)).resolves.toEqual({
      status: 'decided',
    })
    expect(decideClassifiedAdDao).toHaveBeenCalledWith({
      id: AD_ID,
      kind: 'accept',
    })
    expect(writtenUnder).toBe(ORG_ID)
  })

  it('n écrit ni le décideur, ni une date de fin, ni une tâche planifiée', async () => {
    await acceptClassifiedAdService(ORG_ID, AD_ID)

    const [written] = vi.mocked(decideClassifiedAdDao).mock.calls[0]
    expect(JSON.stringify(written)).not.toContain(userTest.id)
    expect(Object.keys(written).sort()).toEqual(['id', 'kind'])
    expect(enqueueScheduledJobTxnDao).not.toHaveBeenCalled()
  })

  it('conserve le dernier rejet : accepter ne remet pas le motif à zéro (choix 8)', async () => {
    await acceptClassifiedAdService(ORG_ID, AD_ID)

    expect(decideClassifiedAdDao).toHaveBeenCalledWith(
      expect.not.objectContaining({rejectionReason: expect.anything()})
    )
  })

  it('une annonce déjà décidée ou supprimée rend already_decided (choix 6)', async () => {
    vi.mocked(decideClassifiedAdDao).mockResolvedValue(undefined)

    await expect(acceptClassifiedAdService(ORG_ID, AD_ID)).resolves.toEqual({
      status: 'already_decided',
    })
  })

  it('refuse un identifiant invalide sans appeler la base', async () => {
    await expect(acceptClassifiedAdService(ORG_ID, '../x')).rejects.toThrow()
    expect(decideClassifiedAdDao).not.toHaveBeenCalled()
  })
})

describe('editAndAcceptClassifiedAdService (critère 1)', () => {
  it('publie le contenu modifié par le bureau, marqué edited_by_board', async () => {
    await expect(editAndAcceptClassifiedAdService(edition())).resolves.toEqual({
      status: 'decided',
    })

    expect(decideClassifiedAdDao).toHaveBeenCalledWith({
      id: AD_ID,
      kind: 'accept_edited',
      categoryId: CATEGORY_ID,
      title: 'Titre du bureau',
      body: 'Texte du bureau',
      contactPhone: null,
      contactEmail: 'lucie@example.org',
    })
  })

  it('applique les règles de saisie du membre : aucune coordonnée refusée', async () => {
    await expect(
      editAndAcceptClassifiedAdService(edition({contactEmail: ''}))
    ).rejects.toThrow()
    expect(decideClassifiedAdDao).not.toHaveBeenCalled()
  })

  it('refuse une catégorie supprimée ou d un autre tenant', async () => {
    await expect(
      editAndAcceptClassifiedAdService(
        edition({categoryId: FOREIGN_CATEGORY_ID})
      )
    ).rejects.toThrow(ValidationError)
    expect(decideClassifiedAdDao).not.toHaveBeenCalled()
  })

  it('une annonce déjà décidée rend already_decided', async () => {
    vi.mocked(decideClassifiedAdDao).mockResolvedValue(undefined)

    await expect(editAndAcceptClassifiedAdService(edition())).resolves.toEqual({
      status: 'already_decided',
    })
  })
})

describe('rejectClassifiedAdService (critère 1)', () => {
  it('rejette avec le motif, sans les espaces autour', async () => {
    await expect(
      rejectClassifiedAdService(rejection('  Merci de préciser le lieu.  '))
    ).resolves.toEqual({status: 'decided'})

    expect(decideClassifiedAdDao).toHaveBeenCalledWith({
      id: AD_ID,
      kind: 'reject',
      reason: 'Merci de préciser le lieu.',
    })
  })

  it.each(['', '   '])('refuse un rejet sans motif (%j)', async (reason) => {
    await expect(rejectClassifiedAdService(rejection(reason))).rejects.toThrow()
    expect(decideClassifiedAdDao).not.toHaveBeenCalled()
  })

  it('une annonce déjà décidée rend already_decided', async () => {
    vi.mocked(decideClassifiedAdDao).mockResolvedValue(undefined)

    await expect(rejectClassifiedAdService(rejection())).resolves.toEqual({
      status: 'already_decided',
    })
  })
})

describe('deleteClassifiedAdService (critère 3)', () => {
  it('supprime l annonce, publiée ou en attente, sous le tenant', async () => {
    let deletedUnder: string | undefined
    vi.mocked(deleteClassifiedAdDao).mockImplementation(async () => {
      deletedUnder = scope.current
      return true
    })

    await expect(deleteClassifiedAdService(ORG_ID, AD_ID)).resolves.toEqual({
      status: 'decided',
    })
    expect(deleteClassifiedAdDao).toHaveBeenCalledWith(AD_ID)
    expect(deletedUnder).toBe(ORG_ID)
  })

  it('une annonce déjà supprimée rend already_decided', async () => {
    vi.mocked(deleteClassifiedAdDao).mockResolvedValue(false)

    await expect(deleteClassifiedAdService(ORG_ID, AD_ID)).resolves.toEqual({
      status: 'already_decided',
    })
  })
})
