import {mkdtemp, readdir, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {Readable} from 'node:stream'

import {unzipSync} from 'fflate'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'

const state = vi.hoisted(() => ({
  scope: undefined as string | undefined,
  root: '',
  withTenantCalls: 0,
}))

vi.mock('@/db/tenant-scope', () => ({
  withTenant: vi.fn(async (organizationId: string, callback: () => unknown) => {
    state.withTenantCalls += 1
    const previous = state.scope
    state.scope = organizationId
    try {
      return await callback()
    } finally {
      state.scope = previous
    }
  }),
}))
vi.mock('@/db/repositories/data-export-source-repository', () => ({
  listForcedRlsTablesDao: vi.fn(),
}))
vi.mock('@/db/repositories/member-data-copy-source-repository', () => ({
  listCopyOwnershipPeriodsDao: vi.fn(),
  listCopyWaterReadingsDao: vi.fn(),
  listCopyInvoicesDao: vi.fn(),
  listCopyDocumentsDao: vi.fn(),
  listCopyIncidentReportIdsDao: vi.fn(),
  listCopyCampaignKeysDao: vi.fn(),
  listCopyRecipientGroupIdsDao: vi.fn(),
  listCopyAccountsDao: vi.fn(),
  readScopedTablePageDao: vi.fn(),
}))
vi.mock('@/db/repositories/organization-repository', () => ({
  getOrganizationByIdDao: vi.fn(),
}))
vi.mock('@/lib/files/storage/local-storage', () => ({
  openLocalStorageReadStream: vi.fn(),
}))
vi.mock('@/lib/data-export/archive-storage', async (importOriginal) => {
  const original =
    await importOriginal<typeof import('@/lib/data-export/archive-storage')>()
  return {
    ...original,
    memberDataCopyArchivePathOf: (organizationId: string, copyId: string) =>
      original.memberDataCopyArchivePathOf(organizationId, copyId, state.root),
  }
})

import {getTranslations} from 'next-intl/server'

import {listForcedRlsTablesDao} from '@/db/repositories/data-export-source-repository'
import {
  listCopyAccountsDao,
  listCopyCampaignKeysDao,
  listCopyDocumentsDao,
  listCopyIncidentReportIdsDao,
  listCopyInvoicesDao,
  listCopyOwnershipPeriodsDao,
  listCopyRecipientGroupIdsDao,
  listCopyWaterReadingsDao,
  readScopedTablePageDao,
} from '@/db/repositories/member-data-copy-source-repository'
import {getOrganizationByIdDao} from '@/db/repositories/organization-repository'
import {openLocalStorageReadStream} from '@/lib/files/storage/local-storage'

import messages from '../../../messages/fr.json'
import {
  buildMemberDataCopyArchiveService,
  type MemberCopyBuildScope,
} from '../member-data-copy-build-service'
import type {
  ExportCatalogTable,
  ExportRow,
} from '../types/domain/data-export-types'

const ORG = '11111111-1111-4111-8111-111111111111'
const COPY = '22222222-2222-4222-8222-222222222222'
const ACCOUNT = '33333333-3333-4333-8333-333333333333'
const ONE = 'a0000000-0000-4000-8000-000000000001'
const SOLD = 'a0000000-0000-4000-8000-000000000002'
const OTHER = 'b0000000-0000-4000-8000-000000000009'
const PARCEL = 'c0000000-0000-4000-8000-000000000001'
const DOC_KEPT = 'd0000000-0000-4000-8000-000000000001'
const DOC_AFTER_SALE = 'd0000000-0000-4000-8000-000000000002'
const SALE_DAY = '2026-10-14'

const col = (name: string, type = 'uuid') => ({name, type, notNull: false})
const table = (name: string, columns: string[], primaryKey = ['id']) => ({
  table: name,
  columns: columns.map((column) => col(column)),
  primaryKey,
})

const CATALOG: ExportCatalogTable[] = [
  table('member_profile', ['id', 'organization_id', 'name']),
  table('member_note', ['id', 'organization_id', 'member_profile_id', 'body']),
  table('parcel', ['id', 'organization_id', 'number', 'meter_number']),
  table('member_document', [
    'id',
    'organization_id',
    'member_profile_id',
    'file_key',
  ]),
  table(
    'campaign_recipient_profile',
    ['campaign_recipient_id', 'organization_id', 'member_profile_id'],
    ['campaign_recipient_id', 'member_profile_id']
  ),
  table('member_invitation_state', ['id', 'organization_id', 'user_id']),
  table('news', ['id', 'organization_id', 'title']),
  table('campaign_recipient', [
    'id',
    'organization_id',
    'member_profile_id',
    'email',
  ]),
  table('member_role_event', [
    'id',
    'organization_id',
    'member_profile_id',
    'target_user_id',
  ]),
]

let fixtures: Record<string, ExportRow[]>
let pageReads: {table: string; scope: string | undefined}[]

const baseFixtures = (): Record<string, ExportRow[]> => ({
  member_profile: [
    {id: ONE, organization_id: ORG, name: 'Fiche Un'},
    {id: SOLD, organization_id: ORG, name: 'Fiche Vendue'},
    {id: OTHER, organization_id: ORG, name: 'Fiche Autre'},
  ],
  member_note: [
    {id: 'n1', organization_id: ORG, member_profile_id: ONE, body: 'Note'},
    {id: 'n2', organization_id: ORG, member_profile_id: OTHER, body: 'Autre'},
  ],
  parcel: [
    {id: PARCEL, organization_id: ORG, number: '12', meter_number: 'M-ACQ'},
  ],
  member_document: [
    {
      id: DOC_KEPT,
      organization_id: ORG,
      member_profile_id: SOLD,
      file_key: `${ORG}/member-documents/${SOLD}/avant.pdf`,
    },
    {
      id: DOC_AFTER_SALE,
      organization_id: ORG,
      member_profile_id: SOLD,
      file_key: `${ORG}/member-documents/${SOLD}/apres.pdf`,
    },
  ],
  campaign_recipient_profile: [
    {campaign_recipient_id: 'r1', organization_id: ORG, member_profile_id: ONE},
    {
      campaign_recipient_id: 'r1',
      organization_id: ORG,
      member_profile_id: OTHER,
    },
  ],
  member_invitation_state: [
    {id: 'i1', organization_id: ORG, user_id: ACCOUNT},
    {id: 'i2', organization_id: ORG, user_id: 'quelqu-un-d-autre'},
  ],
  news: [{id: 'news1', organization_id: ORG, title: 'Actualité'}],
  campaign_recipient: [
    {
      id: 'r1',
      organization_id: ORG,
      member_profile_id: OTHER,
      email: 'foyer@example.test',
    },
  ],
  member_role_event: [
    {
      id: 'role1',
      organization_id: ORG,
      member_profile_id: OTHER,
      target_user_id: ACCOUNT,
    },
    {
      id: 'role2',
      organization_id: ORG,
      member_profile_id: ONE,
      target_user_id: 'quelqu-un-d-autre',
    },
  ],
})

/** Le DAO filtré, émulé : la clause `where` de la portée, sans base. */
const emulatedScopedPage = async (
  input: Parameters<typeof readScopedTablePageDao>[0]
): Promise<ExportRow[]> => {
  pageReads.push({table: input.table, scope: state.scope})
  const rows = (fixtures[input.table] ?? []).filter((row) =>
    input.keys.some((key) => key.values.includes(row[key.column] as string))
  )
  return input.after ? [] : rows
}

const ONLINE: MemberCopyBuildScope = {
  channel: 'online',
  profiles: [
    {id: ONE, cutoffDay: null, name: 'Fiche Un'},
    {id: SOLD, cutoffDay: SALE_DAY, name: 'Fiche Vendue'},
  ],
  accountUserIds: [ACCOUNT],
  additionalOnOtherProfiles: false,
}

const BUREAU: MemberCopyBuildScope = {
  ...ONLINE,
  channel: 'mail',
  profiles: ONLINE.profiles.map((profile) => ({...profile, cutoffDay: null})),
}

const RELATIVE: MemberCopyBuildScope = {
  channel: 'online',
  profiles: [],
  accountUserIds: [ACCOUNT],
  additionalOnOtherProfiles: true,
}

const archivePath = () =>
  path.join(state.root, ORG, 'member-copies', `${COPY}.zip`)

const readArchive = async () => {
  const {readFile} = await import('node:fs/promises')
  const entries = unzipSync(new Uint8Array(await readFile(archivePath())))
  const text = (name: string) => Buffer.from(entries[name]).toString('utf8')
  return {names: Object.keys(entries), text}
}

const build = (scope: MemberCopyBuildScope, onProgress = vi.fn()) =>
  buildMemberDataCopyArchiveService({
    organizationId: ORG,
    copyId: COPY,
    scope,
    onProgress,
  })

beforeEach(async () => {
  vi.clearAllMocks()
  state.root = await mkdtemp(path.join(tmpdir(), 'member-copy-test-'))
  state.withTenantCalls = 0
  pageReads = []
  fixtures = baseFixtures()

  const {createTranslator} = await import('next-intl')
  vi.mocked(getTranslations).mockImplementation((async (options: {
    namespace: string
  }) =>
    (
      createTranslator as unknown as (o: {
        locale: string
        messages: typeof messages
        namespace: string
      }) => unknown
    )({locale: 'fr', messages, namespace: options.namespace})) as never)

  vi.mocked(getOrganizationByIdDao).mockResolvedValue({
    id: ORG,
    name: 'Rives Vertes',
  } as never)
  vi.mocked(listForcedRlsTablesDao).mockResolvedValue(CATALOG)
  vi.mocked(listCopyOwnershipPeriodsDao).mockImplementation(async (ids) =>
    ids.length === 0
      ? []
      : [
          {
            memberProfileId: ONE,
            parcelId: PARCEL,
            number: '12',
            startsOn: '2020-01-01',
            endsOn: null,
          },
        ]
  )
  vi.mocked(listCopyWaterReadingsDao).mockResolvedValue([])
  vi.mocked(listCopyInvoicesDao).mockResolvedValue([])
  vi.mocked(listCopyDocumentsDao).mockImplementation(async (ids) =>
    ids.length === 0
      ? []
      : [
          {id: DOC_KEPT, memberProfileId: SOLD, documentDate: '2026-01-01'},
          {id: DOC_AFTER_SALE, memberProfileId: SOLD, documentDate: SALE_DAY},
        ]
  )
  vi.mocked(listCopyIncidentReportIdsDao).mockResolvedValue([])
  vi.mocked(listCopyCampaignKeysDao).mockResolvedValue({
    campaignIds: [],
    campaignRecipientIds: [],
  })
  vi.mocked(listCopyRecipientGroupIdsDao).mockResolvedValue([])
  vi.mocked(listCopyAccountsDao).mockResolvedValue([
    {
      id: ACCOUNT,
      name: 'Jean Morel',
      email: 'jean@example.test',
      role: 'member',
      memberOrganizationId: ORG,
    },
  ])
  vi.mocked(readScopedTablePageDao).mockImplementation(emulatedScopedPage)
  vi.mocked(openLocalStorageReadStream).mockImplementation(async (_root, key) =>
    Readable.from([`contenu de ${key}`])
  )
})

afterEach(async () => {
  await rm(state.root, {recursive: true, force: true})
})

describe('buildMemberDataCopyArchiveService — la copie d’un membre (s40, ADR 088)', () => {
  it('en ligne : aucune table du fil s24, aucune table de l’association, README qui le dit', async () => {
    const onProgress = vi.fn()
    const result = await build(ONLINE, onProgress)
    const archive = await readArchive()

    expect(result.byteSize).toBeGreaterThan(0)
    expect(archive.names).not.toContain('tables/member_note.csv')
    expect(archive.names).not.toContain('tables/news.csv')
    expect(archive.names).toContain('README.txt')
    expect(archive.text('README.txt')).toContain(
      messages.MemberDataCopy.readme.notes.boardThread
    )
    expect(archive.text('README.txt')).toContain('Fiche Vendue')
    expect(archive.text('README.txt')).toContain('Mes factures')
    expect(onProgress).toHaveBeenCalled()
  })

  it('au bureau : le fil s24 de la fiche, et rien de celui d’une autre fiche', async () => {
    await build(BUREAU)
    const archive = await readArchive()

    const notes = archive.text('tables/member_note.csv')
    expect(notes).toContain('n1')
    expect(notes).not.toContain('n2')
  })

  it('ne garde que les lignes des fiches couvertes et retire parcel.meter_number', async () => {
    await build(ONLINE)
    const archive = await readArchive()

    expect(archive.text('tables/member_profile.csv')).not.toContain(OTHER)
    expect(archive.text('tables/parcel.csv')).not.toContain('meter_number')
    expect(archive.text('tables/parcel.csv')).not.toContain('M-ACQ')
    const recipients = archive.text('tables/campaign_recipient_profile.csv')
    expect(recipients).toContain(ONE)
    expect(recipients).not.toContain(OTHER)
    expect(archive.text('tables/member_invitation_state.csv')).not.toContain(
      'quelqu-un-d-autre'
    )
    expect(archive.text('compte/compte.csv')).toContain('jean@example.test')
  })

  it('une adresse de campagne partagée avec une autre fiche : la ligne sans l’identifiant de l’autre fiche (M2)', async () => {
    vi.mocked(listCopyCampaignKeysDao).mockResolvedValue({
      campaignIds: [],
      campaignRecipientIds: ['r1'],
    })

    await build(ONLINE)
    const archive = await readArchive()

    const recipients = archive.text('tables/campaign_recipient.csv')
    expect(recipients).toContain('foyer@example.test')
    expect(recipients).not.toContain('member_profile_id')
    expect(recipients).not.toContain(OTHER)
  })

  it('la trace de rôle du compte posée sur une fiche non couverte : sans l’identifiant de cette fiche (M2)', async () => {
    await build(ONLINE)
    const archive = await readArchive()

    const events = archive.text('tables/member_role_event.csv')
    expect(events).toContain('role1')
    expect(events).not.toContain(OTHER)
    expect(events).toContain(`role2;${ORG};${ONE}`)
  })

  it('les fichiers d’un document retenu sont présents, ceux d’un document écarté absents', async () => {
    await build(ONLINE)
    const archive = await readArchive()

    expect(archive.names).toContain(
      `fichiers/member-documents/${SOLD}/avant.pdf`
    )
    expect(archive.names).not.toContain(
      `fichiers/member-documents/${SOLD}/apres.pdf`
    )
    expect(archive.text('tables/member_document.csv')).not.toContain(
      DOC_AFTER_SALE
    )
  })

  it('un proche : seulement son compte, les tables de son compte et le README', async () => {
    await build(RELATIVE)
    const archive = await readArchive()

    for (const name of [
      'tables/member_profile.csv',
      'tables/member_document.csv',
      'tables/parcel.csv',
      'tables/campaign_recipient_profile.csv',
    ]) {
      expect(archive.names, name).not.toContain(name)
    }
    expect(archive.names).toContain('compte/compte.csv')
    expect(archive.names).toContain('README.txt')
    expect(archive.text('README.txt')).toContain(
      messages.MemberDataCopy.readme.notes.noProfile
    )
    const events = archive.text('tables/member_role_event.csv')
    expect(events).toContain('role1')
    expect(events).not.toContain(OTHER)
    expect(events).not.toContain('role2')
  })

  it('une ligne hors portée rendue par la source fait échouer : rien n’est écrit', async () => {
    vi.mocked(readScopedTablePageDao).mockImplementation(async (input) =>
      input.table === 'member_profile'
        ? [{id: OTHER, organization_id: ORG, name: 'Fiche Autre'}]
        : emulatedScopedPage(input)
    )

    await expect(build(ONLINE)).rejects.toThrow(/member_profile/)
    expect(await readdir(path.join(state.root, ORG, 'member-copies'))).toEqual(
      []
    )
  })

  it('une ligne d’une autre association fait échouer', async () => {
    vi.mocked(readScopedTablePageDao).mockImplementation(async (input) =>
      input.table === 'member_profile'
        ? [{id: ONE, organization_id: 'autre', name: 'Fiche Un'}]
        : emulatedScopedPage(input)
    )

    await expect(build(ONLINE)).rejects.toThrow('autre association')
  })

  it('lit chaque page dans son propre scope de l’association', async () => {
    await build(ONLINE)

    expect(pageReads.length).toBeGreaterThan(0)
    for (const read of pageReads) expect(read.scope).toBe(ORG)
    expect(state.withTenantCalls).toBeGreaterThanOrEqual(pageReads.length)
  })
})
