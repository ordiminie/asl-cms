import 'server-only'

import {listActionOverridesDao} from '@/db/repositories/action-permission-override-repository'
import {withTenant} from '@/db/tenant-scope'

import {getAuthUser} from './authentication/auth-service'
import {canPerformAction} from './authorization/action-registry-authorization'
import {ValidationParsedZodError} from './errors/validation-error'
import {
  ActionRoleOverride,
  TenantActionOverrides,
} from './types/domain/action-matrix-types'
import {ACTION_REGISTRY} from './types/domain/action-registry-types'
import {actionPermissionOrganizationIdSchema} from './validation/action-permission-validation'

/**
 * Lit la surcharge des droits par role d'une association (s37a, ADR 080).
 *
 * **Sans controle d'autorisation, et c'est delibere** : c'est une lecture
 * prealable a la session, appelee par `customSession` pour l'association du
 * domaine, avant que le compte soit juge — comme
 * `getAssociationSettingsService`. Elle ne porte que la configuration de
 * l'association, sans donnee personnelle. Une erreur de lecture se propage :
 * aucun repli silencieux sur le defaut.
 */
export const getTenantActionOverridesService = async (
  organizationId: string
): Promise<TenantActionOverrides> => {
  const parsed = actionPermissionOrganizationIdSchema.safeParse(organizationId)
  if (!parsed.success) {
    throw new ValidationParsedZodError(parsed.error)
  }

  const rows = await withTenant(parsed.data, () =>
    listActionOverridesDao(parsed.data)
  )
  const overrides = rows.flatMap((row): ActionRoleOverride[] =>
    row.role === 'owner'
      ? []
      : [{actionId: row.actionId, role: row.role, allowed: row.allowed}]
  )
  return {organizationId: parsed.data, overrides}
}

/**
 * Les actions du registre que le compte connecte peut executer dans cette
 * association (s37a, decision 12) : la barre laterale du bureau n'affiche
 * que les entrees dont l'action y figure. Lue par requete sur `getAuthUser`,
 * jamais sur une copie cachee de la session. Rien sans session ou pour un
 * identifiant invalide.
 */
export const listAllowedActionsService = async (
  organizationId: string
): Promise<string[]> => {
  const parsed = actionPermissionOrganizationIdSchema.safeParse(organizationId)
  if (!parsed.success) return []

  const authUser = await getAuthUser()
  return ACTION_REGISTRY.map((action) => action.id).filter((actionId) =>
    canPerformAction(authUser, parsed.data, actionId)
  )
}
