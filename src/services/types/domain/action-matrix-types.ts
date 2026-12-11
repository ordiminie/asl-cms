import type {PermissionMatrixGroup} from '../../rules/action-permission-rules'
import {ActionId, ActionIdConst} from './action-registry-types'
import type {OrganizationModule, OrganizationRole} from './organization-types'

/**
 * Metadonnees de la matrice des droits par role (s37a, ADR 080 §4).
 *
 * Elles vivent a cote du registre d'actions, pas dans ses entrees : le
 * registre reste `{id, defaultRoles}` (ADR 018). `ACTION_MATRIX` est typee
 * exhaustivement sur `ActionIdConst` : declarer une action sans son entree ne
 * compile pas. La portee se deduit du groupe : `memberSpace` est l'espace
 * membre, tout le reste est le back-office.
 */
export const ACTION_GROUPS = [
  'site',
  'members',
  'documents',
  'campaigns',
  'association',
  'memberSpace',
] as const

export type ActionGroup = (typeof ACTION_GROUPS)[number]

export const MEMBER_SPACE_GROUP: ActionGroup = 'memberSpace'

export type ActionMatrixEntry = {
  group: ActionGroup
  /** Module activable de rattachement ; absent = tronc commun. */
  module?: OrganizationModule
  /** Dependances ecrites, affichees par l'ecran ; rien n'est coche a la place. */
  requires?: readonly string[]
}

export type ActionMatrix = Readonly<Record<string, ActionMatrixEntry>>

/** Roles dont une case se regle ; la presidence ne se surcharge jamais. */
export type OverridableRole = 'board' | 'member'

export type ActionRoleOverride = {
  actionId: string
  role: OverridableRole
  allowed: boolean
}

/** Surcharge d'une association, attachee au compte par la session (ADR 080). */
export type TenantActionOverrides = {
  organizationId: string
  overrides: readonly ActionRoleOverride[]
}

/**
 * Cle du libelle d'une action, relative a `BureauPermissionsPage` dans
 * `messages/fr.json` : l'identifiant, points remplaces par des soulignes.
 */
export const actionLabelKeyOf = (actionId: string): string =>
  `actions.${actionId.replaceAll('.', '_')}.label`

/** Ordre des entrees = ordre des lignes dans leur groupe. */
export const ACTION_MATRIX: Readonly<Record<ActionId, ActionMatrixEntry>> = {
  [ActionIdConst.PAGE_MANAGE]: {group: 'site'},
  [ActionIdConst.HOME_PAGE_MANAGE]: {group: 'site'},
  [ActionIdConst.NEWS_MANAGE]: {group: 'site'},
  [ActionIdConst.WATER_ANALYSIS_MANAGE]: {group: 'site'},
  [ActionIdConst.VOIRIE_MANAGE]: {group: 'site', module: 'voirie'},
  [ActionIdConst.SITE_NAVIGATION_MANAGE]: {group: 'site'},
  [ActionIdConst.CONTACT_MESSAGE_READ]: {group: 'site'},
  [ActionIdConst.REPORT_MANAGE]: {group: 'site'},
  [ActionIdConst.BOARD_MEMBER_MANAGE]: {group: 'site'},
  [ActionIdConst.SITE_ALERT_MANAGE]: {group: 'site'},
  [ActionIdConst.MEMBER_PROFILE_MANAGE]: {group: 'members'},
  [ActionIdConst.MEMBER_ROLE_ASSIGN]: {group: 'members'},
  [ActionIdConst.MEMBER_NOTE_MANAGE]: {group: 'members'},
  [ActionIdConst.INVOICE_MANAGE]: {
    group: 'members',
    requires: [ActionIdConst.MEMBER_PROFILE_MANAGE],
  },
  [ActionIdConst.MEMBER_CONTACT_IMPORT]: {
    group: 'members',
    requires: [ActionIdConst.MEMBER_PROFILE_MANAGE],
  },
  [ActionIdConst.WATER_READING_IMPORT]: {group: 'members'},
  [ActionIdConst.QUESTION_MANAGE]: {group: 'members'},
  [ActionIdConst.CLASSIFIED_AD_MANAGE]: {group: 'members', module: 'annonces'},
  [ActionIdConst.MEMBER_DATA_COPY]: {
    group: 'members',
    requires: [
      ActionIdConst.MEMBER_PROFILE_MANAGE,
      ActionIdConst.MEMBER_NOTE_MANAGE,
    ],
  },
  [ActionIdConst.SHARED_DOCUMENT_MANAGE]: {group: 'documents'},
  [ActionIdConst.MEMBER_DOCUMENT_MANAGE]: {
    group: 'documents',
    requires: [ActionIdConst.MEMBER_PROFILE_MANAGE],
  },
  [ActionIdConst.DOCUMENT_TEMPLATE_MANAGE]: {
    group: 'documents',
    requires: [
      ActionIdConst.MEMBER_DOCUMENT_MANAGE,
      ActionIdConst.MEMBER_PROFILE_MANAGE,
    ],
  },
  [ActionIdConst.CAMPAIGN_MANAGE]: {group: 'campaigns'},
  [ActionIdConst.CAMPAIGN_GROUP_MANAGE]: {group: 'campaigns'},
  [ActionIdConst.ASSOCIATION_IDENTITY_UPDATE]: {group: 'association'},
  [ActionIdConst.ASSOCIATION_SETTINGS_UPDATE]: {group: 'association'},
  [ActionIdConst.ASSOCIATION_PERMISSIONS_MANAGE]: {group: 'association'},
  [ActionIdConst.DATA_EXPORT]: {group: 'association'},
  [ActionIdConst.SHARED_DOCUMENT_READ]: {group: 'memberSpace'},
}

/**
 * La matrice telle que l'ecran la lit (s37b) : les groupes calcules et le
 * role de la personne connectee dans l'association (`undefined` pour un
 * SuperAdmin sans adhesion) — l'ecran ne demande confirmation qu'au Bureau.
 */
export type PermissionMatrixView = {
  groups: PermissionMatrixGroup[]
  viewerRole: OrganizationRole | undefined
}

/** Ce qu'un enregistrement a change, case par case, pour l'alerte de succes. */
export type PermissionMatrixSaveResult = {
  changes: ActionRoleOverride[]
}
