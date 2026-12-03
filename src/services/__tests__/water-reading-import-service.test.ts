import {beforeEach, describe, expect, it, vi} from 'vitest'

/**
 * Base simulee de l'import des releves d'eau (s17) : parcelles a compteur,
 * periodes de propriete et releves deja enregistres. Chaque `withTenant`
 * racine est une transaction comptee ; l'insertion applique la cle unique
 * `(compteur, date)` comme le ferait `ON CONFLICT DO NOTHING`.
 */
type StoredReading = {
  organizationId: string
  parcelId: string
  meterNumber: string
  readOn: string
  indexValue: number
  isEstimated: boolean
}

const db = vi.hoisted(() => ({
  readings: [] as StoredReading[],
  transactions: 0,
  failOnMeter: undefined as string | undefined,
}))

vi.mock('@/db/tenant-scope', () => ({
  withTenant: vi.fn(
    async (_organizationId: string, callback: () => unknown) => {
      db.transactions += 1
      return callback()
    }
  ),
}))
vi.mock('@/db/repositories/water-reading-repository', () => ({
  listWaterReadingsByMetersDao: vi.fn(async (meters: string[]) =>
    db.readings.filter((reading) => meters.includes(reading.meterNumber))
  ),
  insertWaterReadingsTxnDao: vi.fn(async (rows: StoredReading[]) => {
    if (rows.some((row) => row.meterNumber === db.failOnMeter)) {
      throw new Error('écriture impossible')
    }
    const fresh = rows.filter(
      (row) =>
        !db.readings.some(
          (stored) =>
            stored.meterNumber === row.meterNumber &&
            stored.readOn === row.readOn
        )
    )
    db.readings.push(...fresh)
    return fresh.length
  }),
}))
vi.mock('@/db/repositories/parcel-ownership-repository', () => ({
  listParcelsWithMeterDao: vi.fn(),
  listOwnershipPeriodsByParcelsDao: vi.fn(),
}))
vi.mock('@/db/repositories/organization-repository', () => ({
  getOrganizationByIdDao: vi.fn(),
  getOrganizationBoardEmailsDao: vi.fn(),
}))
vi.mock('../association-settings-service', () => ({
  getAssociationSettingsService: vi.fn(async () => ({})),
}))
vi.mock('../email-service', () => ({
  sendWaterReadingsReportEmailService: vi.fn(),
}))

import {
  getOrganizationBoardEmailsDao,
  getOrganizationByIdDao,
} from '@/db/repositories/organization-repository'
import {
  listOwnershipPeriodsByParcelsDao,
  listParcelsWithMeterDao,
} from '@/db/repositories/parcel-ownership-repository'
import {insertWaterReadingsTxnDao} from '@/db/repositories/water-reading-repository'
import {logger} from '@/lib/logger'

import {sendWaterReadingsReportEmailService} from '../email-service'
import {AuthorizationError} from '../errors/authorization-error'
import {ValidationParsedZodError} from '../errors/validation-error'
import {UserOrganizationRoleConst} from '../types/domain/auth-types'
import {OrganizationRole} from '../types/domain/organization-types'
import {User} from '../types/domain/user-types'
import {
  canImportWaterReadingsService,
  importWaterReadingsService,
} from '../water-reading-import-service'
import {setupAuthUserMocked} from './helper-service-test'
import {userTest, userTestSuperAdmin} from './service-test-data'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const OTHER_ORG_ID = '22222222-2222-4222-8222-222222222222'

/** Donnees fictives : aucun nom, compteur ni parcelle reels. */
const OWNER_NAME = 'Propriétaire Secret'
const PARCELS = [
  {id: 'parcel-1', number: 'ZZ 1', meterNumber: '99XX000001'},
  {id: 'parcel-2', number: 'ZZ 2', meterNumber: '99XX000002'},
]

const withRole = (role: OrganizationRole, organizationId = ORG_ID): User => ({
  ...userTest,
  organizations: [
    {
      id: `${organizationId}-${role}`,
      organizationId,
      userId: userTest.id,
      role,
      createdAt: new Date(),
    },
  ],
})

const csv = (...lines: string[]) =>
  new TextEncoder().encode(
    ['Parcelle;N° compteur;Index 10/01/2026;Index 10/07/2026', ...lines].join(
      '\n'
    )
  )

