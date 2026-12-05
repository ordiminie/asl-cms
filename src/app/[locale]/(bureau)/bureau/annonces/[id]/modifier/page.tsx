import {Metadata} from 'next'
import {notFound, redirect} from 'next/navigation'
import {getTranslations, setRequestLocale} from 'next-intl/server'
import {Suspense} from 'react'

import {
  canManageCurrentClassifiedAdsDal,
  getClassifiedAdCategoriesForBoardDal,
  getClassifiedAdForReviewDal,
} from '@/app/dal/classified-ad-dal'
import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import {BureauAccessDenied} from '@/components/features/association/bureau-access-denied'
import {ClassifiedAdForm} from '@/components/features/classified-ad/classified-ad-form'
import {
  bureauClassifiedAdPathOf,
  bureauDecisionPathOf,
  ClassifiedAdDecisionNoticeConst,
} from '@/components/features/classified-ad/classified-ad-paths'
import {EditClassifiedAdIntro} from '@/components/features/classified-ad/classified-ad-review'
import {Skeleton} from '@/components/ui/skeleton'

import {editAndAcceptClassifiedAdAction} from '../../actions'

type EditClassifiedAdPageProps = {
  params: Promise<{locale: string; id: string}>
}

export async function generateMetadata({
  params,
}: EditClassifiedAdPageProps): Promise<Metadata> {
  const {locale} = await params
  setRequestLocale(locale)
  const t = await getTranslations({
    locale,
    namespace: 'BureauClassifiedAdsPage.edit',
  })

  return {title: t('metadataTitle')}
}

/**
 * « Modifier puis accepter » (s35b, écran F3) : les cinq champs du membre,
 * pré-remplis, mêmes règles ; les catégories actives sont lues par le bureau
 * (choix 7). La garde du module passe d'abord, puis le contrôle d'accès.
 */
export default async function BureauEditClassifiedAdPage({
  params,
}: EditClassifiedAdPageProps) {
  await requireEnabledModuleDal('annonces')
  const {locale, id} = await params
  setRequestLocale(locale)

  return (
    <Suspense fallback={<EditSkeleton />}>
      <EditSection adId={id} />
    </Suspense>
  )
}

async function EditSection({adId}: {adId: string}) {
  const [tenant, allowed] = await Promise.all([
    requireEnabledModuleDal('annonces'),
    canManageCurrentClassifiedAdsDal(),
  ])

  if (!allowed) {
    return <BureauAccessDenied namespace="BureauActionDenied" />
  }

  const [ad, categories] = await Promise.all([
    getClassifiedAdForReviewDal(tenant.id, adId),
    getClassifiedAdCategoriesForBoardDal(tenant.id),
  ])
  if (!ad) notFound()
  if (ad.status !== 'pending') {
    redirect(
      bureauDecisionPathOf(ClassifiedAdDecisionNoticeConst.ALREADY_DECIDED)
    )
  }

  return (
    <div className="flex w-full max-w-[68ch] flex-col gap-6 px-4 pt-6 pb-12 sm:px-8 sm:pt-8">
      <EditClassifiedAdIntro adId={ad.id} />
      <ClassifiedAdForm
        categories={categories}
        action={editAndAcceptClassifiedAdAction.bind(null, ad.id)}
        mode="board"
        cancelHref={bureauClassifiedAdPathOf(ad.id)}
        initialValues={{
          categoryId: ad.categoryDeleted ? '' : ad.categoryId,
          title: ad.title,
          body: ad.body,
          contactPhone: ad.contactPhone ?? '',
          contactEmail: ad.contactEmail ?? '',
        }}
      />
    </div>
  )
}

function EditSkeleton() {
  return (
    <div className="flex w-full max-w-[68ch] flex-col gap-4 px-4 pt-6 pb-12 sm:px-8">
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  )
}
