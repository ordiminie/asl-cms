import 'server-only'

import {Readable} from 'node:stream'

import {getTranslations} from 'next-intl/server'

import {listActionOverridesDao} from '@/db/repositories/action-permission-override-repository'
import {
  listAssociationAccountsDao,
  listAssociationInvitationsDao,
  listForcedRlsTablesDao,
  readTablePageDao,
} from '@/db/repositories/data-export-source-repository'
import {getOrganizationByIdDao} from '@/db/repositories/organization-repository'
import {withTenant} from '@/db/tenant-scope'
import {env} from '@/env'
import {dataExportArchivePathOf} from '@/lib/data-export/archive-storage'
import {createCsvStream} from '@/lib/data-export/csv-writer'
import {
  buildReadme,
  type ReadmeColumn,
  type ReadmeFileEntry,
  type ReadmeTranslator,
} from '@/lib/data-export/readme-builder'
import {
  openZipArchiveWriter,
  type ZipArchiveWriter,
} from '@/lib/data-export/zip-archive-writer'
import {
  FILE_KEY_COLUMNS,
  FILE_KEY_JSON_PATHS,
  fileKeysAtPath,
} from '@/lib/files/file-key-inventory'
import {openLocalStorageReadStream} from '@/lib/files/storage/local-storage'
import {PRODUCT_LOCALE} from '@/lib/helper/locale-helper'
import {logger} from '@/lib/logger'

import {getAssociationSettingsService} from './association-settings-service'
import {
  EXPORT_EXPLICIT_SOURCES,
  type ExportPlan,
  planExportTables,
  type PlannedExportTable,
} from './rules/data-export-inventory-rules'
import {buildStructuredContent} from './rules/data-export-structured-content-rules'
import type {ActionRoleOverride} from './types/domain/action-matrix-types'
import type {AssociationSettingRow} from './types/domain/association-settings-types'
import {
  DATA_EXPORT_PAGE_SIZE,
  type ExportRow,
} from './types/domain/data-export-types'

/**
 * Moteur de l'export des données d'une association (s38, ADR 084 à 086).
 *
 * - L'inventaire vient du catalogue (tables sous RLS forcée), jamais d'une
 *   liste écrite à la main ; `enabled_modules` n'est pas lu pour choisir les
 *   tables (un module désactivé est exporté).
 * - Chaque page de 500 lignes est lue dans **son propre** `withTenant` :
 *   aucune transaction n'est tenue pendant la génération.
 * - Une ligne d'une autre association fait **échouer** l'export.
 * - `onProgress` est appelé entre les pages et les fichiers, hors de tout
 *   scope : c'est là que le gestionnaire renouvelle son bail.
 */

export type BuildDataExportInput = {
  organizationId: string
  generationId: string
  onProgress: () => Promise<void>
}

export type BuildDataExportResult = {byteSize: number}

const STRUCTURED_FILE = 'contenus-structures.json'
const README_FILE = 'README.txt'

/** Le fichier d'une source explicite, lu du registre (s39, ADR 087). */
const explicitSourceFileOf = (table: string): string => {
  const source = EXPORT_EXPLICIT_SOURCES.find((entry) => entry.table === table)
  if (!source) {
    throw new Error(`Source explicite non déclarée pour la table ${table}`)
  }
  return source.fileName
}

const ACCOUNTS_FILE = explicitSourceFileOf('member')
const INVITATIONS_FILE = explicitSourceFileOf('invitation')
const FILES_DIRECTORY = 'fichiers/'

/** Tables relues pour le JSON structuré (ADR 084 §6), en plus de leur CSV. */
const STRUCTURED_TABLES = [
  'page',
  'content_block',
  'menu_item',
  'organization_setting',
] as const

const ACCOUNT_COLUMNS: readonly ReadmeColumn[] = [
  {name: 'id', type: 'uuid', notNull: true},
  {name: 'name', type: 'text', notNull: true},
  {name: 'email', type: 'text', notNull: true},
  {name: 'role', type: 'organization_role', notNull: false},
]

const INVITATION_COLUMNS: readonly ReadmeColumn[] = [
  {name: 'email', type: 'text', notNull: true},
  {name: 'role', type: 'text', notNull: false},
  {name: 'status', type: 'text', notNull: true},
  {name: 'created_at', type: 'timestamp without time zone', notNull: true},
  {name: 'expires_at', type: 'timestamp without time zone', notNull: true},
  {name: 'inviter_id', type: 'uuid', notNull: true},
]

type BuildContext = {
  organizationId: string
  onProgress: () => Promise<void>
  writer: ZipArchiveWriter
  fileKeys: Set<string>
  structuredRows: Map<string, ExportRow[]>
  readmeFiles: ReadmeFileEntry[]
  missingFiles: string[]
}

type Identity = NonNullable<Awaited<ReturnType<typeof getOrganizationByIdDao>>>

