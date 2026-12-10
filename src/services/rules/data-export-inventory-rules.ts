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

/**
 * Une table exportée hors de `tables/`, par une source explicite du moteur
 * (s39, ADR 087) : le plan identité n'est pas sous RLS forcée, le catalogue
 * ne la voit pas.
 */
export type ExportExplicitSource = {
  table: string
  fileName: string
  reason: string
}

type ExportCompletenessInput = {
  scopedTables: readonly string[]
  exportedTables: readonly string[]
  excludedTables: readonly ExportExcludedTable[]
  explicitSources: readonly ExportExplicitSource[]
}

const assertExplicitSources = (
  explicitSources: readonly ExportExplicitSource[]
): void => {
  for (const entry of explicitSources) {
    if (!entry.reason.trim() || !entry.fileName.trim()) {
      throw new Error(
        `Source explicite sans motif ou sans fichier pour la table ${entry.table}`
      )
    }
  }
}

/**
 * Les tables scopées que l'export ne couvre pas (s39, ADR 087) : ni dans le
 * plan, ni exclues avec motif, ni écrites par une source explicite. Triées et
 * dédoublonnées. Un motif ou un fichier vide fait échouer en nommant la table.
 */
export const findUncoveredScopedTables = (
  input: ExportCompletenessInput
): string[] => {
  assertReasons({excludedTables: input.excludedTables, excludedColumns: []})
  assertExplicitSources(input.explicitSources)
  const covered = new Set([
    ...input.exportedTables,
    ...input.excludedTables.map((entry) => entry.table),
    ...input.explicitSources.map((entry) => entry.table),
  ])
  return [...new Set(input.scopedTables)]
    .filter((table) => !covered.has(table))
    .sort()
}

/**
 * Registre des sources explicites (s39, ADR 087 ; fichiers d'ADR 084 §5) :
 * le moteur y lit les noms de ses fichiers `comptes/`, le test de complétude
 * y lit leur couverture.
 */
export const EXPORT_EXPLICIT_SOURCES: readonly ExportExplicitSource[] = [
  {
    table: 'member',
    fileName: 'comptes/comptes.csv',
    reason:
      'Plan identité (ADR 014), hors RLS forcée : les comptes de l’association sont écrits par le moteur, sans colonne secrète.',
  },
  {
    table: 'invitation',
    fileName: 'comptes/invitations.csv',
    reason:
      'Plan identité (ADR 014), hors RLS forcée : les invitations de l’association sont écrites par le moteur, sans jeton.',
  },
]

/** Ce que l'on sait d'une table fautive pour la rattacher à sa story. */
export type UncoveredTableContext = {
  modelFile?: string
  classificationLine?: string
}

/**
 * Le message d'échec du test de complétude (s39, critère 4) : par table, son
 * fichier de modèle et sa ligne du classement de `docs/architecture.md`, qui
 * porte la story ; puis la consigne de correction.
 */
export const formatUncoveredTablesReport = (
  uncovered: readonly string[],
  lookup: (table: string) => UncoveredTableContext
): string => {
  const lines = uncovered.map((table) => {
    const context = lookup(table)
    const modelFile = context.modelFile ?? 'fichier de modèle introuvable'
    const classification =
      context.classificationLine?.trim() ??
      'absente du classement de docs/architecture.md'
    return `- ${table} — ${modelFile} — ${classification}`
  })
  return [
    `Tables scopées ni exportées ni exclues (${uncovered.length}) :`,
    ...lines,
    'Pour chacune : la passer sous RLS forcée (elle entre dans tables/), la déclarer dans EXPORT_EXPLICIT_SOURCES si le moteur l’écrit ailleurs, ou l’ajouter à EXPORT_EXCLUDED_TABLES avec son motif (src/services/rules/data-export-inventory-rules.ts, ADR 087).',
  ].join('\n')
}
