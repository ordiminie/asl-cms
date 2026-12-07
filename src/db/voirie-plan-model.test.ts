import {getTableConfig} from 'drizzle-orm/pg-core'
import {describe, expect, it} from 'vitest'

import {organization} from './models/auth-model'
import {voiriePlan} from './models/voirie-plan-model'

/**
 * Plan des voiries, une ligne par association (s34, ADR 082 §3). Vit hors de
 * `src/db/models/` (voir `rls-inventory.test.ts`).
 */
describe('voirie_plan (s34, ADR 082)', () => {
  const config = getTableConfig(voiriePlan)
  const column = (name: string) => config.columns.find((c) => c.name === name)

  it('porte les colonnes de l ADR 082, et elles seules', () => {
    expect(config.name).toBe('voirie_plan')
    expect(config.columns.map((c) => c.name).sort()).toEqual(
      ['organization_id', 'image_key', 'byte_size', 'uploaded_at'].sort()
    )
  })

  it('a l association pour clé primaire : un plan au plus par association', () => {
    expect(column('organization_id')?.primary).toBe(true)
  })

  it('exige la clé, le poids et la date de dépôt', () => {
    for (const name of ['image_key', 'byte_size', 'uploaded_at']) {
      expect(column(name)?.notNull, name).toBe(true)
    }
  })

  it('supprime le plan avec son association (cascade), sans autre lien', () => {
    expect(config.foreignKeys).toHaveLength(1)
    const foreignKey = config.foreignKeys[0]
    expect(getTableConfig(foreignKey.reference().foreignTable).name).toBe(
      getTableConfig(organization).name
    )
    expect(foreignKey.onDelete).toBe('cascade')
  })
})
