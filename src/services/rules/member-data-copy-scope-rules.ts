import type {ExportRow} from '../types/domain/data-export-types'
import type {ProfileAccess} from '../types/domain/member-profile-access-types'
import type {
  ExportExcludedColumn,
  ExportExcludedTable,
  ExportPlan,
  PlannedExportTable,
} from './data-export-inventory-rules'

/**
 * Portée de la copie des données d'un membre (s40, ADR 088). Règles
 * **pures**, sans `server-only` : le test des sources les lit sans base.
 *
 * Le registre `MEMBER_COPY_TABLE_SCOPES` classe **chaque** table sous RLS
 * forcée : rattachée à un membre par une ou plusieurs clés (en OU), fil privé
 * du bureau (s24), ou hors copie avec son motif. Une table non classée fait
 * échouer la copie (défaut fermé) et le test des sources.
 */

/** Les ensembles de clés résolus pour une copie (fiches, compte, puis dérivés). */
export const MEMBER_COPY_KEY_SETS = [
  'profiles',
  'accounts',
  'parcels',
  'waterReadings',
  'invoices',
  'documents',
  'incidentReports',
  'campaigns',
  'campaignRecipients',
  'recipientGroups',
] as const

export type MemberCopyKeySet = (typeof MEMBER_COPY_KEY_SETS)[number]

/** Une colonne de rattachement et l'ensemble de clés qui la borne. */
export type MemberCopyKey = {column: string; keySet: MemberCopyKeySet}

export type MemberCopyTableScope =
  | {table: string; scope: 'attached'; keys: readonly MemberCopyKey[]}
  | {
      table: string
      scope: 'boardThread'
      keys: readonly MemberCopyKey[]
      reason: string
    }
  | {table: string; scope: 'outOfCopy'; reason: string}

export type MemberCopyKeys = Readonly<
  Record<MemberCopyKeySet, readonly string[]>
>

/** Des ensembles de clés vides : rien n'est rattaché. */
export const emptyMemberCopyKeys = (): MemberCopyKeys =>
  Object.fromEntries(
    MEMBER_COPY_KEY_SETS.map((keySet) => [keySet, [] as string[]])
  ) as unknown as MemberCopyKeys

const byProfile = (column: string): readonly MemberCopyKey[] => [
  {column, keySet: 'profiles'},
]
const byAccount = (column: string): readonly MemberCopyKey[] => [
  {column, keySet: 'accounts'},
]
const byId = (keySet: MemberCopyKeySet): readonly MemberCopyKey[] => [
  {column: 'id', keySet},
]

const TECHNICAL =
  'Table technique : aucune donnée d’un membre, ou son objet métier est copié par sa table d’origine.'
const ASSOCIATION =
  'Donnée de l’association, pas d’un membre : elle figure dans l’export de l’association.'

