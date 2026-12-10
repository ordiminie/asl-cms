import {beforeEach, describe, expect, it, vi} from 'vitest'

const state = vi.hoisted(() => ({
  scope: undefined as string | undefined,
  scopes: [] as (string | undefined)[],
}))

vi.mock('server-only', () => ({}))
vi.mock('@/db/tenant-scope', () => ({
  withTenant: vi.fn(async (organizationId: string, callback: () => unknown) => {
    const previous = state.scope
    state.scope = organizationId
    try {
      return await callback()
    } finally {
      state.scope = previous
    }
  }),
  withRlsBypass: vi.fn(() => {
    throw new Error('withRlsBypass interdit dans la copie de membre')
  }),
}))
vi.mock('@/db/repositories/member-data-copy-source-repository', () => {
  const scoped =
    <T>(value: T) =>
    async () => {
      state.scopes.push(state.scope)
      return value
    }
  return {
    listCopyOwnershipPeriodsDao: vi.fn(scoped([])),
    listCopyWaterReadingsDao: vi.fn(scoped([])),
    listCopyInvoicesDao: vi.fn(scoped([])),
    listCopyDocumentsDao: vi.fn(scoped([])),
    listCopyIncidentReportIdsDao: vi.fn(scoped([])),
    listCopyCampaignKeysDao: vi.fn(
      scoped({campaignIds: [], campaignRecipientIds: []})
    ),
    listCopyRecipientGroupIdsDao: vi.fn(scoped([])),
    listCopyAccountsDao: vi.fn(scoped([])),
    readScopedTablePageDao: vi.fn(scoped([])),
  }
})
vi.mock('@/db/repositories/data-export-source-repository', () => ({
  listForcedRlsTablesDao: vi.fn(),
}))

import {
  listCopyCampaignKeysDao,
  listCopyDocumentsDao,
  listCopyIncidentReportIdsDao,
  listCopyInvoicesDao,
  listCopyOwnershipPeriodsDao,
  listCopyRecipientGroupIdsDao,
  listCopyWaterReadingsDao,
} from '@/db/repositories/member-data-copy-source-repository'
import {withRlsBypass} from '@/db/tenant-scope'

import {resolveMemberCopyScope} from '../member-data-copy-build-service'

const ORG = '11111111-1111-4111-8111-111111111111'
const ACCOUNT = '22222222-2222-4222-8222-222222222222'
const OWNED = 'a0000000-0000-4000-8000-000000000001'
const SOLD = 'a0000000-0000-4000-8000-000000000002'
const SALE_DAY = '2026-10-14'

beforeEach(() => {
  vi.clearAllMocks()
  state.scopes = []
  vi.mocked(listCopyOwnershipPeriodsDao).mockImplementation(async () => {
    state.scopes.push(state.scope)
    return [
      {
        memberProfileId: OWNED,
        parcelId: 'p-owned',
        number: '12',
        startsOn: '2020-01-01',
        endsOn: null,
      },
      {
        memberProfileId: SOLD,
        parcelId: 'p-sold',
        number: '31',
        startsOn: '2018-01-01',
        endsOn: SALE_DAY,
      },
    ]
  })
  vi.mocked(listCopyWaterReadingsDao).mockImplementation(async () => {
    state.scopes.push(state.scope)
    return [
      {id: 'w-owned', memberProfileId: OWNED, readOn: '2026-11-01'},
      {id: 'w-sold-before', memberProfileId: SOLD, readOn: '2026-10-13'},
      {id: 'w-sold-day', memberProfileId: SOLD, readOn: SALE_DAY},
    ]
  })
  vi.mocked(listCopyInvoicesDao).mockImplementation(async () => {
    state.scopes.push(state.scope)
    return [
      {id: 'i-before', memberProfileId: SOLD, issuedOn: '2026-01-01'},
      {id: 'i-day', memberProfileId: SOLD, issuedOn: SALE_DAY},
      {id: 'i-owned', memberProfileId: OWNED, issuedOn: '2026-11-20'},
    ]
  })
  vi.mocked(listCopyDocumentsDao).mockImplementation(async () => {
    state.scopes.push(state.scope)
    return [
      {id: 'd-before', memberProfileId: SOLD, documentDate: '2026-02-01'},
      {id: 'd-after', memberProfileId: SOLD, documentDate: '2026-11-01'},
    ]
  })
  vi.mocked(listCopyIncidentReportIdsDao).mockImplementation(async () => {
    state.scopes.push(state.scope)
    return ['r1']
  })
  vi.mocked(listCopyCampaignKeysDao).mockImplementation(async () => {
    state.scopes.push(state.scope)
    return {campaignIds: ['c1'], campaignRecipientIds: ['cr1']}
  })
  vi.mocked(listCopyRecipientGroupIdsDao).mockImplementation(async () => {
    state.scopes.push(state.scope)
    return ['g1']
  })
})

