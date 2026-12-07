import 'server-only'

import {cache} from 'react'

import {
  listActiveReportCategoriesPublicService,
  listAssociationCategoriesService,
} from '@/services/facades/association-category-service-facade'
import {
  AssociationCategoryListDTO,
  CategoryDomainConst,
  PublicCategoryDTO,
} from '@/services/types/domain/association-category-types'

/**
 * Les categories de signalement actives, pour le formulaire public
 * `/signaler`. **Aucun `'use cache'`** : la liste depend du tenant du domaine
 * appele et doit refleter une categorie supprimee des la requete suivante
 * (critere 5). `cache()` deduplique seulement dans la requete.
 */
export const getActiveReportCategoriesDal = cache(
  async (organizationId: string): Promise<PublicCategoryDTO[]> =>
    listActiveReportCategoriesPublicService(organizationId)
)

/**
 * Les categories de signalement vues par le bureau, avec le nombre de
 * signalements que chacune porte. Donnee d'administration : aucun
 * `'use cache'`. Le service verifie `report.manage` et ouvre le scope du
 * tenant.
 */
export const getReportCategoriesForBureauDal = cache(
  async (organizationId: string): Promise<AssociationCategoryListDTO> =>
    listAssociationCategoriesService(organizationId, CategoryDomainConst.REPORT)
)

/**
 * Les sujets des questions des membres vus par le bureau, avec le nombre de
 * questions que chacun porte (s23). Donnee d'administration : aucun
 * `'use cache'`. Le service verifie `question.manage` et ouvre le scope du
 * tenant.
 */
export const getQuestionCategoriesForBureauDal = cache(
  async (organizationId: string): Promise<AssociationCategoryListDTO> =>
    listAssociationCategoriesService(
      organizationId,
      CategoryDomainConst.QUESTION
    )
)

/**
 * Les catégories des petites annonces vues par le bureau, avec le nombre
 * d'annonces que chacune porte (s35a). Donnée d'administration : aucun
 * `'use cache'`. Le service vérifie `annonce.manage` et ouvre le scope du
 * tenant.
 */
export const getClassifiedAdCategoriesForBureauDal = cache(
  async (organizationId: string): Promise<AssociationCategoryListDTO> =>
    listAssociationCategoriesService(
      organizationId,
      CategoryDomainConst.CLASSIFIED_AD
    )
)

/**
 * Les statuts de la voirie (s34, ADR 082), pour l'ecran du bureau : lecture
 * par utilisateur, jamais en `'use cache'`. Le service verifie
 * `voirie.manage` et ouvre le scope du tenant.
 */
export const getVoirieStatusesForBureauDal = cache(
  async (organizationId: string): Promise<AssociationCategoryListDTO> =>
    listAssociationCategoriesService(
      organizationId,
      CategoryDomainConst.VOIRIE_STATUS
    )
)
