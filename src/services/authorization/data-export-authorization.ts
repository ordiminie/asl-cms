import {getAuthUser} from '@/services/authentication/auth-service'
import {ActionIdConst} from '@/services/types/domain/action-registry-types'

import {canPerformAction} from './action-registry-authorization'

/**
 * Exporter les données de l'association (s38, ADR 086 §2) : réservé à qui
 * porte `association.data.export` dans **cette** association — la présidence
 * par défaut, le Bureau si la matrice le lui ouvre, le SuperAdmin compris.
 */
export const canExportAssociationData = async (
  organizationId: string
): Promise<boolean> => {
  const authUser = await getAuthUser()
  return canPerformAction(authUser, organizationId, ActionIdConst.DATA_EXPORT)
}
