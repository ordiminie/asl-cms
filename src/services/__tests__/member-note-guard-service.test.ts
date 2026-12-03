import {beforeEach, describe, expect, it, vi} from 'vitest'

import {getAuthUser} from '../authentication/auth-service'
import {canManageMemberNotesService} from '../member-note-service'
import {ActionIdConst} from '../types/domain/action-registry-types'
import {OrganizationRole} from '../types/domain/organization-types'
import {User} from '../types/domain/user-types'
import {userTest, userTestSuperAdmin} from './service-test-data'

/**
 * Garde de la carte des notes sur la fiche (s37a, amendement du 03/12) :
 * `member.note.manage`, surcharge du tenant comprise.
 */
const ORG_ID = '11111111-1111-4111-8111-111111111111'

const withRole = (role: OrganizationRole, withdrawn: string[] = []): User => ({
  ...userTest,
  organizations: [
    {
      id: `${ORG_ID}-${role}`,
      organizationId: ORG_ID,
      userId: userTest.id,
      role,
      createdAt: new Date(),
    },
  ],
  actionOverrides: {
    organizationId: ORG_ID,
    overrides: withdrawn.map((actionId) => ({
      actionId,
      role: 'board' as const,
      allowed: false,
    })),
  },
})

beforeEach(() => {
  vi.clearAllMocks()
})

describe('canManageMemberNotesService', () => {
  it('refuse le Bureau prive de member.note.manage', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(
      withRole('board', [ActionIdConst.MEMBER_NOTE_MANAGE])
    )
    await expect(canManageMemberNotesService(ORG_ID)).resolves.toBe(false)
  })

  it('sans surcharge : Bureau et presidence oui, membre non', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(withRole('board'))
    await expect(canManageMemberNotesService(ORG_ID)).resolves.toBe(true)
    vi.mocked(getAuthUser).mockResolvedValue(withRole('owner'))
    await expect(canManageMemberNotesService(ORG_ID)).resolves.toBe(true)
    vi.mocked(getAuthUser).mockResolvedValue(withRole('member'))
    await expect(canManageMemberNotesService(ORG_ID)).resolves.toBe(false)
  })

  it('SuperAdmin oui ; sans session ou identifiant invalide, non', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(userTestSuperAdmin)
    await expect(canManageMemberNotesService(ORG_ID)).resolves.toBe(true)
    await expect(canManageMemberNotesService('../x')).resolves.toBe(false)
    vi.mocked(getAuthUser).mockResolvedValue(undefined)
    await expect(canManageMemberNotesService(ORG_ID)).resolves.toBe(false)
  })
})
