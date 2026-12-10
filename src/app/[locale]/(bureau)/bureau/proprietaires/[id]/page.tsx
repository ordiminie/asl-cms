import {Metadata} from 'next'
import {notFound} from 'next/navigation'
import {getTranslations, setRequestLocale} from 'next-intl/server'
import {Suspense} from 'react'

import {getAssociationSettingsDal} from '@/app/dal/association-settings-dal'
import {canManageCurrentDocumentTemplatesDal} from '@/app/dal/document-template-dal'
import {
  canProduceMemberDataCopyDal,
  getMemberDataCopyPanelDal,
} from '@/app/dal/member-data-copy-dal'
import {getMemberDocumentsOfProfileForBureauDal} from '@/app/dal/member-document-dal'
import {getMemberInvoicesForBureauDal} from '@/app/dal/member-invoice-dal'
import {
  canManageCurrentMemberNotesDal,
  getMemberNotesForBureauDal,
} from '@/app/dal/member-note-dal'
import {
  canManageCurrentMemberProfilesDal,
  getMemberParcelsForBureauDal,
  getMemberProfileForBureauDal,
} from '@/app/dal/member-profile-dal'
import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {getMemberUnsubscribeForBureauDal} from '@/app/dal/unsubscribe-dal'
import {BureauAccessDenied} from '@/components/features/association/bureau-access-denied'
import {
  type MemberDocumentNotice,
  memberDocumentNoticeOf,
} from '@/components/features/member-documents/member-document-paths'
import {INVOICE_SAVED} from '@/components/features/member-invoice/member-invoice-paths'
import {MemberProfileDetail} from '@/components/features/member-profile/member-profile-detail'
import {Skeleton} from '@/components/ui/skeleton'
import {getInvitationLinkDays} from '@/services/types/domain/association-settings-types'
import {calendarDayOf} from '@/services/types/domain/water-analysis-types'

import {removeMemberDocumentAction} from '../../documents-nominatifs/actions'
import {
  attachParcelAction,
  changeMemberRoleAction,
  inviteMemberProfileAction,
  updateMemberProfileContactAction,
} from '../actions'
import {
  addMemberExchangeAction,
  addMemberNoteAction,
  deleteMemberNoteAction,
  updateMemberNoteAction,
} from '../notes-actions'
import {
  addMemberProfileEmailAction,
  designateMemberProfileHolderAction,
  removeMemberProfileEmailAction,
  updateMemberProfileEmailAction,
  updateMemberProfilePennylaneIdAction,
} from './actions'
import {
  recordMemberDataCopyDeliveryAction,
  requestMemberDataCopyAction,
  retryMemberDataCopyAction,
} from './data-copy-actions'

type MemberProfilePageProps = {
  params: Promise<{locale: string; id: string}>
  searchParams: Promise<{
    cree?: string
    vente?: string
    notes?: string
    facture?: string
    documents?: string
    document?: string
    copies?: string
  }>
}

/** Les actions de la carte « Copie des donnees » (s40). */
const DATA_COPY_ACTIONS = {
  requestAction: requestMemberDataCopyAction,
  retryAction: retryMemberDataCopyAction,
  deliveryAction: recordMemberDataCopyDeliveryAction,
}

/** Une page lue dans `?notes=` ou `?copies=` : un entier, au moins 1. */
const notesPageOf = (value?: string): number => {
  const page = Number(value)
  return Number.isInteger(page) && page >= 1 ? page : 1
}

export async function generateMetadata({
  params,
}: MemberProfilePageProps): Promise<Metadata> {
  const {locale} = await params
  setRequestLocale(locale)
  const t = await getTranslations({
    locale,
    namespace: 'BureauMemberProfilesPage',
  })

  return {title: t('detail.metadataTitle')}
}

/**
 * Fiche d'un proprietaire (ecran 3 du design s12). La lecture n'est pas
 * cachee ; le controle d'acces est repete ici. Une fiche d'une autre
 * association n'existe pas pour ce domaine : la page est introuvable.
 */
export default async function BureauMemberProfilePage({
  params,
  searchParams,
}: MemberProfilePageProps) {
  const {locale, id} = await params
  setRequestLocale(locale)
  const {cree, vente, notes, facture, documents, document, copies} =
    await searchParams

  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <MemberProfileSection
        memberProfileId={id}
        created={cree === '1'}
        soldParcelId={vente}
        notesPage={notesPageOf(notes)}
        copiesPage={notesPageOf(copies)}
        invoiceSaved={facture === INVOICE_SAVED}
        documentNotice={memberDocumentNoticeOf(documents, document)}
      />
    </Suspense>
  )
}

