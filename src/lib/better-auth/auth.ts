import {stripe} from '@better-auth/stripe'
import {betterAuth, BetterAuthOptions, User} from 'better-auth'
import {drizzleAdapter} from 'better-auth/adapters/drizzle'
import {APIError, createAuthMiddleware} from 'better-auth/api'
import {nextCookies} from 'better-auth/next-js'
import {
  admin,
  bearer,
  customSession,
  magicLink,
  organization,
  twoFactor,
} from 'better-auth/plugins'
import {adminAc, userAc} from 'better-auth/plugins/admin/access'
import {v4 as uuidv4} from 'uuid'

import db from '@/db/models/db'
import {
  getUserByEmailDao,
  getUserByIdDao,
  getUserByStripeCustomerIdDao,
} from '@/db/repositories/user-repository'
import {env} from '@/env'
import {trustedOriginsOf} from '@/lib/better-auth/association-origin'
import {associationSessionGuard} from '@/lib/better-auth/association-session-guard'
import {verificationLinkOnAssociation} from '@/lib/better-auth/email-verification-link'
import {
  IMPERSONATION_DISABLED_HTTP_PATHS,
  impersonationGuard,
} from '@/lib/better-auth/impersonation-guard'
import {
  MAGIC_LINK_DISABLED_HTTP_PATHS,
  magicLinkOptions,
} from '@/lib/better-auth/magic-link-integration'
import {
  ORGANIZATION_MEMBERSHIP_DISABLED_HTTP_PATHS,
  organizationAccessControl,
  organizationRoles,
} from '@/lib/better-auth/organization-roles'
import {withActionOverrides} from '@/lib/better-auth/session-action-overrides'
import {APP_ISSUER} from '@/lib/constants'
import {buildBannedMessage, isUserBanned} from '@/lib/helper/auth-helper'
import {BILLING_MODE} from '@/lib/helper/subscription-helper'
import {stripeClient} from '@/lib/stripe/stripe-client'
import {onStripeEvent} from '@/lib/stripe/stripe-events'
import {
  sendInternalEmailService,
  sendOrganizationInvitationService,
} from '@/services/facades/email-service-facade'
import {createTypedNotificationService} from '@/services/facades/notification-service-facade'
import {getOrganizationMembersService} from '@/services/facades/organization-service-facade'
import {getActivePlansForBetterAuthService} from '@/services/facades/subscription-service-facade'
import {initializeRegisterUserDataService} from '@/services/facades/user-service-facade'
import {NotificationTypeConst} from '@/services/types/domain/notification-types'
import {BillingModes} from '@/services/types/domain/subscription-types'

export const AuthAppConfig = {
  requireEmailVerification:
    env.NEXT_PUBLIC_BETTER_AUTH_REQUIRE_EMAIL_VERIFICATION,
  skipVerificationOnEnable:
    env.NEXT_PUBLIC_BETTER_AUTH_2FA_SKIP_VERIFICATION_ON_ENABLE,
  enable2FA: env.NEXT_PUBLIC_BETTER_AUTH_2FA_ENABLE,
  changePassword: env.NEXT_PUBLIC_BETTER_AUTH_CHANGE_PASSWORD,
  changeEmail: env.NEXT_PUBLIC_BETTER_AUTH_CHANGE_EMAIL,
} as const

