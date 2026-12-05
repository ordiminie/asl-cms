import {drizzle} from 'drizzle-orm/pg-proxy'
import {beforeEach, describe, expect, it, vi} from 'vitest'

/**
 * DAO des petites annonces (s35a). La base n'est pas joignable en unitaire :
 * un client Drizzle `pg-proxy` rend au test chaque requête telle qu'elle
 * partirait vers Postgres. La RLS se prouve en e2e.
 */
const {sent, responses} = vi.hoisted(() => ({
  sent: [] as {sql: string; params: unknown[]}[],
  responses: {current: [] as unknown[][]},
}))

vi.mock('@/db/tenant-scope', () => ({
  getDb: () =>
    drizzle(async (sql, params) => {
      sent.push({sql, params})
      return {rows: responses.current.shift() ?? []}
    }),
}))

import {
  countClassifiedAdsByCategoryDao,
  createClassifiedAdDao,
  decideClassifiedAdDao,
  deleteClassifiedAdDao,
  getClassifiedAdByIdDao,
  getPublishedClassifiedAdsPageDao,
  listClassifiedAdsOfProfilesDao,
  listPendingClassifiedAdsDao,
  listPublishedClassifiedAdsDao,
  resubmitClassifiedAdDao,
} from './classified-ad-repository'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const AD_ID = '22222222-2222-4222-8222-222222222222'
const MEMBER_ID = '33333333-3333-4333-8333-333333333333'
const OTHER_MEMBER_ID = '55555555-5555-4555-8555-555555555555'
const CATEGORY_ID = '44444444-4444-4444-8444-444444444444'

beforeEach(() => {
  sent.length = 0
  responses.current = []
})

describe('createClassifiedAdDao', () => {
  it('écrit l annonce avec la fiche, la catégorie et les seules coordonnées saisies', async () => {
    await createClassifiedAdDao({
      organizationId: ORG_ID,
      memberId: MEMBER_ID,
      categoryId: CATEGORY_ID,
      title: 'Tondeuse à prêter',
      body: 'Disponible le week-end.',
      contactPhone: '06 12 34 56 78',
      contactEmail: null,
    })

    const [{sql, params}] = sent
    expect(sql).toContain('insert into "classified_ad"')
    expect(params).toEqual(
      expect.arrayContaining([
        ORG_ID,
        MEMBER_ID,
        CATEGORY_ID,
        'Tondeuse à prêter',
        'Disponible le week-end.',
        '06 12 34 56 78',
      ])
    )
  })
})

describe('listPublishedClassifiedAdsDao', () => {
  it('ne lit que les annonces publiées du tenant, les plus récentes d abord', async () => {
    await listPublishedClassifiedAdsDao(ORG_ID)

    const [{sql, params}] = sent
    expect(sql).toContain('from "classified_ad"')
    expect(sql).toContain('"classified_ad"."organization_id" = $1')
    expect(sql).toContain('"classified_ad"."status" = $2')
    expect(params).toEqual([ORG_ID, 'published'])
    expect(sql).toContain(
      'order by "classified_ad"."published_at" desc, "classified_ad"."id" desc'
    )
  })

  it('joint la catégorie SANS filtrer les catégories supprimées, nom et date de suppression lus', async () => {
    await listPublishedClassifiedAdsDao(ORG_ID)

    const [{sql}] = sent
    expect(sql).toContain(
      'join "association_category" on "classified_ad"."category_id" = "association_category"."id"'
    )
    expect(sql).toContain('"association_category"."name"')
    expect(sql).toContain('"association_category"."deleted_at"')
    expect(sql).not.toContain('"association_category"."deleted_at" is null')
  })
})

describe('listClassifiedAdsOfProfilesDao', () => {
  it('lit les annonces des fiches données, toutes statuts, les plus récentes d abord', async () => {
    await listClassifiedAdsOfProfilesDao([MEMBER_ID, OTHER_MEMBER_ID])

    const [{sql, params}] = sent
    expect(sql).toContain('"classified_ad"."member_id" in ($1, $2)')
    expect(params).toEqual([MEMBER_ID, OTHER_MEMBER_ID])
    expect(sql).not.toContain('"classified_ad"."status" =')
    expect(sql).toContain(
      'order by "classified_ad"."submitted_at" desc, "classified_ad"."id" desc'
    )
    expect(sql).toContain('join "association_category"')
  })

  it('ne lit rien sans fiche', async () => {
    const rows = await listClassifiedAdsOfProfilesDao([])

    expect(rows).toEqual([])
    expect(sent).toEqual([])
  })
})

