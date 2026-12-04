import {describe, expect, it, vi} from 'vitest'

vi.mock('next/navigation', () => ({
  usePathname: () => '/bureau/droits',
}))

import {render, screen} from '@/__tests__/customRender'
import {SidebarProvider} from '@/components/ui/sidebar'
import {ACTION_REGISTRY} from '@/services/types/domain/action-registry-types'

import {BureauSidebar} from './bureau-sidebar'

/**
 * Entree « Droits par role » (s37b, decision 3) : groupe « L'association »,
 * apres « Reglages », sans icone ; visible seulement avec
 * `association.permissions.manage`.
 */
const renderWith = (allowedActions: string[]) =>
  render(
    <SidebarProvider>
      <BureauSidebar
        associationName="ASL Les Pins"
        allowedActions={allowedActions}
      />
    </SidebarProvider>
  )

const defaultActionsOf = (role: 'owner' | 'board') =>
  ACTION_REGISTRY.filter((action) => action.defaultRoles.includes(role)).map(
    (action) => action.id
  )

describe('BureauSidebar — entree « Droits par rôle » (s37b)', () => {
  it('la presidente la voit par defaut, apres « Réglages », sans icone', () => {
    renderWith(defaultActionsOf('owner'))

    const entry = screen.getByRole('link', {name: 'Droits par rôle'})
    expect(entry).toHaveAttribute('href', '/bureau/droits')
    expect(entry).toHaveAttribute('aria-current', 'page')
    expect(entry.querySelector('svg')).toBeNull()
    const links = screen
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'))
    expect(links.indexOf('/bureau/droits')).toBe(
      links.indexOf('/bureau/reglages') + 1
    )
  })

  it('le Bureau ne la voit pas par defaut', () => {
    renderWith(defaultActionsOf('board'))

    expect(screen.queryByRole('link', {name: 'Droits par rôle'})).toBeNull()
    expect(screen.getByRole('link', {name: 'Réglages'})).toBeInTheDocument()
  })

  it('le Bureau la voit quand la presidente lui ouvre le droit', () => {
    renderWith([...defaultActionsOf('board'), 'association.permissions.manage'])

    expect(
      screen.getByRole('link', {name: 'Droits par rôle'})
    ).toBeInTheDocument()
  })
})
