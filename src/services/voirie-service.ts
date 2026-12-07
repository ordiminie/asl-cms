import 'server-only'

import {listActiveCategoriesDao} from '@/db/repositories/association-category-repository'
import {
  createVoirieItemAtEndTxnDao,
  deleteVoirieItemAndRenumberTxnDao,
  getVoirieItemByIdDao,
  getVoiriePlanDao,
  listVoirieItemsDao,
  reorderVoirieItemsTxnDao,
  replaceVoiriePlanTxnDao,
  updateVoirieItemTxnDao,
  VoirieItemRow,
} from '@/db/repositories/voirie-repository'
import {withTenant} from '@/db/tenant-scope'
import {logger} from '@/lib/logger'

import {getAuthUser} from './authentication/auth-service'
import {canPerformAction} from './authorization/action-registry-authorization'
import {getContentFileStorage} from './content-file-service'
import {AuthorizationError} from './errors/authorization-error'
import {NotFoundError} from './errors/not-found-error'
import {
  ValidationError,
  ValidationParsedZodError,
} from './errors/validation-error'
import {groupVoirieItemsByKind, isExactOrderOfKind} from './rules/voirie-rules'
import {ActionIdConst} from './types/domain/action-registry-types'
import {CategoryDomainConst} from './types/domain/association-category-types'
import {
  buildContentFileKey,
  ContentFileScopeConst,
  contentFileUrl,
  getContentFileFormatFromKey,
  validateContentFile,
} from './types/domain/content-file-types'
import {
  BureauVoirieDTO,
  BureauVoirieItemDTO,
  BureauVoiriePlanDTO,
  CreateVoirieItemInput,
  PublicVoirieDTO,
  PublicVoirieItemDTO,
  ReorderVoirieItemsInput,
  ReplaceVoiriePlanResult,
  UpdateVoirieItemInput,
  VOIRIE_PLAN_SLOT,
  VoirieItemReferenceInput,
  VoirieStatusOptionDTO,
} from './types/domain/voirie-types'
import {
  createVoirieItemServiceSchema,
  reorderVoirieItemsServiceSchema,
  updateVoirieItemServiceSchema,
  voirieItemReferenceServiceSchema,
  voirieOrganizationIdSchema,
} from './validation/voirie-validation'

/**
 * Voirie d'une association (s34, ADR 082) : chemins, portails, leur ordre et
 * le plan des voiries. Toute ecriture et toute lecture du bureau passent par
 * `voirie.manage` ; la lecture publique n'en demande aucune.
 */

const MANAGE_DENIED = "Seul le bureau de l'association peut gérer la voirie"
const ITEM_NOT_FOUND = 'Chemin ou portail introuvable'
const UNKNOWN_STATUS =
  "Ce statut n'est pas un statut actif de la voirie de cette association"
const FOREIGN_ORDER =
  "Cet ordre n'est pas exactement la liste des éléments de ce type"

type PlanRow = {imageKey: string; byteSize: number; uploadedAt: Date}

const toPublicItemDto = (row: VoirieItemRow): PublicVoirieItemDTO => ({
  id: row.id,
  name: row.name,
  statusName: row.statusName,
  message: row.message,
})

const toBureauItemDto = (row: VoirieItemRow): BureauVoirieItemDTO => ({
  ...toPublicItemDto(row),
  kind: row.kind,
  statusId: row.statusId,
  rank: row.rank,
})

const toBureauPlanDto = (row: PlanRow): BureauVoiriePlanDTO | null => {
  const format = getContentFileFormatFromKey(row.imageKey)
  if (!format) return null
  return {
    url: contentFileUrl(row.imageKey),
    format,
    byteSize: row.byteSize,
    uploadedAt: row.uploadedAt,
  }
}

const parseOrganizationId = (organizationId: string): string => {
  const parsed = voirieOrganizationIdSchema.safeParse(organizationId)
  if (!parsed.success) {
    throw new ValidationParsedZodError(parsed.error)
  }
  return parsed.data
}

const requireVoirieManager = async (organizationId: string): Promise<void> => {
  const authUser = await getAuthUser()
  if (
    !canPerformAction(authUser, organizationId, ActionIdConst.VOIRIE_MANAGE)
  ) {
    throw new AuthorizationError(MANAGE_DENIED)
  }
}

const readVoirie = (organizationId: string) =>
  withTenant(organizationId, () =>
    Promise.all([
      listVoirieItemsDao(organizationId),
      getVoiriePlanDao(organizationId),
    ])
  )

/**
 * Le statut doit etre un statut **actif** du domaine `voirie_status` de cette
 * association (choix 11) : lu sous le tenant, jamais pris sur parole. Rend son
 * nom pour la reponse.
 */
