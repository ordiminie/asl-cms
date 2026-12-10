import {and, desc, eq, inArray, isNull, lt, ne, or, sql} from 'drizzle-orm'

import {
  memberDataCopy,
  type MemberDataCopyModel,
} from '@/db/models/member-data-copy-model'
import {getDb} from '@/db/tenant-scope'

/**
 * Trace des demandes de copie des données d'un membre (s40, ADR 089), une
 * ligne par demande. Sous RLS forcée : hors `withTenant(organizationId, ...)`,
 * rien ne sort et rien ne s'écrit. Chaque transition est **conditionnelle** :
 * la trace est une preuve, une tâche périmée n'écrit plus rien.
 */

/**
 * Verrou consultatif d'un demandeur (compte en ligne, fiche au bureau), tenu
 * jusqu'à la fin de la transaction du scope : deux demandes simultanées sont
 * sérialisées.
 */
export const lockMemberDataCopyTxnDao = async (key: string): Promise<void> => {
  const lockKey = `member_data_copy:${key}`
  await getDb().execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`
  )
}

/** Qui demande : un compte en ligne, ou une fiche ouverte au bureau. */
export type MemberDataCopyRequester =
  {requesterUserId: string} | {subjectMemberProfileId: string}

const requesterOf = (requester: MemberDataCopyRequester) =>
  'requesterUserId' in requester
    ? and(
        eq(memberDataCopy.channel, 'online'),
        eq(memberDataCopy.requesterUserId, requester.requesterUserId)
      )
    : and(
        ne(memberDataCopy.channel, 'online'),
        eq(
          memberDataCopy.subjectMemberProfileId,
          requester.subjectMemberProfileId
        )
      )

export const getMemberDataCopyDao = async (
  id: string
): Promise<MemberDataCopyModel | undefined> => {
  const [row] = await getDb()
    .select()
    .from(memberDataCopy)
    .where(eq(memberDataCopy.id, id))
  return row
}

/** La copie demandée ou en cours de ce demandeur, s'il y en a une. */
export const findRunningMemberDataCopyTxnDao = async (
  requester: MemberDataCopyRequester
): Promise<MemberDataCopyModel | undefined> => {
  const [row] = await getDb()
    .select()
    .from(memberDataCopy)
    .where(
      and(
        requesterOf(requester),
        inArray(memberDataCopy.status, ['requested', 'running'])
      )
    )
    .limit(1)
  return row
}

/** Les copies prêtes de ce demandeur : celles qu'une nouvelle demande remplace. */
export const listReadyMemberDataCopyIdsTxnDao = async (
  requester: MemberDataCopyRequester
): Promise<string[]> => {
  const rows = await getDb()
    .select({id: memberDataCopy.id})
    .from(memberDataCopy)
    .where(and(requesterOf(requester), eq(memberDataCopy.status, 'ready')))
  return rows.map((row) => row.id)
}

export type InsertMemberDataCopyInput = {
  id: string
  organizationId: string
  channel: MemberDataCopyModel['channel']
  subjectMemberProfileId: string | null
  memberProfileIds: string[]
  requesterUserId: string | null
  receivedOn: string
  requestedAt: Date
}

/** Écrit une nouvelle demande, `requested`. */
export const insertMemberDataCopyTxnDao = async (
  input: InsertMemberDataCopyInput
): Promise<MemberDataCopyModel> => {
  const [row] = await getDb()
    .insert(memberDataCopy)
    .values({...input, status: 'requested'})
    .returning()
  return row
}

/** Relance (choix 4) : la même ligne en échec repasse à `requested`. */
export const retryMemberDataCopyTxnDao = async (
  id: string
): Promise<boolean> => {
  const rows = await getDb()
    .update(memberDataCopy)
    .set({status: 'requested', heartbeatAt: null, failedAt: null})
    .where(and(eq(memberDataCopy.id, id), eq(memberDataCopy.status, 'failed')))
    .returning({id: memberDataCopy.id})
  return rows.length > 0
}

/** Prend la copie (bail, ADR 086 §3) : demandée, ou en cours au bail périmé. */
export const claimMemberDataCopyTxnDao = async (input: {
  id: string
  now: Date
  staleBefore: Date
}): Promise<boolean> => {
  const rows = await getDb()
    .update(memberDataCopy)
    .set({status: 'running', heartbeatAt: input.now})
    .where(
      and(
        eq(memberDataCopy.id, input.id),
        or(
          eq(memberDataCopy.status, 'requested'),
          and(
            eq(memberDataCopy.status, 'running'),
            or(
              isNull(memberDataCopy.heartbeatAt),
              lt(memberDataCopy.heartbeatAt, input.staleBefore)
            )
          )
        )
      )
    )
    .returning({id: memberDataCopy.id})
  return rows.length > 0
}

/** Renouvelle le bail d'une copie en cours. */
export const heartbeatMemberDataCopyTxnDao = async (input: {
  id: string
  now: Date
}): Promise<void> => {
  await getDb()
    .update(memberDataCopy)
    .set({heartbeatAt: input.now})
    .where(
      and(eq(memberDataCopy.id, input.id), eq(memberDataCopy.status, 'running'))
    )
}

/** Passe une copie en cours à `ready`, avec sa taille et son échéance. */
export const markMemberDataCopyReadyTxnDao = async (input: {
  id: string
  readyAt: Date
  expiresAt: Date
  byteSize: number
}): Promise<boolean> => {
  const rows = await getDb()
    .update(memberDataCopy)
    .set({
      status: 'ready',
      readyAt: input.readyAt,
      expiresAt: input.expiresAt,
      byteSize: input.byteSize,
    })
    .where(
      and(eq(memberDataCopy.id, input.id), eq(memberDataCopy.status, 'running'))
    )
    .returning({id: memberDataCopy.id})
  return rows.length > 0
}

/** Passe une copie demandée ou en cours à `failed`. */
export const markMemberDataCopyFailedTxnDao = async (input: {
  id: string
  failedAt: Date
}): Promise<void> => {
  await getDb()
    .update(memberDataCopy)
    .set({status: 'failed', failedAt: input.failedAt})
    .where(
      and(
        eq(memberDataCopy.id, input.id),
        inArray(memberDataCopy.status, ['requested', 'running'])
      )
    )
}

/** Passe une copie prête à `expired` (purge, remplacement) ; la ligne reste. */
export const markMemberDataCopyExpiredTxnDao = async (
  id: string
): Promise<boolean> => {
  const rows = await getDb()
    .update(memberDataCopy)
    .set({status: 'expired'})
    .where(and(eq(memberDataCopy.id, id), eq(memberDataCopy.status, 'ready')))
    .returning({id: memberDataCopy.id})
  return rows.length > 0
}

/**
 * Livraison en ligne (choix 5) : posée au premier téléchargement réussi par
 * le demandeur, une seule fois ; les suivants ne changent rien.
 */
export const markDownloadedMemberDataCopyDao = async (input: {
  id: string
  requesterUserId: string
  deliveredOn: string
  recordedAt: Date
}): Promise<boolean> => {
  const rows = await getDb()
    .update(memberDataCopy)
    .set({
      deliveredOn: input.deliveredOn,
      deliveryMode: 'download',
      deliveredRecordedAt: input.recordedAt,
      deliveredByUserId: input.requesterUserId,
    })
    .where(
      and(
        eq(memberDataCopy.id, input.id),
        eq(memberDataCopy.channel, 'online'),
        eq(memberDataCopy.requesterUserId, input.requesterUserId),
        isNull(memberDataCopy.deliveredOn)
      )
    )
    .returning({id: memberDataCopy.id})
  return rows.length > 0
}

/**
 * Remise par le bureau (choix 6) : une seule fois, sur une copie du bureau
 * prête ou expirée. Faux : déjà remise, ou pas dans cet état.
 */
export const recordMemberDataCopyDeliveryDao = async (input: {
  id: string
  deliveredOn: string
  mode: 'mail' | 'in_person'
  recordedAt: Date
  byUserId: string | null
}): Promise<boolean> => {
  const rows = await getDb()
    .update(memberDataCopy)
    .set({
      deliveredOn: input.deliveredOn,
      deliveryMode: input.mode,
      deliveredRecordedAt: input.recordedAt,
      deliveredByUserId: input.byUserId,
    })
    .where(
      and(
        eq(memberDataCopy.id, input.id),
        ne(memberDataCopy.channel, 'online'),
        inArray(memberDataCopy.status, ['ready', 'expired']),
        isNull(memberDataCopy.deliveredOn)
      )
    )
    .returning({id: memberDataCopy.id})
  return rows.length > 0
}

/** La dernière copie en ligne demandée par ce compte. */
export const getLatestOnlineCopyOfRequesterDao = async (
  userId: string
): Promise<MemberDataCopyModel | undefined> => {
  const [row] = await getDb()
    .select()
    .from(memberDataCopy)
    .where(requesterOf({requesterUserId: userId}))
    .orderBy(desc(memberDataCopy.requestedAt))
    .limit(1)
  return row
}

/** La dernière copie produite par le bureau pour cette fiche. */
export const getLatestBureauCopyOfProfileDao = async (
  memberProfileId: string
): Promise<MemberDataCopyModel | undefined> => {
  const [row] = await getDb()
    .select()
    .from(memberDataCopy)
    .where(requesterOf({subjectMemberProfileId: memberProfileId}))
    .orderBy(desc(memberDataCopy.requestedAt))
    .limit(1)
  return row
}

/**
 * L'historique d'une fiche (choix 15) : toutes les copies qui la couvrent,
 * du bureau **et** en ligne, plus récentes d'abord, par page.
 */
export const listMemberDataCopiesOfProfileDao = async (
  memberProfileId: string,
  page: {limit: number; offset: number}
): Promise<{rows: MemberDataCopyModel[]; total: number}> => {
  const covers = sql`${memberDataCopy.memberProfileIds} @> array[${memberProfileId}]::uuid[]`
  const rows = await getDb()
    .select()
    .from(memberDataCopy)
    .where(covers)
    .orderBy(desc(memberDataCopy.requestedAt), desc(memberDataCopy.id))
    .limit(page.limit)
    .offset(page.offset)
  const [count] = await getDb()
    .select({total: sql<number>`count(*)::int`})
    .from(memberDataCopy)
    .where(covers)
  return {rows, total: Number(count?.total ?? 0)}
}
