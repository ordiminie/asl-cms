'use server'

import {revalidatePath} from 'next/cache'
import {after} from 'next/server'
import {getTranslations} from 'next-intl/server'

import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {requireActionAuth} from '@/app/dal/user-dal'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {requestDataExportService} from '@/services/facades/data-export-service-facade'

export type RequestDataExportActionResult =
  | {status: 'requested'}
  | {status: 'already_running'; message: string}
  | {status: 'error'; message: string}

const DATA_EXPORT_ROUTE_PATTERN = '/[locale]/(bureau)/bureau/export'

/**
 * Lance l'export des données de l'association du domaine appelé (s38,
 * ADR 086 §2). La session est exigée en premier ; le service porte le droit
 * `association.data.export` et la règle « un export à la fois ». La
 * génération est posée dans `after()` : la réponse revient tout de suite.
 * Tout refus est rendu comme un résultat, jamais levé vers l'interface.
 */
export async function requestDataExportAction(): Promise<RequestDataExportActionResult> {
  const t = await getTranslations('BureauDataExportPage.errors')
  const tenant = await requireCurrentTenantDal()

  try {
    await requireActionAuth()
    const result = await requestDataExportService(tenant.id)
    if (result.status === 'already_running') {
      return {status: 'already_running', message: t('alreadyRunning')}
    }

    after(result.run)
    revalidatePath(DATA_EXPORT_ROUTE_PATTERN, 'page')
    return {status: 'requested'}
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return {status: 'error', message: t('forbidden')}
    }
    return {status: 'error', message: t('failed')}
  }
}
