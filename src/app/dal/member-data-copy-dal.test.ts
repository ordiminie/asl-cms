import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/app/dal/association-identity-dal', () => ({
  getCurrentBureauRightsDal: vi.fn(),
}))
vi.mock('@/app/dal/tenant-dal', () => ({
  requireCurrentTenantDal: vi.fn(),
}))
vi.mock('@/services/facades/member-data-copy-service-facade', () => ({
  getMyDataCopyStatusService: vi.fn(),
  getMemberDataCopyPanelService: vi.fn(),
}))

import {getCurrentBureauRightsDal} from '@/app/dal/association-identity-dal'
import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {
  getMemberDataCopyPanelService,
  getMyDataCopyStatusService,
} from '@/services/facades/member-data-copy-service-facade'

import {
  canProduceMemberDataCopyDal,
  getMemberDataCopyPanelDal,
  getMyDataCopyDal,
} from './member-data-copy-dal'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'
const PROFILE_ID = '33333333-3333-4333-8333-333333333333'

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireCurrentTenantDal).mockResolvedValue({
    id: TENANT_ID,
  } as never)
})

describe('canProduceMemberDataCopyDal (s40)', () => {
  it('ouvre la carte avec member.data.copy, la ferme sans', async () => {
    vi.mocked(getCurrentBureauRightsDal).mockResolvedValue([
      'member.data.copy',
      'member.profile.manage',
      'member.note.manage',
    ])
    await expect(canProduceMemberDataCopyDal()).resolves.toBe(true)

    vi.mocked(getCurrentBureauRightsDal).mockResolvedValue([
      'member.note.manage',
    ])
    await expect(canProduceMemberDataCopyDal()).resolves.toBe(false)
  })

  it.each([
    [
      'member.note.manage retiré',
      ['member.data.copy', 'member.profile.manage'],
    ],
    [
      'member.profile.manage retiré',
      ['member.data.copy', 'member.note.manage'],
    ],
  ])('carte absente : %s (M1)', async (_label, rights) => {
    vi.mocked(getCurrentBureauRightsDal).mockResolvedValue(rights)
    await expect(canProduceMemberDataCopyDal()).resolves.toBe(false)
  })
})

describe('getMyDataCopyDal (s40)', () => {
  it('lit la carte du compte connecté sur l’association du domaine', async () => {
    const dto = {coverage: {profiles: [], additionalOn: []}, copy: null}
    vi.mocked(getMyDataCopyStatusService).mockResolvedValue(dto)

    await expect(getMyDataCopyDal()).resolves.toBe(dto)
    expect(getMyDataCopyStatusService).toHaveBeenCalledWith(TENANT_ID)
  })

  it('un compte sans espace membre : pas de carte', async () => {
    vi.mocked(getMyDataCopyStatusService).mockRejectedValue(
      new AuthorizationError()
    )

    await expect(getMyDataCopyDal()).resolves.toBeUndefined()
  })
})

describe('getMemberDataCopyPanelDal (s40)', () => {
  it('lit le panneau de la fiche, par la façade', async () => {
    vi.mocked(getMemberDataCopyPanelService).mockResolvedValue({} as never)

    await getMemberDataCopyPanelDal(TENANT_ID, PROFILE_ID, 2)

    expect(getMemberDataCopyPanelService).toHaveBeenCalledWith(
      TENANT_ID,
      PROFILE_ID,
      2
    )
  })
})
