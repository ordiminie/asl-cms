import {z} from 'zod'

import {
  CLASSIFIED_AD_BODY_MAX_LENGTH,
  CLASSIFIED_AD_TITLE_MAX_LENGTH,
} from '../types/domain/classified-ad-types'
import {
  MEMBER_PROFILE_PHONE_MAX_LENGTH,
  MEMBER_PROFILE_PHONE_PATTERN,
} from '../types/domain/member-profile-types'

/**
 * Validation des petites annonces (s35a, D4). Ce qu'un membre envoie ne porte
 * **aucun `memberId`** : Zod retire ce qui y serait glissé ; la fiche vient de
 * la session et du domaine appelé (ADR 049).
 */

export const classifiedAdOrganizationIdSchema = z.string().uuid()
export const classifiedAdIdSchema = z.string().uuid()

/** Chemin de l'erreur « aucune coordonnée » : portée par le groupe. */
export const CLASSIFIED_AD_CONTACT_PATH = 'contact'

/** Une coordonnée facultative : vide ou faite d'espaces, elle est absente. */
const optionalContact = (schema: z.ZodString) =>
  z
    .string()
    .optional()
    .transform((value) => {
      const trimmed = value?.trim()
      return trimmed ? trimmed : undefined
    })
    .pipe(schema.optional())
    .transform((value) => value ?? null)

const classifiedAdFieldsShape = {
  organizationId: classifiedAdOrganizationIdSchema,
  categoryId: z.string().uuid(),
  title: z.string().trim().min(1).max(CLASSIFIED_AD_TITLE_MAX_LENGTH),
  body: z.string().trim().min(1).max(CLASSIFIED_AD_BODY_MAX_LENGTH),
  contactPhone: optionalContact(
    z
      .string()
      .max(MEMBER_PROFILE_PHONE_MAX_LENGTH)
      .regex(MEMBER_PROFILE_PHONE_PATTERN)
  ),
  contactEmail: optionalContact(z.string().email()),
}

const hasAtLeastOneContact = (data: {
  contactPhone: string | null
  contactEmail: string | null
}) => data.contactPhone !== null || data.contactEmail !== null

const atLeastOneContact = {path: [CLASSIFIED_AD_CONTACT_PATH]}

export const submitMyClassifiedAdServiceSchema = z
  .object(classifiedAdFieldsShape)
  .refine(hasAtLeastOneContact, atLeastOneContact)

export const resubmitMyClassifiedAdServiceSchema = z
  .object({...classifiedAdFieldsShape, adId: classifiedAdIdSchema})
  .refine(hasAtLeastOneContact, atLeastOneContact)

export const deleteMyClassifiedAdServiceSchema = z.object({
  organizationId: classifiedAdOrganizationIdSchema,
  adId: classifiedAdIdSchema,
})
