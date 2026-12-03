/* eslint-disable no-restricted-properties -- une spec e2e tourne hors de
   l'application : le fichier env.ts typé n'y est pas chargé. */
import {Browser, expect, Locator, Page, test} from '@playwright/test'

import {asMaintenance, inTenant} from './support/database'
import {loginLinkOf, newMessagesTo, outboxFiles} from './support/outbox'

/**
 * Consommation d'eau dans l'espace membre — s18, critères 1 à 5 (ADR 079).
 *
 * Ce que seuls un navigateur, deux associations et une vraie base prouvent :
 * la jointure datée de s17 et la RLS forcée. La vendeuse de la parcelle 9
 * garde ses relevés d'avant la vente, l'acquéreur voit ceux d'après, le
 * premier sans consommation ; un propriétaire de deux compteurs voit deux
 * sections, sans total ; un membre d'une autre association et un identifiant
 * forgé ne sortent rien ; un compte sans relevé lit le message d'attente.
 *
 * `localhost` sert TechCorp Solutions, `127.0.0.1` Marketing Pro (seed). Les
 * relevés sont **fictifs**, propres à cette spec (compteurs `00TS…`), insérés
 * avant et effacés après : le seed est inchangé, et l'e2e de s17 (compteurs
 * `00TC…`) n'en partage aucun. Jamais lancée en local : la suite e2e tourne
 * en CI.
 */

const PORT = process.env.PLAYWRIGHT_PORT ?? '3000'
/** TechCorp Solutions dans le seed. */
const TENANT_A = `http://localhost:${PORT}`
/** Marketing Pro dans le seed. */
const TENANT_B = `http://127.0.0.1:${PORT}`
const TENANT_A_SLUG = 'techcorp-solutions'
const TENANT_B_SLUG = 'marketing-pro'

const PASSWORD = 'Azerty123'
/** Membre simple de TechCorp, sans fiche : la spec le relie à la fiche Laurent. */
const PLAIN_MEMBER_A = 'user@gmail.com'
/** Vendeuse de la parcelle 9 le 01/10/2019 ; garde la parcelle 21. */
const MOREAU_EMAIL = 'lucie.moreau@example.test'
/** Acquéreur de la parcelle 9 : une fiche sans compte dans le seed. */
const LAURENT_PROFILE_ID = 'a1200000-0000-4000-8000-000000000004'
/** Parcelles 12 et 13, une seule fiche. */
const MEUNIER = {
  email: 'claire.meunier@techcorp-solutions.test',
  profileId: 'a1200000-0000-4000-8000-000000000001',
}
/** Trois fiches, parcelles 61 à 63, sans compteur ni relevé. */
const LEFEVRE_EMAIL = 'bernard.lefevre@example.test'
/** Fiche de Marketing Pro, avec un compte. */
const SCI_PINS_EMAIL = 'contact@sci-les-pins.test'

const METER_PREFIX = '00TS%'
const METER_SOLD = '00TS000009'
const METER_12 = '00TS000012'
const METER_13 = '00TS000013'

const CARD_NAME = 'Ma consommation d’eau'

/** Les relevés fictifs de la spec, insérés directement sur TechCorp. */
const READINGS: readonly {
  parcelNumber: string
  meterNumber: string
  readOn: string
  indexValue: number
}[] = [
  // Parcelle 9 : deux relevés de la vendeuse, deux de l'acquéreur.
  {
    parcelNumber: '9',
    meterNumber: METER_SOLD,
    readOn: '2019-01-10',
    indexValue: 135,
  },
  {
    parcelNumber: '9',
    meterNumber: METER_SOLD,
    readOn: '2019-07-10',
    indexValue: 156,
  },
  {
    parcelNumber: '9',
    meterNumber: METER_SOLD,
    readOn: '2020-01-10',
    indexValue: 172,
  },
  {
    parcelNumber: '9',
    meterNumber: METER_SOLD,
    readOn: '2020-07-10',
    indexValue: 190,
  },
  // Parcelles 12 et 13 : deux compteurs d'une même fiche.
  {
    parcelNumber: '12',
    meterNumber: METER_12,
    readOn: '2025-01-31',
    indexValue: 318,
  },
  {
    parcelNumber: '12',
    meterNumber: METER_12,
    readOn: '2025-08-08',
    indexValue: 380,
  },
  {
    parcelNumber: '12',
    meterNumber: METER_12,
    readOn: '2026-02-03',
    indexValue: 483,
  },
  {
    parcelNumber: '13',
    meterNumber: METER_13,
    readOn: '2025-08-08',
    indexValue: 40,
  },
  {
    parcelNumber: '13',
    meterNumber: METER_13,
    readOn: '2026-02-03',
    indexValue: 48,
  },
]

