import {ReactElement} from 'react'
import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next-intl/server', async () => {
  const actual =
    await vi.importActual<typeof import('next-intl/server')>('next-intl/server')

  return {...actual, setRequestLocale: vi.fn()}
})
vi.mock('@/app/dal/tenant-dal', () => ({requireCurrentTenantDal: vi.fn()}))
vi.mock('@/app/dal/site-navigation-dal', () => ({
  canManageCurrentSiteNavigationDal: vi.fn(),
  getSiteNavigationForBureauDal: vi.fn(),
  siteNavigationTag: (organizationId: string) =>
    `site-navigation:${organizationId}`,
}))
vi.mock('@/app/dal/page-dal', () => ({
  getPageChoicesForBureauDal: vi.fn(),
  getPagesForBureauDal: vi.fn(),
}))
vi.mock('./actions', () => ({
  addMenuItemAction: vi.fn(),
  addMenuLinkAction: vi.fn(),
  updateMenuLinkAction: vi.fn(),
  removeMenuItemAction: vi.fn(),
  reorderMenuItemsAction: vi.fn(),
  setMenuItemVisibilityAction: vi.fn(),
  saveSiteFooterAction: vi.fn(),
}))

import {render} from '@/__tests__/customRender'
import {
  getPageChoicesForBureauDal,
  getPagesForBureauDal,
} from '@/app/dal/page-dal'
import {
  canManageCurrentSiteNavigationDal,
  getSiteNavigationForBureauDal,
} from '@/app/dal/site-navigation-dal'
import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'

import BureauNavigationPage from './page'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'

const renderPage = async () => {
  const element = (await BureauNavigationPage({
    params: Promise.resolve({locale: 'fr'}),
  })) as ReactElement<{children: ReactElement}>
  const section = element.props.children
  const type = section.type as (props: unknown) => Promise<ReactElement>
  render(await type(section.props))
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireCurrentTenantDal).mockResolvedValue({id: TENANT_ID} as never)
  vi.mocked(canManageCurrentSiteNavigationDal).mockResolvedValue(true)
  vi.mocked(getSiteNavigationForBureauDal).mockResolvedValue({
    menu: [],
    footerContent: '',
  })
  vi.mocked(getPageChoicesForBureauDal).mockResolvedValue([])
})

/** Lecture croisee corrigee (s37a, decision 10) : par l'action de l'ecran. */
describe('/bureau/navigation — lecture dediee des pages', () => {
  it('lit les pages offertes au menu, pas la liste de gestion', async () => {
    await renderPage()

    expect(getPageChoicesForBureauDal).toHaveBeenCalledWith(
      TENANT_ID,
      'navigation'
    )
    expect(getPagesForBureauDal).not.toHaveBeenCalled()
  })
})
