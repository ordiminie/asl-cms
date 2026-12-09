import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'

const scope = vi.hoisted(() => ({current: undefined as string | undefined}))

vi.mock('@/db/tenant-scope', () => ({
  withTenant: vi.fn(async (organizationId: string, callback: () => unknown) => {
    scope.current = organizationId
    try {
      return await callback()
    } finally {
      scope.current = undefined
    }
  }),
}))
vi.mock('@/db/repositories/data-export-repository', () => ({
  lockDataExportTxnDao: vi.fn(),
  getDataExportDao: vi.fn(),
  requestDataExportTxnDao: vi.fn(),
  claimDataExportTxnDao: vi.fn(),
  heartbeatDataExportTxnDao: vi.fn(),
  markDataExportReadyTxnDao: vi.fn(),
  markDataExportFailedTxnDao: vi.fn(),
  markDataExportExpiredTxnDao: vi.fn(),
}))
vi.mock('@/db/repositories/scheduled-job-repository', () => ({
  enqueueScheduledJobTxnDao: vi.fn(),
}))
vi.mock('@/db/repositories/organization-repository', () => ({
  getOrganizationByIdDao: vi.fn(),
}))
vi.mock('@/lib/data-export/archive-storage', () => ({
  deleteDataExportArchive: vi.fn(),
  openDataExportArchive: vi.fn(),
}))
vi.mock('../data-export-build-service', () => ({
  buildDataExportArchiveService: vi.fn(),
}))
vi.mock('../scheduled-job-service', () => ({
  runDueScheduledJobsService: vi.fn(),
}))
vi.mock('../email-service', () => ({
  sendDataExportReadyEmailService: vi.fn(),
}))
vi.mock('../association-settings-service', () => ({
  getAssociationSettingsService: vi.fn(),
}))

import {
  claimDataExportTxnDao,
  getDataExportDao,
  heartbeatDataExportTxnDao,
  markDataExportExpiredTxnDao,
  markDataExportFailedTxnDao,
  markDataExportReadyTxnDao,
  requestDataExportTxnDao,
} from '@/db/repositories/data-export-repository'
import {getOrganizationByIdDao} from '@/db/repositories/organization-repository'
import {enqueueScheduledJobTxnDao} from '@/db/repositories/scheduled-job-repository'
import {getUserByIdDao} from '@/db/repositories/user-repository'
import {associationOriginOf} from '@/lib/better-auth/association-origin'
import {deleteDataExportArchive} from '@/lib/data-export/archive-storage'
import {logger} from '@/lib/logger'

import {getAssociationSettingsService} from '../association-settings-service'
import {buildDataExportArchiveService} from '../data-export-build-service'
import {
  dataExportScheduledJobHandlers,
  runImmediateDataExportPass,
} from '../data-export-service'
import {sendDataExportReadyEmailService} from '../email-service'
import {runDueScheduledJobsService} from '../scheduled-job-service'
import {
  ASSOCIATION_SETTINGS_REGISTRY,
  DATA_EXPORT_RETENTION_DAYS_SETTING_KEY,
  resolveSettings,
} from '../types/domain/association-settings-types'
import {
  DATA_EXPORT_BUILD_JOB_KIND,
  DATA_EXPORT_HEARTBEAT_MS,
  DATA_EXPORT_LEASE_MS,
  DATA_EXPORT_PURGE_JOB_KIND,
} from '../types/domain/data-export-types'
import type {ScheduledJob} from '../types/domain/scheduled-job-types'
import {userTest} from './service-test-data'

const ORG = '11111111-1111-4111-8111-111111111111'
const GEN = '22222222-2222-4222-8222-222222222222'
const OTHER_GEN = '44444444-4444-4444-8444-444444444444'
const NOW = new Date('2026-12-09T08:00:00.000Z')

const job = (
  kind: string,
  overrides: Partial<ScheduledJob> = {}
): ScheduledJob => ({
  id: 'job-1',
  organizationId: ORG,
  kind,
  payload: {generationId: GEN},
  attempts: 1,
  resumedAfterStaleLock: false,
  ...overrides,
})

const row = (overrides: Record<string, unknown> = {}) => ({
  organizationId: ORG,
  generationId: GEN,
  status: 'requested' as const,
  requestedByUserId: userTest.id,
  requestedAt: NOW,
  startedAt: null,
  heartbeatAt: null,
  readyAt: null,
  failedAt: null,
  expiresAt: null,
  byteSize: null,
  ...overrides,
})

const build = (now = NOW) =>
  dataExportScheduledJobHandlers[DATA_EXPORT_BUILD_JOB_KIND](
    job(DATA_EXPORT_BUILD_JOB_KIND),
    now
  )