/** Défense en profondeur (choix 10 du plan) : jamais d'écriture d'une ligne étrangère. */
const assertSameOrganization = (
  context: BuildContext,
  source: string,
  organizationId: unknown
): void => {
  if (
    organizationId !== undefined &&
    organizationId !== null &&
    organizationId !== context.organizationId
  ) {
    throw new Error(
      `Export interrompu : une ligne de ${source} appartient à une autre association`
    )
  }
}

const collectFileKeys = (
  context: BuildContext,
  table: string,
  row: ExportRow
): void => {
  for (const entry of FILE_KEY_COLUMNS) {
    const value = entry.table === table ? row[entry.column] : undefined
    if (typeof value === 'string' && value !== '') context.fileKeys.add(value)
  }
  for (const entry of FILE_KEY_JSON_PATHS) {
    if (entry.table !== table || row[entry.typeColumn] !== entry.blockType) {
      continue
    }
    for (const key of fileKeysAtPath(row[entry.column], entry.path)) {
      context.fileKeys.add(key)
    }
  }
}

/** Les lignes d'une table, page par page, chaque page dans son scope. */
async function* tableRowBatches(
  context: BuildContext,
  table: PlannedExportTable
): AsyncGenerator<unknown[][]> {
  let after: unknown[] | null = null
  for (;;) {
    const cursor: unknown[] | null = after
    const rows: ExportRow[] = await withTenant(context.organizationId, () =>
      readTablePageDao({
        table: table.table,
        columns: table.columns,
        primaryKey: table.primaryKey,
        after: cursor,
        limit: DATA_EXPORT_PAGE_SIZE,
      })
    )
    for (const row of rows) {
      assertSameOrganization(context, table.table, row.organization_id)
      collectFileKeys(context, table.table, row)
    }
    if ((STRUCTURED_TABLES as readonly string[]).includes(table.table)) {
      const kept = context.structuredRows.get(table.table) ?? []
      context.structuredRows.set(table.table, [...kept, ...rows])
    }
    yield rows.map((row) => table.columns.map((column) => row[column.name]))
    await context.onProgress()
    if (rows.length < DATA_EXPORT_PAGE_SIZE) return
    const last: ExportRow = rows[rows.length - 1]
    after = table.primaryKey.map((key): unknown => last[key])
  }
}

async function* single<T>(value: T): AsyncGenerator<T> {
  yield value
}

const writeTables = async (
  context: BuildContext,
  plan: ExportPlan,
  t: ReadmeTranslator & {has: (key: string) => boolean}
): Promise<void> => {
  for (const table of plan.tables) {
    await context.writer.addEntry(table.fileName, () =>
      createCsvStream(
        table.columns.map((column) => column.name),
        tableRowBatches(context, table)
      )
    )
    context.readmeFiles.push({
      path: table.fileName,
      description: t.has(`tables.${table.table}`)
        ? t(`tables.${table.table}`)
        : t('tableFallback', {table: table.table}),
      columns: table.columns,
    })
  }
}

const writeIdentitySources = async (
  context: BuildContext,
  t: ReadmeTranslator
): Promise<void> => {
  const {organizationId} = context
  const accounts = await withTenant(organizationId, () =>
    listAssociationAccountsDao(organizationId)
  )
  const invitations = await withTenant(organizationId, () =>
    listAssociationInvitationsDao(organizationId)
  )
  for (const account of accounts) {
    assertSameOrganization(context, 'comptes', account.memberOrganizationId)
  }
  for (const invitation of invitations) {
    assertSameOrganization(context, 'invitations', invitation.organizationId)
  }

  await context.writer.addEntry(ACCOUNTS_FILE, () =>
    createCsvStream(
      ACCOUNT_COLUMNS.map((column) => column.name),
      single(accounts.map((a) => [a.id, a.name, a.email, a.role]))
    )
  )
  await context.writer.addEntry(INVITATIONS_FILE, () =>
    createCsvStream(
      INVITATION_COLUMNS.map((column) => column.name),
      single(
        invitations.map((i) => [
          i.email,
          i.role,
          i.status,
          i.createdAt,
          i.expiresAt,
          i.inviterId,
        ])
      )
    )
  )
  context.readmeFiles.push(
    {
      path: ACCOUNTS_FILE,
      description: t('files.accounts'),
      columns: ACCOUNT_COLUMNS,
    },
    {
      path: INVITATIONS_FILE,
      description: t('files.invitations'),
      columns: INVITATION_COLUMNS,
    }
  )
}

/** Chemin d'un fichier stocké dans l'archive, ou `null` pour une clé étrangère. */
const archivePathOfKey = (
  organizationId: string,
  key: string | null | undefined
): string | null => {
  const prefix = `${organizationId}/`
  if (!key || !key.startsWith(prefix)) return null
  return `${FILES_DIRECTORY}${key.slice(prefix.length)}`
}

