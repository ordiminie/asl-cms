import {drizzle} from 'drizzle-orm/pg-proxy'
import {SQL} from 'drizzle-orm/sql'
import {beforeEach, describe, expect, it, vi} from 'vitest'

/**
 * Sources de la copie de membre (s40, ADR 088). Un client Drizzle `pg-proxy`
 * rend au test chaque requête telle qu'elle partirait vers Postgres : on
 * vérifie les identifiants cités, les valeurs **liées**, jamais interpolées,
 * et qu'un ensemble vide ne lit rien. La RLS se prouve en e2e.
 */
const {sent, responses} = vi.hoisted(() => ({
  sent: [] as {sql: string; params: unknown[]}[],
  responses: {current: [] as unknown[][]},
}))

vi.mock('@/db/tenant-scope', async () => {
  const {PgDialect: Dialect} = await import('drizzle-orm/pg-core')
  const dialect = new Dialect()
  return {
    getDb: () => {
      const client = drizzle(async (sql, params) => {
        sent.push({sql, params})
        return {rows: responses.current.shift() ?? []}
      })
      return Object.assign(client, {
        execute: async (query: SQL) => {
          const {sql, params} = dialect.sqlToQuery(query)
          sent.push({sql, params})
          return {rows: responses.current.shift() ?? []}
        },
      })
    },
  }
})

import {
  listCopyAccountsDao,
  listCopyCampaignKeysDao,
  listCopyDocumentsDao,
  listCopyIncidentReportIdsDao,
  listCopyInvoicesDao,
  listCopyOwnershipPeriodsDao,
  listCopyRecipientGroupIdsDao,
  listCopyWaterReadingsDao,
  listHolderProfilesOfAccountDao,
  readScopedTablePageDao,
} from './member-data-copy-source-repository'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const USER_ID = '22222222-2222-4222-8222-222222222222'
const PROFILE_A = 'a0000000-0000-4000-8000-000000000001'
const PROFILE_B = 'a0000000-0000-4000-8000-000000000002'

beforeEach(() => {
  sent.length = 0
  responses.current = []
})

describe('readScopedTablePageDao — une page filtrée par les clés de la copie', () => {
  const columns = [
    {name: 'id', type: 'uuid', notNull: true},
    {name: 'member_id', type: 'uuid', notNull: true},
    {name: 'created_at', type: 'timestamp with time zone', notNull: true},
  ]

  it('filtre chaque clé par `= any` sur un tableau lié, sans valeur dans le texte', async () => {
    await readScopedTablePageDao({
      table: 'member_role_event',
      columns,
      primaryKey: ['id'],
      after: null,
      limit: 500,
      keys: [
        {column: 'member_profile_id', values: [PROFILE_A, PROFILE_B]},
        {column: 'target_user_id', values: [USER_ID]},
      ],
    })

    const [{sql, params}] = sent
    expect(sql).toContain('from "member_role_event"')
    expect(sql).toContain(
      'where ("member_profile_id" = any($1::uuid[]) or "target_user_id" = any($2::uuid[]))'
    )
    expect(sql).toContain('order by "id" limit $3')
    expect(sql).not.toContain(PROFILE_A)
    expect(sql).not.toContain(USER_ID)
    expect(params).toEqual([[PROFILE_A, PROFILE_B], [USER_ID], 500])
  })

  it('pagine par tuple de clé après le filtre, et normalise les dates comme s38', async () => {
    await readScopedTablePageDao({
      table: 'member_question',
      columns,
      primaryKey: ['id'],
      after: [PROFILE_B],
      limit: 500,
      keys: [{column: 'member_id', values: [PROFILE_A]}],
    })

    const [{sql, params}] = sent
    expect(sql).toContain(
      'where ("member_id" = any($1::uuid[])) and ("id") > ($2)'
    )
    expect(sql).toContain(
      `to_char("created_at" at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as "created_at"`
    )
    expect(params).toEqual([[PROFILE_A], PROFILE_B, 500])
  })

  it('ignore une clé sans valeur, et ne lit rien quand toutes sont vides', async () => {
    expect(
      await readScopedTablePageDao({
        table: 'member_question',
        columns,
        primaryKey: ['id'],
        after: null,
        limit: 500,
        keys: [{column: 'member_id', values: []}],
      })
    ).toEqual([])
    expect(sent).toHaveLength(0)

    await readScopedTablePageDao({
      table: 'member_role_event',
      columns,
      primaryKey: ['id'],
      after: null,
      limit: 500,
      keys: [
        {column: 'member_profile_id', values: []},
        {column: 'target_user_id', values: [USER_ID]},
      ],
    })
    expect(sent[0].sql).toContain('where ("target_user_id" = any($1::uuid[]))')
  })
})

describe('listHolderProfilesOfAccountDao — fiches dont le compte est titulaire (D3)', () => {
  it('borne aux fiches reliées au compte et dont il est l’adresse titulaire active', async () => {
    await listHolderProfilesOfAccountDao(ORG_ID, USER_ID)

    const [{sql, params}] = sent
    expect(sql).toContain('"member_profile_account"')
    expect(sql).toContain('mpa_holder."user_id"')
    expect(sql).toContain(`mpe_holder."role" = 'holder'`)
    expect(sql).toContain(`mpe_holder."status" = 'active'`)
    expect(params).toEqual(expect.arrayContaining([ORG_ID, USER_ID]))
  })
})

describe('ensembles de clés dérivés des fiches', () => {
  it('ne lisent rien sans fiche', async () => {
    expect(await listCopyOwnershipPeriodsDao([])).toEqual([])
    expect(await listCopyWaterReadingsDao([])).toEqual([])
    expect(await listCopyInvoicesDao([])).toEqual([])
    expect(await listCopyDocumentsDao([])).toEqual([])
    expect(await listCopyIncidentReportIdsDao([])).toEqual([])
    expect(await listCopyCampaignKeysDao([])).toEqual({
      campaignIds: [],
      campaignRecipientIds: [],
    })
    expect(await listCopyRecipientGroupIdsDao([])).toEqual([])
    expect(await listCopyAccountsDao(ORG_ID, [])).toEqual([])
    expect(sent).toHaveLength(0)
  })

  it('lit les relevés dans la période demi-ouverte de chaque fiche', async () => {
    await listCopyWaterReadingsDao([PROFILE_A])

    const [{sql, params}] = sent
    expect(sql).toContain(
      '"parcel_ownership"."starts_on" <= "water_reading"."read_on"'
    )
    expect(sql).toContain('"parcel_ownership"."ends_on" is null')
    expect(sql).toContain(
      '"parcel_ownership"."ends_on" > "water_reading"."read_on"'
    )
    expect(params).toEqual([PROFILE_A])
  })

  it('lit les destinataires de campagne par les seules lignes des fiches', async () => {
    responses.current = [[['r1', 'c1']], [['c2']]]

    expect(await listCopyCampaignKeysDao([PROFILE_A])).toEqual({
      campaignRecipientIds: ['r1'],
      campaignIds: ['c1', 'c2'],
    })
    expect(sent[0].sql).toContain('"campaign_recipient_profile"')
    expect(sent[1].sql).toContain('"campaign_letter_profile"')
  })

  it('lit les comptes demandés avec leur rôle dans l’association', async () => {
    await listCopyAccountsDao(ORG_ID, [USER_ID])

    const [{sql, params}] = sent
    expect(sql).toContain('from "user"')
    expect(sql).toContain('left join "member"')
    expect(params).toEqual(expect.arrayContaining([ORG_ID, USER_ID]))
  })
})
