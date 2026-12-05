/** Routes des petites annonces de l'espace membre (s35a, D9). */
export const CLASSIFIED_ADS_PAGE_PATH = '/dashboard/annonces'
export const NEW_CLASSIFIED_AD_PATH = '/dashboard/annonces/nouvelle'
export const CLASSIFIED_AD_SENT_PATH = '/dashboard/annonces?annonce=envoyee'

/** Retour d'une annonce envoyée ou renvoyée au bureau (écran C1). */
export const CLASSIFIED_AD_SENT = 'envoyee'

export const correctClassifiedAdPathOf = (adId: string): string =>
  `${CLASSIFIED_ADS_PAGE_PATH}/${adId}/corriger`

/** Un numéro de téléphone tel qu'un lien `tel:` l'attend : sans séparateurs. */
export const telHrefOf = (phone: string): string =>
  `tel:${phone.replace(/[^0-9+]/g, '')}`

/** Routes de la modération par le bureau (s35b, choix 4). */
export const BUREAU_CLASSIFIED_ADS_PATH = '/bureau/annonces'
export const BUREAU_CLASSIFIED_AD_CATEGORIES_PATH =
  '/bureau/annonces/categories'

export const bureauClassifiedAdPathOf = (adId: string): string =>
  `${BUREAU_CLASSIFIED_ADS_PATH}/${adId}`

export const bureauEditClassifiedAdPathOf = (adId: string): string =>
  `${bureauClassifiedAdPathOf(adId)}/modifier`

export const bureauClassifiedAdsPagePathOf = (page: number): string =>
  `${BUREAU_CLASSIFIED_ADS_PATH}?page=${page}`

/** Retour sur la file après une décision (écran E3). */
export const ClassifiedAdDecisionNoticeConst = {
  ACCEPTED: 'acceptee',
  REJECTED: 'rejetee',
  ALREADY_DECIDED: 'deja-traitee',
} as const

export type ClassifiedAdDecisionNotice =
  (typeof ClassifiedAdDecisionNoticeConst)[keyof typeof ClassifiedAdDecisionNoticeConst]

export const bureauDecisionPathOf = (
  decision: ClassifiedAdDecisionNotice,
  adId?: string
): string =>
  adId
    ? `${BUREAU_CLASSIFIED_ADS_PATH}?decision=${decision}&annonce=${adId}`
    : `${BUREAU_CLASSIFIED_ADS_PATH}?decision=${decision}`
