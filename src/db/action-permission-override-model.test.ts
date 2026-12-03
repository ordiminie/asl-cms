import {getTableConfig} from 'drizzle-orm/pg-core'
import {describe, expect, it} from 'vitest'

import {actionPermissionOverride} from './models/action-permission-override-model'
import {organization, user} from './models/auth-model'

/**
 * Surcharges des droits par role (s37a, ADR 080). Vit hors de
 * `src/db/models/` : un fichier de test dans ce dossier casse drizzle-kit
 * (voir `rls-inventory.test.ts`).
 */
describe('action_permission_override (s37a, ADR 080)', () => {
  const config = getTableConfig(actionPermissionOverride)
  const column = (name: string) => config.columns.find((c) => c.name === name)
  const foreignKeyOn = (name: string) =>
    config.foreignKeys.find((fk) =>
      fk.reference().columns.some((c) => c.name === name)
    )
  const targetOf = (name: string) => {
    const reference = foreignKeyOn(name)?.reference()
    return reference && getTableConfig(reference.foreignTable).name
  }

  it('porte les colonnes de l’ADR, rien de plus', () => {
    expect(config.name).toBe('action_permission_override')
    expect(config.columns.map((c) => c.name).sort()).toEqual(
      [
        'organization_id',
        'action_id',
        'role',
        'allowed',
        'updated_at',
        'updated_by',
      ].sort()
    )
    for (const name of [
      'organization_id',
      'action_id',
      'role',
      'allowed',
      'updated_at',
    ]) {
      expect(column(name)?.notNull, name).toBe(true)
    }
    expect(column('updated_by')?.notNull).toBe(false)
    expect(column('allowed')?.columnType).toBe('PgBoolean')
  })

  it('une ligne par association, action et role', () => {
    expect(
      config.primaryKeys.map((key) => key.columns.map((c) => c.name))
    ).toEqual([['organization_id', 'action_id', 'role']])
  })

  it('rattache la ligne a son association et a son auteur', () => {
    expect(targetOf('organization_id')).toBe(getTableConfig(organization).name)
    expect(foreignKeyOn('organization_id')?.onDelete).toBe('cascade')
    expect(targetOf('updated_by')).toBe(getTableConfig(user).name)
    expect(foreignKeyOn('updated_by')?.onDelete).toBe('set null')
  })

  it('refuse toute ligne pour la presidence', () => {
    expect(config.checks.map((c) => c.name)).toEqual([
      'action_permission_override_role_not_owner_check',
    ])
  })
})
