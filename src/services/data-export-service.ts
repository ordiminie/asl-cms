import 'server-only'

import {randomUUID} from 'node:crypto'
import type {Readable} from 'node:stream'

import {
  claimDataExportTxnDao,
  getDataExportDao,
  heartbeatDataExportTxnDao,
  lockDataExportTxnDao,
  markDataExportExpiredTxnDao,
  markDataExportFailedTxnDao,
  markDataExportReadyTxnDao,
  requestDataExportTxnDao,
} from '@/db/repositories/data-export-repository'
import {getOrganizationByIdDao} from '@/db/repositories/organization-repository'
import {enqueueScheduledJobTxnDao} from '@/db/repositories/scheduled-job-repository'
import {getUserByIdDao} from '@/db/repositories/user-repository'
import {withTenant} from '@/db/tenant-scope'
import {associationOriginOf} from '@/lib/better-auth/association-origin'
import {
  deleteDataExportArchive,
  openDataExportArchive,
} from '@/lib/data-export/archive-storage'
import {pngLogoUrlOf} from '@/lib/emails/logo-url'
import {PRODUCT_LOCALE} from '@/lib/helper/locale-helper'
import {logger} from '@/lib/logger'

import {getAssociationSettingsService} from './association-settings-service'
import {getActingContext, getAuthUser} from './authentication/auth-service'
import {canPerformAction} from './authorization/action-registry-authorization'
import {canExportAssociationData} from './authorization/data-export-authorization'
import {buildDataExportArchiveService} from './data-export-build-service'
import {sendDataExportReadyEmailService} from './email-service'
import {AuthorizationError} from './errors/authorization-error'
import {NotFoundError} from './errors/not-found-error'
import {UnauthenticatedError} from './errors/unauthenticated-error'
import {ValidationParsedZodError} from './errors/validation-error'
import {runDueScheduledJobsService} from './scheduled-job-service'
import {ActionIdConst} from './types/domain/action-registry-types'
import {
  getAccentHue,
  getDataExportRetentionDays,
} from './types/domain/association-settings-types'
import {
  DATA_EXPORT_BUILD_JOB_KIND,
  DATA_EXPORT_HEARTBEAT_MS,
  DATA_EXPORT_LEASE_MS,
  DATA_EXPORT_PURGE_JOB_KIND,
  type DataExport,
  dataExportFileNameOf,
  type DataExportStatusDTO,
} from './types/domain/data-export-types'
import {effectiveAuthor} from './types/domain/impersonation-types'
import type {
  ScheduledJob,
  ScheduledJobHandlers,
  ScheduledJobOutcome,
} from './types/domain/scheduled-job-types'
import {
  dataExportArchiveReferenceServiceSchema,
  dataExportOrganizationIdSchema,
} from './validation/data-export-validation'

/**
 * Export des données d'une association (s38, ADR 084 à 086) : demande, état
 * lu par l'écran, ouverture de l'archive pour la route de téléchargement, et
 * gestionnaires des tâches de fond.
 */

export type RequestDataExportResult =
  {status: 'requested'; run: () => Promise<void>} | {status: 'already_running'}

export type DataExportArchiveFile = {
  stream: Readable
  byteSize: number
  fileName: string
}

const ARCHIVE_NOT_FOUND = 'Archive introuvable.'

const parseOrganizationId = (organizationId: string): string => {
  const parsed = dataExportOrganizationIdSchema.safeParse(organizationId)
  if (!parsed.success) throw new ValidationParsedZodError(parsed.error)
  return parsed.data
}

const requireExportRight = async (organizationId: string): Promise<void> => {
  if (!(await canExportAssociationData(organizationId))) {
    throw new AuthorizationError()
  }
}

const isInProgress = (row: DataExport | undefined): boolean =>
  row?.status === 'requested' || row?.status === 'running'

/** Une archive prête dont l'échéance est passée est expirée, purgée ou non. */
const effectiveStatusOf = (row: DataExport, now: Date) =>
  row.status === 'ready' && row.expiresAt && row.expiresAt <= now
    ? 'expired'
    : row.status

