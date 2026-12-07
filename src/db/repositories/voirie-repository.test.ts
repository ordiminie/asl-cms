import {drizzle} from 'drizzle-orm/pg-proxy'
import {beforeEach, describe, expect, it, vi} from 'vitest'

/**
 * DAO de la voirie (s34, ADR 082). La base n'est pas joignable en unitaire :
 * un client Drizzle `pg-proxy` rend au test chaque requête telle qu'elle
 * partirait vers Postgres. La RLS se prouve en e2e.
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
  countVoirieItemsByStatusDao,
  createVoirieItemAtEndTxnDao,
  deleteVoirieItemAndRenumberTxnDao,
  getVoirieItemByIdDao,
  getVoiriePlanDao,
  listVoirieItemsDao,
  reorderVoirieItemsTxnDao,
  replaceVoiriePlanTxnDao,
  updateVoirieItemTxnDao,
} from './voirie-repository'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const ITEM_ID = '22222222-2222-4222-8222-222222222222'
const OTHER_ID = '33333333-3333-4333-8333-333333333333'
const STATUS_ID = '44444444-4444-4444-8444-444444444444'
const NOW = new Date('2026-12-07T10:00:00Z')

/** Une ligne `voirie_item` rendue en mode tableau, ordre des colonnes. */
const itemRow = (overrides: {kind?: string; rank?: number} = {}) => [
  ITEM_ID,
  ORG_ID,
  overrides.kind ?? 'path',
  'Allée des Mésanges',
  STATUS_ID,
  null,
  overrides.rank ?? 1,
  NOW,
  NOW,
]

const statements = () => sent.map(({sql}) => sql)

beforeEach(() => {
  sent.length = 0
  responses.current = []
})

describe('listVoirieItemsDao', () => {
  it('lit les éléments du tenant, chemins puis portails, dans l ordre du bureau', async () => {
    await listVoirieItemsDao(ORG_ID)

    const [{sql, params}] = sent
    expect(sql).toContain('from "voirie_item"')
    expect(sql).toContain('"voirie_item"."organization_id" = $1')
    expect(params).toEqual([ORG_ID])
    expect(sql).toContain(
      'order by "voirie_item"."kind" asc, "voirie_item"."rank" asc, "voirie_item"."id" asc'
    )
  })

  it('joint le statut SANS filtrer les statuts supprimés', async () => {
    await listVoirieItemsDao(ORG_ID)

    const [{sql}] = sent
    expect(sql).toContain(
      'join "association_category" on "voirie_item"."status_id" = "association_category"."id"'
    )
    expect(sql).toContain('"association_category"."name"')
    expect(sql).not.toContain('"deleted_at" is null')
  })
})

describe('getVoirieItemByIdDao', () => {
  it('lit un élément par son identifiant, avec le nom de son statut', async () => {
    await getVoirieItemByIdDao(ITEM_ID)

    const [{sql, params}] = sent
    expect(sql).toContain('"voirie_item"."id" = $1')
    expect(sql).toContain('join "association_category"')
    expect(params).toEqual([ITEM_ID])
  })
})

/** Le statut relu sous verrou partagé : son seul nom, en mode tableau. */
const STATUS_LOCKED = [['Bon état']]

/** Revue M1 : la relecture du statut actif, sous verrou partagé. */
const expectActiveStatusLock = (query: {sql: string; params: unknown[]}) => {
  expect(query.sql).toContain('from "association_category"')
  expect(query.sql).toContain('"association_category"."id" = $1')
  expect(query.sql).toContain('"association_category"."organization_id" = $2')
  expect(query.sql).toContain('"association_category"."domain" = $3')
  expect(query.sql).toContain('"association_category"."deleted_at" is null')
  expect(query.sql).toContain('for share')
  expect(query.params).toEqual([STATUS_ID, ORG_ID, 'voirie_status'])
}

describe('createVoirieItemAtEndTxnDao', () => {
  const input = {
    organizationId: ORG_ID,
    kind: 'gate' as const,
    name: 'Portail du lavoir',
    statusId: STATUS_ID,
    message: null,
  }

  it('revue M1 — relit le statut actif FOR SHARE, puis compte, puis écrit, dans la même transaction', async () => {
    responses.current = [STATUS_LOCKED, [[3]], [itemRow({rank: 3})]]

    await createVoirieItemAtEndTxnDao(input)

    expect(statements()[0]).toBe('begin')
    expectActiveStatusLock(sent[1])
    const countQuery = sent[2]
    expect(countQuery.sql).toContain('count(')
    expect(countQuery.sql).toContain('"voirie_item"."organization_id" = $1')
    expect(countQuery.sql).toContain('"voirie_item"."kind" = $2')
    expect(countQuery.params).toEqual([ORG_ID, 'gate'])

    const insert = sent[3]
    expect(insert.sql).toContain('insert into "voirie_item"')
    expect(insert.params).toEqual(
      expect.arrayContaining([
        ORG_ID,
        'gate',
        'Portail du lavoir',
        STATUS_ID,
        3,
      ])
    )
    expect(statements().at(-1)).toBe('commit')
    expect(sent).toHaveLength(5)
  })

  it('rend l élément écrit avec le nom du statut relu', async () => {
    responses.current = [STATUS_LOCKED, [[3]], [itemRow({rank: 3})]]

    const result = await createVoirieItemAtEndTxnDao(input)

    expect(result).toEqual({
      status: 'created',
      row: expect.objectContaining({rank: 3, statusName: 'Bon état'}),
    })
  })

  it('revue M1 — n écrit rien quand le statut n est plus actif (supprimé entre-temps)', async () => {
    responses.current = [[]]

    const result = await createVoirieItemAtEndTxnDao(input)

    expect(result).toEqual({status: 'inactive_status'})
    expect(sent.some(({sql}) => sql.includes('count('))).toBe(false)
    expect(sent.some(({sql}) => sql.includes('insert'))).toBe(false)
  })
})

