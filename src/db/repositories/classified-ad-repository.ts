import {and, count, desc, eq, getTableColumns, inArray} from 'drizzle-orm'

import {associationCategory} from '@/db/models/association-category-model'
import {classifiedAd, ClassifiedAdModel} from '@/db/models/classified-ad-model'
import {memberProfile} from '@/db/models/member-profile-model'
import {getDb} from '@/db/tenant-scope'

/**
 * Petites annonces entre membres (s35a). Sous RLS forcée : hors
 * `withTenant(organizationId, ...)`, rien ne sort et rien ne s'écrit.
 */

/** Une annonce lue avec sa catégorie, **supprimée comprise**. */
export type ClassifiedAdRow = ClassifiedAdModel & {
  categoryName: string
  categoryDeletedAt: Date | null
}

/** Une annonce lue avec, en plus, le nom de la fiche de son auteur. */
export type ClassifiedAdWithMemberRow = ClassifiedAdRow & {
  memberName: string
}

export type CreateClassifiedAdDaoInput = Pick<
  ClassifiedAdModel,
  | 'organizationId'
  | 'memberId'
  | 'categoryId'
  | 'title'
  | 'body'
  | 'contactPhone'
  | 'contactEmail'
>

export type ResubmitClassifiedAdDaoInput = Pick<
  ClassifiedAdModel,
  'id' | 'categoryId' | 'title' | 'body' | 'contactPhone' | 'contactEmail'
>

const categoryColumns = {
  categoryName: associationCategory.name,
  categoryDeletedAt: associationCategory.deletedAt,
}

const selectAdWithCategory = () =>
  getDb()
    .select({...getTableColumns(classifiedAd), ...categoryColumns})
    .from(classifiedAd)
    .innerJoin(
      associationCategory,
      eq(classifiedAd.categoryId, associationCategory.id)
    )

/** Écrit l'annonce, en attente de modération (défaut de la colonne). */
export const createClassifiedAdDao = async (
  input: CreateClassifiedAdDaoInput
): Promise<ClassifiedAdModel> => {
  const [row] = await getDb().insert(classifiedAd).values(input).returning()
  return row
}

/** Les annonces publiées du tenant, les plus récentes d'abord. */
export const listPublishedClassifiedAdsDao = async (
  organizationId: string
): Promise<ClassifiedAdRow[]> =>
  selectAdWithCategory()
    .where(
      and(
        eq(classifiedAd.organizationId, organizationId),
        eq(classifiedAd.status, 'published')
      )
    )
    .orderBy(desc(classifiedAd.publishedAt), desc(classifiedAd.id))

/** Les annonces des fiches données, tous statuts, les plus récentes d'abord. */
export const listClassifiedAdsOfProfilesDao = async (
  profileIds: readonly string[]
): Promise<ClassifiedAdRow[]> => {
  if (profileIds.length === 0) return []
  return selectAdWithCategory()
    .where(inArray(classifiedAd.memberId, [...profileIds]))
    .orderBy(desc(classifiedAd.submittedAt), desc(classifiedAd.id))
}

export const getClassifiedAdByIdDao = async (
  id: string
): Promise<ClassifiedAdWithMemberRow | undefined> => {
  const [row] = await getDb()
    .select({
      ...getTableColumns(classifiedAd),
      ...categoryColumns,
      memberName: memberProfile.name,
    })
    .from(classifiedAd)
    .innerJoin(
      associationCategory,
      eq(classifiedAd.categoryId, associationCategory.id)
    )
    .innerJoin(memberProfile, eq(classifiedAd.memberId, memberProfile.id))
    .where(eq(classifiedAd.id, id))
  return row
}

/**
 * Combien d'annonces chaque catégorie porte, supprimées comprises : le bureau
 * le lit avant de supprimer une catégorie.
 */
export const countClassifiedAdsByCategoryDao = async (
  organizationId: string
): Promise<Record<string, number>> => {
  const rows = await getDb()
    .select({categoryId: classifiedAd.categoryId, total: count()})
    .from(classifiedAd)
    .where(eq(classifiedAd.organizationId, organizationId))
    .groupBy(classifiedAd.categoryId)
  return Object.fromEntries(rows.map((row) => [row.categoryId, row.total]))
}

/**
 * Correction par l'auteur : seule une annonce **rejetée** repasse en attente
 * (D17). La condition de statut est portée par l'écriture : rien ne sort si
 * l'annonce a changé d'état entre la lecture et l'écriture.
 */
export const resubmitClassifiedAdDao = async (
  input: ResubmitClassifiedAdDaoInput
): Promise<ClassifiedAdModel | undefined> => {
  const now = new Date()
  const [row] = await getDb()
    .update(classifiedAd)
    .set({
      categoryId: input.categoryId,
      title: input.title,
      body: input.body,
      contactPhone: input.contactPhone,
      contactEmail: input.contactEmail,
      status: 'pending',
      resubmittedAt: now,
      updatedAt: now,
    })
    .where(
      and(eq(classifiedAd.id, input.id), eq(classifiedAd.status, 'rejected'))
    )
    .returning()
  return row
}

/** Suppression physique, depuis tout statut (D17). */
export const deleteClassifiedAdDao = async (id: string): Promise<boolean> => {
  const rows = await getDb()
    .delete(classifiedAd)
    .where(eq(classifiedAd.id, id))
    .returning({id: classifiedAd.id})
  return rows.length > 0
}
