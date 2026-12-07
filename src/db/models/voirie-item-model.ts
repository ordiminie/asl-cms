import {sql} from 'drizzle-orm'
import {
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'

import {associationCategory} from './association-category-model'
import {organization} from './auth-model'

export const voirieItemKindEnum = pgEnum('voirie_item_kind', ['path', 'gate'])

/**
 * Chemin ou portail de la voirie d'une association (s34, ADR 082 §1) : un
 * modele a **champs fixes** (ADR 007). Table metier : RLS forcee, policy
 * `tenant_isolation` (ADR 002).
 *
 * - `kind` distingue chemins et portails ; aucun lien portail → chemin.
 * - `status_id` : un statut du domaine `voirie_status` (ADR 028) ;
 *   `ON DELETE RESTRICT`.
 * - `message` facultatif : un « Bon etat » n'a rien a dire.
 * - `rank` porte l'ordre **dans son `kind`**, sans contrainte d'unicite (la
 *   renumerotation rang par rang la violerait, precedent `board_member`).
 */
export const voirieItem = pgTable(
  'voirie_item',
  {
    id: uuid('id')
      .default(sql`uuid_generate_v4()`)
      .primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, {onDelete: 'cascade'}),
    kind: voirieItemKindEnum('kind').notNull(),
    name: text('name').notNull(),
    statusId: uuid('status_id')
      .notNull()
      .references(() => associationCategory.id, {onDelete: 'restrict'}),
    message: text('message'),
    rank: integer('rank').notNull(),
    createdAt: timestamp('created_at', {withTimezone: true})
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', {withTimezone: true})
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('voirie_item_organization_kind_rank_idx').on(
      table.organizationId,
      table.kind,
      table.rank
    ),
  ]
)

export type VoirieItemModel = typeof voirieItem.$inferSelect
export type AddVoirieItemModel = typeof voirieItem.$inferInsert
export type VoirieItemKindModel = (typeof voirieItemKindEnum.enumValues)[number]
