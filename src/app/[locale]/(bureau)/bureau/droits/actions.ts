'use server'

import {getTranslations} from 'next-intl/server'

import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {requireActionAuth} from '@/app/dal/user-dal'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {
  ValidationError,
  ValidationParsedZodError,
} from '@/services/errors/validation-error'
import {savePermissionMatrixService} from '@/services/facades/action-permission-service-facade'
import type {PermissionMatrixCellChoice} from '@/services/rules/action-permission-rules'
import {
  actionLabelKeyOf,
  ActionRoleOverride,
} from '@/services/types/domain/action-matrix-types'
import type {OrganizationRole} from '@/services/types/domain/organization-types'

export type PermissionMatrixFormState = {
  success: boolean
  /** Titre de l'alerte : succes, refus ou panne. */
  message?: string
  /** En cas de succes : ce qui a change, en phrases. */
  details?: string[]
}

type Translate = Awaited<ReturnType<typeof getTranslations>>

const ORGANIZATION_ROLES: readonly string[] = ['owner', 'board', 'member']

const isOrganizationRole = (role: string): role is OrganizationRole =>
  ORGANIZATION_ROLES.includes(role)

/**
 * Les cases recues, cle `role:action`, valeur `true` ou `false`. Une cle sans
 * `:` n'est pas une case et n'est pas lue — l'association, en particulier,
 * vient du domaine et jamais du formulaire (ADR 003). Rien n'est filtre sur
 * le role ou l'action : le service juge contre le registre.
 */
const cellsFromFormData = (
  formData: FormData
): PermissionMatrixCellChoice[] | undefined => {
  const cells: PermissionMatrixCellChoice[] = []
  for (const [key, value] of formData.entries()) {
    const separator = key.indexOf(':')
    if (separator === -1) continue
    const role = key.slice(0, separator)
    if (!isOrganizationRole(role)) return undefined
    cells.push({
      actionId: key.slice(separator + 1),
      role,
      allowed: value === 'true',
    })
  }
  return cells
}

const joinLabels = (labels: readonly string[], lastSeparator: string) =>
  labels.length <= 1
    ? (labels[0] ?? '')
    : `${labels.slice(0, -1).join(', ')}${lastSeparator}${labels.at(-1)}`

const SUMMARY_KEYS = [
  {role: 'board', allowed: true, key: 'success.boardGranted'},
  {role: 'board', allowed: false, key: 'success.boardWithdrawn'},
  {role: 'member', allowed: true, key: 'success.memberGranted'},
  {role: 'member', allowed: false, key: 'success.memberWithdrawn'},
] as const

/** Ce qui a change, une phrase par role et par sens (alerte de succes D). */
const summaryOf = (
  changes: readonly ActionRoleOverride[],
  t: Translate
): string[] =>
  SUMMARY_KEYS.flatMap(({role, allowed, key}) => {
    const labels = changes
      .filter((change) => change.role === role && change.allowed === allowed)
      .map((change) => `« ${t(actionLabelKeyOf(change.actionId))} »`)
    return labels.length === 0
      ? []
      : [t(key, {actions: joinLabels(labels, t('requiresJoin'))})]
  })

/**
 * Enregistre la matrice des droits par role de l'association du domaine
 * appele (s37b). La session est exigee en premier ; le service porte
 * l'autorisation (`association.permissions.manage`) et la validation contre
 * le registre. Rien n'est cache : pas d'invalidation, l'effet arrive a la
 * requete suivante par la session (ADR 080). Toute erreur est rendue comme un
 * resultat, jamais levee vers l'interface.
 */
export async function savePermissionMatrixAction(
  _prevState?: PermissionMatrixFormState,
  formData?: FormData
): Promise<PermissionMatrixFormState> {
  const t = await getTranslations('BureauPermissionsPage')
  const tenant = await requireCurrentTenantDal()

  try {
    await requireActionAuth()
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return {success: false, message: t('errors.forbidden')}
    }
    throw error
  }

  const cells = formData ? cellsFromFormData(formData) : undefined
  if (!cells) {
    return {success: false, message: t('errors.invalidData')}
  }

  try {
    const result = await savePermissionMatrixService(tenant.id, {cells})
    return {
      success: true,
      message: t('success.title'),
      details: summaryOf(result.changes, t),
    }
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return {success: false, message: t('errors.forbidden')}
    }
    if (
      error instanceof ValidationError ||
      error instanceof ValidationParsedZodError
    ) {
      return {success: false, message: t('errors.invalid')}
    }
    return {success: false, message: t('errors.failed')}
  }
}
