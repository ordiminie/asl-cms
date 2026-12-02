import type {ImportFileRefusal} from './member-import-types'

/**
 * Types de domaine de l'import des releves d'eau (s17, ADR 079). Motifs et
 * remarques sont des **codes** : les phrases vivent dans `messages/fr.json`.
 *
 * Le rapport est ephemere (ADR 047) : rendu avec le resultat de l'action,
 * jamais stocke ni journalise.
 */

/** Titres des colonnes du tableur des releves, tels que le fichier les ecrit. */
export const WATER_READING_METER_COLUMN = 'N° compteur'
export const WATER_READING_INDEX_COLUMN = 'Index jj/mm/aaaa'

/** Pourquoi une ligne est mise de cote : rien n'est ecrit pour elle. */
export const WaterReadingRejectionConst = {
  MALFORMED_LINE: 'malformed_line',
  MISSING_METER: 'missing_meter',
  DUPLICATE_METER: 'duplicate_meter',
  UNREADABLE_INDEX: 'unreadable_index',
  NO_INDEX: 'no_index',
  INDEX_DECREASE: 'index_decrease',
  UNKNOWN_METER: 'unknown_meter',
  SHARED_METER: 'shared_meter',
  CONFLICTING_READING: 'conflicting_reading',
  /** L'ecriture de la ligne a echoue : relancer le fichier la termine. */
  WRITE_FAILED: 'write_failed',
} as const

export type WaterReadingRejection =
  (typeof WaterReadingRejectionConst)[keyof typeof WaterReadingRejectionConst]

/**
 * Une ligne mise de cote, avec les valeurs en cause :
 * - `unreadable_index` : `readOn`, la date de la colonne illisible ;
 * - `duplicate_meter` : `relatedLine`, la premiere ligne du compteur ;
 * - `index_decrease` : `value` le `readOn`, plus bas que `previousValue` le
 *   `previousReadOn` ;
 * - `conflicting_reading` : `storedValue` en base et `value` dans le fichier,
 *   le `readOn`.
 */
export type WaterReadingRejectionDTO = {
  line: number
  meterNumber: string
  /** La parcelle ecrite dans le fichier, vide si absente. */
  parcelNumber: string
  reason: WaterReadingRejection
  relatedLine?: number
  readOn?: string
  value?: number
  previousReadOn?: string
  previousValue?: number
  storedValue?: number
}

/** Un index lu dans une colonne `Index jj/mm/aaaa`. */
export type WaterReadingCandidate = {
  /** Date de la colonne, `aaaa-mm-jj`. */
  readOn: string
  indexValue: number
  /** Marque « H » du releveur (colonne `Index estimés (H)`). */
  isEstimated: boolean
}

/** Une ligne du fichier, lue et validee pour elle-meme. */
export type WaterReadingLine = {
  line: number
  /** Compteur compare en `trim().toUpperCase()`, ecrit sous cette forme. */
  meterNumber: string
  parcelNumber: string
  /** Tries par date croissante. */
  readings: WaterReadingCandidate[]
}

/** Le fichier lu et mappe, avant toute lecture de la base. */
export type WaterReadingPlan = {
  linesRead: number
  lines: WaterReadingLine[]
  rejections: WaterReadingRejectionDTO[]
}

export type WaterReadingMappingResult =
  | {ok: true; plan: WaterReadingPlan}
  | {ok: false; reason: 'missing_columns'; missingColumns: string[]}

/** Une parcelle du site qui porte un compteur. */
export type WaterReadingParcel = {
  id: string
  number: string
  meterNumber: string
}

/** Un releve deja enregistre pour un compteur du fichier. */
export type StoredWaterReading = {
  meterNumber: string
  readOn: string
  indexValue: number
}

/** Une periode de propriete d'une parcelle, avec le nom de la fiche. */
export type WaterReadingOwnershipPeriod = {
  id: string
  parcelId: string
  memberProfileId: string
  memberName: string
  startsOn: string
  endsOn: string | null
}

