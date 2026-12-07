import {describe, expect, it} from 'vitest'

import {
  ACTION_MATRIX,
  ActionMatrix,
  ActionRoleOverride,
} from '../types/domain/action-matrix-types'
import {
  ACTION_REGISTRY,
  ActionIdConst,
  ActionRegistry,
  isActionAllowedForRole,
} from '../types/domain/action-registry-types'
import {OrganizationRole} from '../types/domain/organization-types'
import {
  buildPermissionMatrix,
  isActionAllowedForTenant,
  isActionInEnabledModule,
  overridesFromMatrix,
} from './action-permission-rules'

const ROLES: OrganizationRole[] = ['owner', 'board', 'member']

describe('isActionAllowedForTenant — equivalence sans surcharge (critere 2)', () => {
  for (const action of ACTION_REGISTRY) {
    for (const role of ROLES) {
      it(`${action.id} × ${role} : identique au registre`, () => {
        expect(
          isActionAllowedForTenant(
            ACTION_REGISTRY,
            ACTION_MATRIX,
            [],
            action.id,
            role
          )
        ).toBe(isActionAllowedForRole(ACTION_REGISTRY, action.id, role))
      })
    }
  }
})

describe('isActionAllowedForTenant — surcharge du tenant', () => {
  const allow = (
    actionId: string,
    role: 'board' | 'member',
    allowed: boolean
  ): ActionRoleOverride => ({actionId, role, allowed})

  it('un retrait au Bureau le refuse', () => {
    expect(
      isActionAllowedForTenant(
        ACTION_REGISTRY,
        ACTION_MATRIX,
        [allow(ActionIdConst.NEWS_MANAGE, 'board', false)],
        ActionIdConst.NEWS_MANAGE,
        'board'
      )
    ).toBe(false)
  })

  it('une ouverture au Bureau l accorde', () => {
    expect(
      isActionAllowedForTenant(
        ACTION_REGISTRY,
        ACTION_MATRIX,
        [allow(ActionIdConst.MEMBER_CONTACT_IMPORT, 'board', true)],
        ActionIdConst.MEMBER_CONTACT_IMPORT,
        'board'
      )
    ).toBe(true)
  })

  it('une ligne member sur une action du back-office est ignoree', () => {
    expect(
      isActionAllowedForTenant(
        ACTION_REGISTRY,
        ACTION_MATRIX,
        [allow(ActionIdConst.PAGE_MANAGE, 'member', true)],
        ActionIdConst.PAGE_MANAGE,
        'member'
      )
    ).toBe(false)
  })

  it("une ligne member sur une action de l'espace membre s'applique", () => {
    expect(
      isActionAllowedForTenant(
        ACTION_REGISTRY,
        ACTION_MATRIX,
        [allow(ActionIdConst.SHARED_DOCUMENT_READ, 'member', false)],
        ActionIdConst.SHARED_DOCUMENT_READ,
        'member'
      )
    ).toBe(false)
  })

  it('la presidence reste toujours autorisee, meme face a une ligne', () => {
    const overrides = ACTION_REGISTRY.map((action) =>
      allow(action.id, 'board', false)
    )
    for (const action of ACTION_REGISTRY) {
      expect(
        isActionAllowedForTenant(
          ACTION_REGISTRY,
          ACTION_MATRIX,
          [
            ...overrides,
            {actionId: action.id, role: 'owner', allowed: false} as never,
          ],
          action.id,
          'owner'
        )
      ).toBe(true)
    }
  })

  it('une ligne orpheline est ignoree et une action inconnue refusee', () => {
    expect(
      isActionAllowedForTenant(
        ACTION_REGISTRY,
        ACTION_MATRIX,
        [allow('retired.action', 'board', true)],
        'retired.action',
        'board'
      )
    ).toBe(false)
    expect(
      isActionAllowedForTenant(
        ACTION_REGISTRY,
        ACTION_MATRIX,
        [allow('retired.action', 'board', true)],
        'retired.action',
        'owner'
      )
    ).toBe(false)
  })
})

