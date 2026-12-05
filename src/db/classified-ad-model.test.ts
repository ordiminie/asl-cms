import {getTableConfig} from 'drizzle-orm/pg-core'
import {describe, expect, it} from 'vitest'

import {associationCategory} from './models/association-category-model'
import {organization} from './models/auth-model'
import {
  classifiedAd,
  classifiedAdStatusEnum,
} from './models/classified-ad-model'
import {memberProfile} from './models/member-profile-model'

/**
 * Petites annonces entre membres (s35a). Vit hors de `src/db/models/` : un
 * fichier de test dans ce dossier casse drizzle-kit (voir
 * `rls-inventory.test.ts`).
 */
describe('classified_ad (s35a)', () => {
  const config = getTableConfig(classifiedAd)
  const column = (name: string) => config.columns.find((c) => c.name === name)
  const foreignKeyOn = (name: string) =>
    config.foreignKeys.find((fk) =>
      fk.reference().columns.some((c) => c.name === name)
    )

  it('porte les colonnes du plan, modération comprise, et elles seules', () => {
    expect(config.name).toBe('classified_ad')
    expect(config.columns.map((c) => c.name).sort()).toEqual(
      [
        'id',
        'organization_id',
        'member_id',
        'category_id',
        'title',
        'body',
        'contact_phone',
        'contact_email',
        'status',
        'rejection_reason',
        'rejected_at',
        'resubmitted_at',
        'edited_by_board',
        'submitted_at',
        'published_at',
        'updated_at',
      ].sort()
    )
  })

  it('porte les trois statuts du workflow', () => {
    expect(classifiedAdStatusEnum.enumName).toBe('classified_ad_status')
    expect(classifiedAdStatusEnum.enumValues).toEqual([
      'pending',
      'published',
      'rejected',
    ])
  })

  it('exige l association, la fiche, la catégorie, le titre, le texte et le statut', () => {
    for (const name of [
      'organization_id',
      'member_id',
      'category_id',
      'title',
      'body',
      'status',
      'edited_by_board',
      'submitted_at',
      'updated_at',
    ]) {
      expect(column(name)?.notNull, name).toBe(true)
    }
    expect(column('edited_by_board')?.default).toBe(false)
    expect(column('status')?.default).toBe('pending')
  })

  it('laisse nullables les coordonnées et les traces de modération', () => {
    for (const name of [
      'contact_phone',
      'contact_email',
      'rejection_reason',
      'rejected_at',
      'resubmitted_at',
      'published_at',
    ]) {
      expect(column(name)?.notNull, name).toBe(false)
    }
  })

  it('n a aucune colonne vers le compte qui décide (D6)', () => {
    const targets = config.foreignKeys.map(
      (fk) => getTableConfig(fk.reference().foreignTable).name
    )

    expect(targets.sort()).toEqual(
      [
        getTableConfig(associationCategory).name,
        getTableConfig(memberProfile).name,
        getTableConfig(organization).name,
      ].sort()
    )
  })

  it('supprime les annonces avec leur association (cascade)', () => {
    expect(foreignKeyOn('organization_id')?.onDelete).toBe('cascade')
  })

  it('refuse la suppression d une fiche ou d une catégorie portant des annonces (RESTRICT)', () => {
    expect(foreignKeyOn('member_id')?.onDelete).toBe('restrict')
    expect(foreignKeyOn('category_id')?.onDelete).toBe('restrict')
  })

  it('exige au moins une coordonnée en base (CHECK)', () => {
    expect(config.checks.map((c) => c.name)).toEqual([
      'classified_ad_contact_required_check',
    ])
  })

  it('indexe la page des annonces publiées, plus récentes d abord', () => {
    const index = config.indexes.find(
      (i) => i.config.name === 'classified_ad_organization_status_published_idx'
    )

    expect(
      index?.config.columns.map((c) => ('name' in c ? c.name : null))
    ).toEqual(['organization_id', 'status', 'published_at'])
  })
})
