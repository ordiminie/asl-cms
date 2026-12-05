import 'server-only'

import {cache} from 'react'

import {
  requireCurrentTenantDal,
  requireEnabledModuleDal,
} from '@/app/dal/tenant-dal'
import {isModuleEnabled} from '@/lib/helper/tenant-helper'
import {NotFoundError} from '@/services/errors/not-found-error'
import {ValidationParsedZodError} from '@/services/errors/validation-error'
import {
  canManageClassifiedAdsService,
  getClassifiedAdForReviewService,
  getPublishedClassifiedAdsPageService,
  listClassifiedAdCategoriesForBoardService,
  listMyClassifiedAdCategoriesService,
  listMyClassifiedAdsService,
  listPendingClassifiedAdsService,
  listPublishedClassifiedAdsService,
} from '@/services/facades/classified-ad-service-facade'
import type {PublicCategoryDTO} from '@/services/types/domain/association-category-types'
import type {
  BoardClassifiedAdDTO,
  BoardClassifiedAdsPageDTO,
  ClassifiedAdsPageDTO,
  MyClassifiedAdDTO,
  MyClassifiedAdsSummaryDTO,
} from '@/services/types/domain/classified-ad-types'

/**
 * Petites annonces côté membre (s35a). **Aucun `'use cache'`** : données par
 * utilisateur, lues par requête ; `cache()` dédoublonne dans la requête.
 */

/**
 * La carte « Petites annonces » du hub (ADR 081) : `undefined` quand le module
 * `annonces` est inactif sur le domaine appelé, ou pour un compte sans fiche
 * — pas de carte, ni grisée ni vide.
 */
export const getMyClassifiedAdsSummaryDal = cache(
  async (): Promise<MyClassifiedAdsSummaryDTO | undefined> => {
    const tenant = await requireCurrentTenantDal()
    if (!isModuleEnabled(tenant.enabledModules, 'annonces')) return undefined

    const mine = await listMyClassifiedAdsService(tenant.id)
    if (!mine) return undefined
    return {hasRejected: mine.some((ad) => ad.status === 'rejected')}
  }
)

/**
 * La page des annonces : les publiées, groupées par catégorie, et celles du
 * membre. `undefined` pour un compte sans fiche.
 */
export const getClassifiedAdsPageDal = cache(
  async (): Promise<ClassifiedAdsPageDTO | undefined> => {
    const tenant = await requireEnabledModuleDal('annonces')
    const mine = await listMyClassifiedAdsService(tenant.id)
    if (!mine) return undefined

    const groups = await listPublishedClassifiedAdsService(tenant.id)
    return {groups, mine}
  }
)

/** Les catégories offertes au formulaire ; `undefined` sans fiche. */
export const getMyClassifiedAdCategoriesDal = cache(
  async (): Promise<PublicCategoryDTO[] | undefined> => {
    const tenant = await requireEnabledModuleDal('annonces')
    return listMyClassifiedAdCategoriesService(tenant.id)
  }
)

/**
 * Une annonce **rejetée** d'une fiche du membre, pour la page de correction ;
 * toute autre : `undefined`, que la page traduit en introuvable.
 */
export const getMyRejectedClassifiedAdDal = cache(
  async (adId: string): Promise<MyClassifiedAdDTO | undefined> => {
    const tenant = await requireEnabledModuleDal('annonces')
    const mine = await listMyClassifiedAdsService(tenant.id)
    return mine?.find((ad) => ad.id === adId && ad.status === 'rejected')
  }
)

/**
 * Le compte connecté gère-t-il les annonces de l'association du domaine
 * appelé (`annonce.manage`) ? Donnée par utilisateur : jamais cachée au-delà
 * de la requête.
 */
export const canManageCurrentClassifiedAdsDal = cache(
  async (): Promise<boolean> => {
    const tenant = await requireEnabledModuleDal('annonces')
    return canManageClassifiedAdsService(tenant.id)
  }
)

/**
 * La file « À modérer » du bureau (s35b), pour l'association du domaine
 * appelé. Données d'administration : jamais cachées au-delà de la requête.
 */
export const getPendingClassifiedAdsForBureauDal = cache(
  async (organizationId: string): Promise<BoardClassifiedAdDTO[]> =>
    listPendingClassifiedAdsService(organizationId)
)

/** Une page des annonces publiées, vue par le bureau (s35b). */
export const getPublishedClassifiedAdsForBureauDal = cache(
  async (
    organizationId: string,
    page: number
  ): Promise<BoardClassifiedAdsPageDTO> =>
    getPublishedClassifiedAdsPageService(organizationId, page)
)

/**
 * Une annonce à examiner (s35b). L'absence, ou un identifiant malformé,
 * devient `undefined`, que l'appelant traduit en 404 : un refus ou une panne
 * remonte.
 */
export const getClassifiedAdForReviewDal = cache(
  async (
    organizationId: string,
    adId: string
  ): Promise<BoardClassifiedAdDTO | undefined> =>
    getClassifiedAdForReviewService(organizationId, adId).catch(
      (error: unknown) => {
        if (
          error instanceof NotFoundError ||
          error instanceof ValidationParsedZodError
        )
          return undefined
        throw error
      }
    )
)

/** Les catégories actives, pour « modifier puis accepter » (choix 7). */
export const getClassifiedAdCategoriesForBoardDal = cache(
  async (organizationId: string): Promise<PublicCategoryDTO[]> =>
    listClassifiedAdCategoriesForBoardService(organizationId)
)
