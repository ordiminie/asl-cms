import {describe, expect, it, vi} from 'vitest'

vi.mock('next/navigation', () => ({
  usePathname: () => '/bureau/pages',
}))

import {render, screen} from '@/__tests__/customRender'
import {SidebarProvider} from '@/components/ui/sidebar'
import {ACTION_REGISTRY} from '@/services/types/domain/action-registry-types'

import {BureauSidebar} from './bureau-sidebar'

/**
 * Barre laterale filtree par les droits (s37a, decision 12, critere 1 en
 * interface) : une entree sans droit disparait, un groupe vide aussi.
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

const ALL_ACTIONS = ACTION_REGISTRY.map((action) => action.id)

describe('BureauSidebar — entrees filtrees par les droits', () => {
  it('avec les droits par defaut du Bureau, toutes les entrees sont visibles', () => {
    renderWith(
      ACTION_REGISTRY.filter((action) =>
        action.defaultRoles.includes('board')
      ).map((action) => action.id)
    )

    expect(screen.getAllByRole('link')).toHaveLength(23)
    expect(screen.getByText('Le site')).toBeInTheDocument()
    expect(screen.getByText("L'association")).toBeInTheDocument()
  })

  it('masque l entree d une action retiree', () => {
    renderWith(ALL_ACTIONS.filter((id) => id !== 'news.manage'))

    expect(screen.queryByRole('link', {name: 'Actualités'})).toBeNull()
    expect(screen.getByRole('link', {name: 'Pages'})).toBeInTheDocument()
  })

  it('masque les campagnes, relances, invitations et envois sans campaign.manage', () => {
    renderWith(ALL_ACTIONS.filter((id) => id !== 'campaign.manage'))

    for (const name of ['Campagnes', 'Relances', 'Invitations', 'Envois']) {
      expect(screen.queryByRole('link', {name})).toBeNull()
    }
  })

  it('masque un groupe dont aucune entree n est permise', () => {
    const siteActions = [
      'page.manage',
      'site.home.manage',
      'news.manage',
      'water.analysis.manage',
      'voirie.manage',
      'site.navigation.manage',
      'contact.message.read',
      'report.manage',
      'board.member.manage',
      'site.alert.manage',
    ]
    renderWith(ALL_ACTIONS.filter((id) => !siteActions.includes(id)))

    expect(screen.queryByText('Le site')).toBeNull()
    expect(screen.queryByRole('link', {name: 'Pages'})).toBeNull()
    expect(screen.getByRole('link', {name: 'Réglages'})).toBeInTheDocument()
  })
})
