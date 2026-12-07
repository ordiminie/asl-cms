import {MetadataRoute} from 'next'

import {getPublicHomePageDal} from '@/app/dal/home-page-dal'
import {getPublishedSitemapEntriesDal} from '@/app/dal/sitemap-dal'
import {getCurrentTenantDal} from '@/app/dal/tenant-dal'
import {associationOriginOf} from '@/lib/better-auth/association-origin'
import {publicPathsOfEnabledModules} from '@/services/rules/module-public-path-rules'

/**
 * Pages a adresse fixe du site public d'une association. Aucune n'est
 * rattachee a un module activable (ADR 010) : elles sont servies a toutes.
 * Les pages publiques d'un module (`/voirie`) viennent de
 * `MODULE_PUBLIC_PATHS` et ne sont listees que module actif (ADR 083).
 */
const FIXED_PUBLIC_PATHS = [
  '/actualites',
  '/analyses-eau',
  '/le-bureau',
  '/contact',
  '/signaler',
] as const

/**
 * Sitemap de l'association du domaine appele (s11, criteres 1 et 5).
 *
 * Lire le domaine rend ce gestionnaire dynamique : chaque association sert
 * le sien, et une page publiee y entre a la requete suivante (decision C).
 * Une seule adresse par page, **sans prefixe de locale** et sans alternative
 * de langue (decision B ; ADR 008 applique en s43, ADR 031). Ni le blog
 * herite ni les pages du produit : ce n'est pas le site de l'association.
 * Un domaine qui ne sert aucune association rend un sitemap vide.
 *
 * La page designee comme accueil (s44, critere 6) n'est listee qu'une fois,
 * sous `/`, datee de sa derniere modification : son adresse propre declare
 * `/` comme canonique et n'a pas sa place ici.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const tenant = await getCurrentTenantDal()
  const origin = associationOriginOf(tenant?.domain)
  if (!tenant || !origin) return []

  const [{pages, news}, homePage] = await Promise.all([
    getPublishedSitemapEntriesDal(tenant.id),
    getPublicHomePageDal(tenant.id),
  ])

  return [
    homePage
      ? {url: `${origin}/`, lastModified: homePage.updatedAt}
      : {url: `${origin}/`},
    ...FIXED_PUBLIC_PATHS.map((path) => ({url: `${origin}${path}`})),
    ...publicPathsOfEnabledModules(tenant.enabledModules).map((path) => ({
      url: `${origin}${path}`,
    })),
    ...pages
      .filter((page) => page.slug !== homePage?.slug)
      .map((page) => ({
        url: `${origin}/${page.slug}`,
        lastModified: page.updatedAt,
      })),
    ...news.map((item) => ({
      url: `${origin}/actualites/${item.slug}`,
      lastModified: item.publishedOn,
    })),
  ]
}
