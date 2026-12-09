import {z} from 'zod'

/** Export des données (s38) : identifiants seulement, jamais un chemin. */
export const dataExportOrganizationIdSchema = z.string().uuid()

export const dataExportArchiveReferenceServiceSchema = z.object({
  organizationId: dataExportOrganizationIdSchema,
  generationId: z.string().uuid(),
})
