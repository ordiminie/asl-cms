import {and, asc, eq, inArray, isNotNull, or, SQL, sql} from 'drizzle-orm'

import {invitation, member, user} from '@/db/models/auth-model'
import {memberProfileAccount} from '@/db/models/member-profile-account-model'
import {getDb} from '@/db/tenant-scope'
import type {
  ExportAccountRow,
  ExportCatalogColumn,
  ExportCatalogTable,
  ExportInvitationRow,
  ExportRow,
} from '@/services/types/domain/data-export-types'

/**
 * Sources de l'export des données (s38, ADR 084). L'inventaire vient du
 * catalogue Postgres ; chaque table se lit par pages, **sous `withTenant`**
 * posé par l'appelant : la RLS forcée filtre, y compris `content_block`.
 * Les sources du plan identité (`member`, `invitation`, `user`) ne sont pas
 * sous RLS : elles sont filtrées explicitement par `organization_id`.
 */

type CatalogRow = {
  table_name: string
  column_name: string
  data_type: string
  not_null: boolean
  key_position: number | null
}

const groupCatalogRows = (rows: CatalogRow[]): ExportCatalogTable[] => {
  const tables = new Map<
    string,
    {columns: ExportCatalogColumn[]; keys: {name: string; position: number}[]}
  >()
  for (const row of rows) {
    const entry = tables.get(row.table_name) ?? {columns: [], keys: []}
    entry.columns.push({
      name: row.column_name,
      type: row.data_type,
      notNull: row.not_null,
    })
    if (row.key_position !== null) {
      entry.keys.push({name: row.column_name, position: row.key_position})
    }
    tables.set(row.table_name, entry)
  }
  return [...tables.entries()].map(([table, entry]) => ({
    table,
    columns: entry.columns,
    primaryKey: [...entry.keys]
      .sort((left, right) => left.position - right.position)
      .map((key) => key.name),
  }))
}

/**
 * Les tables du schéma `public` sous RLS forcée, colonnes dans l'ordre de
 * déclaration, clé primaire dans l'ordre de la clé (ADR 084 §1).
 */
export const listForcedRlsTablesDao = async (): Promise<
  ExportCatalogTable[]
> => {
  const result = await getDb().execute<CatalogRow>(sql`
    select c.relname as table_name,
           a.attname as column_name,
           format_type(a.atttypid, a.atttypmod) as data_type,
           a.attnotnull as not_null,
           array_position(i.indkey::int2[], a.attnum) as key_position
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      join pg_attribute a on a.attrelid = c.oid
       and a.attnum > 0
       and not a.attisdropped
      left join pg_index i on i.indrelid = c.oid and i.indisprimary
     where n.nspname = 'public'
       and c.relkind = 'r'
       and c.relforcerowsecurity
     order by c.relname, a.attnum`)
  return groupCatalogRows(result.rows)
}

export type ReadTablePageInput = {
  table: string
  columns: readonly ExportCatalogColumn[]
  primaryKey: readonly string[]
  /** Valeurs de clé de la dernière ligne lue ; `null` : première page. */
  after: readonly unknown[] | null
  limit: number
}

/**
 * `pg` rend une colonne `date` comme un `Date` à minuit **local** : relue en
 * texte, elle reste le jour écrit en base.
 */
const selectedColumnOf = (column: ExportCatalogColumn): SQL =>
  column.type === 'date'
    ? sql`${sql.identifier(column.name)}::text as ${sql.identifier(column.name)}`
    : sql`${sql.identifier(column.name)}`

/**
 * Une page de lignes d'une table, en pagination par clé primaire
 * (comparaison de tuple). Les identifiants viennent du catalogue et sont
 * cités ; aucune valeur n'est interpolée.
 */
export const readTablePageDao = async (
  input: ReadTablePageInput
): Promise<ExportRow[]> => {
  const keys = sql.join(
    input.primaryKey.map((key) => sql.identifier(key)),
    sql`, `
  )
  const columns = sql.join(input.columns.map(selectedColumnOf), sql`, `)
  const after = input.after
    ? sql` where (${keys}) > (${sql.join(
        input.after.map((value) => sql`${value}`),
        sql`, `
      )})`
    : sql``
  const result = await getDb().execute<ExportRow>(
    sql`select ${columns} from ${sql.identifier(input.table)}${after} order by ${keys} limit ${input.limit}`
  )
  return result.rows
}

/**
 * Les comptes rattachés à l'association : ceux qui y ont un rôle (`member`)
 * et ceux liés à une de ses fiches (`member_profile_account`, sous RLS : à
 * lire dans `withTenant`). Un compte membre de deux associations n'apporte
 * que son rattachement à celle-ci.
 */
export const listAssociationAccountsDao = async (
  organizationId: string
): Promise<ExportAccountRow[]> => {
  const linkedUserIds = getDb()
    .select({userId: memberProfileAccount.userId})
    .from(memberProfileAccount)
    .where(eq(memberProfileAccount.organizationId, organizationId))

  return getDb()
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: member.role,
      memberOrganizationId: member.organizationId,
    })
    .from(user)
    .leftJoin(
      member,
      and(eq(member.userId, user.id), eq(member.organizationId, organizationId))
    )
    .where(or(isNotNull(member.id), inArray(user.id, linkedUserIds)))
    .orderBy(asc(user.id))
}

/** Les invitations Better Auth de l'association, sans leur identifiant. */
export const listAssociationInvitationsDao = async (
  organizationId: string
): Promise<ExportInvitationRow[]> =>
  getDb()
    .select({
      organizationId: invitation.organizationId,
      email: invitation.email,
      role: invitation.role,
      status: invitation.status,
      createdAt: invitation.createdAt,
      expiresAt: invitation.expiresAt,
      inviterId: invitation.inviterId,
    })
    .from(invitation)
    .where(eq(invitation.organizationId, organizationId))
    .orderBy(asc(invitation.createdAt), asc(invitation.email))
