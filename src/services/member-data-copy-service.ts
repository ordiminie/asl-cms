import 'server-only'

import {randomUUID} from 'node:crypto'
import type {Readable} from 'node:stream'

import {
  claimMemberDataCopyTxnDao,
  findRunningMemberDataCopyTxnDao,
  getLatestBureauCopyOfProfileDao,
  getLatestOnlineCopyOfRequesterDao,
  getMemberDataCopyDao,
  heartbeatMemberDataCopyTxnDao,
  insertMemberDataCopyTxnDao,
  listMemberDataCopiesOfProfileDao,
  listReadyMemberDataCopyIdsTxnDao,
  lockMemberDataCopyTxnDao,
  markDownloadedMemberDataCopyDao,
  markMemberDataCopyExpiredTxnDao,
  markMemberDataCopyFailedTxnDao,
  markMemberDataCopyReadyTxnDao,
  type MemberDataCopyRequester,
  recordMemberDataCopyDeliveryDao,
  retryMemberDataCopyTxnDao,
} from '@/db/repositories/member-data-copy-repository'
import {
  listCopyOwnershipPeriodsDao,
  listHolderProfilesOfAccountDao,
} from '@/db/repositories/member-data-copy-source-repository'
import {
  getHolderAccountUserIdDao,
  getMemberProfileByIdDao,
} from '@/db/repositories/member-profile-repository'
import {getOrganizationByIdDao} from '@/db/repositories/organization-repository'
import {enqueueScheduledJobTxnDao} from '@/db/repositories/scheduled-job-repository'
import {getUserByIdDao} from '@/db/repositories/user-repository'
import {withTenant} from '@/db/tenant-scope'
import {associationOriginOf} from '@/lib/better-auth/association-origin'
import {
  deleteMemberDataCopyArchive,
  openMemberDataCopyArchive,
} from '@/lib/data-export/archive-storage'
import {pngLogoUrlOf} from '@/lib/emails/logo-url'
import {PRODUCT_LOCALE} from '@/lib/helper/locale-helper'
import {logger} from '@/lib/logger'

import {getAssociationSettingsService} from './association-settings-service'
import {getActingContext, getAuthUser} from './authentication/auth-service'
import {
  canProduceMemberDataCopy,
  mayProduceMemberDataCopy,
} from './authorization/member-data-copy-authorization'
import {sendMemberDataCopyReadyEmailService} from './email-service'
import {AuthorizationError} from './errors/authorization-error'
import {MemberDataCopySubjectDeletedError} from './errors/member-data-copy-errors'
import {NotFoundError} from './errors/not-found-error'
import {UnauthenticatedError} from './errors/unauthenticated-error'
import {ValidationParsedZodError} from './errors/validation-error'
import {
  buildMemberDataCopyArchiveService,
  type MemberCopyBuildScope,
} from './member-data-copy-build-service'
import {
  getMyAccessibleProfiles,
  readProfileAccess,
} from './member-profile-access-service'
import {
  bureauCopyProfilesOf,
  type CoveredProfile,
  onlineCopyProfilesOf,
} from './rules/member-data-copy-scope-rules'
import {runDueScheduledJobsService} from './scheduled-job-service'
import {
  getAccentHue,
  getDataExportRetentionDays,
} from './types/domain/association-settings-types'
import {effectiveAuthor} from './types/domain/impersonation-types'
import {
  type CoveredProfileDTO,
  MEMBER_DATA_COPY_BUILD_JOB_KIND,
  MEMBER_DATA_COPY_HEARTBEAT_MS,
  MEMBER_DATA_COPY_HISTORY_PAGE_SIZE,
  MEMBER_DATA_COPY_LEASE_MS,
  MEMBER_DATA_COPY_PURGE_JOB_KIND,
  type MemberDataCopy,
  type MemberDataCopyBureauChannel,
  type MemberDataCopyBureauDeliveryMode,
  type MemberDataCopyDTO,
  memberDataCopyFileNameOf,
  type MemberDataCopyPanelDTO,
  type MemberDataCopyStatus,
  type MyDataCopyDTO,
  type RecordMemberDataCopyDeliveryResult,
  type RequestMemberDataCopyResult,
} from './types/domain/member-data-copy-types'
import type {
  ScheduledJob,
  ScheduledJobHandlers,
  ScheduledJobOutcome,
} from './types/domain/scheduled-job-types'
import {calendarDayOf} from './types/domain/water-analysis-types'
import {
  memberDataCopyOrganizationIdSchema,
  memberDataCopyPanelServiceSchema,
  memberDataCopyProfileReferenceSchema,
  memberDataCopyReferenceSchema,
  recordMemberDataCopyDeliveryServiceSchema,
  requestMemberDataCopyServiceSchema,
} from './validation/member-data-copy-validation'

