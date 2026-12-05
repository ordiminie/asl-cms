import 'server-only'

import {cache} from 'react'

import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {listAllowedActionsService} from '@/services/facades/action-permission-service-facade'
import {
  canAccessBureauService,
  canManageAssociationIdentityService,
} from '@/services/facades/association-identity-service-facade'

/**
 * L'utilisateur connecte peut-il gerer l'identite de l'association du domaine
 * appele ? Donnee par utilisateur : jamais cachee au-dela de la requete, lue
 * derriere un `<Suspense>`.
 */
export const canManageCurrentAssociationIdentityDal = cache(
  async (): Promise<boolean> => {
    const tenant = await requireCurrentTenantDal()
    return await canManageAssociationIdentityService(tenant.id)
  }
)

/**
 * Le compte connecte entre-t-il au back-office de l'association du domaine
 * appele (s37a, decision 9) ? Par le role, pas par une action. Donnee par
 * utilisateur : jamais cachee au-dela de la requete.
 */
export const canAccessCurrentBureauDal = cache(async (): Promise<boolean> => {
  const tenant = await requireCurrentTenantDal()
  return await canAccessBureauService(tenant.id)
})

/**
 * Les actions du registre que le compte connecte peut executer dans
 * l'association du domaine appele (s37a, decision 12) : la barre laterale du
 * bureau n'affiche que les entrees permises. Rangee ici, avec l'acces au
 * back-office qu'elle accompagne. Donnee par utilisateur : React `cache()`
 * seul, jamais `'use cache'` ; lue par requete sur `getAuthUser`. Les
 * actions d'un module inactif en sont retirees (ADR 081).
 */
export const getCurrentBureauRightsDal = cache(async (): Promise<string[]> => {
  const tenant = await requireCurrentTenantDal()
  return listAllowedActionsService(tenant.id, tenant.enabledModules)
})
