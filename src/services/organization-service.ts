import {getMemberProfilesByUserIdDao} from '@/db/repositories/member-profile-repository'
import {insertMemberRoleEventDao} from '@/db/repositories/member-role-event-repository'
import {
  countCapableMembersDao,
  createOrganizationDao,
  createOrganizationMemberDao,
  deleteInvitationByIdDao,
  deleteOrganizationDao,
  deleteUserInvitationsDao,
  deleteUserOrganizationDao,
  getAllOrganizationsWithPaginationDao,
  getInvitationMembersDao,
  getMembersDao,
  getOrganizationByIdDao,
  getOrganizationBySlugDao,
  getOrganizationMembersDao,
  getOrganizationsByUserIdDao,
  getOrganizationsDao,
  getUserInvitationsDao,
  getUserOrganizationDao,
  getUserRoleInOrganizationDao,
  lockOrganizationRolesDao,
  searchOrganizationsWithMemberEmailsDao,
  updateOrganizationDao,
} from '@/db/repositories/organization-repository'
import {
  getActingContext,
  getAuthUser,
} from '@/services/authentication/auth-service'

import {
  canCreateOrganization,
  canDeleteInvitation,
  canDeleteOrganization,
  canInviteToOrganization,
  canReadOrganization,
  canReadOrganizationMember,
  canRemoveFromOrganization,
  canSearchOrganizationsForAdmin,
  canUpdateOrganization,
  canUpdateOrganizationLimitOverrides,
} from './authorization/organization-authorization'
import {AuthorizationError} from './errors/authorization-error'
import {
  ValidationError,
  ValidationParsedZodError,
} from './errors/validation-error'
import {
  capableRolesOfAccount,
  decideMemberRemoval,
} from './rules/member-role-rules'
import {orderMyProfiles} from './rules/my-profiles-order-rules'
import {Pagination} from './types/common-type'
import {RoleConst, UserOrganizationRoleConst} from './types/domain/auth-types'
import {effectiveAuthor, TraceAuthor} from './types/domain/impersonation-types'
import {
  CreateMember,
  CreateOrganization,
  InvitationWithUser,
  MemberOrInvitationDTO,
  OrganizationRole,
  OrganizationSearchResult,
  UpdateOrganization,
} from './types/domain/organization-types'
import {uuidSchema} from './validation/common-validation'
import {
  createOrganizationServiceSchema,
  createUserOrganizationServiceSchema,
  organizationUuidSchema,
  updateOrganizationServiceSchema,
  userUuidSchema,
} from './validation/organization-validation'

// ===== CRUD ORGANIZATIONS =====

export const createOrganizationService = async (
  organizationParams: CreateOrganization
) => {
  const granted = await canCreateOrganization()
  if (!granted) {
    throw new AuthorizationError()
  }

  const parsed = createOrganizationServiceSchema.safeParse(organizationParams)
  if (!parsed.success) {
    throw new ValidationParsedZodError(parsed.error)
  }
  const organizationParamsSanitized = parsed.data

  // Créer l'organisation
  const organization = await createOrganizationDao(organizationParamsSanitized)

  // Ajouter le créateur comme OWNER
  const authUser = await getAuthUser()
  if (authUser?.id) {
    await createOrganizationMemberDao({
      userId: authUser.id,
      organizationId: organization.id,
      role: UserOrganizationRoleConst.OWNER,
      createdAt: new Date(),
    })
  }

  return organization
}

export const getOrganizationByIdService = async (id: string) => {
  const parsed = organizationUuidSchema.safeParse(id)
  if (!parsed.success) {
    throw new ValidationError(parsed.error.message)
  }
  const parsedUuid = parsed.data

  const granted = await canReadOrganization(parsedUuid)
  if (!granted) {
    throw new AuthorizationError()
  }

  return await getOrganizationByIdDao(parsedUuid)
}

export const getOrganizationBySlugService = async (slug: string) => {
  const parsed = createOrganizationServiceSchema
    .pick({slug: true})
    .safeParse({slug})
  if (!parsed.success) {
    throw new ValidationError(parsed.error.message)
  }
  const slugSanitized = parsed.data.slug

  const organization = await getOrganizationBySlugDao(slugSanitized)
  if (!organization) {
    return
  }

  const granted = await canReadOrganization(organization.id)
  if (!granted) {
    throw new AuthorizationError()
  }

  return organization
}

