import {beforeEach, describe, expect, it, vi} from 'vitest'

import {canImportWaterReadings} from '../authorization/water-reading-import-authorization'
import {ActionIdConst} from '../types/domain/action-registry-types'
import {UserOrganizationRoleConst} from '../types/domain/auth-types'
import {OrganizationRole} from '../types/domain/organization-types'
import {User} from '../types/domain/user-types'
import {setupAuthUserMocked} from './helper-service-test'
import {userTest, userTestSuperAdmin} from './service-test-data'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const OTHER_ORG_ID = '22222222-2222-4222-8222-222222222222'

const withRole = (role: OrganizationRole, organizationId = ORG_ID): User => ({
  ...userTest,
  organizations: [
    {
      id: `${organizationId}-${role}`,
      organizationId,
      userId: userTest.id,
      role,
      createdAt: new Date(),
    },
  ],
})

beforeEach(() => {
  vi.clearAllMocks()
})

describe('canImportWaterReadings (s17)', () => {
  it('inscrit l’action au registre', () => {
    expect(ActionIdConst.WATER_READING_IMPORT).toBe('water.reading.import')
  })

  it('[ORGANIZATION BOARD] autorise le bureau', async () => {
    setupAuthUserMocked(withRole(UserOrganizationRoleConst.ADMIN))
    await expect(canImportWaterReadings(ORG_ID)).resolves.toBe(true)
  })

  it('[ORGANIZATION OWNER] autorise la présidence', async () => {
    setupAuthUserMocked(withRole(UserOrganizationRoleConst.OWNER))
    await expect(canImportWaterReadings(ORG_ID)).resolves.toBe(true)
  })

  it('[ORGANIZATION MEMBER] refuse un membre', async () => {
    setupAuthUserMocked(withRole(UserOrganizationRoleConst.MEMBER))
    await expect(canImportWaterReadings(ORG_ID)).resolves.toBe(false)
  })

  it('[SUPER_ADMIN] autorise le SuperAdmin', async () => {
    setupAuthUserMocked(userTestSuperAdmin)
    await expect(canImportWaterReadings(ORG_ID)).resolves.toBe(true)
  })

  it('[OTHER ORGANIZATION BOARD] refuse le bureau d’une autre association', async () => {
    setupAuthUserMocked(withRole(UserOrganizationRoleConst.ADMIN, OTHER_ORG_ID))
    await expect(canImportWaterReadings(ORG_ID)).resolves.toBe(false)
  })

  it('[PUBLIC] refuse un visiteur', async () => {
    setupAuthUserMocked(undefined)
    await expect(canImportWaterReadings(ORG_ID)).resolves.toBe(false)
  })
})
