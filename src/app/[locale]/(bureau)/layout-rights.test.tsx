import {ReactElement} from 'react'
import {beforeEach, describe, expect, it, vi} from 'vitest'

import {render, screen} from '@/__tests__/customRender'

vi.mock('server-only', () => ({}))
vi.mock('@/app/dal/tenant-dal', () => ({
  requireCurrentTenantDal: vi.fn(async () => ({
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Clos-Fleuri',
    slug: 'clos-fleuri',
    domain: 'clos-fleuri.test',
    enabledModules: [],
    logoKey: null,
    faviconKey: null,
  })),
}))
vi.mock('@/app/dal/association-identity-dal', () => ({
  canAccessCurrentBureauDal: vi.fn(),
  canManageCurrentAssociationIdentityDal: vi.fn(),
  getCurrentBureauRightsDal: vi.fn(),
}))
vi.mock('@/app/dal/member-space-dal', () => ({
  isPlainMemberOfCurrentAssociationDal: vi.fn(async () => false),
}))
vi.mock('@/components/features/association/bureau-sidebar', () => ({
  BureauSidebar: ({allowedActions}: {allowedActions?: string[]}) => (
    <nav aria-label="Menu du bureau">{allowedActions?.join(',')}</nav>
  ),
}))
vi.mock('@/components/features/association/bureau-menu-button', () => ({
  BureauMenuButton: () => null,
}))
vi.mock('@/components/ui/sidebar', () => ({
  SidebarProvider: ({children}: {children: React.ReactNode}) => children,
  SidebarInset: ({children}: {children: React.ReactNode}) => children,
}))

import {
  canAccessCurrentBureauDal,
  canManageCurrentAssociationIdentityDal,
  getCurrentBureauRightsDal,
} from '@/app/dal/association-identity-dal'

import BureauLayout from './layout'

const renderLayout = async () => {
  const suspense = BureauLayout({
    children: <p>Pages du site</p>,
  }) as ReactElement<{children: ReactElement}>
  const shell = suspense.props.children
  const type = shell.type as (props: unknown) => Promise<ReactElement>
  render(await type(shell.props))
}

beforeEach(() => {
  vi.clearAllMocks()
})

/**
 * Acces au back-office par le role, barre laterale par les droits (s37a,
 * decisions 9 et 12).
 */
describe('(bureau) — acces par le role, entrees par les droits', () => {
  it('garde le back-office a un Bureau prive de l identite', async () => {
    vi.mocked(canAccessCurrentBureauDal).mockResolvedValue(true)
    vi.mocked(canManageCurrentAssociationIdentityDal).mockResolvedValue(false)
    vi.mocked(getCurrentBureauRightsDal).mockResolvedValue(['page.manage'])

    await renderLayout()

    expect(screen.getByText('Pages du site')).toBeInTheDocument()
    expect(
      screen.getByRole('navigation', {name: 'Menu du bureau'})
    ).toHaveTextContent('page.manage')
  })

  it('refuse le back-office sans le role, sans lire les droits', async () => {
    vi.mocked(canAccessCurrentBureauDal).mockResolvedValue(false)

    await renderLayout()

    expect(screen.queryByText('Pages du site')).toBeNull()
    expect(getCurrentBureauRightsDal).not.toHaveBeenCalled()
  })
})
