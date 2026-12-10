import {sql} from 'drizzle-orm'
import {
  bigint,
  check,
  date,
  index,
  pgEnum,
  pgTable,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'

import {organization, user} from './auth-model'
import {memberProfile} from './member-profile-model'

export const memberDataCopyChannelEnum = pgEnum('member_data_copy_channel', [
  'online',
  'mail',
  'in_person',
])

export const memberDataCopyStatusEnum = pgEnum('member_data_copy_status', [
  'requested',
  'running',
  'ready',
  'failed',
  'expired',
])

export const memberDataCopyDeliveryModeEnum = pgEnum(
  'member_data_copy_delivery_mode',
  ['download', 'mail', 'in_person']
)

/**
 * Trace des demandes de copie des données d'un membre (s40, ADR 089 §1) :
 * **une ligne par demande**, jamais purgée avec l'archive (preuve du délai
 * légal). Table métier : RLS forcée, policy `tenant_isolation` (ADR 002) ;
 * exportée par s38 dans `tables/`.
 *
 * - `id` nomme l'archive (`{org}/member-copies/{id}.zip`, chemin déduit,
 *   jamais stocké) et sert de clé d'idempotence aux tâches.
 * - `member_profile_ids` est l'**instantané** des fiches couvertes, sans clé
 *   étrangère : la trace survit à la fiche. Vide pour un proche.
 * - `subject_member_profile_id` : la fiche ouverte par le bureau ; toujours
 *   nulle en ligne. Le `CHECK` ne l'exige pas au bureau : `SET NULL` à la
 *   suppression de la fiche doit laisser la trace en place.
 * - `received_on` : jour de réception saisi par le bureau, ou jour de Paris
 *   de la demande en ligne ; `requested_at` : l'enregistrement.
 * - « Remise » n'est pas un statut : c'est `delivered_on` (une copie remise
 *   peut ensuite expirer).
 * - Aucune colonne `_key` : l'archive n'entre pas dans l'inventaire des clés
 *   de fichier (ADR 045).
 */
export const memberDataCopy = pgTable(
  'member_data_copy',
  {
    id: uuid('id').primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, {onDelete: 'cascade'}),
    channel: memberDataCopyChannelEnum('channel').notNull(),
    subjectMemberProfileId: uuid('subject_member_profile_id').references(
      () => memberProfile.id,
      {onDelete: 'set null'}
    ),
    memberProfileIds: uuid('member_profile_ids').array().notNull(),
    requesterUserId: uuid('requester_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    receivedOn: date('received_on', {mode: 'string'}).notNull(),
    requestedAt: timestamp('requested_at', {withTimezone: true}).notNull(),
    status: memberDataCopyStatusEnum('status').notNull(),
    heartbeatAt: timestamp('heartbeat_at', {withTimezone: true}),
    readyAt: timestamp('ready_at', {withTimezone: true}),
    failedAt: timestamp('failed_at', {withTimezone: true}),
    expiresAt: timestamp('expires_at', {withTimezone: true}),
    byteSize: bigint('byte_size', {mode: 'number'}),
    deliveredOn: date('delivered_on', {mode: 'string'}),
    deliveryMode: memberDataCopyDeliveryModeEnum('delivery_mode'),
    deliveredRecordedAt: timestamp('delivered_recorded_at', {
      withTimezone: true,
    }),
    deliveredByUserId: uuid('delivered_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
  },
  (table) => [
    index('member_data_copy_organization_requester_idx').on(
      table.organizationId,
      table.requesterUserId
    ),
    index('member_data_copy_member_profile_ids_idx').using(
      'gin',
      table.memberProfileIds
    ),
    check(
      'member_data_copy_delivery_pair_check',
      sql`(${table.deliveryMode} is null) = (${table.deliveredOn} is null)`
    ),
    check(
      'member_data_copy_delivery_after_receipt_check',
      sql`${table.deliveredOn} >= ${table.receivedOn}`
    ),
    check(
      'member_data_copy_online_delivery_check',
      sql`${table.deliveryMode} is null or (${table.channel} = 'online') = (${table.deliveryMode} = 'download')`
    ),
    check(
      'member_data_copy_subject_check',
      sql`${table.channel} <> 'online' or ${table.subjectMemberProfileId} is null`
    ),
  ]
)

export type MemberDataCopyModel = typeof memberDataCopy.$inferSelect
export type AddMemberDataCopyModel = typeof memberDataCopy.$inferInsert