const requireActiveStatus = async (
  organizationId: string,
  statusId: string
): Promise<string> => {
  const statuses = await withTenant(organizationId, () =>
    listActiveCategoriesDao(organizationId, CategoryDomainConst.VOIRIE_STATUS)
  )
  const status = statuses.find((row) => row.id === statusId)
  if (!status) {
    throw new ValidationError(UNKNOWN_STATUS)
  }
  return status.name
}

/**
 * Un echec d'effacement laisse un fichier orphelin, jamais une operation en
 * echec : la ligne est deja juste en base.
 */
const deleteFileQuietly = async (key: string): Promise<void> => {
  try {
    await getContentFileStorage().delete(key)
  } catch (error) {
    logger.warn('[VOIRIE] Fichier laisse orphelin', {
      key,
      error: (error as Error).message,
    })
  }
}

/**
 * La page publique `/voirie` : le plan s'il existe, puis chemins et portails
 * dans l'ordre du bureau (critere 2).
 *
 * **Sans controle d'autorisation, et c'est delibere** : le lecteur est un
 * visiteur anonyme. Ni rang, ni identifiant de statut, ni date ne sortent.
 */
export const getPublicVoirieService = async (
  organizationId: string
): Promise<PublicVoirieDTO> => {
  const orgId = parseOrganizationId(organizationId)
  const [rows, plan] = await readVoirie(orgId)
  const {paths, gates} = groupVoirieItemsByKind(rows)
  const bureauPlan = plan ? toBureauPlanDto(plan) : null

  return {
    plan: bureauPlan
      ? {
          url: bureauPlan.url,
          format: bureauPlan.format,
          byteSize: bureauPlan.byteSize,
        }
      : null,
    paths: paths.map((row) => toPublicItemDto(row)),
    gates: gates.map((row) => toPublicItemDto(row)),
  }
}

/** L'ecran du bureau : plan date, chemins et portails avec statut et rang. */
export const getVoirieForBureauService = async (
  organizationId: string
): Promise<BureauVoirieDTO> => {
  const orgId = parseOrganizationId(organizationId)
  await requireVoirieManager(orgId)

  const [rows, plan] = await readVoirie(orgId)
  const {paths, gates} = groupVoirieItemsByKind(rows)
  return {
    plan: plan ? toBureauPlanDto(plan) : null,
    paths: paths.map((row) => toBureauItemDto(row)),
    gates: gates.map((row) => toBureauItemDto(row)),
  }
}

/** Un element a modifier ; introuvable s'il n'existe plus. */
export const getVoirieItemForBureauService = async (
  input: VoirieItemReferenceInput
): Promise<BureauVoirieItemDTO> => {
  const parsed = voirieItemReferenceServiceSchema.safeParse(input)
  if (!parsed.success) {
    throw new ValidationParsedZodError(parsed.error)
  }

  const {organizationId, itemId} = parsed.data
  await requireVoirieManager(organizationId)

  const row = await withTenant(organizationId, () =>
    getVoirieItemByIdDao(itemId)
  )
  if (!row || row.organizationId !== organizationId) {
    throw new NotFoundError(ITEM_NOT_FOUND)
  }
  return toBureauItemDto(row)
}

/** Cree un chemin ou un portail, **a la fin** de sa liste (critere 1). */
export const createVoirieItemService = async (
  input: CreateVoirieItemInput
): Promise<BureauVoirieItemDTO> => {
  const parsed = createVoirieItemServiceSchema.safeParse(input)
  if (!parsed.success) {
    throw new ValidationParsedZodError(parsed.error)
  }

  const {organizationId, kind, name, statusId, message} = parsed.data
  await requireVoirieManager(organizationId)
  const statusName = await requireActiveStatus(organizationId, statusId)

  const row = await withTenant(organizationId, () =>
    createVoirieItemAtEndTxnDao({
      organizationId,
      kind,
      name,
      statusId,
      message,
    })
  )
  return toBureauItemDto({...row, statusName})
}

/**
 * Modifie un element : type, nom, statut, message (critere 1). Un changement
 * de type le place a la fin de l'autre liste.
 */
export const updateVoirieItemService = async (
  input: UpdateVoirieItemInput
): Promise<BureauVoirieItemDTO> => {
  const parsed = updateVoirieItemServiceSchema.safeParse(input)
  if (!parsed.success) {
    throw new ValidationParsedZodError(parsed.error)
  }

  const {organizationId, itemId, kind, name, statusId, message} = parsed.data
  await requireVoirieManager(organizationId)
  const statusName = await requireActiveStatus(organizationId, statusId)

  const row = await withTenant(organizationId, () =>
    updateVoirieItemTxnDao(organizationId, itemId, {
      kind,
      name,
      statusId,
      message,
    })
  )
  if (!row) {
    throw new NotFoundError(ITEM_NOT_FOUND)
  }
  return toBureauItemDto({...row, statusName})
}