const DAY_MS = 24 * 60 * 60 * 1000
const EXPORT_SCREEN_PATH = '/bureau/export'

type GenerationRef = {organizationId: string; generationId: string}

type Claim =
  | {status: 'claimed'; requestedByUserId: string | null}
  | {status: 'stale'}
  | {status: 'busy'}

/**
 * Prend la génération de la tâche (ADR 086 §3). Une génération remplacée ou
 * terminée est `stale` ; un bail actif d'un autre processus est `busy`. La
 * reprise après un verrou périmé du planificateur ne change rien : seul le
 * bail décide.
 */
const claimGeneration = (ref: GenerationRef, now: Date): Promise<Claim> =>
  withTenant(ref.organizationId, async (): Promise<Claim> => {
    const current = await getDataExportDao(ref.organizationId)
    if (
      !current ||
      current.generationId !== ref.generationId ||
      !isInProgress(current)
    ) {
      return {status: 'stale'}
    }
    const claimed = await claimDataExportTxnDao({
      ...ref,
      now,
      staleBefore: new Date(now.getTime() - DATA_EXPORT_LEASE_MS),
    })
    return claimed
      ? {status: 'claimed', requestedByUserId: current.requestedByUserId}
      : {status: 'busy'}
  })

/** Le battement du bail, au plus toutes les 30 secondes, dans son scope. */
const leaseHeartbeat = (ref: GenerationRef, startedAt: Date) => {
  let lastBeat = startedAt.getTime()
  return async (): Promise<void> => {
    const now = new Date()
    if (now.getTime() - lastBeat < DATA_EXPORT_HEARTBEAT_MS) return
    lastBeat = now.getTime()
    await withTenant(ref.organizationId, () =>
      heartbeatDataExportTxnDao({...ref, now})
    )
  }
}

/** Prête : échéance figée, purge enfilée à l'échéance, dans un seul scope. */
const markReady = async (
  ref: GenerationRef,
  byteSize: number
): Promise<{readyAt: Date; expiresAt: Date} | null> => {
  const settings = await getAssociationSettingsService(ref.organizationId)
  const readyAt = new Date()
  const expiresAt = new Date(
    readyAt.getTime() + getDataExportRetentionDays(settings) * DAY_MS
  )
  const marked = await withTenant(ref.organizationId, async () => {
    const done = await markDataExportReadyTxnDao({
      ...ref,
      readyAt,
      expiresAt,
      byteSize,
    })
    if (done) {
      await enqueueScheduledJobTxnDao({
        organizationId: ref.organizationId,
        kind: DATA_EXPORT_PURGE_JOB_KIND,
        idempotencyKey: ref.generationId,
        runAfter: expiresAt,
        payload: {generationId: ref.generationId},
      })
    }
    return done
  })
  return marked ? {readyAt, expiresAt} : null
}

/** L'email au demandeur seul ; un échec est journalisé, l'archive reste prête. */
const notifyRequester = async (
  ref: GenerationRef,
  requestedByUserId: string | null,
  expiresAt: Date
): Promise<void> => {
  try {
    const [requester, organization, settings] = await Promise.all([
      requestedByUserId ? getUserByIdDao(requestedByUserId) : undefined,
      getOrganizationByIdDao(ref.organizationId),
      getAssociationSettingsService(ref.organizationId),
    ])
    const origin = associationOriginOf(organization?.domain)
    if (!requester?.email || !organization || !origin) {
      throw new Error('Demandeur ou domaine de l’association absent')
    }
    const logoUrl = pngLogoUrlOf(organization.identityLogoKey, origin)
    await sendDataExportReadyEmailService({
      organizationId: ref.organizationId,
      generationId: ref.generationId,
      to: requester.email,
      locale: PRODUCT_LOCALE,
      association: {
        name: organization.name,
        hue: getAccentHue(settings),
        ...(logoUrl ? {logoUrl} : {}),
      },
      exportUrl: `${origin}${EXPORT_SCREEN_PATH}`,
      expiresAt,
    })
  } catch (error) {
    logger.error('[DATA-EXPORT] Email « archive prête » non envoyé', {
      organizationId: ref.organizationId,
      error: (error as Error).message,
    })
  }
}

