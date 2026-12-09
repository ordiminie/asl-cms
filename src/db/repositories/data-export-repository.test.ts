import {drizzle} from 'drizzle-orm/pg-proxy'
import {beforeEach, describe, expect, it, vi} from 'vitest'

/**
 * État de l'export (s38, ADR 086). La base n'est pas joignable en unitaire :
 * un client Drizzle `pg-proxy` rend au test chaque requête telle qu'elle
 * partirait vers Postgres. La RLS se prouve en e2e.
 */
const {sent, responses} = vi.hoisted(() => ({
  sent: [] as {sql: string; params: unknown[]}[],
  responses: {current: [] as unknown[][]},
}))

vi.mock('@/db/tenant-scope', () => ({
  getDb: () =>
    drizzle(async (sql, params) => {
      sent.push({sql, params})
      return {rows: responses.current.shift() ?? []}
    }),
}))

import {
  claimDataExportTxnDao,
  getDataExportDao,
  heartbeatDataExportTxnDao,
  lockDataExportTxnDao,
  markDataExportExpiredTxnDao,
  markDataExportFailedTxnDao,
  markDataExportReadyTxnDao,
  requestDataExportTxnDao,
} from './data-export-repository'

const ORG = '11111111-1111-4111-8111-111111111111'
const GEN = '22222222-2222-4222-8222-222222222222'
const USER = '33333333-3333-4333-8333-333333333333'
const NOW = new Date('2026-12-09T08:00:00.000Z')

/** Une ligne `data_export` dans l'ordre des colonnes du modèle. */
const row = (status = 'requested') => [
  ORG,
  GEN,
  status,
  USER,
  NOW.toISOString(),
  null,
  null,
  null,
  null,
  null,
  null,
]

beforeEach(() => {
  sent.length = 0
  responses.current = []
})

describe('lockDataExportTxnDao — une demande à la fois par association', () => {
  it('pose un verrou consultatif transactionnel sur la clé de l’association', async () => {
    await lockDataExportTxnDao(ORG)

    const [{sql, params}] = sent
    expect(sql).toContain('pg_advisory_xact_lock(hashtextextended(')
    expect(params).toEqual([`data_export:${ORG}`])
  })
})

describe('getDataExportDao', () => {
  it('lit la ligne de l’association', async () => {
    responses.current = [[row('ready')]]

    const found = await getDataExportDao(ORG)

    expect(sent[0].sql).toContain('from "data_export"')
    expect(sent[0].sql).toContain('"data_export"."organization_id" = $1')
    expect(found).toMatchObject({
      organizationId: ORG,
      generationId: GEN,
      status: 'ready',
    })
  })

  it('rend undefined sans ligne', async () => {
    expect(await getDataExportDao(ORG)).toBeUndefined()
  })
})

describe('requestDataExportTxnDao — nouvelle génération sur la ligne unique', () => {
  it('insère ou remplace la ligne, étapes remises à zéro', async () => {
    responses.current = [[row()]]

    await requestDataExportTxnDao({
      organizationId: ORG,
      generationId: GEN,
      requestedByUserId: USER,
      requestedAt: NOW,
    })

    const [{sql, params}] = sent
    expect(sql).toContain('insert into "data_export"')
    expect(sql).toContain('on conflict ("organization_id") do update set')
    for (const column of [
      '"generation_id"',
      '"status"',
      '"requested_by_user_id"',
      '"requested_at"',
      '"started_at"',
      '"heartbeat_at"',
      '"ready_at"',
      '"failed_at"',
      '"expires_at"',
      '"byte_size"',
    ]) {
      expect(sql).toContain(column)
    }
    expect(params).toEqual(
      expect.arrayContaining([ORG, GEN, USER, 'requested'])
    )
  })
})

describe('claimDataExportTxnDao — prise conditionnelle du bail (ADR 086 §3)', () => {
  it('ne prend que la même génération, demandée ou au bail périmé', async () => {
    responses.current = [[[GEN]]]
    const staleBefore = new Date(NOW.getTime() - 120_000)

    const claimed = await claimDataExportTxnDao({
      organizationId: ORG,
      generationId: GEN,
      now: NOW,
      staleBefore,
    })

    const [{sql, params}] = sent
    expect(sql).toContain('update "data_export" set')
    expect(sql).toContain('"status" = $')
    expect(sql).toContain('"heartbeat_at" = $')
    expect(sql).toContain('"data_export"."generation_id" = $')
    expect(sql).toContain('"data_export"."heartbeat_at" < $')
    expect(sql).toContain('"data_export"."heartbeat_at" is null')
    expect(sql).toContain('returning')
    expect(params).toEqual(
      expect.arrayContaining(['running', ORG, GEN, 'requested'])
    )
    expect(claimed).toBe(true)
  })

  it('rend faux quand aucune ligne n’est prise', async () => {
    expect(
      await claimDataExportTxnDao({
        organizationId: ORG,
        generationId: GEN,
        now: NOW,
        staleBefore: NOW,
      })
    ).toBe(false)
  })
})

describe('heartbeat / ready / failed / expired — toujours bornés à la génération', () => {
  it('renouvelle le bail d’une génération en cours', async () => {
    await heartbeatDataExportTxnDao({
      organizationId: ORG,
      generationId: GEN,
      now: NOW,
    })

    const [{sql, params}] = sent
    expect(sql).toContain('set "heartbeat_at" = $1')
    expect(sql).toContain('"data_export"."generation_id" = $')
    expect(params).toEqual(expect.arrayContaining([ORG, GEN, 'running']))
  })

  it('passe à prête avec taille et échéance', async () => {
    responses.current = [[[GEN]]]

    expect(
      await markDataExportReadyTxnDao({
        organizationId: ORG,
        generationId: GEN,
        readyAt: NOW,
        expiresAt: new Date('2026-12-16T08:00:00.000Z'),
        byteSize: 1234,
      })
    ).toBe(true)

    const [{sql, params}] = sent
    expect(sql).toContain('"ready_at" = $')
    expect(sql).toContain('"expires_at" = $')
    expect(sql).toContain('"byte_size" = $')
    expect(params).toEqual(
      expect.arrayContaining(['ready', 1234, ORG, GEN, 'running'])
    )
  })

  it('passe en échec une génération demandée ou en cours', async () => {
    await markDataExportFailedTxnDao({
      organizationId: ORG,
      generationId: GEN,
      failedAt: NOW,
    })

    const [{sql, params}] = sent
    expect(sql).toContain('"failed_at" = $')
    expect(sql).toContain('"data_export"."status" in (')
    expect(params).toEqual(
      expect.arrayContaining(['failed', ORG, GEN, 'requested', 'running'])
    )
  })

  it('passe à expirée une génération prête', async () => {
    responses.current = [[[GEN]]]

    expect(
      await markDataExportExpiredTxnDao({
        organizationId: ORG,
        generationId: GEN,
      })
    ).toBe(true)

    const [{sql, params}] = sent
    expect(params).toEqual(
      expect.arrayContaining(['expired', ORG, GEN, 'ready'])
    )
    expect(sql).toContain('returning')
  })
})
