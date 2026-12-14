import 'server-only'

import {
  listActionOverridesDao,
  replaceActionOverridesTxnDao,
} from '@/db/repositories/action-permission-override-repository'
import {withTenant} from '@/db/tenant-scope'
import {isModuleEnabled} from '@/lib/helper/tenant-helper'

import {getActingContext, getAuthUser} from './authentication/auth-service'
import {canPerformAction} from './authorization/action-registry-authorization'
import {AuthorizationError} from './errors/authorization-error'
import {
  ValidationError,
  ValidationParsedZodError,
} from './errors/validation-error'
import {getOrganizationByIdService} from './organization-service'
import {
  buildPermissionMatrix,
  isActionAllowedForTenant,
  isActionInEnabledModule,
  overridesFromMatrix,
  PermissionMatrixCellChoice,
} from './rules/action-permission-rules'
import {
  ACTION_MATRIX,
  ActionMatrix,
  ActionMatrixEntry,
  ActionRoleOverride,
  MEMBER_SPACE_GROUP,
  PermissionMatrixSaveResult,
  PermissionMatrixView,
  TenantActionOverrides,
} from './types/domain/action-matrix-types'
import {
  ACTION_REGISTRY,
  ActionIdConst,
} from './types/domain/action-registry-types'
import {effectiveAuthor} from './types/domain/impersonation-types'
import {User} from './types/domain/user-types'
import {
  actionPermissionOrganizationIdSchema,
  savePermissionMatrixServiceSchema,
} from './validation/action-permission-validation'

/**
 * Lit la surcharge des droits par role d'une association (s37a, ADR 080).
 *
 * **Sans controle d'autorisation, et c'est delibere** : c'est une lecture
 * prealable a la session, appelee par `customSession` pour l'association du
 * domaine, avant que le compte soit juge — comme
 * `getAssociationSettingsService`. Elle ne porte que la configuration de
 * l'association, sans donnee personnelle. Une erreur de lecture se propage :
 * aucun repli silencieux sur le defaut.
 */
export const getTenantActionOverridesService = async (
  organizationId: string
): Promise<TenantActionOverrides> => {
  const parsed = actionPermissionOrganizationIdSchema.safeParse(organizationId)
  if (!parsed.success) {
    throw new ValidationParsedZodError(parsed.error)
  }

  const rows = await withTenant(parsed.data, () =>
    listActionOverridesDao(parsed.data)
  )
  const overrides = rows.flatMap((row): ActionRoleOverride[] =>
    row.role === 'owner'
      ? []
      : [{actionId: row.actionId, role: row.role, allowed: row.allowed}]
  )
  return {organizationId: parsed.data, overrides}
}

/**
 * Les actions du registre que le compte connecte peut executer dans cette
 * association (s37a, decision 12) : la barre laterale du bureau n'affiche
 * que les entrees dont l'action y figure. Lue par requete sur `getAuthUser`,
 * jamais sur une copie cachee de la session. Rien sans session ou pour un
 * identifiant invalide. Une action d'un module inactif est retiree
 * (ADR 081) : le filtre ne peut que retirer, jamais accorder.
 */
export const listAllowedActionsService = async (
  organizationId: string,
  enabledModules: readonly string[]
): Promise<string[]> => {
  const parsed = actionPermissionOrganizationIdSchema.safeParse(organizationId)
  if (!parsed.success) return []

  const authUser = await getAuthUser()
  return ACTION_REGISTRY.map((action) => action.id).filter(
    (actionId) =>
      isActionInEnabledModule(ACTION_MATRIX, actionId, enabledModules) &&
      canPerformAction(authUser, parsed.data, actionId)
  )
}

const requirePermissionsManager = async (
  organizationId: string
): Promise<User> => {
  const authUser = await getAuthUser()
  if (
    !authUser ||
    !canPerformAction(
      authUser,
      organizationId,
      ActionIdConst.ASSOCIATION_PERMISSIONS_MANAGE
    )
  ) {
    throw new AuthorizationError(
      "Le réglage des droits par rôle n'est pas ouvert à ce compte"
    )
  }
  return authUser
}

const enabledModulesOf = async (organizationId: string): Promise<string[]> => {
  const organization = await getOrganizationByIdService(organizationId)
  return organization?.enabledModules ?? []
}

const readTenantOverrides = async (
  organizationId: string
): Promise<ActionRoleOverride[]> =>
  (await getTenantActionOverridesService(organizationId)).overrides.slice()

/**
 * La matrice role x action de l'association (s37b, critere 1), calculee par
 * `buildPermissionMatrix` : groupes ordonnes, actions d'un module inactif
 * masquees, presidence verrouillee. Gardee par
 * `association.permissions.manage`. Lue par requete, jamais cachee (ADR 080).
 */
