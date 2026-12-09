import {mkdtemp, readdir, readFile, rm} from 'node:fs/promises'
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
  readTablePageDao: vi.fn(),
  listAssociationAccountsDao: vi.fn(),
  listAssociationInvitationsDao: vi.fn(),
}))
vi.mock('@/db/repositories/organization-repository', () => ({
  getOrganizationByIdDao: vi.fn(),
}))
vi.mock('@/db/repositories/action-permission-override-repository', () => ({
  listActionOverridesDao: vi.fn(),
}))
vi.mock('../association-settings-service', () => ({
  getAssociationSettingsService: vi.fn(),
}))
vi.mock('@/lib/files/storage/local-storage', () => ({
  openLocalStorageReadStream: vi.fn(),
}))
vi.mock('@/lib/data-export/archive-storage', async (importOriginal) => {
  const original =
    await importOriginal<typeof import('@/lib/data-export/archive-storage')>()
  return {
    ...original,
    dataExportArchivePathOf: (organizationId: string, generationId: string) =>
      original.dataExportArchivePathOf(
        organizationId,
        generationId,
        state.root
      ),
  }
})

import {getTranslations} from 'next-intl/server'

import {listActionOverridesDao} from '@/db/repositories/action-permission-override-repository'
import {
  listAssociationAccountsDao,
  listAssociationInvitationsDao,
  listForcedRlsTablesDao,
  readTablePageDao,
} from '@/db/repositories/data-export-source-repository'
import {getOrganizationByIdDao} from '@/db/repositories/organization-repository'
import {CSV_BOM} from '@/lib/data-export/csv-writer'
import {openLocalStorageReadStream} from '@/lib/files/storage/local-storage'
import {logger} from '@/lib/logger'

import messages from '../../../messages/fr.json'
import {getAssociationSettingsService} from '../association-settings-service'
import {buildDataExportArchiveService} from '../data-export-build-service'
import {
  ASSOCIATION_SETTINGS_REGISTRY,
  resolveSettings,
} from '../types/domain/association-settings-types'
import type {
  ExportCatalogTable,
  ExportRow,
} from '../types/domain/data-export-types'

const ORG = '11111111-1111-4111-8111-111111111111'
const OTHER = '99999999-9999-4999-8999-999999999999'
const GEN = '22222222-2222-4222-8222-222222222222'
const PAGE_ID = '33333333-3333-4333-8333-333333333333'

const col = (name: string, type = 'text', notNull = false) => ({
  name,
  type,
  notNull,
})

const CATALOG: ExportCatalogTable[] = [
  {
    table: 'campaign_recipient',
    columns: [
      col('id', 'uuid', true),
      col('organization_id', 'uuid', true),
      col('email'),
      col('unsubscribe_token'),
    ],
    primaryKey: ['id'],
  },
  {
    table: 'content_block',
    columns: [
      col('id', 'uuid', true),
      col('page_id', 'uuid', true),
      col('type'),
      col('rank', 'integer'),
      col('data', 'jsonb'),
    ],
    primaryKey: ['id'],
  },
  {
    table: 'member_document',
    columns: [
      col('id', 'uuid', true),
      col('organization_id', 'uuid', true),
      col('file_key'),
    ],
    primaryKey: ['id'],
  },
  {
    table: 'news',
    columns: [
      col('id', 'uuid', true),
      col('organization_id', 'uuid', true),
      col('title'),
      col('image_key'),
    ],
    primaryKey: ['id'],
  },
  {
    table: 'organization_setting',
    columns: [
      col('organization_id', 'uuid', true),
      col('key', 'text', true),
      col('value'),
    ],
    primaryKey: ['organization_id', 'key'],
  },
  {
    table: 'page',
    columns: [
      col('id', 'uuid', true),
      col('organization_id', 'uuid', true),
      col('slug'),
    ],
    primaryKey: ['id'],
  },
  {
    table: 'scheduled_job',
    columns: [col('id', 'uuid', true), col('organization_id', 'uuid', true)],
    primaryKey: ['id'],
  },
  {
    table: 'voirie_item',
    columns: [
      col('id', 'uuid', true),
      col('organization_id', 'uuid', true),
      col('name'),
    ],
    primaryKey: ['id'],
  },
]

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

let fixtures: Record<string, ExportRow[]>

