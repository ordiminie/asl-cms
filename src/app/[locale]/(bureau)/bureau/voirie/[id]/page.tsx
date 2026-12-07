import {Metadata} from 'next'
import {redirect} from 'next/navigation'
import {getTranslations, setRequestLocale} from 'next-intl/server'
import {Suspense} from 'react'

import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import {
  canManageCurrentVoirieDal,
  getVoirieForBureauDal,
  getVoirieItemForBureauDal,
  listVoirieStatusesDal,
} from '@/app/dal/voirie-dal'
import {BureauAccessDenied} from '@/components/features/association/bureau-access-denied'
import {DeleteVoirieItemButton} from '@/components/features/voirie/delete-voirie-item-button'
import {VoirieFormHeader} from '@/components/features/voirie/voirie-form-header'
import {VoirieItemForm} from '@/components/features/voirie/voirie-item-form'
import {Skeleton} from '@/components/ui/skeleton'

import {deleteVoirieItemAction, updateVoirieItemAction} from '../actions'

type EditVoirieItemPageProps = {params: Promise<{locale: string; id: string}>}

export async function generateMetadata({
  params,
}: EditVoirieItemPageProps): Promise<Metadata> {
  const {locale} = await params
  setRequestLocale(locale)
  const t = await getTranslations({locale, namespace: 'BureauVoirieFormPage'})

  return {title: t('metadata.editTitle')}
}

/**
 * « Modifier » un chemin ou un portail (s34, ecran E3), puis le supprimer.
 * La garde du module passe d'abord, puis le controle d'acces. Un element
 * introuvable renvoie a la liste, qui le dit.
 */
export default async function EditVoirieItemPage({
  params,
}: EditVoirieItemPageProps) {
  await requireEnabledModuleDal('voirie')
  const {locale, id} = await params
  setRequestLocale(locale)

  return (
    <Suspense key={id} fallback={<FormSkeleton />}>
      <EditVoirieItemSection itemId={id} />
    </Suspense>
  )
}

async function EditVoirieItemSection({itemId}: {itemId: string}) {
  const [tenant, allowed] = await Promise.all([
    requireEnabledModuleDal('voirie'),
    canManageCurrentVoirieDal(),
  ])

  if (!allowed) {
    return <BureauAccessDenied namespace="BureauActionDenied" />
  }

  const item = await getVoirieItemForBureauDal(tenant.id, itemId)
  if (!item) redirect('/bureau/voirie?statut=introuvable')

  const [statuses, voirie] = await Promise.all([
    listVoirieStatusesDal(tenant.id),
    getVoirieForBureauDal(tenant.id),
  ])
  const list = item.kind === 'path' ? voirie.paths : voirie.gates
  const position = list.findIndex((row) => row.id === item.id) + 1

  return (
    <div className="flex w-full max-w-[68ch] flex-col gap-6 px-4 pt-6 pb-12 sm:px-8 sm:pt-8">
      <VoirieFormHeader
        mode="edit"
        name={item.name}
        kind={item.kind}
        position={position > 0 ? position : item.rank + 1}
        total={list.length}
      />
      <VoirieItemForm
        statuses={statuses}
        action={updateVoirieItemAction}
        mode="edit"
        itemId={item.id}
        initialValues={{
          kind: item.kind,
          name: item.name,
          statusId: item.statusId,
          message: item.message ?? '',
        }}
      />
      <DeleteVoirieItemButton
        itemId={item.id}
        name={item.name}
        kind={item.kind}
        deleteAction={deleteVoirieItemAction}
      />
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
