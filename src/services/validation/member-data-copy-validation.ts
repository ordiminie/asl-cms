import {z} from 'zod'

import {
  MEMBER_DATA_COPY_BUREAU_CHANNELS,
  MEMBER_DATA_COPY_BUREAU_DELIVERY_MODES,
} from '../types/domain/member-data-copy-types'
import {calendarDayOf} from '../types/domain/water-analysis-types'
import {newsDateSchema} from './news-validation'

/**
 * Validation serveur de la copie des données d'un membre (s40, ADR 089). Les
 * messages sont des **clés** de `MemberDataCopyPanel.errors` : l'action les
 * traduit. Le formulaire valide déjà ; ce schéma reste la garde.
 */

const uuid = z.string().uuid()

/** Messages, clés de traduction de `MemberDataCopyPanel.errors`. */
export const MemberDataCopyValidationMessages = {
  INVALID_DATE: 'invalidDate',
  FUTURE_DATE: 'futureDate',
  BEFORE_RECEIPT: 'deliveredBeforeReceipt',
  INVALID_CHANNEL: 'invalidChannel',
  INVALID_MODE: 'invalidMode',
} as const

/** Un jour ISO qui existe ; sinon la clé de message donnée. */
const dayOf = (message: string) =>
  z
    .string({message})
    .refine((value) => newsDateSchema.safeParse(value).success, {message})

export const memberDataCopyOrganizationIdSchema = uuid

export const memberDataCopyReferenceSchema = z.object({
  organizationId: uuid,
  copyId: uuid,
})

export const memberDataCopyProfileReferenceSchema = z.object({
  organizationId: uuid,
  memberProfileId: uuid,
})

export const memberDataCopyPanelServiceSchema =
  memberDataCopyProfileReferenceSchema.extend({
    page: z.number().int().min(1),
  })

/** La demande saisie par le bureau (A2) : jour de réception et canal. */
export const requestMemberDataCopyServiceSchema = z.object({
  receivedOn: dayOf(MemberDataCopyValidationMessages.INVALID_DATE).refine(
    (value) => value <= calendarDayOf(new Date()),
    {message: MemberDataCopyValidationMessages.FUTURE_DATE}
  ),
  channel: z.enum(MEMBER_DATA_COPY_BUREAU_CHANNELS, {
    message: MemberDataCopyValidationMessages.INVALID_CHANNEL,
  }),
})

/** La remise enregistrée par le bureau (choix 6) ; la réception vient de la ligne. */
export const recordMemberDataCopyDeliveryServiceSchema = (receivedOn: string) =>
  z.object({
    deliveredOn: dayOf(MemberDataCopyValidationMessages.INVALID_DATE)
      .refine((value) => value <= calendarDayOf(new Date()), {
        message: MemberDataCopyValidationMessages.FUTURE_DATE,
      })
      .refine((value) => value >= receivedOn, {
        message: MemberDataCopyValidationMessages.BEFORE_RECEIPT,
      }),
    mode: z.enum(MEMBER_DATA_COPY_BUREAU_DELIVERY_MODES, {
      message: MemberDataCopyValidationMessages.INVALID_MODE,
    }),
  })
