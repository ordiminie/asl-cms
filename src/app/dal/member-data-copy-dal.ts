import 'server-only'

import {cache} from 'react'

import {getCurrentBureauRightsDal} from '@/app/dal/association-identity-dal'
import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {
  getMemberDataCopyPanelService,
  getMyDataCopyStatusService,
} from '@/services/facades/member-data-copy-service-facade'
import {ActionIdConst} from '@/services/types/domain/action-registry-types'
import type {
  MemberDataCopyPanelDTO,
  MyDataCopyDTO,
} from '@/services/types/domain/member-data-copy-types'

/**
 * Copie des données d'un membre (s40). **Aucun `'use cache'`** : données par
 * utilisateur, lues derrière leur propre `<Suspense>`. `cache()` déduplique
 * dans la requête.
 */

/**
 * La carte « Copie de mes données » du compte connecté, sur l'association du
 * domaine. Sans espace membre (aucune fiche servie) : pas de carte.
 */
export const getMyDataCopyDal = cache(
  async (): Promise<MyDataCopyDTO | undefined> => {
    const tenant = await requireCurrentTenantDal()
    try {
      return await getMyDataCopyStatusService(tenant.id)
    } catch (error) {
      if (error instanceof AuthorizationError) return undefined
      throw error
    }
  }
)

/**
 * Le compte connecté peut-il produire la copie des données d'un membre de
 * l'association du domaine appelé (`member.data.copy`) ? Sans ce droit, la
 * fiche ne lit ni ne rend la carte.
 */
export const canProduceMemberDataCopyDal = cache(async (): Promise<boolean> =>
  (await getCurrentBureauRightsDal()).includes(ActionIdConst.MEMBER_DATA_COPY)
)

/** La carte « Copie des données » d'une fiche, pour le bureau. */
export const getMemberDataCopyPanelDal = cache(
  async (
    organizationId: string,
    memberProfileId: string,
    page: number
  ): Promise<MemberDataCopyPanelDTO> =>
    getMemberDataCopyPanelService(organizationId, memberProfileId, page)
)
