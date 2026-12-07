import {and, asc, count, eq, getTableColumns, gt, sql} from 'drizzle-orm'

import {associationCategory} from '@/db/models/association-category-model'
import {
  voirieItem,
  VoirieItemKindModel,
  VoirieItemModel,
} from '@/db/models/voirie-item-model'
import {voiriePlan, VoiriePlanModel} from '@/db/models/voirie-plan-model'
import {getDb} from '@/db/tenant-scope'

/**
 * Chemins, portails et plan de la voirie (s34, ADR 082). Sous RLS forcee :
 * hors `withTenant(organizationId, ...)`, rien ne sort et rien ne s'ecrit.
 */

/** Un element lu avec le nom de son statut, **supprime compris**. */
export type VoirieItemRow = VoirieItemModel & {statusName: string}

export type VoirieItemWriteInput = Pick<
  VoirieItemModel,
  'kind' | 'name' | 'statusId' | 'message'
>

export type CreateVoirieItemDaoInput = VoirieItemWriteInput & {
  organizationId: string
}

export type ReplaceVoiriePlanDaoInput = Pick<
  VoiriePlanModel,
  'organizationId' | 'imageKey' | 'byteSize'
>

type VoirieTxn = Parameters<
  Parameters<ReturnType<typeof getDb>['transaction']>[0]
>[0]

const selectItemWithStatus = () =>
  getDb()
    .select({
      ...getTableColumns(voirieItem),
      statusName: associationCategory.name,
    })
    .from(voirieItem)
    .innerJoin(
      associationCategory,
      eq(voirieItem.statusId, associationCategory.id)
    )

const countOfKind = async (
  tx: VoirieTxn,
  organizationId: string,
  kind: VoirieItemKindModel
): Promise<number> => {
  const [{total}] = await tx
    .select({total: count()})
    .from(voirieItem)
    .where(
      and(
        eq(voirieItem.organizationId, organizationId),
        eq(voirieItem.kind, kind)
      )
    )
  return total
}

/** Referme le trou laisse par un element qui quitte sa liste. */
const closeGap = async (
  tx: VoirieTxn,
  organizationId: string,
  kind: VoirieItemKindModel,
  leftRank: number
): Promise<void> => {
  await tx
    .update(voirieItem)
    .set({rank: sql`${voirieItem.rank} - 1`})
    .where(
      and(
        eq(voirieItem.organizationId, organizationId),
        eq(voirieItem.kind, kind),
        gt(voirieItem.rank, leftRank)
      )
    )
}

/** Les elements du tenant : chemins puis portails, chacun dans son ordre. */
export const listVoirieItemsDao = async (
  organizationId: string
): Promise<VoirieItemRow[]> =>
  selectItemWithStatus()
    .where(eq(voirieItem.organizationId, organizationId))
    .orderBy(asc(voirieItem.kind), asc(voirieItem.rank), asc(voirieItem.id))

export const getVoirieItemByIdDao = async (
  itemId: string
): Promise<VoirieItemRow | undefined> => {
  const [row] = await selectItemWithStatus().where(eq(voirieItem.id, itemId))
  return row
}

/** Ecrit l'element **a la fin** de la liste de son type. */
export const createVoirieItemAtEndTxnDao = async (
  input: CreateVoirieItemDaoInput
): Promise<VoirieItemModel> =>
  getDb().transaction(async (tx) => {
    const rank = await countOfKind(tx, input.organizationId, input.kind)
    const [row] = await tx
      .insert(voirieItem)
      .values({...input, rank})
      .returning()
    return row
  })

/**
 * Modifie un element sous verrou de sa ligne. Un changement de type le place
 * a la fin de l'autre liste et renumerote la liste quittee, dans la meme
 * transaction (ADR 082, Consequences).
 */
