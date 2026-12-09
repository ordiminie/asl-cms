import {drizzle} from 'drizzle-orm/pg-proxy'
import {SQL} from 'drizzle-orm/sql'
import {beforeEach, describe, expect, it, vi} from 'vitest'

/**
 * Sources de l'export (s38, ADR 084). La base n'est pas joignable en
 * unitaire : un client Drizzle `pg-proxy` rend au test chaque requête telle
 * qu'elle partirait vers Postgres ; `execute` (SQL du catalogue et des pages)
 * est rendu par le dialecte, avec le résultat `{rows}` de node-postgres. La
 * RLS et le catalogue réel se prouvent en e2e.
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
  listAssociationAccountsDao,
  listAssociationInvitationsDao,
  listForcedRlsTablesDao,
  readTablePageDao,
} from './data-export-source-repository'

const ORG_ID = '11111111-1111-4111-8111-111111111111'

beforeEach(() => {
  sent.length = 0
  responses.current = []
})

describe('listForcedRlsTablesDao — l’inventaire lu dans le catalogue (ADR 084 §1)', () => {
  it('lit les tables du schéma public sous RLS forcée, colonnes ordonnées, avec la clé primaire', async () => {
    await listForcedRlsTablesDao()

    const [{sql}] = sent
    expect(sql).toContain('relforcerowsecurity')
    expect(sql).toContain("nspname = 'public'")
    expect(sql).toContain('pg_attribute')
    expect(sql).toContain('attnum > 0')
    expect(sql).toContain('not a.attisdropped')
    expect(sql).toContain('indisprimary')
    expect(sql).toContain('format_type')
    expect(sql).toContain('order by c.relname, a.attnum')
  })

  it('regroupe les lignes par table, colonnes dans l’ordre, clé dans l’ordre de la clé', async () => {
    responses.current = [
      [
        {
          table_name: 'news',
          column_name: 'id',
          data_type: 'uuid',
          not_null: true,
          key_position: 1,
        },
        {
          table_name: 'news',
          column_name: 'title',
          data_type: 'text',
          not_null: false,
          key_position: null,
        },
        {
          table_name: 'recipient_group_member',
          column_name: 'group_id',
          data_type: 'uuid',
          not_null: true,
          key_position: 2,
        },
        {
          table_name: 'recipient_group_member',
          column_name: 'organization_id',
          data_type: 'uuid',
          not_null: true,
          key_position: 1,
        },
      ],
    ]

    expect(await listForcedRlsTablesDao()).toEqual([
      {
        table: 'news',
        columns: [
          {name: 'id', type: 'uuid', notNull: true},
          {name: 'title', type: 'text', notNull: false},
        ],
        primaryKey: ['id'],
      },
      {
        table: 'recipient_group_member',
        columns: [
          {name: 'group_id', type: 'uuid', notNull: true},
          {name: 'organization_id', type: 'uuid', notNull: true},
        ],
        primaryKey: ['organization_id', 'group_id'],
      },
    ])
  })
})

describe('readTablePageDao — une page par clé primaire (ADR 086 §4)', () => {
  const columns = [
    {name: 'id', type: 'uuid', notNull: true},
    {name: 'starts_on', type: 'date', notNull: true},
    {name: 'title', type: 'text', notNull: false},
  ]

  it('cite chaque identifiant, trie par la clé et borne la page', async () => {
    await readTablePageDao({
      table: 'parcel_ownership',
      columns,
      primaryKey: ['id'],
      after: null,
      limit: 500,
    })

    const [{sql, params}] = sent
    expect(sql).toContain('from "parcel_ownership"')
    expect(sql).toContain('"id"')
    expect(sql).toContain('"title"')
    expect(sql).toContain('order by "id"')
    expect(sql).toContain('limit $1')
    expect(sql).not.toContain('where')
    expect(params).toEqual([500])
  })

  it('lit une date comme son texte ISO, sans décalage de fuseau', async () => {
    await readTablePageDao({
      table: 'parcel_ownership',
      columns,
      primaryKey: ['id'],
      after: null,
      limit: 500,
    })

    expect(sent[0].sql).toContain(
      `to_char("starts_on", 'YYYY-MM-DD') as "starts_on"`
    )
  })

  it('écrit un horodatage avec fuseau en ISO 8601 UTC, quel que soit le fuseau de la session', async () => {
    await readTablePageDao({
      table: 'member_profile',
      columns: [
        {name: 'id', type: 'uuid', notNull: true},
        {name: 'created_at', type: 'timestamp with time zone', notNull: true},
        {
          name: 'sent_at',
          type: 'timestamp(3) with time zone',
          notNull: false,
        },
      ],
      primaryKey: ['id'],
      after: null,
      limit: 500,
    })

    const [{sql}] = sent
    expect(sql).toContain(
      `to_char("created_at" at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as "created_at"`
    )
    expect(sql).toContain(
      `to_char("sent_at" at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as "sent_at"`
    )
  })

  it('écrit un horodatage sans fuseau en ISO 8601, sans décalage inventé', async () => {
    await readTablePageDao({
      table: 'legacy_log',
      columns: [
        {name: 'id', type: 'uuid', notNull: true},
        {
          name: 'logged_at',
          type: 'timestamp without time zone',
          notNull: true,
        },
      ],
      primaryKey: ['id'],
      after: null,
      limit: 500,
    })

    expect(sent[0].sql).toContain(
      `to_char("logged_at", 'YYYY-MM-DD"T"HH24:MI:SS.US') as "logged_at"`
    )
  })

  it('laisse les autres colonnes telles quelles', async () => {
    await readTablePageDao({
      table: 'parcel_ownership',
      columns,
      primaryKey: ['id'],
      after: null,
      limit: 500,
    })

    expect(sent[0].sql).toMatch(/^select "id", to_char\(/)
    expect(sent[0].sql).toContain(`as "starts_on", "title" from`)
  })

  it('reprend après la dernière clé par comparaison de tuple', async () => {
    await readTablePageDao({
      table: 'recipient_group_member',
      columns: [
        {name: 'organization_id', type: 'uuid', notNull: true},
        {name: 'group_id', type: 'uuid', notNull: true},
      ],
      primaryKey: ['organization_id', 'group_id'],
      after: [ORG_ID, 'g-1'],
      limit: 2,
    })

    const [{sql, params}] = sent
    expect(sql).toContain('where ("organization_id", "group_id") > ($1, $2)')
    expect(sql).toContain('order by "organization_id", "group_id"')
    expect(params).toEqual([ORG_ID, 'g-1', 2])
  })

  it('rend les lignes telles que lues', async () => {
    responses.current = [[{id: 'a', starts_on: '2026-01-01', title: null}]]

    expect(
      await readTablePageDao({
        table: 'parcel_ownership',
        columns,
        primaryKey: ['id'],
        after: null,
        limit: 500,
      })
    ).toEqual([{id: 'a', starts_on: '2026-01-01', title: null}])
  })
})

describe('sources du plan identité (ADR 084 §5)', () => {
  it('listAssociationAccountsDao : les comptes membres de l’association ou liés à une de ses fiches', async () => {
    await listAssociationAccountsDao(ORG_ID)

    const [{sql, params}] = sent
    expect(sql).toContain('from "user"')
    expect(sql).toContain('left join "member"')
    expect(sql).toContain('"member"."organization_id" = $')
    expect(sql).toContain('"member_profile_account"."organization_id" = $')
    expect(sql).toContain('"user"."email"')
    expect(sql).toContain('"member"."role"')
    expect(params.filter((p) => p === ORG_ID)).toHaveLength(2)
  })

  it('listAssociationInvitationsDao : les invitations de l’association, sans identifiant', async () => {
    await listAssociationInvitationsDao(ORG_ID)

    const [{sql, params}] = sent
    expect(sql).toContain('from "invitation"')
    expect(sql).toContain('"invitation"."organization_id" = $')
    expect(sql).not.toContain('"invitation"."id"')
    expect(params).toEqual(expect.arrayContaining([ORG_ID]))
  })
})
