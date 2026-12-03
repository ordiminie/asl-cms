import {drizzle} from 'drizzle-orm/pg-proxy'
import {beforeEach, describe, expect, it, vi} from 'vitest'

/**
 * Decompte des comptes capables, roles fournis par le service (s37a, ADR 039
 * D3, ADR 080). `pg-proxy` rend chaque requete telle qu'elle partirait.
 */
const {sent, nextRows} = vi.hoisted(() => ({
  sent: [] as {sql: string; params: unknown[]}[],
  nextRows: {current: [] as unknown[]},
}))

vi.mock('@/db/tenant-scope', () => ({
  getDb: () =>
    drizzle(async (sql, params) => {
      sent.push({sql, params})
      return {rows: nextRows.current}
    }),
}))

import {countCapableMembersDao} from './organization-repository'

const ORG_ID = '11111111-1111-4111-8111-111111111111'

beforeEach(() => {
  sent.length = 0
  nextRows.current = []
})

describe('countCapableMembersDao — roles capables fournis', () => {
  it('ne compte que les roles donnes, comptes SuperAdmin exclus', async () => {
    nextRows.current = [[1]]

    expect(await countCapableMembersDao(ORG_ID, ['owner'])).toBe(1)

    const [{sql, params}] = sent
    expect(sql).toContain('"member"."role" in ($2)')
    expect(params).toEqual([ORG_ID, 'owner', 'super_admin'])
  })
})