const baseFixtures = (): Record<string, ExportRow[]> => ({
  campaign_recipient: [
    {
      id: id(1),
      organization_id: ORG,
      email: 'a@example.com',
      unsubscribe_token: 'SECRET-TOKEN',
    },
  ],
  content_block: [
    {
      id: id(2),
      page_id: PAGE_ID,
      type: 'image',
      rank: 1,
      data: {fileKey: `${ORG}/pages/p/img-1.png`},
    },
    {
      id: id(3),
      page_id: PAGE_ID,
      type: 'gallery',
      rank: 2,
      data: {images: [{fileKey: `${ORG}/pages/p/gal-1.webp`}]},
    },
    {
      id: id(4),
      page_id: PAGE_ID,
      type: 'pdf',
      rank: 3,
      data: {fileKey: `${ORG}/pages/p/doc-1.pdf`},
    },
  ],
  member_document: [
    {
      id: id(5),
      organization_id: ORG,
      file_key: `${ORG}/member-documents/p/absent.pdf`,
    },
  ],
  news: Array.from({length: 501}, (_, index) => ({
    id: id(1000 + index),
    organization_id: ORG,
    title: `Actualité ${index}`,
    image_key: index === 0 ? `${OTHER}/news/n/foreign.webp` : null,
  })),
  organization_setting: [
    {organization_id: ORG, key: 'site.footer_content', value: 'Pied'},
  ],
  page: [{id: PAGE_ID, organization_id: ORG, slug: 'accueil'}],
  scheduled_job: [{id: id(6), organization_id: ORG}],
  voirie_item: [],
})

const keyOf = (row: ExportRow, primaryKey: readonly string[]) =>
  JSON.stringify(primaryKey.map((key) => row[key]))

const pageReads: {table: string; scope: string | undefined}[] = []
const progressScopes: (string | undefined)[] = []

const onProgress = vi.fn(async () => {
  progressScopes.push(state.scope)
})

const readArchive = async () => {
  const bytes = new Uint8Array(
    await readFile(path.join(state.root, ORG, `${GEN}.zip`))
  )
  const entries = unzipSync(bytes)
  return {
    names: Object.keys(entries),
    text: (name: string) => Buffer.from(entries[name]).toString('utf8'),
    bytes,
  }
}

beforeEach(async () => {
  vi.clearAllMocks()
  state.root = await mkdtemp(path.join(tmpdir(), 'export-build-test-'))
  state.withTenantCalls = 0
  state.scope = undefined
  pageReads.length = 0
  progressScopes.length = 0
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

  vi.mocked(listForcedRlsTablesDao).mockResolvedValue(CATALOG)
  vi.mocked(readTablePageDao).mockImplementation(async (input) => {
    pageReads.push({table: input.table, scope: state.scope})
    const rows = fixtures[input.table] ?? []
    const start = input.after
      ? rows.findIndex(
          (row) => keyOf(row, input.primaryKey) === JSON.stringify(input.after)
        ) + 1
      : 0
    return rows.slice(start, start + input.limit)
  })
  vi.mocked(listAssociationAccountsDao).mockResolvedValue([
    {
      id: id(7),
      name: 'Présidente',
      email: 'p@example.com',
      role: 'owner',
      memberOrganizationId: ORG,
    },
  ])
  vi.mocked(listAssociationInvitationsDao).mockResolvedValue([
    {
      organizationId: ORG,
      email: 'i@example.com',
      role: 'member',
      status: 'pending',
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
      expiresAt: new Date('2026-12-08T00:00:00.000Z'),
      inviterId: id(7),
    },
  ])
  vi.mocked(getOrganizationByIdDao).mockResolvedValue({
    id: ORG,
    name: 'Rives Vertes',
    slug: 'rives-vertes',
    description: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: null,
    logo: 'https://plateforme.example/logo.png',
    metadata: 'plateforme',
    limitOverrides: {seats: 3},
    domain: 'rives-vertes.example',
    enabledModules: [],
    identityLogoKey: `${ORG}/identity/logo-1.png`,
    identityFaviconKey: `${ORG}/identity/favicon-1.ico`,
  } as never)
  vi.mocked(listActionOverridesDao).mockResolvedValue([])
  vi.mocked(getAssociationSettingsService).mockResolvedValue(
    resolveSettings(ASSOCIATION_SETTINGS_REGISTRY, [])
  )
  vi.mocked(openLocalStorageReadStream).mockImplementation(
    async (_root, key) =>
      key.includes('absent')
        ? null
        : Readable.from([Buffer.from(`octets:${key}`)])
  )
})

afterEach(async () => {
  await rm(state.root, {recursive: true, force: true})
})

const build = () =>
  buildDataExportArchiveService({
    organizationId: ORG,
    generationId: GEN,
    onProgress,
  })

