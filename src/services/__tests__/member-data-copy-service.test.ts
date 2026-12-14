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
vi.mock('@/db/repositories/member-data-copy-repository', () => ({
  lockMemberDataCopyTxnDao: vi.fn(),
  findRunningMemberDataCopyTxnDao: vi.fn(),
  listReadyMemberDataCopyIdsTxnDao: vi.fn(),
  insertMemberDataCopyTxnDao: vi.fn(),
  retryMemberDataCopyTxnDao: vi.fn(),
  markMemberDataCopyExpiredTxnDao: vi.fn(),
  markDownloadedMemberDataCopyDao: vi.fn(),
  recordMemberDataCopyDeliveryDao: vi.fn(),
  getMemberDataCopyDao: vi.fn(),
  getLatestOnlineCopyOfRequesterDao: vi.fn(),
  getLatestBureauCopyOfProfileDao: vi.fn(),
  listMemberDataCopiesOfProfileDao: vi.fn(),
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
vi.mock('@/lib/data-export/archive-storage', () => ({
  deleteMemberDataCopyArchive: vi.fn(),
  openMemberDataCopyArchive: vi.fn(),
}))
vi.mock('../member-profile-access-service', () => ({
  getMyAccessibleProfiles: vi.fn(),
}))
vi.mock('../member-data-copy-build-service', () => ({
  buildMemberDataCopyArchiveService: vi.fn(),
}))
vi.mock('../scheduled-job-service', () => ({
  runDueScheduledJobsService: vi.fn(),
}))

import {
  findRunningMemberDataCopyTxnDao,
  getLatestOnlineCopyOfRequesterDao,
  getMemberDataCopyDao,
  insertMemberDataCopyTxnDao,
  listMemberDataCopiesOfProfileDao,
  listReadyMemberDataCopyIdsTxnDao,
  lockMemberDataCopyTxnDao,
  markDownloadedMemberDataCopyDao,
  markMemberDataCopyExpiredTxnDao,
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
import {enqueueScheduledJobTxnDao} from '@/db/repositories/scheduled-job-repository'
import {
  deleteMemberDataCopyArchive,
  openMemberDataCopyArchive,
} from '@/lib/data-export/archive-storage'

import {getActingContext, getAuthUser} from '../authentication/auth-service'
import {AuthorizationError} from '../errors/authorization-error'
import {MemberDataCopySubjectDeletedError} from '../errors/member-data-copy-errors'
import {NotFoundError} from '../errors/not-found-error'
import {UnauthenticatedError} from '../errors/unauthenticated-error'
import {ValidationParsedZodError} from '../errors/validation-error'
import {
  getMemberDataCopyPanelService,
  getMyDataCopyStatusService,
  openMemberDataCopyArchiveService,
  recordMemberDataCopyDeliveryService,
  requestMemberDataCopyService,
  requestMyDataCopyService,
  retryMemberDataCopyService,
} from '../member-data-copy-service'
import {getMyAccessibleProfiles} from '../member-profile-access-service'
import {ActionIdConst} from '../types/domain/action-registry-types'
import {MEMBER_DATA_COPY_BUILD_JOB_KIND} from '../types/domain/member-data-copy-types'
import {OrganizationRole} from '../types/domain/organization-types'
import {User} from '../types/domain/user-types'
import {setupAuthUserMocked} from './helper-service-test'
import {userTest, userTestSuperAdmin} from './service-test-data'

const ORG = '11111111-1111-4111-8111-111111111111'
const COPY = '22222222-2222-4222-8222-222222222222'
const OLD_COPY = '55555555-5555-4555-8555-555555555555'
const PROFILE = '44444444-4444-4444-8444-444444444444'
const SECOND = '66666666-6666-4666-8666-666666666666'
const HOLDER = '77777777-7777-4777-8777-777777777777'
const NOW = new Date('2026-12-10T08:00:00.000Z')
const TODAY = '2026-12-10'

const withRole = (
  role: OrganizationRole,
  override?: {allowed: boolean; actionId?: string}
): User => ({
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
  ...(override
    ? {
        actionOverrides: {
          organizationId: ORG,
          overrides: [
            {
              actionId: override.actionId ?? ActionIdConst.MEMBER_DATA_COPY,
              role: role as 'board' | 'member',
              allowed: override.allowed,
            },
          ],
        },
      }
    : {}),
})

const accessible = (id: string, name: string, status = 'owner') => ({
  id,
  name,
  currentParcelNumbers: [],
  access:
    status === 'grace'
      ? {status: 'grace' as const, soldOn: '2026-11-20', closesOn: '2027-05-20'}
      : {status: 'owner' as const},
})

const copyRow = (overrides: Record<string, unknown> = {}) => ({
  id: COPY,
  organizationId: ORG,
  channel: 'online' as const,
  subjectMemberProfileId: null,
  memberProfileIds: [PROFILE],
  requesterUserId: userTest.id,
  receivedOn: '2026-12-08',
  requestedAt: new Date('2026-12-08T07:00:00.000Z'),
  status: 'ready' as const,
  heartbeatAt: null,
  readyAt: new Date('2026-12-08T07:04:00.000Z'),
  failedAt: null,
  expiresAt: new Date('2026-12-15T07:04:00.000Z'),
  byteSize: 1_000,
  deliveredOn: null,
  deliveryMode: null,
  deliveredRecordedAt: null,
  deliveredByUserId: null,
  ...overrides,
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({toFake: ['Date']})
  vi.setSystemTime(NOW)
  scope.calls = 0
  vi.mocked(getMyAccessibleProfiles).mockResolvedValue([
    accessible(PROFILE, 'Fiche Un'),
  ] as never)
  vi.mocked(listHolderProfilesOfAccountDao).mockResolvedValue([
    {id: PROFILE, name: 'Fiche Un'},
  ])
  vi.mocked(listCopyOwnershipPeriodsDao).mockResolvedValue([])
  vi.mocked(findRunningMemberDataCopyTxnDao).mockResolvedValue(undefined)
  vi.mocked(listReadyMemberDataCopyIdsTxnDao).mockResolvedValue([])
  vi.mocked(getMemberProfileByIdDao).mockResolvedValue({id: PROFILE} as never)
  vi.mocked(getHolderAccountUserIdDao).mockResolvedValue(HOLDER)
  vi.mocked(enqueueScheduledJobTxnDao).mockImplementation(async () => {
    expect(scope.current).toBe(ORG)
    return {id: 'job-1'}
  })
  vi.mocked(insertMemberDataCopyTxnDao).mockImplementation(async () => {
    expect(scope.current).toBe(ORG)
    return {} as never
  })
  vi.mocked(listMemberDataCopiesOfProfileDao).mockResolvedValue({
    rows: [],
    total: 0,
  })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('requestMyDataCopyService — demande en ligne (critère 1, D3, D5)', () => {
  it('[PUBLIC] visiteur : refusé, rien n’est écrit', async () => {
    await setupAuthUserMocked(undefined)

    await expect(requestMyDataCopyService(ORG)).rejects.toThrow(
      AuthorizationError
    )
    expect(insertMemberDataCopyTxnDao).not.toHaveBeenCalled()
  })

  it('[USER] compte sans fiche servie par l’espace : refusé', async () => {
    await setupAuthUserMocked(withRole('member'))
    vi.mocked(getMyAccessibleProfiles).mockResolvedValue([])

    await expect(requestMyDataCopyService(ORG)).rejects.toThrow(
      AuthorizationError
    )
    expect(insertMemberDataCopyTxnDao).not.toHaveBeenCalled()
  })

  it('[MEMBRE titulaire] écrit la demande et enfile sa tâche dans la même transaction', async () => {
    await setupAuthUserMocked(withRole('member'))

    const result = await requestMyDataCopyService(ORG)

    expect(result.status).toBe('requested')
    expect(lockMemberDataCopyTxnDao).toHaveBeenCalledWith(
      `online:${userTest.id}`
    )
    const [insert] = vi.mocked(insertMemberDataCopyTxnDao).mock.calls[0]
    expect(insert).toMatchObject({
      organizationId: ORG,
      channel: 'online',
      subjectMemberProfileId: null,
      memberProfileIds: [PROFILE],
      requesterUserId: userTest.id,
      receivedOn: TODAY,
      requestedAt: NOW,
    })
    expect(enqueueScheduledJobTxnDao).toHaveBeenCalledWith({
      organizationId: ORG,
      kind: MEMBER_DATA_COPY_BUILD_JOB_KIND,
      idempotencyKey: insert.id,
      runAfter: NOW,
      payload: {copyId: insert.id},
    })
  })

  it('[PROCHE] demande acceptée, sans aucune fiche couverte', async () => {
    await setupAuthUserMocked(withRole('member'))
    vi.mocked(listHolderProfilesOfAccountDao).mockResolvedValue([])

    await requestMyDataCopyService(ORG)

    const [insert] = vi.mocked(insertMemberDataCopyTxnDao).mock.calls[0]
    expect(insert.memberProfileIds).toEqual([])
  })

  it('une seconde demande pendant une préparation : already_running, sans écriture', async () => {
    await setupAuthUserMocked(withRole('member'))
    vi.mocked(findRunningMemberDataCopyTxnDao).mockResolvedValue(
      copyRow({status: 'running'})
    )

    expect(await requestMyDataCopyService(ORG)).toEqual({
      status: 'already_running',
    })
    expect(findRunningMemberDataCopyTxnDao).toHaveBeenCalledWith({
      requesterUserId: userTest.id,
    })
    expect(insertMemberDataCopyTxnDao).not.toHaveBeenCalled()
    expect(enqueueScheduledJobTxnDao).not.toHaveBeenCalled()
  })

  it('remplace la copie prête précédente : ligne expirée, archive effacée après validation', async () => {
    await setupAuthUserMocked(withRole('member'))
    vi.mocked(listReadyMemberDataCopyIdsTxnDao).mockResolvedValue([OLD_COPY])

    await requestMyDataCopyService(ORG)

    expect(markMemberDataCopyExpiredTxnDao).toHaveBeenCalledWith(OLD_COPY)
    expect(deleteMemberDataCopyArchive).toHaveBeenCalledWith(ORG, OLD_COPY)
  })
})

describe('getMyDataCopyStatusService — la carte du membre (M1, M2)', () => {
  it('annonce les fiches couvertes, la vente d’une fiche en délai, et les fiches d’un parent', async () => {
    await setupAuthUserMocked(withRole('member'))
    vi.mocked(getMyAccessibleProfiles).mockResolvedValue([
      accessible(PROFILE, 'Fiche Un'),
      accessible(SECOND, 'Fiche Vendue', 'grace'),
      accessible(HOLDER, 'Fiche du parent'),
    ] as never)
    vi.mocked(listHolderProfilesOfAccountDao).mockResolvedValue([
      {id: PROFILE, name: 'Fiche Un'},
      {id: SECOND, name: 'Fiche Vendue'},
    ])
    vi.mocked(listCopyOwnershipPeriodsDao).mockResolvedValue([
      {
        memberProfileId: PROFILE,
        parcelId: 'p1',
        number: '12',
        startsOn: '2020-01-01',
        endsOn: null,
      },
      {
        memberProfileId: SECOND,
        parcelId: 'p2',
        number: '31',
        startsOn: '2018-01-01',
        endsOn: '2026-11-20',
      },
    ])
    vi.mocked(getLatestOnlineCopyOfRequesterDao).mockResolvedValue(undefined)

    const status = await getMyDataCopyStatusService(ORG)

    expect(status.copy).toBeNull()
    expect(status.coverage.profiles).toEqual([
      {id: PROFILE, name: 'Fiche Un', parcelNumbers: ['12'], soldOn: null},
      {
        id: SECOND,
        name: 'Fiche Vendue',
        parcelNumbers: ['31'],
        soldOn: '2026-11-20',
      },
    ])
    expect(status.coverage.additionalOn).toEqual(['Fiche du parent'])
  })

  it('dérive « expirée » d’une copie prête à l’échéance passée', async () => {
    await setupAuthUserMocked(withRole('member'))
    vi.mocked(getLatestOnlineCopyOfRequesterDao).mockResolvedValue(
      copyRow({expiresAt: new Date('2026-12-09T00:00:00.000Z')})
    )

    expect((await getMyDataCopyStatusService(ORG)).copy?.status).toBe('expired')
  })
})

const BUREAU_INPUT = {receivedOn: '2026-12-08', channel: 'mail' as const}

describe.each([
  ['[PUBLIC] visiteur', undefined],
  ['[MEMBRE]', withRole('member')],
  ['[BUREAU] surcharge retirée', withRole('board', {allowed: false})],
  [
    '[BUREAU] member.note.manage retiré (M1)',
    withRole('board', {
      allowed: false,
      actionId: ActionIdConst.MEMBER_NOTE_MANAGE,
    }),
  ],
  [
    '[BUREAU] member.profile.manage retiré (M1)',
    withRole('board', {
      allowed: false,
      actionId: ActionIdConst.MEMBER_PROFILE_MANAGE,
    }),
  ],
])('%s — copie du bureau refusée', (_label, user) => {
  beforeEach(() => setupAuthUserMocked(user))

  it('ne peut ni demander, ni lire le panneau, ni enregistrer une remise', async () => {
    await expect(
      requestMemberDataCopyService(ORG, PROFILE, BUREAU_INPUT)
    ).rejects.toThrow(AuthorizationError)
    await expect(
      getMemberDataCopyPanelService(ORG, PROFILE, 1)
    ).rejects.toThrow(AuthorizationError)
    await expect(
      recordMemberDataCopyDeliveryService(ORG, COPY, {
        deliveredOn: TODAY,
        mode: 'mail',
      })
    ).rejects.toThrow(AuthorizationError)
    expect(insertMemberDataCopyTxnDao).not.toHaveBeenCalled()
    expect(recordMemberDataCopyDeliveryDao).not.toHaveBeenCalled()
  })
})

describe.each([
  ['[BUREAU] sans surcharge', withRole('board')],
  ['[PRÉSIDENCE]', withRole('owner')],
  ['[SUPER_ADMIN]', userTestSuperAdmin as User],
])('%s — copie du bureau (critère 6, D4)', (_label, user) => {
  beforeEach(() => setupAuthUserMocked(user))

  it('couvre la fiche et les autres fiches du même titulaire', async () => {
    vi.mocked(listHolderProfilesOfAccountDao).mockResolvedValue([
      {id: PROFILE, name: 'Fiche Un'},
      {id: SECOND, name: 'Fiche Deux'},
    ])

    const result = await requestMemberDataCopyService(
      ORG,
      PROFILE,
      BUREAU_INPUT
    )

    expect(result.status).toBe('requested')
    expect(listHolderProfilesOfAccountDao).toHaveBeenCalledWith(ORG, HOLDER)
    expect(lockMemberDataCopyTxnDao).toHaveBeenCalledWith(`profile:${PROFILE}`)
    const [insert] = vi.mocked(insertMemberDataCopyTxnDao).mock.calls[0]
    expect(insert).toMatchObject({
      channel: 'mail',
      subjectMemberProfileId: PROFILE,
      memberProfileIds: [PROFILE, SECOND],
      receivedOn: '2026-12-08',
      requesterUserId: user.id,
    })
  })
})

describe('[BUREAU] copie du bureau — règles', () => {
  beforeEach(() => setupAuthUserMocked(withRole('board')))

  it('une fiche sans compte titulaire : la fiche seule', async () => {
    vi.mocked(getHolderAccountUserIdDao).mockResolvedValue(null)

    await requestMemberDataCopyService(ORG, PROFILE, BUREAU_INPUT)

    const [insert] = vi.mocked(insertMemberDataCopyTxnDao).mock.calls[0]
    expect(insert.memberProfileIds).toEqual([PROFILE])
    expect(listHolderProfilesOfAccountDao).not.toHaveBeenCalled()
  })

  it('refuse une date de réception dans le futur, ou invalide', async () => {
    for (const receivedOn of ['2026-12-11', '2026-02-30', '10/12/2026']) {
      await expect(
        requestMemberDataCopyService(ORG, PROFILE, {
          receivedOn,
          channel: 'mail',
        })
      ).rejects.toThrow(ValidationParsedZodError)
    }
    expect(insertMemberDataCopyTxnDao).not.toHaveBeenCalled()
  })

  it('une seconde demande pour la même fiche pendant une préparation : already_running', async () => {
    vi.mocked(findRunningMemberDataCopyTxnDao).mockResolvedValue(
      copyRow({channel: 'mail', status: 'requested'})
    )

    expect(
      await requestMemberDataCopyService(ORG, PROFILE, BUREAU_INPUT)
    ).toEqual({status: 'already_running'})
    expect(findRunningMemberDataCopyTxnDao).toHaveBeenCalledWith({
      subjectMemberProfileId: PROFILE,
    })
    expect(insertMemberDataCopyTxnDao).not.toHaveBeenCalled()
  })

  it('une fiche introuvable sous ce tenant : NotFoundError', async () => {
    vi.mocked(getMemberProfileByIdDao).mockResolvedValue(undefined)

    await expect(
      requestMemberDataCopyService(ORG, PROFILE, BUREAU_INPUT)
    ).rejects.toThrow(NotFoundError)
  })

  it('le panneau : couverture, copie courante et historique paginé', async () => {
    vi.mocked(listHolderProfilesOfAccountDao).mockResolvedValue([
      {id: PROFILE, name: 'Fiche Un'},
      {id: SECOND, name: 'Fiche Deux'},
    ])
    vi.mocked(listMemberDataCopiesOfProfileDao).mockResolvedValue({
      rows: [copyRow({deliveredOn: '2026-12-08', deliveryMode: 'download'})],
      total: 26,
    })

    const panel = await getMemberDataCopyPanelService(ORG, PROFILE, 2)

    expect(panel.coverage.hasHolderAccount).toBe(true)
    expect(panel.coverage.otherProfiles.map((profile) => profile.id)).toEqual([
      SECOND,
    ])
    expect(listMemberDataCopiesOfProfileDao).toHaveBeenCalledWith(PROFILE, {
      limit: 25,
      offset: 25,
    })
    expect(panel.history).toMatchObject({page: 2, pageCount: 2})
    expect(panel.history.items[0]).toMatchObject({
      channel: 'online',
      deliveryMode: 'download',
    })
  })
})

describe('retryMemberDataCopyService — relance d’un échec (choix 4)', () => {
  it('[MEMBRE] relance sa copie en échec : même ligne, nouvelle tâche', async () => {
    await setupAuthUserMocked(withRole('member'))
    vi.mocked(getMemberDataCopyDao).mockResolvedValue(
      copyRow({status: 'failed', readyAt: null})
    )
    vi.mocked(retryMemberDataCopyTxnDao).mockResolvedValue(true)

    const result = await retryMemberDataCopyService(ORG, COPY)

    expect(result.status).toBe('requested')
    expect(retryMemberDataCopyTxnDao).toHaveBeenCalledWith(COPY)
    expect(insertMemberDataCopyTxnDao).not.toHaveBeenCalled()
    expect(enqueueScheduledJobTxnDao).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: MEMBER_DATA_COPY_BUILD_JOB_KIND,
        payload: {copyId: COPY},
      })
    )
  })

  it('[MEMBRE] ne relance pas la copie d’un autre compte', async () => {
    await setupAuthUserMocked(withRole('member'))
    vi.mocked(getMemberDataCopyDao).mockResolvedValue(
      copyRow({status: 'failed', requesterUserId: HOLDER})
    )

    await expect(retryMemberDataCopyService(ORG, COPY)).rejects.toThrow(
      NotFoundError
    )
    expect(retryMemberDataCopyTxnDao).not.toHaveBeenCalled()
  })

  it('[BUREAU] une copie dont la fiche a été supprimée : refus explicite, rien n’est enfilé (m1)', async () => {
    await setupAuthUserMocked(withRole('board'))
    vi.mocked(getMemberDataCopyDao).mockResolvedValue(
      copyRow({
        status: 'failed',
        channel: 'mail',
        subjectMemberProfileId: null,
        readyAt: null,
      })
    )

    await expect(retryMemberDataCopyService(ORG, COPY)).rejects.toThrow(
      MemberDataCopySubjectDeletedError
    )
    expect(lockMemberDataCopyTxnDao).not.toHaveBeenCalled()
    expect(findRunningMemberDataCopyTxnDao).not.toHaveBeenCalled()
    expect(retryMemberDataCopyTxnDao).not.toHaveBeenCalled()
    expect(enqueueScheduledJobTxnDao).not.toHaveBeenCalled()
  })

  it('[MEMBRE] ne relance pas une copie du bureau', async () => {
    await setupAuthUserMocked(withRole('member'))
    vi.mocked(getMemberDataCopyDao).mockResolvedValue(
      copyRow({
        status: 'failed',
        channel: 'mail',
        subjectMemberProfileId: PROFILE,
      })
    )

    await expect(retryMemberDataCopyService(ORG, COPY)).rejects.toThrow(
      AuthorizationError
    )
  })
})

describe('recordMemberDataCopyDeliveryService — remise par le bureau (choix 6)', () => {
  beforeEach(async () => {
    await setupAuthUserMocked(withRole('board'))
    vi.mocked(getMemberDataCopyDao).mockResolvedValue(
      copyRow({channel: 'mail', subjectMemberProfileId: PROFILE})
    )
    vi.mocked(recordMemberDataCopyDeliveryDao).mockResolvedValue(true)
  })

  it('enregistre la date et le mode', async () => {
    expect(
      await recordMemberDataCopyDeliveryService(ORG, COPY, {
        deliveredOn: TODAY,
        mode: 'in_person',
      })
    ).toEqual({status: 'recorded'})
    expect(recordMemberDataCopyDeliveryDao).toHaveBeenCalledWith(
      expect.objectContaining({
        id: COPY,
        deliveredOn: TODAY,
        mode: 'in_person',
        byUserId: userTest.id,
      })
    )
  })

  it('refuse une remise dans le futur ou avant la réception', async () => {
    for (const deliveredOn of ['2026-12-11', '2026-12-07']) {
      await expect(
        recordMemberDataCopyDeliveryService(ORG, COPY, {
          deliveredOn,
          mode: 'mail',
        })
      ).rejects.toThrow(ValidationParsedZodError)
    }
    expect(recordMemberDataCopyDeliveryDao).not.toHaveBeenCalled()
  })

  it('refuse une seconde remise : la trace est une preuve', async () => {
    vi.mocked(getMemberDataCopyDao).mockResolvedValue(
      copyRow({
        channel: 'mail',
        subjectMemberProfileId: PROFILE,
        deliveredOn: '2026-12-09',
        deliveryMode: 'mail',
      })
    )

    expect(
      await recordMemberDataCopyDeliveryService(ORG, COPY, {
        deliveredOn: TODAY,
        mode: 'mail',
      })
    ).toEqual({status: 'already_delivered'})
    expect(recordMemberDataCopyDeliveryDao).not.toHaveBeenCalled()
  })

  it('refuse la remise d’une copie en ligne, ou pas encore prête', async () => {
    for (const row of [
      copyRow(),
      copyRow({
        channel: 'mail',
        subjectMemberProfileId: PROFILE,
        status: 'running',
      }),
    ]) {
      vi.mocked(getMemberDataCopyDao).mockResolvedValue(row)
      await expect(
        recordMemberDataCopyDeliveryService(ORG, COPY, {
          deliveredOn: TODAY,
          mode: 'mail',
        })
      ).rejects.toThrow(NotFoundError)
    }
  })
})

describe('openMemberDataCopyArchiveService — téléchargement (choix 5 et 7)', () => {
  beforeEach(() => {
    vi.mocked(openMemberDataCopyArchive).mockResolvedValue({
      stream: Readable.from(['zip']),
      byteSize: 3,
    })
  })

  it('sans session : UnauthenticatedError', async () => {
    await setupAuthUserMocked(undefined)

    await expect(openMemberDataCopyArchiveService(ORG, COPY)).rejects.toThrow(
      UnauthenticatedError
    )
  })

  it('le demandeur ouvre sa copie ; le premier téléchargement trace la livraison', async () => {
    await setupAuthUserMocked(withRole('member'))
    vi.mocked(getMemberDataCopyDao).mockResolvedValue(copyRow())

    const file = await openMemberDataCopyArchiveService(ORG, COPY)

    expect(file.fileName).toBe('copie-donnees-2026-12-08.zip')
    expect(markDownloadedMemberDataCopyDao).toHaveBeenCalledWith({
      id: COPY,
      requesterUserId: userTest.id,
      deliveredOn: TODAY,
      recordedAt: NOW,
    })
  })

  it('un téléchargement suivant ne change rien', async () => {
    await setupAuthUserMocked(withRole('member'))
    vi.mocked(getMemberDataCopyDao).mockResolvedValue(
      copyRow({deliveredOn: '2026-12-09', deliveryMode: 'download'})
    )

    await openMemberDataCopyArchiveService(ORG, COPY)

    expect(markDownloadedMemberDataCopyDao).not.toHaveBeenCalled()
  })

  it.each([
    ['un autre compte', copyRow({requesterUserId: HOLDER})],
    [
      'une copie du bureau, par un membre',
      copyRow({channel: 'mail', subjectMemberProfileId: PROFILE}),
    ],
    [
      'une copie expirée',
      copyRow({expiresAt: new Date('2026-12-09T00:00:00Z')}),
    ],
    ['une copie pas prête', copyRow({status: 'running', readyAt: null})],
  ])('%s : NotFoundError, rien n’est tracé', async (_label, row) => {
    await setupAuthUserMocked(withRole('member'))
    vi.mocked(getMemberDataCopyDao).mockResolvedValue(row)

    await expect(openMemberDataCopyArchiveService(ORG, COPY)).rejects.toThrow(
      NotFoundError
    )
    expect(markDownloadedMemberDataCopyDao).not.toHaveBeenCalled()
  })

  it('un identifiant qui n’est pas un UUID : NotFoundError', async () => {
    await setupAuthUserMocked(withRole('member'))

    await expect(openMemberDataCopyArchiveService(ORG, '../x')).rejects.toThrow(
      NotFoundError
    )
  })

  it('[BUREAU] ouvre une copie du bureau, sans tracer de livraison', async () => {
    await setupAuthUserMocked(withRole('board'))
    vi.mocked(getMemberDataCopyDao).mockResolvedValue(
      copyRow({
        channel: 'mail',
        subjectMemberProfileId: PROFILE,
        requesterUserId: HOLDER,
      })
    )

    await openMemberDataCopyArchiveService(ORG, COPY)

    expect(markDownloadedMemberDataCopyDao).not.toHaveBeenCalled()
  })

  it.each([
    ['member.note.manage', ActionIdConst.MEMBER_NOTE_MANAGE],
    ['member.profile.manage', ActionIdConst.MEMBER_PROFILE_MANAGE],
  ])(
    '[BUREAU] %s retiré : une copie du bureau prête reste introuvable (M1)',
    async (_label, actionId) => {
      await setupAuthUserMocked(withRole('board', {allowed: false, actionId}))
      vi.mocked(getMemberDataCopyDao).mockResolvedValue(
        copyRow({
          channel: 'mail',
          subjectMemberProfileId: PROFILE,
          requesterUserId: HOLDER,
        })
      )

      await expect(openMemberDataCopyArchiveService(ORG, COPY)).rejects.toThrow(
        NotFoundError
      )
      expect(openMemberDataCopyArchive).not.toHaveBeenCalled()
    }
  )
})

describe('session à la place d’un compte — auteur effectif et livraison (s41, ADR 090)', () => {
  const SUPPORT = {id: 'superadmin', name: 'Zoé Support'}
  const actingScopes: (string | undefined)[] = []

  const actingAs = (impersonator?: {id: string; name: string}) =>
    vi.mocked(getActingContext).mockImplementation(async () => {
      actingScopes.push(scope.current)
      const user = await getAuthUser()
      return user ? {user, impersonator} : undefined
    })

  beforeEach(() => {
    actingScopes.length = 0
  })

  afterEach(() => {
    vi.mocked(getActingContext).mockReset()
  })

  it('[BUREAU] demande de copie à la place du bureau : le SuperAdmin est le demandeur, lu hors scope', async () => {
    await setupAuthUserMocked(withRole('board'))
    actingAs(SUPPORT)

    await requestMemberDataCopyService(ORG, PROFILE, BUREAU_INPUT)

    const [insert] = vi.mocked(insertMemberDataCopyTxnDao).mock.calls[0]
    expect(insert).toMatchObject({requesterUserId: SUPPORT.id})
    expect(actingScopes).toEqual([undefined])
  })

  it('[BUREAU] remise enregistrée à la place du bureau : le SuperAdmin est l’auteur, lu hors scope', async () => {
    await setupAuthUserMocked(withRole('board'))
    actingAs(SUPPORT)
    vi.mocked(getMemberDataCopyDao).mockResolvedValue(
      copyRow({channel: 'mail', subjectMemberProfileId: PROFILE})
    )
    vi.mocked(recordMemberDataCopyDeliveryDao).mockResolvedValue(true)

    await recordMemberDataCopyDeliveryService(ORG, COPY, {
      deliveredOn: TODAY,
      mode: 'mail',
    })

    expect(recordMemberDataCopyDeliveryDao).toHaveBeenCalledWith(
      expect.objectContaining({byUserId: SUPPORT.id})
    )
    expect(actingScopes).toEqual([undefined])
  })

  it('[MEMBRE] demande en ligne à la place du membre : le demandeur reste le compte vu (clé fonctionnelle)', async () => {
    await setupAuthUserMocked(withRole('member'))
    actingAs(SUPPORT)

    await requestMyDataCopyService(ORG)

    const [insert] = vi.mocked(insertMemberDataCopyTxnDao).mock.calls[0]
    expect(insert).toMatchObject({requesterUserId: userTest.id})
  })

  it('[MEMBRE] téléchargement à la place du membre : l’archive est rendue, la livraison n’est pas posée', async () => {
    await setupAuthUserMocked(withRole('member'))
    actingAs(SUPPORT)
    vi.mocked(openMemberDataCopyArchive).mockResolvedValue({
      stream: Readable.from(['zip']),
      byteSize: 3,
    })
    vi.mocked(getMemberDataCopyDao).mockResolvedValue(copyRow())

    const file = await openMemberDataCopyArchiveService(ORG, COPY)

    expect(file.fileName).toBe('copie-donnees-2026-12-08.zip')
    expect(markDownloadedMemberDataCopyDao).not.toHaveBeenCalled()
    expect(actingScopes).toEqual([undefined])
  })

  it('[MEMBRE] hors session à la place : le premier téléchargement pose la livraison', async () => {
    await setupAuthUserMocked(withRole('member'))
    actingAs()
    vi.mocked(openMemberDataCopyArchive).mockResolvedValue({
      stream: Readable.from(['zip']),
      byteSize: 3,
    })
    vi.mocked(getMemberDataCopyDao).mockResolvedValue(copyRow())

    await openMemberDataCopyArchiveService(ORG, COPY)

    expect(markDownloadedMemberDataCopyDao).toHaveBeenCalledWith(
      expect.objectContaining({requesterUserId: userTest.id})
    )
  })
})
