import 'server-only'

import {cache} from 'react'

import {getCurrentBureauRightsDal} from '@/app/dal/association-identity-dal'
import {getPermissionMatrixService} from '@/services/facades/action-permission-service-facade'
import {PermissionMatrixView} from '@/services/types/domain/action-matrix-types'
import {ActionIdConst} from '@/services/types/domain/action-registry-types'

/**
 * Le compte connecte peut-il regler les droits par role de l'association du
 * domaine appele (s37b) ? Garde de l'ecran `/bureau/droits`, sur la liste des
 * actions permises deja lue pour la barre laterale. Donnee par utilisateur :
 * React `cache()` seul, jamais `'use cache'`.
 */
export const canManageCurrentPermissionsDal = cache(
  async (): Promise<boolean> =>
    (await getCurrentBureauRightsDal()).includes(
      ActionIdConst.ASSOCIATION_PERMISSIONS_MANAGE
    )
)

/**
 * La matrice role x action d'une association (s37b). **Non cachee** (ADR
 * 080) : lue a chaque requete, comme la decision qu'elle regle ; le service
 * porte la garde `association.permissions.manage`.
 */
export const getPermissionMatrixDal = cache(
  async (organizationId: string): Promise<PermissionMatrixView> =>
    getPermissionMatrixService(organizationId)
)