/** Ce que l'import lit de la base, en une fois, avant de decider. */
export type WaterReadingImportContext = {
  parcels: WaterReadingParcel[]
  storedReadings: StoredWaterReading[]
  periods: WaterReadingOwnershipPeriod[]
}

/** Le proprietaire d'un releve a sa date ; aucun : le releve n'a pas de fiche. */
export type WaterReadingOwner = {
  readOn: string
  owner?: {memberProfileId: string; memberName: string}
}

/** Une ligne retenue : ses releves a ecrire et ceux deja enregistres. */
export type AcceptedWaterReadingLine = {
  line: number
  meterNumber: string
  /** La parcelle ecrite dans le fichier, vide si absente. */
  fileParcelNumber: string
  parcelId: string
  /** La parcelle qui porte le compteur sur le site. */
  parcelNumber: string
  /** La parcelle du fichier n'est pas celle du compteur sur le site. */
  parcelMismatch: boolean
  toWrite: WaterReadingCandidate[]
  alreadyPresent: WaterReadingCandidate[]
  /** Un proprietaire par releve de la ligne, dans l'ordre des dates. */
  owners: WaterReadingOwner[]
}

export type WaterReadingDecision = {
  accepted: AcceptedWaterReadingLine[]
  rejections: WaterReadingRejectionDTO[]
}

/** L'ecriture d'une ligne retenue : releves ecrits, ou echec isole. */
export type WaterReadingLineOutcome =
  | {line: number; status: 'written'; recorded: number}
  | {line: number; status: 'failed'}

export type WaterReadingParcelMismatchDTO = {
  line: number
  meterNumber: string
  fileParcelNumber: string
  siteParcelNumber: string
  /** La fiche proprietaire a la date du dernier releve de la ligne. */
  memberProfileId?: string
  memberName?: string
}

export type WaterReadingUnownedDTO = {
  line: number
  meterNumber: string
  parcelNumber: string
  /** Les dates des releves sans proprietaire, `aaaa-mm-jj`. */
  dates: string[]
}

export type WaterReadingImportReportDTO = {
  linesRead: number
  linesImported: number
  linesRejected: number
  /** Fiches distinctes proprietaires a la date d'un releve importe. */
  membersConcerned: number
  readingsRecorded: number
  readingsAlreadyPresent: number
  /** Compteurs dont au moins un releve a ete enregistre. */
  metersRecorded: number
  /** Premiere et derniere date d'index des lignes importees. */
  period: {from: string; to: string} | null
  estimatedReadings: number
  rejections: WaterReadingRejectionDTO[]
  parcelMismatches: WaterReadingParcelMismatchDTO[]
  unownedReadings: WaterReadingUnownedDTO[]
}

/** `aaaa-mm-jj` → `jj/mm/aaaa`, la forme des en-tetes du fichier. */
export const displayReadOn = (readOn: string): string =>
  readOn.split('-').reverse().join('/')

/** La route de l'import des releves, dans le back-office du bureau. */
export const WATER_READINGS_IMPORT_PATH = '/bureau/proprietaires/releves-eau'

export type ImportWaterReadingsInput = {
  organizationId: string
  /** Le contenu brut du fichier televerse. */
  content: Uint8Array
  /** Le nom du fichier, repris par l'email du rapport. */
  fileName: string
}

/** L'email du rapport : parti, reporte par le plafond quotidien, ou non. */
export type WaterReadingReportEmailOutcome =
  | {status: 'sent'; recipients: number}
  | {status: 'deferred'; until: string; recipients: number}
  | {status: 'failed'}
  | {status: 'no_recipient'}

export type ImportWaterReadingsResult =
  | {
      status: 'imported'
      report: WaterReadingImportReportDTO
      email: WaterReadingReportEmailOutcome
    }
  | {
      status: 'file_refused'
      reason: ImportFileRefusal
      /** Pour `missing_columns` : les titres attendus absents du fichier. */
      missingColumns?: string[]
      /** Pour `too_many_lines` : le plafond. */
      maxLines?: number
    }
