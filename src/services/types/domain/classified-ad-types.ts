/**
 * Types de domaine des petites annonces entre membres (s35a, ADR 081). Écrits
 * **sans importer le modèle Drizzle** (`rule-architecture`).
 */

export const ClassifiedAdStatusConst = {
  PENDING: 'pending',
  PUBLISHED: 'published',
  REJECTED: 'rejected',
} as const

export const CLASSIFIED_AD_STATUSES = [
  ClassifiedAdStatusConst.PENDING,
  ClassifiedAdStatusConst.PUBLISHED,
  ClassifiedAdStatusConst.REJECTED,
] as const

export type ClassifiedAdStatus = (typeof CLASSIFIED_AD_STATUSES)[number]

/**
 * Limites de saisie (choix tranché 3), pas des seuils métier : comme
 * `REPORT_DESCRIPTION_MAX_LENGTH`. Le téléphone suit la règle de la fiche.
 */
export const CLASSIFIED_AD_TITLE_MAX_LENGTH = 80
export const CLASSIFIED_AD_BODY_MAX_LENGTH = 1000
export const CLASSIFIED_AD_REJECTION_REASON_MAX_LENGTH = 500

/**
 * Une annonce telle que les membres la lisent : **aucune identité de
 * l'auteur**, seules les coordonnées qu'il a choisi d'afficher.
 */
export type PublicClassifiedAdDTO = {
  id: string
  title: string
  body: string
  contactPhone: string | null
  contactEmail: string | null
  publishedAt: Date
}

/** Une catégorie de la page des annonces et ses annonces publiées. */
export type ClassifiedAdCategoryGroupDTO = {
  categoryId: string
  categoryName: string
  /** Supprimée depuis : son nom reste lu, groupe rangé en dernier. */
  categoryDeleted: boolean
  ads: PublicClassifiedAdDTO[]
}

/** Une annonce vue par son auteur, dans « Mes annonces ». */
export type MyClassifiedAdDTO = {
  id: string
  categoryId: string
  categoryName: string
  categoryDeleted: boolean
  title: string
  body: string
  contactPhone: string | null
  contactEmail: string | null
  status: ClassifiedAdStatus
  /** Motif du dernier rejet, lu par l'auteur (D1). */
  rejectionReason: string | null
  rejectedAt: Date | null
  /** Publiée après modification par le bureau (choix tranché 2). */
  editedByBoard: boolean
  submittedAt: Date
  publishedAt: Date | null
}

/** La page des annonces d'un membre : les groupes publiés et les siennes. */
export type ClassifiedAdsPageDTO = {
  groups: ClassifiedAdCategoryGroupDTO[]
  mine: MyClassifiedAdDTO[]
}

/** Ce que la carte du hub doit savoir : une annonce a-t-elle été rejetée ? */
export type MyClassifiedAdsSummaryDTO = {
  hasRejected: boolean
}

/** Ce qu'un membre connecté envoie : aucune identité, jamais de fiche. */
export type SubmitMyClassifiedAdInput = {
  organizationId: string
  categoryId: string
  title: string
  body: string
  contactPhone?: string
  contactEmail?: string
}

export type ResubmitMyClassifiedAdInput = SubmitMyClassifiedAdInput & {
  adId: string
}

/**
 * Le passage d'un statut à l'autre (D17). Accepter et modifier puis accepter,
 * rejeter avec un motif : décisions du bureau (s35b). Renvoyer : l'auteur.
 */
export type ClassifiedAdTransition =
  | {kind: 'accept'}
  | {kind: 'accept_edited'}
  | {kind: 'reject'; reason: string}
  | {kind: 'resubmit'}

/** « Publiées » du bureau : 25 par page (s35b, choix 2 ; §2.1). */
export const CLASSIFIED_ADS_BUREAU_PAGE_SIZE = 25

export const countClassifiedAdPages = (
  total: number,
  pageSize: number
): number => Math.max(1, Math.ceil(total / pageSize))

/**
 * Une annonce vue par le bureau (s35b) : le nom de la fiche de son auteur
 * (choix 1) et l'historique de son dernier rejet. **Aucun décideur** : la
 * ligne n'en porte pas (D6).
 */
export type BoardClassifiedAdDTO = {
  id: string
  memberId: string
  memberName: string
  categoryId: string
  categoryName: string
  categoryDeleted: boolean
  title: string
  body: string
  contactPhone: string | null
  contactEmail: string | null
  status: ClassifiedAdStatus
  rejectionReason: string | null
  rejectedAt: Date | null
  /** Renvoyée après correction par son auteur. */
  resubmittedAt: Date | null
  editedByBoard: boolean
  submittedAt: Date
  publishedAt: Date | null
}

/** Une page des annonces publiées, vue par le bureau. */
export type BoardClassifiedAdsPageDTO = {
  items: BoardClassifiedAdDTO[]
  page: number
  pageSize: number
  total: number
  totalPages: number
}

/**
 * Résultat d'une décision du bureau (s35b, choix 6) : `already_decided` quand
 * l'annonce n'était plus en attente ou n'existe plus — un autre membre du
 * bureau l'a traitée, ou son auteur l'a supprimée. Rien n'a été écrit.
 */
export type ClassifiedAdDecisionResult =
  {status: 'decided'} | {status: 'already_decided'}

/** « Modifier puis accepter » : les champs du membre, désignés par le bureau. */
export type EditAndAcceptClassifiedAdInput = SubmitMyClassifiedAdInput & {
  adId: string
}

export type RejectClassifiedAdInput = {
  organizationId: string
  adId: string
  reason: string
}