/**
 * Copie des données d'un membre (s40, ADR 088 et 089) : demande en ligne par
 * le membre, demande saisie par le bureau, état lu par les écrans, relance,
 * remise, et ouverture de l'archive pour la route de téléchargement.
 */

export type MemberDataCopyArchiveFile = {
  stream: Readable
  byteSize: number
  fileName: string
}

const ARCHIVE_NOT_FOUND = 'Copie introuvable.'
const COPY_NOT_FOUND = 'Copie introuvable.'

const parseOrThrow = <T>(
  schema: {
    safeParse: (value: unknown) => {success: boolean; data?: T; error?: unknown}
  },
  value: unknown
): T => {
  const parsed = schema.safeParse(value)
  if (!parsed.success) {
    throw new ValidationParsedZodError(
      parsed.error as ConstructorParameters<typeof ValidationParsedZodError>[0]
    )
  }
  return parsed.data as T
}

const requireSessionUserId = async (): Promise<string> => {
  const authUser = await getAuthUser()
  if (!authUser?.id) throw new AuthorizationError()
  return authUser.id
}

/**
 * L'auteur effectif d'une ecriture du bureau : le SuperAdmin pendant une
 * session a la place d'un compte (s41, ADR 090). A lire avant `withTenant` :
 * la session passe par le pool, que le scope retient.
 */
const requireEffectiveAuthorId = async (): Promise<string> => {
  const authUser = await getAuthUser()
  if (!authUser?.id) throw new AuthorizationError()
  return effectiveAuthor(authUser, (await getActingContext())?.impersonator)
    .authorUserId
}

const requireProduceRight = async (organizationId: string): Promise<void> => {
  if (!(await canProduceMemberDataCopy(organizationId))) {
    throw new AuthorizationError()
  }
}

/** Une copie prête dont l'échéance est passée est expirée, purgée ou non. */
const effectiveStatusOf = (
  row: MemberDataCopy,
  now: Date
): MemberDataCopyStatus =>
  row.status === 'ready' && row.expiresAt && row.expiresAt <= now
    ? 'expired'
    : row.status

const isInProgress = (row: {status: MemberDataCopyStatus}) =>
  row.status === 'requested' || row.status === 'running'

type NameLookup = (userId: string | null) => Promise<string | null>

/** Les noms des demandeurs, lus une fois par compte. */
const nameLookup = (): NameLookup => {
  const names = new Map<string, Promise<string | null>>()
  return (userId) => {
    if (!userId) return Promise.resolve(null)
    if (!names.has(userId)) {
      names.set(
        userId,
        getUserByIdDao(userId).then((user) => user?.name ?? null)
      )
    }
    return names.get(userId) as Promise<string | null>
  }
}

const toDTO = async (
  row: MemberDataCopy,
  nameOf: NameLookup,
  now: Date
): Promise<MemberDataCopyDTO> => ({
  id: row.id,
  channel: row.channel,
  status: effectiveStatusOf(row, now),
  receivedOn: row.receivedOn,
  requestedAt: row.requestedAt,
  requestedByName: await nameOf(row.requesterUserId),
  readyAt: row.readyAt,
  failedAt: row.failedAt,
  expiresAt: row.expiresAt,
  byteSize: row.byteSize,
  deliveredOn: row.deliveredOn,
  deliveryMode: row.deliveryMode,
})

/** Les numéros de parcelle d'une fiche : ses périodes ouvertes, sinon la dernière vendue. */
const parcelNumbersOf = (
  periods: readonly {
    memberProfileId: string
    number: string
    endsOn: string | null
  }[],
  memberProfileId: string,
  soldOn: string | null
): string[] => {
  const own = periods.filter(
    (period) => period.memberProfileId === memberProfileId
  )
  const open = own.filter((period) => period.endsOn === null)
  const shown = open.length > 0 ? open : own.filter((p) => p.endsOn === soldOn)
  return [...new Set(shown.map((period) => period.number))].sort()
}

const coveredProfilesOf = async (
  organizationId: string,
  profiles: readonly {id: string; name: string; soldOn: string | null}[]
): Promise<CoveredProfileDTO[]> => {
  const periods = await withTenant(organizationId, () =>
    listCopyOwnershipPeriodsDao(profiles.map((profile) => profile.id))
  )
  return profiles.map((profile) => ({
    id: profile.id,
    name: profile.name,
    soldOn: profile.soldOn,
    parcelNumbers: parcelNumbersOf(periods, profile.id, profile.soldOn),
  }))
}

