import 'server-only'

import {cache} from 'react'

import {getCurrentBureauRightsDal} from '@/app/dal/association-identity-dal'
import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {getDataExportStatusService} from '@/services/facades/data-export-service-facade'
import {ActionIdConst} from '@/services/types/domain/action-registry-types'
import type {DataExportStatusDTO} from '@/services/types/domain/data-export-types'

/**
 * Le compte connecté peut-il exporter les données de l'association du
 * domaine appelé (s38) ? Garde de l'écran `/bureau/export`, sur la liste des
 * actions permises déjà lue pour la barre latérale. Donnée par utilisateur :
 * React `cache()` seul, jamais `'use cache'`.
 */
export const canExportCurrentAssociationDataDal = cache(
  async (): Promise<boolean> =>
    (await getCurrentBureauRightsDal()).includes(ActionIdConst.DATA_EXPORT)
)

/**
 * L'état de l'export de l'association du domaine appelé. **Non caché** :
 * donnée par utilisateur, lue derrière `<Suspense>` ; le service porte la
 * garde `association.data.export`.
 */
export const getCurrentDataExportStatusDal =
  async (): Promise<DataExportStatusDTO> => {
    const tenant = await requireCurrentTenantDal()
    return getDataExportStatusService(tenant.id)
  }
