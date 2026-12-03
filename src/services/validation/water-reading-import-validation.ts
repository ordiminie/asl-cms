import {z} from 'zod'

/** L'import des releves d'eau (s17) : l'association du domaine, un fichier brut. */
export const importWaterReadingsServiceSchema = z.object({
  organizationId: z.string().uuid(),
  content: z.instanceof(Uint8Array),
  fileName: z.string().trim().min(1).max(255),
})

export const waterReadingOrganizationIdSchema = z.string().uuid()
