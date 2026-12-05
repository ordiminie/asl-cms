import {z} from 'zod'

import {
  CLASSIFIED_AD_BODY_MAX_LENGTH,
  CLASSIFIED_AD_TITLE_MAX_LENGTH,
} from '@/services/types/domain/classified-ad-types'
import {
  MEMBER_PROFILE_PHONE_MAX_LENGTH,
  MEMBER_PROFILE_PHONE_PATTERN,
} from '@/services/types/domain/member-profile-types'

/**
 * Formulaire d'une petite annonce (s35a, écran D), partagé par le client
 * (React Hook Form) et par les Server Actions. **Aucun champ d'identité** :
 * la fiche vient de la session (ADR 049). Les coordonnées forment un groupe
 * « au moins l'une des deux » (D4) : l'erreur porte sur le groupe.
 */
type Translate = (key: string, values?: Record<string, number>) => string

const isBlank = (value: string | undefined) => (value ?? '').trim().length === 0

const isValidPhone = (value: string) =>
  value.trim().length <= MEMBER_PROFILE_PHONE_MAX_LENGTH &&
  MEMBER_PROFILE_PHONE_PATTERN.test(value.trim())

const isValidEmail = (value: string) =>
  z.string().email().safeParse(value.trim()).success

/** Le chemin de l'erreur « aucune coordonnée », porté par le groupe. */
export const CONTACT_GROUP_FIELD = 'contact'

export function createClassifiedAdFormSchema(
  t: Translate,
  offeredCategoryIds: readonly string[]
) {
  return z
    .object({
      categoryId: z
        .string()
        .refine((value) => offeredCategoryIds.includes(value), {
          message: t('validation.categoryRequired'),
        }),
      title: z
        .string()
        .refine((value) => !isBlank(value), {
          message: t('validation.titleRequired'),
        })
        .refine(
          (value) => value.trim().length <= CLASSIFIED_AD_TITLE_MAX_LENGTH,
          {
            message: t('validation.titleMax', {
              max: CLASSIFIED_AD_TITLE_MAX_LENGTH,
            }),
          }
        ),
      body: z
        .string()
        .refine((value) => !isBlank(value), {
          message: t('validation.bodyRequired'),
        })
        .refine(
          (value) => value.trim().length <= CLASSIFIED_AD_BODY_MAX_LENGTH,
          {
            message: t('validation.bodyMax', {
              max: CLASSIFIED_AD_BODY_MAX_LENGTH,
            }),
          }
        ),
      contactPhone: z
        .string()
        .refine((value) => isBlank(value) || isValidPhone(value), {
          message: t('validation.phoneInvalid'),
        }),
      contactEmail: z
        .string()
        .refine((value) => isBlank(value) || isValidEmail(value), {
          message: t('validation.emailInvalid'),
        }),
    })
    .refine(
      (values) =>
        !isBlank(values.contactPhone) || !isBlank(values.contactEmail),
      {
        path: [CONTACT_GROUP_FIELD],
        message: t('validation.contactRequired'),
        // Rendue avec les erreurs de champ (D2) : le groupe ne depend
        // d'aucun autre champ.
        when: () => true,
      }
    )
}

export type ClassifiedAdFormValues = z.infer<
  ReturnType<typeof createClassifiedAdFormSchema>
>

/** Les champs du formulaire, dans l'ordre de la page. */
export const CLASSIFIED_AD_FORM_FIELDS = [
  'categoryId',
  'title',
  'body',
  'contactPhone',
  'contactEmail',
] as const satisfies readonly (keyof ClassifiedAdFormValues)[]

export type ClassifiedAdFormField =
  (typeof CLASSIFIED_AD_FORM_FIELDS)[number] | typeof CONTACT_GROUP_FIELD

export type ClassifiedAdFormError = {
  field: ClassifiedAdFormField
  message: string
}

/**
 * États de l'envoi. Le succès n'a pas d'état : l'action renvoie à la page des
 * annonces (`?annonce=envoyee`). `failed` : échec technique, la saisie est
 * conservée (D3).
 */
export type ClassifiedAdFormState =
  | {status: 'idle'}
  | {status: 'invalid'; errors: ClassifiedAdFormError[]}
  | {status: 'failed'}