type OnlineCoverage = {
  covered: CoveredProfile[]
  names: Map<string, string>
  additionalOn: string[]
}

/**
 * Les fiches de la copie en ligne d'un compte (D3) : servies par l'espace
 * (`getMyAccessibleProfiles`) **et** dont le compte est titulaire. Sans
 * aucune fiche servie, le compte n'a pas d'espace membre : refus.
 */
const readOnlineCoverage = async (
  organizationId: string,
  userId: string
): Promise<OnlineCoverage> => {
  const accessible = await getMyAccessibleProfiles(organizationId, userId)
  if (accessible.length === 0) throw new AuthorizationError()
  const holders = new Set(
    (
      await withTenant(organizationId, () =>
        listHolderProfilesOfAccountDao(organizationId, userId)
      )
    ).map((profile) => profile.id)
  )
  return {
    covered: onlineCopyProfilesOf(
      accessible.map((profile) => ({
        id: profile.id,
        isHolder: holders.has(profile.id),
        access: profile.access,
      }))
    ),
    names: new Map(accessible.map((profile) => [profile.id, profile.name])),
    additionalOn: accessible
      .filter((profile) => !holders.has(profile.id))
      .map((profile) => profile.name),
  }
}

type BureauCoverage = {
  covered: CoveredProfile[]
  holderUserId: string | null
  holderProfiles: {id: string; name: string}[]
}

/** Les fiches de la copie du bureau (D4) : la fiche et celles du même titulaire. */
const readBureauCoverage = async (
  organizationId: string,
  memberProfileId: string
): Promise<BureauCoverage> => {
  const profile = await withTenant(organizationId, () =>
    getMemberProfileByIdDao(memberProfileId)
  )
  if (!profile) throw new NotFoundError(COPY_NOT_FOUND)
  const holderUserId = await withTenant(organizationId, () =>
    getHolderAccountUserIdDao(memberProfileId)
  )
  const holderProfiles = holderUserId
    ? await withTenant(organizationId, () =>
        listHolderProfilesOfAccountDao(organizationId, holderUserId)
      )
    : []
  return {
    covered: bureauCopyProfilesOf({
      subjectProfileId: memberProfileId,
      holderProfileIds: holderProfiles.map((entry) => entry.id),
    }),
    holderUserId,
    holderProfiles,
  }
}

type NewCopy = {
  organizationId: string
  requester: MemberDataCopyRequester
  lockKey: string
  channel: MemberDataCopy['channel']
  subjectMemberProfileId: string | null
  memberProfileIds: string[]
  requesterUserId: string
  receivedOn: string
  now: Date
}

type RequestInTenant =
  {status: 'requested'; replaced: string[]} | {status: 'already_running'}

/**
 * Un seul `withTenant` (choix 2 et 3) : verrou du demandeur, refus d'une
 * préparation en cours, copies prêtes remplacées passées à `expired`,
 * nouvelle ligne, tâche enfilée.
 */
const recordRequest = (copy: NewCopy, copyId: string) =>
  withTenant(copy.organizationId, async (): Promise<RequestInTenant> => {
    await lockMemberDataCopyTxnDao(copy.lockKey)
    if (await findRunningMemberDataCopyTxnDao(copy.requester)) {
      return {status: 'already_running'}
    }
    const replaced = await listReadyMemberDataCopyIdsTxnDao(copy.requester)
    for (const id of replaced) await markMemberDataCopyExpiredTxnDao(id)
    await insertMemberDataCopyTxnDao({
      id: copyId,
      organizationId: copy.organizationId,
      channel: copy.channel,
      subjectMemberProfileId: copy.subjectMemberProfileId,
      memberProfileIds: copy.memberProfileIds,
      requesterUserId: copy.requesterUserId,
      receivedOn: copy.receivedOn,
      requestedAt: copy.now,
    })
    await enqueueScheduledJobTxnDao({
      organizationId: copy.organizationId,
      kind: MEMBER_DATA_COPY_BUILD_JOB_KIND,
      idempotencyKey: copyId,
      runAfter: copy.now,
      payload: {copyId},
    })
    return {status: 'requested', replaced}
  })

/** Efface les archives remplacées, après validation ; un échec est journalisé. */
const deleteReplacedArchives = async (
  organizationId: string,
  replaced: readonly string[]
): Promise<void> => {
  for (const id of replaced) {
    try {
      await deleteMemberDataCopyArchive(organizationId, id)
    } catch (error) {
      logger.error(
        '[MEMBER-DATA-COPY] Effacement de la copie remplacée échoué',
        {
          organizationId,
          error: (error as Error).message,
        }
      )
    }
  }
}

