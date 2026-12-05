import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/app/dal/tenant-dal', () => ({requireCurrentTenantDal: vi.fn()}))
vi.mock('@/services/facades/action-permission-service-facade', () => ({
  listAllowedActionsService: vi.fn(),
}))
vi.mock('@/services/facades/association-identity-service-facade', () => ({
  canAccessBureauService: vi.fn(),
  canManageAssociationIdentityService: vi.fn(),
}))

import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {listAllowedActionsService} from '@/services/facades/action-permission-service-facade'

import {getCurrentBureauRightsDal} from './association-identity-dal'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireCurrentTenantDal).mockResolvedValue({
    id: TENANT_ID,
    enabledModules: ['annonces'],
  } as never)
})

describe('getCurrentBureauRightsDal (s37a, decision 12)', () => {
  it('lit les actions permises sur l association du domaine appele', async () => {
    vi.mocked(listAllowedActionsService).mockResolvedValue(['page.manage'])

    await expect(getCurrentBureauRightsDal()).resolves.toEqual(['page.manage'])
    expect(listAllowedActionsService).toHaveBeenCalledWith(TENANT_ID, [
      'annonces',
    ])
  })
})
