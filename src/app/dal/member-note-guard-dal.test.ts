import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/app/dal/tenant-dal', () => ({requireCurrentTenantDal: vi.fn()}))
vi.mock('@/services/facades/member-note-service-facade', () => ({
  canManageMemberNotesService: vi.fn(),
  listMemberNotesService: vi.fn(),
}))

import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {canManageMemberNotesService} from '@/services/facades/member-note-service-facade'

import {canManageCurrentMemberNotesDal} from './member-note-dal'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireCurrentTenantDal).mockResolvedValue({
    id: TENANT_ID,
  } as never)
})

describe('canManageCurrentMemberNotesDal (s37a)', () => {
  it('juge member.note.manage sur l association du domaine', async () => {
    vi.mocked(canManageMemberNotesService).mockResolvedValue(false)

    await expect(canManageCurrentMemberNotesDal()).resolves.toBe(false)
    expect(canManageMemberNotesService).toHaveBeenCalledWith(TENANT_ID)
  })
})
