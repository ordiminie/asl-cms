import 'server-only'

import {Readable} from 'node:stream'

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
import {withTenant} from '@/db/tenant-scope'
import {env} from '@/env'
import {memberDataCopyArchivePathOf} from '@/lib/data-export/archive-storage'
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
import {FILE_KEY_COLUMNS} from '@/lib/files/file-key-inventory'
import {openLocalStorageReadStream} from '@/lib/files/storage/local-storage'
import {PRODUCT_LOCALE} from '@/lib/helper/locale-helper'
import {logger} from '@/lib/logger'

import {planExportTables} from './rules/data-export-inventory-rules'
import {
  assertRowInMemberScope,
  type CoveredProfile,
  type MemberCopyKeys,
  type MemberCopyPlan,
  planMemberCopyTables,
  type PlannedMemberCopyTable,
  redactForeignProfileReferences,
} from './rules/member-data-copy-scope-rules'
import type {ExportRow} from './types/domain/data-export-types'
import {
  MEMBER_DATA_COPY_PAGE_SIZE,
  type MemberDataCopyChannel,
} from './types/domain/member-data-copy-types'

/**
 * Assembleur de la copie des données d'un membre (s40, ADR 088). Même
 * machinerie que l'export de s38 (CSV, ZIP en flux, README), mais **réduite
 * aux ensembles de clés** des fiches couvertes : jamais une table entière.
 */

/** Ce que la copie couvre : ses fiches (avec leur coupure) et ses comptes. */
export type MemberCopyScope = {
  profiles: readonly CoveredProfile[]
  accountUserIds: readonly string[]
}

const unique = (values: readonly string[]): string[] => [...new Set(values)]

/** Vrai si la date reste dans la copie : strictement avant la coupure. */
const beforeCutoff = (
  cutoffs: ReadonlyMap<string, string | null>,
  memberProfileId: string,
  day: string
): boolean => {
  const cutoff = cutoffs.get(memberProfileId)
  return !cutoff || day < cutoff
}

/**
 * Les ensembles de clés de la copie (tâche 4 du plan) : fiches couvertes,
 * parcelles de leurs périodes, relevés de leurs périodes, factures,
 * documents, signalements, campagnes reçues et groupes. Une fiche en délai,
 * en ligne, est coupée au jour de la vente (A3, ADR 075 §5) pour ses relevés,
 * factures et documents. Chaque lecture dans son propre `withTenant`.
 */
export const resolveMemberCopyScope = async (
  organizationId: string,
  scope: MemberCopyScope
): Promise<MemberCopyKeys> => {
  const profileIds = unique(scope.profiles.map((profile) => profile.id))
  const cutoffs = new Map(
    scope.profiles.map((profile) => [profile.id, profile.cutoffDay])
  )
  const read = <T>(callback: () => Promise<T>): Promise<T> =>
    withTenant(organizationId, callback)

  const periods = await read(() => listCopyOwnershipPeriodsDao(profileIds))
  const readings = await read(() => listCopyWaterReadingsDao(profileIds))
  const invoices = await read(() => listCopyInvoicesDao(profileIds))
  const documents = await read(() => listCopyDocumentsDao(profileIds))
  const incidentReports = await read(() =>
    listCopyIncidentReportIdsDao(profileIds)
  )
  const campaigns = await read(() => listCopyCampaignKeysDao(profileIds))
  const recipientGroups = await read(() =>
    listCopyRecipientGroupIdsDao(profileIds)
  )

  return {
    profiles: profileIds,
    accounts: unique(scope.accountUserIds),
    parcels: unique(periods.map((period) => period.parcelId)),
    waterReadings: unique(
      readings
        .filter((row) => beforeCutoff(cutoffs, row.memberProfileId, row.readOn))
        .map((row) => row.id)
    ),
    invoices: unique(
      invoices
        .filter((row) =>
          beforeCutoff(cutoffs, row.memberProfileId, row.issuedOn)
        )
        .map((row) => row.id)
    ),
    documents: unique(
      documents
        .filter((row) =>
          beforeCutoff(cutoffs, row.memberProfileId, row.documentDate)
        )
        .map((row) => row.id)
    ),
    incidentReports: unique(incidentReports),
    campaigns: unique(campaigns.campaignIds),
    campaignRecipients: unique(campaigns.campaignRecipientIds),
    recipientGroups: unique(recipientGroups),
  }
}

/** Ce que la copie couvre, avec ce que son README en dit. */
export type MemberCopyBuildScope = Omit<MemberCopyScope, 'profiles'> & {
  channel: MemberDataCopyChannel
  profiles: readonly (CoveredProfile & {name: string})[]
  /** Le compte est aussi adresse supplémentaire sur d'autres fiches (proche). */
  additionalOnOtherProfiles: boolean
}

export type BuildMemberDataCopyInput = {
  organizationId: string
  copyId: string
  scope: MemberCopyBuildScope
  onProgress: () => Promise<void>
}

