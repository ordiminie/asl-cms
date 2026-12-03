/* eslint-disable no-restricted-properties -- une spec e2e tourne hors de
   l'application : le fichier env.ts typé n'y est pas chargé. */
import path from 'node:path'

import {Browser, expect, Page, test} from '@playwright/test'
import {Client} from 'pg'

import {
  asMaintenance,
  inTenant,
  tenantIdOf,
  withClient,
} from './support/database'
import {newMessagesTo, outboxFiles} from './support/outbox'

/**
 * Import des relevés d'eau — s17, critères 1 à 5 et isolation entre
 * associations (ADR 079).
 *
 * Ce que seuls un navigateur, deux associations et une vraie base prouvent :
 * un compte Bureau de TechCorp dépose `releves-eau-fictif.csv` (formes du
 * tableur de référence, valeurs fictives) ; le rapport s'affiche, les relevés
 * sont lus en base sous la RLS du tenant, l'email part à chaque compte Bureau
 * et Présidence sans nom ; la parcelle 47, vendue de Dubois à Roy le
 * 15/06/2026, rend ses relevés à l'un ou à l'autre selon leur date ; relancer
 * le fichier n'écrit rien. Un Membre n'a pas l'écran ; le même fichier déposé
 * sur Marketing Pro ne touche aucun relevé de TechCorp, et la RLS refuse
 * directement l'accès croisé.
 *
 * `localhost` sert TechCorp Solutions, `127.0.0.1` Marketing Pro (seed). Les
 * compteurs `00TC…` sont ceux du seed (s17) ; leurs relevés sont effacés avant
 * et après. Jamais lancée en local : la suite e2e tourne en CI.
 */

const PORT = process.env.PLAYWRIGHT_PORT ?? '3000'
/** TechCorp Solutions dans le seed. */
const TENANT_A = `http://localhost:${PORT}`
/** Marketing Pro dans le seed. */
const TENANT_B = `http://127.0.0.1:${PORT}`
const TENANT_A_SLUG = 'techcorp-solutions'
const TENANT_B_SLUG = 'marketing-pro'

const PASSWORD = 'Azerty123'
/**
 * Membre de TechCorp au seed, promu au Bureau le temps de la spec : le seed
 * de TechCorp n'a pas de compte Bureau. Rendu membre en fin de spec.
 */
const BOARD_A = 'admin@gmail.com'
/** Membre simple de TechCorp. */
const MEMBER_A = 'user@gmail.com'
/** Présidente de Marketing Pro. */
const OWNER_B = 'admin-owner@gmail.com'

/** Fiches de la parcelle 47 au seed (`tenant-member-profiles-seed.ts`). */
const DUBOIS_ID = 'a1200000-0000-4000-8000-000000000002'
const ROY_ID = 'a1200000-0000-4000-8000-000000000003'

const FIXTURE = path.resolve(
  process.cwd(),
  'e2e/fixtures/releves-eau-fictif.csv'
)
const METER_PREFIX = '00TC%'
/** Le nom fictif écrit dans la colonne « Propriétaire » du fichier. */
const FILE_OWNER_NAME = 'Nom-Fictif-S17'
const IMPORT_ROUTE = '/bureau/proprietaires/releves-eau'
const IMPORT_BUTTON = 'Importer les relevés'

test.use({locale: 'fr-FR'})
test.describe.configure({mode: 'serial'})

type ReadingRow = {
  meter_number: string
  read_on: string
  index_value: number
  is_estimated: boolean
}

/** Les relevés des compteurs du seed, sous la RLS d'une association. */
const readingsOf = (slug: string) =>
  inTenant(slug, async (client) => {
    const result = await client.query<ReadingRow>(
      `select meter_number, read_on::text as read_on, index_value, is_estimated
         from water_reading
        where meter_number like $1
        order by meter_number, read_on`,
      [METER_PREFIX]
    )
    return result.rows
  })

