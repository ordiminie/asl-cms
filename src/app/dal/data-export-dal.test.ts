import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/app/dal/association-identity-dal', () => ({
  getCurrentBureauRightsDal: vi.fn(),
}))
vi.mock('@/app/dal/tenant-dal', () => ({
  requireCurrentTenantDal: vi.fn(),
}))
vi.mock('@/services/facades/data-export-service-facade', () => ({
  getDataExportStatusService: vi.fn(),
}))

import {getCurrentBureauRightsDal} from '@/app/dal/association-identity-dal'
import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {getDataExportStatusService} from '@/services/facades/data-export-service-facade'

import {
  canExportCurrentAssociationDataDal,
  getCurrentDataExportStatusDal,
} from './data-export-dal'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'

beforeEach(() => {
  vi.clearAllMocks()
})

describe('canExportCurrentAssociationDataDal (s38)', () => {
  it('ouvre l’écran avec association.data.export', async () => {
    vi.mocked(getCurrentBureauRightsDal).mockResolvedValue([
      'association.data.export',
    ])

    await expect(canExportCurrentAssociationDataDal()).resolves.toBe(true)
  })

  it('le ferme sans cette action', async () => {
    vi.mocked(getCurrentBureauRightsDal).mockResolvedValue([
      'association.permissions.manage',
    ])

    await expect(canExportCurrentAssociationDataDal()).resolves.toBe(false)
  })
})

describe('getCurrentDataExportStatusDal (s38)', () => {
  it('lit l’état de l’export de l’association du domaine, par la façade', async () => {
    vi.mocked(requireCurrentTenantDal).mockResolvedValue({
      id: TENANT_ID,
    } as never)
    vi.mocked(getDataExportStatusService).mockResolvedValue({status: 'none'})

    await expect(getCurrentDataExportStatusDal()).resolves.toEqual({
      status: 'none',
    })
    expect(getDataExportStatusService).toHaveBeenCalledWith(TENANT_ID)
  })
})