describe('updateVoirieItemTxnDao', () => {
  const input = {
    kind: 'path' as const,
    name: 'Allée des Mésanges',
    statusId: STATUS_ID,
    message: 'Rénovation prévue le 12 janvier 2027',
  }

  it('revue M1 — relit le statut actif FOR SHARE avant de verrouiller l élément', async () => {
    responses.current = [STATUS_LOCKED, [[ITEM_ID, 'path', 1]], [itemRow()]]

    await updateVoirieItemTxnDao(ORG_ID, ITEM_ID, input)

    expect(statements()[0]).toBe('begin')
    expectActiveStatusLock(sent[1])
  })

  it('verrouille la ligne de l élément du tenant avant de l écrire', async () => {
    responses.current = [STATUS_LOCKED, [[ITEM_ID, 'path', 1]], [itemRow()]]

    await updateVoirieItemTxnDao(ORG_ID, ITEM_ID, input)

    const lock = sent[2]
    expect(lock.sql).toContain('"voirie_item"."id" = $1')
    expect(lock.sql).toContain('"voirie_item"."organization_id" = $2')
    expect(lock.sql).toContain('for update')
  })

  it('garde le rang quand le type ne change pas, et pose updated_at', async () => {
    responses.current = [STATUS_LOCKED, [[ITEM_ID, 'path', 1]], [itemRow()]]

    const result = await updateVoirieItemTxnDao(ORG_ID, ITEM_ID, input)

    const update = sent[3]
    expect(update.sql).toContain('update "voirie_item"')
    expect(update.sql).toContain('"updated_at" = $')
    expect(update.sql).not.toContain('"rank" = $')
    expect(update.params).toEqual(
      expect.arrayContaining([
        'Allée des Mésanges',
        STATUS_ID,
        'Rénovation prévue le 12 janvier 2027',
      ])
    )
    expect(sent).toHaveLength(5)
    expect(result).toEqual({
      status: 'updated',
      row: expect.objectContaining({statusName: 'Bon état'}),
    })
  })

  it('au changement de type : fin de l autre liste, puis renumérotation de la liste quittée', async () => {
    responses.current = [
      STATUS_LOCKED,
      [[ITEM_ID, 'path', 1]],
      [[2]],
      [itemRow({kind: 'gate', rank: 2})],
      [],
    ]

    await updateVoirieItemTxnDao(ORG_ID, ITEM_ID, {...input, kind: 'gate'})

    const countQuery = sent[3]
    expect(countQuery.sql).toContain('count(')
    expect(countQuery.params).toEqual([ORG_ID, 'gate'])

    const update = sent[4]
    expect(update.sql).toContain('"rank" = $')
    expect(update.params).toEqual(expect.arrayContaining(['gate', 2]))

    const renumber = sent[5]
    expect(renumber.sql).toContain('update "voirie_item"')
    expect(renumber.sql).toContain('"rank" = "voirie_item"."rank" - 1')
    expect(renumber.sql).toContain('"voirie_item"."organization_id" = $')
    expect(renumber.sql).toContain('"voirie_item"."kind" = $')
    expect(renumber.sql).toContain('"voirie_item"."rank" > $')
    expect(renumber.params).toEqual(expect.arrayContaining([ORG_ID, 'path', 1]))
    expect(statements().at(-1)).toBe('commit')
  })

  it('dit introuvable et n écrit rien quand l élément n existe plus', async () => {
    responses.current = [STATUS_LOCKED, []]

    const result = await updateVoirieItemTxnDao(ORG_ID, ITEM_ID, input)

    expect(result).toEqual({status: 'not_found'})
    expect(statements()[0]).toBe('begin')
    expect(statements().at(-1)).toBe('commit')
    expect(sent).toHaveLength(4)
  })

  it('revue M1 — ne verrouille ni n écrit l élément quand le statut n est plus actif', async () => {
    responses.current = [[]]

    const result = await updateVoirieItemTxnDao(ORG_ID, ITEM_ID, input)

    expect(result).toEqual({status: 'inactive_status'})
    expect(sent.some(({sql}) => sql.includes('"voirie_item"'))).toBe(false)
  })
})

