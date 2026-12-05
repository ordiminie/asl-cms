import {z} from 'zod'

import {CLASSIFIED_AD_REJECTION_REASON_MAX_LENGTH} from '@/services/types/domain/classified-ad-types'

/**
 * Motif d'un rejet (s35b, écran F2), partagé par le `dialog` (React Hook
 * Form) et par la Server Action. Obligatoire, 500 caractères au plus.
 */
type Translate = (key: string, values?: Record<string, number>) => string

export function createRejectionReasonSchema(t: Translate) {
  return z.object({
    reason: z
      .string()
      .refine((value) => value.trim().length > 0, {message: t('required')})
      .refine(
        (value) =>
          value.trim().length <= CLASSIFIED_AD_REJECTION_REASON_MAX_LENGTH,
        {
          message: t('max', {max: CLASSIFIED_AD_REJECTION_REASON_MAX_LENGTH}),
        }
      ),
  })
}

export type RejectionReasonValues = z.infer<
  ReturnType<typeof createRejectionReasonSchema>
>

/**
 * États du rejet. Le succès n'a pas d'état : l'action renvoie sur la file
 * (écran E3). `invalid` : le motif est refusé ; `error` : rien n'a été écrit.
 */
export type RejectClassifiedAdState =
  | {status: 'idle'}
  | {status: 'invalid'; message: string}
  | {status: 'error'; message: string}

export type RejectClassifiedAdAction = (
  state: RejectClassifiedAdState,
  formData: FormData
) => Promise<RejectClassifiedAdState>

/** Accepter telle quelle : le succès renvoie sur la file, l'échec est dit. */
export type AcceptClassifiedAdResult = {status: 'error'; message: string}

export type AcceptClassifiedAdAction = () => Promise<
  AcceptClassifiedAdResult | undefined
>
