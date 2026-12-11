import {getAuthUser} from '@/services/authentication/auth-service'
import {MEMBER_DATA_COPY_REQUIRED_ACTIONS} from '@/services/types/domain/member-data-copy-types'
import {User} from '@/services/types/domain/user-types'

import {canPerformAction} from './action-registry-authorization'

/**
 * Le compte peut-il produire ou ouvrir la copie complète d'un membre dans
 * **cette** association ? Il doit porter chacune des actions exigées — la
 * présidence et le Bureau par défaut, le SuperAdmin compris. Retirer le droit
 * sur le fil s24 retire donc la copie complète.
 */
export const mayProduceMemberDataCopy = (
  user: User | undefined,
  organizationId: string
): boolean =>
  MEMBER_DATA_COPY_REQUIRED_ACTIONS.every((actionId) =>
    canPerformAction(user, organizationId, actionId)
  )

/** {@link mayProduceMemberDataCopy} pour le compte de la session. */
export const canProduceMemberDataCopy = async (
  organizationId: string
): Promise<boolean> =>
  mayProduceMemberDataCopy(await getAuthUser(), organizationId)
