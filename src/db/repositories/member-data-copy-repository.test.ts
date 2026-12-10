import {drizzle} from 'drizzle-orm/pg-proxy'
import {beforeEach, describe, expect, it, vi} from 'vitest'

/**
 * Trace des copies de membre (s40, ADR 089). Un client Drizzle `pg-proxy`
 * rend chaque requête telle qu'elle partirait vers Postgres : on vérifie que
 * chaque transition est **conditionnelle** (la trace est une preuve). La RLS
 * se prouve en e2e.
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
  claimMemberDataCopyTxnDao,
  findRunningMemberDataCopyTxnDao,
  getLatestBureauCopyOfProfileDao,
  getLatestOnlineCopyOfRequesterDao,
  insertMemberDataCopyTxnDao,
  listMemberDataCopiesOfProfileDao,
  listReadyMemberDataCopyIdsTxnDao,
  lockMemberDataCopyTxnDao,
  markDownloadedMemberDataCopyDao,
  markMemberDataCopyExpiredTxnDao,
  markMemberDataCopyFailedTxnDao,
  markMemberDataCopyReadyTxnDao,
  recordMemberDataCopyDeliveryDao,
  retryMemberDataCopyTxnDao,
} from './member-data-copy-repository'

const ORG = '11111111-1111-4111-8111-111111111111'
const COPY = '22222222-2222-4222-8222-222222222222'
const USER = '33333333-3333-4333-8333-333333333333'
const PROFILE = '44444444-4444-4444-8444-444444444444'
const NOW = new Date('2026-12-10T08:00:00.000Z')

beforeEach(() => {
  sent.length = 0
  responses.current = []
})

describe('lockMemberDataCopyTxnDao — une copie en préparation à la fois', () => {
  it('pose un verrou consultatif transactionnel sur la clé du demandeur', async () => {
    await lockMemberDataCopyTxnDao(`online:${USER}`)

    expect(sent[0].sql).toContain('pg_advisory_xact_lock')
    expect(sent[0].params).toEqual([`member_data_copy:online:${USER}`])
  })
})

describe('findRunningMemberDataCopyTxnDao — préparation en cours', () => {
  it('en ligne : par compte demandeur, demandée ou en cours', async () => {
    await findRunningMemberDataCopyTxnDao({requesterUserId: USER})

    const [{sql, params}] = sent
    expect(sql).toContain('"channel" = $')
    expect(sql).toContain('"requester_user_id" = $')
    expect(sql).toContain('"status" in ($')
    expect(params).toEqual(
      expect.arrayContaining(['online', USER, 'requested', 'running'])
    )
  })

  it('au bureau : par fiche ouverte', async () => {
    await findRunningMemberDataCopyTxnDao({subjectMemberProfileId: PROFILE})

    expect(sent[0].sql).toContain('"subject_member_profile_id" = $')
    expect(sent[0].sql).toContain('"channel" <> $')
  })
})

describe('insertMemberDataCopyTxnDao — une ligne par demande', () => {
  it('insère la demande avec son instantané de fiches', async () => {
    await insertMemberDataCopyTxnDao({
      id: COPY,
      organizationId: ORG,
      channel: 'mail',
      subjectMemberProfileId: PROFILE,
      memberProfileIds: [PROFILE],
      requesterUserId: USER,
      receivedOn: '2026-12-08',
      requestedAt: NOW,
    })

    const [{sql, params}] = sent
    expect(sql).toContain('insert into "member_data_copy"')
    expect(params).toEqual(
      expect.arrayContaining([
        COPY,
        ORG,
        'mail',
        PROFILE,
        '2026-12-08',
        'requested',
      ])
    )
  })
})

describe('transitions — toujours conditionnelles', () => {
  it('relance : seulement une copie en échec, même ligne', async () => {
    responses.current = [[[COPY]]]
    expect(await retryMemberDataCopyTxnDao(COPY)).toBe(true)
    expect(sent[0].sql).toContain('"status" = $')
    expect(sent[0].params).toEqual(
      expect.arrayContaining(['requested', 'failed'])
    )
  })

  it('prise du bail : demandée, ou en cours au bail périmé', async () => {
    responses.current = [[]]
    expect(
      await claimMemberDataCopyTxnDao({
        id: COPY,
        now: NOW,
        staleBefore: new Date(NOW.getTime() - 120_000),
      })
    ).toBe(false)
    expect(sent[0].sql).toContain('"heartbeat_at" is null')
    expect(sent[0].sql).toContain('"heartbeat_at" < $')
  })

  it('prête, échec, expirée : bornées à l’état précédent', async () => {
    responses.current = [[[COPY]], [], [[COPY]]]
    expect(
      await markMemberDataCopyReadyTxnDao({
        id: COPY,
        readyAt: NOW,
        expiresAt: NOW,
        byteSize: 10,
      })
    ).toBe(true)
    await markMemberDataCopyFailedTxnDao({id: COPY, failedAt: NOW})
    expect(await markMemberDataCopyExpiredTxnDao(COPY)).toBe(true)

    expect(sent[0].params).toEqual(expect.arrayContaining(['ready', 'running']))
    expect(sent[1].params).toEqual(
      expect.arrayContaining(['failed', 'requested', 'running'])
    )
    expect(sent[2].params).toEqual(expect.arrayContaining(['expired', 'ready']))
  })

  it('premier téléchargement : une seule fois, en ligne, par le demandeur', async () => {
    responses.current = [[]]
    expect(
      await markDownloadedMemberDataCopyDao({
        id: COPY,
        requesterUserId: USER,
        deliveredOn: '2026-12-10',
        recordedAt: NOW,
      })
    ).toBe(false)
    const [{sql, params}] = sent
    expect(sql).toContain('"delivered_on" is null')
    expect(params).toEqual(
      expect.arrayContaining(['download', 'online', USER, '2026-12-10'])
    )
  })

  it('remise par le bureau : une seule fois, copie du bureau prête ou expirée', async () => {
    responses.current = [[[COPY]]]
    expect(
      await recordMemberDataCopyDeliveryDao({
        id: COPY,
        deliveredOn: '2026-12-10',
        mode: 'in_person',
        recordedAt: NOW,
        byUserId: USER,
      })
    ).toBe(true)
    const [{sql, params}] = sent
    expect(sql).toContain('"delivered_on" is null')
    expect(sql).toContain('"channel" <> $')
    expect(params).toEqual(
      expect.arrayContaining(['in_person', 'online', 'ready', 'expired'])
    )
  })
})

describe('lectures', () => {
  it('les copies prêtes à remplacer, par demandeur ou par fiche', async () => {
    responses.current = [[[COPY]]]
    expect(
      await listReadyMemberDataCopyIdsTxnDao({requesterUserId: USER})
    ).toEqual([COPY])
    expect(sent[0].params).toEqual(expect.arrayContaining(['ready', 'online']))
  })

  it('la dernière copie en ligne d’un compte, la dernière copie du bureau d’une fiche', async () => {
    await getLatestOnlineCopyOfRequesterDao(USER)
    await getLatestBureauCopyOfProfileDao(PROFILE)

    expect(sent[0].sql).toContain(
      'order by "member_data_copy"."requested_at" desc'
    )
    expect(sent[0].sql).toContain('limit $')
    expect(sent[1].sql).toContain('"subject_member_profile_id" = $')
  })

  it('l’historique d’une fiche : toutes les copies qui la couvrent, paginé', async () => {
    responses.current = [[], [[3]]]
    expect(
      await listMemberDataCopiesOfProfileDao(PROFILE, {limit: 25, offset: 25})
    ).toEqual({rows: [], total: 3})
    expect(sent[0].sql).toContain('"member_profile_ids" @> ')
    expect(sent[0].sql).toContain('offset $')
  })
})
