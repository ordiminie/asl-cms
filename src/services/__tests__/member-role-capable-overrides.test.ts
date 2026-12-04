import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('@/db/tenant-scope', () => ({
  withTenant: vi.fn(async (_organizationId: string, callback: () => unknown) =>
    callback()
  ),
}))
vi.mock('@/db/repositories/organization-repository')
vi.mock('@/db/repositories/member-profile-repository', () => ({
  getHolderAccountUserIdDao: vi.fn(),
  getMemberProfileByIdDao: vi.fn(),
  getMemberProfilesByUserIdDao: vi.fn(),
}))
vi.mock('@/db/repositories/member-role-event-repository', () => ({
  insertMemberRoleEventDao: vi.fn(),
}))
vi.mock('@/db/repositories/user-repository', () => ({
  getUserByEmailDao: vi.fn(),
  getUserByIdDao: vi.fn(),
}))

import {
  getHolderAccountUserIdDao,
  getMemberProfileByIdDao,
  getMemberProfilesByUserIdDao,
} from '@/db/repositories/member-profile-repository'
import {
  countCapableMembersDao,
  deleteUserOrganizationDao,
  getUserOrganizationDao,
  getUserRoleInOrganizationDao,
  updateMemberRoleFromDao,
} from '@/db/repositories/organization-repository'
import {getUserByIdDao} from '@/db/repositories/user-repository'

import {getActingContext} from '../authentication/auth-service'
import {changeMemberRoleService} from '../member-role-service'
import {removeUserFromOrganizationService} from '../organization-service'
import {TenantActionOverrides} from '../types/domain/action-matrix-types'
import {OrganizationRole} from '../types/domain/organization-types'
import {User} from '../types/domain/user-types'
import {setupAuthUserMocked} from './helper-service-test'
import {userTest, userTestSuperAdmin} from './service-test-data'

/**
 * Le verrou du dernier compte capable compte les roles a qui la surcharge du
 * tenant laisse `member.role.assign` (s37a, ADR 039 D3, ADR 080), lus sur le
 * compte qui agit.
 */
const ORG_ID = '11111111-1111-4111-8111-111111111111'
const PROFILE_ID = '33333333-3333-4333-8333-333333333333'
const TARGET_USER_ID = '44444444-4444-4444-8444-444444444444'

const BOARD_WITHOUT_ASSIGN: TenantActionOverrides = {
  organizationId: ORG_ID,
  overrides: [{actionId: 'member.role.assign', role: 'board', allowed: false}],
}

const president = (actionOverrides?: TenantActionOverrides): User => ({
  ...userTest,
  organizations: [
    {
      id: `${ORG_ID}-owner`,
      organizationId: ORG_ID,
      userId: userTest.id,
      role: 'owner',
      createdAt: new Date(),
    },
  ],
  ...(actionOverrides ? {actionOverrides} : {}),
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getActingContext).mockResolvedValue(undefined)
  vi.mocked(getMemberProfileByIdDao).mockResolvedValue({
    id: PROFILE_ID,
    organizationId: ORG_ID,
    name: 'Paul Vidal',
    userId: TARGET_USER_ID,
  } as never)
  vi.mocked(getHolderAccountUserIdDao).mockResolvedValue(TARGET_USER_ID)
  vi.mocked(getUserRoleInOrganizationDao).mockImplementation(
    async (userId): Promise<OrganizationRole> =>
      userId === TARGET_USER_ID ? 'board' : 'owner'
  )
  vi.mocked(getUserByIdDao).mockResolvedValue(undefined)
  vi.mocked(countCapableMembersDao).mockResolvedValue(1)
  vi.mocked(updateMemberRoleFromDao).mockResolvedValue(1)
  vi.mocked(getMemberProfilesByUserIdDao).mockResolvedValue([])
})

describe('changeMemberRoleService — comptes capables selon la surcharge', () => {
  it('Bureau privé de member.role.assign : ne compte que la présidence, et la rétrogradation passe', async () => {
    setupAuthUserMocked(president(BOARD_WITHOUT_ASSIGN))

    const result = await changeMemberRoleService({
      organizationId: ORG_ID,
      memberProfileId: PROFILE_ID,
      role: 'member',
    })

    expect(countCapableMembersDao).toHaveBeenCalledWith(ORG_ID, ['owner'])
    expect(result).toMatchObject({status: 'saved', change: 'demoted'})
  })

  it('sans surcharge : présidence et Bureau, comme avant', async () => {
    setupAuthUserMocked(president())

    const result = await changeMemberRoleService({
      organizationId: ORG_ID,
      memberProfileId: PROFILE_ID,
      role: 'member',
    })

    expect(countCapableMembersDao).toHaveBeenCalledWith(ORG_ID, [
      'owner',
      'board',
    ])
    expect(result).toMatchObject({status: 'refused', reason: 'last_capable'})
  })
})

describe('removeUserFromOrganizationService — comptes capables selon la surcharge', () => {
  beforeEach(() => {
    vi.mocked(getUserOrganizationDao).mockResolvedValue({
      id: 'membership',
      organizationId: ORG_ID,
      userId: TARGET_USER_ID,
      role: 'board',
      createdAt: new Date(),
    } as never)
  })

  it('retire un Bureau privé du droit même quand la présidence est seule capable', async () => {
    setupAuthUserMocked({
      ...userTestSuperAdmin,
      actionOverrides: BOARD_WITHOUT_ASSIGN,
    })

    await removeUserFromOrganizationService(TARGET_USER_ID, ORG_ID)

    expect(countCapableMembersDao).toHaveBeenCalledWith(ORG_ID, ['owner'])
    expect(deleteUserOrganizationDao).toHaveBeenCalled()
  })
})