describe('deleteVoirieItemAndRenumberTxnDao', () => {
  it('supprime l élément du tenant, puis renumérote sa liste sans trou', async () => {
    responses.current = [[['path', 2]], []]

    const deleted = await deleteVoirieItemAndRenumberTxnDao(ORG_ID, ITEM_ID)

    const remove = sent[1]
    expect(remove.sql).toContain('delete from "voirie_item"')
    expect(remove.sql).toContain('"voirie_item"."id" = $1')
    expect(remove.sql).toContain('"voirie_item"."organization_id" = $2')

    const renumber = sent[2]
    expect(renumber.sql).toContain('"rank" = "voirie_item"."rank" - 1')
    expect(renumber.params).toEqual(expect.arrayContaining([ORG_ID, 'path', 2]))
    expect(deleted).toBe(true)
  })

  it('dit qu il n a rien supprimé quand l élément n existe plus', async () => {
    responses.current = [[]]

    expect(await deleteVoirieItemAndRenumberTxnDao(ORG_ID, ITEM_ID)).toBe(false)
    expect(sent.some(({sql}) => sql.includes('update'))).toBe(false)
  })
})

describe('reorderVoirieItemsTxnDao', () => {
  it('écrit le rang de chaque élément selon sa position, filtré par type et organisation', async () => {
    await reorderVoirieItemsTxnDao(ORG_ID, 'path', [OTHER_ID, ITEM_ID])

    const [first, second] = [sent[1], sent[2]]
    for (const query of [first, second]) {
      expect(query.sql).toContain('update "voirie_item"')
      expect(query.sql).toContain('"voirie_item"."organization_id" = $')
      expect(query.sql).toContain('"voirie_item"."kind" = $')
    }
    expect(first.params).toEqual(
      expect.arrayContaining([0, OTHER_ID, ORG_ID, 'path'])
    )
    expect(second.params).toEqual(
      expect.arrayContaining([1, ITEM_ID, ORG_ID, 'path'])
    )
    expect(statements().at(-1)).toBe('commit')
  })
})

describe('countVoirieItemsByStatusDao', () => {
  it('compte les éléments de chaque statut du tenant', async () => {
    responses.current = [[[STATUS_ID, 4]]]

    const counts = await countVoirieItemsByStatusDao(ORG_ID)

    const [{sql, params}] = sent
    expect(sql).toContain('group by "voirie_item"."status_id"')
    expect(params).toEqual([ORG_ID])
    expect(counts).toEqual({[STATUS_ID]: 4})
  })
})

describe('getVoiriePlanDao', () => {
  it('lit le plan de l association', async () => {
    await getVoiriePlanDao(ORG_ID)

    const [{sql, params}] = sent
    expect(sql).toContain('from "voirie_plan"')
    expect(sql).toContain('"voirie_plan"."organization_id" = $1')
    expect(params).toEqual([ORG_ID])
  })
})

describe('replaceVoiriePlanTxnDao', () => {
  const input = {
    organizationId: ORG_ID,
    imageKey: `${ORG_ID}/voirie/${ORG_ID}/plan-new.png`,
    byteSize: 1_800_000,
  }
  const writtenRow = [ORG_ID, input.imageKey, 1_800_000, NOW]

  it('verrouille la ligne, l écrit par upsert et rend l ancienne clé avec la ligne écrite', async () => {
    responses.current = [
      [[`${ORG_ID}/voirie/${ORG_ID}/plan-old.png`]],
      [writtenRow],
    ]

    const result = await replaceVoiriePlanTxnDao(input)

    expect(statements()[0]).toBe('begin')
    const lock = sent[1]
    expect(lock.sql).toContain('from "voirie_plan"')
    expect(lock.sql).toContain('"voirie_plan"."organization_id" = $1')
    expect(lock.sql).toContain('for update')

    const upsert = sent[2]
    expect(upsert.sql).toContain('insert into "voirie_plan"')
    expect(upsert.sql).toContain('on conflict ("organization_id") do update')
    expect(upsert.sql).toContain('returning')
    expect(upsert.params).toEqual(
      expect.arrayContaining([ORG_ID, input.imageKey, 1_800_000])
    )
    expect(statements().at(-1)).toBe('commit')
    expect(result).toEqual({
      previousKey: `${ORG_ID}/voirie/${ORG_ID}/plan-old.png`,
      plan: {
        organizationId: ORG_ID,
        imageKey: input.imageKey,
        byteSize: 1_800_000,
        uploadedAt: NOW,
      },
    })
  })

  it('rend une ancienne clé nulle au premier dépôt', async () => {
    responses.current = [[], [writtenRow]]

    expect((await replaceVoiriePlanTxnDao(input)).previousKey).toBeNull()
  })
})