export const updateOrganizationService = async (
  organizationParams: UpdateOrganization
) => {
  const resourceId = organizationParams.id
  const granted = await canUpdateOrganization(resourceId)
  if (!granted) {
    throw new AuthorizationError()
  }

  if (organizationParams.limitOverrides !== undefined) {
    const canUpdateLimits = await canUpdateOrganizationLimitOverrides()
    if (!canUpdateLimits) {
      throw new AuthorizationError('Only admins can update limit overrides')
    }
  }

  organizationParams.updatedAt = new Date()
  const parsed = updateOrganizationServiceSchema.safeParse(organizationParams)
  if (!parsed.success) {
    throw new ValidationError(parsed.error.message)
  }

  const organizationParamsSanitized = parsed.data
  await updateOrganizationDao(organizationParamsSanitized)
}

export const deleteOrganizationService = async (id: string) => {
  const parsed = organizationUuidSchema.safeParse(id)
  if (!parsed.success) {
    throw new ValidationError(parsed.error.message)
  }
  const parsedUuid = parsed.data

  const granted = await canDeleteOrganization(parsedUuid)
  if (!granted) {
    throw new AuthorizationError()
  }

  await deleteOrganizationDao(parsedUuid)
}

export const getOrganizationsService = async (pagination: Pagination) => {
  return await getOrganizationsDao(pagination)
}

export const getAllOrganizationsWithPaginationService = async (
  pagination: Pagination,
  search?: string
) => {
  // Pour l'administration, on utilise directement le DAO avec recherche
  // TODO: Ajouter une vérification d'autorisation admin si nécessaire
  return await getAllOrganizationsWithPaginationDao(pagination, search)
}

// ===== USER ORGANIZATIONS MANAGEMENT =====

export const getUserOrganizationsService = async (userId?: string) => {
  const authUser = await getAuthUser()
  const targetUserId = userId || authUser?.id

  if (!targetUserId) {
    throw new AuthorizationError()
  }

  const parsed = userUuidSchema.safeParse(targetUserId)
  if (!parsed.success) {
    throw new ValidationError(parsed.error.message)
  }
  const parsedUuid = parsed.data

  return await getMembersDao(parsedUuid)
}

export const getOrganizationsByUserIdService = async (userId?: string) => {
  const authUser = await getAuthUser()
  const targetUserId = userId || authUser?.id

  if (!targetUserId) {
    throw new AuthorizationError()
  }

  const parsed = userUuidSchema.safeParse(targetUserId)
  if (!parsed.success) {
    throw new ValidationError(parsed.error.message)
  }
  const parsedUuid = parsed.data

  return await getOrganizationsByUserIdDao(parsedUuid)
}

export const getOrganizationMembersService = async (organizationId: string) => {
  const parsed = organizationUuidSchema.safeParse(organizationId)
  if (!parsed.success) {
    throw new ValidationError(parsed.error.message)
  }
  const parsedUuid = parsed.data

  const granted = await canReadOrganizationMember(parsedUuid)
  if (!granted) {
    throw new AuthorizationError()
  }

  return await getOrganizationMembersDao(parsedUuid)
}

export const createOrganizationMemberService = async (
  userOrganizationParams: CreateMember
) => {
  const parsed = createUserOrganizationServiceSchema.safeParse(
    userOrganizationParams
  )
  if (!parsed.success) {
    throw new ValidationParsedZodError(parsed.error)
  }
  const params = parsed.data
  if (params.role !== UserOrganizationRoleConst.MEMBER) {
    throw new ValidationError(MEMBER_ROLE_ONLY_MESSAGE)
  }

  const granted = await canInviteToOrganization(params.organizationId)
  if (!granted) {
    throw new AuthorizationError()
  }

  // Vérifier si l'utilisateur n'est pas déjà membre
  const existingMembership = await getUserOrganizationDao(
    params.userId,
    params.organizationId
  )
  if (existingMembership) {
    throw new ValidationError(
      "L'utilisateur est déjà membre de cette organisation"
    )
  }

  return await createOrganizationMemberDao(params)
}

