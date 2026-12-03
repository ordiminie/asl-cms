import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('@/db/tenant-scope', () => ({
  withTenant: vi.fn(async (_organizationId: string, callback: () => unknown) =>
    callback()
  ),
}))
vi.mock('@/db/repositories/member-profile-repository', () => ({}))
vi.mock('@/db/repositories/parcel-ownership-repository', () => ({
  getCurrentParcelsByMemberDao: vi.fn(async () => []),
  getMemberFormerParcelsDao: vi.fn(async () => []),
  listOwnershipPeriodsByProfilesDao: vi.fn(async () => []),
}))
vi.mock('@/db/repositories/water-reading-repository', () => ({
  listWaterReadingsForMemberProfileDao: vi.fn(async () => []),
}))
vi.mock('@/db/repositories/billing-sync-state-repository', () => ({
  getBillingSyncStateDao: vi.fn(),
}))
vi.mock('@/db/repositories/member-invoice-repository', () => ({
  getInvoiceByIdDao: vi.fn(),
}))
vi.mock('@/lib/pennylane/pennylane-client.server', () => ({
  getPennylaneClient: vi.fn(),
}))
vi.mock('../member-profile-access-service', () => ({
  getMyAccessibleProfiles: vi.fn(),
}))
vi.mock('../association-settings-service', () => ({
  getAssociationSettingsService: vi.fn(),
}))
vi.mock('../billing/resolve-member-billing-provider', () => ({
  resolveMemberBillingProvider: vi.fn(),
}))

import {
  getCurrentParcelsByMemberDao,
  getMemberFormerParcelsDao,
} from '@/db/repositories/parcel-ownership-repository'
import {
  listWaterReadingsForMemberProfileDao,
  type MemberWaterReadingRow,
} from '@/db/repositories/water-reading-repository'

import {AuthorizationError} from '../errors/authorization-error'
import {ValidationParsedZodError} from '../errors/validation-error'
import {getMyAccessibleProfiles} from '../member-profile-access-service'
import {getMyWaterConsumptionService} from '../member-space-service'
import {setupAuthUserMocked} from './helper-service-test'
import {userTest} from './service-test-data'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const PROFILE_A = '33333333-3333-4333-8333-333333333333'
const PROFILE_SCI = '55555555-5555-4555-8555-555555555555'
const PROFILE_SOLD = '66666666-6666-4666-8666-666666666666'
const ACCOUNT_NAME = userTest.name

type Accessible = Awaited<ReturnType<typeof getMyAccessibleProfiles>>[number]

const profile = (
  id: string,
  name: string,
  access: Record<string, string> = {status: 'owner'}
) =>
  ({
    id,
    name,
    pennylaneCustomerId: null,
    currentParcelNumbers: [],
    access,
  }) as unknown as Accessible

const row = (
  readOn: string,
  indexValue: number,
  overrides: Partial<MemberWaterReadingRow> = {}
): MemberWaterReadingRow => ({
  parcelId: 'parcel-12',
  parcelNumber: '12',
  meterNumber: '00TS000012',
  readOn,
  indexValue,
  isEstimated: false,
  ...overrides,
})

const readingsByProfile = (
  map: Record<string, MemberWaterReadingRow[]>
): void => {
  vi.mocked(listWaterReadingsForMemberProfileDao).mockImplementation(
    async (id) => map[id] ?? []
  )
}

const currentParcelsByProfile = (
  map: Record<string, {number: string; meterNumber: string | null}[]>
): void => {
  vi.mocked(getCurrentParcelsByMemberDao).mockImplementation(async (id) =>
    (map[id] ?? []).map((parcel) => ({
      parcelId: `parcel-${parcel.number}`,
      startsOn: '2010-01-01',
      ...parcel,
    }))
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  setupAuthUserMocked(userTest)
  vi.mocked(getMyAccessibleProfiles).mockResolvedValue([
    profile(PROFILE_A, ACCOUNT_NAME),
  ])
  readingsByProfile({})
  currentParcelsByProfile({})
  vi.mocked(getMemberFormerParcelsDao).mockResolvedValue([])
})

