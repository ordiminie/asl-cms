import {z} from 'zod'

import {
  VOIRIE_ITEM_KINDS,
  VOIRIE_ITEM_MESSAGE_MAX_LENGTH,
  VOIRIE_ITEM_NAME_MAX_LENGTH,
} from '@/services/types/domain/voirie-types'

/**
 * Formulaire d'un chemin ou d'un portail (s34, ecran E), partage par le
 * client (React Hook Form) et par les Server Actions. Le message est
 * facultatif (A3) ; un depassement dit combien de caracteres sont de trop.
 */
type Translate = (key: string, values?: Record<string, number>) => string

const trimmedLength = (value: string) => value.trim().length

export function createVoirieItemFormSchema(
  t: Translate,
  offeredStatusIds: readonly string[]
) {
  return z.object({
    kind: z.enum(VOIRIE_ITEM_KINDS, {message: t('validation.kindRequired')}),
    name: z
      .string()
      .refine((value) => trimmedLength(value) > 0, {
        message: t('validation.nameRequired'),
      })
      .refine((value) => trimmedLength(value) <= VOIRIE_ITEM_NAME_MAX_LENGTH, {
        message: t('validation.nameMax', {max: VOIRIE_ITEM_NAME_MAX_LENGTH}),
      }),
    statusId: z.string().refine((value) => offeredStatusIds.includes(value), {
      message: t('validation.statusRequired'),
    }),
    message: z.string().superRefine((value, context) => {
      const over = trimmedLength(value) - VOIRIE_ITEM_MESSAGE_MAX_LENGTH
      if (over > 0) {
        context.addIssue({
          code: 'custom',
          message: t('validation.messageOver', {count: over}),
        })
      }
    }),
  })
}

export type VoirieItemFormValues = z.infer<
  ReturnType<typeof createVoirieItemFormSchema>
>

/** Les champs du formulaire, dans l'ordre de la page. */
export const VOIRIE_ITEM_FORM_FIELDS = [
  'kind',
  'name',
  'statusId',
  'message',
] as const satisfies readonly (keyof VoirieItemFormValues)[]

export type VoirieItemFormField = (typeof VOIRIE_ITEM_FORM_FIELDS)[number]

export type VoirieItemFormError = {
  field: VoirieItemFormField
  message: string
}

/**
 * Etats de l'envoi. Le succes n'a pas d'etat : l'action renvoie a la liste
 * (`?enregistre=`). `failed` : echec technique, la saisie est conservee.
 */
export type VoirieItemFormState =
  | {status: 'idle'}
  | {status: 'invalid'; errors: VoirieItemFormError[]}
  | {status: 'failed'}
