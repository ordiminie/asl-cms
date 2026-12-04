import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}))
vi.mock('@/app/dal/tenant-dal', () => ({
  getCurrentTenantDal: vi.fn(),
  requireCurrentTenantDal: vi.fn(),
}))
vi.mock('@/services/facades/association-identity-service-facade', () => ({
  canAccessBureauService: vi.fn(),
  canManageAssociationIdentityService: vi.fn(),
}))
vi.mock('@/services/facades/association-settings-service-facade', () => ({
  canManageAssociationSettingsService: vi.fn(),
}))

import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {canAccessBureauService} from '@/services/facades/association-identity-service-facade'
import {canManageAssociationSettingsService} from '@/services/facades/association-settings-service-facade'

import {canAccessCurrentBureauDal} from './association-identity-dal'
import {canManageCurrentAssociationSettingsDal} from './association-settings-dal'

/**
 * Gardes du back-office sur l'association du domaine appele (s37a,
 * decisions 9 et 10) : l'acces par le role, les reglages par leur action.
 */
const TENANT_ID = '11111111-1111-4111-8111-111111111111'

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireCurrentTenantDal).mockResolvedValue({
    id: TENANT_ID,
  } as never)
})

describe('canAccessCurrentBureauDal', () => {
  it('juge l acces au back-office sur l association du domaine', async () => {
    vi.mocked(canAccessBureauService).mockResolvedValue(true)

    await expect(canAccessCurrentBureauDal()).resolves.toBe(true)
    expect(canAccessBureauService).toHaveBeenCalledWith(TENANT_ID)
  })

  it('rend le refus du service', async () => {
    vi.mocked(canAccessBureauService).mockResolvedValue(false)

    await expect(canAccessCurrentBureauDal()).resolves.toBe(false)
  })
})

describe('canManageCurrentAssociationSettingsDal', () => {
  it('juge la garde des reglages sur l association du domaine', async () => {
    vi.mocked(canManageAssociationSettingsService).mockResolvedValue(false)

    await expect(canManageCurrentAssociationSettingsDal()).resolves.toBe(false)
    expect(canManageAssociationSettingsService).toHaveBeenCalledWith(TENANT_ID)
  })
})
