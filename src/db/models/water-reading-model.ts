import {sql} from 'drizzle-orm'
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core'

import {organization} from './auth-model'
import {parcel} from './parcel-model'

/**
 * Releve d'eau importe (s17, ADR 079) : un releve par compteur et par date.
 * Table metier : RLS forcee, policy `tenant_isolation` (ADR 002).
 *
 * - `parcel_id` est la parcelle qui porte le compteur a l'import, en
 *   `RESTRICT` : un historique ne disparait pas par ricochet.
 * - `meter_number` est recopie tel qu'il est lu : il reste exact si le
 *   compteur est change plus tard.
 * - **Aucune colonne de proprietaire** : il se lit a la date du releve dans
 *   `parcel_ownership` (ADR 029). **Aucune consommation** : elle se calcule a
 *   la lecture, entre deux releves consecutifs.
 * - `UNIQUE (organization_id, meter_number, read_on)` est la cle
 *   d'idempotence de l'import.
 */
export const waterReading = pgTable(
  'water_reading',
  {
    id: uuid('id')
      .default(sql`uuid_generate_v4()`)
      .primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, {onDelete: 'cascade'}),
    parcelId: uuid('parcel_id')
      .notNull()
      .references(() => parcel.id, {onDelete: 'restrict'}),
    meterNumber: text('meter_number').notNull(),
    readOn: date('read_on', {mode: 'string'}).notNull(),
    indexValue: integer('index_value').notNull(),
    isEstimated: boolean('is_estimated').default(false).notNull(),
    createdAt: timestamp('created_at', {withTimezone: true})
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique('water_reading_organization_meter_read_on_unique').on(
      table.organizationId,
      table.meterNumber,
      table.readOn
    ),
    index('water_reading_parcel_read_on_idx').on(table.parcelId, table.readOn),
    check('water_reading_index_value_check', sql`${table.indexValue} >= 0`),
  ]
)

export type WaterReadingModel = typeof waterReading.$inferSelect
export type AddWaterReadingModel = typeof waterReading.$inferInsert
