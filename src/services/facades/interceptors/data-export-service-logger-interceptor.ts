import * as dataExportServiceMethods from '../../data-export-service'
import {createServiceInterceptor} from './create-service-interceptor'

/**
 * L'export porte toutes les données personnelles de l'association : ni
 * arguments ni résultats (flux de l'archive, état, nom du demandeur) dans
 * les journaux.
 */
const dataExportServiceInterceptor = createServiceInterceptor(
  dataExportServiceMethods,
  'DATA-EXPORT-SERVICE',
  {shouldLogDetails: () => false}
)

export default dataExportServiceInterceptor
