import {expect, test} from '@playwright/test'

import {asMaintenance, inTenant, withClient} from './support/database'

/**
 * Isolation des surcharges de droits par role — s37a, critere 6 (ADR 002,
 * ADR 080).
 *
 * La RLS ne se prouve pas en unitaire (`db.ts` refuse toute connexion) : ici,
 * sous le role applicatif soumis a la RLS forcee, une ligne de surcharge de
 * TechCorp s'ecrit et se relit dans son scope, ne se lit ni depuis le scope de
 * Marketing Pro ni hors scope, et une ecriture pour TechCorp depuis le scope
 * de Marketing Pro est refusee par la policy. Aucun ecran : s37a n'en a pas.
 */
const TENANT_A_SLUG = 'techcorp-solutions'
const TENANT_B_SLUG = 'marketing-pro'
const ACTION_ID = 'e2e.rls.override'

const cleanUp = () =>
  asMaintenance((client) =>
    client.query(
      `delete from action_permission_override where action_id = $1`,
      [ACTION_ID]
    )
  )

test.describe('action_permission_override — isolation entre associations (s37a)', () => {
  test.beforeAll(cleanUp)
  test.afterAll(cleanUp)

  test('une surcharge s’écrit et se relit dans son scope, et nulle part ailleurs', async () => {
    const organizationA = await inTenant(
      TENANT_A_SLUG,
      async (client, organizationId) => {
        await client.query(
          `insert into action_permission_override (organization_id, action_id, role, allowed)
           values ($1, $2, 'board', false)`,
          [organizationId, ACTION_ID]
        )
        const own = await client.query(
          `select allowed from action_permission_override
            where organization_id = $1 and action_id = $2`,
          [organizationId, ACTION_ID]
        )
        expect(own.rows).toEqual([{allowed: false}])
        return organizationId
      }
    )

    const fromOtherTenant = await inTenant(TENANT_B_SLUG, (client) =>
      client.query(
        `select 1 from action_permission_override where action_id = $1`,
        [ACTION_ID]
      )
    )
    expect(
      fromOtherTenant.rowCount,
      'un oubli de scope ne fuite pas : il ne retourne rien'
    ).toBe(0)

    const withoutScope = await withClient((client) =>
      client.query(
        `select 1 from action_permission_override where action_id = $1`,
        [ACTION_ID]
      )
    )
    expect(withoutScope.rowCount).toBe(0)

    await expect(
      inTenant(TENANT_B_SLUG, (client) =>
        client.query(
          `insert into action_permission_override (organization_id, action_id, role, allowed)
           values ($1, $2, 'member', false)`,
          [organizationA, ACTION_ID]
        )
      ),
      'une écriture hors de son tenant est refusée'
    ).rejects.toThrow()
  })
})