/** Le registre de portée (D11) : chaque table sous RLS forcée y est classée. */
export const MEMBER_COPY_TABLE_SCOPES: readonly MemberCopyTableScope[] = [
  {table: 'member_profile', scope: 'attached', keys: byId('profiles')},
  {
    table: 'member_profile_email',
    scope: 'attached',
    keys: byProfile('member_profile_id'),
  },
  {
    table: 'member_profile_account',
    scope: 'attached',
    keys: byProfile('member_profile_id'),
  },
  {
    table: 'parcel_ownership',
    scope: 'attached',
    keys: byProfile('member_profile_id'),
  },
  {table: 'parcel', scope: 'attached', keys: byId('parcels')},
  {table: 'water_reading', scope: 'attached', keys: byId('waterReadings')},
  {table: 'member_invoice', scope: 'attached', keys: byId('invoices')},
  {table: 'member_document', scope: 'attached', keys: byId('documents')},
  {table: 'member_question', scope: 'attached', keys: byProfile('member_id')},
  {table: 'incident_report', scope: 'attached', keys: byId('incidentReports')},
  {
    table: 'incident_report_event',
    scope: 'attached',
    keys: [{column: 'report_id', keySet: 'incidentReports'}],
  },
  {table: 'classified_ad', scope: 'attached', keys: byProfile('member_id')},
  {table: 'campaign', scope: 'attached', keys: byId('campaigns')},
  {
    table: 'campaign_recipient',
    scope: 'attached',
    keys: byId('campaignRecipients'),
  },
  {
    table: 'campaign_recipient_profile',
    scope: 'attached',
    keys: byProfile('member_profile_id'),
  },
  {
    table: 'campaign_letter_profile',
    scope: 'attached',
    keys: byProfile('member_profile_id'),
  },
  {table: 'recipient_group', scope: 'attached', keys: byId('recipientGroups')},
  {
    table: 'recipient_group_member',
    scope: 'attached',
    keys: byProfile('member_profile_id'),
  },
  {
    table: 'member_role_event',
    scope: 'attached',
    keys: [
      {column: 'member_profile_id', keySet: 'profiles'},
      {column: 'target_user_id', keySet: 'accounts'},
    ],
  },
  {
    table: 'impersonation_event',
    scope: 'attached',
    keys: byAccount('target_user_id'),
  },
  {
    table: 'member_invitation_state',
    scope: 'attached',
    keys: byAccount('user_id'),
  },
  {table: 'user_submissions', scope: 'attached', keys: byAccount('user_id')},
  {
    table: 'member_note',
    scope: 'boardThread',
    keys: byProfile('member_profile_id'),
    reason:
      'Notes et échanges consignés par le bureau (s24) : ils ne figurent pas dans la copie demandée en ligne ; le bureau les remet sur demande.',
  },
  {
    table: 'member_data_copy',
    scope: 'outOfCopy',
    reason:
      'Trace des demandes de copie tenue par le bureau ; elle figure dans l’export de l’association.',
  },
  {
    table: 'contact_message',
    scope: 'outOfCopy',
    reason:
      'Messages du formulaire de contact : aucun lien à une fiche, et une adresse email n’identifie jamais un membre.',
  },
  ...[
    'scheduled_job',
    'rate_limit_event',
    'email_send_budget',
    'deferred_email',
    'billing_sync_state',
    'invoice_status_alert',
    'data_export',
  ].map((table) => ({table, scope: 'outOfCopy' as const, reason: TECHNICAL})),
  ...[
    'campaign_part',
    'unpaid_reminder',
    'page',
    'content_block',
    'menu_item',
    'news',
    'board_member',
    'water_analysis',
    'association_category',
    'shared_document',
    'document_template',
    'voirie_item',
    'voirie_plan',
    'organization_setting',
    'action_permission_override',
  ].map((table) => ({
    table,
    scope: 'outOfCopy' as const,
    reason: ASSOCIATION,
  })),
]

/** Colonnes propres à la copie (choix 9), en plus des exclusions de s38. */
export const MEMBER_COPY_EXCLUDED_COLUMNS: readonly ExportExcludedColumn[] = [
  {
    table: 'parcel',
    column: 'meter_number',
    reason:
      'Compteur actuel de la parcelle, qui peut être celui d’un acquéreur ; le compteur à la date de chaque relevé est dans water_reading.',
  },
  {
    table: 'campaign_recipient',
    column: 'member_profile_id',
    reason:
      'Une adresse partagée par plusieurs fiches n’en nomme qu’une, peut-être celle d’un autre membre ; les fiches de chaque destinataire sont dans campaign_recipient_profile.',
  },
]

/**
 * Colonnes qui désignent une fiche sans borner la ligne (M2, critère 4) : la
 * ligne entre par une autre clé, la fiche peut être hors de la copie. Elles
 * sont vidées quand la fiche n'est pas couverte.
 */
export const MEMBER_COPY_FOREIGN_PROFILE_COLUMNS: readonly {
  table: string
  column: string
}[] = [{table: 'member_role_event', column: 'member_profile_id'}]