export const getPermissionMatrixService = async (
  organizationId: string
): Promise<PermissionMatrixView> => {
  const parsed = actionPermissionOrganizationIdSchema.safeParse(organizationId)
  if (!parsed.success) {
    throw new ValidationParsedZodError(parsed.error)
  }

  const authUser = await requirePermissionsManager(parsed.data)
  const [enabledModules, overrides] = await Promise.all([
    enabledModulesOf(parsed.data),
    readTenantOverrides(parsed.data),
  ])

  return {
    groups: buildPermissionMatrix(
      ACTION_REGISTRY,
      ACTION_MATRIX,
      overrides,
      enabledModules
    ),
    viewerRole: authUser.organizations?.find(
      (org) => org.organizationId === parsed.data
    )?.role,
  }
}

/**
 * Le motif de refus d'une case recue, ou rien si elle est reglable : la
 * presidence ne se regle jamais (critere 4), le role `member` seulement dans
 * l'espace membre, une action inconnue ou d'un module inactif jamais.
 */
const invalidCellReason = (
  cell: PermissionMatrixCellChoice,
  enabledModules: readonly string[]
): string | undefined => {
  const declared = ACTION_REGISTRY.some((action) => action.id === cell.actionId)
  const entry: ActionMatrixEntry | undefined = (ACTION_MATRIX as ActionMatrix)[
    cell.actionId
  ]
  if (!declared || !entry) return 'action inconnue'
  if (entry.module && !isModuleEnabled(enabledModules, entry.module)) {
    return 'module inactif'
  }
  if (cell.role === 'owner') return 'presidence non modifiable'
  if (cell.role === 'member' && entry.group !== MEMBER_SPACE_GROUP) {
    return 'role member hors espace membre'
  }
  return undefined
}

const assertCellsAllowed = (
  cells: readonly PermissionMatrixCellChoice[],
  enabledModules: readonly string[]
): void => {
  const seen = new Set<string>()
  for (const cell of cells) {
    const key = `${cell.role}:${cell.actionId}`
    const reason = seen.has(key)
      ? 'case en double'
      : invalidCellReason(cell, enabledModules)
    if (reason) {
      throw new ValidationError(`${key} : ${reason}`)
    }
    seen.add(key)
  }
}

const changesBetween = (
  before: readonly ActionRoleOverride[],
  after: readonly ActionRoleOverride[],
  cells: readonly PermissionMatrixCellChoice[]
): ActionRoleOverride[] =>
  cells.flatMap((cell): ActionRoleOverride[] => {
    if (cell.role === 'owner') return []
    const allowedOf = (overrides: readonly ActionRoleOverride[]) =>
      isActionAllowedForTenant(
        ACTION_REGISTRY,
        ACTION_MATRIX,
        overrides,
        cell.actionId,
        cell.role
      )
    const previous = allowedOf(before)
    const next = allowedOf(after)
    return previous === next
      ? []
      : [{actionId: cell.actionId, role: cell.role, allowed: next}]
  })

/**
 * Enregistre la matrice des droits par role (s37b). Ordre : `safeParse` ->
 * autorisation (`association.permissions.manage`) -> validation contre le
 * registre (tout ou rien) -> ecriture des seuls ecarts au defaut sous le scope
 * de l'association **passee**, jamais d'un identifiant recu. Rend ce qui a
 * change par rapport a l'etat d'avant. L'effet arrive a la requete suivante,
 * par la session (ADR 080).
 */
export const savePermissionMatrixService = async (
  organizationId: string,
  input: {cells: PermissionMatrixCellChoice[]}
): Promise<PermissionMatrixSaveResult> => {
  const parsed = savePermissionMatrixServiceSchema.safeParse({
    ...input,
    organizationId,
  })
  if (!parsed.success) {
    throw new ValidationParsedZodError(parsed.error)
  }

  const tenantId = parsed.data.organizationId
  const authUser = await requirePermissionsManager(tenantId)
  const updatedBy = effectiveAuthor(
    authUser,
    (await getActingContext())?.impersonator
  ).authorUserId
  const enabledModules = await enabledModulesOf(tenantId)
  assertCellsAllowed(parsed.data.cells, enabledModules)

  const after = overridesFromMatrix(
    ACTION_REGISTRY,
    ACTION_MATRIX,
    parsed.data.cells
  )
  return withTenant(tenantId, async () => {
    const before = (await listActionOverridesDao(tenantId)).flatMap(
      (row): ActionRoleOverride[] =>
        row.role === 'owner'
          ? []
          : [{actionId: row.actionId, role: row.role, allowed: row.allowed}]
    )
    await replaceActionOverridesTxnDao(tenantId, after, updatedBy)
    return {changes: changesBetween(before, after, parsed.data.cells)}
  })
}