describe('getMyWaterConsumptionService — « Ma consommation d’eau » (s18)', () => {
  it('[PUBLIC] sans session : refus, sans lecture', async () => {
    setupAuthUserMocked(undefined)

    await expect(getMyWaterConsumptionService(ORG_ID)).rejects.toThrow(
      AuthorizationError
    )
    expect(getMyAccessibleProfiles).not.toHaveBeenCalled()
    expect(listWaterReadingsForMemberProfileDao).not.toHaveBeenCalled()
  })

  it('refuse un identifiant d’association invalide', async () => {
    await expect(getMyWaterConsumptionService('pas-un-uuid')).rejects.toThrow(
      ValidationParsedZodError
    )
    expect(listWaterReadingsForMemberProfileDao).not.toHaveBeenCalled()
  })

  it('un compte sans fiche dans l’association : rien, sans lire de relevé', async () => {
    vi.mocked(getMyAccessibleProfiles).mockResolvedValue([])

    expect(await getMyWaterConsumptionService(ORG_ID)).toBeUndefined()
    expect(listWaterReadingsForMemberProfileDao).not.toHaveBeenCalled()
  })

  it('critère 3 : ne lit que les fiches du compte, jamais un identifiant venu de l’appelant', async () => {
    vi.mocked(getMyAccessibleProfiles).mockResolvedValue([
      profile(PROFILE_A, ACCOUNT_NAME),
      profile(PROFILE_SCI, 'SCI Fictive'),
    ])

    await getMyWaterConsumptionService(ORG_ID)

    expect(getMyAccessibleProfiles).toHaveBeenCalledWith(ORG_ID, userTest.id)
    const asked = vi
      .mocked(listWaterReadingsForMemberProfileDao)
      .mock.calls.map(([id]) => id)
    expect(asked.toSorted()).toEqual([PROFILE_A, PROFILE_SCI].toSorted())
  })

  it('critère 1 : les relevés d’un terrain par année, avec la consommation de la période', async () => {
    readingsByProfile({
      [PROFILE_A]: [row('2025-08-08', 380), row('2026-02-03', 483)],
    })
    currentParcelsByProfile({
      [PROFILE_A]: [{number: '12', meterNumber: '00TS000012'}],
    })

    const result = await getMyWaterConsumptionService(ORG_ID)

    expect(result).toEqual({
      status: 'ready',
      landCount: 1,
      hasAnyReading: true,
      meters: [
        expect.objectContaining({
          meterNumber: '00TS000012',
          parcelNumbers: ['12'],
          years: [
            {
              year: 2026,
              readings: [
                expect.objectContaining({
                  consumption: 103,
                  since: '2025-08-08',
                }),
              ],
            },
            {
              year: 2025,
              readings: [expect.objectContaining({consumption: null})],
            },
          ],
        }),
      ],
    })
  })

  it('s57 : sur une fiche en délai, les relevés du jour de la vente et d’après sont écartés', async () => {
    vi.mocked(getMyAccessibleProfiles).mockResolvedValue([
      profile(PROFILE_SOLD, ACCOUNT_NAME, {
        status: 'grace',
        soldOn: '2026-01-15',
        closesOn: '2026-07-15',
      }),
    ])
    readingsByProfile({
      [PROFILE_SOLD]: [
        row('2025-08-08', 380),
        row('2026-01-14', 400),
        row('2026-01-15', 401),
        row('2026-02-03', 483),
      ],
    })
    vi.mocked(getMemberFormerParcelsDao).mockResolvedValue([
      {number: '12', startsOn: '2010-01-01', endsOn: '2026-01-15'},
    ])

    const result = await getMyWaterConsumptionService(ORG_ID)

    if (result?.status !== 'ready') throw new Error('lecture attendue')
    const [meter] = result.meters
    expect(meter.soldOn).toBe('2026-01-15')
    expect(
      meter.years.flatMap(({readings}) => readings.map(({readOn}) => readOn))
    ).toEqual(['2026-01-14', '2025-08-08'])
  })

  it('s57 : une fiche fermée, absente des fiches accessibles, n’est jamais lue', async () => {
    readingsByProfile({
      [PROFILE_A]: [row('2025-08-08', 380)],
      [PROFILE_SOLD]: [row('2019-07-10', 156, {meterNumber: '00TS000009'})],
    })

    const result = await getMyWaterConsumptionService(ORG_ID)

    if (result?.status !== 'ready') throw new Error('lecture attendue')
    expect(result.meters.map(({meterNumber}) => meterNumber)).toEqual([
      '00TS000012',
    ])
    expect(listWaterReadingsForMemberProfileDao).not.toHaveBeenCalledWith(
      PROFILE_SOLD
    )
  })

  it('critère 2 : deux fiches donnent deux terrains, dans l’ordre de « Mes terrains », sans total', async () => {
    vi.mocked(getMyAccessibleProfiles).mockResolvedValue([
      profile(PROFILE_SCI, 'SCI Fictive'),
      profile(PROFILE_A, ACCOUNT_NAME),
    ])
    readingsByProfile({
      [PROFILE_A]: [row('2025-08-08', 380)],
      [PROFILE_SCI]: [
        row('2025-08-08', 40, {parcelNumber: '31', meterNumber: '00TS000031'}),
      ],
    })

    const result = await getMyWaterConsumptionService(ORG_ID)

    if (result?.status !== 'ready') throw new Error('lecture attendue')
    expect(result.landCount).toBe(2)
    expect(
      result.meters.map(({meterNumber, holderName}) => [
        meterNumber,
        holderName,
      ])
    ).toEqual([
      ['00TS000031', 'SCI Fictive'],
      ['00TS000012', null],
    ])
    expect(Object.keys(result)).not.toContain('total')
  })

  it('critère 5 : aucun relevé nulle part, `hasAnyReading` est faux', async () => {
    currentParcelsByProfile({
      [PROFILE_A]: [{number: '12', meterNumber: '00TS000012'}],
    })

    const result = await getMyWaterConsumptionService(ORG_ID)

    expect(result).toEqual(
      expect.objectContaining({status: 'ready', hasAnyReading: false})
    )
  })

  it('aucun identifiant de fiche ni de parcelle dans ce que voit le membre', async () => {
    readingsByProfile({[PROFILE_A]: [row('2025-08-08', 380)]})

    const serialized = JSON.stringify(
      await getMyWaterConsumptionService(ORG_ID)
    )

    expect(serialized).not.toContain(PROFILE_A)
    expect(serialized).not.toContain('parcel-12')
  })
})
