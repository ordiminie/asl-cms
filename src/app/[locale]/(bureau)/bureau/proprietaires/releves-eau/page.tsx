import {Metadata} from 'next'
import {getTranslations, setRequestLocale} from 'next-intl/server'
import {Suspense} from 'react'

import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {canImportCurrentWaterReadingsDal} from '@/app/dal/water-reading-import-dal'
import {BureauAccessDenied} from '@/components/features/association/bureau-access-denied'
import {MEMBER_PROFILES_PATH} from '@/components/features/member-profile/member-profile-paths'
import {WaterReadingImportScreen} from '@/components/features/water-readings/import/water-reading-import-screen'

import {importWaterReadingsAction} from './actions'
import WaterReadingImportLoading from './loading'

type WaterReadingImportPageProps = {
  params: Promise<{locale: string}>
}

export async function generateMetadata({
  params,
}: WaterReadingImportPageProps): Promise<Metadata> {
  const {locale} = await params
  setRequestLocale(locale)
  const t = await getTranslations({
    locale,
    namespace: 'BureauWaterReadingImport',
  })

  return {title: t('metadata.title')}
}

/**
 * Import des releves d'eau (s17, ecrans 1 et 2), Bureau et Presidence par
 * defaut. L'association est celle du domaine appele (ADR 003). Le controle
 * d'acces est repete ici : une navigation cliente ne rejoue pas le layout.
 * La garde vit aussi dans l'action et le service.
 */
export default async function BureauWaterReadingImportPage({
  params,
}: WaterReadingImportPageProps) {
  const {locale} = await params
  setRequestLocale(locale)

  return (
    <Suspense fallback={<WaterReadingImportLoading />}>
      <WaterReadingImportSection />
    </Suspense>
  )
}

async function WaterReadingImportSection() {
  const [tenant, allowed] = await Promise.all([
    requireCurrentTenantDal(),
    canImportCurrentWaterReadingsDal(),
  ])

  if (!allowed) {
    return (
      <BureauAccessDenied
        namespace="BureauWaterReadingImport.denied"
        backHref={MEMBER_PROFILES_PATH}
      />
    )
  }

  return (
    <WaterReadingImportScreen
      associationName={tenant.name}
      importAction={importWaterReadingsAction}
    />
  )
}
