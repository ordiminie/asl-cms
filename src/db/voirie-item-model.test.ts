import {getTableConfig} from 'drizzle-orm/pg-core'
import {describe, expect, it} from 'vitest'

import {associationCategory} from './models/association-category-model'
import {organization} from './models/auth-model'
import {voirieItem, voirieItemKindEnum} from './models/voirie-item-model'

/**
 * Chemins et portails de la voirie (s34, ADR 082). Vit hors de
 * `src/db/models/` : un fichier de test dans ce dossier casse drizzle-kit
 * (voir `rls-inventory.test.ts`).
 */
describe('voirie_item (s34, ADR 082)', () => {
  const config = getTableConfig(voirieItem)
  const column = (name: string) => config.columns.find((c) => c.name === name)
  const foreignKeyOn = (name: string) =>
    config.foreignKeys.find((fk) =>
      fk.reference().columns.some((c) => c.name === name)
    )

  it('porte les colonnes de l ADR 082, et elles seules', () => {
    expect(config.name).toBe('voirie_item')
    expect(config.columns.map((c) => c.name).sort()).toEqual(
      [
        'id',
        'organization_id',
        'kind',
        'name',
        'status_id',
        'message',
        'rank',
        'created_at',
        'updated_at',
      ].sort()
    )
  })

  it('distingue les chemins des portails par un énuméré fermé', () => {
    expect(voirieItemKindEnum.enumName).toBe('voirie_item_kind')
    expect(voirieItemKindEnum.enumValues).toEqual(['path', 'gate'])
  })

  it('exige association, type, nom, statut et rang ; le message est facultatif', () => {
    for (const name of [
      'organization_id',
      'kind',
      'name',
      'status_id',
      'rank',
      'created_at',
      'updated_at',
    ]) {
      expect(column(name)?.notNull, name).toBe(true)
    }
    expect(column('message')?.notNull).toBe(false)
  })

  it('ne pointe que vers l association et un statut, sans lien portail → chemin', () => {
    const targets = config.foreignKeys.map(
      (fk) => getTableConfig(fk.reference().foreignTable).name
    )

    expect(targets.sort()).toEqual(
      [
        getTableConfig(associationCategory).name,
        getTableConfig(organization).name,
      ].sort()
    )
  })

  it('supprime les éléments avec leur association (cascade)', () => {
    expect(foreignKeyOn('organization_id')?.onDelete).toBe('cascade')
  })

  it('refuse la suppression d un statut porté (RESTRICT)', () => {
    expect(foreignKeyOn('status_id')?.onDelete).toBe('restrict')
  })

  it('indexe l ordre d une liste, sans unicité du rang', () => {
    const index = config.indexes.find(
      (i) => i.config.name === 'voirie_item_organization_kind_rank_idx'
    )

    expect(
      index?.config.columns.map((c) => ('name' in c ? c.name : null))
    ).toEqual(['organization_id', 'kind', 'rank'])
    expect(index?.config.unique).toBe(false)
  })
})
