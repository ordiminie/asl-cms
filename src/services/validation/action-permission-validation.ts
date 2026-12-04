import {z} from 'zod'

export const actionPermissionOrganizationIdSchema = z.string().uuid()

/**
 * Enregistrement de la matrice des droits par role (s37b) : les cases
 * choisies, sans identifiant d'association — celui-ci vient du domaine
 * appele (ADR 003) et l'emporte sur tout champ recu.
 */
export const savePermissionMatrixServiceSchema = z.object({
  organizationId: actionPermissionOrganizationIdSchema,
  cells: z
    .array(
      z.object({
        actionId: z.string().min(1).max(100),
        role: z.enum(['owner', 'board', 'member']),
        allowed: z.boolean(),
      })
    )
    .max(200),
})
