import {and, asc, eq, gt, inArray, isNull, lte, or, SQL, sql} from 'drizzle-orm'

import {member, user} from '@/db/models/auth-model'
import {
  campaignLetterProfile,
  campaignRecipient,
  campaignRecipientProfile,
} from '@/db/models/campaign-model'
import {incidentReport} from '@/db/models/incident-report-model'
import {memberDocument} from '@/db/models/member-document-model'
import {memberInvoice} from '@/db/models/member-invoice-model'
import {memberProfileAccount} from '@/db/models/member-profile-account-model'
import {memberProfile} from '@/db/models/member-profile-model'
import {parcel, parcelOwnership} from '@/db/models/parcel-model'
import {recipientGroupMember} from '@/db/models/recipient-group-model'
import {waterReading} from '@/db/models/water-reading-model'
import {getDb} from '@/db/tenant-scope'
import type {
  ExportAccountRow,
  ExportCatalogColumn,
  ExportRow,
} from '@/services/types/domain/data-export-types'

import {selectedColumnOf} from './data-export-source-repository'
import {holderUserIdSql} from './member-profile-email-repository'

/**
 * Sources de la copie des données d'un membre (s40, ADR 088). `getDb()`
 * seulement : chaque lecture d'une table métier est faite **sous
 * `withTenant`** posé par l'appelant. Les ensembles de clés sont résolus
 * depuis les fiches couvertes ; une liste vide ne lit rien, sans requête.
 */

/**
 * Les fiches de l'association reliées à ce compte **dont il est l'adresse
 * titulaire active** (D3) : un proche, adresse supplémentaire, n'en reçoit
 * aucune.
 */
export const listHolderProfilesOfAccountDao = async (
  organizationId: string,
  userId: string
): Promise<{id: string; name: string}[]> => {
  const linked = getDb()
    .select({id: memberProfileAccount.memberProfileId})
    .from(memberProfileAccount)
    .where(
      and(
        eq(memberProfileAccount.organizationId, organizationId),
        eq(memberProfileAccount.userId, userId)
      )
    )
  return getDb()
    .select({id: memberProfile.id, name: memberProfile.name})
    .from(memberProfile)
    .where(
      and(
        eq(memberProfile.organizationId, organizationId),
        inArray(memberProfile.id, linked),
        sql`${holderUserIdSql()} = ${userId}`
      )
    )
    .orderBy(asc(memberProfile.name), asc(memberProfile.id))
}

/** Une période de propriété d'une fiche couverte, avec sa parcelle. */
export type CopyOwnershipPeriodRow = {
  memberProfileId: string
  parcelId: string
  number: string
  startsOn: string
  endsOn: string | null
}

/** Les périodes des fiches couvertes : leurs parcelles, jamais celles d'autrui. */
export const listCopyOwnershipPeriodsDao = async (
  memberProfileIds: readonly string[]
): Promise<CopyOwnershipPeriodRow[]> => {
  if (memberProfileIds.length === 0) return []
  return getDb()
    .select({
      memberProfileId: parcelOwnership.memberProfileId,
      parcelId: parcelOwnership.parcelId,
      number: parcel.number,
      startsOn: parcelOwnership.startsOn,
      endsOn: parcelOwnership.endsOn,
    })
    .from(parcelOwnership)
    .innerJoin(parcel, eq(parcel.id, parcelOwnership.parcelId))
    .where(inArray(parcelOwnership.memberProfileId, [...memberProfileIds]))
}

/**
 * Les relevés des fiches couvertes : ceux des parcelles dont chaque fiche
 * était propriétaire **à la date du relevé**, période demi-ouverte
 * `[starts_on, ends_on)` (règle de `listWaterReadingsForMemberProfileDao`).
 */
export const listCopyWaterReadingsDao = async (
  memberProfileIds: readonly string[]
): Promise<{id: string; memberProfileId: string; readOn: string}[]> => {
  if (memberProfileIds.length === 0) return []
  return getDb()
    .select({
      id: waterReading.id,
      memberProfileId: parcelOwnership.memberProfileId,
      readOn: waterReading.readOn,
    })
    .from(waterReading)
    .innerJoin(
      parcelOwnership,
      and(
        eq(parcelOwnership.parcelId, waterReading.parcelId),
        lte(parcelOwnership.startsOn, waterReading.readOn),
        or(
          isNull(parcelOwnership.endsOn),
          gt(parcelOwnership.endsOn, waterReading.readOn)
        )
      )
    )
    .where(inArray(parcelOwnership.memberProfileId, [...memberProfileIds]))
}

/** Les factures des fiches couvertes, rattachées par leur fiche (ADR 059). */
export const listCopyInvoicesDao = async (
  memberProfileIds: readonly string[]
): Promise<{id: string; memberProfileId: string; issuedOn: string}[]> => {
  if (memberProfileIds.length === 0) return []
  return getDb()
    .select({
      id: memberInvoice.id,
      memberProfileId: memberInvoice.memberProfileId,
      issuedOn: memberInvoice.issuedOn,
    })
    .from(memberInvoice)
    .where(inArray(memberInvoice.memberProfileId, [...memberProfileIds]))
}

