import fs from 'node:fs'
import path from 'node:path'

import {is} from 'drizzle-orm'
import {getTableConfig, PgTable} from 'drizzle-orm/pg-core'
import {describe, expect, it} from 'vitest'

import {
  EXPORT_EXCLUDED_COLUMNS,
  EXPORT_EXCLUDED_TABLES,
  SENSITIVE_COLUMN_PATTERN,
} from '@/services/rules/data-export-inventory-rules'

import fr from '../../messages/fr.json'
import {stillForcedTablesIn} from './schema-inventory-sources'

/**
 * Registres d'exclusion de l'export confrontés aux sources (s38, ADR 084) :
 * les tables forcées des migrations d'un côté, les colonnes des modèles de
 * l'autre. Une table scopée ajoutée par une story future doit y déclarer ses
 * colonnes secrètes et sa description du README, sinon ce test échoue.
 *
 * Vit hors de `src/db/models/` (voir `rls-inventory.test.ts`).
 */

const MIGRATIONS_DIR = path.resolve(
  import.meta.dirname,
  '../../drizzle/migrations'
)

const forcedTables = (): string[] =>
  stillForcedTablesIn(
    fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((name) => name.endsWith('.sql'))
      .map((name) => fs.readFileSync(path.join(MIGRATIONS_DIR, name), 'utf8'))
  )

const modelModules = import.meta.glob('./models/*-model.ts', {
  eager: true,
}) as Record<string, Record<string, unknown>>

const columnsByTable = new Map(
  Object.values(modelModules)
    .flatMap((module) => Object.values(module))
    .filter((value): value is PgTable => is(value, PgTable))
    .map((table) => getTableConfig(table))
    .map((config) => [config.name, config.columns.map((c) => c.name)])
)

const excludedTableNames = new Set(
  EXPORT_EXCLUDED_TABLES.map((entry) => entry.table)
)

const exportedTables = (): string[] =>
  forcedTables().filter((table) => !excludedTableNames.has(table))

describe('registres d’exclusion de l’export — confrontés aux sources (s38)', () => {
  it('chaque table exclue est une table sous RLS forcée des migrations', () => {
    const forced = forcedTables()
    const unknown = EXPORT_EXCLUDED_TABLES.map((entry) => entry.table).filter(
      (table) => !forced.includes(table)
    )

    expect(unknown).toEqual([])
  })

  it('chaque colonne exclue existe dans les modèles', () => {
    const unknown = EXPORT_EXCLUDED_COLUMNS.filter(
      ({table, column}) => !columnsByTable.get(table)?.includes(column)
    ).map(({table, column}) => `${table}.${column}`)

    expect(unknown).toEqual([])
  })

  it('toute colonne au nom sensible d’une table exportée est déclarée', () => {
    const undeclared = exportedTables().flatMap((table) =>
      (columnsByTable.get(table) ?? [])
        .filter((column) => SENSITIVE_COLUMN_PATTERN.test(column))
        .filter(
          (column) =>
            !EXPORT_EXCLUDED_COLUMNS.some(
              (entry) => entry.table === table && entry.column === column
            )
        )
        .map((column) => `${table}.${column}`)
    )

    expect(undeclared).toEqual([])
  })

  it('toute table exportée a sa description au README (DataExport.readme.tables)', () => {
    const descriptions = fr.DataExport.readme.tables as Record<string, string>
    const missing = exportedTables().filter(
      (table) => !descriptions[table]?.trim()
    )

    expect(missing).toEqual([])
  })

  it('connaît les colonnes de chaque table forcée (le modèle est chargé)', () => {
    const unloaded = forcedTables().filter(
      (table) => !columnsByTable.has(table)
    )

    expect(unloaded).toEqual([])
  })
})
