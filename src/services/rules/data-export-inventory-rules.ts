import type {
  ExportCatalogColumn,
  ExportCatalogTable,
} from '../types/domain/data-export-types'

/**
 * Inventaire et registres d'exclusion de l'export (s38, ADR 084). Règles
 * pures : l'inventaire vient du catalogue Postgres (tables sous RLS forcée),
 * jamais d'une liste écrite à la main. s39 compare l'inventaire des sources à
 * `planExportTables` + `EXPORT_EXCLUDED_TABLES`, sans base.
 */

/** Une table exclue de l'export, avec son motif obligatoire. */
export type ExportExcludedTable = {table: string; reason: string}

/** Une colonne exclue de l'export, avec son motif obligatoire. */
export type ExportExcludedColumn = {
  table: string
  column: string
  reason: string
}

export type ExportExclusionRegistries = {
  excludedTables: readonly ExportExcludedTable[]
  excludedColumns: readonly ExportExcludedColumn[]
}

/** Une table exportée : son fichier, ses colonnes retenues, sa clé. */
export type PlannedExportTable = {
  table: string
  fileName: string
  columns: ExportCatalogColumn[]
  primaryKey: string[]
}

export type ExportPlan = {
  tables: PlannedExportTable[]
  excludedTables: ExportExcludedTable[]
  excludedColumns: ExportExcludedColumn[]
  /** Colonnes au nom sensible, non déclarées : retirées par défaut, journalisées. */
  undeclaredSensitiveColumns: {table: string; column: string}[]
}

/** Registre des tables exclues (ADR 084 §3). */
export const EXPORT_EXCLUDED_TABLES: readonly ExportExcludedTable[] = [
  {
    table: 'scheduled_job',
    reason:
      'File technique du planificateur : elle ne porte que des identifiants de tâches.',
  },
  {
    table: 'rate_limit_event',
    reason:
      'Empreintes hachées du limiteur de demandes, purgées sous 24 heures : rien à exporter (s08b).',
  },
  {
    table: 'email_send_budget',
    reason: 'Compteur technique des envois du jour.',
  },
  {
    table: 'deferred_email',
    reason:
      'Emails déjà rendus et porteurs de jetons ; leur objet métier est exporté par sa table d’origine.',
  },
  {
    table: 'billing_sync_state',
    reason:
      'Curseur technique de synchronisation ; les factures sont exportées dans member_invoice.',
  },
  {
    table: 'invoice_status_alert',
    reason: 'Dédoublonnage technique des alertes envoyées au bureau.',
  },
  {
    table: 'data_export',
    reason: 'État de l’export lui-même.',
  },
]

/** Registre des colonnes exclues (ADR 084 §4) : des secrets. */
export const EXPORT_EXCLUDED_COLUMNS: readonly ExportExcludedColumn[] = [
  {
    table: 'campaign_recipient',
    column: 'unsubscribe_token',
    reason: 'Secret du lien de désinscription d’un destinataire.',
  },
  {
    table: 'member_profile_email',
    column: 'confirmation_token_hash',
    reason: 'Empreinte du secret de confirmation d’une adresse.',
  },
]

/** Un nom de colonne qui évoque un secret : défaut fermé (ADR 084 §4). */
export const SENSITIVE_COLUMN_PATTERN = /token|secret|hash|password/i

/** Le fichier d'une table dans l'archive (ADR 084 §2). */
export const exportFileNameOf = (table: string): string => `tables/${table}.csv`

const DEFAULT_REGISTRIES: ExportExclusionRegistries = {
  excludedTables: EXPORT_EXCLUDED_TABLES,
  excludedColumns: EXPORT_EXCLUDED_COLUMNS,
}

const assertReasons = (registries: ExportExclusionRegistries): void => {
  for (const entry of registries.excludedTables) {
    if (!entry.reason.trim()) {
      throw new Error(`Motif d'exclusion vide pour la table ${entry.table}`)
    }
  }
  for (const entry of registries.excludedColumns) {
    if (!entry.reason.trim()) {
      throw new Error(
        `Motif d'exclusion vide pour la colonne ${entry.table}.${entry.column}`
      )
    }
  }
}

type ColumnSplit = {
  kept: ExportCatalogColumn[]
  excluded: ExportExcludedColumn[]
  undeclared: {table: string; column: string}[]
}

const splitColumns = (
  catalogTable: ExportCatalogTable,
  excludedColumns: readonly ExportExcludedColumn[]
): ColumnSplit => {
  const split: ColumnSplit = {kept: [], excluded: [], undeclared: []}
  for (const catalogColumn of catalogTable.columns) {
    const declared = excludedColumns.find(
      (entry) =>
        entry.table === catalogTable.table &&
        entry.column === catalogColumn.name
    )
    if (declared) split.excluded.push(declared)
    else if (SENSITIVE_COLUMN_PATTERN.test(catalogColumn.name)) {
      split.undeclared.push({
        table: catalogTable.table,
        column: catalogColumn.name,
      })
    } else split.kept.push(catalogColumn)
  }
  return split
}

/**
 * Le plan d'export : chaque table du catalogue moins les tables exclues,
 * chaque colonne moins les colonnes exclues et les colonnes au nom sensible
 * non déclarées. Une table exportée sans clé primaire ne se lit pas par
 * pages : l'export échoue en la nommant.
 */
export const planExportTables = (
  catalogTables: readonly ExportCatalogTable[],
  registries: ExportExclusionRegistries = DEFAULT_REGISTRIES
): ExportPlan => {
  assertReasons(registries)
  const plan: ExportPlan = {
    tables: [],
    excludedTables: [],
    excludedColumns: [],
    undeclaredSensitiveColumns: [],
  }

  for (const catalogTable of catalogTables) {
    const excluded = registries.excludedTables.find(
      (entry) => entry.table === catalogTable.table
    )
    if (excluded) {
      plan.excludedTables.push(excluded)
      continue
    }
    if (catalogTable.primaryKey.length === 0) {
      throw new Error(
        `Table ${catalogTable.table} sans clé primaire : elle ne peut pas être exportée par pages`
      )
    }
    const split = splitColumns(catalogTable, registries.excludedColumns)
    plan.excludedColumns.push(...split.excluded)
    plan.undeclaredSensitiveColumns.push(...split.undeclared)
    plan.tables.push({
      table: catalogTable.table,
      fileName: exportFileNameOf(catalogTable.table),
      columns: split.kept,
      primaryKey: catalogTable.primaryKey,
    })
  }

  return plan
}
