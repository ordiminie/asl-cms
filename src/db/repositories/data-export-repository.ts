import {and, eq, inArray, isNull, lt, or, sql} from 'drizzle-orm'

import {dataExport, DataExportModel} from '@/db/models/data-export-model'
import {getDb} from '@/db/tenant-scope'

/**
 * État de l'export des données (s38, ADR 086), une ligne par association.
 * Sous RLS forcée : hors `withTenant(organizationId, ...)`, rien ne sort et
 * rien ne s'écrit. Toute transition est bornée à la **génération** : une
 * tâche d'une génération remplacée n'écrit plus rien.
 */

/**
 * Verrou consultatif de l'export de l'association, tenu jusqu'à la fin de la
 * transaction du scope : deux demandes simultanées sont sérialisées.
 */
export const lockDataExportTxnDao = async (
  organizationId: string
): Promise<void> => {
  const lockKey = `data_export:${organizationId}`
  await getDb().execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`
  )
}

export const getDataExportDao = async (
  organizationId: string
): Promise<DataExportModel | undefined> => {
  const [row] = await getDb()
    .select()
    .from(dataExport)
    .where(eq(dataExport.organizationId, organizationId))
  return row
}

export type RequestDataExportInput = {
  organizationId: string
  generationId: string
  requestedByUserId: string | null
  requestedAt: Date
}

/** Écrit une nouvelle génération `requested`, étapes remises à zéro. */
export const requestDataExportTxnDao = async (
  input: RequestDataExportInput
): Promise<DataExportModel> => {
  const reset = {
    generationId: input.generationId,
    status: 'requested' as const,
    requestedByUserId: input.requestedByUserId,
    requestedAt: input.requestedAt,
    startedAt: null,
    heartbeatAt: null,
    readyAt: null,
    failedAt: null,
    expiresAt: null,
    byteSize: null,
  }
  const [row] = await getDb()
    .insert(dataExport)
    .values({organizationId: input.organizationId, ...reset})
    .onConflictDoUpdate({target: dataExport.organizationId, set: reset})
    .returning()
  return row
}

type GenerationRef = {organizationId: string; generationId: string}

const sameGeneration = ({organizationId, generationId}: GenerationRef) =>
  and(
    eq(dataExport.organizationId, organizationId),
    eq(dataExport.generationId, generationId)
  )

/**
 * Prend la génération (ADR 086 §3) : `requested`, ou `running` dont le bail
 * est périmé. Faux : un autre processus génère, ou la génération a changé.
 */
export const claimDataExportTxnDao = async (
  input: GenerationRef & {now: Date; staleBefore: Date}
): Promise<boolean> => {
  const rows = await getDb()
    .update(dataExport)
    .set({status: 'running', startedAt: input.now, heartbeatAt: input.now})
    .where(
      and(
        sameGeneration(input),
        or(
          eq(dataExport.status, 'requested'),
          and(
            eq(dataExport.status, 'running'),
            or(
              isNull(dataExport.heartbeatAt),
              lt(dataExport.heartbeatAt, input.staleBefore)
            )
          )
        )
      )
    )
    .returning({generationId: dataExport.generationId})
  return rows.length > 0
}

/** Renouvelle le bail d'une génération en cours. */
export const heartbeatDataExportTxnDao = async (
  input: GenerationRef & {now: Date}
): Promise<void> => {
  await getDb()
    .update(dataExport)
    .set({heartbeatAt: input.now})
    .where(and(sameGeneration(input), eq(dataExport.status, 'running')))
}

/** Passe une génération en cours à `ready`, avec sa taille et son échéance. */
export const markDataExportReadyTxnDao = async (
  input: GenerationRef & {readyAt: Date; expiresAt: Date; byteSize: number}
): Promise<boolean> => {
  const rows = await getDb()
    .update(dataExport)
    .set({
      status: 'ready',
      readyAt: input.readyAt,
      expiresAt: input.expiresAt,
      byteSize: input.byteSize,
    })
    .where(and(sameGeneration(input), eq(dataExport.status, 'running')))
    .returning({generationId: dataExport.generationId})
  return rows.length > 0
}

/** Passe une génération demandée ou en cours à `failed`. */
export const markDataExportFailedTxnDao = async (
  input: GenerationRef & {failedAt: Date}
): Promise<void> => {
  await getDb()
    .update(dataExport)
    .set({status: 'failed', failedAt: input.failedAt})
    .where(
      and(
        sameGeneration(input),
        inArray(dataExport.status, ['requested', 'running'])
      )
    )
}

/** Passe une génération prête à `expired` (purge). */
export const markDataExportExpiredTxnDao = async (
  input: GenerationRef
): Promise<boolean> => {
  const rows = await getDb()
    .update(dataExport)
    .set({status: 'expired'})
    .where(and(sameGeneration(input), eq(dataExport.status, 'ready')))
    .returning({generationId: dataExport.generationId})
  return rows.length > 0
}
