import fs from 'node:fs'
import path from 'node:path'

import {is} from 'drizzle-orm'
import {getTableConfig, PgTable} from 'drizzle-orm/pg-core'
import {describe, expect, it} from 'vitest'

import {
  findStaleMemberCopyClassifications,
  findUnclassifiedMemberCopyTables,
  formatUnclassifiedMemberCopyTablesReport,
  MEMBER_COPY_EXCLUDED_COLUMNS,
  MEMBER_COPY_TABLE_SCOPES,
} from '@/services/rules/member-data-copy-scope-rules'

import {stillForcedTablesIn} from './schema-inventory-sources'

/**
 * Garde-fou de portée de la copie de membre (s40, D11, ADR 088), miroir de
 * `data-export-completeness.test.ts` (s39) : chaque table sous RLS forcée des
 * migrations est classée dans `MEMBER_COPY_TABLE_SCOPES`, et rien d'autre.
 * Une table ajoutée sans classement fait échouer ce test, en nommant son
 * modèle : elle ne fuit pas dans la copie, et n'y manque pas en silence.
 */

const ROOT = path.resolve(import.meta.dirname, '../..')
const MIGRATIONS_DIR = path.join(ROOT, 'drizzle/migrations')

type ModelModules = Record<string, Record<string, unknown>>

const modelModules = import.meta.glob('./models/*-model.ts', {
  eager: true,
}) as ModelModules

const modelTables = Object.entries(modelModules).flatMap(([key, module]) =>
  Object.values(module)
    .filter((value): value is PgTable => is(value, PgTable))
    .map((table) => ({
      config: getTableConfig(table),
      modelFile: key.replace(/^\.\//, 'src/db/'),
    }))
)

const columnsOf = (table: string): string[] | undefined =>
  modelTables
    .find(({config}) => config.name === table)
    ?.config.columns.map((column) => column.name)

const modelFileOf = (table: string): string | undefined =>
  modelTables.find(({config}) => config.name === table)?.modelFile

const forcedTables = (): string[] =>
  stillForcedTablesIn(
    fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((name) => name.endsWith('.sql'))
      .map((name) => fs.readFileSync(path.join(MIGRATIONS_DIR, name), 'utf8'))
  )

describe('portée de la copie de membre — registre contre sources (s40)', () => {
  it('toute table sous RLS forcée est classée', () => {
    const unclassified = findUnclassifiedMemberCopyTables(forcedTables())

    expect(
      unclassified,
      formatUnclassifiedMemberCopyTablesReport(unclassified, modelFileOf)
    ).toEqual([])
  })

  it('toute table classée est sous RLS forcée, et classée une seule fois', () => {
    expect(findStaleMemberCopyClassifications(forcedTables())).toEqual([])
    const tables = MEMBER_COPY_TABLE_SCOPES.map((entry) => entry.table)
    expect(new Set(tables).size).toBe(tables.length)
  })

  it('tout motif est écrit', () => {
    for (const entry of MEMBER_COPY_TABLE_SCOPES) {
      if (entry.scope !== 'attached') {
        expect(entry.reason.trim(), entry.table).not.toBe('')
      }
    }
    for (const entry of MEMBER_COPY_EXCLUDED_COLUMNS) {
      expect(entry.reason.trim(), entry.table).not.toBe('')
    }
  })

  it('toute colonne de clé et toute colonne exclue existe dans le modèle de sa table', () => {
    for (const entry of MEMBER_COPY_TABLE_SCOPES) {
      if (entry.scope === 'outOfCopy') continue
      for (const key of entry.keys) {
        expect(
          columnsOf(entry.table),
          `${entry.table}.${key.column}`
        ).toContain(key.column)
      }
    }
    for (const entry of MEMBER_COPY_EXCLUDED_COLUMNS) {
      expect(
        columnsOf(entry.table),
        `${entry.table}.${entry.column}`
      ).toContain(entry.column)
    }
  })

  it('échoue sur une table de contrôle forcée que le registre ignore, et la nomme', () => {
    const unclassified = findUnclassifiedMemberCopyTables([
      ...forcedTables(),
      'controle_s40',
    ])
    const report = formatUnclassifiedMemberCopyTablesReport(
      unclassified,
      (table) =>
        table === 'controle_s40'
          ? 'src/db/member-data-copy-scope-sources.test.ts'
          : modelFileOf(table)
    )

    expect(unclassified).toContain('controle_s40')
    expect(report).toContain(
      'controle_s40 — src/db/member-data-copy-scope-sources.test.ts'
    )
  })
})
