import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('@/db/tenant-scope', () => ({
  withTenant: vi.fn(async (_organizationId: string, callback: () => unknown) =>
    callback()
  ),
}))
vi.mock('@/db/repositories/news-repository', () => ({
  countPublishedNewsDao: vi.fn(),
  createNewsDao: vi.fn(),
  getNewsByIdDao: vi.fn(),
  getNewsBySlugDao: vi.fn(),
  getNewsPageByOrganizationDao: vi.fn(),
  getPublishedNewsPageDao: vi.fn(),
  isNewsSlugTakenDao: vi.fn(),
  updateNewsDao: vi.fn(),
  updateNewsStatusDao: vi.fn(),
}))
vi.mock('@/db/repositories/shared-document-repository', () => ({
  createSharedDocumentDao: vi.fn(),
  deleteSharedDocumentDao: vi.fn(),
  getSharedDocumentByIdDao: vi.fn(),
  listSharedDocumentsDao: vi.fn(),
  countSharedDocumentsByCategoryDao: vi.fn(),
}))
vi.mock('@/db/repositories/association-category-repository', () => ({
  listActiveCategoriesDao: vi.fn(),
}))
vi.mock('@/lib/files/storage/storage-factory', () => ({
  createStorage: vi.fn(() => ({
    upload: vi.fn(),
    download: vi.fn(),
    delete: vi.fn(),
    list: vi.fn(),
  })),
}))

import {getNewsByIdDao} from '@/db/repositories/news-repository'
import {
  getSharedDocumentByIdDao,
  listSharedDocumentsDao,
} from '@/db/repositories/shared-document-repository'

import {getAuthUser} from '../authentication/auth-service'
import {AuthorizationError} from '../errors/authorization-error'
import {publishNewsService} from '../news-service'
import {
  getSharedDocumentsForMemberService,
  readSharedDocumentFileService,
} from '../shared-document-service'
import {TenantActionOverrides} from '../types/domain/action-matrix-types'
import {ActionIdConst} from '../types/domain/action-registry-types'
import {OrganizationRole} from '../types/domain/organization-types'
import {User} from '../types/domain/user-types'
import {userTest} from './service-test-data'

/**
 * Critere 1 de s37a, cote serveur : un retrait de droit bloque l'appel direct
 * du service, sans passer par l'interface. La surcharge arrive avec le compte
 * rendu par `getAuthUser` (ADR 080).
 */
const ORG_ID = '11111111-1111-4111-8111-111111111111'
const NEWS_ID = '33333333-3333-4333-8333-333333333333'
const DOCUMENT_ID = '44444444-4444-4444-8444-444444444444'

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

const withdrawn = (
  actionId: string,
  role: 'board' | 'member'
): TenantActionOverrides => ({
  organizationId: ORG_ID,
  overrides: [{actionId, role, allowed: false}],
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getNewsByIdDao).mockResolvedValue(undefined)
  vi.mocked(listSharedDocumentsDao).mockResolvedValue([])
  vi.mocked(getSharedDocumentByIdDao).mockResolvedValue(undefined)
})

describe('publishNewsService — news.manage retire au Bureau', () => {
  it('refuse l appel direct du Bureau, sans lire l actualite', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(
      withRole('board', withdrawn(ActionIdConst.NEWS_MANAGE, 'board'))
    )

    await expect(
      publishNewsService({organizationId: ORG_ID, newsId: NEWS_ID})
    ).rejects.toBeInstanceOf(AuthorizationError)
    expect(getNewsByIdDao).not.toHaveBeenCalled()
  })

  it('sans surcharge, le Bureau passe le controle (defaut inchange)', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(withRole('board'))

    await expect(
      publishNewsService({organizationId: ORG_ID, newsId: NEWS_ID})
    ).rejects.not.toBeInstanceOf(AuthorizationError)
    expect(getNewsByIdDao).toHaveBeenCalled()
  })
})

describe('documents partages — shared.document.read retire au role member', () => {
  const memberWithout = () =>
    withRole('member', withdrawn(ActionIdConst.SHARED_DOCUMENT_READ, 'member'))

  it('refuse la liste de l espace membre', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(memberWithout())

    await expect(
      getSharedDocumentsForMemberService(ORG_ID)
    ).rejects.toBeInstanceOf(AuthorizationError)
    expect(listSharedDocumentsDao).not.toHaveBeenCalled()
  })

  it('refuse le telechargement d un document', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(memberWithout())

    await expect(
      readSharedDocumentFileService(ORG_ID, DOCUMENT_ID)
    ).rejects.toBeInstanceOf(AuthorizationError)
    expect(getSharedDocumentByIdDao).not.toHaveBeenCalled()
  })

  it('sans surcharge, un membre lit la liste (defaut inchange)', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(withRole('member'))

    await expect(getSharedDocumentsForMemberService(ORG_ID)).resolves.toEqual(
      []
    )
  })
})
