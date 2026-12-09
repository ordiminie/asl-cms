import {Metadata} from 'next'
import {getTranslations, setRequestLocale} from 'next-intl/server'
import {Suspense} from 'react'

import {
  canExportCurrentAssociationDataDal,
  getCurrentDataExportStatusDal,
} from '@/app/dal/data-export-dal'
import {BureauAccessDenied} from '@/components/features/association/bureau-access-denied'
import {DataExportContentsCard} from '@/components/features/data-export/data-export-contents-card'
import {DataExportStatusCard} from '@/components/features/data-export/data-export-status-card'
import {DataExportStatusSkeleton} from '@/components/features/data-export/data-export-status-skeleton'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'

import {requestDataExportAction} from './actions'

export async function generateMetadata({
  params,
}: {
  params: Promise<{locale: string}>
}): Promise<Metadata> {
  const {locale} = await params
  setRequestLocale(locale)
  const t = await getTranslations({locale, namespace: 'BureauDataExportPage'})

  return {title: t('metadata.title')}
}

/**
 * Page « Export des données » (s38, planches A à F). Le contrôle d'accès est
 * répété ici : une navigation cliente ne rejoue pas le layout. Sans
 * `association.data.export`, le refus de s59, sans aucune donnée de
 * l'export ; la garde vit aussi dans le service (lecture, demande,
 * téléchargement).
 */
export default async function BureauDataExportPage({
  params,
}: {
  params: Promise<{locale: string}>
}) {
  const {locale} = await params
  setRequestLocale(locale)

  const [allowed, t] = await Promise.all([
    canExportCurrentAssociationDataDal(),
    getTranslations('BureauDataExportPage'),
  ])

  if (!allowed) {
    return <BureauAccessDenied namespace="BureauActionDenied" />
  }

  return (
    <div className="flex w-full max-w-[1040px] flex-col gap-8 px-4 pt-6 pb-12 sm:px-8 sm:pt-8">
      <div className="flex flex-col gap-3">
        <Breadcrumb>
          <BreadcrumbList className="text-[15px]">
            <BreadcrumbItem>{t('breadcrumb.association')}</BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{t('breadcrumb.dataExport')}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <h1 className="font-serif text-[34px] leading-tight font-semibold text-pretty">
          {t('title')}
        </h1>
        <p className="text-muted-foreground max-w-[68ch] text-[17px]">
          {t('intro')}
        </p>
      </div>

      <Suspense fallback={<DataExportStatusSkeleton />}>
        <DataExportStatusSection />
      </Suspense>

      <DataExportContentsCard />
    </div>
  )
}

async function DataExportStatusSection() {
  const status = await getCurrentDataExportStatusDal()

  return (
    <DataExportStatusCard
      status={status}
      requestAction={requestDataExportAction}
    />
  )
}
