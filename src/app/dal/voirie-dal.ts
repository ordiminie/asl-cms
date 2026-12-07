import 'server-only'

import {cacheLife, cacheTag} from 'next/cache'
import {cache} from 'react'

import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {NotFoundError} from '@/services/errors/not-found-error'
import {
  canManageVoirieService,
  getPublicVoirieService,
  getVoirieForBureauService,
  getVoirieItemForBureauService,
  listVoirieStatusesService,
} from '@/services/facades/voirie-service-facade'
import {
  BureauVoirieDTO,
  BureauVoirieItemDTO,
  PublicVoirieDTO,
  VoirieStatusOptionDTO,
} from '@/services/types/domain/voirie-types'

/**
 * Tag d'invalidation de la page publique de la voirie d'une association. Les
 * tags sont stockes en clair : rien d'autre que l'identifiant de
 * l'association.
 *
 * Les Server Actions du bureau appellent `updateTag(voirieTag(...))` **apres**
 * chaque mutation reussie : element, ordre, plan **et statuts** (renommer ou
 * supprimer un statut change la page).
 */
export const voirieTag = (organizationId: string): string =>
  `voirie:${organizationId}`

/**
 * Lecture cachee de la page publique. Fonction **interne** : seul l'appelant
 * ci-dessous fournit l'identifiant, celui du domaine appele. Aucun appel
 * direct a `logger`, aucune horloge, aucune lecture de requete dans ce scope.
 */
const readPublicVoirieCached = cache(
  async (organizationId: string): Promise<PublicVoirieDTO> => {
    'use cache'
    cacheLife('hours')
    cacheTag(voirieTag(organizationId))

    return getPublicVoirieService(organizationId)
  }
)

/** La page servie au visiteur : plan, chemins et portails. */
export const getPublicVoirieDal = async (
  organizationId: string
): Promise<PublicVoirieDTO> => readPublicVoirieCached(organizationId)

/**
 * L'ecran du bureau. Non cache : un ecran d'administration reflete la
 * derniere modification sans attendre une invalidation.
 */
export const getVoirieForBureauDal = cache(
  async (organizationId: string): Promise<BureauVoirieDTO> =>
    getVoirieForBureauService(organizationId)
)

/**
 * Un element a modifier. Non cache. Seule l'absence devient `undefined` : une
 * panne ou un refus d'autorisation remonte.
 */
export const getVoirieItemForBureauDal = cache(
  async (
    organizationId: string,
    itemId: string
  ): Promise<BureauVoirieItemDTO | undefined> =>
    getVoirieItemForBureauService({organizationId, itemId}).catch(
      (error: unknown) => {
        if (error instanceof NotFoundError) return undefined
        throw error
      }
    )
)

/** Les statuts actifs proposes au formulaire. Non cache. */
export const listVoirieStatusesDal = cache(
  async (organizationId: string): Promise<VoirieStatusOptionDTO[]> =>
    listVoirieStatusesService(organizationId)
)

/**
 * L'utilisateur connecte peut-il gerer la voirie de l'association du domaine
 * appele ? Donnee par utilisateur : jamais cachee au-dela de la requete.
 */
export const canManageCurrentVoirieDal = cache(async (): Promise<boolean> => {
  const tenant = await requireCurrentTenantDal()
  return canManageVoirieService(tenant.id)
})