export type BuildMemberDataCopyResult = {byteSize: number}

const README_FILE = 'README.txt'
const ACCOUNT_FILE = 'compte/compte.csv'
const FILES_DIRECTORY = 'fichiers/'

const ACCOUNT_COLUMNS: readonly ReadmeColumn[] = [
  {name: 'id', type: 'uuid', notNull: true},
  {name: 'name', type: 'text', notNull: true},
  {name: 'email', type: 'text', notNull: true},
  {name: 'role', type: 'organization_role', notNull: false},
]

type Translator = ReadmeTranslator & {has: (key: string) => boolean}

type CopyContext = {
  organizationId: string
  keys: MemberCopyKeys
  onProgress: () => Promise<void>
  writer: ZipArchiveWriter
  fileKeys: Set<string>
  readmeFiles: ReadmeFileEntry[]
  missingFiles: string[]
}

/** Défense en profondeur de s38 : jamais une ligne d'une autre association. */
const assertSameOrganization = (
  context: CopyContext,
  source: string,
  organizationId: unknown
): void => {
  if (
    organizationId !== undefined &&
    organizationId !== null &&
    organizationId !== context.organizationId
  ) {
    throw new Error(
      `Copie interrompue : une ligne de ${source} appartient à une autre association`
    )
  }
}

const collectFileKeys = (
  context: CopyContext,
  table: string,
  row: ExportRow
): void => {
  for (const entry of FILE_KEY_COLUMNS) {
    const value = entry.table === table ? row[entry.column] : undefined
    if (typeof value === 'string' && value !== '') context.fileKeys.add(value)
  }
}

const scopedKeysOf = (context: CopyContext, table: PlannedMemberCopyTable) =>
  table.keys.map((key) => ({
    column: key.column,
    values: context.keys[key.keySet],
  }))

/** Les lignes rattachées d'une table, page par page, chacune dans son scope. */
async function* scopedRowBatches(
  context: CopyContext,
  table: PlannedMemberCopyTable
): AsyncGenerator<unknown[][]> {
  let after: unknown[] | null = null
  for (;;) {
    const cursor: unknown[] | null = after
    const rows: ExportRow[] = await withTenant(context.organizationId, () =>
      readScopedTablePageDao({
        table: table.table,
        columns: table.columns,
        primaryKey: table.primaryKey,
        after: cursor,
        limit: MEMBER_DATA_COPY_PAGE_SIZE,
        keys: scopedKeysOf(context, table),
      })
    )
    for (const row of rows) {
      assertSameOrganization(context, table.table, row.organization_id)
      assertRowInMemberScope(table, row, context.keys)
      collectFileKeys(context, table.table, row)
    }
    yield rows
      .map((row) =>
        redactForeignProfileReferences(table.table, row, context.keys)
      )
      .map((row) => table.columns.map((column) => row[column.name]))
    await context.onProgress()
    if (rows.length < MEMBER_DATA_COPY_PAGE_SIZE) return
    const last: ExportRow = rows[rows.length - 1]
    after = table.primaryKey.map((key): unknown => last[key])
  }
}

async function* single<T>(value: T): AsyncGenerator<T> {
  yield value
}

/** Une table n'est écrite que si l'un de ses ensembles de clés est non vide. */
const hasKeys = (context: CopyContext, table: PlannedMemberCopyTable) =>
  table.keys.some((key) => context.keys[key.keySet].length > 0)

const writeTables = async (
  context: CopyContext,
  plan: MemberCopyPlan,
  tables: Translator
): Promise<void> => {
  for (const table of plan.tables.filter((entry) => hasKeys(context, entry))) {
    await context.writer.addEntry(table.fileName, () =>
      createCsvStream(
        table.columns.map((column) => column.name),
        scopedRowBatches(context, table)
      )
    )
    context.readmeFiles.push({
      path: table.fileName,
      description: tables.has(`tables.${table.table}`)
        ? tables(`tables.${table.table}`)
        : tables('tableFallback', {table: table.table}),
      columns: table.columns,
    })
  }
}

const writeAccounts = async (
  context: CopyContext,
  t: ReadmeTranslator
): Promise<void> => {
  const {organizationId} = context
  const accounts = await withTenant(organizationId, () =>
    listCopyAccountsDao(organizationId, context.keys.accounts)
  )
  for (const account of accounts) {
    assertSameOrganization(context, 'compte', account.memberOrganizationId)
    if (!context.keys.accounts.includes(account.id)) {
      throw new Error(
        'Copie interrompue : un compte hors de la portée du membre'
      )
    }
  }
  await context.writer.addEntry(ACCOUNT_FILE, () =>
    createCsvStream(
      ACCOUNT_COLUMNS.map((column) => column.name),
      single(accounts.map((a) => [a.id, a.name, a.email, a.role]))
    )
  )
  context.readmeFiles.push({
    path: ACCOUNT_FILE,
    description: t('files.account'),
    columns: ACCOUNT_COLUMNS,
  })
}

