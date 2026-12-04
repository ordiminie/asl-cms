import {z} from 'zod'

export const actionPermissionOrganizationIdSchema = z.string().uuid()
