import {getAuthUser} from '@/services/authentication/auth-service'
import {ActionIdConst} from '@/services/types/domain/action-registry-types'

import {canPerformAction} from './action-registry-authorization'

/**
 * Importer le fichier des releves d'eau (s17) : reserve a qui porte
 * `water.reading.import` dans **cette** association — le Bureau et la
 * presidence par defaut, le SuperAdmin compris.
 */
export const canImportWaterReadings = async (
  organizationId: string
): Promise<boolean> => {
  const authUser = await getAuthUser()
  return canPerformAction(
    authUser,
    organizationId,
    ActionIdConst.WATER_READING_IMPORT
  )
}
