import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'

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
  replaceActionOverridesTxnDao: vi.fn(),
}))
vi.mock('../organization-service', () => ({
  getOrganizationByIdService: vi.fn(),
}))

import {
  listActionOverridesDao,
  replaceActionOverridesTxnDao,
} from '@/db/repositories/action-permission-override-repository'
import {withTenant} from '@/db/tenant-scope'

import {
  getPermissionMatrixService,
  savePermissionMatrixService,
} from '../action-permission-service'
import {getActingContext, getAuthUser} from '../authentication/auth-service'
import {AuthorizationError} from '../errors/authorization-error'
import {getOrganizationByIdService} from '../organization-service'
import {ActionIdConst} from '../types/domain/action-registry-types'
import {OrganizationRole} from '../types/domain/organization-types'
import {User} from '../types/domain/user-types'
import {userTest, userTestSuperAdmin} from './service-test-data'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const OTHER_ORG_ID = '22222222-2222-4222-8222-222222222222'

const withRole = (
  role: OrganizationRole,
  overrides: {
    actionId: string
    role: 'board' | 'member'
    allowed: boolean
  }[] = []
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
  actionOverrides: {organizationId: ORG_ID, overrides},
})

const OPEN_TO_BOARD = [
  {
    actionId: ActionIdConst.ASSOCIATION_PERMISSIONS_MANAGE,
    role: 'board' as const,
    allowed: true,
  },
]

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(listActionOverridesDao).mockResolvedValue([])
  vi.mocked(replaceActionOverridesTxnDao).mockResolvedValue(undefined)
  vi.mocked(getOrganizationByIdService).mockResolvedValue({
    id: ORG_ID,
    enabledModules: [],
  } as unknown as Awaited<ReturnType<typeof getOrganizationByIdService>>)
})

const rowOf = (
  groups: Awaited<ReturnType<typeof getPermissionMatrixService>>['groups'],
  actionId: string
) =>
  groups.flatMap((group) => group.rows).find((row) => row.actionId === actionId)

describe('getPermissionMatrixService (s37b, critere 1)', () => {
  it('rend la matrice a la presidente, ecarts lus sous le scope du tenant', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(withRole('owner'))
    vi.mocked(listActionOverridesDao).mockImplementation(async () => {
      expect(scope.current).toBe(ORG_ID)
      return [{actionId: 'news.manage', role: 'board', allowed: false}]
    })

    const view = await getPermissionMatrixService(ORG_ID)

    expect(view.groups.flatMap((group) => group.rows)).toHaveLength(27)
    expect(rowOf(view.groups, 'news.manage')?.cells.board.value).toBe(false)
    expect(rowOf(view.groups, 'news.manage')?.modified).toBe(true)
    expect(view.viewerRole).toBe('owner')
  })

  it('refuse le Bureau par defaut, sans rien lire', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(withRole('board'))

    await expect(getPermissionMatrixService(ORG_ID)).rejects.toBeInstanceOf(
      AuthorizationError
    )
    expect(listActionOverridesDao).not.toHaveBeenCalled()
  })

  it('autorise le Bureau quand la presidente lui a ouvert le droit', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(withRole('board', OPEN_TO_BOARD))

    const view = await getPermissionMatrixService(ORG_ID)

    expect(view.viewerRole).toBe('board')
  })

  it('autorise le SuperAdmin et refuse le role member', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(userTestSuperAdmin)
    await expect(getPermissionMatrixService(ORG_ID)).resolves.toBeDefined()

    vi.mocked(getAuthUser).mockResolvedValue(withRole('member'))
    await expect(getPermissionMatrixService(ORG_ID)).rejects.toBeInstanceOf(
      AuthorizationError
    )
  })

  it('refuse un visiteur sans session', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(undefined)

    await expect(getPermissionMatrixService(ORG_ID)).rejects.toBeInstanceOf(
      AuthorizationError
    )
    await expect(
      savePermissionMatrixService(ORG_ID, {cells: []})
    ).rejects.toBeInstanceOf(AuthorizationError)
    expect(replaceActionOverridesTxnDao).not.toHaveBeenCalled()
  })

  it('masque les actions d un module inactif d apres l association lue', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(withRole('owner'))

    await getPermissionMatrixService(ORG_ID)

    expect(getOrganizationByIdService).toHaveBeenCalledWith(ORG_ID)
  })
})

const boardCell = (actionId: string, allowed: boolean) => ({
  actionId,
  role: 'board' as const,
  allowed,
})