/** Échec : partie effacée, génération en échec, aucun email. */
const failGeneration = async (
  ref: GenerationRef,
  error: unknown
): Promise<ScheduledJobOutcome> => {
  logger.error('[DATA-EXPORT] Génération de l’archive échouée', {
    organizationId: ref.organizationId,
    error: (error as Error).message,
  })
  await deleteDataExportArchive(ref.organizationId, ref.generationId)
  await withTenant(ref.organizationId, () =>
    markDataExportFailedTxnDao({...ref, failedAt: new Date()})
  )
  return {status: 'failed'}
}

const generationOf = (job: ScheduledJob): GenerationRef => ({
  organizationId: job.organizationId,
  generationId: job.payload.generationId,
})

/** `data_export.build` : génère l'archive sous bail (ADR 086 §3 à §5). */
const buildDataExportJob = async (
  job: ScheduledJob,
  now: Date
): Promise<ScheduledJobOutcome> => {
  const ref = generationOf(job)
  const claim = await claimGeneration(ref, now)
  if (claim.status === 'stale') return {status: 'completed'}
  if (claim.status === 'busy') return {status: 'released'}

  let byteSize: number
  try {
    ;({byteSize} = await buildDataExportArchiveService({
      ...ref,
      onProgress: leaseHeartbeat(ref, now),
    }))
  } catch (error) {
    return failGeneration(ref, error)
  }

  const ready = await markReady(ref, byteSize)
  if (!ready) {
    await deleteDataExportArchive(ref.organizationId, ref.generationId)
    return {status: 'completed'}
  }
  await notifyRequester(ref, claim.requestedByUserId, ready.expiresAt)
  return {status: 'completed'}
}

/** `data_export.purge` : efface l'archive échue de la même génération. */
const purgeDataExportJob = async (
  job: ScheduledJob,
  now: Date
): Promise<ScheduledJobOutcome> => {
  const ref = generationOf(job)
  const current = await withTenant(ref.organizationId, () =>
    getDataExportDao(ref.organizationId)
  )
  const due =
    current?.generationId === ref.generationId &&
    current.status === 'ready' &&
    current.expiresAt !== null &&
    current.expiresAt <= now
  if (!due) return {status: 'completed'}

  await deleteDataExportArchive(ref.organizationId, ref.generationId)
  await withTenant(ref.organizationId, () => markDataExportExpiredTxnDao(ref))
  return {status: 'completed'}
}

/** Gestionnaires des tâches de l'export, composés par la façade du planificateur. */
export const dataExportScheduledJobHandlers: ScheduledJobHandlers = {
  [DATA_EXPORT_BUILD_JOB_KIND]: buildDataExportJob,
  [DATA_EXPORT_PURGE_JOB_KIND]: purgeDataExportJob,
}

/**
 * Le passage immédiat des tâches de l'export de l'association, posé dans
 * `after()` par l'action : la génération n'attend pas la minuterie.
 */
export const runImmediateDataExportPass = async (
  organizationId: string
): Promise<void> => {
  await runDueScheduledJobsService({
    handlers: dataExportScheduledJobHandlers,
    now: new Date(),
    organizationId,
  })
}

type RequestInTenant =
  | {status: 'requested'; previousGenerationId: string | null}
  | {status: 'already_running'}

/**
 * Demande un export (ADR 086 §2). Ordre : `safeParse` → droit → un seul
 * `withTenant` (verrou, refus d'un export en cours, nouvelle génération,
 * tâche enfilée) → effacement de l'archive précédente après validation.
 * Un export en cours est un résultat, pas une erreur.
 */
