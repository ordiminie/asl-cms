import {
  AddInvitationModel,
  InvitationModel,
  UpdateInvitationModel,
} from '@/db/models/auth-model'
import {
  AddMemberModel,
  AddOrganizationModel,
  MemberModel,
  OrganizationModel,
  OrganizationModuleEnumModel,
  organizationModuleValues,
  OrganizationRoleEnumModel,
  UpdateOrganizationModel,
} from '@/db/models/organization-model'
import {UserModel} from '@/db/models/user-model'

// Types de domaine découplés des types Drizzle
export type Organization = OrganizationModel
export type Member = MemberModel
export type MemberData = MemberModel & {
  user?: UserModel
  organization?: OrganizationModel
}

export type OrganizationRole = OrganizationRoleEnumModel

/**
 * Même remarque que `UserOrganizationRoleConst` (s03b) : la clé `admin` porte
 * la valeur `board`, le Bureau de l'association — pas le rôle global `admin`.
 */
export const OrganizationRoleConst = {
  admin: 'board' satisfies OrganizationRole,
  member: 'member' satisfies OrganizationRole,
  owner: 'owner' satisfies OrganizationRole,
} as const

// Types pour les opérations
export type CreateOrganization = AddOrganizationModel
export type UpdateOrganization = {
  id: string
} & Partial<Omit<UpdateOrganizationModel, 'id'>>

export type CreateMember = AddMemberModel

//invitation types
export type Invitation = InvitationModel
export type InvitationStatus = 'pending' | 'accepted' | 'rejected' | 'canceled'

export type InvitationWithUser = Invitation & {
  user: UserModel | null
  organization?: OrganizationModel
  inviter?: UserModel
}

export type CreateInvitation = AddInvitationModel
export type UpdateInvitation = {
  id: string
} & Partial<Omit<UpdateInvitationModel, 'id'>>

export type MemberOrInvitationDTO = {
  memberId?: string | null
  userId?: string
  invitationId: string | null
  organizationId: string
  name: string | null
  email: string
  image: string | null
  role: string | null
  joinedAt: Date | null
  status: 'member' | 'invited'
  /**
   * Lecture seule, pour l'affichage d'« Agir a sa place » (s48) : la ligne a
   * un compte, et ce compte est un SuperAdmin. Le serveur re-controle.
   */
  hasAccount: boolean
  isSuperAdmin: boolean
}

export type OrganizationSearchResult = {
  id: string
  name: string
  slug: string | null
  logo: string | null
  memberEmails: string[]
}

/**
 * Cle de module activable par association (ADR 010). Type de domaine : la
 * presentation et les helpers passent par ici, jamais par l'enumere Drizzle.
 */
export type OrganizationModule = OrganizationModuleEnumModel

/** Les cles connues. Une cle absente de cette liste est inactive, par regle. */
export const ORGANIZATION_MODULES: readonly OrganizationModule[] =
  organizationModuleValues

/**
 * Adresses publiques qui appartiennent a un module (ADR 083) : des routes du
 * produit, pas des valeurs d'association. Module inactif, le menu public et
 * le sitemap ne les offrent pas. Chaque nouvelle page publique de module
 * ajoute la sienne ici.
 */
export const MODULE_PUBLIC_PATHS: Readonly<
  Record<OrganizationModule, readonly string[]>
> = {
  vote: [],
  voirie: ['/voirie'],
  annonces: [],
}