/**
 * La lecture datée d'une fiche (critère 4) : celle du repository
 * `listWaterReadingsForMemberProfileDao`, jointure sur la période
 * demi-ouverte `[starts_on, ends_on)` à la date du relevé.
 */
const datedReadingsOf = (memberProfileId: string) =>
  inTenant(TENANT_A_SLUG, async (client) => {
    const result = await client.query<{read_on: string; index_value: number}>(
      `select r.read_on::text as read_on, r.index_value
         from water_reading r
         join parcel_ownership o
           on o.parcel_id = r.parcel_id
          and o.starts_on <= r.read_on
          and (o.ends_on is null or o.ends_on > r.read_on)
        where o.member_profile_id = $1 and r.meter_number like $2
        order by r.read_on`,
      [memberProfileId, METER_PREFIX]
    )
    return result.rows
  })

const clearReadings = () =>
  inTenant(TENANT_A_SLUG, (client) =>
    client.query(`delete from water_reading where meter_number like $1`, [
      METER_PREFIX,
    ])
  )

const setRoleInTenantA = (email: string, role: 'board' | 'member') =>
  asMaintenance((client) =>
    client.query(
      `update member set role = $3
        where organization_id = (select id from organization where slug = $1)
          and user_id = (select id from "user" where email = $2)`,
      [TENANT_A_SLUG, email, role]
    )
  )

/** Les adresses des comptes Bureau et Présidence de TechCorp, hors SuperAdmin. */
const boardEmailsOfTenantA = () =>
  withClient(async (client) => {
    const result = await client.query<{email: string}>(
      `select distinct u.email
         from member m
         join "user" u on u.id = m.user_id
         join organization o on o.id = m.organization_id
        where o.slug = $1 and m.role in ('owner', 'board')
          and u.role <> 'super_admin'
        order by u.email`,
      [TENANT_A_SLUG]
    )
    return result.rows.map((row) => row.email)
  })

/** Connexion par `/login/prestataire` (mot de passe). */
const newSession = async (browser: Browser, base: string, email: string) => {
  const context = await browser.newContext({locale: 'fr-FR'})
  await context.addCookies([{name: 'NEXT_LOCALE', value: 'fr', url: base}])
  const page = await context.newPage()
  await page.goto(`${base}/login/prestataire`)
  await expect(page.locator('form')).toBeVisible()
  await page.fill('input[name="email"]', email)
  await page.fill('input[name="password"]', PASSWORD)
  await page.click('button[type="submit"]')
  await page.waitForURL((url) => !url.toString().includes('/login'), {
    timeout: 15_000,
  })
  return page
}

/** Depuis la liste des propriétaires : le bouton d'entrée, puis le dépôt. */
const openImport = async (page: Page, base: string) => {
  await page.goto(`${base}/bureau/proprietaires`, {waitUntil: 'networkidle'})
  await page.getByRole('link', {name: 'Importer les relevés d’eau'}).click()
  await page.waitForURL(`**${IMPORT_ROUTE}`)
  await expect(
    page.getByRole('heading', {level: 1, name: 'Importer les relevés d’eau'})
  ).toBeVisible({timeout: 15_000})
}

/** Dépose le fichier, lance l'import et attend le rapport. */
const importFile = async (page: Page) => {
  const submit = page.getByRole('button', {name: IMPORT_BUTTON})
  await expect(submit).toBeDisabled()
  await expect(async () => {
    await page.setInputFiles('#water-reading-import-file', FIXTURE)
    await expect(submit).toBeEnabled({timeout: 2000})
  }).toPass({timeout: 30_000})
  await submit.click()
  await expect(
    page.getByRole('heading', {level: 1, name: 'Rapport d’import des relevés'})
  ).toBeVisible({timeout: 60_000})
}

/** La valeur d'une paire du bilan, par son libellé. */
const figureOf = (page: Page, label: string) =>
  page
    .getByRole('region', {name: 'Bilan'})
    .getByText(label, {exact: true})
    .locator('xpath=..')
    .locator('dd')