/** Chemin d'un fichier stocké dans l'archive, ou `null` pour une clé étrangère. */
const archivePathOfKey = (
  organizationId: string,
  key: string
): string | null => {
  const prefix = `${organizationId}/`
  if (!key.startsWith(prefix)) return null
  return `${FILES_DIRECTORY}${key.slice(prefix.length)}`
}

const writeOriginalFiles = async (
  context: CopyContext,
  t: ReadmeTranslator
): Promise<void> => {
  const {organizationId} = context
  if (context.fileKeys.size === 0) return
  for (const key of [...context.fileKeys].sort()) {
    const archivePath = archivePathOfKey(organizationId, key)
    if (!archivePath) {
      logger.warn(
        '[MEMBER-DATA-COPY] Clé de fichier hors de l’association écartée',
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

const planCopy = async (
  channel: MemberDataCopyChannel
): Promise<MemberCopyPlan> => {
  const plan = planMemberCopyTables(
    planExportTables(await listForcedRlsTablesDao()),
    {includeBoardThread: channel !== 'online'}
  )
  for (const column of plan.undeclaredSensitiveColumns) {
    logger.warn(
      '[MEMBER-DATA-COPY] Colonne au nom sensible non déclarée retirée',
      {
        table: column.table,
        column: column.column,
      }
    )
  }
  return plan
}

/** Les notes d'introduction du README (choix 11). */
const introNotesOf = (
  t: ReadmeTranslator,
  scope: MemberCopyBuildScope
): string[] => {
  const names = scope.profiles.map((profile) => profile.name).join(', ')
  const online = scope.channel === 'online'
  const notes: string[] = []
  if (scope.profiles.length === 0) notes.push(t('notes.noProfile'))
  else if (online) notes.push(t('notes.coveredProfiles', {names}))
  else notes.push(t('notes.coveredByBureau', {names}))
  if (online && scope.additionalOnOtherProfiles && scope.profiles.length > 0) {
    notes.push(t('notes.additionalOn'))
  }
  for (const profile of scope.profiles) {
    if (online && profile.cutoffDay) {
      notes.push(
        t('notes.beforeSale', {name: profile.name, date: profile.cutoffDay})
      )
    }
  }
  notes.push(online ? t('notes.boardThread') : t('notes.boardThreadIncluded'))
  return notes
}

const translatorOf = async (namespace: string): Promise<Translator> =>
  (await getTranslations({
    locale: PRODUCT_LOCALE,
    namespace,
  })) as unknown as Translator

const runCopy = async (
  context: CopyContext,
  scope: MemberCopyBuildScope,
  associationName: string,
  startedAt: Date
): Promise<number> => {
  const plan = await planCopy(scope.channel)
  const t = await translatorOf('MemberDataCopy.readme')
  const tables = await translatorOf('DataExport.readme')

  await writeTables(context, plan, tables)
  await writeAccounts(context, t)
  await writeOriginalFiles(context, t)

  const readme = buildReadme({
    t,
    associationName,
    startedAt,
    finishedAt: new Date(),
    files: context.readmeFiles,
    excludedTables: plan.excludedTables,
    excludedColumns: plan.excludedColumns,
    undeclaredSensitiveColumns: plan.undeclaredSensitiveColumns,
    missingFiles: context.missingFiles,
    introNotes: introNotesOf(t, scope),
    originalFilesNotes: [t('notes.invoicePdfs')],
  })
  await context.writer.addEntry(README_FILE, () => Readable.from([readme]))
  return context.writer.close()
}

/**
 * Génère l'archive d'une copie sous `{DATA_EXPORT_ROOT}/{org}/member-copies/`
 * et rend sa taille (tâche 6 du plan), top-down : portée → plan → tables
 * (pages de 500, un `withTenant` par page, contrôle de l'association **et**
 * de la portée) → compte → fichiers d'origine → README en dernier. Un échec
 * efface la partie écrite et lève.
 */
export const buildMemberDataCopyArchiveService = async ({
  organizationId,
  copyId,
  scope,
  onProgress,
}: BuildMemberDataCopyInput): Promise<BuildMemberDataCopyResult> => {
  const startedAt = new Date()
  const identity = await getOrganizationByIdDao(organizationId)
  if (!identity) throw new Error('Association introuvable pour la copie')
  const writer = await openZipArchiveWriter(
    memberDataCopyArchivePathOf(organizationId, copyId)
  )

  try {
    const keys = await resolveMemberCopyScope(organizationId, scope)
    const context: CopyContext = {
      organizationId,
      keys,
      onProgress,
      writer,
      fileKeys: new Set(),
      readmeFiles: [],
      missingFiles: [],
    }
    return {byteSize: await runCopy(context, scope, identity.name, startedAt)}
  } catch (error) {
    await writer.abort()
    throw error
  }
}