export const removeUserFromOrganizationService = async (
  userId: string,
  organizationId: string
) => {
  const userParsed = userUuidSchema.safeParse(userId)
  const orgParsed = organizationUuidSchema.safeParse(organizationId)

  if (!userParsed.success) {
    throw new ValidationError(userParsed.error.message)
  }
  if (!orgParsed.success) {
    throw new ValidationError(orgParsed.error.message)
  }

  const userIdSanitized = userParsed.data
  const organizationIdSanitized = orgParsed.data

  const granted = await canRemoveFromOrganization(
    organizationIdSanitized,
    userIdSanitized
  )
  if (!granted) {
    throw new AuthorizationError()
  }
  const author = await removalTraceAuthorOf()
  const capableRoles = capableRolesOfAccount(
    (await getAuthUser())?.actionOverrides,
    organizationIdSanitized
  )

  await withTenant(organizationIdSanitized, async () => {
    await lockOrganizationRolesDao(organizationIdSanitized)
    const membership = await getUserOrganizationDao(
      userIdSanitized,
      organizationIdSanitized
    )
    if (!membership) return

    // Empêcher la suppression du OWNER
    if (membership.role === UserOrganizationRoleConst.OWNER) {
      throw new AuthorizationError(
        "Le propriétaire (OWNER) ne peut pas se retirer lui-même de l'organisation."
      )
    }
    const targetAccount = await getUserByIdDao(userIdSanitized)
    const decision = decideMemberRemoval({
      targetRole: membership.role,
      capableCount: await countCapableMembersDao(
        organizationIdSanitized,
        capableRoles
      ),
      targetIsSuperAdmin: targetAccount?.role === RoleConst.SUPER_ADMIN,
      capableRoles,
    })
    if (decision.kind === 'refuse') {
      throw new ValidationError(LAST_CAPABLE_REMOVAL_MESSAGE)
    }

    await deleteUserOrganizationDao(userIdSanitized, organizationIdSanitized)
    await traceMemberRemoval(organizationIdSanitized, membership, author)
  })
}

export const getUserRoleInOrganizationService = async (
  userId: string,
  organizationId: string
) => {
  const userParsed = userUuidSchema.safeParse(userId)
  const orgParsed = organizationUuidSchema.safeParse(organizationId)

  if (!userParsed.success) {
    throw new ValidationError(userParsed.error.message)
  }
  if (!orgParsed.success) {
    throw new ValidationError(orgParsed.error.message)
  }

  const userIdSanitized = userParsed.data
  const organizationIdSanitized = orgParsed.data

  const granted = await canReadOrganization(organizationIdSanitized)
  if (!granted) {
    throw new AuthorizationError()
  }

  return await getUserRoleInOrganizationDao(
    userIdSanitized,
    organizationIdSanitized
  )
}

export const getInvitationMembersService = async (
  organizationId: string
): Promise<InvitationWithUser[]> => {
  const parsed = organizationUuidSchema.safeParse(organizationId)
  if (!parsed.success) {
    throw new ValidationError(parsed.error.message)
  }
  const organizationIdSanitized = parsed.data

  const granted = await canReadOrganizationMember(organizationIdSanitized)
  if (!granted) {
    throw new AuthorizationError()
  }

  return await getInvitationMembersDao(organizationIdSanitized)
}

export async function getMembersAndInvitationsService(
  organizationId: string
): Promise<MemberOrInvitationDTO[]> {
  const [members, invitations] = await Promise.all([
    getOrganizationMembersService(organizationId),
    getInvitationMembersService(organizationId),
  ])

  const memberDTOs = members.map((m) => {
    if (!m.user) {
      throw new Error('User data missing from organization member')
    }
    return {
      memberId: m.id,
      userId: m.user.id,
      invitationId: null,
      organizationId: m.organizationId,
      name: m.user.name,
      email: m.user.email,
      image: m.user.image ?? null,
      role: m.role,
      joinedAt: m.createdAt,
      status: 'member' as const,
      hasAccount: true,
      isSuperAdmin: m.user.role === RoleConst.SUPER_ADMIN,
    }
  })

  const invitationDTOs = invitations.map((i) => ({
    memberId: null,
    userId: i.user?.id ?? '',
    invitationId: i.id,
    organizationId: i.organizationId,
    name: i.user?.name ?? null,
    email: i.email,
    image: i.user?.image ?? null,
    role: i.role,
    joinedAt: i.expiresAt,
    status: 'invited' as const,
    hasAccount: false,
    isSuperAdmin: false,
  }))

  return [...memberDTOs, ...invitationDTOs]
}

