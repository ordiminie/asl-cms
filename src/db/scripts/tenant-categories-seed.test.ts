import {describe, expect, it} from 'vitest'

import {
  CATEGORY_DOMAINS,
  CATEGORY_NAME_MAX_LENGTH,
  MAX_CATEGORIES_PER_DOMAIN,
} from '@/services/types/domain/association-category-types'

import messages from '../../../messages/fr.json'
import {
  TEST_TENANT_CATEGORIES,
  TEST_VOIRIE_ITEMS,
} from './tenant-categories-seed'

const categoriesOf = (slug: string, domain = 'report') =>
  TEST_TENANT_CATEGORIES.filter(
    (row) => row.organizationSlug === slug && row.domain === domain
  )

describe('TEST_TENANT_CATEGORIES — catégories des tenants de test (s10, ADR 028)', () => {
  it('donne à chaque tenant de test ses propres catégories', () => {
    const a = categoriesOf('techcorp-solutions').map((row) => row.name)
    const b = categoriesOf('marketing-pro').map((row) => row.name)

    expect(a).toEqual([
      "Fuite d'eau",
      'Voirie et chemins',
      'Éclairage',
      'Nuisance',
    ])
    expect(b.length).toBeGreaterThan(0)
    expect(b.filter((name) => a.includes(name))).toEqual([])
  })

  it('porte l’adresse du responsable forage sur « Fuite d’eau », et rien ailleurs chez TechCorp', () => {
    const routed = categoriesOf('techcorp-solutions').filter(
      (row) => row.routingEmail !== null
    )

    expect(routed).toEqual([
      expect.objectContaining({
        name: "Fuite d'eau",
        routingEmail: 'forage@techcorp-solutions.test',
      }),
    ])
  })

  it('reste dans les règles du modèle : domaine connu, nom court et unique, plafond tenu, adresses fictives', () => {
    for (const [slug, domain] of [
      ['techcorp-solutions', 'report'],
      ['marketing-pro', 'report'],
      ['techcorp-solutions', 'question'],
    ]) {
      const rows = categoriesOf(slug, domain)
      const names = rows.map((row) => row.name.toLowerCase())

      expect(rows.length, slug).toBeLessThanOrEqual(MAX_CATEGORIES_PER_DOMAIN)
      expect(new Set(names).size, slug).toBe(names.length)
      for (const row of rows) {
        expect(CATEGORY_DOMAINS).toContain(row.domain)
        expect(row.name.trim()).toBe(row.name)
        expect(row.name.length).toBeLessThanOrEqual(CATEGORY_NAME_MAX_LENGTH)
        if (row.routingEmail !== null) {
          expect(row.routingEmail).toMatch(/@[a-z0-9-]+\.test$/)
        }
      }
    }
  })
})

describe('TEST_TENANT_CATEGORIES — sujets des questions du premier tenant (s23)', () => {
  it('donne deux sujets à TechCorp : l’un avec son adresse, l’autre sans', () => {
    expect(categoriesOf('techcorp-solutions', 'question')).toEqual([
      {
        organizationSlug: 'techcorp-solutions',
        domain: 'question',
        name: 'Factures et cotisation',
        routingEmail: 'tresorerie@techcorp-solutions.test',
      },
      {
        organizationSlug: 'techcorp-solutions',
        domain: 'question',
        name: 'Voirie et portails',
        routingEmail: null,
      },
    ])
  })

  it('n’en donne aucun aux autres tenants de test', () => {
    expect(categoriesOf('marketing-pro', 'question')).toEqual([])
  })
})

describe('TEST_TENANT_CATEGORIES — catégories des documents partagés (s31, ADR 069)', () => {
  it('donne à TechCorp les trois catégories de seed, sans adresse de routage', () => {
    expect(categoriesOf('techcorp-solutions', 'document')).toEqual([
      {
        organizationSlug: 'techcorp-solutions',
        domain: 'document',
        name: 'Statuts',
        routingEmail: null,
      },
      {
        organizationSlug: 'techcorp-solutions',
        domain: 'document',
        name: 'Procès-verbaux',
        routingEmail: null,
      },
      {
        organizationSlug: 'techcorp-solutions',
        domain: 'document',
        name: 'Ordres du jour',
        routingEmail: null,
      },
    ])
  })

  it('donne à Marketing Pro sa propre catégorie, pour prouver l’isolation', () => {
    const a = categoriesOf('techcorp-solutions', 'document').map(
      (row) => row.name
    )
    const b = categoriesOf('marketing-pro', 'document')

    expect(b).toHaveLength(1)
    expect(b[0].routingEmail).toBeNull()
    expect(a).not.toContain(b[0].name)
  })
})

describe('TEST_TENANT_CATEGORIES — catégories des documents nominatifs (s32, ADR 073)', () => {
  it.each(['techcorp-solutions', 'marketing-pro'])(
    'donne à %s « Facture » et « Convocation », sans adresse de routage',
    (slug) => {
      expect(categoriesOf(slug, 'member_document')).toEqual([
        {
          organizationSlug: slug,
          domain: 'member_document',
          name: 'Facture',
          routingEmail: null,
        },
        {
          organizationSlug: slug,
          domain: 'member_document',
          name: 'Convocation',
          routingEmail: null,
        },
      ])
    }
  )
})

