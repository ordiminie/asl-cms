import dataExportServiceInterceptor from './interceptors/data-export-service-logger-interceptor'

export const getDataExportStatusService =
  dataExportServiceInterceptor.getDataExportStatusService
export const openDataExportArchiveService =
  dataExportServiceInterceptor.openDataExportArchiveService
export const requestDataExportService =
  dataExportServiceInterceptor.requestDataExportService
