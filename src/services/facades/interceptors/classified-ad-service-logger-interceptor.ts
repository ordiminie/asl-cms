import * as classifiedAdServiceMethods from '../../classified-ad-service'
import {createServiceInterceptor} from './create-service-interceptor'

/**
 * Le texte d'une annonce et les coordonnées de son auteur sont des données
 * personnelles : ni arguments ni résultats dans les journaux.
 */
const classifiedAdServiceInterceptor = createServiceInterceptor(
  classifiedAdServiceMethods,
  'CLASSIFIED-AD-SERVICE',
  {shouldLogDetails: () => false}
)

export default classifiedAdServiceInterceptor