export const updateVoirieItemTxnDao = async (
  organizationId: string,
  itemId: string,
  input: VoirieItemWriteInput
): Promise<VoirieItemModel | undefined> =>
  getDb().transaction(async (tx) => {
    const [current] = await tx
      .select({id: voirieItem.id, kind: voirieItem.kind, rank: voirieItem.rank})
      .from(voirieItem)
      .where(
        and(
          eq(voirieItem.id, itemId),
          eq(voirieItem.organizationId, organizationId)
        )
      )
      .for('update')
    if (!current) return undefined

    const kindChanged = current.kind !== input.kind
    const rank = kindChanged
      ? await countOfKind(tx, organizationId, input.kind)
      : undefined

    const [row] = await tx
      .update(voirieItem)
      .set({
        ...input,
        ...(rank === undefined ? {} : {rank}),
        updatedAt: new Date(),
      })
      .where(eq(voirieItem.id, itemId))
      .returning()

    if (kindChanged) {
      await closeGap(tx, organizationId, current.kind, current.rank)
    }
    return row
  })

/** Supprime un element **et** renumerote sa liste, sans trou. */
export const deleteVoirieItemAndRenumberTxnDao = async (
  organizationId: string,
  itemId: string
): Promise<boolean> =>
  getDb().transaction(async (tx) => {
    const [removed] = await tx
      .delete(voirieItem)
      .where(
        and(
          eq(voirieItem.id, itemId),
          eq(voirieItem.organizationId, organizationId)
        )
      )
      .returning({kind: voirieItem.kind, rank: voirieItem.rank})
    if (!removed) return false

    await closeGap(tx, organizationId, removed.kind, removed.rank)
    return true
  })

/**
 * Ecrit l'ordre d'**une** liste en une transaction : le rang de chaque element
 * vient de sa position. Le service a verifie que l'ordre recu est exactement
 * l'ensemble des elements de ce type.
 */
export const reorderVoirieItemsTxnDao = async (
  organizationId: string,
  kind: VoirieItemKindModel,
  orderedIds: readonly string[]
): Promise<void> => {
  if (orderedIds.length === 0) return

  await getDb().transaction(async (tx) => {
    for (const [index, itemId] of orderedIds.entries()) {
      await tx
        .update(voirieItem)
        .set({rank: index, updatedAt: new Date()})
        .where(
          and(
            eq(voirieItem.id, itemId),
            eq(voirieItem.organizationId, organizationId),
            eq(voirieItem.kind, kind)
          )
        )
    }
  })
}

/** Nombre d'elements portant chaque statut : compteur d'usage (ADR 028). */
export const countVoirieItemsByStatusDao = async (
  organizationId: string
): Promise<Record<string, number>> => {
  const rows = await getDb()
    .select({statusId: voirieItem.statusId, total: count()})
    .from(voirieItem)
    .where(eq(voirieItem.organizationId, organizationId))
    .groupBy(voirieItem.statusId)
  return Object.fromEntries(rows.map((row) => [row.statusId, row.total]))
}

export const getVoiriePlanDao = async (
  organizationId: string
): Promise<VoiriePlanModel | undefined> => {
  const [row] = await getDb()
    .select()
    .from(voiriePlan)
    .where(eq(voiriePlan.organizationId, organizationId))
  return row
}

/**
 * Remplace le plan sous verrou de sa ligne. Rend l'ancienne cle, pour que le
 * service efface l'ancien fichier **apres** la transaction, et la ligne
 * ecrite.
 */
export const replaceVoiriePlanTxnDao = async (
  input: ReplaceVoiriePlanDaoInput
): Promise<{previousKey: string | null; plan: VoiriePlanModel}> =>
  getDb().transaction(async (tx) => {
    const [previous] = await tx
      .select({imageKey: voiriePlan.imageKey})
      .from(voiriePlan)
      .where(eq(voiriePlan.organizationId, input.organizationId))
      .for('update')

    const uploadedAt = new Date()
    const [plan] = await tx
      .insert(voiriePlan)
      .values({...input, uploadedAt})
      .onConflictDoUpdate({
        target: voiriePlan.organizationId,
        set: {
          imageKey: input.imageKey,
          byteSize: input.byteSize,
          uploadedAt,
        },
      })
      .returning()

    return {previousKey: previous?.imageKey ?? null, plan}
  })
