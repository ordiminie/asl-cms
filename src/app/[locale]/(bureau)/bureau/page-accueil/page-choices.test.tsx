import {ReactElement} from 'react'
import {beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next-intl/server', async () => {
  const actual =
    await vi.importActual<typeof import('next-intl/server')>('next-intl/server')

  return {...actual, setRequestLocale: vi.fn()}
})
vi.mock('@/app/dal/tenant-dal', () => ({requireCurrentTenantDal: vi.fn()}))
vi.mock('@/app/dal/home-page-dal', () => ({
  canManageCurrentHomePageDal: vi.fn(),
  getHomePageForBureauDal: vi.fn(),
  homePageTag: (organizationId: string) => `home-page:${organizationId}`,
}))
vi.mock('@/app/dal/page-dal', () => ({
  getPageChoicesForBureauDal: vi.fn(),
  getPagesForBureauDal: vi.fn(),
}))
vi.mock('./actions', () => ({saveHomePageAction: vi.fn()}))

import {render, screen} from '@/__tests__/customRender'
import {
  canManageCurrentHomePageDal,
  getHomePageForBureauDal,
} from '@/app/dal/home-page-dal'
import {
  getPageChoicesForBureauDal,
  getPagesForBureauDal,
} from '@/app/dal/page-dal'
import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'

import BureauHomePage from './page'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'

const renderPage = async () => {
  const element = (await BureauHomePage({
    params: Promise.resolve({locale: 'fr'}),
  })) as ReactElement<{children: ReactElement}>
  const section = element.props.children
  const type = section.type as (props: unknown) => Promise<ReactElement>
  render(await type(section.props))
}

beforeAll(() => {
  Element.prototype.hasPointerCapture = vi.fn(() => false)
  Element.prototype.scrollIntoView = vi.fn()
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireCurrentTenantDal).mockResolvedValue({id: TENANT_ID} as never)
  vi.mocked(canManageCurrentHomePageDal).mockResolvedValue(true)
  vi.mocked(getHomePageForBureauDal).mockResolvedValue({page: null})
  vi.mocked(getPageChoicesForBureauDal).mockResolvedValue([])
})

/**
 * Lecture croisee corrigee (s37a, decision 10, piege s44) : l'accueil liste
 * les pages par sa propre action, jamais par `page.manage`.
 */
describe('/bureau/page-accueil — lecture dediee des pages', () => {
  it('lit les pages offertes a l accueil, pas la liste de gestion', async () => {
    await renderPage()

    expect(getPageChoicesForBureauDal).toHaveBeenCalledWith(TENANT_ID, 'home')
    expect(getPagesForBureauDal).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', {level: 1})).toBeInTheDocument()
  })
})
