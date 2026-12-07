import {Metadata} from 'next'
import {getTranslations, setRequestLocale} from 'next-intl/server'
import {Suspense} from 'react'

import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import {
  canManageCurrentVoirieDal,
  listVoirieStatusesDal,
} from '@/app/dal/voirie-dal'
import {BureauAccessDenied} from '@/components/features/association/bureau-access-denied'
import {VoirieFormHeader} from '@/components/features/voirie/voirie-form-header'
import {VoirieItemForm} from '@/components/features/voirie/voirie-item-form'
import {Skeleton} from '@/components/ui/skeleton'

import {createVoirieItemAction} from '../actions'

type NewVoirieItemPageProps = {params: Promise<{locale: string}>}

export async function generateMetadata({
  params,
}: NewVoirieItemPageProps): Promise<Metadata> {
  const {locale} = await params
  setRequestLocale(locale)
  const t = await getTranslations({locale, namespace: 'BureauVoirieFormPage'})

  return {title: t('metadata.createTitle')}
}

/**
 * « Ajouter un chemin ou un portail » (s34, ecran E1). La garde du module
 * passe d'abord, puis le controle d'acces ; les statuts actifs alimentent le
 * `select`.
 */
export default async function NewVoirieItemPage({
  params,
}: NewVoirieItemPageProps) {
  await requireEnabledModuleDal('voirie')
  const {locale} = await params
  setRequestLocale(locale)

  return (
    <Suspense fallback={<FormSkeleton />}>
      <NewVoirieItemSection />
    </Suspense>
  )
}

async function NewVoirieItemSection() {
  const [tenant, allowed] = await Promise.all([
    requireEnabledModuleDal('voirie'),
    canManageCurrentVoirieDal(),
  ])

  if (!allowed) {
    return <BureauAccessDenied namespace="BureauActionDenied" />
  }

  const statuses = await listVoirieStatusesDal(tenant.id)

  return (
    <div className="flex w-full max-w-[68ch] flex-col gap-6 px-4 pt-6 pb-12 sm:px-8 sm:pt-8">
      <VoirieFormHeader mode="create" />
      <VoirieItemForm statuses={statuses} action={createVoirieItemAction} />
    </div>
  )
}

function FormSkeleton() {
  return (
    <div className="flex w-full max-w-[68ch] flex-col gap-4 px-4 pt-6 pb-12 sm:px-8">
      <Skeleton className="h-10 w-72" />
      <Skeleton className="h-96 w-full" />
    </div>
  )
}