const purge = (now = NOW) =>
  dataExportScheduledJobHandlers[DATA_EXPORT_PURGE_JOB_KIND](
    job(DATA_EXPORT_PURGE_JOB_KIND),
    now
  )

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({toFake: ['Date']})
  vi.setSystemTime(NOW)
  vi.mocked(getDataExportDao).mockResolvedValue(row())
  vi.mocked(claimDataExportTxnDao).mockResolvedValue(true)
  vi.mocked(markDataExportReadyTxnDao).mockResolvedValue(true)
  vi.mocked(buildDataExportArchiveService).mockResolvedValue({byteSize: 1234})
  vi.mocked(getAssociationSettingsService).mockResolvedValue(
    resolveSettings(ASSOCIATION_SETTINGS_REGISTRY, [
      {key: DATA_EXPORT_RETENTION_DAYS_SETTING_KEY, value: '3'},
    ])
  )
  vi.mocked(getUserByIdDao).mockResolvedValue({
    ...userTest,
    email: 'presidente@example.com',
  } as never)
  vi.mocked(getOrganizationByIdDao).mockResolvedValue({
    id: ORG,
    name: 'Rives Vertes',
    domain: 'rives-vertes.example',
    identityLogoKey: null,
  } as never)
  vi.mocked(sendDataExportReadyEmailService).mockResolvedValue({
    status: 'sent',
  } as never)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('registre des tâches de l’export', () => {
  it('porte la génération et la purge', () => {
    expect(Object.keys(dataExportScheduledJobHandlers).sort()).toEqual(
      [DATA_EXPORT_BUILD_JOB_KIND, DATA_EXPORT_PURGE_JOB_KIND].sort()
    )
  })

  it('le passage immédiat ne prend que les tâches de l’export, de cette association', async () => {
    await runImmediateDataExportPass(ORG)

    expect(runDueScheduledJobsService).toHaveBeenCalledWith({
      handlers: dataExportScheduledJobHandlers,
      now: NOW,
      organizationId: ORG,
    })
  })
})

