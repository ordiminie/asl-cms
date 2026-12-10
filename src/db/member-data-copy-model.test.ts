import {getTableConfig} from 'drizzle-orm/pg-core'
import {PgDialect} from 'drizzle-orm/pg-core'
import {describe, expect, it} from 'vitest'

import {organization, user} from './models/auth-model'
import {
  memberDataCopy,
  memberDataCopyChannelEnum,
  memberDataCopyDeliveryModeEnum,
  memberDataCopyStatusEnum,
} from './models/member-data-copy-model'
import {memberProfile} from './models/member-profile-model'

/**
 * Trace des demandes de copie des données d'un membre (s40, ADR 089 §1) :
 * une ligne par demande. Vit hors de `src/db/models/` (voir
 * `rls-inventory.test.ts`).
 */
describe('member_data_copy (s40, ADR 089)', () => {
  const config = getTableConfig(memberDataCopy)
  const column = (name: string) => config.columns.find((c) => c.name === name)
  const dialect = new PgDialect()
  const checkSqlOf = (name: string) => {
    const check = config.checks.find((entry) => entry.name === name)
    return check ? dialect.sqlToQuery(check.value).sql : ''
  }

  it('porte les colonnes de l’ADR 089, et elles seules', () => {
    expect(config.name).toBe('member_data_copy')
    expect(config.columns.map((c) => c.name).sort()).toEqual(
      [
        'id',
        'organization_id',
        'channel',
        'subject_member_profile_id',
        'member_profile_ids',
        'requester_user_id',
        'received_on',
        'requested_at',
        'status',
        'heartbeat_at',
        'ready_at',
        'failed_at',
        'expires_at',
        'byte_size',
        'delivered_on',
        'delivery_mode',
        'delivered_recorded_at',
        'delivered_by_user_id',
      ].sort()
    )
  })

  it('a un identifiant UUID pour clé primaire : celui de l’archive', () => {
    expect(column('id')?.primary).toBe(true)
    expect(column('id')?.getSQLType()).toBe('uuid')
  })

  it('rend obligatoires l’association, le canal, les fiches, les dates de demande et le statut', () => {
    for (const name of [
      'organization_id',
      'channel',
      'member_profile_ids',
      'received_on',
      'requested_at',
      'status',
    ]) {
      expect(column(name)?.notNull, name).toBe(true)
    }
    expect(column('member_profile_ids')?.getSQLType()).toBe('uuid[]')
    expect(column('received_on')?.getSQLType()).toBe('date')
    expect(column('delivered_on')?.getSQLType()).toBe('date')
    expect(column('byte_size')?.getSQLType()).toBe('bigint')
  })

  it('laisse facultatifs la fiche ouverte, le demandeur, les étapes et la remise', () => {
    for (const name of [
      'subject_member_profile_id',
      'requester_user_id',
      'heartbeat_at',
      'ready_at',
      'failed_at',
      'expires_at',
      'byte_size',
      'delivered_on',
      'delivery_mode',
      'delivered_recorded_at',
      'delivered_by_user_id',
    ]) {
      expect(column(name)?.notNull, name).toBe(false)
    }
  })

  it('date chaque étape avec son fuseau', () => {
    for (const name of [
      'requested_at',
      'heartbeat_at',
      'ready_at',
      'failed_at',
      'expires_at',
      'delivered_recorded_at',
    ]) {
      expect(column(name)?.getSQLType(), name).toBe('timestamp with time zone')
    }
  })

  it('cascade avec l’association ; la trace survit à la fiche et aux comptes', () => {
    const references = config.foreignKeys.map((fk) => {
      const reference = fk.reference()
      return {
        column: reference.columns[0].name,
        table: reference.foreignTable,
        onDelete: fk.onDelete,
      }
    })
    expect(references).toEqual(
      expect.arrayContaining([
        {column: 'organization_id', table: organization, onDelete: 'cascade'},
        {
          column: 'subject_member_profile_id',
          table: memberProfile,
          onDelete: 'set null',
        },
        {column: 'requester_user_id', table: user, onDelete: 'set null'},
        {column: 'delivered_by_user_id', table: user, onDelete: 'set null'},
      ])
    )
    expect(references).toHaveLength(4)
  })

  it('porte les énumérés du canal, du statut et du mode de remise', () => {
    expect(memberDataCopyChannelEnum.enumValues).toEqual([
      'online',
      'mail',
      'in_person',
    ])
    expect(memberDataCopyStatusEnum.enumValues).toEqual([
      'requested',
      'running',
      'ready',
      'failed',
      'expired',
    ])
    expect(memberDataCopyDeliveryModeEnum.enumValues).toEqual([
      'download',
      'mail',
      'in_person',
    ])
  })

  it('contraint la remise, le canal et la fiche ouverte (CHECK)', () => {
    expect(checkSqlOf('member_data_copy_delivery_pair_check')).toMatch(
      /"delivery_mode" is null\) = \("member_data_copy"\."delivered_on" is null/
    )
    expect(checkSqlOf('member_data_copy_delivery_after_receipt_check')).toMatch(
      /"delivered_on" >= "member_data_copy"\."received_on"/
    )
    expect(checkSqlOf('member_data_copy_online_delivery_check')).toMatch(
      /"delivery_mode" is null or \("member_data_copy"\."channel" = 'online'\) = \("member_data_copy"\."delivery_mode" = 'download'\)/
    )
    expect(checkSqlOf('member_data_copy_subject_check')).toMatch(
      /"channel" <> 'online' or "member_data_copy"\."subject_member_profile_id" is null/
    )
  })

  it('indexe les demandes par demandeur et les fiches couvertes', () => {
    const names = config.indexes.map((index) => index.config.name)
    expect(names).toEqual(
      expect.arrayContaining([
        'member_data_copy_organization_requester_idx',
        'member_data_copy_member_profile_ids_idx',
      ])
    )
  })
})
