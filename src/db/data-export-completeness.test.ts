import fs from 'node:fs'
import path from 'node:path'

import {is} from 'drizzle-orm'
import {getTableConfig, PgTable, pgTable, uuid} from 'drizzle-orm/pg-core'
import {describe, expect, it} from 'vitest'

import {
  EXPORT_EXCLUDED_TABLES,
  EXPORT_EXPLICIT_SOURCES,
  type ExportExcludedTable,
  findUncoveredScopedTables,
  formatUncoveredTablesReport,
  planExportTables,
  type UncoveredTableContext,
} from '@/services/rules/data-export-inventory-rules'
import type {ExportCatalogTable} from '@/services/types/domain/data-export-types'

import {
  listedTablesIn,
  sliceSection,
  stillForcedTablesIn,
} from './schema-inventory-sources'

/**
 * Garde-fou de complétude de l'export (s39, ADR 087).
 *
 * L'inventaire des tables scopées (colonne `organization_id` des modèles,
 * union des tables sous RLS forcée des migrations) est comparé à ce que
 * l'export couvre : son plan (`planExportTables`), ses sources explicites
 * (`EXPORT_EXPLICIT_SOURCES`) et ses exclusions avec motif
 * (`EXPORT_EXCLUDED_TABLES`). Une table scopée ajoutée sans toucher à
 * l'export fait échouer ce test, en nommant son modèle et sa story.
 *
 * Sans base : le catalogue réel reste couvert par l'e2e de s38. Vit hors de
 * `src/db/models/` (voir `rls-inventory.test.ts`).
 */

const ROOT = path.resolve(import.meta.dirname, '../..')
const MIGRATIONS_DIR = path.join(ROOT, 'drizzle/migrations')
const ARCHITECTURE = path.join(ROOT, 'docs/architecture.md')

type ModelModules = Record<string, Record<string, unknown>>

type ModelTable = {
  name: string
  modelFile: string
  config: ReturnType<typeof getTableConfig>
}

const modelModules = import.meta.glob('./models/*-model.ts', {
  eager: true,
}) as ModelModules

const modelTablesOf = (modules: ModelModules): ModelTable[] =>
  Object.entries(modules).flatMap(([key, module]) =>
    Object.values(module)
      .filter((value): value is PgTable => is(value, PgTable))
      .map((table) => getTableConfig(table))
      .map((config) => ({
        name: config.name,
        modelFile: key.replace(/^\.\//, 'src/db/'),
        config,
      }))
  )

const forcedTables = (): string[] =>
  stillForcedTablesIn(
    fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((name) => name.endsWith('.sql'))
      .map((name) => fs.readFileSync(path.join(MIGRATIONS_DIR, name), 'utf8'))
  )

/** D1 : porte `organization_id`, ou est sous RLS forcée. */
const scopedTablesOf = (
  modelTables: readonly ModelTable[],
  forced: readonly string[]
): string[] => [
  ...new Set([
    ...modelTables
      .filter(({config}) =>
        config.columns.some((column) => column.name === 'organization_id')
      )
      .map(({name}) => name),
    ...forced,
  ]),
]

const catalogTableOf = ({config}: ModelTable): ExportCatalogTable => ({
  table: config.name,
  columns: config.columns.map((column) => ({
    name: column.name,
    type: column.getSQLType(),
    notNull: column.notNull,
  })),
  primaryKey: [
    ...config.columns
      .filter((column) => column.primary)
      .map((column) => column.name),
    ...config.primaryKeys.flatMap((key) =>
      key.columns.map((column) => column.name)
    ),
  ],
})

/** D2 : les tables que le plan d'export range sous `tables/`. */
const exportedTablesOf = (
  modelTables: readonly ModelTable[],
  forced: readonly string[]
): string[] =>
  planExportTables(
    modelTables
      .filter(({name}) => forced.includes(name))
      .map((table) => catalogTableOf(table))
  ).tables.map((table) => table.table)

const classificationLines = (): Map<string, string> => {
  const section = sliceSection(
    fs.readFileSync(ARCHITECTURE, 'utf8'),
    '### Classement RLS',
    '## Integration points'
  )
  return new Map(
    section
      .split('\n')
      .flatMap((line) =>
        listedTablesIn(line).map((table) => [table, line] as const)
      )
  )
}

const lookupOf =
  (modelTables: readonly ModelTable[]) =>
  (table: string): UncoveredTableContext => ({
    modelFile: modelTables.find(({name}) => name === table)?.modelFile,
    classificationLine: classificationLines().get(table),
  })

const uncoveredOf = (
  modelTables: readonly ModelTable[],
  excludedTables: readonly ExportExcludedTable[] = EXPORT_EXCLUDED_TABLES
): string[] => {
  const forced = forcedTables()
  return findUncoveredScopedTables({
    scopedTables: scopedTablesOf(modelTables, forced),
    exportedTables: exportedTablesOf(modelTables, forced),
    excludedTables,
    explicitSources: EXPORT_EXPLICIT_SOURCES,
  })
}

const controlTable = pgTable('controle_s39', {
  id: uuid('id').primaryKey(),
  organizationId: uuid('organization_id'),
})

describe('complétude de l’export — inventaire scopé contre couverture (s39)', () => {
  it('lit l’union : colonne organization_id et RLS forcée', () => {
    const scoped = scopedTablesOf(modelTablesOf(modelModules), forcedTables())

    expect(scoped).toContain('content_block')
    expect(scoped).toContain('member')
    expect(scoped).toContain('invitation')
  })

  it('toute table scopée est exportée, écrite par une source explicite ou exclue avec motif', () => {
    const modelTables = modelTablesOf(modelModules)
    const uncovered = uncoveredOf(modelTables)

    expect(
      uncovered,
      formatUncoveredTablesReport(uncovered, lookupOf(modelTables))
    ).toEqual([])
  })

  it('échoue sur une table de contrôle scopée que l’export ignore, et la nomme', () => {
    const modelTables = modelTablesOf({
      ...modelModules,
      './data-export-completeness.test.ts': {controlTable},
    })
    const uncovered = uncoveredOf(modelTables)
    const report = formatUncoveredTablesReport(uncovered, lookupOf(modelTables))

    expect(uncovered).toEqual(['controle_s39'])
    expect(report).toContain(
      'controle_s39 — src/db/data-export-completeness.test.ts'
    )
    expect(report).toContain('absente du classement de docs/architecture.md')
  })

  it('refuse un registre d’exclusions dont un motif est vide, en nommant la table', () => {
    const withEmptyReason = EXPORT_EXCLUDED_TABLES.map((entry) =>
      entry.table === 'scheduled_job' ? {...entry, reason: '  '} : entry
    )

    expect(() =>
      uncoveredOf(modelTablesOf(modelModules), withEmptyReason)
    ).toThrow('scheduled_job')
  })
})
