import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next-intl/server', () => ({
  getTranslations: vi.fn(() =>
    Promise.resolve((key: string, values?: Record<string, unknown>) =>
      values ? `${key} ${JSON.stringify(values)}` : key
    )
  ),
}))
vi.mock('@/app/dal/tenant-dal', () => ({requireCurrentTenantDal: vi.fn()}))
vi.mock('@/app/dal/user-dal', () => ({requireActionAuth: vi.fn()}))
vi.mock('@/services/facades/action-permission-service-facade', () => ({
  savePermissionMatrixService: vi.fn(),
}))

import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {requireActionAuth} from '@/app/dal/user-dal'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {ValidationError} from '@/services/errors/validation-error'
import {savePermissionMatrixService} from '@/services/facades/action-permission-service-facade'

import {savePermissionMatrixAction} from './actions'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'
const OTHER_TENANT_ID = '22222222-2222-4222-8222-222222222222'

const matrixForm = (values: Record<string, string>) => {
  const formData = new FormData()
  for (const [key, value] of Object.entries(values)) formData.set(key, value)
  return formData
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireCurrentTenantDal).mockResolvedValue({
    id: TENANT_ID,
  } as never)
  vi.mocked(requireActionAuth).mockResolvedValue({id: 'user'} as never)
  vi.mocked(savePermissionMatrixService).mockResolvedValue({changes: []})
})

describe('savePermissionMatrixAction (s37b)', () => {
  it('appelle la facade avec le tenant du domaine et les cases recues', async () => {
    await savePermissionMatrixAction(
      undefined,
      matrixForm({
        organizationId: OTHER_TENANT_ID,
        'board:news.manage': 'false',
        'member:shared.document.read': 'true',
      })
    )

    expect(savePermissionMatrixService).toHaveBeenCalledWith(TENANT_ID, {
      cells: [
        {actionId: 'news.manage', role: 'board', allowed: false},
        {actionId: 'shared.document.read', role: 'member', allowed: true},
      ],
    })
  })

  it('transmet une ligne de presidence au service, qui la refuse', async () => {
    vi.mocked(savePermissionMatrixService).mockRejectedValue(
      new ValidationError('owner')
    )

    const result = await savePermissionMatrixAction(
      undefined,
      matrixForm({'owner:association.permissions.manage': 'false'})
    )

    expect(savePermissionMatrixService).toHaveBeenCalledWith(TENANT_ID, {
      cells: [
        {
          actionId: 'association.permissions.manage',
          role: 'owner',
          allowed: false,
        },
      ],
    })
    expect(result).toEqual({success: false, message: 'errors.invalid'})
  })

  it('rend le succes et le resume des changements', async () => {
    vi.mocked(savePermissionMatrixService).mockResolvedValue({
      changes: [
        {
          actionId: 'association.permissions.manage',
          role: 'board',
          allowed: true,
        },
        {actionId: 'member.note.manage', role: 'board', allowed: false},
        {actionId: 'shared.document.read', role: 'member', allowed: false},
      ],
    })

    const result = await savePermissionMatrixAction(
      undefined,
      matrixForm({'board:association.permissions.manage': 'true'})
    )

    expect(result.success).toBe(true)
    expect(result.message).toBe('success.title')
    expect(result.details).toEqual([
      'success.boardGranted {"actions":"« actions.association_permissions_manage.label »"}',
      'success.boardWithdrawn {"actions":"« actions.member_note_manage.label »"}',
      'success.memberWithdrawn {"actions":"« actions.shared_document_read.label »"}',
    ])
  })

  it('traduit le refus de session sans appeler le service', async () => {
    vi.mocked(requireActionAuth).mockRejectedValue(new AuthorizationError())

    const result = await savePermissionMatrixAction(
      undefined,
      matrixForm({'board:news.manage': 'false'})
    )

    expect(result).toEqual({success: false, message: 'errors.forbidden'})
    expect(savePermissionMatrixService).not.toHaveBeenCalled()
  })

  it('traduit le refus du service (droit retire entre-temps)', async () => {
    vi.mocked(savePermissionMatrixService).mockRejectedValue(
      new AuthorizationError()
    )

    const result = await savePermissionMatrixAction(
      undefined,
      matrixForm({'board:news.manage': 'false'})
    )

    expect(result).toEqual({success: false, message: 'errors.forbidden'})
  })

  it('rend l echec generique sur une panne, sans lever', async () => {
    vi.mocked(savePermissionMatrixService).mockRejectedValue(new Error('down'))

    const result = await savePermissionMatrixAction(
      undefined,
      matrixForm({'board:news.manage': 'false'})
    )

    expect(result).toEqual({success: false, message: 'errors.failed'})
  })

  it('refuse un envoi sans donnees', async () => {
    const result = await savePermissionMatrixAction(undefined, undefined)

    expect(result).toEqual({success: false, message: 'errors.invalidData'})
    expect(savePermissionMatrixService).not.toHaveBeenCalled()
  })
})