export const getUserInvitationsService = async (): Promise<
  InvitationWithUser[]
> => {
  const authUser = await getAuthUser()
  if (!authUser?.email) {
    throw new AuthorizationError()
  }

  const invitations = await getUserInvitationsDao(authUser.email)

  // Transformer pour correspondre au type InvitationWithUser
  return invitations.map((invitation) => ({
    ...invitation,
    user: authUser, // L'utilisateur connecté est celui qui a reçu l'invitation
  }))
}

export const deleteUserInvitationsService = async (userId: string) => {
  const parsed = userUuidSchema.safeParse(userId)
  if (!parsed.success) {
    throw new ValidationError(parsed.error.message)
  }
  const userIdSanitized = parsed.data

  await deleteUserInvitationsDao(userIdSanitized)
}

export const deleteInvitationByIdService = async (invitationId: string) => {
  const granted = await canDeleteInvitation()
  if (!granted) {
    throw new AuthorizationError()
  }

  const parsed = uuidSchema.safeParse(invitationId)
  if (!parsed.success) {
    throw new ValidationError(parsed.error.message)
  }
  const invitationIdSanitized = parsed.data

  await deleteInvitationByIdDao(invitationIdSanitized)
}

// ========================================
// USAGE FUNCTIONS
// ========================================

import {
  AdminUsageStats,
  getAdminUsageStatsDao,
  PlanLimits,
} from '@/db/repositories/subscription-repository'

import {canManageUsers} from './authorization/user-authorization'

export interface AdminUserOrganizationWithUsage {
  id: string
  name: string
  slug: string | null
  logo: string | null
  role: string
  usage: AdminUsageStats
}

export const getOrganizationUsageService = async (
  organizationId: string
): Promise<AdminUsageStats> => {
  const parsed = organizationUuidSchema.safeParse(organizationId)
  if (!parsed.success) {
    throw new ValidationError(parsed.error.message)
  }
  const parsedUuid = parsed.data

  const granted = await canReadOrganization(parsedUuid)
  if (!granted) {
    throw new AuthorizationError()
  }

  return await getAdminUsageStatsDao(parsedUuid)
}

export const getUserOrganizationsWithUsageService = async (): Promise<
  AdminUserOrganizationWithUsage[]
> => {
  const authUser = await getAuthUser()
  if (!authUser?.id) {
    throw new AuthorizationError()
  }

  const organizations = await getOrganizationsByUserIdDao(authUser.id)

  const orgsWithUsage = await Promise.all(
    organizations.map(async (org) => {
      const usage = await getAdminUsageStatsDao(org.id)
      return {
        id: org.id,
        name: org.name,
        slug: org.slug,
        logo: org.logo,
        role: org.role,
        usage,
      }
    })
  )

  return orgsWithUsage
}

export const getAdminUserOrganizationsWithUsageService = async (
  userId: string
): Promise<AdminUserOrganizationWithUsage[]> => {
  const canManage = await canManageUsers()
  if (!canManage) {
    throw new AuthorizationError()
  }

  const parsed = userUuidSchema.safeParse(userId)
  if (!parsed.success) {
    throw new ValidationError(parsed.error.message)
  }
  const userIdSanitized = parsed.data

  const organizations = await getOrganizationsByUserIdDao(userIdSanitized)

  const orgsWithUsage = await Promise.all(
    organizations.map(async (org) => {
      const usage = await getAdminUsageStatsDao(org.id)
      return {
        id: org.id,
        name: org.name,
        slug: org.slug,
        logo: org.logo,
        role: org.role,
        usage,
      }
    })
  )

  return orgsWithUsage
}

export type {AdminUsageStats, PlanLimits}

/**
 * Search organizations by name or member email (admin only)
 * Returns organizations with their member emails for display
 */
export const searchOrganizationsForAdminService = async (
  searchTerm: string
): Promise<OrganizationSearchResult[]> => {
  if (!searchTerm || searchTerm.trim().length < 2) {
    return []
  }

  const canSearch = await canSearchOrganizationsForAdmin()
  if (!canSearch) {
    return []
  }

  return await searchOrganizationsWithMemberEmailsDao(searchTerm.trim(), 10)
}