/** Les documents nominatifs des fiches couvertes. */
export const listCopyDocumentsDao = async (
  memberProfileIds: readonly string[]
): Promise<{id: string; memberProfileId: string; documentDate: string}[]> => {
  if (memberProfileIds.length === 0) return []
  return getDb()
    .select({
      id: memberDocument.id,
      memberProfileId: memberDocument.memberProfileId,
      documentDate: memberDocument.documentDate,
    })
    .from(memberDocument)
    .where(inArray(memberDocument.memberProfileId, [...memberProfileIds]))
}

/** Les signalements faits depuis les fiches couvertes (s22). */
export const listCopyIncidentReportIdsDao = async (
  memberProfileIds: readonly string[]
): Promise<string[]> => {
  if (memberProfileIds.length === 0) return []
  const rows = await getDb()
    .select({id: incidentReport.id})
    .from(incidentReport)
    .where(inArray(incidentReport.memberId, [...memberProfileIds]))
  return rows.map((row) => row.id)
}

/**
 * Les campagnes reçues par les fiches couvertes et leurs destinataires, par
 * les **seules** lignes `campaign_recipient_profile` et
 * `campaign_letter_profile` de ces fiches (piège 4).
 */
export const listCopyCampaignKeysDao = async (
  memberProfileIds: readonly string[]
): Promise<{campaignIds: string[]; campaignRecipientIds: string[]}> => {
  if (memberProfileIds.length === 0) {
    return {campaignIds: [], campaignRecipientIds: []}
  }
  const recipients = await getDb()
    .select({
      recipientId: campaignRecipient.id,
      campaignId: campaignRecipient.campaignId,
    })
    .from(campaignRecipientProfile)
    .innerJoin(
      campaignRecipient,
      eq(campaignRecipient.id, campaignRecipientProfile.campaignRecipientId)
    )
    .where(
      inArray(campaignRecipientProfile.memberProfileId, [...memberProfileIds])
    )
  const letters = await getDb()
    .select({campaignId: campaignLetterProfile.campaignId})
    .from(campaignLetterProfile)
    .where(
      inArray(campaignLetterProfile.memberProfileId, [...memberProfileIds])
    )
  return {
    campaignRecipientIds: [
      ...new Set(recipients.map((row) => row.recipientId)),
    ],
    campaignIds: [
      ...new Set([
        ...recipients.map((row) => row.campaignId),
        ...letters.map((row) => row.campaignId),
      ]),
    ],
  }
}

/** Les groupes de destinataires dont les fiches couvertes font partie. */
export const listCopyRecipientGroupIdsDao = async (
  memberProfileIds: readonly string[]
): Promise<string[]> => {
  if (memberProfileIds.length === 0) return []
  const rows = await getDb()
    .select({groupId: recipientGroupMember.groupId})
    .from(recipientGroupMember)
    .where(inArray(recipientGroupMember.memberProfileId, [...memberProfileIds]))
  return [...new Set(rows.map((row) => row.groupId))]
}

/**
 * Les comptes nommés par la copie (`compte/compte.csv`), avec leur rôle dans
 * cette association. Plan identité, hors RLS : filtré par les identifiants
 * demandés et par l'association.
 */
export const listCopyAccountsDao = async (
  organizationId: string,
  userIds: readonly string[]
): Promise<ExportAccountRow[]> => {
  if (userIds.length === 0) return []
  return getDb()
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: member.role,
      memberOrganizationId: member.organizationId,
    })
    .from(user)
    .leftJoin(
      member,
      and(eq(member.userId, user.id), eq(member.organizationId, organizationId))
    )
    .where(inArray(user.id, [...userIds]))
    .orderBy(asc(user.id))
}

export type ScopedTableKey = {column: string; values: readonly string[]}

export type ReadScopedTablePageInput = {
  table: string
  columns: readonly ExportCatalogColumn[]
  primaryKey: readonly string[]
  /** Valeurs de clé de la dernière ligne lue ; `null` : première page. */
  after: readonly unknown[] | null
  limit: number
  /** Les clés de rattachement, en OU ; une clé sans valeur est ignorée. */
  keys: readonly ScopedTableKey[]
}

/**
 * Une page de lignes d'une table **réduite aux clés de la copie** (D12),
 * extension de `readTablePageDao` : même normalisation des dates, même
 * pagination par tuple de clé. Identifiants cités par `sql.identifier`,
 * valeurs liées en tableau `uuid[]`, jamais interpolées. Aucune clé non vide :
 * aucune ligne, sans requête.
 */
export const readScopedTablePageDao = async (
  input: ReadScopedTablePageInput
): Promise<ExportRow[]> => {
  const keys = input.keys.filter((key) => key.values.length > 0)
  if (keys.length === 0) return []

  const scope = sql.join(
    keys.map(
      (key) =>
        sql`${sql.identifier(key.column)} = any(${sql.param([...key.values])}::uuid[])`
    ),
    sql` or `
  )
  const primaryKey = sql.join(
    input.primaryKey.map((column) => sql.identifier(column)),
    sql`, `
  )
  const after: SQL = input.after
    ? sql` and (${primaryKey}) > (${sql.join(
        input.after.map((value) => sql`${value}`),
        sql`, `
      )})`
    : sql``
  const columns = sql.join(input.columns.map(selectedColumnOf), sql`, `)
  const result = await getDb().execute<ExportRow>(
    sql`select ${columns} from ${sql.identifier(input.table)} where (${scope})${after} order by ${primaryKey} limit ${input.limit}`
  )
  return result.rows
}
