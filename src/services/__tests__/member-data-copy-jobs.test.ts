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
vi.mock('@/db/repositories/member-data-copy-repository', () => ({
  getMemberDataCopyDao: vi.fn(),
  claimMemberDataCopyTxnDao: vi.fn(),
  heartbeatMemberDataCopyTxnDao: vi.fn(),
  markMemberDataCopyReadyTxnDao: vi.fn(),
  markMemberDataCopyFailedTxnDao: vi.fn(),
  markMemberDataCopyExpiredTxnDao: vi.fn(),
}))
vi.mock('@/db/repositories/member-data-copy-source-repository', () => ({
  listCopyOwnershipPeriodsDao: vi.fn(),
  listHolderProfilesOfAccountDao: vi.fn(),
}))
vi.mock('@/db/repositories/member-profile-repository', () => ({
  getHolderAccountUserIdDao: vi.fn(),
  getMemberProfileByIdDao: vi.fn(),
}))
vi.mock('@/db/repositories/scheduled-job-repository', () => ({
  enqueueScheduledJobTxnDao: vi.fn(),
}))
vi.mock('@/db/repositories/organization-repository', () => ({
  getOrganizationByIdDao: vi.fn(),
}))
vi.mock('@/lib/data-export/archive-storage', () => ({
  deleteMemberDataCopyArchive: vi.fn(),
  openMemberDataCopyArchive: vi.fn(),
}))
vi.mock('../member-profile-access-service', () => ({
  getMyAccessibleProfiles: vi.fn(),
  readProfileAccess: vi.fn(),
}))
vi.mock('../member-data-copy-build-service', () => ({
  buildMemberDataCopyArchiveService: vi.fn(),
}))
vi.mock('../scheduled-job-service', () => ({
  runDueScheduledJobsService: vi.fn(),
}))
vi.mock('../email-service', () => ({
  sendMemberDataCopyReadyEmailService: vi.fn(),
}))
vi.mock('../association-settings-service', () => ({
  getAssociationSettingsService: vi.fn(),
}))

import {
  claimMemberDataCopyTxnDao,
  getMemberDataCopyDao,
  markMemberDataCopyExpiredTxnDao,
  markMemberDataCopyFailedTxnDao,
  markMemberDataCopyReadyTxnDao,
} from '@/db/repositories/member-data-copy-repository'
import {
  getHolderAccountUserIdDao,
  getMemberProfileByIdDao,
} from '@/db/repositories/member-profile-repository'
import {getOrganizationByIdDao} from '@/db/repositories/organization-repository'
import {enqueueScheduledJobTxnDao} from '@/db/repositories/scheduled-job-repository'
import {getUserByIdDao} from '@/db/repositories/user-repository'
import {associationOriginOf} from '@/lib/better-auth/association-origin'
import {deleteMemberDataCopyArchive} from '@/lib/data-export/archive-storage'

import {getAssociationSettingsService} from '../association-settings-service'
import {sendMemberDataCopyReadyEmailService} from '../email-service'
import {buildMemberDataCopyArchiveService} from '../member-data-copy-build-service'
import {
  memberDataCopyScheduledJobHandlers,
  runImmediateMemberDataCopyPass,
} from '../member-data-copy-service'
import {
  getMyAccessibleProfiles,
  readProfileAccess,
} from '../member-profile-access-service'
import {runDueScheduledJobsService} from '../scheduled-job-service'
import {
  ASSOCIATION_SETTINGS_REGISTRY,
  DATA_EXPORT_RETENTION_DAYS_SETTING_KEY,
  resolveSettings,
} from '../types/domain/association-settings-types'
import {
  MEMBER_DATA_COPY_BUILD_JOB_KIND,
  MEMBER_DATA_COPY_LEASE_MS,
  MEMBER_DATA_COPY_PURGE_JOB_KIND,
} from '../types/domain/member-data-copy-types'
import type {ScheduledJob} from '../types/domain/scheduled-job-types'
import {userTest} from './service-test-data'

const ORG = '11111111-1111-4111-8111-111111111111'
const COPY = '22222222-2222-4222-8222-222222222222'
const PROFILE = '44444444-4444-4444-8444-444444444444'
const HOLDER = '77777777-7777-4777-8777-777777777777'
const NOW = new Date('2026-12-10T08:00:00.000Z')
const DOMAIN = 'rives-vertes.example'

const job = (kind: string): ScheduledJob => ({
  id: 'job-1',
  organizationId: ORG,
  kind,
  payload: {copyId: COPY},
  attempts: 1,
  resumedAfterStaleLock: false,
})