const VISITOR_RUN = Date.now().toString(16).slice(-4)
let visitorCount = 0
/** Adresse IPv6 de documentation, propre à cet essai et à ce navigateur. */
const nextVisitorIp = () =>
  `2001:db8:518:${VISITOR_RUN}::${(++visitorCount).toString(16)}`

test.use({locale: 'fr-FR'})
test.describe.configure({mode: 'serial'})

const clearReadings = () =>
  asMaintenance((client) =>
    client.query(`delete from water_reading where meter_number like $1`, [
      METER_PREFIX,
    ])
  )

const insertReadings = () =>
  asMaintenance(async (client) => {
    for (const reading of READINGS) {
      const result = await client.query(
        `insert into water_reading
           (organization_id, parcel_id, meter_number, read_on, index_value)
         select p.organization_id, p.id, $3, $4::date, $5
           from parcel p
           join organization o on o.id = p.organization_id
          where o.slug = $1 and p.number = $2`,
        [
          TENANT_A_SLUG,
          reading.parcelNumber,
          reading.meterNumber,
          reading.readOn,
          reading.indexValue,
        ]
      )
      expect(result.rowCount, `la parcelle ${reading.parcelNumber}`).toBe(1)
    }
  })

/** Les liens de connexion sont plafonnés par adresse et par jour. */
const resetRateLimits = () =>
  asMaintenance((client) =>
    client.query(
      `delete from rate_limit_event
        where organization_id in (select id from organization where slug = any($1))`,
      [[TENANT_A_SLUG, TENANT_B_SLUG]]
    )
  )

const linkAccountToProfile = (profileId: string, email: string) =>
  asMaintenance((client) =>
    client.query(
      `insert into member_profile_account (organization_id, member_profile_id, user_id)
       select p.organization_id, p.id, u.id
         from member_profile p, "user" u
        where p.id = $1 and u.email = $2
       on conflict do nothing`,
      [profileId, email]
    )
  )

const unlinkAccountFromProfile = (profileId: string, email: string) =>
  asMaintenance((client) =>
    client.query(
      `delete from member_profile_account
        where member_profile_id = $1
          and user_id = (select id from "user" where email = $2)`,
      [profileId, email]
    )
  )

