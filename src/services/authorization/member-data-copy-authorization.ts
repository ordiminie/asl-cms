import {getAuthUser} from '@/services/authentication/auth-service'
import {ActionIdConst} from '@/services/types/domain/action-registry-types'

import {canPerformAction} from './action-registry-authorization'

/**
 * Produire la copie complète des données d'un membre (s40, D5) : réservé à
 * qui porte `member.data.copy` dans **cette** association — la présidence et
 * le Bureau par défaut, le SuperAdmin compris. La matrice exige aussi la
 * gestion des fiches et du fil s24 (`requires`).
 */
export const canProduceMemberDataCopy = async (
  organizationId: string
): Promise<boolean> => {
  const authUser = await getAuthUser()
  return canPerformAction(
    authUser,
    organizationId,
    ActionIdConst.MEMBER_DATA_COPY
  )
}
