import {
  CLASSIFIED_AD_STATUSES,
  ClassifiedAdCategoryGroupDTO,
  ClassifiedAdStatus,
  ClassifiedAdTransition,
  PublicClassifiedAdDTO,
} from '../types/domain/classified-ad-types'

/**
 * Règles pures des petites annonces (s35a). Isomorphes, sans lecture de base.
 */

/**
 * Le statut atteint par une transition, ou `null` si elle est refusée (D17) :
 * `pending → published` (accepter, ou modifier puis accepter) ;
 * `pending → rejected` (motif obligatoire) ; `rejected → pending` (correction
 * par l'auteur). Rien d'autre.
 */
export const nextClassifiedAdStatus = (
  from: ClassifiedAdStatus,
  transition: ClassifiedAdTransition
): ClassifiedAdStatus | null => {
  switch (transition.kind) {
    case 'accept':
    case 'accept_edited':
      return from === 'pending' ? 'published' : null
    case 'reject':
      return from === 'pending' && transition.reason.trim().length > 0
        ? 'rejected'
        : null
    case 'resubmit':
      return from === 'rejected' ? 'pending' : null
  }
}

/** Une annonce se supprime physiquement depuis tout statut (D17). */
export const canDeleteClassifiedAd = (status: ClassifiedAdStatus): boolean =>
  CLASSIFIED_AD_STATUSES.includes(status)

/** Une annonce publiée, lue avec sa catégorie. */
export type PublishedClassifiedAdWithCategory = PublicClassifiedAdDTO & {
  categoryId: string
  categoryName: string
  categoryDeletedAt: Date | null
}

const byName = (a: string, b: string) =>
  a.localeCompare(b, 'fr', {sensitivity: 'base'})

const toPublicAd = (
  row: PublishedClassifiedAdWithCategory
): PublicClassifiedAdDTO => ({
  id: row.id,
  title: row.title,
  body: row.body,
  contactPhone: row.contactPhone,
  contactEmail: row.contactEmail,
  publishedAt: row.publishedAt,
})

/**
 * Les annonces publiées regroupées par catégorie (critère 3 de s35, choix
 * tranchés 4 et 5) : catégories actives par nom, puis catégories supprimées
 * par nom, en dernier ; dans un groupe, de la plus récente à la plus
 * ancienne. Aucune catégorie vide, aucune identité de l'auteur.
 */
export const groupPublishedClassifiedAds = (
  rows: readonly PublishedClassifiedAdWithCategory[]
): ClassifiedAdCategoryGroupDTO[] => {
  const groups = new Map<string, ClassifiedAdCategoryGroupDTO>()
  for (const row of rows) {
    const group = groups.get(row.categoryId) ?? {
      categoryId: row.categoryId,
      categoryName: row.categoryName,
      categoryDeleted: row.categoryDeletedAt !== null,
      ads: [],
    }
    group.ads.push(toPublicAd(row))
    groups.set(row.categoryId, group)
  }

  return [...groups.values()]
    .map((group) => ({
      ...group,
      ads: [...group.ads].sort(
        (a, b) => b.publishedAt.getTime() - a.publishedAt.getTime()
      ),
    }))
    .sort(
      (a, b) =>
        Number(a.categoryDeleted) - Number(b.categoryDeleted) ||
        byName(a.categoryName, b.categoryName)
    )
}
