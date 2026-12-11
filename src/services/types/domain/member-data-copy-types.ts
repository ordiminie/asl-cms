/**
 * Types de domaine de la copie des données d'un membre (s40, ADR 088 et
 * 089). Écrits **sans importer le modèle Drizzle** (`rule-architecture`).
 */
import {ActionIdConst} from './action-registry-types'
import {DATA_EXPORT_STATUSES, type DataExportStatus} from './data-export-types'
import {calendarDayOf} from './water-analysis-types'

export {
  DATA_EXPORT_HEARTBEAT_MS as MEMBER_DATA_COPY_HEARTBEAT_MS,
  DATA_EXPORT_LEASE_MS as MEMBER_DATA_COPY_LEASE_MS,
  DATA_EXPORT_PAGE_SIZE as MEMBER_DATA_COPY_PAGE_SIZE,
} from './data-export-types'
export {
  MEMBER_DATA_COPY_BUILD_JOB_KIND,
  MEMBER_DATA_COPY_PURGE_JOB_KIND,
} from './scheduled-job-types'

/**
 * Canal de la demande (D9) : en ligne par le membre, ou reçue par le bureau
 * par courrier ou en personne (vocabulaire de `member_note_channel`).
 */
export const MEMBER_DATA_COPY_CHANNELS = [
  'online',
  'mail',
  'in_person',
] as const
export type MemberDataCopyChannel = (typeof MEMBER_DATA_COPY_CHANNELS)[number]

/** Les canaux qu'une demande saisie par le bureau peut porter. */
export const MEMBER_DATA_COPY_BUREAU_CHANNELS = ['mail', 'in_person'] as const
export type MemberDataCopyBureauChannel =
  (typeof MEMBER_DATA_COPY_BUREAU_CHANNELS)[number]

/** Mode de remise (D9) : premier téléchargement en ligne, ou remise du bureau. */
export const MEMBER_DATA_COPY_DELIVERY_MODES = [
  'download',
  'mail',
  'in_person',
] as const
export type MemberDataCopyDeliveryMode =
  (typeof MEMBER_DATA_COPY_DELIVERY_MODES)[number]

/** Les modes qu'une remise enregistrée par le bureau peut porter. */
export const MEMBER_DATA_COPY_BUREAU_DELIVERY_MODES = [
  'mail',
  'in_person',
] as const
export type MemberDataCopyBureauDeliveryMode =
  (typeof MEMBER_DATA_COPY_BUREAU_DELIVERY_MODES)[number]

/** Les états d'une copie (ADR 089 §1), ceux de l'export (s38). */
export const MEMBER_DATA_COPY_STATUSES = DATA_EXPORT_STATUSES
export type MemberDataCopyStatus = DataExportStatus

/** Historique du bureau : lignes par page (choix 15 du plan). */
export const MEMBER_DATA_COPY_HISTORY_PAGE_SIZE = 25

/** La ligne de trace d'une demande, telle que les services la manipulent. */
export type MemberDataCopy = {
  id: string
  organizationId: string
  channel: MemberDataCopyChannel
  subjectMemberProfileId: string | null
  memberProfileIds: string[]
  requesterUserId: string | null
  receivedOn: string
  requestedAt: Date
  status: MemberDataCopyStatus
  heartbeatAt: Date | null
  readyAt: Date | null
  failedAt: Date | null
  expiresAt: Date | null
  byteSize: number | null
  deliveredOn: string | null
  deliveryMode: MemberDataCopyDeliveryMode | null
  deliveredRecordedAt: Date | null
  deliveredByUserId: string | null
}

/**
 * Une copie lue par un écran : `expired` est **dérivé** dès que l'échéance
 * est passée, même si la purge n'a pas encore tourné.
 */
export type MemberDataCopyDTO = {
  id: string
  channel: MemberDataCopyChannel
  status: MemberDataCopyStatus
  receivedOn: string
  requestedAt: Date
  requestedByName: string | null
  readyAt: Date | null
  failedAt: Date | null
  expiresAt: Date | null
  byteSize: number | null
  deliveredOn: string | null
  deliveryMode: MemberDataCopyDeliveryMode | null
}

/** Une fiche couverte, annoncée avant la demande (M1, B1). */
export type CoveredProfileDTO = {
  id: string
  name: string
  parcelNumbers: string[]
  /** Jour de la vente d'une fiche en délai : seules les données d'avant. */
  soldOn: string | null
}

/** La carte « Copie de mes données » de l'espace membre (M1 à M6). */
export type MyDataCopyDTO = {
  coverage: {
    profiles: CoveredProfileDTO[]
    /** Fiches où le compte n'est qu'une adresse supplémentaire (proche). */
    additionalOn: string[]
  }
  copy: MemberDataCopyDTO | null
}

/** La carte « Copie des données » de la fiche, côté bureau (B1 à B8). */
export type MemberDataCopyPanelDTO = {
  coverage: {
    hasHolderAccount: boolean
    /** Les autres fiches du même compte titulaire (D4). */
    otherProfiles: CoveredProfileDTO[]
  }
  current: MemberDataCopyDTO | null
  history: {
    items: MemberDataCopyDTO[]
    page: number
    pageCount: number
  }
}

/**
 * Le nom de l'archive au téléchargement, sans donnée nominative (choix 14) :
 * `copie-donnees-AAAA-MM-JJ.zip`, jour de Paris de la préparation.
 */
export const memberDataCopyFileNameOf = (readyAt: Date): string =>
  `copie-donnees-${calendarDayOf(readyAt)}.zip`

/** Le résultat d'une demande ou d'une relance : la génération à lancer, ou un refus. */
export type RequestMemberDataCopyResult =
  {status: 'requested'; run: () => Promise<void>} | {status: 'already_running'}

/** Le résultat d'une remise enregistrée par le bureau. */
export type RecordMemberDataCopyDeliveryResult =
  {status: 'recorded'} | {status: 'already_delivered'}

/**
 * Les actions qu'exige la copie complète d'un membre (s40, D5) : la copie
 * elle-même, la gestion des fiches et celle du fil s24, qu'elle contient. Le
 * `requires` de la matrice n'en est que le libellé : il n'est appliqué nulle
 * part à l'exécution, d'où cette liste, contrôlée au service et à la carte.
 */
export const MEMBER_DATA_COPY_REQUIRED_ACTIONS: readonly string[] = [
  ActionIdConst.MEMBER_DATA_COPY,
  ActionIdConst.MEMBER_PROFILE_MANAGE,
  ActionIdConst.MEMBER_NOTE_MANAGE,
]
