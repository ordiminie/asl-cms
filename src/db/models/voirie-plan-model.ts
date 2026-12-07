import {integer, pgTable, text, timestamp, uuid} from 'drizzle-orm/pg-core'

import {organization} from './auth-model'

/**
 * Plan des voiries d'une association (s34, ADR 082 §3) : une ligne au plus par
 * association, pas de ligne = pas de plan. Table metier : RLS forcee, policy
 * `tenant_isolation` (ADR 002).
 *
 * `image_key` suit la convention de colonne de cle de fichier (`_key`) lue par
 * l'inventaire de s12c ; le fichier est stocke tel quel (portee `voirie`).
 */
export const voiriePlan = pgTable('voirie_plan', {
  organizationId: uuid('organization_id')
    .primaryKey()
    .references(() => organization.id, {onDelete: 'cascade'}),
  imageKey: text('image_key').notNull(),
  byteSize: integer('byte_size').notNull(),
  uploadedAt: timestamp('uploaded_at', {withTimezone: true})
    .defaultNow()
    .notNull(),
})

export type VoiriePlanModel = typeof voiriePlan.$inferSelect
export type AddVoiriePlanModel = typeof voiriePlan.$inferInsert