const FILE = csv(
  'ZZ 1;99XX000001;10;20',
  'ZZ 2;99XX000002;5;8',
  'ZZ 9;99XX000009;1;2'
)

const run = (content: Uint8Array = FILE) =>
  importWaterReadingsService({
    organizationId: ORG_ID,
    content,
    fileName: 'releves-eau.csv',
  })

beforeEach(() => {
  vi.clearAllMocks()
  db.readings = []
  db.transactions = 0
  db.failOnMeter = undefined
  setupAuthUserMocked(withRole(UserOrganizationRoleConst.ADMIN))
  vi.mocked(listParcelsWithMeterDao).mockResolvedValue(PARCELS)
  vi.mocked(listOwnershipPeriodsByParcelsDao).mockResolvedValue([
    {
      id: 'period-1',
      parcelId: 'parcel-1',
      memberProfileId: 'profile-1',
      memberName: OWNER_NAME,
      startsOn: '2000-01-01',
      endsOn: null,
    },
  ])
  vi.mocked(getOrganizationByIdDao).mockResolvedValue({
    id: ORG_ID,
    name: 'Rives Vertes',
    domain: 'rives-vertes.test',
    identityLogoKey: null,
  } as never)
  vi.mocked(getOrganizationBoardEmailsDao).mockResolvedValue([
    'bureau@rives-vertes.test',
    'presidence@rives-vertes.test',
  ])
  vi.mocked(sendWaterReadingsReportEmailService).mockResolvedValue([
    {status: 'sent'},
    {status: 'sent'},
  ])
})

describe('[ORGANIZATION BOARD] importWaterReadingsService (s17)', () => {
  it('enregistre les relevés, met de côté le compteur inconnu et rend le bilan', async () => {
    const result = await run()

    expect(result).toMatchObject({
      status: 'imported',
      report: {
        linesRead: 3,
        linesImported: 2,
        linesRejected: 1,
        readingsRecorded: 4,
        readingsAlreadyPresent: 0,
        membersConcerned: 1,
        period: {from: '2026-01-10', to: '2026-07-10'},
      },
      email: {status: 'sent', recipients: 2},
    })
    expect(db.readings).toHaveLength(4)
    expect(db.readings[0]).toMatchObject({
      organizationId: ORG_ID,
      parcelId: 'parcel-1',
      meterNumber: '99XX000001',
      readOn: '2026-01-10',
      indexValue: 10,
      isEstimated: false,
    })
  })

  it('réimporter le même fichier ne crée aucun doublon (critère 5)', async () => {
    await run()
    const second = await run()

    expect(db.readings).toHaveLength(4)
    expect(second).toMatchObject({
      status: 'imported',
      report: {readingsRecorded: 0, readingsAlreadyPresent: 4},
    })
  })

  it('une transaction pour lire, puis une par ligne à écrire', async () => {
    await run()

    expect(db.transactions).toBe(3)
  })

  it('une ligne en échec n’arrête pas les suivantes et reste mise de côté', async () => {
    db.failOnMeter = '99XX000001'

    const result = await run()

    expect(db.readings.map((reading) => reading.meterNumber)).toEqual([
      '99XX000002',
      '99XX000002',
    ])
    expect(result).toMatchObject({
      status: 'imported',
      report: {linesImported: 1, linesRejected: 2},
    })
    if (result.status !== 'imported') throw new Error(result.status)
    expect(result.report.rejections.map((r) => r.reason)).toEqual([
      'write_failed',
      'unknown_meter',
    ])
  })

  it('envoie le rapport au Bureau et à la Présidence, hors transaction', async () => {
    await run()

    expect(sendWaterReadingsReportEmailService).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: ORG_ID,
        recipients: [
          'bureau@rives-vertes.test',
          'presidence@rives-vertes.test',
        ],
        fileName: 'releves-eau.csv',
        importUrl: expect.stringMatching(
          /^https?:\/\/rives-vertes\.test(:\d+)?\/bureau\/proprietaires\/releves-eau$/
        ),
        association: expect.objectContaining({name: 'Rives Vertes'}),
      })
    )
  })

  it('rend un email reporté avec sa date', async () => {
    vi.mocked(sendWaterReadingsReportEmailService).mockResolvedValue([
      {status: 'sent'},
      {status: 'deferred', until: '2026-12-03'},
    ])

    const result = await run()

    expect(result).toMatchObject({
      email: {status: 'deferred', until: '2026-12-03', recipients: 2},
    })
  })

  it('un échec d’email ne défait pas l’import ni le rapport', async () => {
    vi.mocked(sendWaterReadingsReportEmailService).mockRejectedValue(
      new Error('transport en panne')
    )

    const result = await run()

    expect(db.readings).toHaveLength(4)
    expect(result).toMatchObject({
      status: 'imported',
      report: {readingsRecorded: 4},
      email: {status: 'failed'},
    })
  })

  it('sans compte Bureau ni Présidence, n’envoie rien et le dit', async () => {
    vi.mocked(getOrganizationBoardEmailsDao).mockResolvedValue([])

    const result = await run()

    expect(sendWaterReadingsReportEmailService).not.toHaveBeenCalled()
    expect(result).toMatchObject({email: {status: 'no_recipient'}})
  })

  it('refuse un fichier sans colonne requise avant toute écriture ni email', async () => {
    const result = await run(
      new TextEncoder().encode('Parcelle;Compteur\nZZ 1;99XX000001')
    )

    expect(result).toEqual({
      status: 'file_refused',
      reason: 'missing_columns',
      missingColumns: ['N° compteur', 'Index jj/mm/aaaa'],
    })
    expect(insertWaterReadingsTxnDao).not.toHaveBeenCalled()
    expect(listParcelsWithMeterDao).not.toHaveBeenCalled()
    expect(sendWaterReadingsReportEmailService).not.toHaveBeenCalled()
  })

  it('refuse un fichier illisible', async () => {
    const result = await run(new Uint8Array([0, 1, 2]))

    expect(result).toEqual({status: 'file_refused', reason: 'binary'})
  })

  it('refuse un fichier trop long', async () => {
    const lines = Array.from({length: 2001}, (_, index) => `ZZ 1;M${index};1;2`)

    const result = await run(csv(...lines))

    expect(result).toEqual({
      status: 'file_refused',
      reason: 'too_many_lines',
      maxLines: 2000,
    })
    expect(insertWaterReadingsTxnDao).not.toHaveBeenCalled()
  })

  it('le journal ne reçoit que des comptages', async () => {
    const info = vi.spyOn(logger, 'info')

    await run()

    const logged = JSON.stringify(info.mock.calls)
    expect(logged).not.toContain(OWNER_NAME)
    expect(logged).not.toContain('99XX')
    expect(logged).not.toContain('ZZ 1')
  })

  it('valide l’entrée', async () => {
    await expect(
      importWaterReadingsService({
        organizationId: 'pas-un-uuid',
        content: FILE,
        fileName: 'releves-eau.csv',
      })
    ).rejects.toThrow(ValidationParsedZodError)
  })
})

