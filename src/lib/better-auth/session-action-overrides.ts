import type {TenantActionOverrides} from '@/services/types/domain/action-matrix-types'

import {organizationOfRequest} from './association-membership'
import {requestHostOf} from './association-origin'

/**
 * Attache au compte de la session la surcharge des droits par role de
 * l'association du domaine appele (s37a, ADR 080). `canPerformAction` la lit
 * ensuite sur le compte, de facon synchrone : chaque `getSession` la relit,
 * un retrait prend donc effet a la requete suivante.
 *
 * Sans association de domaine, le champ reste absent. Une erreur de lecture
 * se propage : aucun repli silencieux sur le defaut. La facade est chargee
 * **a l'appel**, pour la meme raison que dans `organizationOfRequest` (aucune
 * arete statique de `auth.ts` vers la couche service).
 */
export const withActionOverrides = async <T extends object>(
  user: T | undefined,
  headers: Headers | undefined
): Promise<(T & {actionOverrides?: TenantActionOverrides}) | undefined> => {
  if (!user) return undefined

  const organization = await organizationOfRequest(requestHostOf(headers))
  if (!organization) return user

  const {getTenantActionOverridesService} =
    await import('@/services/facades/action-permission-service-facade')
  const actionOverrides = await getTenantActionOverridesService(organization.id)
  return {...user, actionOverrides}
}