/** Supprime un element ; sa liste est renumerotee sans trou. */
export const deleteVoirieItemService = async (
  input: VoirieItemReferenceInput
): Promise<void> => {
  const parsed = voirieItemReferenceServiceSchema.safeParse(input)
  if (!parsed.success) {
    throw new ValidationParsedZodError(parsed.error)
  }

  const {organizationId, itemId} = parsed.data
  await requireVoirieManager(organizationId)

  const deleted = await withTenant(organizationId, () =>
    deleteVoirieItemAndRenumberTxnDao(organizationId, itemId)
  )
  if (!deleted) {
    throw new NotFoundError(ITEM_NOT_FOUND)
  }
}

/**
 * Ecrit l'ordre d'**une** liste. Refuse un ordre qui n'est pas exactement
 * l'ensemble des elements de ce type de l'association (ADR 082).
 */
export const reorderVoirieItemsService = async (
  input: ReorderVoirieItemsInput
): Promise<void> => {
  const parsed = reorderVoirieItemsServiceSchema.safeParse(input)
  if (!parsed.success) {
    throw new ValidationParsedZodError(parsed.error)
  }

  const {organizationId, kind, orderedIds} = parsed.data
  await requireVoirieManager(organizationId)

  const rows = await withTenant(organizationId, () =>
    listVoirieItemsDao(organizationId)
  )
  if (!isExactOrderOfKind(rows, kind, orderedIds)) {
    throw new ValidationError(FOREIGN_ORDER)
  }

  await withTenant(organizationId, () =>
    reorderVoirieItemsTxnDao(organizationId, kind, orderedIds)
  )
}

/**
 * Remplace le plan des voiries (critere 3, ADR 082 §3).
 *
 * Ordre : `safeParse` -> droit -> signature binaire et poids, **avant toute
 * ecriture** -> nouvelle cle -> ecriture du fichier -> ligne remplacee (rend
 * l'ancienne cle). Si la ligne echoue, le nouveau fichier est efface ; en cas
 * de succes, l'ancien l'est, un echec laissant un orphelin journalise. Le
 * fichier est stocke tel quel, sans redimensionnement.
 */
export const replaceVoiriePlanService = async (
  organizationId: string,
  file: File
): Promise<ReplaceVoiriePlanResult> => {
  const orgId = parseOrganizationId(organizationId)
  await requireVoirieManager(orgId)

  const bytes = new Uint8Array(await file.arrayBuffer())
  const validation = validateContentFile('image', bytes)
  if (!validation.valid) {
    return validation.reason === 'size'
      ? {
          status: 'rejected',
          reason: 'size',
          byteSize: validation.size,
          maxBytes: validation.maxBytes,
        }
      : {status: 'rejected', reason: 'format'}
  }

  const imageKey = buildContentFileKey(
    orgId,
    ContentFileScopeConst.VOIRIE,
    orgId,
    VOIRIE_PLAN_SLOT,
    validation.format
  )
  await getContentFileStorage().upload(file, imageKey)

  let replaced: Awaited<ReturnType<typeof replaceVoiriePlanTxnDao>>
  try {
    replaced = await withTenant(orgId, () =>
      replaceVoiriePlanTxnDao({
        organizationId: orgId,
        imageKey,
        byteSize: bytes.length,
      })
    )
  } catch (error) {
    await deleteFileQuietly(imageKey)
    throw error
  }

  if (replaced.previousKey && replaced.previousKey !== imageKey) {
    await deleteFileQuietly(replaced.previousKey)
  }

  const plan = toBureauPlanDto(replaced.plan)
  if (!plan) {
    throw new ValidationError('Format du plan illisible')
  }
  return {status: 'replaced', plan}
}

/** Les statuts actifs proposes au formulaire, dans l'ordre des noms. */
export const listVoirieStatusesService = async (
  organizationId: string
): Promise<VoirieStatusOptionDTO[]> => {
  const orgId = parseOrganizationId(organizationId)
  await requireVoirieManager(orgId)

  const rows = await withTenant(orgId, () =>
    listActiveCategoriesDao(orgId, CategoryDomainConst.VOIRIE_STATUS)
  )
  return rows.map((row) => ({id: row.id, name: row.name}))
}

/** L'interface demande si le compte peut gerer la voirie (ecran de refus s59). */
export const canManageVoirieService = async (
  organizationId: string
): Promise<boolean> => {
  const authUser = await getAuthUser()
  return canPerformAction(authUser, organizationId, ActionIdConst.VOIRIE_MANAGE)
}