// Solution officielle Better Auth pour résoudre le problème de typage
// avec customSession + organization plugin
// Source : https://github.com/better-auth/better-auth/issues/3233
const options = {
  appName: APP_ISSUER,
  disabledPaths: [
    ...MAGIC_LINK_DISABLED_HTTP_PATHS,
    ...IMPERSONATION_DISABLED_HTTP_PATHS,
    ...ORGANIZATION_MEMBERSHIP_DISABLED_HTTP_PATHS,
  ],
  database: drizzleAdapter(db, {
    provider: 'pg',
  }),
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60, // Cache de 5 minutes
    },
  },
  emailAndPassword: {
    enabled: true,
    // Inscription fermee (s46b) : les comptes sont crees par le bureau.
    disableSignUp: true,
    requireEmailVerification: AuthAppConfig.requireEmailVerification,
    // Lien sur le domaine de l'association : le retour vers /reset-password,
    // puis /login, doit rester sur l'association (revue M1′ de s46b, ADR 034).
    sendResetPassword: async ({user, url}, request) => {
      await createTypedNotificationService({
        userId: user.id,
        type: NotificationTypeConst.reset_password,
        metadata: {
          url: await verificationLinkOnAssociation(url, request),
        },
      })
    },
  },
  account: {
    accountLinking: {
      enabled: true,
    },
  },
  emailVerification: {
    // Lien sur le domaine de l'association : la session qu'il ouvre doit
    // passer le controle d'association (revue M2 de s46b, ADR 034).
    sendVerificationEmail: async ({user, url}, request) => {
      await createTypedNotificationService({
        userId: user.id,
        type: NotificationTypeConst.email_verification,
        metadata: {
          url: await verificationLinkOnAssociation(url, request),
        },
      })
    },
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    expiresIn: 3600, // 1 hour
  },
  advanced: {
    database: {
      generateId: () => uuidv4(),
    },
  },
  user: {
    changeEmail: {
      enabled: AuthAppConfig.changeEmail,
      sendChangeEmailConfirmation: async ({user, newEmail, url}, request) => {
        await createTypedNotificationService({
          userId: user.id,
          type: NotificationTypeConst.change_email_verification,
          metadata: {
            url: await verificationLinkOnAssociation(url, request),
            newEmail: newEmail,
          },
        })
      },
    },
  },
  socialProviders: {
    google: {
      prompt: 'select_account',
      // Sans ecran (s46b) : un compte Google inconnu ne cree aucun utilisateur.
      disableSignUp: true,
      clientId: env.GOOGLE_CLIENT_ID as string,
      clientSecret: env.GOOGLE_CLIENT_SECRET as string,
    },
  },
  plugins: [
    // En tete, avant admin() : la connexion est limitee a l'association du
    // domaine avant tout autre controle (ADR 034).
    associationSessionGuard(),
    // Refus des ecritures sensibles pendant une session a la place d'un compte
    // (s48, ADR 041).
    impersonationGuard(),
    bearer(),
    twoFactor({
      issuer: APP_ISSUER,
      skipVerificationOnEnable: AuthAppConfig.skipVerificationOnEnable,
      totpOptions: {},
      otpOptions: {
        period: 300, // 5 minutes d'expiration
        sendOTP: async ({user, otp}) => {
          const otpLink = `${env.NEXT_PUBLIC_APP_URL}/verify-request/otp?code=${otp}`
          await createTypedNotificationService({
            userId: user.id,
            type: NotificationTypeConst.otp_code,
            metadata: {
              otp,
              otpLink,
            },
          })
        },
      },
    }),
    magicLink(magicLinkOptions),
    /*
     * Deux rôles globaux (s47, ADR 035). `adminRoles` seul fait lever une
     * BetterAuthError au démarrage : chaque rôle administrateur doit aussi être
     * déclaré dans `roles`. La durée d'une session à la place d'un compte
     * vient de l'env (s48, ADR 042).
     */
    admin({
      adminRoles: ['super_admin'],
      roles: {user: userAc, super_admin: adminAc},
      impersonationSessionDuration: env.IMPERSONATION_SESSION_DURATION_SECONDS,
    }),
    organization({
      ac: organizationAccessControl,
      roles: organizationRoles,
      invitationLimit: 10,
      membershipLimit: 10,
      allowUserToCreateOrganization: false,
      async sendInvitationEmail(data) {
        const inviteLink = `${env.NEXT_PUBLIC_APP_URL}/account/invitations/${data.id}`
        // Find user by email to get userId for notification
        const invitedUser = await getUserByEmailDao(data.email)
        if (invitedUser) {
          await createTypedNotificationService({
            userId: invitedUser.id,
            type: NotificationTypeConst.organization_invitation,
            metadata: {
              organizationId: data.organization.id,
              organizationName: data.organization.name,
              invitedBy: data.inviter.user.name,
              invitedByEmail: data.inviter.user.email,
              role: data.role,
            },
          })
        } else {
          // If user doesn't exist yet, still send the email directly for now
          await sendOrganizationInvitationService({
            email: data.email,
            invitedByUsername: data.inviter.user.name,
            invitedByEmail: data.inviter.user.email,
            teamName: data.organization.name,
            inviteLink,
          })
        }
      },
    }),
    stripe({
      stripeClient,
      stripeWebhookSecret: env.STRIPE_WEBHOOK_SECRET,
      createCustomerOnSignUp: true,
      subscription: {
        enabled: true,
        plans: () => getActivePlansForBetterAuthService(),
        authorizeReference: createAuthorizeReference(),
        onSubscriptionComplete: async ({subscription}) => {
          if (!subscription.stripeCustomerId) {
            return
          }
          const user = await getUserByStripeCustomerIdDao(
            subscription.stripeCustomerId as string
          )
          if (user) {
            await createTypedNotificationService({
              userId: user.id,
              type: NotificationTypeConst.subscription_created,
              metadata: {
                subscription,
              },
            })
          }
        },
        onSubscriptionUpdate: async ({subscription}) => {
          if (!subscription.stripeCustomerId) {
            return
          }
          const user = await getUserByStripeCustomerIdDao(
            subscription.stripeCustomerId as string
          )
          if (user) {
            await createTypedNotificationService({
              userId: user.id,
              type: NotificationTypeConst.subscription_updated,
              metadata: {
                subscription,
              },
            })
          }
        },
        onSubscriptionCancel: async ({subscription}) => {
          if (!subscription.stripeCustomerId) {
            return
          }
          const user = await getUserByStripeCustomerIdDao(
            subscription.stripeCustomerId as string
          )
          if (user) {
            await createTypedNotificationService({
              userId: user.id,
              type: NotificationTypeConst.subscription_canceled,
              metadata: {
                subscription,
              },
            })
          }
        },
        onSubscriptionDeleted: async ({subscription}) => {
          if (!subscription.stripeCustomerId) {
            return
          }
          const user = await getUserByStripeCustomerIdDao(
            subscription.stripeCustomerId as string
          )
          if (user) {
            await createTypedNotificationService({
              userId: user.id,
              type: NotificationTypeConst.subscription_deleted,
              metadata: {
                subscription,
              },
            })
          }
        },
      },
      onEvent: onStripeEvent,
    }),
  ],
  trustedOrigins: trustedOriginsOf,
  hooks: {
    after: createAuthRedirectMiddleware(),
  },
  databaseHooks: createDatabaseHooks(),
} satisfies BetterAuthOptions