describe('buildDataExportArchiveService — l’archive pilotée par l’inventaire (s38)', () => {
  it('rend la taille de l’archive écrite', async () => {
    const {byteSize} = await build()

    const {bytes} = await readArchive()
    expect(byteSize).toBe(bytes.length)
    expect(await readdir(path.join(state.root, ORG))).toEqual([`${GEN}.zip`])
  })

  it('écrit un CSV par table exportée, réduit à l’en-tête pour une table vide', async () => {
    await build()
    const archive = await readArchive()

    expect(archive.names).toEqual(
      expect.arrayContaining([
        'tables/campaign_recipient.csv',
        'tables/content_block.csv',
        'tables/news.csv',
        'tables/voirie_item.csv',
      ])
    )
    expect(archive.text('tables/voirie_item.csv')).toBe(
      `${CSV_BOM}id;organization_id;name\r\n`
    )
  })

  it('exporte la table d’un module désactivé, sans lire les modules actifs', async () => {
    await build()

    expect((await readArchive()).names).toContain('tables/voirie_item.csv')
  })

  it('retire les tables et les colonnes exclues', async () => {
    await build()
    const archive = await readArchive()

    expect(archive.names).not.toContain('tables/scheduled_job.csv')
    const recipients = archive.text('tables/campaign_recipient.csv')
    expect(recipients).not.toContain('unsubscribe_token')
    expect(recipients).not.toContain('SECRET-TOKEN')
    expect(recipients).toContain('a@example.com')
  })

  it('lit chaque page dans son propre withTenant, jamais autour de toute la génération', async () => {
    await build()

    const newsReads = pageReads.filter((read) => read.table === 'news')
    expect(newsReads).toHaveLength(2)
    for (const read of pageReads) expect(read.scope).toBe(ORG)
    expect(onProgress).toHaveBeenCalled()
    for (const scope of progressScopes) expect(scope).toBeUndefined()
    expect(state.withTenantCalls).toBeGreaterThanOrEqual(pageReads.length)
    const lines = (await readArchive())
      .text('tables/news.csv')
      .split('\r\n')
      .filter(Boolean)
    expect(lines).toHaveLength(502)
  })

  it('échoue sur une ligne d’une autre association, sans laisser d’archive', async () => {
    fixtures.page = [{id: PAGE_ID, organization_id: OTHER, slug: 'intrus'}]

    await expect(build()).rejects.toThrow()
    expect(await readdir(path.join(state.root, ORG))).toEqual([])
  })

  it('échoue sur un compte rattaché à une autre association', async () => {
    vi.mocked(listAssociationAccountsDao).mockResolvedValue([
      {
        id: id(8),
        name: 'X',
        email: 'x@example.com',
        role: 'owner',
        memberOrganizationId: OTHER,
      },
    ])

    await expect(build()).rejects.toThrow()
  })

  it('écarte une clé de fichier d’une autre association et la journalise', async () => {
    await build()
    const archive = await readArchive()

    expect(archive.names.some((name) => name.includes('foreign'))).toBe(false)
    expect(openLocalStorageReadStream).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.stringContaining(OTHER)
    )
    expect(logger.warn).toHaveBeenCalled()
  })

  it('range les fichiers d’origine sous fichiers/, logo, favicon et blocs compris', async () => {
    await build()
    const archive = await readArchive()

    expect(archive.names).toEqual(
      expect.arrayContaining([
        'fichiers/identity/logo-1.png',
        'fichiers/identity/favicon-1.ico',
        'fichiers/pages/p/img-1.png',
        'fichiers/pages/p/gal-1.webp',
        'fichiers/pages/p/doc-1.pdf',
      ])
    )
    expect(archive.text('fichiers/identity/logo-1.png')).toBe(
      `octets:${ORG}/identity/logo-1.png`
    )
  })

  it('liste au README un fichier absent du disque, et continue', async () => {
    await build()
    const archive = await readArchive()

    expect(archive.names).not.toContain(
      'fichiers/member-documents/p/absent.pdf'
    )
    expect(archive.text('README.txt')).toContain(
      'fichiers/member-documents/p/absent.pdf'
    )
  })

  it('écrit les sources du plan identité et le JSON structuré', async () => {
    await build()
    const archive = await readArchive()

    expect(archive.text('comptes/comptes.csv')).toContain('p@example.com')
    expect(archive.text('comptes/invitations.csv')).toContain('i@example.com')
    const content = JSON.parse(archive.text('contenus-structures.json'))
    expect(content.association.name).toBe('Rives Vertes')
    expect(content.association.logo).toBe('fichiers/identity/logo-1.png')
    expect(JSON.stringify(content)).not.toContain('plateforme')
    expect(content.footer).toBe('Pied')
    expect(content.pages[0].blocks.map((b: {id: string}) => b.id)).toEqual([
      id(2),
      id(3),
      id(4),
    ])
  })

  it('écrit le README en dernier, avec chaque fichier', async () => {
    await build()
    const archive = await readArchive()

    expect(archive.names.at(-1)).toBe('README.txt')
    const readme = archive.text('README.txt')
    for (const name of [
      'tables/news.csv',
      'comptes/comptes.csv',
      'contenus-structures.json',
    ]) {
      expect(readme).toContain(name)
    }
    expect(readme).toContain('scheduled_job')
  })
})