describe('getClassifiedAdByIdDao', () => {
  it('lit l annonce avec sa catégorie, supprimée comprise, et le nom de la fiche', async () => {
    await getClassifiedAdByIdDao(AD_ID)

    const [{sql, params}] = sent
    expect(sql).toContain('"classified_ad"."id" = $1')
    expect(sql).toContain('join "association_category"')
    expect(sql).not.toContain('"association_category"."deleted_at" is null')
    expect(sql).toContain(
      'join "member_profile" on "classified_ad"."member_id" = "member_profile"."id"'
    )
    expect(sql).toContain('"member_profile"."name"')
    expect(params).toEqual([AD_ID])
  })
})

describe('countClassifiedAdsByCategoryDao', () => {
  it('compte les annonces de chaque catégorie du tenant', async () => {
    responses.current = [[[CATEGORY_ID, 3]]]

    const counts = await countClassifiedAdsByCategoryDao(ORG_ID)

    const [{sql, params}] = sent
    expect(sql).toContain('group by "classified_ad"."category_id"')
    expect(params).toEqual([ORG_ID])
    expect(counts).toEqual({[CATEGORY_ID]: 3})
  })
})

describe('resubmitClassifiedAdDao', () => {
  it('ne renvoie en modération qu une annonce rejetée, et la remet en attente', async () => {
    await resubmitClassifiedAdDao({
      id: AD_ID,
      categoryId: CATEGORY_ID,
      title: 'Titre corrigé',
      body: 'Texte corrigé',
      contactPhone: null,
      contactEmail: 'lucie@example.org',
    })

    const [{sql, params}] = sent
    expect(sql).toContain('update "classified_ad"')
    expect(sql).toContain('"status" = $')
    expect(sql).toContain('"resubmitted_at" = $')
    expect(sql).toMatch(
      /where \("classified_ad"\."id" = \$\d+ and "classified_ad"\."status" = \$\d+\)/
    )
    expect(params).toEqual(
      expect.arrayContaining([
        'pending',
        'rejected',
        AD_ID,
        'Titre corrigé',
        'lucie@example.org',
      ])
    )
  })

  it('ne rend rien quand l annonce n était pas rejetée', async () => {
    responses.current = [[]]

    const row = await resubmitClassifiedAdDao({
      id: AD_ID,
      categoryId: CATEGORY_ID,
      title: 't',
      body: 'b',
      contactPhone: '0612345678',
      contactEmail: null,
    })

    expect(row).toBeUndefined()
  })
})

describe('deleteClassifiedAdDao', () => {
  it('supprime physiquement l annonce, quel que soit son statut', async () => {
    responses.current = [[[AD_ID]]]

    const deleted = await deleteClassifiedAdDao(AD_ID)

    const [{sql, params}] = sent
    expect(sql).toContain('delete from "classified_ad"')
    expect(sql).not.toContain('"status"')
    expect(params).toEqual([AD_ID])
    expect(deleted).toBe(true)
  })

  it('dit qu il n a rien supprimé quand l annonce n existe plus', async () => {
    responses.current = [[]]

    expect(await deleteClassifiedAdDao(AD_ID)).toBe(false)
  })
})

describe('listPendingClassifiedAdsDao (s35b, file du bureau)', () => {
  it('lit les annonces en attente du tenant, la plus ancienne d abord, avec le nom de la fiche', async () => {
    await listPendingClassifiedAdsDao(ORG_ID)

    const [{sql, params}] = sent
    expect(sql).toContain('"classified_ad"."organization_id" = $1')
    expect(sql).toContain('"classified_ad"."status" = $2')
    expect(params).toEqual([ORG_ID, 'pending'])
    expect(sql).toContain(
      'order by "classified_ad"."submitted_at" asc, "classified_ad"."id" asc'
    )
    expect(sql).toContain(
      'join "member_profile" on "classified_ad"."member_id" = "member_profile"."id"'
    )
    expect(sql).toContain('"member_profile"."name"')
    expect(sql).toContain('join "association_category"')
    expect(sql).not.toContain('"association_category"."deleted_at" is null')
  })
})