describe('buildPermissionMatrix — action de test (critere 3)', () => {
  const registry: ActionRegistry = [
    ...ACTION_REGISTRY,
    {id: 'test.later.action', defaultRoles: ['owner', 'board']},
  ]
  const matrix: ActionMatrix = {
    ...ACTION_MATRIX,
    'test.later.action': {group: 'site'},
  }

  it('apparait dans la matrice calculee sans autre code', () => {
    const groups = buildPermissionMatrix(registry, matrix, [], [])
    const site = groups.find((group) => group.group === 'site')
    const row = site?.rows.find((r) => r.actionId === 'test.later.action')
    expect(row).toBeDefined()
    expect(row?.cells.board).toEqual({
      value: true,
      defaultValue: true,
      editable: true,
    })
    expect(row?.modified).toBe(false)
  })
})

describe('buildPermissionMatrix — module de test reserve a la presidence (criteres 4, 5)', () => {
  const registry: ActionRegistry = [
    {id: 'vote.open', defaultRoles: ['owner']},
    {id: 'page.manage', defaultRoles: ['owner', 'board']},
  ]
  const matrix: ActionMatrix = {
    'vote.open': {group: 'association', module: 'vote'},
    'page.manage': {group: 'site'},
  }

  it('module actif : la ligne apparait, presidence cochee verrouillee, autres refuses', () => {
    const groups = buildPermissionMatrix(registry, matrix, [], ['vote'])
    const row = groups
      .find((group) => group.group === 'association')
      ?.rows.find((r) => r.actionId === 'vote.open')
    expect(row?.cells.owner).toEqual({
      value: true,
      defaultValue: true,
      editable: false,
    })
    expect(row?.cells.board.value).toBe(false)
    expect(row?.cells.member).toEqual({
      value: false,
      defaultValue: false,
      editable: false,
    })
    expect(
      isActionAllowedForTenant(registry, matrix, [], 'vote.open', 'board')
    ).toBe(false)
    expect(
      isActionAllowedForTenant(registry, matrix, [], 'vote.open', 'member')
    ).toBe(false)
    expect(
      isActionAllowedForTenant(registry, matrix, [], 'vote.open', 'owner')
    ).toBe(true)
  })

  it('module inactif : ni la ligne, ni le titre de son groupe', () => {
    const groups = buildPermissionMatrix(
      registry,
      matrix,
      [{actionId: 'vote.open', role: 'board', allowed: true}],
      []
    )
    expect(groups.map((group) => group.group)).toEqual(['site'])
  })

  it('une ligne de surcharge orpheline ne cree aucune ligne', () => {
    const groups = buildPermissionMatrix(
      registry,
      matrix,
      [{actionId: 'retired.action', role: 'board', allowed: true}],
      ['vote']
    )
    const ids = groups.flatMap((group) => group.rows.map((r) => r.actionId))
    expect(ids).toEqual(['page.manage', 'vote.open'])
  })
})