// ========================================
// PROVISIONING (s01)
// ========================================

import {getTranslations} from 'next-intl/server'

import {createStartingCategoriesIfNoneTxnDao} from '@/db/repositories/association-category-repository'
import {
  getOrganizationByDomainDao,
  updateOrganizationModulesDao,
} from '@/db/repositories/organization-repository'
import {upsertOrganizationSettingsDao} from '@/db/repositories/organization-setting-repository'
import {
  createUserDao,
  getUserByEmailDao,
  getUserByIdDao,
  hasSuperAdminDao,
  updateUserSafeByUidDao,
} from '@/db/repositories/user-repository'
import {withRlsBypass, withTenant} from '@/db/tenant-scope'
import {PRODUCT_LOCALE} from '@/lib/helper/locale-helper'
import {isModuleEnabled} from '@/lib/helper/tenant-helper'

import {canProvisionOrganization} from './authorization/organization-authorization'
import {
  CategoryDomain,
  CategoryDomainConst,
} from './types/domain/association-category-types'
import {CONTACT_EMAIL_SETTING_KEY} from './types/domain/association-settings-types'
import {
  Organization,
  OrganizationModule,
} from './types/domain/organization-types'
import {
  organizationDomainSchema,
  provisionOrganizationServiceSchema,
  updateOrganizationModulesServiceSchema,
} from './validation/organization-validation'

export type ProvisionOrganization = {
  name: string
  slug: string
  domain: string
  adminEmail: string
  /** Adresse de contact de l'association : obligatoire (s02, critere 5). */
  contactEmail: string
  enabledModules: OrganizationModule[]
}

export type ProvisionedOrganization = {
  organization: Organization
  adminUserId: string
  /** Vrai quand s01 a du creer le compte ; faux quand il existait deja. */
  adminAccountCreated: boolean
}

/**
 * Resout l'association servie par un domaine (ADR 003).
 *
 * **Sans controle d'autorisation, et c'est deliberé** : cette lecture repond a
 * « quel site sert ce domaine », question posee a chaque requete **avant**
 * toute session — c'est elle qui determine le tenant. Le nom et l'identifiant
 * d'une association sont publics par construction, puisque son site l'est.
 */
export const getOrganizationByDomainService = async (
  domain: string
): Promise<Organization | undefined> => {
  const parsed = organizationDomainSchema.safeParse(domain)
  if (!parsed.success) {
    return undefined
  }

  return await getOrganizationByDomainDao(parsed.data)
}

/**
 * Provisionne une association : le tenant, ses modules, son administrateur
 * initial designe **par email**, et son adresse de contact (s02).
 *
 * Modele canonique de la couche service (`docs/architecture.md`) : l'ordre est
 * `safeParse` -> `can*` -> repository. Les fonctions plus anciennes de ce
 * fichier font l'inverse ; ne pas les recopier.
 *
 * s01 **n'envoie aucun email** : le lien de connexion appartient a s03, seule
 * story a connaitre l'adaptateur Brevo. Un second chemin d'envoi ici devrait
 * etre remplace par s03.
 */
export const provisionOrganizationService = async (
  params: ProvisionOrganization
): Promise<ProvisionedOrganization> => {
  const parsed = provisionOrganizationServiceSchema.safeParse(params)
  if (!parsed.success) {
    throw new ValidationParsedZodError(parsed.error)
  }

  const granted = await canProvisionOrganization()
  if (!granted) {
    throw new AuthorizationError(
      'Seul le SuperAdmin Zourite Studio peut provisionner une association'
    )
  }

  const {name, slug, domain, adminEmail, contactEmail, enabledModules} =
    parsed.data

  const occupant = await getOrganizationByDomainDao(domain)
  if (occupant) {
    throw new ValidationError(
      `Ce domaine sert déjà l'association « ${occupant.name} ». Un domaine ne peut servir qu'une association.`
    )
  }

  const organization = await createOrganizationDao({
    name,
    slug,
    domain,
    enabledModules,
  })

  const existingAdmin = await getUserByEmailDao(adminEmail)
  const admin =
    existingAdmin ??
    (await createUserDao({
      email: adminEmail,
      // Le nom est obligatoire en base et s01 ne le demande pas : l'adresse en
      // tient lieu jusqu'a ce que l'administrateur complete son profil.
      name: adminEmail,
    }))

  await createOrganizationMemberDao({
    userId: admin.id,
    organizationId: organization.id,
    role: UserOrganizationRoleConst.OWNER,
    createdAt: new Date(),
  })

  // Parametre obligatoire sans defaut neutre (ADR 016) : saisi a la creation,
  // ecrit sous le scope du nouveau tenant.
  await withTenant(organization.id, () =>
    upsertOrganizationSettingsDao([
      {
        organizationId: organization.id,
        key: CONTACT_EMAIL_SETTING_KEY,
        value: contactEmail,
      },
    ])
  )

  return {
    organization,
    adminUserId: admin.id,
    adminAccountCreated: !existingAdmin,
  }
}

