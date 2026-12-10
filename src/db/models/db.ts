import {drizzle} from 'drizzle-orm/node-postgres'
import {Pool} from 'pg'

import {env} from '@/env'

import * as actionPermissionOverride from './action-permission-override-model'
import * as appSettings from './app-settings-model'
import * as associationCategory from './association-category-model'
import * as auth from './auth-model'
import * as billingSyncState from './billing-sync-state-model'
import * as boardMember from './board-member-model'
import * as campaign from './campaign-model'
import * as classifiedAd from './classified-ad-model'
import * as contactMessage from './contact-message-model'
import * as contentBlock from './content-block-model'
import * as dataExport from './data-export-model'
import * as deferredEmail from './deferred-email-model'
import * as documentTemplate from './document-template-model'
import * as emailSendBudget from './email-send-budget-model'
import * as impersonationEvent from './impersonation-event-model'
import * as incidentReport from './incident-report-model'
import * as memberDataCopy from './member-data-copy-model'
import * as memberDocument from './member-document-model'
import * as memberInvitationState from './member-invitation-state-model'
import * as memberInvoice from './member-invoice-model'
import * as memberNote from './member-note-model'
import * as memberProfileAccount from './member-profile-account-model'
import * as memberProfileEmail from './member-profile-email-model'
import * as memberProfile from './member-profile-model'
import * as memberQuestion from './member-question-model'
import * as memberRoleEvent from './member-role-event-model'
import * as menuItem from './menu-item-model'
import * as news from './news-model'
import * as notification from './notification-model'
import * as organization from './organization-model'
import * as organizationSetting from './organization-setting-model'
import * as page from './page-model'
import * as parcel from './parcel-model'
import * as post from './post-model'
import * as recipientGroup from './recipient-group-model'
import * as scheduledJob from './scheduled-job-model'
import * as sharedDocument from './shared-document-model'
import * as subscription from './subscription-model'
import * as unpaidReminder from './unpaid-reminder-model'
import * as user from './user-model'
import * as userSubmission from './user-submission-model'
import * as voirieItem from './voirie-item-model'
import * as voiriePlan from './voirie-plan-model'
import * as waterAnalysis from './water-analysis-model'
import * as waterReading from './water-reading-model'

// `max` vaut 1 par défaut, et ce n'est pas un réglage frileux : en serverless
// chaque instance ouvre SON pool, donc les connexions retenues valent
// `max × instances actives`. Monter cette valeur réduit le nombre d'instances
// qui tiennent sous la limite du pooler. Sur un déploiement long-running, la
// logique s'inverse. Lire docs/database-pool.md avant tout changement.
const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: env.DATABASE_POOL_MAX,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 30_000,
})

const db = drizzle(pool, {
  schema: {
    ...appSettings,
    ...auth,
    ...user,
    ...organization,
    ...organizationSetting,
    ...actionPermissionOverride,
    ...subscription,
    ...notification,
    ...post,
    ...page,
    ...contentBlock,
    ...menuItem,
    ...news,
    ...boardMember,
    ...contactMessage,
    ...waterAnalysis,
    ...sharedDocument,
    ...associationCategory,
    ...incidentReport,
    ...impersonationEvent,
    ...memberProfile,
    ...memberProfileAccount,
    ...memberDocument,
    ...memberProfileEmail,
    ...memberRoleEvent,
    ...memberNote,
    ...memberQuestion,
    ...classifiedAd,
    ...memberInvoice,
    ...memberInvitationState,
    ...billingSyncState,
    ...recipientGroup,
    ...campaign,
    ...unpaidReminder,
    ...scheduledJob,
    ...emailSendBudget,
    ...deferredEmail,
    ...documentTemplate,
    ...parcel,
    ...waterReading,
    ...userSubmission,
    ...voirieItem,
    ...voiriePlan,
    ...dataExport,
    ...memberDataCopy,
  },
})

if (env.NEXT_PUBLIC_NODE_ENV === 'test') {
  throw new Error('Database connections are not allowed during tests.')
}

export default db