const startCopy = async (
  copy: NewCopy
): Promise<RequestMemberDataCopyResult> => {
  const outcome = await recordRequest(copy, randomUUID())
  if (outcome.status === 'already_running') return outcome
  await deleteReplacedArchives(copy.organizationId, outcome.replaced)
  return {
    status: 'requested',
    run: () => runImmediateMemberDataCopyPass(copy.organizationId),
  }
}

const DAY_MS = 24 * 60 * 60 * 1000
const MEMBER_SCREEN_PATH = '/dashboard'
const BUREAU_PROFILE_PATH = '/bureau/proprietaires'

type CopyRef = {organizationId: string; copyId: string}

type Claim =
  | {status: 'claimed'; row: MemberDataCopy}
  | {status: 'stale'}
  | {status: 'busy'}

/**
 * Prend la copie de la tâche (patron ADR 086 §3) : une copie terminée ou
 * absente est `stale` ; un bail actif d'un autre processus est `busy`.
 */
const claimCopy = (ref: CopyRef, now: Date): Promise<Claim> =>
  withTenant(ref.organizationId, async (): Promise<Claim> => {
    const current = await getMemberDataCopyDao(ref.copyId)
    if (!current || !isInProgress(current)) return {status: 'stale'}
    const claimed = await claimMemberDataCopyTxnDao({
      id: ref.copyId,
      now,
      staleBefore: new Date(now.getTime() - MEMBER_DATA_COPY_LEASE_MS),
    })
    return claimed ? {status: 'claimed', row: current} : {status: 'busy'}
  })

/** Le battement du bail, au plus toutes les 30 secondes, dans son scope. */
const leaseHeartbeat = (ref: CopyRef, startedAt: Date) => {
  let lastBeat = startedAt.getTime()
  return async (): Promise<void> => {
    const now = new Date()
    if (now.getTime() - lastBeat < MEMBER_DATA_COPY_HEARTBEAT_MS) return
    lastBeat = now.getTime()
    await withTenant(ref.organizationId, () =>
      heartbeatMemberDataCopyTxnDao({id: ref.copyId, now})
    )
  }
}

/** La coupure d'une fiche en ligne, relue à la génération (A3). */
const cutoffOf = async (
  organizationId: string,
  memberProfileId: string,
  now: Date
): Promise<string | null> => {
  const access = await readProfileAccess(organizationId, memberProfileId, now)
  return access.status === 'grace' || access.status === 'closed'
    ? access.soldOn
    : null
}

/**
 * Ce que la génération couvre, relu depuis la trace : les fiches de
 * l'instantané encore présentes, leur coupure en ligne, et les comptes —
 * le demandeur en ligne, les comptes titulaires au bureau.
 */
const buildScopeOf = async (
  row: MemberDataCopy,
  now: Date
): Promise<MemberCopyBuildScope> => {
  const {organizationId} = row
  const online = row.channel === 'online'
  const profiles: MemberCopyBuildScope['profiles'][number][] = []
  const holders: string[] = []
  for (const id of row.memberProfileIds) {
    const profile = await withTenant(organizationId, () =>
      getMemberProfileByIdDao(id)
    )
    if (!profile) continue
    profiles.push({
      id,
      name: profile.name,
      cutoffDay: online ? await cutoffOf(organizationId, id, now) : null,
    })
    if (!online) {
      const holder = await withTenant(organizationId, () =>
        getHolderAccountUserIdDao(id)
      )
      if (holder) holders.push(holder)
    }
  }
  const accessible =
    online && row.requesterUserId
      ? await getMyAccessibleProfiles(organizationId, row.requesterUserId)
      : []
  return {
    channel: row.channel,
    profiles,
    accountUserIds: online
      ? row.requesterUserId
        ? [row.requesterUserId]
        : []
      : [...new Set(holders)],
    additionalOnOtherProfiles: accessible.some(
      (profile) => !row.memberProfileIds.includes(profile.id)
    ),
  }
}

