import {beforeEach, describe, expect, it, vi} from 'vitest'

const scope = vi.hoisted(() => ({current: undefined as string | undefined}))

vi.mock('@/db/tenant-scope', () => ({
  withTenant: vi.fn(async (organizationId: string, callback: () => unknown) => {
    scope.current = organizationId
    try {
      return await callback()
    } finally {
      scope.current = undefined
    }
  }),
}))
vi.mock('@/db/repositories/action-permission-override-repository', () => ({
  listActionOverridesDao: vi.fn(),
}))

import {listActionOverridesDao} from '@/db/repositories/action-permission-override-repository'

import {
  getTenantActionOverridesService,
  listAllowedActionsService,
} from '../action-permission-service'
import {getAuthUser} from '../authentication/auth-service'
import {
  ACTION_REGISTRY,
  ActionIdConst,
} from '../types/domain/action-registry-types'
import {OrganizationRole} from '../types/domain/organization-types'
import {User} from '../types/domain/user-types'
import {userTest, userTestSuperAdmin} from './service-test-data'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const ALL_MODULES = ['vote', 'voirie', 'annonces'] as const

beforeEach(() => {
  vi.clearAllMocks()
})

describe('getTenantActionOverridesService (s37a, ADR 080)', () => {
  it('lit les ecarts de l association sous son scope de tenant', async () => {
    vi.mocked(listActionOverridesDao).mockImplementation(async () => {
      expect(scope.current).toBe(ORG_ID)
      return [
        {actionId: 'news.manage', role: 'board', allowed: false},
        {actionId: 'shared.document.read', role: 'member', allowed: false},
      ]
    })

    await expect(getTenantActionOverridesService(ORG_ID)).resolves.toEqual({
      organizationId: ORG_ID,
      overrides: [
        {actionId: 'news.manage', role: 'board', allowed: false},
        {actionId: 'shared.document.read', role: 'member', allowed: false},
      ],
    })
    expect(listActionOverridesDao).toHaveBeenCalledWith(ORG_ID)
  })

  it('ignore une ligne de presidence, qui ne se surcharge jamais', async () => {
    vi.mocked(listActionOverridesDao).mockResolvedValue([
      {actionId: 'news.manage', role: 'owner', allowed: false},
    ])

    await expect(getTenantActionOverridesService(ORG_ID)).resolves.toEqual({
      organizationId: ORG_ID,
      overrides: [],
    })
  })

  it('refuse un identifiant d association invalide, sans lire', async () => {
    await expect(
      getTenantActionOverridesService('not-a-uuid')
    ).rejects.toThrow()
    expect(listActionOverridesDao).not.toHaveBeenCalled()
  })

  it('propage une erreur de lecture, sans repli sur le defaut', async () => {
    vi.mocked(listActionOverridesDao).mockRejectedValue(new Error('down'))

    await expect(getTenantActionOverridesService(ORG_ID)).rejects.toThrow(
      'down'
    )
  })
})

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
      role: role === 'member' ? 'member' : 'board',
      allowed: false,
    })),
  },
})

describe('listAllowedActionsService (s37a, critere 1 en interface)', () => {
  it('retire de la liste une action retiree au Bureau', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(
      withRole('board', [ActionIdConst.NEWS_MANAGE])
    )

    const allowed = await listAllowedActionsService(ORG_ID, ALL_MODULES)

    expect(allowed).not.toContain(ActionIdConst.NEWS_MANAGE)
    expect(allowed).toContain(ActionIdConst.PAGE_MANAGE)
  })

  it('rend toutes les actions a la presidence et au SuperAdmin', async () => {
    const all = ACTION_REGISTRY.map((action) => action.id)

    vi.mocked(getAuthUser).mockResolvedValue(withRole('owner'))
    await expect(
      listAllowedActionsService(ORG_ID, ALL_MODULES)
    ).resolves.toEqual(all)

    vi.mocked(getAuthUser).mockResolvedValue(userTestSuperAdmin)
    await expect(
      listAllowedActionsService(ORG_ID, ALL_MODULES)
    ).resolves.toEqual(all)
  })

  it('rend au role member la seule consultation des documents partages', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(withRole('member'))

    await expect(
      listAllowedActionsService(ORG_ID, ALL_MODULES)
    ).resolves.toEqual([ActionIdConst.SHARED_DOCUMENT_READ])
  })

  it('ne rend rien sans session ni pour un identifiant invalide', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(undefined)
    await expect(
      listAllowedActionsService(ORG_ID, ALL_MODULES)
    ).resolves.toEqual([])

    vi.mocked(getAuthUser).mockResolvedValue(withRole('owner'))
    await expect(
      listAllowedActionsService('../x', ALL_MODULES)
    ).resolves.toEqual([])
  })
})

describe('listAllowedActionsService — filtrée par module (s35a, ADR 081)', () => {
  it('retire annonce.manage quand le module annonces est inactif, même au SuperAdmin', async () => {
    for (const user of [
      withRole('owner'),
      withRole('board'),
      userTestSuperAdmin,
    ]) {
      vi.mocked(getAuthUser).mockResolvedValue(user)

      const allowed = await listAllowedActionsService(ORG_ID, ['voirie'])

      expect(allowed).not.toContain(ActionIdConst.CLASSIFIED_AD_MANAGE)
      expect(allowed).toContain(ActionIdConst.PAGE_MANAGE)
    }
  })

  it('offre annonce.manage quand le module annonces est actif', async () => {
    for (const user of [
      withRole('owner'),
      withRole('board'),
      userTestSuperAdmin,
    ]) {
      vi.mocked(getAuthUser).mockResolvedValue(user)

      await expect(
        listAllowedActionsService(ORG_ID, ['annonces'])
      ).resolves.toContain(ActionIdConst.CLASSIFIED_AD_MANAGE)
    }
  })

  it('ne rend jamais une action que la décision refuse, module actif ou non', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(withRole('member'))

    await expect(
      listAllowedActionsService(ORG_ID, ['annonces'])
    ).resolves.toEqual([ActionIdConst.SHARED_DOCUMENT_READ])
  })
})
