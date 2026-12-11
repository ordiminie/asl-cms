import {describe, expect, it} from 'vitest'

import type {ExportCatalogTable} from '../types/domain/data-export-types'
import type {ProfileAccess} from '../types/domain/member-profile-access-types'
import {planExportTables} from './data-export-inventory-rules'
import {
  assertRowInMemberScope,
  bureauCopyProfilesOf,
  emptyMemberCopyKeys,
  MEMBER_COPY_EXCLUDED_COLUMNS,
  MEMBER_COPY_TABLE_SCOPES,
  type MemberCopyKeys,
  onlineCopyProfilesOf,
  planMemberCopyTables,
  redactForeignProfileReferences,
} from './member-data-copy-scope-rules'

/**
 * Portée de la copie des données d'un membre (s40, ADR 088). Règles pures :
 * quelles fiches la copie couvre, quelles tables et quelles colonnes elle
 * écrit, et le contrôle défensif de chaque ligne écrite. L'isolation réelle
 * sous RLS se prouve en e2e (`e2e/member-data-copy.spec.ts`).
 */

const OWNER: ProfileAccess = {status: 'owner'}
const GRACE: ProfileAccess = {
  status: 'grace',
  soldOn: '2026-10-14',
  closesOn: '2027-04-14',
}
const CLOSED: ProfileAccess = {
  status: 'closed',
  soldOn: '2025-01-10',
  closesOn: '2025-07-10',
}

const PROFILE_1 = 'a0000000-0000-4000-8000-000000000001'
const PROFILE_2 = 'a0000000-0000-4000-8000-000000000002'
const PROFILE_3 = 'a0000000-0000-4000-8000-000000000003'
const OTHER_PROFILE = 'b0000000-0000-4000-8000-000000000009'
const ACCOUNT = 'c0000000-0000-4000-8000-000000000001'
const OTHER_ACCOUNT = 'c0000000-0000-4000-8000-000000000009'

describe('onlineCopyProfilesOf — fiches couvertes par la copie en ligne (D3)', () => {
  it('garde les fiches dont le compte est titulaire et que l’espace sert', () => {
    expect(
      onlineCopyProfilesOf([
        {id: PROFILE_1, isHolder: true, access: OWNER},
        {id: PROFILE_2, isHolder: true, access: {status: 'out_of_rule'}},
      ])
    ).toEqual([
      {id: PROFILE_1, cutoffDay: null},
      {id: PROFILE_2, cutoffDay: null},
    ])
  })

  it('un proche, supplémentaire seulement, ne reçoit aucune fiche', () => {
    expect(
      onlineCopyProfilesOf([{id: PROFILE_1, isHolder: false, access: OWNER}])
    ).toEqual([])
  })

  it('un compte mixte ne reçoit que ses fiches titulaires', () => {
    expect(
      onlineCopyProfilesOf([
        {id: PROFILE_1, isHolder: false, access: OWNER},
        {id: PROFILE_2, isHolder: true, access: OWNER},
      ])
    ).toEqual([{id: PROFILE_2, cutoffDay: null}])
  })

  it('une fiche en délai après la vente est coupée au jour de la vente (A3)', () => {
    expect(
      onlineCopyProfilesOf([{id: PROFILE_2, isHolder: true, access: GRACE}])
    ).toEqual([{id: PROFILE_2, cutoffDay: '2026-10-14'}])
  })

  it('une fiche close n’est pas couverte en ligne : elle passe par le bureau', () => {
    expect(
      onlineCopyProfilesOf([{id: PROFILE_3, isHolder: true, access: CLOSED}])
    ).toEqual([])
  })
})

describe('bureauCopyProfilesOf — fiches couvertes par la copie du bureau (D4)', () => {
  it('la fiche ouverte puis les autres fiches du même titulaire, closes comprises, sans coupure', () => {
    expect(
      bureauCopyProfilesOf({
        subjectProfileId: PROFILE_2,
        holderProfileIds: [PROFILE_3, PROFILE_2, PROFILE_1],
      })
    ).toEqual([
      {id: PROFILE_2, cutoffDay: null},
      {id: PROFILE_1, cutoffDay: null},
      {id: PROFILE_3, cutoffDay: null},
    ])
  })

  it('une fiche sans compte titulaire : la fiche seule', () => {
    expect(
      bureauCopyProfilesOf({subjectProfileId: PROFILE_1, holderProfileIds: []})
    ).toEqual([{id: PROFILE_1, cutoffDay: null}])
  })
})

