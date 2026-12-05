import {describe, expect, it} from 'vitest'

import {
  canDeleteClassifiedAd,
  groupPublishedClassifiedAds,
  nextClassifiedAdStatus,
} from './classified-ad-rules'

describe('nextClassifiedAdStatus — transitions (D17)', () => {
  it('publie une annonce en attente, telle quelle ou modifiée', () => {
    expect(nextClassifiedAdStatus('pending', {kind: 'accept'})).toBe(
      'published'
    )
    expect(nextClassifiedAdStatus('pending', {kind: 'accept_edited'})).toBe(
      'published'
    )
  })

  it('rejette une annonce en attente avec un motif, jamais sans', () => {
    expect(
      nextClassifiedAdStatus('pending', {kind: 'reject', reason: 'Hors sujet'})
    ).toBe('rejected')
    expect(
      nextClassifiedAdStatus('pending', {kind: 'reject', reason: '   '})
    ).toBeNull()
  })

  it('remet en attente une annonce rejetée corrigée par son auteur', () => {
    expect(nextClassifiedAdStatus('rejected', {kind: 'resubmit'})).toBe(
      'pending'
    )
  })

  it.each([
    ['published', {kind: 'accept'}],
    ['published', {kind: 'reject', reason: 'x'}],
    ['published', {kind: 'resubmit'}],
    ['rejected', {kind: 'accept'}],
    ['rejected', {kind: 'accept_edited'}],
    ['rejected', {kind: 'reject', reason: 'x'}],
    ['pending', {kind: 'resubmit'}],
  ] as const)('refuse %s → %o', (from, transition) => {
    expect(nextClassifiedAdStatus(from, transition)).toBeNull()
  })

  it.each(['pending', 'published', 'rejected'] as const)(
    'permet la suppression depuis %s',
    (status) => {
      expect(canDeleteClassifiedAd(status)).toBe(true)
    }
  )
})

const ad = (
  id: string,
  categoryId: string,
  categoryName: string,
  publishedAt: string,
  categoryDeletedAt: Date | null = null
) => ({
  id,
  categoryId,
  categoryName,
  categoryDeletedAt,
  title: `Annonce ${id}`,
  body: 'Texte',
  contactPhone: '0612345678',
  contactEmail: null,
  publishedAt: new Date(publishedAt),
})

describe('groupPublishedClassifiedAds — regroupement par catégorie', () => {
  it('range les catégories par nom, les annonces de la plus récente à la plus ancienne', () => {
    const groups = groupPublishedClassifiedAds([
      ad('a1', 'c-services', 'Services', '2026-11-01T10:00:00Z'),
      ad('a2', 'c-divers', 'Divers', '2026-11-20T10:00:00Z'),
      ad('a3', 'c-services', 'Services', '2026-12-01T10:00:00Z'),
      ad('a4', 'c-pret', 'Prêt de matériel', '2026-10-01T10:00:00Z'),
    ])

    expect(groups.map((group) => group.categoryName)).toEqual([
      'Divers',
      'Prêt de matériel',
      'Services',
    ])
    expect(groups[2].ads.map((item) => item.id)).toEqual(['a3', 'a1'])
  })

  it('range en dernier les catégories supprimées, qui gardent leur nom', () => {
    const groups = groupPublishedClassifiedAds([
      ad('a1', 'c-old', 'Ancienne', '2026-12-01T10:00:00Z', new Date()),
      ad('a2', 'c-services', 'Services', '2026-11-01T10:00:00Z'),
      ad('a3', 'c-aaa', 'Abandonnée', '2026-11-02T10:00:00Z', new Date()),
    ])

    expect(
      groups.map((group) => [group.categoryName, group.categoryDeleted])
    ).toEqual([
      ['Services', false],
      ['Abandonnée', true],
      ['Ancienne', true],
    ])
  })

  it('ne rend aucune catégorie vide, ni aucune identité d auteur', () => {
    const groups = groupPublishedClassifiedAds([])
    expect(groups).toEqual([])

    const [group] = groupPublishedClassifiedAds([
      ad('a1', 'c-services', 'Services', '2026-11-01T10:00:00Z'),
    ])
    expect(Object.keys(group.ads[0]).sort()).toEqual(
      [
        'id',
        'title',
        'body',
        'contactPhone',
        'contactEmail',
        'publishedAt',
      ].sort()
    )
  })
})