describe('resolveMemberCopyScope — ensembles de clés de la copie (s40, ADR 088)', () => {
  it('un proche : aucune fiche, seulement son compte, sans aucune lecture de table', async () => {
    vi.mocked(listCopyOwnershipPeriodsDao).mockResolvedValue([])
    vi.mocked(listCopyWaterReadingsDao).mockResolvedValue([])
    vi.mocked(listCopyInvoicesDao).mockResolvedValue([])
    vi.mocked(listCopyDocumentsDao).mockResolvedValue([])
    vi.mocked(listCopyIncidentReportIdsDao).mockResolvedValue([])
    vi.mocked(listCopyCampaignKeysDao).mockResolvedValue({
      campaignIds: [],
      campaignRecipientIds: [],
    })
    vi.mocked(listCopyRecipientGroupIdsDao).mockResolvedValue([])

    const keys = await resolveMemberCopyScope(ORG, {
      profiles: [],
      accountUserIds: [ACCOUNT],
    })

    expect(keys.accounts).toEqual([ACCOUNT])
    for (const keySet of [
      'profiles',
      'parcels',
      'waterReadings',
      'invoices',
      'documents',
      'incidentReports',
      'campaigns',
      'campaignRecipients',
      'recipientGroups',
    ] as const) {
      expect(keys[keySet], keySet).toEqual([])
    }
  })

  it('une fiche en délai : relevé, facture et document du jour de la vente ou après écartés', async () => {
    const keys = await resolveMemberCopyScope(ORG, {
      profiles: [
        {id: OWNED, cutoffDay: null},
        {id: SOLD, cutoffDay: SALE_DAY},
      ],
      accountUserIds: [ACCOUNT],
    })

    expect(keys.profiles).toEqual([OWNED, SOLD])
    expect(keys.parcels).toEqual(['p-owned', 'p-sold'])
    expect(keys.waterReadings).toEqual(['w-owned', 'w-sold-before'])
    expect(keys.invoices).toEqual(['i-before', 'i-owned'])
    expect(keys.documents).toEqual(['d-before'])
    expect(keys.incidentReports).toEqual(['r1'])
    expect(keys.campaigns).toEqual(['c1'])
    expect(keys.campaignRecipients).toEqual(['cr1'])
    expect(keys.recipientGroups).toEqual(['g1'])
  })

  it('la copie du bureau : aucune coupure', async () => {
    const keys = await resolveMemberCopyScope(ORG, {
      profiles: [
        {id: OWNED, cutoffDay: null},
        {id: SOLD, cutoffDay: null},
      ],
      accountUserIds: [],
    })

    expect(keys.waterReadings).toEqual([
      'w-owned',
      'w-sold-before',
      'w-sold-day',
    ])
    expect(keys.invoices).toEqual(['i-before', 'i-day', 'i-owned'])
    expect(keys.documents).toEqual(['d-before', 'd-after'])
    expect(keys.accounts).toEqual([])
  })

  it('chaque lecture se fait sous le scope de l’association, jamais en contournement', async () => {
    await resolveMemberCopyScope(ORG, {
      profiles: [{id: OWNED, cutoffDay: null}],
      accountUserIds: [ACCOUNT],
    })

    expect(state.scopes.length).toBeGreaterThanOrEqual(7)
    expect(new Set(state.scopes)).toEqual(new Set([ORG]))
    expect(withRlsBypass).not.toHaveBeenCalled()
  })
})
