import * as memberDataCopyServiceMethods from '../../member-data-copy-service'
import {createServiceInterceptor} from './create-service-interceptor'

/**
 * La copie porte les données personnelles d'un membre : ni arguments ni
 * résultats (flux de l'archive, couverture, noms) dans les journaux.
 */
const memberDataCopyServiceInterceptor = createServiceInterceptor(
  memberDataCopyServiceMethods,
  'MEMBER-DATA-COPY-SERVICE',
  {shouldLogDetails: () => false}
)

export default memberDataCopyServiceInterceptor
