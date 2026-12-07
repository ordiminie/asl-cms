import {Metadata} from 'next'
import {getTranslations, setRequestLocale} from 'next-intl/server'
import {Suspense} from 'react'

import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import {
  canManageCurrentVoirieDal,
  getVoirieForBureauDal,
} from '@/app/dal/voirie-dal'
import {BureauAccessDenied} from '@/components/features/association/bureau-access-denied'
import {
  BureauVoirie,
  type BureauVoirieNotice,
} from '@/components/features/voirie/bureau-voirie'
import {Skeleton} from '@/components/ui/skeleton'
import type {BureauVoirieDTO} from '@/services/types/domain/voirie-types'

import {reorderVoirieItemsAction, replaceVoiriePlanAction} from './actions'

type BureauVoiriePageProps = {
  params: Promise<{locale: string}>
  searchParams: Promise<{enregistre?: string; statut?: string}>
}

export async function generateMetadata({
  params,
}: BureauVoiriePageProps): Promise<Metadata> {
  const {locale} = await params
  setRequestLocale(locale)
  const t = await getTranslations({locale, namespace: 'BureauVoiriePage'})

  return {title: t('metadata.title')}
}

/**
 * « Voirie » du bureau (s34, ecran C). La garde du module passe d'abord
 * (ADR 010, ADR 081), puis le controle d'acces, repete ici : une navigation
 * cliente ne rejoue pas le layout. Sans le droit : refus s59. Lecture sans
 * cache.
 */
export default async function BureauVoiriePage({
  params,
  searchParams,
}: BureauVoiriePageProps) {
  await requireEnabledModuleDal('voirie')
  const {locale} = await params
  setRequestLocale(locale)
  const {enregistre, statut} = await searchParams

  return (
    <Suspense
      key={`${enregistre ?? ''}-${statut ?? ''}`}
      fallback={<BureauVoirieSkeleton />}
    >
      <BureauVoirieSection savedId={enregistre} status={statut} />
    </Suspense>
  )
}

async function BureauVoirieSection({
  savedId,
  status,
}: {
  savedId?: string
  status?: string
}) {
  const [tenant, allowed] = await Promise.all([
    requireEnabledModuleDal('voirie'),
    canManageCurrentVoirieDal(),
  ])

  if (!allowed) {
    return <BureauAccessDenied namespace="BureauActionDenied" />
  }

  const voirie = await getVoirieForBureauDal(tenant.id)

  return (
    <BureauVoirie
      voirie={voirie}
      associationName={tenant.name}
      notice={readNotice(voirie, savedId, status)}
      reorderAction={reorderVoirieItemsAction}
      replacePlanAction={replaceVoiriePlanAction}
    />
  )
}

/**
 * Ce que l'ecran dit au retour du formulaire. Le nom, le statut et la position
 * sont relus dans la liste, jamais pris dans l'adresse ; un identifiant que la
 * liste ne porte pas n'est pas dit.
 */
const readNotice = (
  voirie: BureauVoirieDTO,
  savedId?: string,
  status?: string
): BureauVoirieNotice | undefined => {
  if (status === 'supprime') return {kind: 'deleted'}
  if (status === 'introuvable') return {kind: 'not_found'}
  if (!savedId) return undefined

  for (const [list, items] of [
    ['path', voirie.paths],
    ['gate', voirie.gates],
  ] as const) {
    const index = items.findIndex((item) => item.id === savedId)
    if (index >= 0) {
      return {
        kind: 'saved',
        name: items[index].name,
        statusName: items[index].statusName,
        list,
        position: index + 1,
        total: items.length,
      }
    }
  }
  return undefined
}

/** Le squelette ne couvre que les listes : titre et barre sont deja la. */
function BureauVoirieSkeleton() {
  return (
    <div
      aria-busy="true"
      className="flex w-full max-w-190 flex-col gap-6 px-4 pt-6 pb-12 sm:px-8 sm:pt-8"
    >
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-48 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  )
}