const row = (overrides: Record<string, unknown> = {}) => ({
  id: COPY,
  organizationId: ORG,
  channel: 'online' as const,
  subjectMemberProfileId: null,
  memberProfileIds: [PROFILE],
  requesterUserId: userTest.id,
  receivedOn: '2026-12-10',
  requestedAt: NOW,
  status: 'requested' as const,
  heartbeatAt: null,
  readyAt: null,
  failedAt: null,
  expiresAt: null,
  byteSize: null,
  deliveredOn: null,
  deliveryMode: null,
  deliveredRecordedAt: null,
  deliveredByUserId: null,
  ...overrides,
})

const build = () =>
  memberDataCopyScheduledJobHandlers[MEMBER_DATA_COPY_BUILD_JOB_KIND](
    job(MEMBER_DATA_COPY_BUILD_JOB_KIND),
    NOW
  )
const purge = () =>
  memberDataCopyScheduledJobHandlers[MEMBER_DATA_COPY_PURGE_JOB_KIND](
    job(MEMBER_DATA_COPY_PURGE_JOB_KIND),
    NOW
  )

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({toFake: ['Date']})
  vi.setSystemTime(NOW)
  vi.mocked(getMemberDataCopyDao).mockResolvedValue(row())
  vi.mocked(claimMemberDataCopyTxnDao).mockResolvedValue(true)
  vi.mocked(markMemberDataCopyReadyTxnDao).mockResolvedValue(true)
  vi.mocked(buildMemberDataCopyArchiveService).mockResolvedValue({
    byteSize: 1234,
  })
  vi.mocked(getMemberProfileByIdDao).mockResolvedValue({
    id: PROFILE,
    name: 'Fiche Un',
  } as never)
  vi.mocked(readProfileAccess).mockResolvedValue({status: 'owner'})
  vi.mocked(getMyAccessibleProfiles).mockResolvedValue([
    {id: PROFILE, name: 'Fiche Un'},
  ] as never)
  vi.mocked(getHolderAccountUserIdDao).mockResolvedValue(HOLDER)
  vi.mocked(getAssociationSettingsService).mockResolvedValue(
    resolveSettings(ASSOCIATION_SETTINGS_REGISTRY, [
      {key: DATA_EXPORT_RETENTION_DAYS_SETTING_KEY, value: '3'},
    ])
  )
  vi.mocked(getUserByIdDao).mockResolvedValue({
    ...userTest,
    email: 'membre@example.com',
  } as never)
  vi.mocked(getOrganizationByIdDao).mockResolvedValue({
    id: ORG,
    name: 'Rives Vertes',
    domain: DOMAIN,
    identityLogoKey: null,
  } as never)
  vi.mocked(sendMemberDataCopyReadyEmailService).mockResolvedValue({
    status: 'sent',
  })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('registre des tâches de la copie (s40)', () => {
  it('porte la génération et la purge', () => {
    expect(Object.keys(memberDataCopyScheduledJobHandlers).sort()).toEqual(
      [MEMBER_DATA_COPY_BUILD_JOB_KIND, MEMBER_DATA_COPY_PURGE_JOB_KIND].sort()
    )
  })

  it('le passage immédiat ne prend que les tâches de la copie, de cette association', async () => {
    await runImmediateMemberDataCopyPass(ORG)

    expect(runDueScheduledJobsService).toHaveBeenCalledWith({
      handlers: memberDataCopyScheduledJobHandlers,
      now: NOW,
      organizationId: ORG,
    })
  })
})

