import {sql} from 'drizzle-orm'
import {
  boolean,
  check,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'

import {associationCategory} from './association-category-model'
import {organization} from './auth-model'
import {memberProfile} from './member-profile-model'

export const classifiedAdStatusEnum = pgEnum('classified_ad_status', [
  'pending',
  'published',
  'rejected',
])

/**
 * Petite annonce soumise par un membre (s35a, modérée par le bureau en s35b).
 * Table métier : RLS forcée, policy `tenant_isolation` (ADR 002).
 *
 * - Un seul enregistrement par annonce : le workflow est porté par la ligne
 *   (`status`, dernier rejet, renvoi, `edited_by_board`). Aucune colonne vers
 *   le compte qui décide, aucun journal d'événements (D6).
 * - `member_id` désigne la **fiche** de l'auteur (`member_profile`, ADR 049),
 *   résolue par la session ; `ON DELETE RESTRICT`.
 * - `category_id` : une catégorie du domaine `classified_ad` (ADR 028) ;
 *   `ON DELETE RESTRICT`, la suppression d'une catégorie est logique.
 * - Au moins une coordonnée (téléphone ou email), aussi garantie en base.
 * - Aucune expiration : seule une suppression physique retire une annonce.
 */
export const classifiedAd = pgTable(
  'classified_ad',
  {
    id: uuid('id')
      .default(sql`uuid_generate_v4()`)
      .primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, {onDelete: 'cascade'}),
    memberId: uuid('member_id')
      .notNull()
      .references(() => memberProfile.id, {onDelete: 'restrict'}),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => associationCategory.id, {onDelete: 'restrict'}),
    title: text('title').notNull(),
    body: text('body').notNull(),
    contactPhone: text('contact_phone'),
    contactEmail: text('contact_email'),
    status: classifiedAdStatusEnum('status').default('pending').notNull(),
    rejectionReason: text('rejection_reason'),
    rejectedAt: timestamp('rejected_at', {withTimezone: true}),
    resubmittedAt: timestamp('resubmitted_at', {withTimezone: true}),
    editedByBoard: boolean('edited_by_board').default(false).notNull(),
    submittedAt: timestamp('submitted_at', {withTimezone: true})
      .defaultNow()
      .notNull(),
    publishedAt: timestamp('published_at', {withTimezone: true}),
    updatedAt: timestamp('updated_at', {withTimezone: true})
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('classified_ad_organization_status_published_idx').on(
      table.organizationId,
      table.status,
      table.publishedAt.desc()
    ),
    check(
      'classified_ad_contact_required_check',
      sql`${table.contactPhone} IS NOT NULL OR ${table.contactEmail} IS NOT NULL`
    ),
  ]
)

export type ClassifiedAdModel = typeof classifiedAd.$inferSelect
export type AddClassifiedAdModel = typeof classifiedAd.$inferInsert
export type ClassifiedAdStatusModel =
  (typeof classifiedAdStatusEnum.enumValues)[number]
