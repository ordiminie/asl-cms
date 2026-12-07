import * as voirieServiceMethods from '../../voirie-service'
import {createServiceInterceptor} from './create-service-interceptor'

/**
 * Le remplacement du plan transporte un fichier : son contenu n'a pas sa
 * place dans les journaux.
 */
const voirieServiceInterceptor = createServiceInterceptor(
  voirieServiceMethods,
  'VOIRIE-SERVICE',
  {shouldLogDetails: () => false}
)

export default voirieServiceInterceptor
