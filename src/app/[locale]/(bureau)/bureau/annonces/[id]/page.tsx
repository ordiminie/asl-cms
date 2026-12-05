import {Metadata} from 'next'
import {notFound, redirect} from 'next/navigation'
import {getTranslations, setRequestLocale} from 'next-intl/server'
import {Suspense} from 'react'

import {
  canManageCurrentClassifiedAdsDal,
  getClassifiedAdForReviewDal,
} from '@/app/dal/classified-ad-dal'
import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import {BureauAccessDenied} from '@/components/features/association/bureau-access-denied'
import {
  bureauDecisionPathOf,
  ClassifiedAdDecisionNoticeConst,
} from '@/components/features/classified-ad/classified-ad-paths'
import {ClassifiedAdReview} from '@/components/features/classified-ad/classified-ad-review'
import {Skeleton} from '@/components/ui/skeleton'

import {
  acceptClassifiedAdAction,
  deleteClassifiedAdAction,
  rejectClassifiedAdAction,
} from '../actions'

type ClassifiedAdReviewPageProps = {
  params: Promise<{locale: string; id: string}>
}

export async function generateMetadata({
  params,
}: ClassifiedAdReviewPageProps): Promise<Metadata> {
  const {locale} = await params
  setRequestLocale(locale)
  const t = await getTranslations({
    locale,
    namespace: 'BureauClassifiedAdsPage.review',
  })

  return {title: t('metadataTitle')}
}

/**
 * Examiner une annonce (s35b, écran F1). La garde du module passe d'abord,
 * puis le contrôle d'accès ; une annonce introuvable (supprimée, d'une autre
 * association) rend une 404, une annonce déjà traitée renvoie sur la file
 * avec l'erreur E3.
 */
export default async function BureauClassifiedAdReviewPage({
  params,
}: ClassifiedAdReviewPageProps) {
  await requireEnabledModuleDal('annonces')
  const {locale, id} = await params
  setRequestLocale(locale)

  return (
    <Suspense fallback={<ReviewSkeleton />}>
      <ReviewSection adId={id} />
    </Suspense>
  )
}

async function ReviewSection({adId}: {adId: string}) {
  const [tenant, allowed] = await Promise.all([
    requireEnabledModuleDal('annonces'),
    canManageCurrentClassifiedAdsDal(),
  ])

  if (!allowed) {
    return <BureauAccessDenied namespace="BureauActionDenied" />
  }

  const ad = await getClassifiedAdForReviewDal(tenant.id, adId)
  if (!ad) notFound()
  if (ad.status !== 'pending') {
    redirect(
      bureauDecisionPathOf(ClassifiedAdDecisionNoticeConst.ALREADY_DECIDED)
    )
  }

  return (
    <ClassifiedAdReview
      ad={ad}
      acceptAction={acceptClassifiedAdAction.bind(null, ad.id)}
      rejectAction={rejectClassifiedAdAction.bind(null, ad.id)}
      deleteAction={deleteClassifiedAdAction}
    />
  )
}

function ReviewSkeleton() {
  return (
    <div className="flex w-full max-w-[864px] flex-col gap-4 px-4 pt-6 pb-12 sm:px-8">
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  )
}
