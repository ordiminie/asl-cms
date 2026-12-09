import {getTableConfig} from 'drizzle-orm/pg-core'
import {describe, expect, it} from 'vitest'

import {organization, user} from './models/auth-model'
import {dataExport, dataExportStatusEnum} from './models/data-export-model'

/**
 * État de l'export des données d'une association (s38, ADR 086 §1) : une ligne
 * par association. Vit hors de `src/db/models/` (voir `rls-inventory.test.ts`).
 */
describe('data_export (s38, ADR 086)', () => {
  const config = getTableConfig(dataExport)
  const column = (name: string) => config.columns.find((c) => c.name === name)

  it('porte les colonnes de l ADR 086, et elles seules', () => {
    expect(config.name).toBe('data_export')
    expect(config.columns.map((c) => c.name).sort()).toEqual(
      [
        'organization_id',
        'generation_id',
        'status',
        'requested_by_user_id',
        'requested_at',
        'started_at',
        'heartbeat_at',
        'ready_at',
        'failed_at',
        'expires_at',
        'byte_size',
      ].sort()
    )
  })

  it('a l association pour clé primaire : une archive au plus par association', () => {
    expect(column('organization_id')?.primary).toBe(true)
  })

  it('porte une génération unique, un statut et une date de demande obligatoires', () => {
    expect(column('generation_id')?.notNull).toBe(true)
    expect(column('generation_id')?.isUnique).toBe(true)
    expect(column('status')?.notNull).toBe(true)
    expect(column('requested_at')?.notNull).toBe(true)
  })

  it('laisse facultatifs le demandeur, les dates d étape et la taille', () => {
    for (const name of [
      'requested_by_user_id',
      'started_at',
      'heartbeat_at',
      'ready_at',
      'failed_at',
      'expires_at',
      'byte_size',
    ]) {
      expect(column(name)?.notNull, name).toBe(false)
    }
  })

  it('date chaque étape avec son fuseau', () => {
    for (const name of [
      'requested_at',
      'started_at',
      'heartbeat_at',
      'ready_at',
      'failed_at',
      'expires_at',
    ]) {
      expect(column(name)?.getSQLType(), name).toBe('timestamp with time zone')
    }
  })

  it('compte la taille en bigint, lue comme un nombre', () => {
    expect(column('byte_size')?.getSQLType()).toBe('bigint')
    expect(column('byte_size')?.dataType).toBe('number')
  })

  it('porte les cinq statuts de l ADR 086', () => {
    expect(dataExportStatusEnum.enumName).toBe('data_export_status')
    expect(dataExportStatusEnum.enumValues).toEqual([
      'requested',
      'running',
      'ready',
      'failed',
      'expired',
    ])
  })

  it('suit son association (cascade) et oublie un demandeur supprimé (set null)', () => {
    expect(config.foreignKeys).toHaveLength(2)

    const byTable = (table: unknown) =>
      config.foreignKeys.find(
        (fk) =>
          getTableConfig(fk.reference().foreignTable).name ===
          getTableConfig(table as typeof organization).name
      )

    expect(byTable(organization)?.onDelete).toBe('cascade')
    expect(byTable(user)?.onDelete).toBe('set null')
  })
})
