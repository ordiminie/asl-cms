import {
  ACTION_MATRIX,
  ActionRoleOverride,
} from '../types/domain/action-matrix-types'
import {ACTION_REGISTRY} from '../types/domain/action-registry-types'
import {
  AssociationSettingRow,
  AssociationSettingValue,
  ResolvedAssociationSettings,
} from '../types/domain/association-settings-types'
import type {ExportRow} from '../types/domain/data-export-types'
import {OrganizationRole} from '../types/domain/organization-types'
import {
  SITE_ALERT_ACTIVE_SETTING_KEY,
  SITE_ALERT_MESSAGE_SETTING_KEY,
} from '../types/domain/site-alert-types'
import {SITE_FOOTER_SETTING_KEY} from '../types/domain/site-navigation-types'
import {isActionAllowedForTenant} from './action-permission-rules'

/**
 * Le fichier `contenus-structures.json` de l'export (s38, ADR 084 §6) : ce
 * qu'un tableau rend mal. Ces vues **s'ajoutent** aux CSV bruts des mêmes
 * tables : l'exhaustivité est portée par les CSV, la lisibilité par le JSON.
 * Règle pure.
 */

/** L'identité de l'association, sans colonne de la plateforme. */
export type StructuredIdentityInput = {
  name: string
  slug: string
  domain: string | null
  description: string | null
  enabledModules: readonly string[]
  createdAt: Date | null
  /** Chemin du logo dans l'archive ; `null` sans logo. */
  logoPath: string | null
  faviconPath: string | null
}

export type StructuredContentInput = {
  identity: StructuredIdentityInput
  pages: readonly ExportRow[]
  contentBlocks: readonly ExportRow[]
  menuItems: readonly ExportRow[]
  settingRows: readonly AssociationSettingRow[]
  resolvedSettings: ResolvedAssociationSettings
  actionOverrides: readonly ActionRoleOverride[]
}

export type StructuredContent = {
  association: {
    name: string
    slug: string
    domain: string | null
    description: string | null
    enabledModules: string[]
    createdAt: string | null
    logo: string | null
    favicon: string | null
  }
  pages: (ExportRow & {blocks: ExportRow[]})[]
  menu: ExportRow[]
  footer: string | null
  siteAlert: {message: string | null; active: boolean}
  settings: Record<string, AssociationSettingValue | null>
  permissions: Record<string, Record<OrganizationRole, boolean>>
}

const ROLES: readonly OrganizationRole[] = ['member', 'board', 'owner']

const byRank = (left: ExportRow, right: ExportRow): number =>
  Number(left.rank) - Number(right.rank)

const pagesWithBlocks = (
  pages: readonly ExportRow[],
  blocks: readonly ExportRow[]
): StructuredContent['pages'] =>
  [...pages]
    .sort((left, right) => String(left.slug).localeCompare(String(right.slug)))
    .map((page) => ({
      ...page,
      blocks: blocks.filter((block) => block.page_id === page.id).sort(byRank),
    }))

const settingValueOf = (
  rows: readonly AssociationSettingRow[],
  key: string
): string | null => rows.find((row) => row.key === key)?.value ?? null

const effectivePermissions = (
  overrides: readonly ActionRoleOverride[]
): StructuredContent['permissions'] =>
  Object.fromEntries(
    ACTION_REGISTRY.map((action) => [
      action.id,
      Object.fromEntries(
        ROLES.map((role) => [
          role,
          isActionAllowedForTenant(
            ACTION_REGISTRY,
            ACTION_MATRIX,
            overrides,
            action.id,
            role
          ),
        ])
      ) as Record<OrganizationRole, boolean>,
    ])
  )

/** Le contenu de `contenus-structures.json`. */
export const buildStructuredContent = (
  input: StructuredContentInput
): StructuredContent => ({
  association: {
    name: input.identity.name,
    slug: input.identity.slug,
    domain: input.identity.domain,
    description: input.identity.description,
    enabledModules: [...input.identity.enabledModules],
    createdAt: input.identity.createdAt?.toISOString() ?? null,
    logo: input.identity.logoPath,
    favicon: input.identity.faviconPath,
  },
  pages: pagesWithBlocks(input.pages, input.contentBlocks),
  menu: [...input.menuItems].sort(byRank),
  footer: settingValueOf(input.settingRows, SITE_FOOTER_SETTING_KEY),
  siteAlert: {
    message: settingValueOf(input.settingRows, SITE_ALERT_MESSAGE_SETTING_KEY),
    active:
      settingValueOf(input.settingRows, SITE_ALERT_ACTIVE_SETTING_KEY) ===
      'true',
  },
  settings: Object.fromEntries(
    Object.entries(input.resolvedSettings).map(([key, setting]) => [
      key,
      setting.value,
    ])
  ),
  permissions: effectivePermissions(input.actionOverrides),
})