/**
 * La ligne à écrire, sans identifiant d'une fiche hors de la copie : chaque
 * colonne de {@link MEMBER_COPY_FOREIGN_PROFILE_COLUMNS} qui désigne une fiche
 * non couverte est vidée. La ligne d'origine n'est pas modifiée.
 */
export const redactForeignProfileReferences = (
  table: string,
  row: ExportRow,
  keys: MemberCopyKeys
): ExportRow => {
  const foreign = MEMBER_COPY_FOREIGN_PROFILE_COLUMNS.filter(
    (entry) =>
      entry.table === table &&
      typeof row[entry.column] === 'string' &&
      !keys.profiles.includes(row[entry.column] as string)
  )
  if (foreign.length === 0) return row
  return {
    ...row,
    ...Object.fromEntries(foreign.map((entry) => [entry.column, null])),
  }
}

/** Une fiche reliée au compte demandeur, avec son état d'accès du jour. */
export type LinkedProfileForCopy = {
  id: string
  isHolder: boolean
  access: ProfileAccess
}

/** Une fiche couverte et sa coupure : rien de daté ce jour ou après. */
export type CoveredProfile = {id: string; cutoffDay: string | null}

/**
 * Les fiches de la copie en ligne (D3, A3) : celles dont le compte est
 * l'adresse **titulaire** et que l'espace sert encore ; une fiche en délai
 * est coupée au jour de la vente (`isBeforeSale`, ADR 075 §5).
 */
export const onlineCopyProfilesOf = (
  linked: readonly LinkedProfileForCopy[]
): CoveredProfile[] =>
  linked
    .filter((profile) => profile.isHolder && profile.access.status !== 'closed')
    .map(({id, access}) => ({
      id,
      cutoffDay: access.status === 'grace' ? access.soldOn : null,
    }))

/**
 * Les fiches de la copie du bureau (D4) : la fiche ouverte, puis les autres
 * fiches du même compte titulaire, closes comprises, sans coupure.
 */
export const bureauCopyProfilesOf = (input: {
  subjectProfileId: string
  holderProfileIds: readonly string[]
}): CoveredProfile[] => [
  {id: input.subjectProfileId, cutoffDay: null},
  ...[...new Set(input.holderProfileIds)]
    .filter((id) => id !== input.subjectProfileId)
    .sort()
    .map((id) => ({id, cutoffDay: null})),
]

/** Une table de la copie : son plan d'export et ses clés de rattachement. */
export type PlannedMemberCopyTable = PlannedExportTable & {
  keys: readonly MemberCopyKey[]
}

export type MemberCopyPlan = {
  tables: PlannedMemberCopyTable[]
  excludedTables: ExportExcludedTable[]
  excludedColumns: ExportExcludedColumn[]
  undeclaredSensitiveColumns: {table: string; column: string}[]
}

const assertReason = (table: string, reason: string): void => {
  if (!reason.trim()) {
    throw new Error(`Motif vide pour la table ${table} (copie de membre)`)
  }
}

const assertKeyColumns = (
  table: PlannedExportTable,
  keys: readonly MemberCopyKey[]
): void => {
  for (const key of keys) {
    if (!table.columns.some((column) => column.name === key.column)) {
      throw new Error(
        `Clé de copie ${table.table}.${key.column} absente des colonnes de la table`
      )
    }
  }
}

const keepColumns = (
  table: PlannedExportTable,
  excludedColumns: readonly ExportExcludedColumn[]
) => {
  const excluded = excludedColumns.filter(
    (entry) =>
      entry.table === table.table &&
      table.columns.some((column) => column.name === entry.column)
  )
  return {
    columns: table.columns.filter(
      (column) => !excluded.some((entry) => entry.column === column.name)
    ),
    excluded,
  }
}

/**
 * Le plan de la copie à partir du plan d'export de s38 (D12) : chaque table
 * exportée est classée par le registre ; le fil s24 n'entre que dans la copie
 * du bureau ; `parcel.meter_number` est retirée. Une table exportée non
 * classée, ou une clé absente de ses colonnes, fait échouer en la nommant.
 */
