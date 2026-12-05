import {Metadata} from 'next'
import {getTranslations, setRequestLocale} from 'next-intl/server'
import {Suspense} from 'react'

import {getClassifiedAdCategoriesForBureauDal} from '@/app/dal/association-category-dal'
import {canManageCurrentClassifiedAdsDal} from '@/app/dal/classified-ad-dal'
import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import {BureauAccessDenied} from '@/components/features/association/bureau-access-denied'
import {BUREAU_CLASSIFIED_ADS_PATH} from '@/components/features/classified-ad/classified-ad-paths'
import {ReportCategoriesManager} from '@/components/features/incident-report/report-categories-manager'
import {Skeleton} from '@/components/ui/skeleton'

import {
  createClassifiedAdCategoryAction,
  deleteClassifiedAdCategoryAction,
  updateClassifiedAdCategoryAction,
} from './actions'

type ClassifiedAdCategoriesPageProps = {params: Promise<{locale: string}>}

export async function generateMetadata({
  params,
}: ClassifiedAdCategoriesPageProps): Promise<Metadata> {
  const {locale} = await params
  setRequestLocale(locale)
  const t = await getTranslations({
    locale,
    namespace: 'BureauClassifiedAdCategoriesPage',
  })

  return {title: t('metadata.title')}
}

/**
 * Catégories des petites annonces (s35a, écran G, critère 2) : l'écran des
 * catégories de signalement, paramétré pour le domaine `classified_ad`,
 * **sans adresse de routage** — une annonce n'envoie rien. La garde du module
 * passe d'abord (ADR 010, ADR 081), puis le contrôle d'accès.
 */
export default async function BureauClassifiedAdCategoriesPage({
  params,
}: ClassifiedAdCategoriesPageProps) {
  await requireEnabledModuleDal('annonces')
  const {locale} = await params
  setRequestLocale(locale)

  return (
    <Suspense fallback={<CategoriesSkeleton />}>
      <CategoriesSection />
    </Suspense>
  )
}

async function CategoriesSection() {
  const [tenant, allowed] = await Promise.all([
    requireEnabledModuleDal('annonces'),
    canManageCurrentClassifiedAdsDal(),
  ])

  if (!allowed) {
    return <BureauAccessDenied namespace="BureauActionDenied" />
  }

  const list = await getClassifiedAdCategoriesForBureauDal(tenant.id)

  return (
    <ReportCategoriesManager
      list={list}
      labels="BureauClassifiedAdCategoriesPage"
      backHref={BUREAU_CLASSIFIED_ADS_PATH}
      showUsageCount
      showRoutingEmail={false}
      createAction={createClassifiedAdCategoryAction}
      updateAction={updateClassifiedAdCategoryAction}
      deleteAction={deleteClassifiedAdCategoryAction}
    />
  )
}

function CategoriesSkeleton() {
  return (
    <div className="flex w-full flex-col gap-4 px-4 pt-6 pb-12 sm:px-8">
      <Skeleton className="h-10 w-72" />
      <Skeleton className="h-40 w-full" />
    </div>
  )
}