async function MemberProfileSection({
  memberProfileId,
  created,
  soldParcelId,
  notesPage,
  copiesPage,
  invoiceSaved,
  documentNotice,
}: {
  memberProfileId: string
  created: boolean
  soldParcelId?: string
  notesPage: number
  copiesPage: number
  invoiceSaved: boolean
  documentNotice?: MemberDocumentNotice
}) {
  const [tenant, allowed] = await Promise.all([
    requireCurrentTenantDal(),
    canManageCurrentMemberProfilesDal(),
  ])

  if (!allowed) {
    return <BureauAccessDenied namespace="BureauActionDenied" />
  }

  const profile = await getMemberProfileForBureauDal(tenant.id, memberProfileId)
  if (!profile) {
    notFound()
  }

  // Le fil des notes (s24) n'est pas attendu : la carte le deroule derriere
  // son propre `<Suspense>`, le reste de la fiche s'affiche sans lui. Sans
  // `member.note.manage` (s37a), il n'est ni lu ni rendu.
  const notesPromise = (await canManageCurrentMemberNotesDal())
    ? getMemberNotesForBureauDal(tenant.id, memberProfileId, notesPage)
    : undefined
  // La copie des donnees (s40), lue a part et sans l'attendre ; sans
  // `member.data.copy`, elle n'est ni lue ni rendue.
  const dataCopyPromise = (await canProduceMemberDataCopyDal())
    ? getMemberDataCopyPanelDal(tenant.id, memberProfileId, copiesPage)
    : undefined
  // Le refus des campagnes (s25), lu a part de la fiche et sans l'attendre.
  const unsubscribePromise = getMemberUnsubscribeForBureauDal(
    tenant.id,
    memberProfileId
  )
  // Les factures (s19), lues a part et sans les attendre ; rien pour un
  // compte qui ne gere pas les factures.
  const invoicesPromise = getMemberInvoicesForBureauDal(
    tenant.id,
    memberProfileId
  )
  // Les documents nominatifs (s32), lus a part et sans les attendre ; rien
  // pour un compte qui ne les gere pas.
  const documentsPromise = getMemberDocumentsOfProfileForBureauDal(
    tenant.id,
    memberProfileId
  )
  const [parcels, settings, canGenerateDocument] = await Promise.all([
    getMemberParcelsForBureauDal(tenant.id, memberProfileId),
    getAssociationSettingsDal(tenant.id),
    canManageCurrentDocumentTemplatesDal(),
  ])

  // Lue apres la session, donc au rendu de la requete : la date proposee au
  // rattachement est le jour calendaire de Paris.
  const today = calendarDayOf(new Date())

  return (
    <MemberProfileDetail
      profile={profile}
      parcels={parcels}
      today={today}
      created={created}
      soldParcelId={soldParcelId}
      updateContactAction={updateMemberProfileContactAction}
      attachParcelAction={attachParcelAction}
      changeRoleAction={changeMemberRoleAction}
      inviteAction={inviteMemberProfileAction}
      invitationLinkDays={getInvitationLinkDays(settings)}
      notesPromise={notesPromise}
      dataCopyPromise={dataCopyPromise}
      dataCopyActions={DATA_COPY_ACTIONS}
      unsubscribePromise={unsubscribePromise}
      invoicesPromise={invoicesPromise}
      invoiceSaved={invoiceSaved}
      documentsPromise={documentsPromise}
      documentNotice={documentNotice}
      removeDocumentAction={removeMemberDocumentAction}
      canGenerateDocument={canGenerateDocument}
      updatePennylaneIdAction={updateMemberProfilePennylaneIdAction}
      addNoteAction={addMemberNoteAction}
      addExchangeAction={addMemberExchangeAction}
      updateNoteAction={updateMemberNoteAction}
      deleteNoteAction={deleteMemberNoteAction}
      addEmailAction={addMemberProfileEmailAction}
      updateEmailAction={updateMemberProfileEmailAction}
      removeEmailAction={removeMemberProfileEmailAction}
      designateHolderAction={designateMemberProfileHolderAction}
    />
  )
}

function ProfileSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-240 flex-col gap-4 px-4 pt-6 pb-12 sm:px-8">
      <Skeleton className="h-10 w-72" />
      <Skeleton className="h-48 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  )
}
