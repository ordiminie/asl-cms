'use server'

import {revalidatePath} from 'next/cache'
import {after} from 'next/server'
import {getTranslations} from 'next-intl/server'

import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {requireActionAuth} from '@/app/dal/user-dal'
import type {MemberDataCopyActionResult} from '@/components/features/member-data-copy/member-data-copy-action-types'
import {
  createMemberDataCopyDeliveryFormSchema,
  createMemberDataCopyRequestFormSchema,
  type MemberDataCopyDeliveryActionResult,
  type MemberDataCopyDeliveryFormField,
  type MemberDataCopyRequestActionResult,
  type MemberDataCopyRequestFormField,
} from '@/components/features/member-data-copy/member-data-copy-validation'
import {MEMBER_PROFILES_ROUTE_PATTERN} from '@/components/features/member-profile/member-profile-paths'
import {frenchDateToIso} from '@/components/ui/date-field-format'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {MemberDataCopySubjectDeletedError} from '@/services/errors/member-data-copy-errors'
import {ValidationParsedZodError} from '@/services/errors/validation-error'
import {
  recordMemberDataCopyDeliveryService,
  requestMemberDataCopyService,
  retryMemberDataCopyService,
} from '@/services/facades/member-data-copy-service-facade'
import type {
  MemberDataCopyBureauChannel,
  MemberDataCopyBureauDeliveryMode,
  RequestMemberDataCopyResult,
} from '@/services/types/domain/member-data-copy-types'
import {calendarDayOf} from '@/services/types/domain/water-analysis-types'

/**
 * Server Actions de la carte « Copie des données » d'une fiche (s40, B1 à
 * B7). Même patron que `notes-actions.ts` : tenant du domaine, traductions,
 * session, schéma du formulaire, façade — le service revérifie
 * `member.data.copy` et revalide chaque saisie. La génération est posée dans
 * `after()`. Les erreurs sont rendues en résultats, jamais levées.
 */

type Translator = Awaited<ReturnType<typeof getTranslations>>

const readField = (formData: FormData, key: string): string =>
  formData.get(key)?.toString() ?? ''

const revalidateProfile = () =>
  revalidatePath(MEMBER_PROFILES_ROUTE_PATTERN, 'layout')

const startedOf = (
  result: RequestMemberDataCopyResult,
  t: Translator
): {status: 'requested'} | {status: 'already_running'; message: string} => {
  if (result.status === 'already_running') {
    return {status: 'already_running', message: t('errors.alreadyRunning')}
  }
  after(result.run)
  revalidateProfile()
  return {status: 'requested'}
}

/** Les erreurs de validation du service, clés de `errors.*`, champ par champ. */
const serviceIssuesOf = <Field extends string>(
  error: ValidationParsedZodError,
  t: Translator,
  fields: readonly Field[]
): {field: Field; message: string}[] =>
  (error.zodErrorFields?.issues ?? [])
    .filter((issue) => fields.includes(issue.path[0] as Field))
    .map((issue) => ({
      field: issue.path[0] as Field,
      message: t.has(`errors.${issue.message}`)
        ? t(`errors.${issue.message}`)
        : t('errors.failed'),
    }))

const failureOf = (
  error: unknown,
  t: Translator,
  fallbackKey: 'failed' | 'deliveryFailed'
): {status: 'error'; message: string} => ({
  status: 'error',
  message:
    error instanceof AuthorizationError
      ? t('errors.forbidden')
      : t(`errors.${fallbackKey}`),
})

const REQUEST_FIELDS = [
  'receivedOn',
  'channel',
] as const satisfies readonly MemberDataCopyRequestFormField[]

const DELIVERY_FIELDS = [
  'deliveredOn',
  'mode',
] as const satisfies readonly MemberDataCopyDeliveryFormField[]

/** « Produire la copie complète » (critère 6, A2). */
export async function requestMemberDataCopyAction(
  memberProfileId: string,
  formData: FormData
): Promise<MemberDataCopyRequestActionResult> {
  const t = await getTranslations('MemberDataCopyPanel')
  const tenant = await requireCurrentTenantDal()

  try {
    await requireActionAuth()
    const validation = createMemberDataCopyRequestFormSchema(
      t,
      calendarDayOf(new Date())
    ).safeParse({
      receivedOn: readField(formData, 'receivedOn'),
      channel: readField(formData, 'channel'),
    })
    if (!validation.success) {
      return {
        status: 'invalid',
        errors: validation.error.issues.map((issue) => ({
          field: issue.path[0] as MemberDataCopyRequestFormField,
          message: issue.message,
        })),
      }
    }
    const result = await requestMemberDataCopyService(
      tenant.id,
      memberProfileId,
      {
        receivedOn: frenchDateToIso(validation.data.receivedOn) ?? '',
        channel: validation.data.channel as MemberDataCopyBureauChannel,
      }
    )
    return startedOf(result, t)
  } catch (error) {
    if (error instanceof ValidationParsedZodError) {
      const errors = serviceIssuesOf(error, t, REQUEST_FIELDS)
      if (errors.length > 0) return {status: 'invalid', errors}
    }
    return failureOf(error, t, 'failed')
  }
}

/** « Relancer la copie » (B7) : la même demande, sa date de réception gardée. */
export async function retryMemberDataCopyAction(
  _memberProfileId: string,
  copyId: string
): Promise<MemberDataCopyActionResult> {
  const t = await getTranslations('MemberDataCopyPanel')
  const tenant = await requireCurrentTenantDal()

  try {
    await requireActionAuth()
    return startedOf(await retryMemberDataCopyService(tenant.id, copyId), t)
  } catch (error) {
    if (error instanceof MemberDataCopySubjectDeletedError) {
      return {status: 'error', message: t('errors.subjectDeleted')}
    }
    return failureOf(error, t, 'failed')
  }
}

/** « Enregistrer la remise » (B5) : date et mode, une seule fois. */
export async function recordMemberDataCopyDeliveryAction(
  _memberProfileId: string,
  copyId: string,
  formData: FormData
): Promise<MemberDataCopyDeliveryActionResult> {
  const t = await getTranslations('MemberDataCopyPanel')
  const tenant = await requireCurrentTenantDal()

  try {
    await requireActionAuth()
    const validation = createMemberDataCopyDeliveryFormSchema(
      t,
      calendarDayOf(new Date()),
      readField(formData, 'receivedOn')
    ).safeParse({
      deliveredOn: readField(formData, 'deliveredOn'),
      mode: readField(formData, 'mode'),
    })
    if (!validation.success) {
      return {
        status: 'invalid',
        errors: validation.error.issues.map((issue) => ({
          field: issue.path[0] as MemberDataCopyDeliveryFormField,
          message: issue.message,
        })),
      }
    }
    const result = await recordMemberDataCopyDeliveryService(
      tenant.id,
      copyId,
      {
        deliveredOn: frenchDateToIso(validation.data.deliveredOn) ?? '',
        mode: validation.data.mode as MemberDataCopyBureauDeliveryMode,
      }
    )
    if (result.status === 'already_delivered') {
      return {status: 'error', message: t('errors.alreadyDelivered')}
    }
    revalidateProfile()
    return {status: 'recorded'}
  } catch (error) {
    if (error instanceof ValidationParsedZodError) {
      const errors = serviceIssuesOf(error, t, DELIVERY_FIELDS)
      if (errors.length > 0) return {status: 'invalid', errors}
    }
    return failureOf(error, t, 'deliveryFailed')
  }
}
