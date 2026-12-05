import 'server-only'

import {listActiveCategoriesDao} from '@/db/repositories/association-category-repository'
import {
  ClassifiedAdRow,
  createClassifiedAdDao,
  deleteClassifiedAdDao,
  getClassifiedAdByIdDao,
  listClassifiedAdsOfProfilesDao,
  listPublishedClassifiedAdsDao,
  resubmitClassifiedAdDao,
} from '@/db/repositories/classified-ad-repository'
import {withTenant} from '@/db/tenant-scope'

import {getAuthUser} from './authentication/auth-service'
import {canPerformAction} from './authorization/action-registry-authorization'
import {AuthorizationError} from './errors/authorization-error'
import {NotFoundError} from './errors/not-found-error'
import {
  ValidationError,
  ValidationParsedZodError,
} from './errors/validation-error'
import {getMyAccessibleProfiles} from './member-profile-access-service'
import {
  canDeleteClassifiedAd,
  groupPublishedClassifiedAds,
  nextClassifiedAdStatus,
} from './rules/classified-ad-rules'
import {ActionIdConst} from './types/domain/action-registry-types'
import {
  CategoryDomainConst,
  PublicCategoryDTO,
} from './types/domain/association-category-types'
import {
  ClassifiedAdCategoryGroupDTO,
  ClassifiedAdStatus,
  MyClassifiedAdDTO,
  ResubmitMyClassifiedAdInput,
  SubmitMyClassifiedAdInput,
} from './types/domain/classified-ad-types'
import {
  classifiedAdOrganizationIdSchema,
  deleteMyClassifiedAdServiceSchema,
  resubmitMyClassifiedAdServiceSchema,
  submitMyClassifiedAdServiceSchema,
} from './validation/classified-ad-validation'

/**
 * Petites annonces côté membre (s35a). Lire et soumettre suivent la
 * **possession d'une fiche accessible** (hors `closed`, s57), résolue par la
 * session et le domaine appelé (ADR 049) : aucune action du registre, aucun
 * `memberId` lu de l'entrée (D10, D11). Tout passe sous `withTenant`.
 *
 * Le module `annonces` n'est pas vérifié ici : chaque page et Server Action
 * qui appelle ce service est gardée par `requireEnabledModuleDal` (ADR 081).
 */

const SESSION_REQUIRED = 'Connectez-vous pour lire les petites annonces'
const PROFILE_REQUIRED =
  "Les petites annonces sont réservées aux membres de l'association"
const AD_NOT_FOUND = 'Annonce introuvable'
const CATEGORY_NOT_OFFERED =
  "La catégorie choisie n'est pas proposée par l'association"

const requireSessionUser = async () => {
  const authUser = await getAuthUser()
  if (!authUser) throw new AuthorizationError(SESSION_REQUIRED)
  return authUser
}

const parseOrganizationId = (organizationId: string): string => {
  const parsed = classifiedAdOrganizationIdSchema.safeParse(organizationId)
  if (!parsed.success) throw new ValidationParsedZodError(parsed.error)
  return parsed.data
}

/** Les fiches accessibles du compte connecté, sous le tenant. */
const readMyProfileIds = async (
  organizationId: string,
  userId: string
): Promise<string[]> =>
  (await getMyAccessibleProfiles(organizationId, userId)).map(
    (profile) => profile.id
  )

const toMyClassifiedAdDto = (row: ClassifiedAdRow): MyClassifiedAdDTO => ({
  id: row.id,
  categoryId: row.categoryId,
  categoryName: row.categoryName,
  categoryDeleted: row.categoryDeletedAt !== null,
  title: row.title,
  body: row.body,
  contactPhone: row.contactPhone,
  contactEmail: row.contactEmail,
  status: row.status,
  rejectionReason: row.rejectionReason,
  rejectedAt: row.rejectedAt,
  editedByBoard: row.editedByBoard,
  submittedAt: row.submittedAt,
  publishedAt: row.publishedAt,
})

/**
 * La catégorie choisie, **active et du domaine `classified_ad`**, lue sous le
 * tenant : supprimée ou d'une autre association, elle n'y est pas visible.
 */
const requireOfferedCategory = async (
  organizationId: string,
  categoryId: string
): Promise<void> => {
  const offered = await listActiveCategoriesDao(
    organizationId,
    CategoryDomainConst.CLASSIFIED_AD
  )
  if (!offered.some((category) => category.id === categoryId)) {
    throw new ValidationError(CATEGORY_NOT_OFFERED)
  }
}

/**
 * Une annonce d'une fiche accessible du compte, dans le statut attendu ; sinon
 * `NotFoundError` (rien ne dit si elle existe ailleurs).
 */
const requireMyAd = async (
  adId: string,
  profileIds: readonly string[],
  isAllowed: (status: ClassifiedAdStatus) => boolean
) => {
  const ad = await getClassifiedAdByIdDao(adId)
  if (!ad || !profileIds.includes(ad.memberId) || !isAllowed(ad.status)) {
    throw new NotFoundError(AD_NOT_FOUND)
  }
  return ad
}

/**
 * La page des annonces : les publiées du tenant, groupées par catégorie
 * (critère 3 de s35). Réservée à un compte qui a au moins une fiche
 * accessible.
 */
export const listPublishedClassifiedAdsService = async (
  organizationId: string
): Promise<ClassifiedAdCategoryGroupDTO[]> => {
  const orgId = parseOrganizationId(organizationId)
  const authUser = await requireSessionUser()

  return withTenant(orgId, async () => {
    const profileIds = await readMyProfileIds(orgId, authUser.id)
    if (profileIds.length === 0) throw new AuthorizationError(PROFILE_REQUIRED)

    const rows = await listPublishedClassifiedAdsDao(orgId)
    return groupPublishedClassifiedAds(
      rows.flatMap((row) =>
        row.publishedAt ? [{...row, publishedAt: row.publishedAt}] : []
      )
    )
  })
}

