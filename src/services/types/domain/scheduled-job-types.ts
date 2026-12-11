/**
 * Types de domaine du planificateur (ADR 006, ADR 052). Ecrits **sans
 * importer le modele Drizzle** (`rule-architecture`).
 *
 * Le `payload` d'une tache ne porte que des identifiants : jamais d'adresse
 * ni de contenu.
 */

/** Une tache prise par un passage, telle qu'un gestionnaire la recoit. */
export type ScheduledJob = {
  id: string
  organizationId: string
  kind: string
  payload: Record<string, string>
  /** Tentatives comptees, celle en cours comprise. */
  attempts: number
  /**
   * La tache portait encore un verrou, perime, quand ce passage l'a prise :
   * son detenteur precedent est mort ou a echoue sans la rendre. Ce qu'il
   * avait commence ne sera jamais termine par lui.
   */
  resumedAfterStaleLock: boolean
}

/** Ce qu'un gestionnaire rend ; le planificateur l'ecrit. */
export type ScheduledJobOutcome =
  | {status: 'completed'}
  | {status: 'retry'; runAfter: Date}
  | {status: 'failed'}
  /** Rendue sans avoir ete tentee : la tentative n'est pas comptee. */
  | {status: 'released'}
  /**
   * Reportee faute de budget d'envoi du jour (s52, ADR 053) : reprogrammee a
   * `runAfter`, sans compter de tentative. Un report n'est pas un echec.
   */
  | {status: 'deferred'; runAfter: Date}

export type ScheduledJobHandler = (
  job: ScheduledJob,
  now: Date
) => Promise<ScheduledJobOutcome>

/** Le registre `type -> gestionnaire` d'un passage. */
export type ScheduledJobHandlers = Readonly<Record<string, ScheduledJobHandler>>

export type RunDueScheduledJobsInput = {
  handlers: ScheduledJobHandlers
  /** L'instant du passage, lu par l'appelant. */
  now: Date
  /** Une seule association (passage immediat apres une creation). */
  organizationId?: string
}

export type RunDueScheduledJobsResult = {
  organizations: number
  processed: number
  /** Les associations dont un traitement a echoue. */
  failed: string[]
}

/**
 * Age au-dela duquel le verrou d'une tache est perime (ADR 052) : un
 * redemarrage pendant l'execution rend la tache reprenable.
 */
export const SCHEDULED_JOB_LOCK_STALE_MS = 15 * 60 * 1000

/** Taches prises au plus par association et par passage. */
export const SCHEDULED_JOBS_BATCH_SIZE = 20

/** La livraison d'une part de campagne (s26). Cle : l'identifiant de la part. */
export const CAMPAIGN_DELIVER_PART_JOB_KIND = 'campaign.deliver_part'

/**
 * Le rejeu d'un email reporte faute de budget (s52, ADR 053). Cle et
 * `payload` : l'identifiant de la ligne `deferred_email`, jamais son contenu.
 */
export const EMAIL_DELIVER_DEFERRED_JOB_KIND = 'email.deliver_deferred'

/**
 * La synchronisation horaire des factures Pennylane (s20, ADR 062 §8). Cle
 * d'idempotence et `payload.hour` : l'heure visee (ISO), jamais deux taches
 * pour la meme heure. Chaque passage programme l'heure suivante.
 */
export const BILLING_SYNC_PENNYLANE_JOB_KIND = 'billing.sync_pennylane'

/**
 * La relance quotidienne des impayes (s29, ADR 070 §4). Cle d'idempotence et
 * `payload.day` : le jour de Paris vise, jamais deux taches pour le meme
 * jour. Chaque passage active programme le jour suivant.
 */
export const BILLING_UNPAID_REMINDERS_JOB_KIND = 'billing.unpaid_reminders'

/**
 * La génération de l'archive d'export d'une association (s38, ADR 086). Clé
 * et `payload` : l'identifiant de génération, jamais un contenu.
 */
export const DATA_EXPORT_BUILD_JOB_KIND = 'data_export.build'

/**
 * La purge de l'archive d'export à son échéance (s38, ADR 086 §6). Clé et
 * `payload` : l'identifiant de génération.
 */
export const DATA_EXPORT_PURGE_JOB_KIND = 'data_export.purge'

/**
 * La génération de la copie des données d'un membre (s40, ADR 089). Clé et
 * `payload` : l'identifiant de la copie, jamais un contenu.
 */
export const MEMBER_DATA_COPY_BUILD_JOB_KIND = 'member_data_copy.build'

/**
 * La purge de l'archive d'une copie à son échéance (s40, ADR 089). Clé et
 * `payload` : l'identifiant de la copie ; la ligne de trace reste.
 */
export const MEMBER_DATA_COPY_PURGE_JOB_KIND = 'member_data_copy.purge'