/** Prête : échéance figée, purge enfilée à l'échéance, dans un seul scope. */
const markReady = async (
  ref: CopyRef,
  byteSize: number
): Promise<{expiresAt: Date} | null> => {
  const settings = await getAssociationSettingsService(ref.organizationId)
  const readyAt = new Date()
  const expiresAt = new Date(
    readyAt.getTime() + getDataExportRetentionDays(settings) * DAY_MS
  )
  const marked = await withTenant(ref.organizationId, async () => {
    const done = await markMemberDataCopyReadyTxnDao({
      id: ref.copyId,
      readyAt,
      expiresAt,
      byteSize,
    })
    if (done) {
      await enqueueScheduledJobTxnDao({
        organizationId: ref.organizationId,
        kind: MEMBER_DATA_COPY_PURGE_JOB_KIND,
        idempotencyKey: ref.copyId,
        runAfter: expiresAt,
        payload: {copyId: ref.copyId},
      })
    }
    return done
  })
  return marked ? {expiresAt} : null
}

/**
 * L'email « copie prête » au demandeur seul (D7) : le membre en ligne, le
 * membre du bureau pour une copie du bureau. Lien vers l'écran, jamais vers
 * le fichier. Un échec est journalisé, la copie reste prête.
 */
const notifyRequester = async (
  row: MemberDataCopy,
  scope: MemberCopyBuildScope,
  expiresAt: Date
): Promise<void> => {
  try {
    const [requester, organization, settings] = await Promise.all([
      row.requesterUserId ? getUserByIdDao(row.requesterUserId) : undefined,
      getOrganizationByIdDao(row.organizationId),
      getAssociationSettingsService(row.organizationId),
    ])
    const origin = associationOriginOf(organization?.domain)
    if (!requester?.email || !organization || !origin) {
      throw new Error('Demandeur ou domaine de l’association absent')
    }
    const logoUrl = pngLogoUrlOf(organization.identityLogoKey, origin)
    const online = row.channel === 'online'
    await sendMemberDataCopyReadyEmailService({
      organizationId: row.organizationId,
      copyId: row.id,
      audience: online ? 'member' : 'bureau',
      to: requester.email,
      locale: PRODUCT_LOCALE,
      association: {
        name: organization.name,
        hue: getAccentHue(settings),
        ...(logoUrl ? {logoUrl} : {}),
      },
      screenUrl: online
        ? `${origin}${MEMBER_SCREEN_PATH}`
        : `${origin}${BUREAU_PROFILE_PATH}/${row.subjectMemberProfileId}`,
      expiresAt,
      receivedOn: row.receivedOn,
      channel: row.channel,
      memberName:
        scope.profiles.find((p) => p.id === row.subjectMemberProfileId)?.name ??
        null,
    })
  } catch (error) {
    logger.error('[MEMBER-DATA-COPY] Email « copie prête » non envoyé', {
      organizationId: row.organizationId,
      error: (error as Error).message,
    })
  }
}

/** Échec : partie effacée, copie en échec, aucun email ; la trace reste. */
const failCopy = async (
  ref: CopyRef,
  error: unknown
): Promise<ScheduledJobOutcome> => {
  logger.error('[MEMBER-DATA-COPY] Génération de la copie échouée', {
    organizationId: ref.organizationId,
    error: (error as Error).message,
  })
  await deleteMemberDataCopyArchive(ref.organizationId, ref.copyId)
  await withTenant(ref.organizationId, () =>
    markMemberDataCopyFailedTxnDao({id: ref.copyId, failedAt: new Date()})
  )
  return {status: 'failed'}
}

const copyOf = (job: ScheduledJob): CopyRef => ({
  organizationId: job.organizationId,
  copyId: job.payload.copyId,
})

/** `member_data_copy.build` : génère l'archive sous bail. */
const buildMemberDataCopyJob = async (
  job: ScheduledJob,
  now: Date
): Promise<ScheduledJobOutcome> => {
  const ref = copyOf(job)
  const claim = await claimCopy(ref, now)
  if (claim.status === 'stale') return {status: 'completed'}
  if (claim.status === 'busy') return {status: 'released'}

  let byteSize: number
  let scope: MemberCopyBuildScope
  try {
    scope = await buildScopeOf(claim.row, now)
    ;({byteSize} = await buildMemberDataCopyArchiveService({
      ...ref,
      scope,
      onProgress: leaseHeartbeat(ref, now),
    }))
  } catch (error) {
    return failCopy(ref, error)
  }

  const ready = await markReady(ref, byteSize)
  if (!ready) {
    await deleteMemberDataCopyArchive(ref.organizationId, ref.copyId)
    return {status: 'completed'}
  }
  await notifyRequester(claim.row, scope, ready.expiresAt)
  return {status: 'completed'}
}