/**
 * Active ou desactive les modules d'une association (ADR 010). Les cles sont
 * validees contre l'enumere : une cle inconnue est refusee, jamais persistee.
 */
export const updateOrganizationModulesService = async (
  organizationId: string,
  enabledModules: OrganizationModule[]
): Promise<void> => {
  const parsed = updateOrganizationModulesServiceSchema.safeParse({
    organizationId,
    enabledModules,
  })
  if (!parsed.success) {
    throw new ValidationParsedZodError(parsed.error)
  }

  const granted = await canProvisionOrganization()
  if (!granted) {
    throw new AuthorizationError(
      'Seul le SuperAdmin Zourite Studio peut activer un module'
    )
  }

  await updateOrganizationModulesDao(
    parsed.data.organizationId,
    parsed.data.enabledModules
  )
  await createModuleStartingDataIfNone(
    parsed.data.organizationId,
    parsed.data.enabledModules
  )
}

/**
 * Donnees de depart des modules qui en declarent (ADR 081 §2) : le domaine de
 * categories qu'elles peuplent, et le namespace de `messages/fr.json` qui en
 * porte les noms (ADR 008, ADR 010).
 */
const MODULE_STARTING_CATEGORIES: Partial<
  Record<OrganizationModule, {domain: CategoryDomain; namespace: string}>
> = {
  annonces: {
    domain: CategoryDomainConst.CLASSIFIED_AD,
    namespace: 'ClassifiedAdStartingCategories',
  },
  voirie: {
    domain: CategoryDomainConst.VOIRIE_STATUS,
    namespace: 'VoirieStartingStatuses',
  },
}

/**
 * Donnees de depart des modules actifs (ADR 081) : les categories des petites
 * annonces (s35a) et les statuts de la voirie (s34), creees seulement si le
 * domaine n'en a aucune active. L'ecriture passe par le tenant vise, jamais
 * par `withRlsBypass`.
 */
const createModuleStartingDataIfNone = async (
  organizationId: string,
  enabledModules: readonly OrganizationModule[]
): Promise<void> => {
  for (const [moduleKey, starting] of Object.entries(
    MODULE_STARTING_CATEGORIES
  )) {
    if (!starting || !isModuleEnabled(enabledModules, moduleKey)) continue

    const t = await getTranslations({
      locale: PRODUCT_LOCALE,
      namespace: starting.namespace,
    })
    const names = t.raw('names') as string[]
    await withTenant(organizationId, () =>
      createStartingCategoriesIfNoneTxnDao(
        organizationId,
        starting.domain,
        names
      )
    )
  }
}

// ========================================
// AMORCAGE DE LA PLATEFORME (s12b)
// ========================================

export type BootstrapPlatform = Omit<ProvisionOrganization, 'enabledModules'>

export type BootstrappedPlatform = {
  organization: Organization
  superAdminUserId: string
}

/**
 * Amorce une base neuve : la premiere association, son parametrage initial et
 * le premier compte `super_admin`, rattache a cette association. Sans eux,
 * aucune page ne s'affiche (tout domaine doit etre provisionne) et l'ecran de
 * provisionnement est inatteignable.
 *
 * **Sans controle de session, et c'est delibere** : appele seulement par le
 * script `pnpm ops:bootstrap`, sur le serveur, comme la purge. La garde est
 * ailleurs : le service refuse de tourner des qu'un `super_admin` existe ou
 * que le domaine sert deja une association.
 *
 * **`withRlsBypass()`, point d'arret de revue** : comme le provisionnement, le
 * tenant n'existe pas encore quand l'ecriture commence. Le scope ouvre une
 * transaction : un echec au milieu n'ecrit rien. Le compte est cree sans mot
 * de passe ; le SuperAdmin se connecte par lien magique (ADR 034).
 */
