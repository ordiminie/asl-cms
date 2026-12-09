import {bigint, pgEnum, pgTable, timestamp, uuid} from 'drizzle-orm/pg-core'

import {organization, user} from './auth-model'

export const dataExportStatusEnum = pgEnum('data_export_status', [
  'requested',
  'running',
  'ready',
  'failed',
  'expired',
])

/**
 * État de l'export des données d'une association (s38, ADR 086 §1) : une
 * ligne au plus par association, la règle « une archive à la fois » est
 * structurelle. Table métier : RLS forcée, policy `tenant_isolation`
 * (ADR 002) ; exclue de l'export lui-même (ADR 084).
 *
 * - `generation_id` nomme l'archive (`{org}/{generation}.zip`, chemin déduit,
 *   jamais stocké, ADR 085) et sert de clé d'idempotence aux tâches.
 * - `heartbeat_at` porte le bail renouvelé de la génération (ADR 086 §3).
 * - Aucune colonne `_key` : l'archive n'entre pas dans l'inventaire des clés
 *   de fichier (ADR 045).
 */
export const dataExport = pgTable('data_export', {
  organizationId: uuid('organization_id')
    .primaryKey()
    .references(() => organization.id, {onDelete: 'cascade'}),
  generationId: uuid('generation_id').notNull().unique(),
  status: dataExportStatusEnum('status').notNull(),
  requestedByUserId: uuid('requested_by_user_id').references(() => user.id, {
    onDelete: 'set null',
  }),
  requestedAt: timestamp('requested_at', {withTimezone: true}).notNull(),
  startedAt: timestamp('started_at', {withTimezone: true}),
  heartbeatAt: timestamp('heartbeat_at', {withTimezone: true}),
  readyAt: timestamp('ready_at', {withTimezone: true}),
  failedAt: timestamp('failed_at', {withTimezone: true}),
  expiresAt: timestamp('expires_at', {withTimezone: true}),
  byteSize: bigint('byte_size', {mode: 'number'}),
})

export type DataExportModel = typeof dataExport.$inferSelect
export type AddDataExportModel = typeof dataExport.$inferInsert
