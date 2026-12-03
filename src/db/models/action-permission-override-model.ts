import {sql} from 'drizzle-orm'
import {
  boolean,
  check,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'

import {organization, organizationRoleEnum, user} from './auth-model'

/**
 * Surcharge des droits par role d'une association (s37a, ADR 080). Le
 * registre d'actions du code reste la definition et le defaut (ADR 018) ; la
 * table ne porte que les **ecarts** au defaut, une ligne par case reglee.
 * Absence de ligne = defaut du registre. Jamais de ligne pour la presidence.
 * Table metier : RLS forcee, policy `tenant_isolation` (ADR 002).
 */
export const actionPermissionOverride = pgTable(
  'action_permission_override',
  {
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, {onDelete: 'cascade'}),
    actionId: text('action_id').notNull(),
    role: organizationRoleEnum('role').notNull(),
    allowed: boolean('allowed').notNull(),
    updatedAt: timestamp('updated_at', {withTimezone: true})
      .defaultNow()
      .notNull(),
    updatedBy: uuid('updated_by').references(() => user.id, {
      onDelete: 'set null',
    }),
  },
  (table) => [
    primaryKey({
      columns: [table.organizationId, table.actionId, table.role],
    }),
    check(
      'action_permission_override_role_not_owner_check',
      sql`${table.role} <> 'owner'`
    ),
  ]
)

export type ActionPermissionOverrideModel =
  typeof actionPermissionOverride.$inferSelect
export type AddActionPermissionOverrideModel =
  typeof actionPermissionOverride.$inferInsert
