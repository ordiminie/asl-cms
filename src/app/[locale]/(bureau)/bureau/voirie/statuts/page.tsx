import {Metadata} from 'next'
import {getTranslations, setRequestLocale} from 'next-intl/server'
import {Suspense} from 'react'

import {getVoirieStatusesForBureauDal} from '@/app/dal/association-category-dal'
import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import {canManageCurrentVoirieDal} from '@/app/dal/voirie-dal'
import {BureauAccessDenied} from '@/components/features/association/bureau-access-denied'
import {ReportCategoriesManager} from '@/components/features/incident-report/report-categories-manager'
import {Skeleton} from '@/components/ui/skeleton'

import {
  createVoirieStatusAction,
  deleteVoirieStatusAction,
  updateVoirieStatusAction,
} from './actions'

type VoirieStatusesPageProps = {params: Promise<{locale: string}>}

export async function generateMetadata({
  params,
}: VoirieStatusesPageProps): Promise<Metadata> {
  const {locale} = await params
  setRequestLocale(locale)
  const t = await getTranslations({
    locale,
    namespace: 'BureauVoirieStatusesPage',
  })

  return {title: t('metadata.title')}
}

/**
 * Statuts de la voirie (s34, ecran F) : l'ecran des categories, parametre
 * pour le domaine `voirie_status`, **sans adresse de routage** — un statut
 * n'envoie rien — et avec le nombre d'elements qui portent chaque statut. La
 * garde du module passe d'abord (ADR 010), puis le controle d'acces.
 */
export default async function BureauVoirieStatusesPage({
  params,
}: VoirieStatusesPageProps) {
  await requireEnabledModuleDal('voirie')
  const {locale} = await params
  setRequestLocale(locale)

  return (
    <Suspense fallback={<StatusesSkeleton />}>
      <StatusesSection />
    </Suspense>
  )
}

async function StatusesSection() {
  const [tenant, allowed] = await Promise.all([
    requireEnabledModuleDal('voirie'),
    canManageCurrentVoirieDal(),
  ])

  if (!allowed) {
    return <BureauAccessDenied namespace="BureauActionDenied" />
  }

  const list = await getVoirieStatusesForBureauDal(tenant.id)

  return (
    <ReportCategoriesManager
      list={list}
      labels="BureauVoirieStatusesPage"
      backHref="/bureau/voirie"
      showUsageCount
      showRoutingEmail={false}
      createAction={createVoirieStatusAction}
      updateAction={updateVoirieStatusAction}
      deleteAction={deleteVoirieStatusAction}
    />
  )
}

function StatusesSkeleton() {
  return (
    <div className="flex w-full flex-col gap-4 px-4 pt-6 pb-12 sm:px-8">
      <Skeleton className="h-10 w-72" />
      <Skeleton className="h-40 w-full" />
    </div>
  )
}
