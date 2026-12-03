import {describe, expect, it} from 'vitest'

import {canPerformAction} from '../authorization/action-registry-authorization'
import {TenantActionOverrides} from '../types/domain/action-matrix-types'
import {
  ACTION_REGISTRY,
  ActionIdConst,
} from '../types/domain/action-registry-types'
import {OrganizationRole} from '../types/domain/organization-types'
import {User} from '../types/domain/user-types'
import {userTest, userTestSuperAdmin} from './service-test-data'

/**
 * La surcharge du tenant arrive par la session (s37a, ADR 080) :
 * `canPerformAction` la lit sur `user.actionOverrides`, sans base ni attente.
 */
const ORG_ID = '11111111-1111-4111-8111-111111111111'
const OTHER_ORG_ID = '22222222-2222-4222-8222-222222222222'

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

const newsWithdrawnFromBoard = (
  organizationId = ORG_ID
): TenantActionOverrides => ({
  organizationId,
  overrides: [
    {actionId: ActionIdConst.NEWS_MANAGE, role: 'board', allowed: false},
  ],
})

describe('canPerformAction — surcharge du tenant (s37a, ADR 080)', () => {
  it('applique la surcharge de l association demandee', () => {
    const board = withRole('board', newsWithdrawnFromBoard())

    expect(canPerformAction(board, ORG_ID, ActionIdConst.NEWS_MANAGE)).toBe(
      false
    )
    expect(canPerformAction(board, ORG_ID, ActionIdConst.PAGE_MANAGE)).toBe(
      true
    )
  })

  it('ouvre une action reservee quand la surcharge l accorde au Bureau', () => {
    const board = withRole('board', {
      organizationId: ORG_ID,
      overrides: [
        {
          actionId: ActionIdConst.MEMBER_CONTACT_IMPORT,
          role: 'board',
          allowed: true,
        },
      ],
    })

    expect(
      canPerformAction(board, ORG_ID, ActionIdConst.MEMBER_CONTACT_IMPORT)
    ).toBe(true)
  })

  it('refuse quand la surcharge chargee est celle d une autre association', () => {
    const board = withRole('board', {
      organizationId: OTHER_ORG_ID,
      overrides: [],
    })

    expect(canPerformAction(board, ORG_ID, ActionIdConst.PAGE_MANAGE)).toBe(
      false
    )
  })

  it('sans champ, rend exactement le defaut du registre', () => {
    for (const role of ['owner', 'board', 'member'] as const) {
      for (const action of ACTION_REGISTRY) {
        expect(
          canPerformAction(withRole(role), ORG_ID, action.id),
          `${action.id} × ${role}`
        ).toBe(action.defaultRoles.includes(role))
      }
    }
  })

  it('la presidence garde tout, meme face a une surcharge', () => {
    const owner = withRole('owner', newsWithdrawnFromBoard())

    expect(canPerformAction(owner, ORG_ID, ActionIdConst.NEWS_MANAGE)).toBe(
      true
    )
  })

  it('le SuperAdmin passe toujours', () => {
    const superAdmin: User = {
      ...userTestSuperAdmin,
      actionOverrides: newsWithdrawnFromBoard(OTHER_ORG_ID),
    }

    expect(
      canPerformAction(superAdmin, ORG_ID, ActionIdConst.NEWS_MANAGE)
    ).toBe(true)
  })
})
