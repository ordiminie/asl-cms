import {ReactElement} from 'react'
import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next-intl/server', async () => {
  const actual =
    await vi.importActual<typeof import('next-intl/server')>('next-intl/server')

  return {...actual, setRequestLocale: vi.fn()}
})
vi.mock('@/app/dal/tenant-dal', () => ({requireEnabledModuleDal: vi.fn()}))
vi.mock('@/app/dal/classified-ad-dal', () => ({
  canManageCurrentClassifiedAdsDal: vi.fn(),
}))
vi.mock('@/app/dal/association-category-dal', () => ({
  getClassifiedAdCategoriesForBureauDal: vi.fn(),
}))
vi.mock('./actions', () => ({
  createClassifiedAdCategoryAction: vi.fn(),
  deleteClassifiedAdCategoryAction: vi.fn(),
  updateClassifiedAdCategoryAction: vi.fn(),
}))

import {render, screen, within} from '@/__tests__/customRender'
import {getClassifiedAdCategoriesForBureauDal} from '@/app/dal/association-category-dal'
import {canManageCurrentClassifiedAdsDal} from '@/app/dal/classified-ad-dal'
import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'

import BureauClassifiedAdCategoriesPage from './page'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'

const category = (id: string, name: string, usageCount = 0) => ({
  id,
  organizationId: TENANT_ID,
  domain: 'classified_ad' as const,
  name,
  routingEmail: null,
  createdAt: new Date('2026-12-01T10:00:00Z'),
  usageCount,
})

const renderPage = async () => {
  const element = (await BureauClassifiedAdCategoriesPage({
    params: Promise.resolve({locale: 'fr'}),
  })) as ReactElement<{children: ReactElement}>
  const section = element.props.children
  const type = section.type as (props: unknown) => Promise<ReactElement>

  render(await type(section.props))
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireEnabledModuleDal).mockResolvedValue({id: TENANT_ID} as never)
  vi.mocked(canManageCurrentClassifiedAdsDal).mockResolvedValue(true)
  vi.mocked(getClassifiedAdCategoriesForBureauDal).mockResolvedValue({
    items: [category('c1', 'Divers', 2), category('c2', 'Services', 0)],
    max: 10,
  })
})

describe('/bureau/annonces/categories — écran G (critère 2)', () => {
  it('module inactif : introuvable avant toute lecture (critère 4)', async () => {
    vi.mocked(requireEnabledModuleDal).mockRejectedValue(
      new Error('NEXT_NOT_FOUND')
    )

    await expect(renderPage()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(requireEnabledModuleDal).toHaveBeenCalledWith('annonces')
    expect(canManageCurrentClassifiedAdsDal).not.toHaveBeenCalled()
    expect(getClassifiedAdCategoriesForBureauDal).not.toHaveBeenCalled()
  })

  it('montre les catégories, le compteur sur 10 et l’usage, sans colonne d’adresse', async () => {
    await renderPage()

    expect(
      screen.getByRole('heading', {level: 1, name: 'Catégories des annonces'})
    ).toBeInTheDocument()
    expect(getClassifiedAdCategoriesForBureauDal).toHaveBeenCalledWith(
      TENANT_ID
    )
    expect(screen.getByText(/sur 10 possibles/)).toBeInTheDocument()
    expect(screen.queryByText('Adresse de routage')).toBeNull()
    expect(screen.getAllByText('2 annonces').length).toBeGreaterThan(0)
    const breadcrumb = screen.getByRole('navigation', {name: 'Fil d’Ariane'})
    expect(
      within(breadcrumb).getByRole('link', {name: 'Petites annonces'})
    ).toHaveAttribute('href', '/bureau/annonces')
  })

  it('refuse un compte sans annonce.manage, sans lire les catégories', async () => {
    vi.mocked(canManageCurrentClassifiedAdsDal).mockResolvedValue(false)

    await renderPage()

    expect(
      screen.getByText(/Cette page relève d’un droit qui n’est pas ouvert/)
    ).toBeInTheDocument()
    expect(getClassifiedAdCategoriesForBureauDal).not.toHaveBeenCalled()
  })
})