/**
 * « Mes annonces » : celles de **toutes** les fiches accessibles du compte,
 * tous statuts (D11). `undefined` pour un compte sans fiche.
 */
export const listMyClassifiedAdsService = async (
  organizationId: string
): Promise<MyClassifiedAdDTO[] | undefined> => {
  const orgId = parseOrganizationId(organizationId)
  const authUser = await requireSessionUser()

  return withTenant(orgId, async () => {
    const profileIds = await readMyProfileIds(orgId, authUser.id)
    if (profileIds.length === 0) return undefined

    const rows = await listClassifiedAdsOfProfilesDao(profileIds)
    return rows.map((row) => toMyClassifiedAdDto(row))
  })
}

/**
 * Les catégories offertes au formulaire : actives, du domaine
 * `classified_ad`, identifiant et nom. `undefined` pour un compte sans fiche.
 */
export const listMyClassifiedAdCategoriesService = async (
  organizationId: string
): Promise<PublicCategoryDTO[] | undefined> => {
  const orgId = parseOrganizationId(organizationId)
  const authUser = await requireSessionUser()

  return withTenant(orgId, async () => {
    const profileIds = await readMyProfileIds(orgId, authUser.id)
    if (profileIds.length === 0) return undefined

    const rows = await listActiveCategoriesDao(
      orgId,
      CategoryDomainConst.CLASSIFIED_AD
    )
    return rows.map((row) => ({id: row.id, name: row.name}))
  })
}

/**
 * Un membre soumet une annonce (critère 1) : au nom de la première fiche
 * accessible (patron s22/s23), dans une catégorie active ; elle est écrite en
 * attente de modération.
 */
export const submitMyClassifiedAdService = async (
  input: SubmitMyClassifiedAdInput
): Promise<{id: string}> => {
  const parsed = submitMyClassifiedAdServiceSchema.safeParse(input)
  if (!parsed.success) throw new ValidationParsedZodError(parsed.error)

  const authUser = await requireSessionUser()
  const {organizationId, categoryId, title, body, contactPhone, contactEmail} =
    parsed.data

  return withTenant(organizationId, async () => {
    const [profileId] = await readMyProfileIds(organizationId, authUser.id)
    if (!profileId) throw new AuthorizationError(PROFILE_REQUIRED)

    await requireOfferedCategory(organizationId, categoryId)
    const ad = await createClassifiedAdDao({
      organizationId,
      memberId: profileId,
      categoryId,
      title,
      body,
      contactPhone,
      contactEmail,
    })
    return {id: ad.id}
  })
}

/**
 * L'auteur corrige une annonce **rejetée** d'une de ses fiches et la renvoie :
 * elle repasse en attente (D2, D17). Toute autre annonce : `NotFoundError`.
 */
export const resubmitMyClassifiedAdService = async (
  input: ResubmitMyClassifiedAdInput
): Promise<void> => {
  const parsed = resubmitMyClassifiedAdServiceSchema.safeParse(input)
  if (!parsed.success) throw new ValidationParsedZodError(parsed.error)

  const authUser = await requireSessionUser()
  const {organizationId, adId, categoryId, title, body} = parsed.data

  await withTenant(organizationId, async () => {
    const profileIds = await readMyProfileIds(organizationId, authUser.id)
    await requireMyAd(
      adId,
      profileIds,
      (status) => nextClassifiedAdStatus(status, {kind: 'resubmit'}) !== null
    )
    await requireOfferedCategory(organizationId, categoryId)

    const updated = await resubmitClassifiedAdDao({
      id: adId,
      categoryId,
      title,
      body,
      contactPhone: parsed.data.contactPhone,
      contactEmail: parsed.data.contactEmail,
    })
    if (!updated) throw new NotFoundError(AD_NOT_FOUND)
  })
}

/**
 * L'auteur supprime une annonce d'une de ses fiches, quel que soit son statut
 * (critère 3) : suppression physique, aucune trace.
 */
export const deleteMyClassifiedAdService = async (
  organizationId: string,
  adId: string
): Promise<void> => {
  const parsed = deleteMyClassifiedAdServiceSchema.safeParse({
    organizationId,
    adId,
  })
  if (!parsed.success) throw new ValidationParsedZodError(parsed.error)

  const authUser = await requireSessionUser()
  const {organizationId: orgId} = parsed.data

  await withTenant(orgId, async () => {
    const profileIds = await readMyProfileIds(orgId, authUser.id)
    await requireMyAd(parsed.data.adId, profileIds, canDeleteClassifiedAd)

    const deleted = await deleteClassifiedAdDao(parsed.data.adId)
    if (!deleted) throw new NotFoundError(AD_NOT_FOUND)
  })
}

/**
 * Le compte connecté gère-t-il les petites annonces de l'association
 * (`annonce.manage`) ? Lu par les écrans du back-office pour rendre un refus
 * plutôt qu'une erreur (s59). Un identifiant invalide : non.
 */
export const canManageClassifiedAdsService = async (
  organizationId: string
): Promise<boolean> => {
  const parsed = classifiedAdOrganizationIdSchema.safeParse(organizationId)
  if (!parsed.success) return false

  const authUser = await getAuthUser()
  return canPerformAction(
    authUser,
    parsed.data,
    ActionIdConst.CLASSIFIED_AD_MANAGE
  )
}
