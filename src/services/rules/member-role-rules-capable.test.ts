import {describe, expect, it} from 'vitest'

import {MemberRoleChangeInput} from '../types/domain/member-role-types'
import {
  capableRolesFor,
  decideMemberRemoval,
  decideRoleChange,
} from './member-role-rules'

/**
 * Verrou de s14 redefini par l'action `member.role.assign` (s37a, ADR 039
 * D3, ADR 080) : est capable le role a qui la surcharge du tenant laisse
 * l'action, la presidence toujours.
 */
const input = (
  overrides: Partial<MemberRoleChangeInput>
): MemberRoleChangeInput => ({
  viewerRole: 'owner',
  viewerIsSuperAdmin: false,
  targetRole: 'board',
  nextRole: 'member',
  isSelf: false,
  targetIsSuperAdmin: false,
  capableCount: 1,
  ...overrides,
})

const BOARD_WITHOUT_ASSIGN = [
  {actionId: 'member.role.assign', role: 'board' as const, allowed: false},
]

describe('capableRolesFor', () => {
  it('sans surcharge : presidence et Bureau, comme avant', () => {
    expect(capableRolesFor([])).toEqual(['owner', 'board'])
  })

  it('Bureau prive de member.role.assign : la presidence seule', () => {
    expect(capableRolesFor(BOARD_WITHOUT_ASSIGN)).toEqual(['owner'])
  })

  it('une surcharge sur une autre action ne change rien', () => {
    expect(
      capableRolesFor([
        {actionId: 'news.manage', role: 'board', allowed: false},
      ])
    ).toEqual(['owner', 'board'])
  })
})

describe('decideRoleChange — rôles capables en entree', () => {
  it('rétrograder un Bureau privé du droit n est plus refusé last_capable', () => {
    expect(
      decideRoleChange(
        input({capableRoles: capableRolesFor(BOARD_WITHOUT_ASSIGN)})
      )
    ).toEqual({kind: 'demote'})
  })

  it('sans rôles capables fournis, le défaut d avant protège encore le Bureau', () => {
    expect(decideRoleChange(input({}))).toEqual({
      kind: 'refuse',
      reason: 'last_capable',
    })
  })
})

describe('decideMemberRemoval — rôles capables en entree', () => {
  it('la présidente seule capable ne peut pas être retirée', () => {
    expect(
      decideMemberRemoval({
        targetRole: 'owner',
        capableCount: 1,
        targetIsSuperAdmin: false,
        capableRoles: capableRolesFor(BOARD_WITHOUT_ASSIGN),
      })
    ).toEqual({kind: 'refuse', reason: 'last_capable'})
  })

  it('un Bureau privé du droit se retire même quand la présidente est seule capable', () => {
    expect(
      decideMemberRemoval({
        targetRole: 'board',
        capableCount: 1,
        targetIsSuperAdmin: false,
        capableRoles: capableRolesFor(BOARD_WITHOUT_ASSIGN),
      })
    ).toEqual({kind: 'remove'})
  })

  it('la présidente reste non rétrogradable par le Bureau, quel que soit le décompte', () => {
    expect(
      decideRoleChange(
        input({
          viewerRole: 'board',
          targetRole: 'owner',
          capableRoles: ['owner'],
        })
      )
    ).toEqual({kind: 'refuse', reason: 'presidency_reserved'})
  })
})