describe('getPublishedClassifiedAdsPageDao (s35b, publiées du bureau)', () => {
  it('lit une page des publiées du tenant, la plus récente d abord, et leur total', async () => {
    responses.current = [[], [[0]]]

    const result = await getPublishedClassifiedAdsPageDao(ORG_ID, 3, 25)

    const [list, total] = sent
    expect(list.sql).toContain('"classified_ad"."organization_id" = $1')
    expect(list.sql).toContain('"classified_ad"."status" = $2')
    expect(list.sql).toContain(
      'order by "classified_ad"."published_at" desc, "classified_ad"."id" desc'
    )
    expect(list.sql).toContain('join "member_profile"')
    expect(list.sql).toContain('limit $3')
    expect(list.sql).toContain('offset $4')
    expect(list.params).toEqual([ORG_ID, 'published', 25, 50])
    expect(total.sql).toContain('count(')
    expect(total.sql).toContain('"classified_ad"."status" = $2')
    expect(total.params).toEqual([ORG_ID, 'published'])
    expect(result).toEqual({rows: [], total: 0})
  })
})

describe('decideClassifiedAdDao (s35b, décision unique D17)', () => {
  const setClauseOf = (sql: string) => sql.split(' where ')[0]
  const conditionOnPending =
    /where \("classified_ad"\."id" = \$\d+ and "classified_ad"\."status" = \$\d+\)/

  it('accepter : publie l annonce, seulement si elle est en attente', async () => {
    await decideClassifiedAdDao({id: AD_ID, kind: 'accept'})

    const [{sql, params}] = sent
    expect(sql).toContain('update "classified_ad"')
    expect(sql).toContain('"published_at" = $')
    expect(sql).toMatch(conditionOnPending)
    expect(sql).toContain('returning')
    expect(params).toEqual(
      expect.arrayContaining(['published', AD_ID, 'pending'])
    )
    expect(setClauseOf(sql)).not.toContain('"edited_by_board"')
    expect(setClauseOf(sql)).not.toContain('"rejection_reason"')
    expect(setClauseOf(sql)).not.toContain('"rejected_at"')
  })

  it('modifier puis accepter : écrit le contenu du bureau et edited_by_board', async () => {
    await decideClassifiedAdDao({
      id: AD_ID,
      kind: 'accept_edited',
      categoryId: CATEGORY_ID,
      title: 'Titre du bureau',
      body: 'Texte du bureau',
      contactPhone: null,
      contactEmail: 'lucie@example.org',
    })

    const [{sql, params}] = sent
    expect(sql).toContain('"edited_by_board" = $')
    expect(sql).toContain('"title" = $')
    expect(sql).toContain('"published_at" = $')
    expect(sql).toMatch(conditionOnPending)
    expect(params).toEqual(
      expect.arrayContaining([
        'published',
        true,
        CATEGORY_ID,
        'Titre du bureau',
        'Texte du bureau',
        'lucie@example.org',
        'pending',
      ])
    )
  })

  it('rejeter : écrit le motif et la date du rejet, seulement si elle est en attente', async () => {
    await decideClassifiedAdDao({
      id: AD_ID,
      kind: 'reject',
      reason: 'Merci de préciser le lieu.',
    })

    const [{sql, params}] = sent
    expect(sql).toContain('"rejection_reason" = $')
    expect(sql).toContain('"rejected_at" = $')
    expect(setClauseOf(sql)).not.toContain('"published_at"')
    expect(sql).toMatch(conditionOnPending)
    expect(params).toEqual(
      expect.arrayContaining([
        'rejected',
        'Merci de préciser le lieu.',
        'pending',
      ])
    )
  })

  it('ne rend rien quand l annonce n était plus en attente', async () => {
    responses.current = [[]]

    expect(
      await decideClassifiedAdDao({id: AD_ID, kind: 'accept'})
    ).toBeUndefined()
  })
})
