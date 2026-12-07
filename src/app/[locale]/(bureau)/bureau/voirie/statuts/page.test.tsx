import {ReactElement} from 'react'
import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next-intl/server', async () => {
  const actual =
    await vi.importActual<typeof import('next-intl/server')>('next-intl/server')

  return {...actual, setRequestLocale: vi.fn()}
})
vi.mock('@/app/dal/tenant-dal', () => ({requireEnabledModuleDal: vi.fn()}))
vi.mock('@/app/dal/voirie-dal', () => ({
  canManageCurrentVoirieDal: vi.fn(),
}))
vi.mock('@/app/dal/association-category-dal', () => ({
  getVoirieStatusesForBureauDal: vi.fn(),
}))
vi.mock('./actions', () => ({
  createVoirieStatusAction: vi.fn(),
  deleteVoirieStatusAction: vi.fn(),
  updateVoirieStatusAction: vi.fn(),
}))

import {render, screen} from '@/__tests__/customRender'
import {getVoirieStatusesForBureauDal} from '@/app/dal/association-category-dal'
import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import {canManageCurrentVoirieDal} from '@/app/dal/voirie-dal'

import BureauVoirieStatusesPage from './page'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'

const status = (id: string, name: string, usageCount = 0) => ({
  id,
  organizationId: TENANT_ID,
  domain: 'voirie_status' as const,
  name,
  routingEmail: null,
  createdAt: new Date('2026-12-01T10:00:00Z'),
  usageCount,
})

const renderPage = async () => {
  const element = (await BureauVoirieStatusesPage({
    params: Promise.resolve({locale: 'fr'}),
  })) as ReactElement<{children: ReactElement}>
  const section = element.props.children
  const type = section.type as (props: unknown) => Promise<ReactElement>

  render(await type(section.props))
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireEnabledModuleDal).mockResolvedValue({id: TENANT_ID} as never)
  vi.mocked(canManageCurrentVoirieDal).mockResolvedValue(true)
  vi.mocked(getVoirieStatusesForBureauDal).mockResolvedValue({
    items: [status('s1', 'À réparer', 2), status('s2', 'Bon état', 0)],
    max: 10,
  })
})

describe('/bureau/voirie/statuts — écran F (s34)', () => {
  it('réutilise l écran des catégories : titre, compteur, usage, sans adresse', async () => {
    await renderPage()

    expect(
      screen.getByRole('heading', {level: 1, name: 'Statuts de la voirie'})
    ).toBeInTheDocument()
    expect(screen.getByText('2 statuts sur 10 possibles.')).toBeInTheDocument()
    expect(screen.getAllByText('2 éléments').length).toBeGreaterThan(0)
    expect(screen.queryByText('Adresse de routage')).not.toBeInTheDocument()
    expect(screen.getByRole('link', {name: 'Voirie'})).toHaveAttribute(
      'href',
      '/bureau/voirie'
    )
    expect(getVoirieStatusesForBureauDal).toHaveBeenCalledWith(TENANT_ID)
  })

  it('refus s59 : sans le droit, aucune lecture', async () => {
    vi.mocked(canManageCurrentVoirieDal).mockResolvedValue(false)

    await renderPage()

    expect(getVoirieStatusesForBureauDal).not.toHaveBeenCalled()
  })

  it('module inactif : introuvable avant toute lecture', async () => {
    vi.mocked(requireEnabledModuleDal).mockRejectedValue(
      new Error('NEXT_NOT_FOUND')
    )

    await expect(renderPage()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(requireEnabledModuleDal).toHaveBeenCalledWith('voirie')
    expect(getVoirieStatusesForBureauDal).not.toHaveBeenCalled()
  })
})