/** `member_data_copy.purge` : efface l'archive échue ; la ligne de trace reste. */
const purgeMemberDataCopyJob = async (
  job: ScheduledJob,
  now: Date
): Promise<ScheduledJobOutcome> => {
  const ref = copyOf(job)
  const current = await withTenant(ref.organizationId, () =>
    getMemberDataCopyDao(ref.copyId)
  )
  const due =
    current?.status === 'ready' &&
    current.expiresAt !== null &&
    current.expiresAt <= now
  if (!due) return {status: 'completed'}

  await deleteMemberDataCopyArchive(ref.organizationId, ref.copyId)
  await withTenant(ref.organizationId, () =>
    markMemberDataCopyExpiredTxnDao(ref.copyId)
  )
  return {status: 'completed'}
}

/** Gestionnaires des tâches de la copie, composés par la façade du planificateur. */
export const memberDataCopyScheduledJobHandlers: ScheduledJobHandlers = {
  [MEMBER_DATA_COPY_BUILD_JOB_KIND]: buildMemberDataCopyJob,
  [MEMBER_DATA_COPY_PURGE_JOB_KIND]: purgeMemberDataCopyJob,
}

/**
 * Le passage immédiat des tâches de la copie, posé dans `after()` par
 * l'action : la génération n'attend pas la minuterie.
 */
export const runImmediateMemberDataCopyPass = async (
  organizationId: string
): Promise<void> => {
  await runDueScheduledJobsService({
    handlers: memberDataCopyScheduledJobHandlers,
    now: new Date(),
    organizationId,
  })
}

/**
 * Demande en ligne par le membre connecté (critère 1). Aucun droit de la
 * matrice : il suffit que l'espace serve au moins une fiche du compte (D5).
 * Une préparation en cours est un résultat, pas une erreur.
 */
export const requestMyDataCopyService = async (
  organizationId: string
): Promise<RequestMemberDataCopyResult> => {
  const orgId = parseOrThrow<string>(
    memberDataCopyOrganizationIdSchema,
    organizationId
  )
  const userId = await requireSessionUserId()
  const coverage = await readOnlineCoverage(orgId, userId)
  const now = new Date()
  return startCopy({
    organizationId: orgId,
    requester: {requesterUserId: userId},
    lockKey: `online:${userId}`,
    channel: 'online',
    subjectMemberProfileId: null,
    memberProfileIds: coverage.covered.map((profile) => profile.id),
    requesterUserId: userId,
    receivedOn: calendarDayOf(now),
    now,
  })
}

/** La carte « Copie de mes données » : couverture (M1, M2) et dernière copie. */
export const getMyDataCopyStatusService = async (
  organizationId: string
): Promise<MyDataCopyDTO> => {
  const orgId = parseOrThrow<string>(
    memberDataCopyOrganizationIdSchema,
    organizationId
  )
  const userId = await requireSessionUserId()
  const coverage = await readOnlineCoverage(orgId, userId)
  const latest = await withTenant(orgId, () =>
    getLatestOnlineCopyOfRequesterDao(userId)
  )
  return {
    coverage: {
      profiles: await coveredProfilesOf(
        orgId,
        coverage.covered.map((profile) => ({
          id: profile.id,
          name: coverage.names.get(profile.id) ?? '',
          soldOn: profile.cutoffDay,
        }))
      ),
      additionalOn: coverage.additionalOn,
    },
    copy: latest ? await toDTO(latest, nameLookup(), new Date()) : null,
  }
}

/**
 * Demande saisie par le bureau (critère 6, A2) : `member.data.copy`, date de
 * réception jamais dans le futur, canal courrier ou en personne. Couvre la
 * fiche et les fiches du même compte titulaire (D4).
 */
export const requestMemberDataCopyService = async (
  organizationId: string,
  memberProfileId: string,
  input: {receivedOn: string; channel: MemberDataCopyBureauChannel}
): Promise<RequestMemberDataCopyResult> => {
  const reference = parseOrThrow<{
    organizationId: string
    memberProfileId: string
  }>(memberDataCopyProfileReferenceSchema, {organizationId, memberProfileId})
  await requireProduceRight(reference.organizationId)
  const request = parseOrThrow<{
    receivedOn: string
    channel: MemberDataCopyBureauChannel
  }>(requestMemberDataCopyServiceSchema, input)
  const userId = await requireEffectiveAuthorId()
  const coverage = await readBureauCoverage(
    reference.organizationId,
    reference.memberProfileId
  )
  return startCopy({
    organizationId: reference.organizationId,
    requester: {subjectMemberProfileId: reference.memberProfileId},
    lockKey: `profile:${reference.memberProfileId}`,
    channel: request.channel,
    subjectMemberProfileId: reference.memberProfileId,
    memberProfileIds: coverage.covered.map((profile) => profile.id),
    requesterUserId: userId,
    receivedOn: request.receivedOn,
    now: new Date(),
  })
}

