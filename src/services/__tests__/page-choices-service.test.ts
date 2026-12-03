import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('@/db/tenant-scope', () => ({
  withTenant: vi.fn(async (_organizationId: string, callback: () => unknown) =>
    callback()
  ),
}))
vi.mock('@/db/repositories/page-repository', () => ({
  createPageDao: vi.fn(),
  getPageByIdDao: vi.fn(),
  getPageBySlugDao: vi.fn(),
  getPagesByOrganizationDao: vi.fn(),
  reorderPageBlocksTxnDao: vi.fn(),
  updatePageDao: vi.fn(),
  updatePageStatusDao: vi.fn(),
}))

import {getPagesByOrganizationDao} from '@/db/repositories/page-repository'

import {getAuthUser} from '../authentication/auth-service'
import {AuthorizationError} from '../errors/authorization-error'
import {getPageChoicesService} from '../page-service'
import {ActionIdConst} from '../types/domain/action-registry-types'
import {User} from '../types/domain/user-types'
import {userTest} from './service-test-data'

/**
 * Lecture dediee des pages pour la page d'accueil et la navigation (s37a,
 * decision 10, piege s44) : gardee par l'action de l'ecran, pas par
 * `page.manage`.
 */
const ORG_ID = '11111111-1111-4111-8111-111111111111'

const boardWithout = (...actionIds: string[]): User => ({
  ...userTest,
  organizations: [
    {
      id: `${ORG_ID}-board`,
      organizationId: ORG_ID,
      userId: userTest.id,
      role: 'board',
      createdAt: new Date(),
    },
  ],
  actionOverrides: {
    organizationId: ORG_ID,
    overrides: actionIds.map((actionId) => ({
      actionId,
      role: 'board' as const,
      allowed: false,
    })),
  },
})

const PAGE_ROW = {
  id: '55555555-5555-4555-8555-555555555555',
  organizationId: ORG_ID,
  slug: 'reglement',
  title: 'Règlement',
  status: 'published',
  seoTitle: null,
  seoDescription: null,
  shareImageKey: null,
  shareImageAlt: null,
  createdAt: new Date('2026-12-01T10:00:00.000Z'),
  updatedAt: new Date('2026-12-01T10:00:00.000Z'),
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getPagesByOrganizationDao).mockResolvedValue([PAGE_ROW] as never)
})

describe('getPageChoicesService', () => {
  it('accueil : autorise par site.home.manage seul, sans page.manage', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(
      boardWithout(ActionIdConst.PAGE_MANAGE)
    )

    const pages = await getPageChoicesService(ORG_ID, 'home')

    expect(pages.map(({id, title, status}) => ({id, title, status}))).toEqual([
      {id: PAGE_ROW.id, title: 'Règlement', status: 'published'},
    ])
  })

  it('navigation : autorise par site.navigation.manage seul, sans page.manage', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(
      boardWithout(ActionIdConst.PAGE_MANAGE)
    )

    await expect(getPageChoicesService(ORG_ID, 'navigation')).resolves.toEqual([
      expect.objectContaining({id: PAGE_ROW.id, slug: 'reglement'}),
    ])
  })

  it('refuse sans l action de l ecran, sans lire', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(
      boardWithout(ActionIdConst.HOME_PAGE_MANAGE)
    )

    await expect(getPageChoicesService(ORG_ID, 'home')).rejects.toBeInstanceOf(
      AuthorizationError
    )
    expect(getPagesByOrganizationDao).not.toHaveBeenCalled()

    vi.mocked(getAuthUser).mockResolvedValue(
      boardWithout(ActionIdConst.SITE_NAVIGATION_MANAGE)
    )
    await expect(
      getPageChoicesService(ORG_ID, 'navigation')
    ).rejects.toBeInstanceOf(AuthorizationError)
  })
})
