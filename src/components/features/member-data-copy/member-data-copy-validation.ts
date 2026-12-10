import {z} from 'zod'

import {frenchDateToIso} from '@/components/ui/date-field-format'
import {
  MEMBER_DATA_COPY_BUREAU_CHANNELS,
  MEMBER_DATA_COPY_BUREAU_DELIVERY_MODES,
} from '@/services/types/domain/member-data-copy-types'

/**
 * Formulaires du bureau pour la copie des données d'un membre (s40, B1, B2,
 * B5). Partagés par le client (React Hook Form) et par les actions serveur ;
 * messages de `MemberDataCopyPanel.errors`. Le service revalide tout : ce
 * schéma n'est pas la garde.
 */
type Translate = (
  key: string,
  values?: Record<string, string | number>
) => string

export const memberDataCopyRequestFormSchema = z.object({
  receivedOn: z.string(),
  channel: z.string(),
})
export type MemberDataCopyRequestFormValues = z.infer<
  typeof memberDataCopyRequestFormSchema
>
export type MemberDataCopyRequestFormField =
  keyof MemberDataCopyRequestFormValues

export const memberDataCopyDeliveryFormSchema = z.object({
  deliveredOn: z.string(),
  mode: z.string(),
})
export type MemberDataCopyDeliveryFormValues = z.infer<
  typeof memberDataCopyDeliveryFormSchema
>
export type MemberDataCopyDeliveryFormField =
  keyof MemberDataCopyDeliveryFormValues

/**
 * Un jour saisi `jj/mm/aaaa` : une date qui existe, jamais postérieure à
 * `today`, jamais antérieure à `notBefore` (jours ISO, fournis par l'appelant).
 */
const daySchema = (t: Translate, today: string, notBefore?: string) =>
  z.string().superRefine((value, context) => {
    const iso = frenchDateToIso(value)
    if (!iso) {
      context.addIssue({code: 'custom', message: t('errors.invalidDate')})
    } else if (iso > today) {
      context.addIssue({code: 'custom', message: t('errors.futureDate')})
    } else if (notBefore && iso < notBefore) {
      context.addIssue({
        code: 'custom',
        message: t('errors.deliveredBeforeReceipt'),
      })
    }
  })

const oneOf = (values: readonly string[], message: string) =>
  z.string().refine((value) => values.includes(value), {message})

/** La demande saisie par le bureau : jour de réception et canal. */
export function createMemberDataCopyRequestFormSchema(
  t: Translate,
  today: string
) {
  return memberDataCopyRequestFormSchema.extend({
    receivedOn: daySchema(t, today),
    channel: oneOf(
      MEMBER_DATA_COPY_BUREAU_CHANNELS,
      t('errors.invalidChannel')
    ),
  })
}

/** La remise : jour (entre la réception et aujourd'hui) et mode. */
export function createMemberDataCopyDeliveryFormSchema(
  t: Translate,
  today: string,
  receivedOn: string
) {
  return memberDataCopyDeliveryFormSchema.extend({
    deliveredOn: daySchema(t, today, receivedOn),
    mode: oneOf(
      MEMBER_DATA_COPY_BUREAU_DELIVERY_MODES,
      t('errors.invalidMode')
    ),
  })
}

/** Le résultat de la demande saisie par le bureau. */
export type MemberDataCopyRequestActionResult =
  | {status: 'requested'}
  | {status: 'already_running'; message: string}
  | {
      status: 'invalid'
      errors: {field: MemberDataCopyRequestFormField; message: string}[]
    }
  | {status: 'error'; message: string}

/** Le résultat de la remise enregistrée par le bureau. */
export type MemberDataCopyDeliveryActionResult =
  | {status: 'recorded'}
  | {
      status: 'invalid'
      errors: {field: MemberDataCopyDeliveryFormField; message: string}[]
    }
  | {status: 'error'; message: string}

export type MemberDataCopyRequestFormAction = (
  memberProfileId: string,
  formData: FormData
) => Promise<MemberDataCopyRequestActionResult>

export type MemberDataCopyDeliveryFormAction = (
  memberProfileId: string,
  copyId: string,
  formData: FormData
) => Promise<MemberDataCopyDeliveryActionResult>
