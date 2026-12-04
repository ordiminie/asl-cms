import {isModuleEnabled} from '@/lib/helper/tenant-helper'

import {
  ACTION_GROUPS,
  ActionGroup,
  actionLabelKeyOf,
  ActionMatrix,
  ActionRoleOverride,
  MEMBER_SPACE_GROUP,
} from '../types/domain/action-matrix-types'
import {
  ActionRegistry,
  isActionAllowedForRole,
} from '../types/domain/action-registry-types'
import {OrganizationRole} from '../types/domain/organization-types'

/**
 * Regle pure des droits par role d'une association (s37a, ADR 080 §2).
 * Isomorphe, parametree par le registre et la matrice : un test leur passe
 * des declarations ad hoc sans toucher a celles de production.
 *
 * - `owner` : toujours autorise sur une action declaree (presidence
 *   intouchable) ;
 * - `board` : la ligne de surcharge si elle existe, sinon le defaut ;
 * - `member` : la ligne seulement pour une action de l'espace membre, sinon
 *   le defaut ;
 * - action absente du registre : refusee ; ligne orpheline : ignoree.
 */

export type PermissionMatrixCell = {
  value: boolean
  defaultValue: boolean
  editable: boolean
}

export type PermissionMatrixRow = {
  actionId: string
  labelKey: string
  requires: readonly string[]
  cells: Record<OrganizationRole, PermissionMatrixCell>
  modified: boolean
}

export type PermissionMatrixGroup = {
  group: ActionGroup
  rows: PermissionMatrixRow[]
}

export type PermissionMatrixCellChoice = {
  actionId: string
  role: OrganizationRole
  allowed: boolean
}

const isMemberSpaceAction = (matrix: ActionMatrix, actionId: string) =>
  matrix[actionId]?.group === MEMBER_SPACE_GROUP

const isOverridable = (
  matrix: ActionMatrix,
  actionId: string,
  role: OrganizationRole
): boolean =>
  role === 'board' ||
  (role === 'member' && isMemberSpaceAction(matrix, actionId))

const overrideOf = (
  overrides: readonly ActionRoleOverride[],
  actionId: string,
  role: OrganizationRole
): ActionRoleOverride | undefined =>
  overrides.find(
    (override) => override.actionId === actionId && override.role === role
  )

export const isActionAllowedForTenant = (
  registry: ActionRegistry,
  matrix: ActionMatrix,
  overrides: readonly ActionRoleOverride[],
  actionId: string,
  role: OrganizationRole
): boolean => {
  const declared = registry.some((action) => action.id === actionId)
  if (!declared) return false
  if (role === 'owner') return true

  const defaultValue = isActionAllowedForRole(registry, actionId, role)
  if (!isOverridable(matrix, actionId, role)) return defaultValue

  return overrideOf(overrides, actionId, role)?.allowed ?? defaultValue
}

const cellOf = (
  registry: ActionRegistry,
  matrix: ActionMatrix,
  overrides: readonly ActionRoleOverride[],
  actionId: string,
  role: OrganizationRole
): PermissionMatrixCell => ({
  value: isActionAllowedForTenant(registry, matrix, overrides, actionId, role),
  defaultValue:
    role === 'owner' || isActionAllowedForRole(registry, actionId, role),
  editable: isOverridable(matrix, actionId, role),
})

const rowOf = (
  registry: ActionRegistry,
  matrix: ActionMatrix,
  overrides: readonly ActionRoleOverride[],
  actionId: string
): PermissionMatrixRow => {
  const cells = {
    member: cellOf(registry, matrix, overrides, actionId, 'member'),
    board: cellOf(registry, matrix, overrides, actionId, 'board'),
    owner: cellOf(registry, matrix, overrides, actionId, 'owner'),
  }
  return {
    actionId,
    labelKey: actionLabelKeyOf(actionId),
    requires: matrix[actionId]?.requires ?? [],
    cells,
    modified: Object.values(cells).some(
      (cell) => cell.value !== cell.defaultValue
    ),
  }
}

/**
 * La matrice calculee : groupes dans l'ordre du design, lignes dans l'ordre
 * de la matrice, actions d'un module inactif ou non livre retirees, groupe
 * vide non rendu. Une action sans entree au registre n'a pas de ligne.
 */
export const buildPermissionMatrix = (
  registry: ActionRegistry,
  matrix: ActionMatrix,
  overrides: readonly ActionRoleOverride[],
  enabledModules: readonly string[]
): PermissionMatrixGroup[] => {
  const visibleIds = Object.keys(matrix).filter((actionId) => {
    const declared = registry.some((action) => action.id === actionId)
    return declared && isActionInEnabledModule(matrix, actionId, enabledModules)
  })

  return ACTION_GROUPS.map((group) => ({
    group,
    rows: visibleIds
      .filter((actionId) => matrix[actionId]?.group === group)
      .map((actionId) => rowOf(registry, matrix, overrides, actionId)),
  })).filter((group) => group.rows.length > 0)
}

/**
 * Les cases choisies, reduites aux ecarts au defaut (ADR 080 §3) : jamais la
 * presidence, jamais une case non reglable, jamais une action hors registre.
 */
export const overridesFromMatrix = (
  registry: ActionRegistry,
  matrix: ActionMatrix,
  cells: readonly PermissionMatrixCellChoice[]
): ActionRoleOverride[] =>
  cells.flatMap((cell): ActionRoleOverride[] => {
    const declared = registry.some((action) => action.id === cell.actionId)
    if (!declared || cell.role === 'owner') return []
    if (!isOverridable(matrix, cell.actionId, cell.role)) return []
    const defaultValue = isActionAllowedForRole(
      registry,
      cell.actionId,
      cell.role
    )
    if (cell.allowed === defaultValue) return []
    return [{actionId: cell.actionId, role: cell.role, allowed: cell.allowed}]
  })

/**
 * Une action est-elle offerte compte tenu des modules actifs de l'association
 * (ADR 081) ? Une action sans module l'est toujours ; une action d'un module
 * ne l'est que si ce module est actif. Filtre les **points d'entrée**, jamais
 * la décision d'autorisation (`canPerformAction` reste inchangée).
 */
export const isActionInEnabledModule = (
  matrix: ActionMatrix,
  actionId: string,
  enabledModules: readonly string[]
): boolean => {
  const actionModule = matrix[actionId]?.module
  return !actionModule || isModuleEnabled(enabledModules, actionModule)
}