export const auth = betterAuth({
  ...options,
  plugins: [
    ...(options.plugins ?? []),
    customSession(async ({session}, ctx) => {
      // Maintenant TypeScript connaît tous les champs des plugins, y compris activeOrganizationId
      const fullUser = await getUserByIdDao(session.userId)
      // Surcharge des droits par role de l'association du domaine (ADR 080)
      return {
        user: await withActionOverrides(fullUser, ctx.headers),
        session,
      }
    }, options), // Passer les options pour l'inférence TypeScript
    nextCookies(), // TOUJOURS en dernier
  ],
})

/**
 * Crée les hooks pour la base de données
 * @returns
 */
function createDatabaseHooks() {
  return {
    user: {
      create: {
        before: async (user: User) => {
          return {
            data: {
              ...user,
              name: user.name || user.email.split('@')[0],
            },
          }
        },
        after: async (user: User) => {
          await initializeRegisterUserDataService(user.email)
          try {
            await sendInternalEmailService({
              title: 'Nouvel utilisateur enregistré',
              data: `Un nouvel utilisateur s'est inscrit:\n\nEmail: ${user.email}\nNom: ${user.name}\nID: ${user.id}\nDate: ${new Date().toLocaleString('fr-FR')}`,
            })
          } catch (error) {
            console.error('[AUTH] Admin email failed, skipping:', error)
          }
        },
      },
    },
    session: {
      create: {
        before: async (session: {userId: string}) => {
          const user = await getUserByIdDao(session.userId)
          if (user && isUserBanned(user)) {
            throw new APIError('FORBIDDEN', {
              message: buildBannedMessage(user),
            })
          }
          return {data: session}
        },
      },
    },
  }
}
/**
 * Crée la fonction d'autorisation pour les références d'abonnement
 */
function createAuthorizeReference() {
  return async ({
    user,
    referenceId,
    action,
  }: {
    user: User
    referenceId: string
    action: string
  }) => {
    // Check if the user has permission to manage subscriptions for this reference

    if (action === 'list-subscription') {
      return true
    }
    if (
      action === 'upgrade-subscription' ||
      action === 'cancel-subscription' ||
      action === 'restore-subscription'
    ) {
      // Mode USER : seul le propriétaire peut gérer
      if (BILLING_MODE === BillingModes.USER) {
        return user.id === referenceId
      }

      // Mode ORGANIZATION : vérifier le rôle dans l'org
      if (BILLING_MODE === BillingModes.ORGANIZATION) {
        const org = await getOrganizationMembersService(referenceId)
        const member = org.find((m) => m.userId === user.id)
        // Seule la présidence gère l'abonnement ici ; la branche du bureau
        // (`board` depuis s03b) reste désactivée, comme avant le renommage.
        return member?.role === 'owner' //|| member?.role === 'board'
      }
      return false
    }
    return false
  }
}

/**
 * Middleware pour gérer les redirections après les actions d'authentification
 */
function createAuthRedirectMiddleware() {
  return createAuthMiddleware(async (ctx) => {
    if (
      ctx.path.startsWith('/sign-up') ||
      ctx.path === '/magic-link/verify' ||
      ctx.path === '/callback/:id' ||
      ctx.path.startsWith('/sign-in/') // pour SSO
    ) {
      //console.log('ctx.path', ctx.path)
    }

    // Redirection après connexion réussie
    if (ctx.path === '/sign-in/email' && ctx.context.newSession) {
      console.log('Redirection après connexion réussie')
      //throw ctx.redirect('/dashboard')
    }

    // Redirection après déconnexion
    if (ctx.path === '/sign-out') {
      console.log('Redirection après déconnexion')
      throw ctx.redirect('/login')
    }

    // Redirection après vérification d'email
    if (ctx.path === '/verify-email' && ctx.context.newSession) {
      console.log("Redirection après vérification d'email")
      throw ctx.redirect('/login/destination')
    }
  })
}
