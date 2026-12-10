'use server'

import {revalidatePath} from 'next/cache'
import {after} from 'next/server'
import {getTranslations} from 'next-intl/server'

import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {requireActionAuth} from '@/app/dal/user-dal'
import type {MemberDataCopyActionResult} from '@/components/features/member-data-copy/member-data-copy-action-types'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {
  requestMyDataCopyService,
  retryMemberDataCopyService,
} from '@/services/facades/member-data-copy-service-facade'
import type {RequestMemberDataCopyResult} from '@/services/types/domain/member-data-copy-types'

const DASHBOARD_ROUTE_PATTERN = '/[locale]/(app)/dashboard'

type Translator = Awaited<ReturnType<typeof getTranslations>>

/** Pose la génération dans `after()` : la réponse revient tout de suite. */
const startedOf = (
  result: RequestMemberDataCopyResult,
  t: Translator
): MemberDataCopyActionResult => {
  if (result.status === 'already_running') {
    return {status: 'already_running', message: t('alreadyRunning')}
  }
  after(result.run)
  revalidatePath(DASHBOARD_ROUTE_PATTERN, 'page')
  return {status: 'requested'}
}

const failureOf = (
  error: unknown,
  t: Translator
): MemberDataCopyActionResult =>
  error instanceof AuthorizationError
    ? {status: 'error', message: t('forbidden')}
    : {status: 'error', message: t('failed')}

/**
 * « Demander ma copie » (s40, critère 1) depuis l'espace membre : tenant du
 * domaine, session exigée, façade ; le service résout les fiches couvertes
 * par la session, jamais par un identifiant venu du navigateur.
 */
export async function requestMyDataCopyAction(): Promise<MemberDataCopyActionResult> {
  const t = await getTranslations('MemberDataCopyCard.errors')
  const tenant = await requireCurrentTenantDal()

  try {
    await requireActionAuth()
    return startedOf(await requestMyDataCopyService(tenant.id), t)
  } catch (error) {
    return failureOf(error, t)
  }
}

/**
 * « Demander de nouveau » (M5) : relance la copie en échec ; le service
 * vérifie que le compte connecté en est le demandeur.
 */
export async function retryMyDataCopyAction(
  copyId: string
): Promise<MemberDataCopyActionResult> {
  const t = await getTranslations('MemberDataCopyCard.errors')
  const tenant = await requireCurrentTenantDal()

  try {
    await requireActionAuth()
    return startedOf(await retryMemberDataCopyService(tenant.id, copyId), t)
  } catch (error) {
    return failureOf(error, t)
  }
}