describe('TEST_TENANT_CATEGORIES — catégories des petites annonces (s35a, ADR 081)', () => {
  const startingNames = messages.ClassifiedAdStartingCategories.names

  it('donne à TechCorp les cinq catégories de départ, lues dans messages/fr.json', () => {
    expect(
      categoriesOf('techcorp-solutions', 'classified_ad').map((row) => row.name)
    ).toEqual(startingNames)
    expect(startingNames).toHaveLength(5)
    for (const row of categoriesOf('techcorp-solutions', 'classified_ad')) {
      expect(row.routingEmail).toBeNull()
    }
  })

  it('donne à Marketing Pro (module inactif) sa propre catégorie, sans recouvrement', () => {
    const b = categoriesOf('marketing-pro', 'classified_ad')

    expect(b).toHaveLength(1)
    expect(b[0].routingEmail).toBeNull()
    expect(startingNames).not.toContain(b[0].name)
  })
})

describe('ClassifiedAdStartingCategories — noms de départ (ADR 081)', () => {
  const names = messages.ClassifiedAdStartingCategories.names

  it('tient dans le plafond, chaque nom court, sans doublon', () => {
    expect(names.length).toBeGreaterThan(0)
    expect(names.length).toBeLessThanOrEqual(MAX_CATEGORIES_PER_DOMAIN)
    const lower = names.map((name) => name.toLowerCase())
    expect(new Set(lower).size).toBe(names.length)
    for (const name of names) {
      expect(name.trim()).toBe(name)
      expect(name.length).toBeGreaterThan(0)
      expect(name.length).toBeLessThanOrEqual(CATEGORY_NAME_MAX_LENGTH)
    }
  })
})

describe('TEST_TENANT_CATEGORIES — statuts de la voirie (s34, ADR 082)', () => {
  const startingStatuses = messages.VoirieStartingStatuses.names

  it('donne à TechCorp les cinq statuts de départ, lus dans messages/fr.json', () => {
    expect(
      categoriesOf('techcorp-solutions', 'voirie_status').map((row) => row.name)
    ).toEqual(startingStatuses)
    for (const row of categoriesOf('techcorp-solutions', 'voirie_status')) {
      expect(row.routingEmail).toBeNull()
    }
  })

  it('donne à Marketing Pro (module inactif) son propre statut, sans recouvrement', () => {
    const b = categoriesOf('marketing-pro', 'voirie_status')

    expect(b).toHaveLength(1)
    expect(startingStatuses).not.toContain(b[0].name)
  })
})

describe('VoirieStartingStatuses — statuts de départ (s34, D1)', () => {
  const names = messages.VoirieStartingStatuses.names

  it('sont les cinq statuts arbitrés, dans leur ordre de saisie', () => {
    expect(names).toEqual([
      'Bon état',
      'À réparer',
      'Travaux en cours',
      'À remplacer',
      'Fait',
    ])
  })

  it('tiennent dans le plafond, chaque nom court, sans doublon', () => {
    expect(names.length).toBeLessThanOrEqual(MAX_CATEGORIES_PER_DOMAIN)
    const lower = names.map((name) => name.toLowerCase())
    expect(new Set(lower).size).toBe(names.length)
    for (const name of names) {
      expect(name.trim()).toBe(name)
      expect(name.length).toBeLessThanOrEqual(CATEGORY_NAME_MAX_LENGTH)
    }
  })
})

describe('TEST_VOIRIE_ITEMS — chemins et portails fictifs (s34, D3)', () => {
  const itemsOf = (slug: string, kind?: string) =>
    TEST_VOIRIE_ITEMS.filter(
      (item) =>
        item.organizationSlug === slug && (kind ? item.kind === kind : true)
    )
  const UUID =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

  it('donne à TechCorp au moins deux chemins et un portail, aux statuts variés, l un sans message', () => {
    expect(itemsOf('techcorp-solutions', 'path').length).toBeGreaterThanOrEqual(
      2
    )
    expect(itemsOf('techcorp-solutions', 'gate').length).toBeGreaterThanOrEqual(
      1
    )
    const statuses = new Set(
      itemsOf('techcorp-solutions').map((item) => item.statusName)
    )
    expect(statuses.size).toBeGreaterThan(1)
    expect(
      itemsOf('techcorp-solutions').some((item) => item.message === null)
    ).toBe(true)
  })

  it('ne porte que des statuts déclarés pour la même association', () => {
    for (const item of TEST_VOIRIE_ITEMS) {
      expect(
        categoriesOf(item.organizationSlug, 'voirie_status').map(
          (row) => row.name
        ),
        item.name
      ).toContain(item.statusName)
    }
  })

  it('donne à Marketing Pro (module inactif) un élément à son nom propre', () => {
    const b = itemsOf('marketing-pro')
    const aNames = itemsOf('techcorp-solutions').map((item) => item.name)

    expect(b).toHaveLength(1)
    expect(aNames).not.toContain(b[0].name)
  })

  it('a des identifiants fixes, uniques, et des rangs contigus par liste', () => {
    const ids = TEST_VOIRIE_ITEMS.map((item) => item.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(UUID)

    for (const slug of ['techcorp-solutions', 'marketing-pro']) {
      for (const kind of ['path', 'gate']) {
        expect(itemsOf(slug, kind).map((item) => item.rank)).toEqual(
          itemsOf(slug, kind).map((_item, index) => index)
        )
      }
    }
  })
})
