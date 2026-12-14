import {Readable} from 'node:stream'

import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'

const scope = vi.hoisted(() => ({
  current: undefined as string | undefined,
  calls: 0,
}))

vi.mock('@/db/tenant-scope', () => ({
  withTenant: vi.fn(async (organizationId: string, callback: () => unknown) => {
    scope.calls += 1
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

import {
  getDataExportDao,
  lockDataExportTxnDao,
  requestDataExportTxnDao,
} from '@/db/repositories/data-export-repository'
import {enqueueScheduledJobTxnDao} from '@/db/repositories/scheduled-job-repository'
import {getUserByIdDao} from '@/db/repositories/user-repository'
import {
  deleteDataExportArchive,
  openDataExportArchive,
} from '@/lib/data-export/archive-storage'
import {logger} from '@/lib/logger'

import {getActingContext, getAuthUser} from '../authentication/auth-service'
import {
  getDataExportStatusService,
  openDataExportArchiveService,
  requestDataExportService,
} from '../data-export-service'
import {AuthorizationError} from '../errors/authorization-error'
import {NotFoundError} from '../errors/not-found-error'
import {UnauthenticatedError} from '../errors/unauthenticated-error'
import {ActionIdConst} from '../types/domain/action-registry-types'
import {DATA_EXPORT_BUILD_JOB_KIND} from '../types/domain/data-export-types'
import {OrganizationRole} from '../types/domain/organization-types'
import {User} from '../types/domain/user-types'
import {setupAuthUserMocked} from './helper-service-test'
import {userTest, userTestSuperAdmin} from './service-test-data'

const ORG = '11111111-1111-4111-8111-111111111111'
const GEN = '22222222-2222-4222-8222-222222222222'
const OLD_GEN = '44444444-4444-4444-8444-444444444444'
const NOW = new Date('2026-12-09T08:00:00.000Z')

const withRole = (role: OrganizationRole, boardMayExport = false): User => ({
  ...userTest,
  organizations: [
    {
      id: `${ORG}-${role}`,
      organizationId: ORG,
      userId: userTest.id,
      role,
      createdAt: new Date(),
    },
  ],
  ...(boardMayExport
    ? {
        actionOverrides: {
          organizationId: ORG,
          overrides: [
            {actionId: ActionIdConst.DATA_EXPORT, role: 'board', allowed: true},
          ],
        },
      }
    : {}),
})

const row = (overrides: Record<string, unknown> = {}) => ({
  organizationId: ORG,
  generationId: GEN,
  status: 'ready' as const,
  requestedByUserId: userTest.id,
  requestedAt: new Date('2026-12-09T07:00:00.000Z'),
  startedAt: new Date('2026-12-09T07:00:01.000Z'),
  heartbeatAt: new Date('2026-12-09T07:03:00.000Z'),
  readyAt: new Date('2026-12-09T07:04:00.000Z'),
  failedAt: null,
  expiresAt: new Date('2026-12-16T07:04:00.000Z'),
  byteSize: 248_000_000,
  ...overrides,
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({toFake: ['Date']})
  vi.setSystemTime(NOW)
  scope.calls = 0
  vi.mocked(getDataExportDao).mockResolvedValue(undefined)
  vi.mocked(enqueueScheduledJobTxnDao).mockImplementation(async () => {
    expect(scope.current).toBe(ORG)
    return {id: 'job-1'}
  })
})

afterEach(() => {
  vi.useRealTimers()
})

describe.each([
  ['[PUBLIC] visiteur', undefined],
  ['[USER] membre', withRole('member')],
  ['[BUREAU] sans surcharge', withRole('board')],
])('%s — refusé', (_label, user) => {
  beforeEach(() => setupAuthUserMocked(user))

  it('ne peut pas demander d’export, et rien n’est écrit', async () => {
    await expect(requestDataExportService(ORG)).rejects.toThrow(
      AuthorizationError
    )
    expect(requestDataExportTxnDao).not.toHaveBeenCalled()
    expect(enqueueScheduledJobTxnDao).not.toHaveBeenCalled()
  })

  it('ne lit pas l’état', async () => {
    await expect(getDataExportStatusService(ORG)).rejects.toThrow(
      AuthorizationError
    )
    expect(getDataExportDao).not.toHaveBeenCalled()
  })
})

describe.each([
  ['[PRÉSIDENCE]', withRole('owner')],
  ['[BUREAU] ouvert par la matrice', withRole('board', true)],
  ['[SUPER_ADMIN]', userTestSuperAdmin as User],
])('%s — demande un export', (_label, user) => {
  beforeEach(() => setupAuthUserMocked(user))

  it('écrit une nouvelle génération et enfile sa tâche dans la même transaction', async () => {
    const result = await requestDataExportService(ORG)

    expect(result.status).toBe('requested')
    expect(scope.calls).toBe(1)
    expect(lockDataExportTxnDao).toHaveBeenCalledWith(ORG)
    const [request] = vi.mocked(requestDataExportTxnDao).mock.calls[0]
    expect(request).toMatchObject({
      organizationId: ORG,
      requestedByUserId: user.id,
      requestedAt: NOW,
    })
    expect(enqueueScheduledJobTxnDao).toHaveBeenCalledWith({
      organizationId: ORG,
      kind: DATA_EXPORT_BUILD_JOB_KIND,
      idempotencyKey: request.generationId,
      runAfter: NOW,
      payload: {generationId: request.generationId},
    })
    if (result.status === 'requested') {
      expect(typeof result.run).toBe('function')
    }
  })
})

describe('[PRÉSIDENCE] demande — une archive à la fois', () => {
  beforeEach(() => setupAuthUserMocked(withRole('owner')))

  it.each(['requested', 'running'] as const)(
    'refuse une seconde demande pendant « %s », sans écriture',
    async (status) => {
      vi.mocked(getDataExportDao).mockResolvedValue(row({status}))

      expect(await requestDataExportService(ORG)).toEqual({
        status: 'already_running',
      })
      expect(requestDataExportTxnDao).not.toHaveBeenCalled()
      expect(enqueueScheduledJobTxnDao).not.toHaveBeenCalled()
      expect(deleteDataExportArchive).not.toHaveBeenCalled()
    }
  )

  it('après une archive prête : nouvelle génération, ancienne archive effacée hors transaction', async () => {
    vi.mocked(getDataExportDao).mockResolvedValue(row({generationId: OLD_GEN}))
    vi.mocked(deleteDataExportArchive).mockImplementation(async () => {
      expect(scope.current).toBeUndefined()
    })

    const result = await requestDataExportService(ORG)

    expect(result.status).toBe('requested')
    expect(deleteDataExportArchive).toHaveBeenCalledWith(ORG, OLD_GEN)
    const [request] = vi.mocked(requestDataExportTxnDao).mock.calls[0]
    expect(request.generationId).not.toBe(OLD_GEN)
  })

  it('journalise un effacement échoué, la demande réussit quand même', async () => {
    vi.mocked(getDataExportDao).mockResolvedValue(
      row({generationId: OLD_GEN, status: 'failed'})
    )
    vi.mocked(deleteDataExportArchive).mockRejectedValue(new Error('disque'))

    const result = await requestDataExportService(ORG)

    expect(result.status).toBe('requested')
    expect(logger.error).toHaveBeenCalled()
  })

  it('refuse un identifiant d’association invalide', async () => {
    await expect(requestDataExportService('pas-un-uuid')).rejects.toThrow()
    expect(requestDataExportTxnDao).not.toHaveBeenCalled()
  })
})

describe('[PRÉSIDENCE] état de l’export', () => {
  beforeEach(() => setupAuthUserMocked(withRole('owner')))

  it('rend « aucun » sans ligne', async () => {
    expect(await getDataExportStatusService(ORG)).toEqual({status: 'none'})
  })

  it('rend l’archive prête avec le nom du demandeur', async () => {
    vi.mocked(getDataExportDao).mockResolvedValue(row())
    vi.mocked(getUserByIdDao).mockResolvedValue({
      ...userTest,
      name: 'Claire Martin',
    } as never)

    expect(await getDataExportStatusService(ORG)).toEqual({
      status: 'ready',
      generationId: GEN,
      requestedAt: row().requestedAt,
      requestedByName: 'Claire Martin',
      readyAt: row().readyAt,
      failedAt: null,
      expiresAt: row().expiresAt,
      byteSize: 248_000_000,
    })
  })

  it('dérive « expirée » dès que l’échéance est passée', async () => {
    vi.mocked(getDataExportDao).mockResolvedValue(
      row({expiresAt: new Date('2026-12-09T07:59:59.000Z')})
    )

    expect((await getDataExportStatusService(ORG)).status).toBe('expired')
  })

  it('rend un demandeur supprimé sans nom', async () => {
    vi.mocked(getDataExportDao).mockResolvedValue(
      row({requestedByUserId: null})
    )

    const status = await getDataExportStatusService(ORG)
    expect(status.status !== 'none' && status.requestedByName).toBeNull()
  })
})

describe('openDataExportArchiveService — la route de téléchargement', () => {
  it('sans session : UnauthenticatedError', async () => {
    setupAuthUserMocked(undefined)

    await expect(openDataExportArchiveService(ORG, GEN)).rejects.toThrow(
      UnauthenticatedError
    )
  })

  it('sans le droit : AuthorizationError', async () => {
    setupAuthUserMocked(withRole('board'))

    await expect(openDataExportArchiveService(ORG, GEN)).rejects.toThrow(
      AuthorizationError
    )
    expect(openDataExportArchive).not.toHaveBeenCalled()
  })

  describe('[PRÉSIDENCE]', () => {
    beforeEach(() => setupAuthUserMocked(withRole('owner')))

    it.each([
      ['un identifiant qui n’est pas un UUID', 'pas-un-uuid', row()],
      ['une autre génération', OLD_GEN, row()],
      [
        'une archive expirée',
        GEN,
        row({expiresAt: new Date('2026-12-09T07:00:00.000Z')}),
      ],
      ['une archive pas prête', GEN, row({status: 'running'})],
      ['une archive purgée', GEN, row({status: 'expired'})],
    ])('refuse %s : NotFoundError', async (_label, generationId, current) => {
      vi.mocked(getDataExportDao).mockResolvedValue(current)

      await expect(
        openDataExportArchiveService(ORG, generationId)
      ).rejects.toThrow(NotFoundError)
      expect(openDataExportArchive).not.toHaveBeenCalled()
    })

    it('refuse une archive absente du disque : NotFoundError', async () => {
      vi.mocked(getDataExportDao).mockResolvedValue(row())
      vi.mocked(openDataExportArchive).mockResolvedValue(null)

      await expect(openDataExportArchiveService(ORG, GEN)).rejects.toThrow(
        NotFoundError
      )
    })

    it('rend le flux, la taille et un nom sans donnée nominative (jour de Paris)', async () => {
      const stream = Readable.from(['zip'])
      vi.mocked(getDataExportDao).mockResolvedValue(
        row({readyAt: new Date('2026-12-08T23:30:00.000Z')})
      )
      vi.mocked(openDataExportArchive).mockResolvedValue({
        stream,
        byteSize: 3,
      })

      expect(await openDataExportArchiveService(ORG, GEN)).toEqual({
        stream,
        byteSize: 3,
        fileName: 'export-donnees-2026-12-09.zip',
      })
      expect(openDataExportArchive).toHaveBeenCalledWith(ORG, GEN)
    })
  })
})

describe('[PRÉSIDENCE] demande d’export à la place d’un compte — auteur effectif (s41, ADR 090)', () => {
  const actingScopes: (string | undefined)[] = []

  const actingAs = (impersonator?: {id: string; name: string}) =>
    vi.mocked(getActingContext).mockImplementation(async () => {
      actingScopes.push(scope.current)
      const user = await getAuthUser()
      return user ? {user, impersonator} : undefined
    })

  beforeEach(async () => {
    actingScopes.length = 0
    await setupAuthUserMocked(withRole('owner'))
  })

  afterEach(() => {
    vi.mocked(getActingContext).mockReset()
  })

  it('à la place de la présidence : le SuperAdmin est le demandeur, lu hors scope', async () => {
    actingAs({id: 'superadmin', name: 'Zoé Support'})

    await requestDataExportService(ORG)

    const [request] = vi.mocked(requestDataExportTxnDao).mock.calls[0]
    expect(request).toMatchObject({requestedByUserId: 'superadmin'})
    expect(actingScopes).toEqual([undefined])
  })

  it('hors session à la place : le compte connecté est le demandeur', async () => {
    actingAs()

    await requestDataExportService(ORG)

    const [request] = vi.mocked(requestDataExportTxnDao).mock.calls[0]
    expect(request).toMatchObject({requestedByUserId: userTest.id})
  })
})
