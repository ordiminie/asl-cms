import {
  MODULE_PUBLIC_PATHS,
  OrganizationModule,
} from '../types/domain/organization-types'

/**
 * Regles pures des adresses publiques de module (ADR 083) : le menu public et
 * le sitemap n'offrent pas l'adresse d'un module inactif.
 */

const isInternalPath = (href: string): boolean =>
  href.startsWith('/') && !href.startsWith('//')

/** Le chemin seul, requete et ancre retirees. */
const pathOf = (href: string): string => href.split(/[?#]/, 1)[0]

const isUnder = (path: string, modulePath: string): boolean =>
  path === modulePath || path.startsWith(`${modulePath}/`)

/**
 * Une adresse interne qui vise l'adresse d'un module inactif — l'adresse
 * elle-meme ou une sous-adresse, requete et ancre ignorees — n'est pas
 * offerte. Une adresse externe ou hors module l'est toujours.
 */
export const isPublicPathInEnabledModules = (
  href: string,
  enabledModules: readonly string[]
): boolean => {
  if (!isInternalPath(href)) return true

  const path = pathOf(href)
  return Object.entries(MODULE_PUBLIC_PATHS).every(
    ([moduleKey, paths]) =>
      enabledModules.includes(moduleKey) ||
      !paths.some((modulePath) => isUnder(path, modulePath))
  )
}

/** Les adresses publiques des modules actifs, pour le sitemap. */
export const publicPathsOfEnabledModules = (
  enabledModules: readonly string[]
): string[] =>
  (Object.keys(MODULE_PUBLIC_PATHS) as OrganizationModule[])
    .filter((moduleKey) => enabledModules.includes(moduleKey))
    .flatMap((moduleKey) => [...MODULE_PUBLIC_PATHS[moduleKey]])