export const planMemberCopyTables = (
  exportPlan: ExportPlan,
  options: {includeBoardThread: boolean},
  registry: readonly MemberCopyTableScope[] = MEMBER_COPY_TABLE_SCOPES,
  excludedColumns: readonly ExportExcludedColumn[] = MEMBER_COPY_EXCLUDED_COLUMNS
): MemberCopyPlan => {
  const plan: MemberCopyPlan = {
    tables: [],
    excludedTables: [...exportPlan.excludedTables],
    excludedColumns: [],
    undeclaredSensitiveColumns: [],
  }

  for (const table of exportPlan.tables) {
    const entry = registry.find((scope) => scope.table === table.table)
    if (!entry) {
      throw new Error(
        `Table ${table.table} non classée dans MEMBER_COPY_TABLE_SCOPES : la copie de membre refuse de l’écrire`
      )
    }
    if (entry.scope !== 'attached') assertReason(entry.table, entry.reason)
    if (
      entry.scope === 'outOfCopy' ||
      (entry.scope === 'boardThread' && !options.includeBoardThread)
    ) {
      plan.excludedTables.push({table: entry.table, reason: entry.reason})
      continue
    }
    assertKeyColumns(table, entry.keys)
    const kept = keepColumns(table, excludedColumns)
    plan.excludedColumns.push(
      ...exportPlan.excludedColumns.filter(
        (column) => column.table === table.table
      ),
      ...kept.excluded
    )
    plan.undeclaredSensitiveColumns.push(
      ...exportPlan.undeclaredSensitiveColumns.filter(
        (column) => column.table === table.table
      )
    )
    plan.tables.push({...table, columns: kept.columns, keys: entry.keys})
  }

  return plan
}

/**
 * Défense en profondeur (choix 13) : une ligne n'est écrite que si l'une de
 * ses clés de rattachement est dans son ensemble résolu. Sinon la génération
 * échoue, en nommant la table et ses clés, sans écrire la ligne.
 */
export const assertRowInMemberScope = (
  table: {table: string; keys: readonly MemberCopyKey[]},
  row: ExportRow,
  keys: MemberCopyKeys
): void => {
  const inScope = table.keys.some((key) => {
    const value = row[key.column]
    return typeof value === 'string' && keys[key.keySet].includes(value)
  })
  if (!inScope) {
    const columns = table.keys.map((key) => key.column).join(', ')
    throw new Error(
      `Copie interrompue : une ligne de ${table.table} est hors de la portée du membre (clé ${columns})`
    )
  }
}

/** Les tables forcées absentes du registre, triées (test des sources). */
export const findUnclassifiedMemberCopyTables = (
  forcedTables: readonly string[],
  registry: readonly MemberCopyTableScope[] = MEMBER_COPY_TABLE_SCOPES
): string[] =>
  [...new Set(forcedTables)]
    .filter((table) => !registry.some((entry) => entry.table === table))
    .sort()

/** Les tables classées qui ne sont plus forcées (classement périmé). */
export const findStaleMemberCopyClassifications = (
  forcedTables: readonly string[],
  registry: readonly MemberCopyTableScope[] = MEMBER_COPY_TABLE_SCOPES
): string[] =>
  registry
    .map((entry) => entry.table)
    .filter((table) => !forcedTables.includes(table))
    .sort()

/** Le message d'échec du test des sources, table par table. */
export const formatUnclassifiedMemberCopyTablesReport = (
  tables: readonly string[],
  modelFileOf: (table: string) => string | undefined
): string =>
  [
    `Tables sous RLS forcée non classées pour la copie de membre (${tables.length}) :`,
    ...tables.map(
      (table) =>
        `- ${table} — ${modelFileOf(table) ?? 'fichier de modèle introuvable'}`
    ),
    'Pour chacune : la rattacher avec sa clé, la classer fil du bureau, ou hors copie avec son motif (src/services/rules/member-data-copy-scope-rules.ts, ADR 088).',
  ].join('\n')