const keysOf = (partial: Partial<MemberCopyKeys>): MemberCopyKeys => ({
  ...emptyMemberCopyKeys(),
  ...partial,
})

const scopeOf = (table: string) => {
  const entry = MEMBER_COPY_TABLE_SCOPES.find((scope) => scope.table === table)
  if (!entry || entry.scope === 'outOfCopy') {
    throw new Error(`${table} n'est pas rattachée`)
  }
  return {table, keys: entry.keys}
}

describe('assertRowInMemberScope — aucune ligne hors portée n’est écrite (choix 13)', () => {
  const keys = keysOf({
    profiles: [PROFILE_1],
    accounts: [ACCOUNT],
    parcels: ['d0000000-0000-4000-8000-000000000001'],
    incidentReports: ['e0000000-0000-4000-8000-000000000001'],
  })

  it('laisse passer une ligne rattachée par l’une de ses clés', () => {
    expect(() =>
      assertRowInMemberScope(
        scopeOf('member_role_event'),
        {member_profile_id: null, target_user_id: ACCOUNT},
        keys
      )
    ).not.toThrow()
    expect(() =>
      assertRowInMemberScope(
        scopeOf('member_profile_email'),
        {member_profile_id: PROFILE_1},
        keys
      )
    ).not.toThrow()
  })

  it('lève sur une ligne d’une autre fiche, en nommant la table et la clé', () => {
    expect(() =>
      assertRowInMemberScope(
        scopeOf('member_invoice'),
        {id: 'f0000000-0000-4000-8000-000000000001'},
        keys
      )
    ).toThrow(/member_invoice.*id/)
    expect(() =>
      assertRowInMemberScope(
        scopeOf('member_profile'),
        {id: OTHER_PROFILE},
        keys
      )
    ).toThrow(/member_profile.*id/)
  })

  it('lève sur une ligne d’un autre compte', () => {
    expect(() =>
      assertRowInMemberScope(
        scopeOf('impersonation_event'),
        {target_user_id: OTHER_ACCOUNT},
        keys
      )
    ).toThrow(/impersonation_event.*target_user_id/)
  })

  it('lève sur une ligne d’une autre parcelle et d’un autre signalement', () => {
    expect(() =>
      assertRowInMemberScope(
        scopeOf('parcel'),
        {id: 'd0000000-0000-4000-8000-000000000009'},
        keys
      )
    ).toThrow(/parcel.*id/)
    expect(() =>
      assertRowInMemberScope(
        scopeOf('incident_report_event'),
        {report_id: 'e0000000-0000-4000-8000-000000000009'},
        keys
      )
    ).toThrow(/incident_report_event.*report_id/)
  })

  it('lève sur une ligne sans valeur de clé', () => {
    expect(() =>
      assertRowInMemberScope(
        scopeOf('member_question'),
        {member_id: null},
        keys
      )
    ).toThrow(/member_question/)
  })
})

const catalogTable = (
  table: string,
  columns: string[]
): ExportCatalogTable => ({
  table,
  columns: columns.map((name) => ({name, type: 'uuid', notNull: false})),
  primaryKey: [columns[0]],
})

const CATALOG: ExportCatalogTable[] = [
  catalogTable('member_profile', ['id', 'organization_id', 'name']),
  catalogTable('member_note', ['id', 'organization_id', 'member_profile_id']),
  catalogTable('parcel', ['id', 'organization_id', 'number', 'meter_number']),
  catalogTable('contact_message', ['id', 'organization_id', 'sender_email']),
  catalogTable('news', ['id', 'organization_id', 'title']),
  catalogTable('campaign_recipient_profile', [
    'campaign_recipient_id',
    'organization_id',
    'member_profile_id',
  ]),
  catalogTable('scheduled_job', ['id', 'organization_id']),
  catalogTable('campaign_recipient', [
    'id',
    'organization_id',
    'campaign_id',
    'member_profile_id',
    'email',
  ]),
]

