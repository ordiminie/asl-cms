import {Metadata} from 'next'
import {getTranslations, setRequestLocale} from 'next-intl/server'
import {Suspense} from 'react'

import {
  canManageCurrentClassifiedAdsDal,
  getClassifiedAdCategoriesForBoardDal,
  getClassifiedAdForReviewDal,
  getPendingClassifiedAdsForBureauDal,
  getPublishedClassifiedAdsForBureauDal,
} from '@/app/dal/classified-ad-dal'
import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import {BureauAccessDenied} from '@/components/features/association/bureau-access-denied'
import {
  BureauClassifiedAds,
  type BureauClassifiedAdsNotice,
  BureauClassifiedAdsSkeleton,
} from '@/components/features/classified-ad/bureau-classified-ads'
import {ClassifiedAdDecisionNoticeConst} from '@/components/features/classified-ad/classified-ad-paths'

import {deleteClassifiedAdAction} from './actions'

type ClassifiedAdsPageProps = {
  params: Promise<{locale: string}>
  searchParams: Promise<{page?: string; decision?: string; annonce?: string}>
}

export async function generateMetadata({
  params,
}: ClassifiedAdsPageProps): Promise<Metadata> {
  const {locale} = await params
  setRequestLocale(locale)
  const t = await getTranslations({
    locale,
    namespace: 'BureauClassifiedAdsPage',
  })

  return {title: t('metadata.title')}
}

/**
 * « Petites annonces » du bureau (s35b, écran E) : la file « À modérer » et
 * les annonces publiées, paginées. La garde du module passe d'abord (ADR 010,
 * ADR 081), puis le contrôle d'accès, répété ici : une navigation cliente ne
 * rejoue pas le layout. Lecture sans cache.
 */
export default async function BureauClassifiedAdsPage({
  params,
  searchParams,
}: ClassifiedAdsPageProps) {
  await requireEnabledModuleDal('annonces')
  const {locale} = await params
  setRequestLocale(locale)
  const {page, decision, annonce} = await searchParams
  const requested = Number.parseInt(page ?? '1', 10)
  const current = Number.isNaN(requested) || requested < 1 ? 1 : requested

  return (
    <Suspense
      key={`${current}-${decision ?? ''}-${annonce ?? ''}`}
      fallback={<BureauClassifiedAdsSkeleton />}
    >
      <ClassifiedAdsSection page={current} decision={decision} adId={annonce} />
    </Suspense>
  )
}

async function ClassifiedAdsSection({
  page,
  decision,
  adId,
}: {
  page: number
  decision?: string
  adId?: string
}) {
  const [tenant, allowed] = await Promise.all([
    requireEnabledModuleDal('annonces'),
    canManageCurrentClassifiedAdsDal(),
  ])

  if (!allowed) {
    return <BureauAccessDenied namespace="BureauActionDenied" />
  }

  const [pending, published, categories, notice] = await Promise.all([
    getPendingClassifiedAdsForBureauDal(tenant.id),
    getPublishedClassifiedAdsForBureauDal(tenant.id, page),
    getClassifiedAdCategoriesForBoardDal(tenant.id),
    readDecisionNotice(tenant.id, decision, adId),
  ])

  return (
    <BureauClassifiedAds
      pending={pending}
      published={published}
      hasOpenCategories={categories.length > 0}
      notice={notice}
      deleteAction={deleteClassifiedAdAction}
    />
  )
}

/**
 * Ce que la file dit après une décision (E3). Le titre et la catégorie sont
 * relus sous le tenant, jamais pris dans l'adresse ; une décision annoncée
 * que l'annonce ne porte pas n'est pas dite.
 */
async function readDecisionNotice(
  organizationId: string,
  decision?: string,
  adId?: string
): Promise<BureauClassifiedAdsNotice | undefined> {
  if (decision === ClassifiedAdDecisionNoticeConst.ALREADY_DECIDED) {
    return {kind: 'already_decided'}
  }
  const expectedStatus =
    decision === ClassifiedAdDecisionNoticeConst.ACCEPTED
      ? 'published'
      : decision === ClassifiedAdDecisionNoticeConst.REJECTED
        ? 'rejected'
        : undefined
  if (!expectedStatus || !adId) return undefined

  const ad = await getClassifiedAdForReviewDal(organizationId, adId)
  if (ad?.status !== expectedStatus) return undefined

  return expectedStatus === 'published'
    ? {kind: 'accepted', title: ad.title, category: ad.categoryName}
    : {kind: 'rejected', title: ad.title}
}