describe('data_export.build — génération sous bail (ADR 086 §3)', () => {
  it('prend la génération avec un bail de 2 minutes', async () => {
    await build()

    expect(claimDataExportTxnDao).toHaveBeenCalledWith({
      organizationId: ORG,
      generationId: GEN,
      now: NOW,
      staleBefore: new Date(NOW.getTime() - DATA_EXPORT_LEASE_MS),
    })
  })

  it('bail actif d’un autre : rendue sans rien écrire', async () => {
    vi.mocked(getDataExportDao).mockResolvedValue(row({status: 'running'}))
    vi.mocked(claimDataExportTxnDao).mockResolvedValue(false)

    expect(await build()).toEqual({status: 'released'})
    expect(buildDataExportArchiveService).not.toHaveBeenCalled()
    expect(markDataExportFailedTxnDao).not.toHaveBeenCalled()
    expect(markDataExportReadyTxnDao).not.toHaveBeenCalled()
  })

  it('bail périmé : reprise de zéro', async () => {
    vi.mocked(getDataExportDao).mockResolvedValue(
      row({status: 'running', heartbeatAt: new Date(NOW.getTime() - 600_000)})
    )

    expect(await build()).toEqual({status: 'completed'})
    expect(buildDataExportArchiveService).toHaveBeenCalledTimes(1)
  })

  it('la reprise après verrou périmé du planificateur ne change pas la règle', async () => {
    vi.mocked(claimDataExportTxnDao).mockResolvedValue(false)

    const outcome = await dataExportScheduledJobHandlers[
      DATA_EXPORT_BUILD_JOB_KIND
    ](job(DATA_EXPORT_BUILD_JOB_KIND, {resumedAfterStaleLock: true}), NOW)

    expect(outcome).toEqual({status: 'released'})
    expect(buildDataExportArchiveService).not.toHaveBeenCalled()
  })

  it.each([
    ['remplacée par une autre génération', row({generationId: OTHER_GEN})],
    ['déjà prête', row({status: 'ready'})],
    ['en échec', row({status: 'failed'})],
    ['expirée', row({status: 'expired'})],
    ['sans ligne', undefined],
  ])('génération %s : terminée sans rien faire', async (_label, current) => {
    vi.mocked(getDataExportDao).mockResolvedValue(current as never)

    expect(await build()).toEqual({status: 'completed'})
    expect(claimDataExportTxnDao).not.toHaveBeenCalled()
    expect(buildDataExportArchiveService).not.toHaveBeenCalled()
  })

  it('succès : prête, échéance = prête + paramètre, purge enfilée à l’échéance, email au demandeur', async () => {
    const expiresAt = new Date(NOW.getTime() + 3 * 24 * 60 * 60 * 1000)

    expect(await build()).toEqual({status: 'completed'})

    expect(markDataExportReadyTxnDao).toHaveBeenCalledWith({
      organizationId: ORG,
      generationId: GEN,
      readyAt: NOW,
      expiresAt,
      byteSize: 1234,
    })
    expect(enqueueScheduledJobTxnDao).toHaveBeenCalledWith({
      organizationId: ORG,
      kind: DATA_EXPORT_PURGE_JOB_KIND,
      idempotencyKey: GEN,
      runAfter: expiresAt,
      payload: {generationId: GEN},
    })
    expect(sendDataExportReadyEmailService).toHaveBeenCalledTimes(1)
    expect(sendDataExportReadyEmailService).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: ORG,
        generationId: GEN,
        to: 'presidente@example.com',
        exportUrl: `${associationOriginOf('rives-vertes.example')}/bureau/export`,
        expiresAt,
      })
    )
    const [{exportUrl}] = vi.mocked(sendDataExportReadyEmailService).mock
      .calls[0]
    expect(exportUrl).toMatch(/\/bureau\/export$/)
    expect(exportUrl).not.toContain('/api/data-export')
  })

  it('renouvelle le bail au plus toutes les 30 secondes, hors de tout autre scope', async () => {
    vi.mocked(buildDataExportArchiveService).mockImplementation(
      async ({onProgress}) => {
        await onProgress()
        vi.setSystemTime(new Date(NOW.getTime() + 10_000))
        await onProgress()
        vi.setSystemTime(new Date(NOW.getTime() + DATA_EXPORT_HEARTBEAT_MS + 1))
        await onProgress()
        return {byteSize: 1}
      }
    )

    await build()

    expect(heartbeatDataExportTxnDao).toHaveBeenCalledTimes(1)
    expect(heartbeatDataExportTxnDao).toHaveBeenCalledWith({
      organizationId: ORG,
      generationId: GEN,
      now: new Date(NOW.getTime() + DATA_EXPORT_HEARTBEAT_MS + 1),
    })
  })

  it('email en échec : l’archive reste prête, l’échec est journalisé', async () => {
    vi.mocked(sendDataExportReadyEmailService).mockRejectedValue(
      new Error('brevo')
    )

    expect(await build()).toEqual({status: 'completed'})
    expect(markDataExportReadyTxnDao).toHaveBeenCalled()
    expect(markDataExportFailedTxnDao).not.toHaveBeenCalled()
    expect(logger.error).toHaveBeenCalled()
  })

  it('exception : partie effacée, génération en échec, issue failed, aucun email', async () => {
    vi.mocked(buildDataExportArchiveService).mockRejectedValue(
      new Error('ligne étrangère')
    )

    expect(await build()).toEqual({status: 'failed'})
    expect(deleteDataExportArchive).toHaveBeenCalledWith(ORG, GEN)
    expect(markDataExportFailedTxnDao).toHaveBeenCalledWith({
      organizationId: ORG,
      generationId: GEN,
      failedAt: NOW,
    })
    expect(sendDataExportReadyEmailService).not.toHaveBeenCalled()
    expect(markDataExportReadyTxnDao).not.toHaveBeenCalled()
  })

  it('génération remplacée pendant la préparation : archive effacée, rien d’autre', async () => {
    vi.mocked(markDataExportReadyTxnDao).mockResolvedValue(false)

    expect(await build()).toEqual({status: 'completed'})
    expect(deleteDataExportArchive).toHaveBeenCalledWith(ORG, GEN)
    expect(enqueueScheduledJobTxnDao).not.toHaveBeenCalled()
    expect(sendDataExportReadyEmailService).not.toHaveBeenCalled()
  })

  it('ne crée jamais de ligne', async () => {
    await build()

    expect(requestDataExportTxnDao).not.toHaveBeenCalled()
  })
})

describe('data_export.purge — à l’échéance (ADR 086 §6)', () => {
  const ready = (overrides: Record<string, unknown> = {}) =>
    row({
      status: 'ready',
      readyAt: new Date('2026-12-01T08:00:00.000Z'),
      expiresAt: new Date('2026-12-08T08:00:00.000Z'),
      ...overrides,
    })

  it('même génération, échéance passée : archive effacée, ligne expirée', async () => {
    vi.mocked(getDataExportDao).mockResolvedValue(ready())

    expect(await purge()).toEqual({status: 'completed'})
    expect(deleteDataExportArchive).toHaveBeenCalledWith(ORG, GEN)
    expect(markDataExportExpiredTxnDao).toHaveBeenCalledWith({
      organizationId: ORG,
      generationId: GEN,
    })
  })

  it.each([
    ['génération remplacée', ready({generationId: OTHER_GEN})],
    [
      'échéance future',
      ready({expiresAt: new Date('2026-12-10T08:00:00.000Z')}),
    ],
    ['archive pas prête', ready({status: 'running'})],
    ['sans ligne', undefined],
  ])('%s : rien', async (_label, current) => {
    vi.mocked(getDataExportDao).mockResolvedValue(current as never)

    expect(await purge()).toEqual({status: 'completed'})
    expect(deleteDataExportArchive).not.toHaveBeenCalled()
    expect(markDataExportExpiredTxnDao).not.toHaveBeenCalled()
  })
})
