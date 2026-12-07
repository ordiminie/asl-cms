import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({cacheLife: vi.fn(), cacheTag: vi.fn()}))
vi.mock('@/app/dal/tenant-dal', () => ({
  requireCurrentTenantDal: vi.fn(),
}))
vi.mock('@/services/facades/site-navigation-service-facade', () => ({
  canManageSiteNavigationService: vi.fn(),
  getMenuItemsForBureauService: vi.fn(),
  getPublicSiteNavigationService: vi.fn(),
  getSiteFooterService: vi.fn(),
}))

import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {getPublicSiteNavigationService} from '@/services/facades/site-navigation-service-facade'
import {SiteNavigationDTO} from '@/services/types/domain/site-navigation-types'

import {getCurrentPublicSiteNavigationDal} from './site-navigation-dal'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'

const navigation = (): SiteNavigationDTO => ({
  menu: [
    {kind: 'internal', id: 'm1', title: 'Accueil', href: '/'},
    {kind: 'internal', id: 'm2', title: 'Voirie', href: '/voirie'},
    {kind: 'internal', id: 'm3', title: 'Plan', href: '/voirie#plan'},
    {kind: 'internal', id: 'm4', title: 'Ancienne', href: '/voirie-ancienne'},
    {
      kind: 'external',
      id: 'm5',
      title: 'Mairie',
      href: 'https://mairie.example.fr/voirie',
    },
  ],
  footerContent: 'Pied',
})

const tenantWith = (enabledModules: string[]) =>
  ({id: TENANT_ID, enabledModules}) as never

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getPublicSiteNavigationService).mockResolvedValue(navigation())
})

describe('getCurrentPublicSiteNavigationDal — menu filtré par module (ADR 083)', () => {
  it('retire l entrée libre /voirie et ses sous-adresses quand le module est inactif', async () => {
    vi.mocked(requireCurrentTenantDal).mockResolvedValue(tenantWith([]))

    const nav = await getCurrentPublicSiteNavigationDal()

    expect(nav.menu.map((entry) => entry.id)).toEqual(['m1', 'm4', 'm5'])
    expect(nav.footerContent).toBe('Pied')
    expect(getPublicSiteNavigationService).toHaveBeenCalledWith(TENANT_ID)
  })

  it('garde toutes les entrées quand le module voirie est actif', async () => {
    vi.mocked(requireCurrentTenantDal).mockResolvedValue(tenantWith(['voirie']))

    const nav = await getCurrentPublicSiteNavigationDal()

    expect(nav.menu.map((entry) => entry.id)).toEqual([
      'm1',
      'm2',
      'm3',
      'm4',
      'm5',
    ])
  })
})