const newPasswordSession = async (
  browser: Browser,
  base: string,
  email: string
) => {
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

/** Un membre, connecté par le lien reçu, arrivé sur son espace. */
const newMemberSession = async (
  browser: Browser,
  base: string,
  email: string
) => {
  const context = await browser.newContext({
    locale: 'fr-FR',
    extraHTTPHeaders: {'x-forwarded-for': nextVisitorIp()},
  })
  await context.addCookies([{name: 'NEXT_LOCALE', value: 'fr', url: base}])
  const page = await context.newPage()
  const before = outboxFiles()
  await page.goto(`${base}/login`, {waitUntil: 'networkidle'})
  const address = page.getByLabel('Adresse email')
  await address.fill(email)
  await expect(address).toHaveValue(email)
  await page
    .getByRole('button', {name: 'Recevoir mon lien de connexion'})
    .click()
  await expect
    .poll(() => newMessagesTo(before, email).length, {timeout: 15_000})
    .toBe(1)
  await page.goto(loginLinkOf(newMessagesTo(before, email)[0]))
  await expect(page).toHaveURL(`${base}/dashboard`, {timeout: 15_000})
  return page
}

const waterCard = (page: Page) => page.getByRole('region', {name: CARD_NAME})

/** La section d'un compteur, par son numéro dans le titre. */
const meterSection = (page: Page, meterNumber: string) =>
  waterCard(page).getByRole('region', {
    name: new RegExp(`Compteur ${meterNumber}`),
  })

/**
 * La ligne du tableau d'un relevé (la vue en cartes est masquée en desktop).
 * Filtrée sur la seule cellule de date : la consommation de la ligne suivante
 * cite la même date (« depuis le … »).
 */
const readingRow = (section: Locator, date: string) =>
  section
    .getByRole('table')
    .locator('tbody tr')
    .filter({
      has: section.page().locator('td:first-child', {
        hasText: new RegExp(`^${date.replaceAll('/', '\\/')}$`),
      }),
    })

/** Les cellules « Index » et « Consommation de la période » d'un relevé. */
const indexCell = (section: Locator, date: string) =>
  readingRow(section, date).locator('td').nth(1)
const consumptionCell = (section: Locator, date: string) =>
  readingRow(section, date).locator('td').nth(2)

/**
 * Une date jj/mm/aaaa de l'année donnée. Le texte d'une section colle ses
 * cellules (« 10/07/2020 » + « 190 m³ » donne « 2020190 ») : chercher l'année
 * seule trouverait des années fantômes.
 */
const dateIn = (year: number) => new RegExp(`\\d{2}/\\d{2}/${year}`)

test.describe('Consommation d’eau du membre (s18)', () => {
  test.beforeAll(async () => {
    await clearReadings()
    await insertReadings()
  })

  test.afterAll(async () => {
    await clearReadings()
  })

  test.beforeEach(async () => {
    await resetRateLimits()
  })

  test('critère 4 — la vendeuse garde les relevés d’avant la vente, datés de sa vente', async ({
    browser,
  }) => {
    test.setTimeout(120_000)
    const moreau = await newMemberSession(browser, TENANT_A, MOREAU_EMAIL)
    try {
      await expect(waterCard(moreau)).toBeVisible({timeout: 20_000})
      const sold = meterSection(moreau, METER_SOLD)
      await expect(sold).toBeVisible()
      await expect(sold.getByRole('heading', {level: 3})).toContainText(
        'Parcelle 9'
      )
      await expect(sold.getByRole('heading', {level: 3})).toContainText(
        'vendue le 01/10/2019'
      )
      await expect(sold.getByRole('heading', {level: 4})).toHaveText(['2019'])
      await expect(indexCell(sold, '10/07/2019')).toHaveText('156 m³')
      await expect(consumptionCell(sold, '10/07/2019')).toHaveText(
        /^21 m³\s*depuis le 10\/01\/2019$/
      )
      await expect(consumptionCell(sold, '10/01/2019')).toHaveText(
        'Premier relevé de ce compteur ici'
      )
      await expect(sold).not.toContainText(dateIn(2020))
      await expect(sold).toContainText(
        'Les relevés postérieurs à la vente appartiennent au nouveau propriétaire'
      )
    } finally {
      await moreau.context().close()
    }
  })

  test('critère 4 — l’acquéreur voit les relevés d’après la vente, le premier sans consommation', async ({
    browser,
  }) => {
    test.setTimeout(120_000)
    await linkAccountToProfile(LAURENT_PROFILE_ID, PLAIN_MEMBER_A)
    try {
      const buyer = await newPasswordSession(browser, TENANT_A, PLAIN_MEMBER_A)
      try {
        await buyer.goto(`${TENANT_A}/dashboard`, {waitUntil: 'load'})
        await expect(waterCard(buyer)).toBeVisible({timeout: 20_000})
        const bought = meterSection(buyer, METER_SOLD)
        await expect(bought.getByRole('heading', {level: 4})).toHaveText([
          '2020',
        ])
        await expect(consumptionCell(bought, '10/07/2020')).toHaveText(
          /^18 m³\s*depuis le 10\/01\/2020$/
        )
        await expect(consumptionCell(bought, '10/01/2020')).toHaveText(
          'Premier relevé de ce compteur ici'
        )
        await expect(indexCell(bought, '10/01/2020')).toHaveText('172 m³')
        await expect(bought).not.toContainText(dateIn(2019))
        await expect(waterCard(buyer)).not.toContainText('135 m³')
        await expect(waterCard(buyer)).not.toContainText('156 m³')
      } finally {
        await buyer.context().close()
      }
    } finally {
      await unlinkAccountFromProfile(LAURENT_PROFILE_ID, PLAIN_MEMBER_A)
    }
  })

  test('critères 1 et 2 — deux compteurs, deux sections par année, avec la consommation, sans total', async ({
    browser,
  }) => {
    test.setTimeout(120_000)
    const meunier = await newMemberSession(browser, TENANT_A, MEUNIER.email)
    try {
      await expect(waterCard(meunier)).toBeVisible({timeout: 20_000})
      const first = meterSection(meunier, METER_12)
      const second = meterSection(meunier, METER_13)
      await expect(first.getByRole('heading', {level: 3})).toContainText(
        'Parcelle 12'
      )
      await expect(second.getByRole('heading', {level: 3})).toContainText(
        'Parcelle 13'
      )
      await expect(first.getByRole('heading', {level: 4})).toHaveText([
        '2026',
        '2025',
      ])
      await expect(indexCell(first, '03/02/2026')).toHaveText('483 m³')
      await expect(consumptionCell(first, '03/02/2026')).toHaveText(
        /^103 m³\s*depuis le 08\/08\/2025$/
      )
      await expect(consumptionCell(first, '08/08/2025')).toHaveText(
        /^62 m³\s*depuis le 31\/01\/2025$/
      )
      await expect(consumptionCell(second, '03/02/2026')).toHaveText(
        /^8 m³\s*depuis le 08\/08\/2025$/
      )
      await expect(waterCard(meunier)).not.toContainText(/total/i)
      await expect(waterCard(meunier)).not.toContainText('111 m³')
    } finally {
      await meunier.context().close()
    }
  })

  test('critère 3 — un membre de l’autre association ne voit aucun relevé de TechCorp', async ({
    browser,
  }) => {
    test.setTimeout(120_000)
    const sciPins = await newMemberSession(browser, TENANT_B, SCI_PINS_EMAIL)
    try {
      await expect(sciPins.getByRole('heading', {level: 1})).toBeVisible({
        timeout: 20_000,
      })
      await expect(sciPins.locator('body')).not.toContainText('00TS')
    } finally {
      await sciPins.context().close()
    }
  })

  test('critère 3 — un identifiant de fiche forgé dans l’URL ne montre rien d’un autre membre', async ({
    browser,
  }) => {
    test.setTimeout(120_000)
    const moreau = await newMemberSession(browser, TENANT_A, MOREAU_EMAIL)
    try {
      await moreau.goto(
        `${TENANT_A}/dashboard?memberProfileId=${MEUNIER.profileId}`,
        {waitUntil: 'load'}
      )
      await expect(waterCard(moreau)).toBeVisible({timeout: 20_000})
      await expect(meterSection(moreau, METER_SOLD)).toBeVisible()
      await expect(moreau.locator('body')).not.toContainText(METER_12)
      await expect(moreau.locator('body')).not.toContainText(METER_13)
      await expect(moreau.locator('body')).not.toContainText('483 m³')
    } finally {
      await moreau.context().close()
    }
  })

  test('critère 3 — sous le scope de Marketing Pro, la base ne rend aucun relevé de TechCorp', async () => {
    const [fromB, fromA] = await Promise.all([
      inTenant(TENANT_B_SLUG, (client) =>
        client.query(
          `select id from water_reading where meter_number like $1`,
          [METER_PREFIX]
        )
      ),
      inTenant(TENANT_A_SLUG, (client) =>
        client.query(
          `select id from water_reading where meter_number like $1`,
          [METER_PREFIX]
        )
      ),
    ])
    expect(fromA.rowCount, 'les relevés de la spec, sous TechCorp').toBe(
      READINGS.length
    )
    expect(
      fromB.rowCount,
      'un oubli de scope ne fuite pas : il ne retourne rien'
    ).toBe(0)
  })

  test('critère 5 — un compte avec parcelles et sans relevé lit le message d’attente', async ({
    browser,
  }) => {
    test.setTimeout(120_000)
    const lefevre = await newMemberSession(browser, TENANT_A, LEFEVRE_EMAIL)
    try {
      await expect(waterCard(lefevre)).toBeVisible({timeout: 20_000})
      await expect(waterCard(lefevre)).toContainText(
        'Aucun relevé importé pour l’instant'
      )
      await expect(waterCard(lefevre).getByRole('table')).toHaveCount(0)
    } finally {
      await lefevre.context().close()
    }
  })
})
