import {beforeEach, describe, expect, it, vi} from 'vitest'

import {canAccessBureauService} from '../association-identity-service'
import {canManageAssociationIdentityService} from '../association-identity-service'
import {canManageAssociationSettingsService} from '../association-settings-service'
import {getAuthUser} from '../authentication/auth-service'
import {canManageBoardMembersService} from '../board-member-service'
import {canManageNewsService} from '../news-service'
import {canManagePagesService} from '../page-service'
import {TenantActionOverrides} from '../types/domain/action-matrix-types'
import {ActionIdConst} from '../types/domain/action-registry-types'
import {OrganizationRole} from '../types/domain/organization-types'
import {User} from '../types/domain/user-types'
import {userTest, userTestSuperAdmin} from './service-test-data'

/**
 * Gardes d'interface rebranchees sur le registre (s37a, decisions 9 et 11) :
 * elles suivent la surcharge du tenant. L'acces au back-office, lui, reste
 * ouvert au role (presidence, Bureau, SuperAdmin).
 */
const ORG_ID = '11111111-1111-4111-8111-111111111111'

const withRole = (
  role: OrganizationRole,
  actionOverrides?: TenantActionOverrides
): User => ({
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
  ...(actionOverrides ? {actionOverrides} : {}),
})

const boardWithout = (actionId: string): User =>
  withRole('board', {
    organizationId: ORG_ID,
    overrides: [{actionId, role: 'board', allowed: false}],
  })

const GUARDS = [
  {
    name: 'canManageAssociationIdentityService',
    guard: canManageAssociationIdentityService,
    actionId: ActionIdConst.ASSOCIATION_IDENTITY_UPDATE,
  },
  {
    name: 'canManageAssociationSettingsService',
    guard: canManageAssociationSettingsService,
    actionId: ActionIdConst.ASSOCIATION_SETTINGS_UPDATE,
  },
  {
    name: 'canManagePagesService',
    guard: canManagePagesService,
    actionId: ActionIdConst.PAGE_MANAGE,
  },
  {
    name: 'canManageNewsService',
    guard: canManageNewsService,
    actionId: ActionIdConst.NEWS_MANAGE,
  },
  {
    name: 'canManageBoardMembersService',
    guard: canManageBoardMembersService,
    actionId: ActionIdConst.BOARD_MEMBER_MANAGE,
  },
]

beforeEach(() => {
  vi.clearAllMocks()
})

describe.each(GUARDS)('$name — garde sur le registre', ({guard, actionId}) => {
  it('refuse le Bureau prive de l action', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(boardWithout(actionId))

    await expect(guard(ORG_ID)).resolves.toBe(false)
  })

  it('garde la presidence, meme face a une surcharge', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(
      withRole('owner', {
        organizationId: ORG_ID,
        overrides: [{actionId, role: 'board', allowed: false}],
      })
    )

    await expect(guard(ORG_ID)).resolves.toBe(true)
  })

  it('sans surcharge : Bureau oui, membre non (defaut inchange)', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(withRole('board'))
    await expect(guard(ORG_ID)).resolves.toBe(true)

    vi.mocked(getAuthUser).mockResolvedValue(withRole('member'))
    await expect(guard(ORG_ID)).resolves.toBe(false)
  })
})

describe('canAccessBureauService — acces au back-office par le role', () => {
  it('garde le back-office au Bureau prive de l identite', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(
      boardWithout(ActionIdConst.ASSOCIATION_IDENTITY_UPDATE)
    )

    await expect(canAccessBureauService(ORG_ID)).resolves.toBe(true)
  })

  it('ne l ouvre pas au role member', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(withRole('member'))

    await expect(canAccessBureauService(ORG_ID)).resolves.toBe(false)
  })

  it('l ouvre au SuperAdmin, et le refuse sans session ou identifiant valide', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(userTestSuperAdmin)
    await expect(canAccessBureauService(ORG_ID)).resolves.toBe(true)
    await expect(canAccessBureauService('../x')).resolves.toBe(false)

    vi.mocked(getAuthUser).mockResolvedValue(undefined)
    await expect(canAccessBureauService(ORG_ID)).resolves.toBe(false)
  })
})