describe('member_data_copy.build — génération sous bail', () => {
  it('prend la copie avec le bail de s38', async () => {
    await build()

    expect(claimMemberDataCopyTxnDao).toHaveBeenCalledWith({
      id: COPY,
      now: NOW,
      staleBefore: new Date(NOW.getTime() - MEMBER_DATA_COPY_LEASE_MS),
    })
  })

  it('bail actif d’un autre : rendue sans rien écrire', async () => {
    vi.mocked(getMemberDataCopyDao).mockResolvedValue(row({status: 'running'}))
    vi.mocked(claimMemberDataCopyTxnDao).mockResolvedValue(false)

    expect(await build()).toEqual({status: 'released'})
    expect(buildMemberDataCopyArchiveService).not.toHaveBeenCalled()
    expect(markMemberDataCopyReadyTxnDao).not.toHaveBeenCalled()
  })

  it.each([
    ['déjà prête', row({status: 'ready'})],
    ['en échec', row({status: 'failed'})],
    ['expirée', row({status: 'expired'})],
    ['sans ligne', undefined],
  ])('copie %s : terminée sans rien faire', async (_label, current) => {
    vi.mocked(getMemberDataCopyDao).mockResolvedValue(current as never)

    expect(await build()).toEqual({status: 'completed'})
    expect(claimMemberDataCopyTxnDao).not.toHaveBeenCalled()
  })

  it('en ligne : portée du demandeur, coupure de vente, email au membre vers l’espace', async () => {
    vi.mocked(readProfileAccess).mockResolvedValue({
      status: 'grace',
      soldOn: '2026-11-20',
      closesOn: '2027-05-20',
    })
    const expiresAt = new Date(NOW.getTime() + 3 * 24 * 60 * 60 * 1000)

    expect(await build()).toEqual({status: 'completed'})

    expect(buildMemberDataCopyArchiveService).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: ORG,
        copyId: COPY,
        scope: {
          channel: 'online',
          profiles: [{id: PROFILE, name: 'Fiche Un', cutoffDay: '2026-11-20'}],
          accountUserIds: [userTest.id],
          additionalOnOtherProfiles: false,
        },
      })
    )
    expect(markMemberDataCopyReadyTxnDao).toHaveBeenCalledWith({
      id: COPY,
      readyAt: NOW,
      expiresAt,
      byteSize: 1234,
    })
    expect(enqueueScheduledJobTxnDao).toHaveBeenCalledWith({
      organizationId: ORG,
      kind: MEMBER_DATA_COPY_PURGE_JOB_KIND,
      idempotencyKey: COPY,
      runAfter: expiresAt,
      payload: {copyId: COPY},
    })
    expect(sendMemberDataCopyReadyEmailService).toHaveBeenCalledTimes(1)
    const [email] = vi.mocked(sendMemberDataCopyReadyEmailService).mock.calls[0]
    expect(email).toMatchObject({
      organizationId: ORG,
      copyId: COPY,
      audience: 'member',
      to: 'membre@example.com',
      screenUrl: `${associationOriginOf(DOMAIN)}/dashboard`,
      expiresAt,
    })
    expect(email.screenUrl).not.toContain('/api/member-data-copy')
  })

  it('au bureau : aucune coupure, compte titulaire, email au membre du bureau vers la fiche', async () => {
    vi.mocked(getMemberDataCopyDao).mockResolvedValue(
      row({channel: 'mail', subjectMemberProfileId: PROFILE})
    )

    await build()

    expect(readProfileAccess).not.toHaveBeenCalled()
    expect(buildMemberDataCopyArchiveService).toHaveBeenCalledWith(
      expect.objectContaining({
        scope: {
          channel: 'mail',
          profiles: [{id: PROFILE, name: 'Fiche Un', cutoffDay: null}],
          accountUserIds: [HOLDER],
          additionalOnOtherProfiles: false,
        },
      })
    )
    expect(sendMemberDataCopyReadyEmailService).toHaveBeenCalledWith(
      expect.objectContaining({
        audience: 'bureau',
        memberName: 'Fiche Un',
        screenUrl: `${associationOriginOf(DOMAIN)}/bureau/proprietaires/${PROFILE}`,
      })
    )
  })

  it('échec de la génération : partie effacée, copie en échec, aucun email', async () => {
    vi.mocked(buildMemberDataCopyArchiveService).mockRejectedValue(
      new Error('boom')
    )

    expect(await build()).toEqual({status: 'failed'})
    expect(deleteMemberDataCopyArchive).toHaveBeenCalledWith(ORG, COPY)
    expect(markMemberDataCopyFailedTxnDao).toHaveBeenCalledWith({
      id: COPY,
      failedAt: NOW,
    })
    expect(sendMemberDataCopyReadyEmailService).not.toHaveBeenCalled()
  })

  it('un email en échec n’annule pas la copie', async () => {
    vi.mocked(sendMemberDataCopyReadyEmailService).mockRejectedValue(
      new Error('smtp')
    )

    expect(await build()).toEqual({status: 'completed'})
    expect(markMemberDataCopyReadyTxnDao).toHaveBeenCalled()
    expect(markMemberDataCopyFailedTxnDao).not.toHaveBeenCalled()
  })
})

describe('member_data_copy.purge — l’archive part, la trace reste', () => {
  it('copie prête échue : archive effacée, ligne passée à expirée', async () => {
    vi.mocked(getMemberDataCopyDao).mockResolvedValue(
      row({status: 'ready', expiresAt: new Date(NOW.getTime() - 1000)})
    )

    expect(await purge()).toEqual({status: 'completed'})
    expect(deleteMemberDataCopyArchive).toHaveBeenCalledWith(ORG, COPY)
    expect(markMemberDataCopyExpiredTxnDao).toHaveBeenCalledWith(COPY)
  })

  it.each([
    [
      'non échue',
      row({status: 'ready', expiresAt: new Date(NOW.getTime() + 1000)}),
    ],
    [
      'remplacée',
      row({status: 'expired', expiresAt: new Date(NOW.getTime() - 1000)}),
    ],
    ['sans ligne', undefined],
  ])('copie %s : rien', async (_label, current) => {
    vi.mocked(getMemberDataCopyDao).mockResolvedValue(current as never)

    expect(await purge()).toEqual({status: 'completed'})
    expect(deleteMemberDataCopyArchive).not.toHaveBeenCalled()
    expect(markMemberDataCopyExpiredTxnDao).not.toHaveBeenCalled()
  })
})