const writeStructuredContent = async (
  context: BuildContext,
  identity: Identity,
  t: ReadmeTranslator
): Promise<void> => {
  const {organizationId} = context
  const resolvedSettings = await getAssociationSettingsService(organizationId)
  const overrides = await withTenant(organizationId, () =>
    listActionOverridesDao(organizationId)
  )
  const content = buildStructuredContent({
    identity: {
      name: identity.name,
      slug: identity.slug,
      domain: identity.domain,
      description: identity.description,
      enabledModules: identity.enabledModules,
      createdAt: identity.createdAt,
      logoPath: archivePathOfKey(organizationId, identity.identityLogoKey),
      faviconPath: archivePathOfKey(
        organizationId,
        identity.identityFaviconKey
      ),
    },
    pages: context.structuredRows.get('page') ?? [],
    contentBlocks: context.structuredRows.get('content_block') ?? [],
    menuItems: context.structuredRows.get('menu_item') ?? [],
    settingRows: (context.structuredRows.get('organization_setting') ??
      []) as AssociationSettingRow[],
    resolvedSettings,
    actionOverrides: overrides as ActionRoleOverride[],
  })
  await context.writer.addEntry(STRUCTURED_FILE, () =>
    Readable.from([JSON.stringify(content, null, 2)])
  )
  context.readmeFiles.push({
    path: STRUCTURED_FILE,
    description: t('files.structuredContent'),
  })
}

const writeOriginalFiles = async (
  context: BuildContext,
  t: ReadmeTranslator
): Promise<void> => {
  const {organizationId} = context
  for (const key of [...context.fileKeys].sort()) {
    const archivePath = archivePathOfKey(organizationId, key)
    if (!archivePath) {
      logger.warn(
        '[DATA-EXPORT] Clé de fichier hors de l’association écartée',
        {
          organizationId,
        }
      )
      continue
    }
    const stream = await openLocalStorageReadStream(env.LOCAL_STORAGE_ROOT, key)
    if (!stream) {
      context.missingFiles.push(archivePath)
      continue
    }
    await context.writer.addEntry(archivePath, () => stream)
    await context.onProgress()
  }
  context.readmeFiles.push({
    path: FILES_DIRECTORY,
    description: t('files.originalFiles'),
  })
}

const planExport = async (): Promise<ExportPlan> => {
  const plan = planExportTables(await listForcedRlsTablesDao())
  for (const column of plan.undeclaredSensitiveColumns) {
    logger.warn('[DATA-EXPORT] Colonne au nom sensible non déclarée retirée', {
      table: column.table,
      column: column.column,
    })
  }
  return plan
}

const readIdentity = async (organizationId: string): Promise<Identity> => {
  const identity = await getOrganizationByIdDao(organizationId)
  if (!identity) throw new Error('Association introuvable pour l’export')
  return identity
}

const runBuild = async (
  context: BuildContext,
  identity: Identity,
  startedAt: Date
): Promise<number> => {
  const plan = await planExport()
  const t = (await getTranslations({
    locale: PRODUCT_LOCALE,
    namespace: 'DataExport.readme',
  })) as unknown as ReadmeTranslator & {has: (key: string) => boolean}

  await writeTables(context, plan, t)
  await writeIdentitySources(context, t)
  await writeStructuredContent(context, identity, t)
  for (const key of [identity.identityLogoKey, identity.identityFaviconKey]) {
    if (key) context.fileKeys.add(key)
  }
  await writeOriginalFiles(context, t)

  const readme = buildReadme({
    t,
    associationName: identity.name,
    startedAt,
    finishedAt: new Date(),
    files: context.readmeFiles,
    excludedTables: plan.excludedTables,
    excludedColumns: plan.excludedColumns,
    undeclaredSensitiveColumns: plan.undeclaredSensitiveColumns,
    missingFiles: context.missingFiles,
  })
  await context.writer.addEntry(README_FILE, () => Readable.from([readme]))
  return context.writer.close()
}

/**
 * Génère l'archive d'une génération sous `DATA_EXPORT_ROOT` et rend sa
 * taille. Un échec efface la partie écrite et lève.
 */
export const buildDataExportArchiveService = async ({
  organizationId,
  generationId,
  onProgress,
}: BuildDataExportInput): Promise<BuildDataExportResult> => {
  const startedAt = new Date()
  const identity = await readIdentity(organizationId)
  const writer = await openZipArchiveWriter(
    dataExportArchivePathOf(organizationId, generationId)
  )
  const context: BuildContext = {
    organizationId,
    onProgress,
    writer,
    fileKeys: new Set(),
    structuredRows: new Map(),
    readmeFiles: [],
    missingFiles: [],
  }

  try {
    return {byteSize: await runBuild(context, identity, startedAt)}
  } catch (error) {
    await writer.abort()
    throw error
  }
}
