import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/app/dal/association-identity-dal', () => ({
  getCurrentBureauRightsDal: vi.fn(),
}))
vi.mock('@/services/facades/action-permission-service-facade', () => ({
  getPermissionMatrixService: vi.fn(),
}))

import {getCurrentBureauRightsDal} from '@/app/dal/association-identity-dal'
import {getPermissionMatrixService} from '@/services/facades/action-permission-service-facade'

import {
  canManageCurrentPermissionsDal,
  getPermissionMatrixDal,
} from './action-permission-dal'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'

beforeEach(() => {
  vi.clearAllMocks()
})

describe('canManageCurrentPermissionsDal (s37b)', () => {
  it('ouvre l ecran avec association.permissions.manage', async () => {
    vi.mocked(getCurrentBureauRightsDal).mockResolvedValue([
      'page.manage',
      'association.permissions.manage',
    ])

    await expect(canManageCurrentPermissionsDal()).resolves.toBe(true)
  })

  it('le ferme sans cette action', async () => {
    vi.mocked(getCurrentBureauRightsDal).mockResolvedValue([
      'page.manage',
      'association.settings.update',
    ])

    await expect(canManageCurrentPermissionsDal()).resolves.toBe(false)
  })
})

describe('getPermissionMatrixDal (s37b)', () => {
  it('lit la matrice de l association passee, par le service', async () => {
    const view = {groups: [], viewerRole: 'owner' as const}
    vi.mocked(getPermissionMatrixService).mockResolvedValue(view)

    await expect(getPermissionMatrixDal(TENANT_ID)).resolves.toBe(view)
    expect(getPermissionMatrixService).toHaveBeenCalledWith(TENANT_ID)
  })
})
