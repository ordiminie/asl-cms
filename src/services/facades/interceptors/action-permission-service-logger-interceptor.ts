import * as actionPermissionServiceMethods from '../../action-permission-service'
import {createServiceInterceptor} from './create-service-interceptor'

const actionPermissionServiceInterceptor = createServiceInterceptor(
  actionPermissionServiceMethods,
  'ACTION-PERMISSION-SERVICE'
)

export default actionPermissionServiceInterceptor
