import {z} from 'zod'

import {
  VOIRIE_ITEM_KINDS,
  VOIRIE_ITEM_MESSAGE_MAX_LENGTH,
  VOIRIE_ITEM_NAME_MAX_LENGTH,
} from '../types/domain/voirie-types'

/**
 * Validation de la voirie (s34, ADR 082). Ce que le bureau envoie ne porte ni
 * rang ni association propre a l'element : Zod retire ce qui y serait glisse ;
 * le rang est pose par le DAO, l'association vient du domaine appele.
 */

export const voirieOrganizationIdSchema = z.string().uuid()
export const voirieItemIdSchema = z.string().uuid()
export const voirieItemKindSchema = z.enum(VOIRIE_ITEM_KINDS)

/** Message facultatif (A3) : vide ou fait d'espaces, il est absent (`null`). */
const voirieItemMessageSchema = z
  .string()
  .nullish()
  .transform((value) => {
    const trimmed = value?.trim()
    return trimmed ? trimmed : null
  })
  .pipe(z.string().max(VOIRIE_ITEM_MESSAGE_MAX_LENGTH).nullable())

const voirieItemFieldsShape = {
  organizationId: voirieOrganizationIdSchema,
  kind: voirieItemKindSchema,
  name: z.string().trim().min(1).max(VOIRIE_ITEM_NAME_MAX_LENGTH),
  statusId: z.string().uuid(),
  message: voirieItemMessageSchema,
}

export const createVoirieItemServiceSchema = z.object(voirieItemFieldsShape)

export const updateVoirieItemServiceSchema = z.object({
  ...voirieItemFieldsShape,
  itemId: voirieItemIdSchema,
})

export const voirieItemReferenceServiceSchema = z.object({
  organizationId: voirieOrganizationIdSchema,
  itemId: voirieItemIdSchema,
})

export const reorderVoirieItemsServiceSchema = z.object({
  organizationId: voirieOrganizationIdSchema,
  kind: voirieItemKindSchema,
  orderedIds: z
    .array(voirieItemIdSchema)
    .min(1)
    .refine((ids) => new Set(ids).size === ids.length),
})
