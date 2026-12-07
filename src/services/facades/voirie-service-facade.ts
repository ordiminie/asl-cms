import voirieServiceInterceptor from './interceptors/voirie-service-logger-interceptor'

export const canManageVoirieService =
  voirieServiceInterceptor.canManageVoirieService
export const createVoirieItemService =
  voirieServiceInterceptor.createVoirieItemService
export const deleteVoirieItemService =
  voirieServiceInterceptor.deleteVoirieItemService
export const getPublicVoirieService =
  voirieServiceInterceptor.getPublicVoirieService
export const getVoirieForBureauService =
  voirieServiceInterceptor.getVoirieForBureauService
export const getVoirieItemForBureauService =
  voirieServiceInterceptor.getVoirieItemForBureauService
export const listVoirieStatusesService =
  voirieServiceInterceptor.listVoirieStatusesService
export const reorderVoirieItemsService =
  voirieServiceInterceptor.reorderVoirieItemsService
export const replaceVoiriePlanService =
  voirieServiceInterceptor.replaceVoiriePlanService
export const updateVoirieItemService =
  voirieServiceInterceptor.updateVoirieItemService
