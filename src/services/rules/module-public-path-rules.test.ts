import {describe, expect, it} from 'vitest'

import {MODULE_PUBLIC_PATHS} from '../types/domain/organization-types'
import {
  isPublicPathInEnabledModules,
  publicPathsOfEnabledModules,
} from './module-public-path-rules'

describe('MODULE_PUBLIC_PATHS (ADR 083)', () => {
  it('rattache /voirie au module voirie, rien aux autres modules', () => {
    expect(MODULE_PUBLIC_PATHS).toEqual({
      vote: [],
      voirie: ['/voirie'],
      annonces: [],
    })
  })
})

describe('isPublicPathInEnabledModules (ADR 083)', () => {
  it.each([
    '/voirie',
    '/voirie/x',
    '/voirie?a=1#b',
    '/voirie#plan',
    '/voirie/',
  ])(
    'retire %s quand le module voirie est inactif, le garde quand il est actif',
    (href) => {
      expect(isPublicPathInEnabledModules(href, [])).toBe(false)
      expect(isPublicPathInEnabledModules(href, ['annonces'])).toBe(false)
      expect(isPublicPathInEnabledModules(href, ['voirie'])).toBe(true)
    }
  )

  it.each([
    '/voirie-ancienne',
    '/',
    '/actualites',
    'https://exemple.fr/voirie',
    'mailto:bureau@exemple.fr',
  ])('offre toujours %s, hors module ou externe', (href) => {
    expect(isPublicPathInEnabledModules(href, [])).toBe(true)
  })
})

describe('publicPathsOfEnabledModules (ADR 083)', () => {
  it('rend les adresses des seuls modules actifs', () => {
    expect(publicPathsOfEnabledModules(['voirie', 'annonces'])).toEqual([
      '/voirie',
    ])
    expect(publicPathsOfEnabledModules(['annonces'])).toEqual([])
    expect(publicPathsOfEnabledModules([])).toEqual([])
  })
})