const expectFigures = async (page: Page, figures: Record<string, string>) => {
  for (const [label, value] of Object.entries(figures)) {
    await expect(figureOf(page, label), label).toHaveText(value)
  }
}

test.describe('Import des relevés d’eau (s17)', () => {
  test.beforeAll(async () => {
    await clearReadings()
    await setRoleInTenantA(BOARD_A, 'board')
  })

  test.afterAll(async () => {
    await clearReadings()
    await setRoleInTenantA(BOARD_A, 'member')
  })

  test('critères 1 à 4 — un compte Bureau importe : rapport, relevés en base, email au bureau sans nom', async ({
    browser,
  }) => {
    const recipients = await boardEmailsOfTenantA()
    expect(recipients).toContain(BOARD_A)
    const before = outboxFiles()

    const page = await newSession(browser, TENANT_A, BOARD_A)
    await openImport(page, TENANT_A)
    await importFile(page)

    await expect(page.getByRole('status').first()).toContainText(
      'Import terminé : 12 relevés enregistrés pour 4 compteurs.'
    )
    await expect(page.getByRole('status').first()).toContainText(
      '3 lignes mises de côté et 1 point à vérifier'
    )
    await expectFigures(page, {
      'Lignes lues': '7',
      'Lignes importées': '4',
      'Lignes mises de côté': '3',
      'Membres concernés': '4',
      'Relevés enregistrés': '12',
      'Relevés déjà présents': '0',
      Période: '10/01/2026 → 15/11/2026',
      'Index estimés par le releveur': '1',
    })
    const rejected = page.getByRole('region', {name: /Lignes mises de côté/})
    await expect(rejected).toContainText('Compteur inconnu du site')
    await expect(rejected).toContainText(
      'Index en recul : 20 le 10/07/2026, 30 le 10/01/2026'
    )
    await expect(rejected).toContainText(
      'Index illisible (colonne « Index 10/07/2026 »)'
    )
    await expect(
      page.getByRole('region', {
        name: /Parcelle différente de celle du compteur/,
      })
    ).toContainText('022')
    await page.context().close()

    expect(await readingsOf(TENANT_A_SLUG)).toHaveLength(12)
    expect(
      (await readingsOf(TENANT_A_SLUG)).find(
        (row) =>
          row.meter_number === '00TC000013' && row.read_on === '2026-07-10'
      )
    ).toMatchObject({index_value: 55, is_estimated: true})

    await expect(async () => {
      for (const email of recipients) {
        const messages = newMessagesTo(before, email)
        expect(messages, email).toHaveLength(1)
        expect(messages[0].subject).toContain(
          'Relevés d’eau importés : 3 lignes mises de côté'
        )
        expect(messages[0].text).toContain('00TC000099')
        expect(messages[0].text).not.toContain(FILE_OWNER_NAME)
        expect(messages[0].text).not.toContain('022')
      }
    }).toPass({timeout: 30_000})
  })

  test('critère 4 — parcelle 47 : avant la vente chez Dubois, à partir de la vente chez Roy', async () => {
    expect(await datedReadingsOf(DUBOIS_ID)).toEqual([
      {read_on: '2026-01-10', index_value: 200},
    ])
    expect(await datedReadingsOf(ROY_ID)).toEqual([
      {read_on: '2026-07-10', index_value: 210},
      {read_on: '2026-11-15', index_value: 230},
    ])
  })

  test('critère 5 — relancer le même fichier n’enregistre aucun relevé de plus', async ({
    browser,
  }) => {
    const before = await readingsOf(TENANT_A_SLUG)

    const page = await newSession(browser, TENANT_A, BOARD_A)
    await page.goto(`${TENANT_A}${IMPORT_ROUTE}`, {waitUntil: 'networkidle'})
    await importFile(page)
    await expect(page.getByRole('status').first()).toContainText(
      'Aucun nouveau relevé : ceux de ce fichier sont déjà enregistrés.'
    )
    await expectFigures(page, {
      'Relevés enregistrés': '0',
      'Relevés déjà présents': '12',
      'Lignes mises de côté': '3',
    })
    await page.context().close()

    expect(await readingsOf(TENANT_A_SLUG)).toEqual(before)
  })

  test('un Membre n’a ni le bouton ni l’écran', async ({browser}) => {
    const page = await newSession(browser, TENANT_A, MEMBER_A)
    await page.goto(`${TENANT_A}${IMPORT_ROUTE}`, {waitUntil: 'networkidle'})

    await expect(
      page.getByRole('heading', {level: 1, name: 'Importer les relevés d’eau'})
    ).toHaveCount(0)
    await expect(page.getByRole('button', {name: IMPORT_BUTTON})).toHaveCount(0)
    await page.context().close()
  })

  test('accès croisé : déposé sur Marketing Pro, le fichier ne touche aucun relevé de TechCorp', async ({
    browser,
  }) => {
    const readingsBefore = await readingsOf(TENANT_A_SLUG)

    const page = await newSession(browser, TENANT_B, OWNER_B)
    await openImport(page, TENANT_B)
    await importFile(page)
    await expect(
      page.getByText('Aucun relevé n’a été enregistré.')
    ).toBeVisible()
    await expectFigures(page, {
      'Lignes importées': '0',
      'Lignes mises de côté': '7',
    })
    await page.context().close()

    expect(await readingsOf(TENANT_B_SLUG)).toEqual([])
    expect(await readingsOf(TENANT_A_SLUG)).toEqual(readingsBefore)
  })

  test('la RLS refuse de lire ou d’écrire un relevé d’une association depuis le scope de l’autre', async () => {
    const [idA, idB] = await Promise.all([
      tenantIdOf(TENANT_A_SLUG),
      tenantIdOf(TENANT_B_SLUG),
    ])
    const inScope = async <T>(
      client: Client,
      organizationId: string,
      callback: () => Promise<T>
    ): Promise<T> => {
      await client.query('begin')
      try {
        await client.query(
          `select set_config('app.organization_id', $1, true)`,
          [organizationId]
        )
        const result = await callback()
        await client.query('commit')
        return result
      } catch (error) {
        await client.query('rollback')
        throw error
      }
    }

    await withClient(async (client) => {
      const inserted = await inScope(client, idA, async () => {
        const result = await client.query<{id: string; parcel_id: string}>(
          `insert into water_reading (organization_id, parcel_id, meter_number, read_on, index_value)
           select $1, p.id, '00TC-RLS', '2026-01-01', 1
             from parcel p where p.organization_id = $1 and p.number = '47'
           returning id, parcel_id`,
          [idA]
        )
        expect(result.rows, 'la parcelle 47 de TechCorp').toHaveLength(1)
        return result.rows[0]
      })

      const fromOtherTenant = await inScope(client, idB, () =>
        client.query(`select id from water_reading where id = $1`, [
          inserted.id,
        ])
      )
      expect(
        fromOtherTenant.rowCount,
        'un oubli de scope ne fuite pas : il ne retourne rien'
      ).toBe(0)

      const withoutScope = await client.query(
        `select id from water_reading where id = $1`,
        [inserted.id]
      )
      expect(withoutScope.rowCount).toBe(0)

      await expect(
        inScope(client, idB, () =>
          client.query(
            `insert into water_reading (organization_id, parcel_id, meter_number, read_on, index_value)
             values ($1, $2, '00TC-RLS-B', '2026-01-02', 1)`,
            [idA, inserted.parcel_id]
          )
        ),
        'une écriture hors de son tenant est refusée'
      ).rejects.toThrow()

      await inScope(client, idA, () =>
        client.query(`delete from water_reading where id = $1`, [inserted.id])
      )
    })
  })
})
