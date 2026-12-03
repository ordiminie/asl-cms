import {and, asc, eq, gt, inArray, isNull, lte, or} from 'drizzle-orm'

import {parcel, parcelOwnership} from '@/db/models/parcel-model'
import {
  AddWaterReadingModel,
  waterReading,
} from '@/db/models/water-reading-model'
import {getDb} from '@/db/tenant-scope'

/**
 * Releves d'eau d'une association (s17, ADR 079). Sous RLS forcee : hors
 * `withTenant(organizationId, ...)`, rien ne sort et rien ne s'ecrit.
 *
 * Aucune colonne de proprietaire : la fiche d'un releve se lit a sa date, par
 * jointure sur `parcel_ownership` (ADR 029).
 */

export type StoredWaterReadingRow = {
  meterNumber: string
  readOn: string
  indexValue: number
}

export type MemberWaterReadingRow = {
  parcelId: string
  parcelNumber: string
  meterNumber: string
  readOn: string
  indexValue: number
  isEstimated: boolean
}

/** Les releves deja enregistres pour ces compteurs. */
export const listWaterReadingsByMetersDao = async (
  meterNumbers: readonly string[]
): Promise<StoredWaterReadingRow[]> => {
  if (meterNumbers.length === 0) return []
  return getDb()
    .select({
      meterNumber: waterReading.meterNumber,
      readOn: waterReading.readOn,
      indexValue: waterReading.indexValue,
    })
    .from(waterReading)
    .where(inArray(waterReading.meterNumber, [...meterNumbers]))
}

/**
 * Ecrit les releves d'une ligne dans la transaction du scope de tenant. Un
 * releve deja present (meme compteur, meme date) est ignore par la cle
 * unique : rend le nombre reellement ecrit.
 */
export const insertWaterReadingsTxnDao = async (
  rows: readonly AddWaterReadingModel[]
): Promise<number> => {
  if (rows.length === 0) return 0
  const written = await getDb()
    .insert(waterReading)
    .values([...rows])
    .onConflictDoNothing({
      target: [
        waterReading.organizationId,
        waterReading.meterNumber,
        waterReading.readOn,
      ],
    })
    .returning({id: waterReading.id})
  return written.length
}

/**
 * Les releves d'une fiche : ceux des parcelles dont elle etait proprietaire
 * **a la date du releve**, periode demi-ouverte `[starts_on, ends_on)`. Une
 * vente saisie apres l'import reattribue d'elle-meme les releves posterieurs.
 */
export const listWaterReadingsForMemberProfileDao = async (
  memberProfileId: string
): Promise<MemberWaterReadingRow[]> =>
  getDb()
    .select({
      parcelId: waterReading.parcelId,
      parcelNumber: parcel.number,
      meterNumber: waterReading.meterNumber,
      readOn: waterReading.readOn,
      indexValue: waterReading.indexValue,
      isEstimated: waterReading.isEstimated,
    })
    .from(waterReading)
    .innerJoin(parcel, eq(parcel.id, waterReading.parcelId))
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
    .where(eq(parcelOwnership.memberProfileId, memberProfileId))
    .orderBy(asc(waterReading.meterNumber), asc(waterReading.readOn))
