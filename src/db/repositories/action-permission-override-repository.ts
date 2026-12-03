import {eq} from 'drizzle-orm'

import {
  actionPermissionOverride,
  ActionPermissionOverrideModel,
} from '@/db/models/action-permission-override-model'
import {getDb} from '@/db/tenant-scope'

export type ActionOverrideRow = Pick<
  ActionPermissionOverrideModel,
  'actionId' | 'role' | 'allowed'
>

/**
 * Surcharges des droits par role d'une association (s37a, ADR 080). Sous RLS
 * forcee : hors `withTenant(organizationId, ...)`, rien ne sort.
 */
export const listActionOverridesDao = async (
  organizationId: string
): Promise<ActionOverrideRow[]> =>
  getDb()
    .select({
      actionId: actionPermissionOverride.actionId,
      role: actionPermissionOverride.role,
      allowed: actionPermissionOverride.allowed,
    })
    .from(actionPermissionOverride)
    .where(eq(actionPermissionOverride.organizationId, organizationId))

/**
 * Remplace l'ensemble des lignes du tenant par les ecarts donnes, en une
 * transaction : supprimer, puis inserer. Une case remise au defaut n'a plus
 * de ligne. A appeler dans `withTenant(organizationId, ...)`.
 */
export const replaceActionOverridesTxnDao = async (
  organizationId: string,
  overrides: readonly ActionOverrideRow[],
  updatedBy: string | null
): Promise<void> => {
  await getDb().transaction(async (tx) => {
    await tx
      .delete(actionPermissionOverride)
      .where(eq(actionPermissionOverride.organizationId, organizationId))

    if (overrides.length === 0) return

    await tx.insert(actionPermissionOverride).values(
      overrides.map(({actionId, role, allowed}) => ({
        organizationId,
        actionId,
        role,
        allowed,
        updatedBy,
      }))
    )
  })
}
