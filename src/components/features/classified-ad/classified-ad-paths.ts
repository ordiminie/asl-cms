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