describe('garde de l’import des relevés (s17)', () => {
  it('[ORGANIZATION OWNER] autorise la présidence', async () => {
    setupAuthUserMocked(withRole(UserOrganizationRoleConst.OWNER))
    await expect(run()).resolves.toMatchObject({status: 'imported'})
  })

  it('[SUPER_ADMIN] autorise le SuperAdmin', async () => {
    setupAuthUserMocked(userTestSuperAdmin)
    await expect(canImportWaterReadingsService(ORG_ID)).resolves.toBe(true)
  })

  it('[ORGANIZATION MEMBER] refuse un membre avant toute lecture', async () => {
    setupAuthUserMocked(withRole(UserOrganizationRoleConst.MEMBER))

    await expect(run()).rejects.toThrow(AuthorizationError)
    expect(listParcelsWithMeterDao).not.toHaveBeenCalled()
    expect(insertWaterReadingsTxnDao).not.toHaveBeenCalled()
  })

  it('[OTHER ORGANIZATION BOARD] refuse le bureau d’une autre association', async () => {
    setupAuthUserMocked(withRole(UserOrganizationRoleConst.ADMIN, OTHER_ORG_ID))

    await expect(run()).rejects.toThrow(AuthorizationError)
  })

  it('[PUBLIC] refuse un visiteur', async () => {
    setupAuthUserMocked(undefined)

    await expect(run()).rejects.toThrow(AuthorizationError)
    await expect(canImportWaterReadingsService(ORG_ID)).resolves.toBe(false)
  })

  it('canImportWaterReadingsService refuse un identifiant invalide', async () => {
    await expect(canImportWaterReadingsService('x')).resolves.toBe(false)
  })
})
