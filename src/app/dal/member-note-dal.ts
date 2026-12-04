import 'server-only'

import {cache} from 'react'

import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {
  canManageMemberNotesService,
  listMemberNotesService,
} from '@/services/facades/member-note-service-facade'
import {MemberNotesPageDTO} from '@/services/types/domain/member-note-types'

/**
 * Le fil des notes internes et des echanges d'une fiche (s24, ADR 050), pour
 * le bureau seulement. **Jamais de `'use cache'`** : donnee personnelle
 * (ADR 038), streamee derriere un `<Suspense>`. `cache()` deduplique dans la
 * requete. Le service ouvre le scope du tenant passe, celui du domaine appele.
 */
export const getMemberNotesForBureauDal = cache(
  async (
    organizationId: string,
    memberProfileId: string,
    page: number
  ): Promise<MemberNotesPageDTO | undefined> =>
    listMemberNotesService({organizationId, memberProfileId, page})
)

/**
 * Le compte connecte tient-il les notes internes des fiches de l'association
 * du domaine appele (s37a) ? Sans ce droit, la fiche ne lit ni ne rend la
 * carte des notes. Donnee par utilisateur : `cache()` seul.
 */
export const canManageCurrentMemberNotesDal = cache(
  async (): Promise<boolean> => {
    const tenant = await requireCurrentTenantDal()
    return canManageMemberNotesService(tenant.id)
  }
)