describe('planMemberCopyTables — le plan de la copie (D2, D11, choix 9 et 12)', () => {
  const exportPlan = planExportTables(CATALOG)

  it('en ligne : le fil s24 est absent, déclaré exclu avec son motif', () => {
    const plan = planMemberCopyTables(exportPlan, {includeBoardThread: false})

    expect(plan.tables.map((table) => table.table)).not.toContain('member_note')
    const excluded = plan.excludedTables.find(
      (entry) => entry.table === 'member_note'
    )
    expect(excluded?.reason.trim()).not.toBe('')
  })

  it('au bureau : le fil s24 est présent, rattaché à la fiche', () => {
    const plan = planMemberCopyTables(exportPlan, {includeBoardThread: true})

    expect(plan.tables.find((table) => table.table === 'member_note')).toEqual(
      expect.objectContaining({
        fileName: 'tables/member_note.csv',
        keys: [{column: 'member_profile_id', keySet: 'profiles'}],
      })
    )
  })

  it('contact_message et les tables de l’association ne sont jamais copiées', () => {
    const plan = planMemberCopyTables(exportPlan, {includeBoardThread: true})
    const tables = plan.tables.map((table) => table.table)

    expect(tables).not.toContain('contact_message')
    expect(tables).not.toContain('news')
    expect(tables).not.toContain('scheduled_job')
    expect(plan.excludedTables.map((entry) => entry.table)).toEqual(
      expect.arrayContaining(['contact_message', 'news', 'scheduled_job'])
    )
  })

  it('retire parcel.meter_number, état actuel de la parcelle (piège 6)', () => {
    const plan = planMemberCopyTables(exportPlan, {includeBoardThread: false})
    const parcel = plan.tables.find((table) => table.table === 'parcel')

    expect(parcel?.columns.map((column) => column.name)).toEqual([
      'id',
      'organization_id',
      'number',
    ])
    expect(plan.excludedColumns).toEqual(
      expect.arrayContaining([...MEMBER_COPY_EXCLUDED_COLUMNS])
    )
  })

  it('garde les tables rattachées avec leurs clés', () => {
    const plan = planMemberCopyTables(exportPlan, {includeBoardThread: false})

    expect(
      plan.tables.find((table) => table.table === 'campaign_recipient_profile')
        ?.keys
    ).toEqual([{column: 'member_profile_id', keySet: 'profiles'}])
  })

  it('échoue sur une table du plan d’export que le registre ne classe pas (défaut fermé)', () => {
    const plan = planExportTables([
      ...CATALOG,
      catalogTable('controle_s40', ['id', 'organization_id']),
    ])

    expect(() =>
      planMemberCopyTables(plan, {includeBoardThread: false})
    ).toThrow('controle_s40')
  })

  it('échoue sur une clé absente des colonnes de sa table', () => {
    const plan = planExportTables([
      catalogTable('member_profile', ['identifiant', 'organization_id']),
    ])

    expect(() =>
      planMemberCopyTables(plan, {includeBoardThread: false})
    ).toThrow(/member_profile.*id/)
  })
})

describe('aucun identifiant d’une fiche hors de la copie (M2, critère 4)', () => {
  const exportPlan = planExportTables(CATALOG)

  it('retire campaign_recipient.member_profile_id : une adresse partagée nommerait une autre fiche', () => {
    const plan = planMemberCopyTables(exportPlan, {includeBoardThread: true})
    const recipient = plan.tables.find(
      (table) => table.table === 'campaign_recipient'
    )

    expect(recipient?.columns.map((column) => column.name)).not.toContain(
      'member_profile_id'
    )
    const excluded = plan.excludedColumns.find(
      (entry) =>
        entry.table === 'campaign_recipient' &&
        entry.column === 'member_profile_id'
    )
    expect(excluded?.reason.trim()).not.toBe('')
  })

  const keys = keysOf({profiles: [PROFILE_1], accounts: [ACCOUNT]})

  it('vide member_role_event.member_profile_id quand la fiche n’est pas couverte (trace d’un proche sur la fiche du parent)', () => {
    const row = {
      id: 'e1',
      member_profile_id: OTHER_PROFILE,
      target_user_id: ACCOUNT,
    }

    expect(
      redactForeignProfileReferences('member_role_event', row, keys)
    ).toEqual({id: 'e1', member_profile_id: null, target_user_id: ACCOUNT})
    expect(row.member_profile_id).toBe(OTHER_PROFILE)
  })

  it('garde member_role_event.member_profile_id quand la fiche est couverte', () => {
    const row = {
      id: 'e2',
      member_profile_id: PROFILE_1,
      target_user_id: OTHER_ACCOUNT,
    }

    expect(
      redactForeignProfileReferences('member_role_event', row, keys)
    ).toEqual(row)
  })

  it('ne touche pas aux autres tables', () => {
    const row = {member_profile_id: PROFILE_1, campaign_recipient_id: 'r1'}

    expect(
      redactForeignProfileReferences('campaign_recipient_profile', row, keys)
    ).toBe(row)
  })
})
