import {drizzle} from 'drizzle-orm/pg-proxy'
import {beforeEach, describe, expect, it, vi} from 'vitest'

/**
 * DAO des surcharges de droits par role (s37a, ADR 080). La base n'est pas
 * joignable en unitaire : `pg-proxy` rend chaque requete telle qu'elle
 * partirait. La RLS se prouve en e2e.
 */
const {sent, responses} = vi.hoisted(() => ({
  sent: [] as {sql: string; params: unknown[]}[],
  responses: {current: [] as unknown[][]},
}))

/**
 * `pg-proxy` ne sait pas ouvrir de transaction : le double la deroule sur le
 * meme client, en notant ses bornes pour prouver que tout y passe.
 */
vi.mock('@/db/tenant-scope', () => ({
  getDb: () => {
    const client = drizzle(async (sql, params) => {
      sent.push({sql, params})
      return {rows: responses.current.shift() ?? []}
    })
    return Object.assign(client, {
      transaction: async (callback: (tx: typeof client) => Promise<void>) => {
        sent.push({sql: 'begin', params: []})
        await callback(client)
        sent.push({sql: 'commit', params: []})
      },
    })
  },
}))

import {
  listActionOverridesDao,
  replaceActionOverridesTxnDao,
} from './action-permission-override-repository'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const USER_ID = '22222222-2222-4222-8222-222222222222'

beforeEach(() => {
  sent.length = 0
  responses.current = []
})

describe('listActionOverridesDao', () => {
  it('lit les lignes de l’association, en ecarts {actionId, role, allowed}', async () => {
    responses.current = [[['news.manage', 'board', false]]]

    expect(await listActionOverridesDao(ORG_ID)).toEqual([
      {actionId: 'news.manage', role: 'board', allowed: false},
    ])

    const [{sql, params}] = sent
    expect(sql).toContain('from "action_permission_override"')
    expect(sql).toContain('"action_permission_override"."organization_id" = $1')
    expect(params).toEqual([ORG_ID])
  })
})

describe('replaceActionOverridesTxnDao', () => {
  it('remplace toutes les lignes du tenant : supprimer, puis inserer les ecarts', async () => {
    await replaceActionOverridesTxnDao(
      ORG_ID,
      [
        {actionId: 'news.manage', role: 'board', allowed: false},
        {actionId: 'shared.document.read', role: 'member', allowed: false},
      ],
      USER_ID
    )

    const statements = sent.map(({sql}) => sql)
    const deleteAt = statements.findIndex((sql) =>
      sql.startsWith('delete from "action_permission_override"')
    )
    const insertAt = statements.findIndex((sql) =>
      sql.startsWith('insert into "action_permission_override"')
    )
    expect(statements[0]).toBe('begin')
    expect(deleteAt).toBeGreaterThan(0)
    expect(insertAt).toBeGreaterThan(deleteAt)
    expect(statements.at(-1)).toBe('commit')
    expect(sent[deleteAt].params).toEqual([ORG_ID])
    expect(sent[insertAt].params).toEqual(
      expect.arrayContaining([
        ORG_ID,
        'news.manage',
        'board',
        false,
        USER_ID,
        'shared.document.read',
        'member',
      ])
    )
  })

  it('sans ecart, ne fait que supprimer : tout revient au defaut', async () => {
    await replaceActionOverridesTxnDao(ORG_ID, [], USER_ID)

    const statements = sent.map(({sql}) => sql)
    expect(
      statements.some((sql) =>
        sql.startsWith('delete from "action_permission_override"')
      )
    ).toBe(true)
    expect(statements.some((sql) => sql.startsWith('insert'))).toBe(false)
  })
})
