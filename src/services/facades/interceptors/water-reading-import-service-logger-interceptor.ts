import * as waterReadingImportServiceMethods from '../../water-reading-import-service'
import {createServiceInterceptor} from './create-service-interceptor'

/**
 * Le fichier importe et le rapport portent compteurs, parcelles et noms : ni
 * arguments ni resultats dans les journaux (ADR 047).
 */
const waterReadingImportServiceInterceptor = createServiceInterceptor(
  waterReadingImportServiceMethods,
  'WATER-READING-IMPORT-SERVICE',
  {shouldLogDetails: () => false}
)

export default waterReadingImportServiceInterceptor
