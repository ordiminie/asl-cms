import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({cacheLife: vi.fn(), cacheTag: vi.fn()}))
vi.mock('@/app/dal/tenant-dal', () => ({requireCurrentTenantDal: vi.fn()}))
vi.mock('@/services/facades/page-service-facade', () => ({
  getPageChoicesService: vi.fn(),
}))

import {getPageChoicesService} from '@/services/facades/page-service-facade'

import {getPageChoicesForBureauDal} from './page-dal'

const ORG_ID = '11111111-1111-4111-8111-111111111111'

beforeEach(() => {
  vi.clearAllMocks()
})

describe('getPageChoicesForBureauDal (s37a, decision 10)', () => {
  it('lit les pages offertes au choix de l ecran, sans cache', async () => {
    vi.mocked(getPageChoicesService).mockResolvedValue([])

    await expect(getPageChoicesForBureauDal(ORG_ID, 'home')).resolves.toEqual(
      []
    )
    expect(getPageChoicesService).toHaveBeenCalledWith(ORG_ID, 'home')
  })
})
