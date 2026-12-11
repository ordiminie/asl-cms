import {Suspense} from 'react'

import {getMyClassifiedAdsSummaryDal} from '@/app/dal/classified-ad-dal'
import {getMyDataCopyDal} from '@/app/dal/member-data-copy-dal'
import {getMyMemberDocumentsDal} from '@/app/dal/member-document-dal'
import {
  getMyContactDal,
  getMyEmailsDal,
  getMyIncidentReportsDal,
  getMyInvoicesDal,
  getMyLandsDal,
  getMyWaterConsumptionDal,
} from '@/app/dal/member-space-dal'
import {getMySharedDocumentsDal} from '@/app/dal/shared-document-dal'
import withAuth, {
  type WithAuthProps,
} from '@/components/features/auth/with-auth'
import {
  MemberSpace,
  MemberSpaceLoading,
  RoleWithdrawnNotice,
} from '@/components/features/member-space/member-space'

import {openMyInvoicePdfAction, updateMyContactAction} from './actions'
import {
  requestMyDataCopyAction,
  retryMyDataCopyAction,
} from './data-copy-actions'
import {
  addMyEmailAction,
  cancelMyPendingEmailAction,
  correctMyPendingEmailAction,
  updateMyEmailAction,
} from './email-actions'

/** Les actions de « Mes adresses email » (s54). */
const EMAIL_ACTIONS = {
  addEmailAction: addMyEmailAction,
  updateEmailAction: updateMyEmailAction,
  correctEmailAction: correctMyPendingEmailAction,
  cancelEmailAction: cancelMyPendingEmailAction,
}

/** Les actions de « Copie de mes données » (s40). */
const DATA_COPY_ACTIONS = {
  requestAction: requestMyDataCopyAction,
  retryAction: retryMyDataCopyAction,
}

/** Retour d'une propre retrogradation depuis la fiche (s14, A12). */
const ROLE_WITHDRAWN = 'retire'

/** Retour d'une declaration depuis l'espace (s22, A5). */
const REPORT_SENT = 'envoye'

/** Retour d'une question envoyee depuis l'espace (s23, A2). */
const QUESTION_SENT = 'envoyee'

type DashboardPageProps = WithAuthProps & {
  searchParams: Promise<{
    role?: string
    signalement?: string
    question?: string
  }>
}

/**
 * Espace membre (s46, s12d ecran C) : « Mes terrains » du proprietaire
 * connecte (s53), « Ma consommation d'eau » (s18), « Mes factures » (s19), « Mes coordonnees » (s16), puis la securite du compte. La fiche se lit cote serveur, par la
 * session et le domaine appele, derriere un `<Suspense>` ; un compte sans
 * fiche dans l'association retrouve la page de s46 (C5). Apres sa propre
 * retrogradation, `?role=retire` le dit en tete (s14, A12). « Mes
 * signalements » (s22) se lit a part ; apres une declaration,
 * `?signalement=envoye` le dit dans la carte (A5). Apres une question au
 * bureau (s23), `?question=envoyee` le dit dans sa carte (A2). « Documents
 * de l'association » (s31) se lit a part, dans les trois etats de l'espace ;
 * « Mes documents » (s32) aussi, sauf pour un compte sans fiche. « Petites
 * annonces » (s35a) n'existe que si le module est actif (ADR 081). « Copie
 * de mes données » (s40) se lit a part, juste avant la securite.
 */
async function Page({user, searchParams}: DashboardPageProps) {
  const landsPromise = getMyLandsDal()
  const contactPromise = getMyContactDal()
  const emailsPromise = getMyEmailsDal()
  const reportsPromise = getMyIncidentReportsDal()
  const invoicesPromise = getMyInvoicesDal()
  const waterConsumptionPromise = getMyWaterConsumptionDal()
  const sharedDocumentsPromise = getMySharedDocumentsDal()
  const memberDocumentsPromise = getMyMemberDocumentsDal()
  const classifiedAdsPromise = getMyClassifiedAdsSummaryDal()
  const dataCopyPromise = getMyDataCopyDal()
  const {role, signalement, question} = await searchParams

  return (
    <div className="space-y-6">
      {role === ROLE_WITHDRAWN && <RoleWithdrawnNotice />}
      <Suspense fallback={<MemberSpaceLoading name={user.name} />}>
        <MemberSpace
          landsPromise={landsPromise}
          contactPromise={contactPromise}
          contactAction={updateMyContactAction}
          emailsPromise={emailsPromise}
          emailActions={EMAIL_ACTIONS}
          reportsPromise={reportsPromise}
          reportSent={signalement === REPORT_SENT}
          questionSent={question === QUESTION_SENT}
          invoicesPromise={invoicesPromise}
          openInvoicePdfAction={openMyInvoicePdfAction}
          waterConsumptionPromise={waterConsumptionPromise}
          sharedDocumentsPromise={sharedDocumentsPromise}
          memberDocumentsPromise={memberDocumentsPromise}
          classifiedAdsPromise={classifiedAdsPromise}
          dataCopyPromise={dataCopyPromise}
          dataCopyActions={DATA_COPY_ACTIONS}
        />
      </Suspense>
    </div>
  )
}

export default withAuth(Page)