export const requestDataExportService = async (
  organizationId: string
): Promise<RequestDataExportResult> => {
  const orgId = parseOrganizationId(organizationId)
  await requireExportRight(orgId)
  const authUser = await getAuthUser()
  const requestedByUserId = authUser
    ? effectiveAuthor(authUser, (await getActingContext())?.impersonator)
        .authorUserId
    : null
  const generationId = randomUUID()
  const now = new Date()

  const outcome = await withTenant(
    orgId,
    async (): Promise<RequestInTenant> => {
      await lockDataExportTxnDao(orgId)
      const current = await getDataExportDao(orgId)
      if (isInProgress(current)) return {status: 'already_running'}
      await requestDataExportTxnDao({
        organizationId: orgId,
        generationId,
        requestedByUserId,
        requestedAt: now,
      })
      await enqueueScheduledJobTxnDao({
        organizationId: orgId,
        kind: DATA_EXPORT_BUILD_JOB_KIND,
        idempotencyKey: generationId,
        runAfter: now,
        payload: {generationId},
      })
      return {
        status: 'requested',
        previousGenerationId: current?.generationId ?? null,
      }
    }
  )
  if (outcome.status === 'already_running') return outcome

  if (outcome.previousGenerationId) {
    try {
      await deleteDataExportArchive(orgId, outcome.previousGenerationId)
    } catch (error) {
      logger.error('[DATA-EXPORT] Effacement de l’archive précédente échoué', {
        organizationId: orgId,
        error: (error as Error).message,
      })
    }
  }
  return {status: 'requested', run: () => runImmediateDataExportPass(orgId)}
}

/** L'état de l'export lu par l'écran ; `expired` dérivé de l'échéance. */
export const getDataExportStatusService = async (
  organizationId: string
): Promise<DataExportStatusDTO> => {
  const orgId = parseOrganizationId(organizationId)
  await requireExportRight(orgId)
  const row = await withTenant(orgId, () => getDataExportDao(orgId))
  if (!row) return {status: 'none'}

  const requester = row.requestedByUserId
    ? await getUserByIdDao(row.requestedByUserId)
    : undefined
  return {
    status: effectiveStatusOf(row, new Date()),
    generationId: row.generationId,
    requestedAt: row.requestedAt,
    requestedByName: requester?.name ?? null,
    readyAt: row.readyAt,
    failedAt: row.failedAt,
    expiresAt: row.expiresAt,
    byteSize: row.byteSize,
  }
}

/**
 * L'archive d'une génération, pour `GET /api/data-export/[id]` (ADR 085 §6).
 * Sans session : `UnauthenticatedError` (401). Sans le droit :
 * `AuthorizationError`. Tout le reste (non UUID, autre génération, pas
 * prête, expirée, absente du disque) : `NotFoundError`.
 */
export const openDataExportArchiveService = async (
  organizationId: string,
  generationId: string
): Promise<DataExportArchiveFile> => {
  const authUser = await getAuthUser()
  if (!authUser) throw new UnauthenticatedError()

  const parsed = dataExportArchiveReferenceServiceSchema.safeParse({
    organizationId,
    generationId,
  })
  if (!parsed.success) throw new NotFoundError(ARCHIVE_NOT_FOUND)
  const orgId = parsed.data.organizationId
  if (!canPerformAction(authUser, orgId, ActionIdConst.DATA_EXPORT)) {
    throw new AuthorizationError()
  }

  const row = await withTenant(orgId, () => getDataExportDao(orgId))
  if (
    !row ||
    row.generationId !== parsed.data.generationId ||
    !row.readyAt ||
    effectiveStatusOf(row, new Date()) !== 'ready'
  ) {
    throw new NotFoundError(ARCHIVE_NOT_FOUND)
  }

  const archive = await openDataExportArchive(orgId, row.generationId)
  if (!archive) throw new NotFoundError(ARCHIVE_NOT_FOUND)
  return {...archive, fileName: dataExportFileNameOf(row.readyAt)}
}
