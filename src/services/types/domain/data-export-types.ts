/**
 * Types de domaine de l'export des données d'une association (s38, ADR 084 à
 * 086). Écrits **sans importer le modèle Drizzle** (`rule-architecture`).
 */
import {calendarDayOf} from './water-analysis-types'

export {
  DATA_EXPORT_BUILD_JOB_KIND,
  DATA_EXPORT_PURGE_JOB_KIND,
} from './scheduled-job-types'

/** Les états d'un export (ADR 086 §1), ceux de l'énuméré `data_export_status`. */
export const DATA_EXPORT_STATUSES = [
  'requested',
  'running',
  'ready',
  'failed',
  'expired',
] as const

export type DataExportStatus = (typeof DATA_EXPORT_STATUSES)[number]

/**
 * Bail d'une génération (ADR 086 §3) : un `heartbeat_at` plus vieux que cela
 * laisse la génération reprenable par un autre passage.
 */
export const DATA_EXPORT_LEASE_MS = 2 * 60 * 1000

/** Renouvellement du bail, au plus souvent (ADR 086 §3). */
export const DATA_EXPORT_HEARTBEAT_MS = 30 * 1000

/** Lignes lues par page, chaque page dans son propre `withTenant` (ADR 086 §4). */
export const DATA_EXPORT_PAGE_SIZE = 500

/** La ligne d'état d'un export, telle que les services la manipulent. */
export type DataExport = {
  organizationId: string
  generationId: string
  status: DataExportStatus
  requestedByUserId: string | null
  requestedAt: Date
  startedAt: Date | null
  heartbeatAt: Date | null
  readyAt: Date | null
  failedAt: Date | null
  expiresAt: Date | null
  byteSize: number | null
}

/**
 * L'état lu par l'écran (design s38) : `expired` est **dérivé** dès que
 * l'échéance est passée, même si la purge n'a pas encore tourné.
 */
export type DataExportStatusDTO =
  | {status: 'none'}
  | {
      status: DataExportStatus
      generationId: string
      requestedAt: Date
      requestedByName: string | null
      readyAt: Date | null
      failedAt: Date | null
      expiresAt: Date | null
      byteSize: number | null
    }

/** Une colonne d'une table scopée, lue dans le catalogue Postgres (ADR 084 §1). */
export type ExportCatalogColumn = {
  name: string
  /** Type Postgres, tel que `format_type` l'écrit. */
  type: string
  notNull: boolean
}

/** Une table sous RLS forcée, ses colonnes dans l'ordre de déclaration. */
export type ExportCatalogTable = {
  table: string
  columns: ExportCatalogColumn[]
  /** Colonnes de la clé primaire, dans l'ordre de la clé ; vide si aucune. */
  primaryKey: string[]
}

/** Une ligne lue d'une table, colonne → valeur telle que `pg` la rend. */
export type ExportRow = Record<string, unknown>

/** Un compte rattaché à l'association (plan identité, ADR 084 §5). */
export type ExportAccountRow = {
  id: string
  name: string
  email: string
  /** Rôle courant dans cette association ; `null` : compte lié à une fiche seulement. */
  role: string | null
  /** L'association du rattachement `member`, quand il existe (contrôle défensif). */
  memberOrganizationId: string | null
}

/** Une invitation Better Auth de l'association, sans son identifiant. */
export type ExportInvitationRow = {
  organizationId: string
  email: string
  role: string | null
  status: string
  createdAt: Date
  expiresAt: Date
  inviterId: string
}

/**
 * Le nom de l'archive au téléchargement, sans donnée nominative (ADR 085 §6) :
 * `export-donnees-AAAA-MM-JJ.zip`, jour de Paris de la préparation.
 */
export const dataExportFileNameOf = (readyAt: Date): string =>
  `export-donnees-${calendarDayOf(readyAt)}.zip`
