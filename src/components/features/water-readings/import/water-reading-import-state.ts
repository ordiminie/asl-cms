import type {
  WaterReadingImportReportDTO,
  WaterReadingReportEmailOutcome,
} from '@/services/types/domain/water-reading-import-types'

export type WaterReadingImportError =
  | 'forbidden'
  | 'invalid_data'
  | 'file_type'
  | 'file_too_large'
  | 'file_unreadable'
  | 'failed'

/**
 * Resultat de l'import des releves d'eau (s17). Le rapport voyage avec lui et
 * n'est conserve nulle part (ADR 047) : quitter la page le perd.
 */
export type WaterReadingImportFormState = {
  success: boolean
  error?: WaterReadingImportError
  /** En cas d'erreur : le titre de l'alerte. */
  title?: string
  /** Ce qui s'est passe. */
  message?: string
  /** La cause, quand elle est connue (colonne manquante, fichier vide…). */
  detail?: string
  /** L'action suivante. */
  nextStep?: string
  report?: WaterReadingImportReportDTO
  /** L'envoi du rapport par email au Bureau et a la Presidence. */
  email?: WaterReadingReportEmailOutcome
  fileName?: string
  /** Fin de l'import, ISO 8601 : l'en-tete du rapport. */
  importedAt?: string
}
