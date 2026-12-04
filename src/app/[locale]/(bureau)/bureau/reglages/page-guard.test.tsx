import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next-intl/server', async () => {
  const messages = (await import('../../../../../../messages/fr.json')).default

  return {
    setRequestLocale: vi.fn(),
    getTranslations: async (namespace: string) => (key: string) =>
      [...namespace.split('.'), ...key.split('.')].reduce<unknown>(
        (node, part) => (node as Record<string, unknown>)?.[part],
        messages
      ) as string,
  }
})
vi.mock('@/app/dal/tenant-dal', () => ({requireCurrentTenantDal: vi.fn()}))
vi.mock('@/app/dal/association-identity-dal', () => ({
  canManageCurrentAssociationIdentityDal: vi.fn(),
}))
vi.mock('@/app/dal/association-settings-dal', () => ({
  canEditSuperAdminOnlySettingsDal: vi.fn(),
  canManageCurrentAssociationSettingsDal: vi.fn(),
  getAssociationSettingsDal: vi.fn(),
}))
vi.mock('@/app/dal/member-invoice-dal', () => ({
  getBillingSyncOverviewForBureauDal: vi.fn(),
}))
vi.mock('./actions', () => ({
  requestPennylaneSyncAction: vi.fn(),
  updateAssociationSettingsAction: vi.fn(),
}))

import {render, screen} from '@/__tests__/customRender'
import {canManageCurrentAssociationIdentityDal} from '@/app/dal/association-identity-dal'
import {
  canEditSuperAdminOnlySettingsDal,
  canManageCurrentAssociationSettingsDal,
  getAssociationSettingsDal,
} from '@/app/dal/association-settings-dal'
import {getBillingSyncOverviewForBureauDal} from '@/app/dal/member-invoice-dal'
import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {
  ASSOCIATION_SETTINGS_REGISTRY,
  resolveSettings,
} from '@/services/types/domain/association-settings-types'

import BureauSettingsPage from './page'

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const TENANT_ID = '11111111-1111-4111-8111-111111111111'

const renderPage = async () => {
  render(await BureauSettingsPage({params: Promise.resolve({locale: 'fr'})}))
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireCurrentTenantDal).mockResolvedValue({id: TENANT_ID} as never)
  vi.mocked(canEditSuperAdminOnlySettingsDal).mockResolvedValue(false)
  vi.mocked(getAssociationSettingsDal).mockResolvedValue(
    resolveSettings(ASSOCIATION_SETTINGS_REGISTRY, [])
  )
  vi.mocked(getBillingSyncOverviewForBureauDal).mockResolvedValue(undefined)
})

/** Garde de la page sur `association.settings.update` (s37a, decision 10). */
describe('Page « Réglages » — garde sur son action', () => {
  it('ouvre les réglages au Bureau privé de l identité', async () => {
    vi.mocked(canManageCurrentAssociationIdentityDal).mockResolvedValue(false)
    vi.mocked(canManageCurrentAssociationSettingsDal).mockResolvedValue(true)

    await renderPage()

    expect(getAssociationSettingsDal).toHaveBeenCalledWith(TENANT_ID)
  })

  it('refuse sans association.settings.update, sans rien lire', async () => {
    vi.mocked(canManageCurrentAssociationIdentityDal).mockResolvedValue(true)
    vi.mocked(canManageCurrentAssociationSettingsDal).mockResolvedValue(false)

    await renderPage()

    expect(getAssociationSettingsDal).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', {level: 1})).toBeInTheDocument()
  })
})