export const bootstrapPlatformService = async (
  params: BootstrapPlatform
): Promise<BootstrappedPlatform> => {
  const parsed = provisionOrganizationServiceSchema.safeParse({
    ...params,
    enabledModules: [],
  })
  if (!parsed.success) {
    throw new ValidationParsedZodError(parsed.error)
  }
  const {name, slug, domain, adminEmail, contactEmail, enabledModules} =
    parsed.data

  return withRlsBypass(async () => {
    if (await hasSuperAdminDao()) {
      throw new ValidationError(
        'Un compte super_admin existe déjà : la plateforme est déjà amorcée.'
      )
    }
    if (await getOrganizationByDomainDao(domain)) {
      throw new ValidationError(
        'Ce domaine sert déjà une association : la plateforme est déjà amorcée.'
      )
    }

    const organization = await createOrganizationDao({
      name,
      slug,
      domain,
      enabledModules,
    })

    const superAdmin =
      (await getUserByEmailDao(adminEmail)) ??
      (await createUserDao({email: adminEmail, name: adminEmail}))
    await updateUserSafeByUidDao(
      {
        name: superAdmin.name,
        email: superAdmin.email,
        role: RoleConst.SUPER_ADMIN,
      },
      superAdmin.id
    )

    await createOrganizationMemberDao({
      userId: superAdmin.id,
      organizationId: organization.id,
      role: UserOrganizationRoleConst.OWNER,
      createdAt: new Date(),
    })

    await withTenant(organization.id, () =>
      upsertOrganizationSettingsDao([
        {
          organizationId: organization.id,
          key: CONTACT_EMAIL_SETTING_KEY,
          value: contactEmail,
        },
      ])
    )

    return {organization, superAdminUserId: superAdmin.id}
  })
}

const MEMBER_ROLE_ONLY_MESSAGE =
  "Un compte n'est ajouté à une association qu'au rôle Membre : le rôle Bureau ou Président(e) se désigne depuis la fiche du membre."

const LAST_CAPABLE_REMOVAL_MESSAGE =
  "Ce compte est le dernier qui peut désigner le bureau de l'association : désignez d'abord une autre personne au bureau."

/** Trace sans personne connectee : auteur inconnu, colonnes nulles. */
const NO_TRACE_AUTHOR = {
  authorUserId: null,
  authorName: null,
  onBehalfOfUserId: null,
  onBehalfOfName: null,
}

type RemovalTraceAuthor = TraceAuthor | typeof NO_TRACE_AUTHOR

/**
 * Auteur du retrait : la personne connectee, ou le SuperAdmin s'il agit a sa
 * place (s48, ADR 041). A lire avant `withTenant` : la session passe par le
 * pool, que le scope retient (un pool a une connexion s'interbloquerait).
 */
const removalTraceAuthorOf = async (): Promise<RemovalTraceAuthor> => {
  const [viewer, acting] = await Promise.all([
    getAuthUser(),
    getActingContext(),
  ])
  return viewer
    ? effectiveAuthor(viewer, acting?.impersonator)
    : NO_TRACE_AUTHOR
}

/**
 * Trace le retrait d'une ligne `member` (s14, ADR 039) : `to_role` nul,
 * raison `removal`, auteur resolu avant le scope de tenant.
 */
const traceMemberRemoval = async (
  organizationId: string,
  membership: {userId: string; role: OrganizationRole},
  author: RemovalTraceAuthor
): Promise<void> => {
  const [target, profiles] = await Promise.all([
    getUserByIdDao(membership.userId),
    getMemberProfilesByUserIdDao(organizationId, membership.userId),
  ])
  const [profile] = orderMyProfiles(profiles)
  await insertMemberRoleEventDao({
    organizationId,
    memberProfileId: profile?.id ?? null,
    targetUserId: membership.userId,
    targetName: target?.name ?? null,
    ...author,
    fromRole: membership.role,
    toRole: null,
    reason: 'removal',
  })
}