describe('buildPermissionMatrix — matrice de production', () => {
  it('rend les groupes dans l ordre du design, toutes les actions', () => {
    const groups = buildPermissionMatrix(
      ACTION_REGISTRY,
      ACTION_MATRIX,
      [],
      ['vote', 'voirie', 'annonces']
    )
    expect(groups.map((group) => group.group)).toEqual([
      'site',
      'members',
      'documents',
      'campaigns',
      'association',
      'memberSpace',
    ])
    expect(groups.flatMap((group) => group.rows)).toHaveLength(
      ACTION_REGISTRY.length
    )
  })

  it('masque annonce.manage tant que le module annonces est inactif (s35a)', () => {
    const rows = buildPermissionMatrix(
      ACTION_REGISTRY,
      ACTION_MATRIX,
      [],
      []
    ).flatMap((group) => group.rows)
    expect(rows.map((row) => row.actionId)).not.toContain(
      ActionIdConst.CLASSIFIED_AD_MANAGE
    )
    // s34 : voirie.manage est elle aussi rattachée à un module inactif ici.
    expect(rows).toHaveLength(ACTION_REGISTRY.length - 2)
  })

  it('masque voirie.manage tant que le module voirie est inactif, la montre actif (s34)', () => {
    const rowsWith = (enabledModules: string[]) =>
      buildPermissionMatrix(
        ACTION_REGISTRY,
        ACTION_MATRIX,
        [],
        enabledModules
      ).flatMap((group) => group.rows.map((row) => row.actionId))

    expect(rowsWith(['annonces'])).not.toContain(ActionIdConst.VOIRIE_MANAGE)
    expect(rowsWith(['voirie'])).toContain(ActionIdConst.VOIRIE_MANAGE)
  })

  it('marque modifiee une ligne qui differe du defaut', () => {
    const groups = buildPermissionMatrix(
      ACTION_REGISTRY,
      ACTION_MATRIX,
      [
        {
          actionId: ActionIdConst.SHARED_DOCUMENT_READ,
          role: 'member',
          allowed: false,
        },
      ],
      []
    )
    const row = groups
      .find((group) => group.group === 'memberSpace')
      ?.rows.find((r) => r.actionId === ActionIdConst.SHARED_DOCUMENT_READ)
    expect(row?.modified).toBe(true)
    expect(row?.cells.member).toEqual({
      value: false,
      defaultValue: true,
      editable: true,
    })
    expect(row?.requires).toEqual([])
  })
})

describe('overridesFromMatrix — ecarts seuls', () => {
  it('ne retient que les cases qui different du defaut', () => {
    expect(
      overridesFromMatrix(ACTION_REGISTRY, ACTION_MATRIX, [
        {actionId: ActionIdConst.NEWS_MANAGE, role: 'board', allowed: true},
        {actionId: ActionIdConst.PAGE_MANAGE, role: 'board', allowed: false},
        {
          actionId: ActionIdConst.ASSOCIATION_PERMISSIONS_MANAGE,
          role: 'board',
          allowed: true,
        },
        {actionId: ActionIdConst.PAGE_MANAGE, role: 'owner', allowed: false},
        {actionId: ActionIdConst.PAGE_MANAGE, role: 'member', allowed: true},
        {actionId: 'retired.action', role: 'board', allowed: true},
        {
          actionId: ActionIdConst.SHARED_DOCUMENT_READ,
          role: 'member',
          allowed: false,
        },
      ])
    ).toEqual([
      {actionId: ActionIdConst.PAGE_MANAGE, role: 'board', allowed: false},
      {
        actionId: ActionIdConst.ASSOCIATION_PERMISSIONS_MANAGE,
        role: 'board',
        allowed: true,
      },
      {
        actionId: ActionIdConst.SHARED_DOCUMENT_READ,
        role: 'member',
        allowed: false,
      },
    ])
  })
})

describe('isActionInEnabledModule — points d entrée filtrés par module (ADR 081)', () => {
  const matrix = {
    'tronc.commun': {group: 'site'},
    'module.action': {group: 'members', module: 'annonces'},
  } as const

  it('offre toujours une action sans module', () => {
    expect(isActionInEnabledModule(matrix, 'tronc.commun', [])).toBe(true)
  })

  it('retire une action dont le module est inactif', () => {
    expect(isActionInEnabledModule(matrix, 'module.action', [])).toBe(false)
    expect(isActionInEnabledModule(matrix, 'module.action', ['vote'])).toBe(
      false
    )
  })

  it('offre une action dont le module est actif', () => {
    expect(
      isActionInEnabledModule(matrix, 'module.action', ['voirie', 'annonces'])
    ).toBe(true)
  })

  it('offre une action absente de la matrice (la décision reste au registre)', () => {
    expect(isActionInEnabledModule(matrix, 'inconnue', [])).toBe(true)
  })
})
