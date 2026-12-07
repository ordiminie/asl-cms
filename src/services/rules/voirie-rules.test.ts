import {describe, expect, it} from 'vitest'

import {groupVoirieItemsByKind, isExactOrderOfKind} from './voirie-rules'

const item = (id: string, kind: 'path' | 'gate', rank: number) => ({
  id,
  kind,
  rank,
})

describe('groupVoirieItemsByKind (s34, D2)', () => {
  it('range les chemins puis les portails, chacun dans l ordre reçu', () => {
    const grouped = groupVoirieItemsByKind([
      item('p1', 'path', 0),
      item('g1', 'gate', 0),
      item('p2', 'path', 1),
      item('g2', 'gate', 1),
    ])

    expect(grouped.paths.map((row) => row.id)).toEqual(['p1', 'p2'])
    expect(grouped.gates.map((row) => row.id)).toEqual(['g1', 'g2'])
  })

  it('rend deux listes vides sans élément', () => {
    expect(groupVoirieItemsByKind([])).toEqual({paths: [], gates: []})
  })
})

describe('isExactOrderOfKind (s34, ADR 082)', () => {
  const items = [
    item('p1', 'path', 0),
    item('p2', 'path', 1),
    item('g1', 'gate', 0),
  ]

  it('accepte exactement les éléments du type, dans un autre ordre', () => {
    expect(isExactOrderOfKind(items, 'path', ['p2', 'p1'])).toBe(true)
    expect(isExactOrderOfKind(items, 'gate', ['g1'])).toBe(true)
  })

  it('refuse un ordre incomplet', () => {
    expect(isExactOrderOfKind(items, 'path', ['p1'])).toBe(false)
  })

  it('refuse un ordre qui mêle les deux types', () => {
    expect(isExactOrderOfKind(items, 'path', ['p1', 'p2', 'g1'])).toBe(false)
    expect(isExactOrderOfKind(items, 'gate', ['p1'])).toBe(false)
  })

  it('refuse un identifiant étranger ou répété', () => {
    expect(isExactOrderOfKind(items, 'path', ['p1', 'x'])).toBe(false)
    expect(isExactOrderOfKind(items, 'path', ['p1', 'p1'])).toBe(false)
  })
})
