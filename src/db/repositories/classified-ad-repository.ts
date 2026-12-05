import {and, asc, count, desc, eq, getTableColumns, inArray} from 'drizzle-orm'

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

/**
 * Une décision du bureau sur une annonce en attente (s35b, D17). Aucune
 * identité du décideur : la ligne n'en porte pas (D6).
 */
export type DecideClassifiedAdDaoInput =
  | {id: string; kind: 'accept'}
  | ({id: string; kind: 'accept_edited'} & Pick<
      ClassifiedAdModel,
      'categoryId' | 'title' | 'body' | 'contactPhone' | 'contactEmail'
    >)
  | {id: string; kind: 'reject'; reason: string}

export type ClassifiedAdPageRows = {
  rows: ClassifiedAdWithMemberRow[]
  total: number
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

const selectAdWithCategoryAndMember = () =>
  getDb()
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

export const getClassifiedAdByIdDao = async (
  id: string
): Promise<ClassifiedAdWithMemberRow | undefined> => {
  const [row] = await selectAdWithCategoryAndMember().where(
    eq(classifiedAd.id, id)
  )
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

/**
 * La file « À modérer » du bureau (s35b) : les annonces en attente du tenant,
 * la plus ancienne d'abord, avec le nom de la fiche de leur auteur.
 */
export const listPendingClassifiedAdsDao = async (
  organizationId: string
): Promise<ClassifiedAdWithMemberRow[]> =>
  selectAdWithCategoryAndMember()
    .where(
      and(
        eq(classifiedAd.organizationId, organizationId),
        eq(classifiedAd.status, 'pending')
      )
    )
    .orderBy(asc(classifiedAd.submittedAt), asc(classifiedAd.id))

/**
 * Une page des annonces publiées, vue par le bureau (s35b) : la plus récente
 * d'abord, avec le nom de la fiche, et leur total.
 */
export const getPublishedClassifiedAdsPageDao = async (
  organizationId: string,
  page: number,
  pageSize: number
): Promise<ClassifiedAdPageRows> => {
  const where = and(
    eq(classifiedAd.organizationId, organizationId),
    eq(classifiedAd.status, 'published')
  )
  const [rows, [{total}]] = await Promise.all([
    selectAdWithCategoryAndMember()
      .where(where)
      .orderBy(desc(classifiedAd.publishedAt), desc(classifiedAd.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    getDb().select({total: count()}).from(classifiedAd).where(where),
  ])
  return {rows, total}
}

const decisionValuesOf = (input: DecideClassifiedAdDaoInput, now: Date) => {
  switch (input.kind) {
    case 'accept':
      return {status: 'published' as const, publishedAt: now}
    case 'accept_edited':
      return {
        status: 'published' as const,
        publishedAt: now,
        editedByBoard: true,
        categoryId: input.categoryId,
        title: input.title,
        body: input.body,
        contactPhone: input.contactPhone,
        contactEmail: input.contactEmail,
      }
    case 'reject':
      return {
        status: 'rejected' as const,
        rejectionReason: input.reason,
        rejectedAt: now,
      }
  }
}

/**
 * Décision du bureau (s35b, D17) : seule une annonce **en attente** est
 * décidée, la condition est portée par l'écriture. Rien ne sort si elle a été
 * décidée ou supprimée entre-temps. Accepter ne remet pas à zéro le dernier
 * rejet : l'historique reste lisible.
 */
export const decideClassifiedAdDao = async (
  input: DecideClassifiedAdDaoInput
): Promise<ClassifiedAdModel | undefined> => {
  const now = new Date()
  const [row] = await getDb()
    .update(classifiedAd)
    .set({...decisionValuesOf(input, now), updatedAt: now})
    .where(
      and(eq(classifiedAd.id, input.id), eq(classifiedAd.status, 'pending'))
    )
    .returning()
  return row
}
