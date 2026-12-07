import {drizzle} from 'drizzle-orm/pg-proxy'
import {beforeEach, describe, expect, it, vi} from 'vitest'

/**
 * Catégories de départ d'un module (s35a, ADR 081). La base n'est pas
 * joignable en unitaire : `pg-proxy` rend chaque requête telle qu'elle
 * partirait. La RLS se prouve en e2e.
 */
const {sent, responses} = vi.hoisted(() => ({
  sent: [] as {sql: string; params: unknown[]}[],
  responses: {current: [] as unknown[][]},
}))

/**
 * `pg-proxy` ne sait pas ouvrir de transaction : le double la déroule sur le
 * même client, en notant ses bornes pour prouver que tout y passe.
 */
vi.mock('@/db/tenant-scope', () => ({
  getDb: () => {
    const client = drizzle(async (sql, params) => {
      sent.push({sql, params})
      return {rows: responses.current.shift() ?? []}
    })
    return Object.assign(client, {
      transaction: async <T>(callback: (tx: typeof client) => Promise<T>) => {
        sent.push({sql: 'begin', params: []})
        const result = await callback(client)
        sent.push({sql: 'commit', params: []})
        return result
      },
    })
  },
}))

import {
  createStartingCategoriesIfNoneTxnDao,
  lockActiveCategoryForUpdateDao,
} from './association-category-repository'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const NAMES = ['Divers', 'Services']

beforeEach(() => {
  sent.length = 0
  responses.current = []
})

describe('createStartingCategoriesIfNoneTxnDao', () => {
  it('prend le verrou du plafond sur (association, domaine), avant de compter', async () => {
    responses.current = [[], [[0]], []]

    await createStartingCategoriesIfNoneTxnDao(ORG_ID, 'classified_ad', NAMES)

    const statements = sent.map(({sql}) => sql)
    expect(statements[0]).toBe('begin')
    expect(statements[1]).toContain('pg_advisory_xact_lock')
    expect(sent[1].params).toEqual([
      `association_category:${ORG_ID}:classified_ad`,
    ])
    expect(statements[2]).toContain('count(')
    expect(statements.at(-1)).toBe('commit')
  })

  it('compte les seules catégories actives du domaine', async () => {
    responses.current = [[], [[0]], []]

    await createStartingCategoriesIfNoneTxnDao(ORG_ID, 'classified_ad', NAMES)

    const countQuery = sent[2]
    expect(countQuery.sql).toContain(
      '"association_category"."organization_id" = $1'
    )
    expect(countQuery.sql).toContain('"association_category"."domain" = $2')
    expect(countQuery.sql).toContain(
      '"association_category"."deleted_at" is null'
    )
    expect(countQuery.params).toEqual([ORG_ID, 'classified_ad'])
  })

  it('insère les noms de départ quand le domaine n a aucune catégorie active', async () => {
    responses.current = [[], [[0]], []]

    const created = await createStartingCategoriesIfNoneTxnDao(
      ORG_ID,
      'classified_ad',
      NAMES
    )

    const insert = sent.find(({sql}) =>
      sql.startsWith('insert into "association_category"')
    )
    expect(insert?.params).toEqual(
      expect.arrayContaining([ORG_ID, 'classified_ad', 'Divers', 'Services'])
    )
    expect(created).toBe(2)
  })

  it('n insère rien quand le domaine a déjà une catégorie active (idempotent)', async () => {
    responses.current = [[], [[1]]]

    const created = await createStartingCategoriesIfNoneTxnDao(
      ORG_ID,
      'classified_ad',
      NAMES
    )

    expect(
      sent.some(({sql}) => sql.startsWith('insert into "association_category"'))
    ).toBe(false)
    expect(created).toBe(0)
  })

  it('n insère rien sans nom de départ', async () => {
    const created = await createStartingCategoriesIfNoneTxnDao(
      ORG_ID,
      'classified_ad',
      []
    )

    expect(sent).toEqual([])
    expect(created).toBe(0)
  })
})

describe('lockActiveCategoryForUpdateDao', () => {
  const CATEGORY_ID = '44444444-4444-4444-8444-444444444444'

  it('revue M1 — verrouille FOR UPDATE la catégorie active du domaine', async () => {
    responses.current = [[[CATEGORY_ID]]]

    const locked = await lockActiveCategoryForUpdateDao(
      CATEGORY_ID,
      'voirie_status'
    )

    const [{sql, params}] = sent
    expect(sql).toContain('from "association_category"')
    expect(sql).toContain('"association_category"."id" = $1')
    expect(sql).toContain('"association_category"."domain" = $2')
    expect(sql).toContain('"association_category"."deleted_at" is null')
    expect(sql).toContain('for update')
    expect(params).toEqual([CATEGORY_ID, 'voirie_status'])
    expect(locked).toBe(true)
  })

  it('dit qu il n a rien verrouillé quand la catégorie n est plus active', async () => {
    responses.current = [[]]

    expect(
      await lockActiveCategoryForUpdateDao(CATEGORY_ID, 'voirie_status')
    ).toBe(false)
  })
})