/** La carte « Copie des données » de la fiche : couverture, état, historique. */
export const getMemberDataCopyPanelService = async (
  organizationId: string,
  memberProfileId: string,
  page: number
): Promise<MemberDataCopyPanelDTO> => {
  const reference = parseOrThrow<{
    organizationId: string
    memberProfileId: string
    page: number
  }>(memberDataCopyPanelServiceSchema, {organizationId, memberProfileId, page})
  const orgId = reference.organizationId
  await requireProduceRight(orgId)
  const coverage = await readBureauCoverage(orgId, reference.memberProfileId)
  const nameOf = nameLookup()
  const now = new Date()
  const [current, history] = await withTenant(orgId, () =>
    Promise.all([
      getLatestBureauCopyOfProfileDao(reference.memberProfileId),
      listMemberDataCopiesOfProfileDao(reference.memberProfileId, {
        limit: MEMBER_DATA_COPY_HISTORY_PAGE_SIZE,
        offset: (reference.page - 1) * MEMBER_DATA_COPY_HISTORY_PAGE_SIZE,
      }),
    ])
  )
  const otherProfiles = coverage.holderProfiles.filter(
    (profile) => profile.id !== reference.memberProfileId
  )
  return {
    coverage: {
      hasHolderAccount: coverage.holderUserId !== null,
      otherProfiles: await coveredProfilesOf(
        orgId,
        otherProfiles.map((profile) => ({...profile, soldOn: null}))
      ),
    },
    current: current ? await toDTO(current, nameOf, now) : null,
    history: {
      items: await Promise.all(
        history.rows.map((row) => toDTO(row, nameOf, now))
      ),
      page: reference.page,
      pageCount: Math.max(
        1,
        Math.ceil(history.total / MEMBER_DATA_COPY_HISTORY_PAGE_SIZE)
      ),
    },
  }
}

const readCopy = async (
  organizationId: string,
  copyId: string
): Promise<MemberDataCopy> => {
  const row = await withTenant(organizationId, () =>
    getMemberDataCopyDao(copyId)
  )
  if (!row) throw new NotFoundError(COPY_NOT_FOUND)
  return row
}

/** Le droit sur une copie : son demandeur en ligne, ou le bureau. */
const requireCopyRight = async (
  organizationId: string,
  row: MemberDataCopy,
  userId: string
): Promise<void> => {
  if (row.channel === 'online') {
    if (row.requesterUserId !== userId) throw new NotFoundError(COPY_NOT_FOUND)
    return
  }
  await requireProduceRight(organizationId)
}

/**
 * Le demandeur d'une relance : le compte en ligne, ou la fiche d'une copie du
 * bureau. Une fiche supprimée depuis (`SET NULL`) : refus explicite.
 */
const retryRequesterOf = (
  row: MemberDataCopy,
  userId: string
): MemberDataCopyRequester => {
  if (row.channel === 'online') return {requesterUserId: userId}
  if (!row.subjectMemberProfileId) {
    throw new MemberDataCopySubjectDeletedError()
  }
  return {subjectMemberProfileId: row.subjectMemberProfileId}
}

/**
 * Relance d'un échec (choix 4) : la **même ligne** repasse à `requested`,
 * même identifiant, même date de réception ; nouvelle tâche enfilée.
 */
export const retryMemberDataCopyService = async (
  organizationId: string,
  copyId: string
): Promise<RequestMemberDataCopyResult> => {
  const reference = parseOrThrow<{organizationId: string; copyId: string}>(
    memberDataCopyReferenceSchema,
    {organizationId, copyId}
  )
  const orgId = reference.organizationId
  const userId = await requireSessionUserId()
  const row = await readCopy(orgId, reference.copyId)
  await requireCopyRight(orgId, row, userId)
  if (isInProgress(row)) return {status: 'already_running'}
  if (row.status !== 'failed') throw new NotFoundError(COPY_NOT_FOUND)

  const requester = retryRequesterOf(row, userId)
  const now = new Date()
  const outcome = await withTenant(orgId, async () => {
    await lockMemberDataCopyTxnDao(
      'requesterUserId' in requester
        ? `online:${requester.requesterUserId}`
        : `profile:${requester.subjectMemberProfileId}`
    )
    if (await findRunningMemberDataCopyTxnDao(requester)) {
      return 'already_running' as const
    }
    if (!(await retryMemberDataCopyTxnDao(row.id))) {
      return 'already_running' as const
    }
    await enqueueScheduledJobTxnDao({
      organizationId: orgId,
      kind: MEMBER_DATA_COPY_BUILD_JOB_KIND,
      idempotencyKey: `${row.id}:${now.getTime()}`,
      runAfter: now,
      payload: {copyId: row.id},
    })
    return 'requested' as const
  })
  if (outcome === 'already_running') return {status: 'already_running'}
  return {status: 'requested', run: () => runImmediateMemberDataCopyPass(orgId)}
}

