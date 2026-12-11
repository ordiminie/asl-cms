import 'server-only'

import {cache} from 'react'

import {getCurrentBureauRightsDal} from '@/app/dal/association-identity-dal'
import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {
  getMemberDataCopyPanelService,
  getMyDataCopyStatusService,
} from '@/services/facades/member-data-copy-service-facade'
import {
  MEMBER_DATA_COPY_REQUIRED_ACTIONS,
  type MemberDataCopyPanelDTO,
  type MyDataCopyDTO,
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
 * l'association du domaine appelé ? Il doit porter `member.data.copy`,
 * `member.profile.manage` et `member.note.manage` ; sans l'un d'eux, la fiche
 * ne lit ni ne rend la carte.
 */
export const canProduceMemberDataCopyDal = cache(async (): Promise<boolean> => {
  const rights = await getCurrentBureauRightsDal()
  return MEMBER_DATA_COPY_REQUIRED_ACTIONS.every((actionId) =>
    rights.includes(actionId)
  )
})

/** La carte « Copie des données » d'une fiche, pour le bureau. */
export const getMemberDataCopyPanelDal = cache(
  async (
    organizationId: string,
    memberProfileId: string,
    page: number
  ): Promise<MemberDataCopyPanelDTO> =>
    getMemberDataCopyPanelService(organizationId, memberProfileId, page)
)