describe('savePermissionMatrixService (s37b, criteres 1, 3, 4)', () => {
  it('ecrit les seuls ecarts sous le scope de l association passee', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(withRole('owner'))
    vi.mocked(replaceActionOverridesTxnDao).mockImplementation(async () => {
      expect(scope.current).toBe(ORG_ID)
    })

    await savePermissionMatrixService(ORG_ID, {
      cells: [boardCell('news.manage', false), boardCell('page.manage', true)],
    })

    expect(withTenant).toHaveBeenCalledWith(ORG_ID, expect.any(Function))
    expect(replaceActionOverridesTxnDao).toHaveBeenCalledWith(
      ORG_ID,
      [{actionId: 'news.manage', role: 'board', allowed: false}],
      userTest.id
    )
  })

  it('une case remise au defaut ne laisse aucune ligne', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(withRole('owner'))
    vi.mocked(listActionOverridesDao).mockResolvedValue([
      {actionId: 'news.manage', role: 'board', allowed: false},
    ])

    const result = await savePermissionMatrixService(ORG_ID, {
      cells: [boardCell('news.manage', true)],
    })

    expect(replaceActionOverridesTxnDao).toHaveBeenCalledWith(
      ORG_ID,
      [],
      userTest.id
    )
    expect(result.changes).toEqual([
      {actionId: 'news.manage', role: 'board', allowed: true},
    ])
  })

  it('rend le resume des changements par rapport a l etat d avant', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(withRole('owner'))

    const result = await savePermissionMatrixService(ORG_ID, {
      cells: [
        boardCell('news.manage', false),
        boardCell('page.manage', true),
        {actionId: 'shared.document.read', role: 'member', allowed: false},
      ],
    })

    expect(result.changes).toEqual([
      {actionId: 'news.manage', role: 'board', allowed: false},
      {actionId: 'shared.document.read', role: 'member', allowed: false},
    ])
  })

  it('refuse le Bureau par defaut et l autorise quand le droit lui est ouvert', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(withRole('board'))
    await expect(
      savePermissionMatrixService(ORG_ID, {cells: []})
    ).rejects.toBeInstanceOf(AuthorizationError)
    expect(replaceActionOverridesTxnDao).not.toHaveBeenCalled()

    vi.mocked(getAuthUser).mockResolvedValue(withRole('board', OPEN_TO_BOARD))
    await expect(
      savePermissionMatrixService(ORG_ID, {cells: []})
    ).resolves.toBeDefined()
  })

  it('autorise le SuperAdmin et refuse le role member', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(userTestSuperAdmin)
    await expect(
      savePermissionMatrixService(ORG_ID, {cells: []})
    ).resolves.toBeDefined()

    vi.mocked(getAuthUser).mockResolvedValue(withRole('member'))
    await expect(
      savePermissionMatrixService(ORG_ID, {cells: []})
    ).rejects.toBeInstanceOf(AuthorizationError)
  })

  it('refuse une ligne de presidence forgee, sans rien ecrire (critere 4)', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(withRole('owner'))

    await expect(
      savePermissionMatrixService(ORG_ID, {
        cells: [
          {
            actionId: ActionIdConst.ASSOCIATION_PERMISSIONS_MANAGE,
            role: 'owner',
            allowed: false,
          },
        ],
      })
    ).rejects.toThrow()
    expect(replaceActionOverridesTxnDao).not.toHaveBeenCalled()
  })

  it('refuse une ligne member sur une action du back-office', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(withRole('owner'))

    await expect(
      savePermissionMatrixService(ORG_ID, {
        cells: [{actionId: 'news.manage', role: 'member', allowed: true}],
      })
    ).rejects.toThrow()
    expect(replaceActionOverridesTxnDao).not.toHaveBeenCalled()
  })

  it('refuse une action inconnue du registre', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(withRole('owner'))

    await expect(
      savePermissionMatrixService(ORG_ID, {
        cells: [boardCell('vote.manage', true)],
      })
    ).rejects.toThrow()
    expect(replaceActionOverridesTxnDao).not.toHaveBeenCalled()
  })

  it('refuse une entree mal formee avant tout controle', async () => {
    await expect(
      savePermissionMatrixService(ORG_ID, {cells: [{role: 'board'}]} as never)
    ).rejects.toThrow()
    expect(getAuthUser).not.toHaveBeenCalled()
  })

  it('ecrit pour l association passee, jamais pour un identifiant du formulaire', async () => {
    vi.mocked(getAuthUser).mockResolvedValue(withRole('owner'))

    await savePermissionMatrixService(ORG_ID, {
      organizationId: OTHER_ORG_ID,
      cells: [boardCell('news.manage', false)],
    } as never)

    expect(withTenant).not.toHaveBeenCalledWith(OTHER_ORG_ID, expect.anything())
    expect(replaceActionOverridesTxnDao).toHaveBeenCalledWith(
      ORG_ID,
      expect.anything(),
      userTest.id
    )
  })
})

describe('savePermissionMatrixService — auteur effectif pendant une session à la place (s41, ADR 090)', () => {
  const actingScopes: (string | undefined)[] = []

  const actingAs = (impersonator?: {id: string; name: string}) =>
    vi.mocked(getActingContext).mockImplementation(async () => {
      actingScopes.push(scope.current)
      const user = await getAuthUser()
      return user ? {user, impersonator} : undefined
    })

  beforeEach(() => {
    actingScopes.length = 0
    vi.mocked(getAuthUser).mockResolvedValue(withRole('owner'))
  })

  afterEach(() => {
    vi.mocked(getActingContext).mockReset()
  })

  it('à la place du compte vu : le SuperAdmin est l’auteur, lu avant withTenant', async () => {
    actingAs({id: 'superadmin', name: 'Zoé Support'})

    await savePermissionMatrixService(ORG_ID, {
      cells: [boardCell('news.manage', false)],
    })

    expect(replaceActionOverridesTxnDao).toHaveBeenCalledWith(
      ORG_ID,
      expect.any(Array),
      'superadmin'
    )
    expect(actingScopes).toEqual([undefined])
    expect(
      vi.mocked(getActingContext).mock.invocationCallOrder[0]
    ).toBeLessThan(vi.mocked(withTenant).mock.invocationCallOrder.at(-1) ?? 0)
  })

  it('hors session à la place : le compte connecté est l’auteur', async () => {
    actingAs()

    await savePermissionMatrixService(ORG_ID, {
      cells: [boardCell('news.manage', false)],
    })

    expect(replaceActionOverridesTxnDao).toHaveBeenCalledWith(
      ORG_ID,
      expect.any(Array),
      userTest.id
    )
  })
})