/**
 * Remise par le bureau (choix 6) : une seule fois, sur une copie du bureau
 * prête ou expirée ; date ni future ni avant la réception ; mode courrier ou
 * en main propre.
 */
export const recordMemberDataCopyDeliveryService = async (
  organizationId: string,
  copyId: string,
  input: {deliveredOn: string; mode: MemberDataCopyBureauDeliveryMode}
): Promise<RecordMemberDataCopyDeliveryResult> => {
  const reference = parseOrThrow<{organizationId: string; copyId: string}>(
    memberDataCopyReferenceSchema,
    {organizationId, copyId}
  )
  const orgId = reference.organizationId
  await requireProduceRight(orgId)
  const userId = await requireEffectiveAuthorId()
  const row = await readCopy(orgId, reference.copyId)
  const status = effectiveStatusOf(row, new Date())
  if (
    row.channel === 'online' ||
    (status !== 'ready' && status !== 'expired')
  ) {
    throw new NotFoundError(COPY_NOT_FOUND)
  }
  if (row.deliveredOn) return {status: 'already_delivered'}
  const delivery = parseOrThrow<{
    deliveredOn: string
    mode: MemberDataCopyBureauDeliveryMode
  }>(recordMemberDataCopyDeliveryServiceSchema(row.receivedOn), input)

  const recorded = await withTenant(orgId, () =>
    recordMemberDataCopyDeliveryDao({
      id: row.id,
      deliveredOn: delivery.deliveredOn,
      mode: delivery.mode,
      recordedAt: new Date(),
      byUserId: userId,
    })
  )
  return recorded ? {status: 'recorded'} : {status: 'already_delivered'}
}

/** Le demandeur en ligne seul, ou un compte qui porte les droits de la copie complète. */
const mayOpen = (
  authUser: NonNullable<Awaited<ReturnType<typeof getAuthUser>>>,
  organizationId: string,
  row: MemberDataCopy
): boolean =>
  row.channel === 'online'
    ? row.requesterUserId === authUser.id
    : mayProduceMemberDataCopy(authUser, organizationId)

/**
 * L'archive d'une copie, pour `GET /api/member-data-copy/[id]` (choix 7).
 * Sans session : `UnauthenticatedError` (401). Tout le reste (non UUID, autre
 * compte, copie du bureau par un membre, pas prête, expirée, absente du
 * disque) : `NotFoundError`. Le premier téléchargement d'une copie en ligne
 * par son demandeur trace la livraison (choix 5), sauf pendant une session a
 * la place d'un compte : elle prouverait une remise au membre (s41, ADR 090).
 */
export const openMemberDataCopyArchiveService = async (
  organizationId: string,
  copyId: string
): Promise<MemberDataCopyArchiveFile> => {
  const authUser = await getAuthUser()
  if (!authUser) throw new UnauthenticatedError()
  const impersonated = Boolean((await getActingContext())?.impersonator)

  const parsed = memberDataCopyReferenceSchema.safeParse({
    organizationId,
    copyId,
  })
  if (!parsed.success) throw new NotFoundError(ARCHIVE_NOT_FOUND)
  const orgId = parsed.data.organizationId
  const now = new Date()
  const row = await withTenant(orgId, () =>
    getMemberDataCopyDao(parsed.data.copyId)
  )
  if (
    !row ||
    !mayOpen(authUser, orgId, row) ||
    !row.readyAt ||
    effectiveStatusOf(row, now) !== 'ready'
  ) {
    throw new NotFoundError(ARCHIVE_NOT_FOUND)
  }

  const archive = await openMemberDataCopyArchive(orgId, row.id)
  if (!archive) throw new NotFoundError(ARCHIVE_NOT_FOUND)
  if (row.channel === 'online' && !row.deliveredOn && !impersonated) {
    await withTenant(orgId, () =>
      markDownloadedMemberDataCopyDao({
        id: row.id,
        requesterUserId: authUser.id,
        deliveredOn: calendarDayOf(now),
        recordedAt: now,
      })
    )
  }
  return {...archive, fileName: memberDataCopyFileNameOf(row.readyAt)}
}
