import 'server-only'

import {cache} from 'react'

import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {canImportWaterReadingsService} from '@/services/facades/water-reading-import-service-facade'

/**
 * L'utilisateur connecte peut-il importer les releves d'eau (s17) sur
 * l'association du domaine appele ? Donnee par utilisateur : jamais cachee
 * au-dela de la requete.
 */
export const canImportCurrentWaterReadingsDal = cache(
  async (): Promise<boolean> => {
    const tenant = await requireCurrentTenantDal()
    return canImportWaterReadingsService(tenant.id)
  }
)
