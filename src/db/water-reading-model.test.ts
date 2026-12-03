import {getTableConfig} from 'drizzle-orm/pg-core'
import {describe, expect, it} from 'vitest'

import {organization} from './models/auth-model'
import {parcel} from './models/parcel-model'
import {waterReading} from './models/water-reading-model'

/**
 * Relevés d'eau (s17, ADR 079). Vit hors de `src/db/models/` : un fichier de
 * test dans ce dossier casse drizzle-kit (voir `rls-inventory.test.ts`).
 */
describe('water_reading (s17, ADR 079)', () => {
  const config = getTableConfig(waterReading)
  const column = (name: string) => config.columns.find((c) => c.name === name)
  const foreignKeyOn = (name: string) =>
    config.foreignKeys.find((fk) =>
      fk.reference().columns.some((c) => c.name === name)
    )
  const targetOf = (name: string) => {
    const reference = foreignKeyOn(name)?.reference()
    return reference && getTableConfig(reference.foreignTable).name
  }

  it('porte les colonnes de l’ADR, sans propriétaire ni consommation', () => {
    expect(config.name).toBe('water_reading')
    expect(config.columns.map((c) => c.name).sort()).toEqual(
      [
        'id',
        'organization_id',
        'parcel_id',
        'meter_number',
        'read_on',
        'index_value',
        'is_estimated',
        'created_at',
      ].sort()
    )
    for (const name of config.columns.map((c) => c.name)) {
      expect(column(name)?.notNull, name).toBe(true)
    }
  })

  it('date le relevé sans heure, en index entier, marque estimée fausse par défaut', () => {
    expect(column('read_on')?.columnType).toBe('PgDateString')
    expect(column('index_value')?.columnType).toBe('PgInteger')
    expect(column('is_estimated')?.columnType).toBe('PgBoolean')
    expect(column('is_estimated')?.default).toBe(false)
  })

  it('rattache le relevé à la parcelle sans ricochet', () => {
    expect(targetOf('organization_id')).toBe(getTableConfig(organization).name)
    expect(foreignKeyOn('organization_id')?.onDelete).toBe('cascade')
    expect(targetOf('parcel_id')).toBe(getTableConfig(parcel).name)
    expect(foreignKeyOn('parcel_id')?.onDelete).toBe('restrict')
  })

  it('un relevé par compteur et par date dans une association', () => {
    expect(
      config.uniqueConstraints.map((constraint) => ({
        name: constraint.name,
        columns: constraint.columns.map((c) => c.name),
      }))
    ).toEqual([
      {
        name: 'water_reading_organization_meter_read_on_unique',
        columns: ['organization_id', 'meter_number', 'read_on'],
      },
    ])
  })

  it('indexe la lecture par parcelle et date, refuse un index négatif', () => {
    const byParcel = config.indexes.find(
      (candidate) =>
        candidate.config.name === 'water_reading_parcel_read_on_idx'
    )
    expect(byParcel?.config.columns.map((c) => 'name' in c && c.name)).toEqual([
      'parcel_id',
      'read_on',
    ])
    expect(config.checks.map((c) => c.name)).toEqual([
      'water_reading_index_value_check',
    ])
  })
})
