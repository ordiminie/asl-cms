import {isActionAllowedForTenant} from '@/services/rules/action-permission-rules'
import {ACTION_MATRIX} from '@/services/types/domain/action-matrix-types'
import {ACTION_REGISTRY} from '@/services/types/domain/action-registry-types'
import {RoleConst} from '@/services/types/domain/auth-types'
import {User} from '@/services/types/domain/user-types'

/**
 * Autorisation generique par action (ADR 018, s03b) : le SuperAdmin passe
 * toujours, sinon le role de l'utilisateur dans **cette** organisation est
 * juge par le registre de production, compose avec la surcharge de
 * l'association (s37a, ADR 080). Une action absente du registre est refusee
 * (defaut ferme).
 *
 * La surcharge voyage avec le compte (`user.actionOverrides`, chargee par la
 * session) : la fonction reste synchrone. Une surcharge chargee pour une autre
 * association que celle demandee refuse ; sans surcharge, le defaut du
 * registre s'applique.
 *
 * Point d'accroche unique pour les services qui declarent une action au
 * registre — a la place d'un controle de role ecrit a la main.
 */
export const canPerformAction = (
  user: User | undefined,
  organizationId: string,
  actionId: string
): boolean => {
  if (!user) return false
  if (user.role === RoleConst.SUPER_ADMIN) return true

  const membership = (user.organizations ?? []).find(
    (org) => org.organizationId === organizationId
  )
  if (!membership) return false

  const tenantOverrides = user.actionOverrides
  if (tenantOverrides && tenantOverrides.organizationId !== organizationId) {
    return false
  }

  return isActionAllowedForTenant(
    ACTION_REGISTRY,
    ACTION_MATRIX,
    tenantOverrides?.overrides ?? [],
    actionId,
    membership.role
  )
}
