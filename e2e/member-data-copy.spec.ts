/* eslint-disable no-restricted-properties -- une spec e2e tourne hors de
   l'application : le fichier env.ts typé n'y est pas chargé. */
import fs from 'node:fs'
import path from 'node:path'

import {Browser, expect, Locator, Page, test} from '@playwright/test'
import {unzipSync} from 'fflate'

import {
  asMaintenance,
  inTenant,
  PARIS_DAY_SQL,
  tenantIdOf,
  withClient,
} from './support/database'
import {loginLinkOf, newMessagesTo, outboxFiles} from './support/outbox'
import {runSchedulerProcess} from './support/scheduler'

/**
 * Copie des données d'un membre — s40, critères 1 à 8 (ADR 088, ADR 089).
 *
 * Écrite **avant** le code (D13) : l'isolation se prouve sur l'archive
 * produite, entre membres (compte titulaire de deux fiches dont une vendue
 * en délai, proche sur la fiche d'un parent, autre membre, acquéreur) et
 * entre associations (`localhost` sert TechCorp, `127.0.0.1` Marketing Pro).
 * Le jeu d'essai est créé ici, sous un marqueur propre à l'exécution, et
 * nettoyé à la fin ; les fiches du seed ne sont jamais modifiées.
 */
const PORT = process.env.PLAYWRIGHT_PORT ?? '3000'
const TENANT_A = `http://localhost:${PORT}`
const TENANT_B = `http://127.0.0.1:${PORT}`
const TENANT_A_SLUG = 'techcorp-solutions'
const TENANT_B_SLUG = 'marketing-pro'

const PASSWORD = 'Azerty123'
/** Présidente de TechCorp. */
const OWNER_A = 'user-owner@gmail.com'
/** Présidente de Marketing Pro. */
const OWNER_B = 'admin-owner@gmail.com'

const RUN = `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`
const MARK = `s40-${RUN}`
const nameOf = (label: string) => `${label} ${MARK}`
const emailOf = (label: string) => `s40-${label}-${RUN}@example.test`

const HOLDER_EMAIL = emailOf('titulaire')
const RELATIVE_EMAIL = emailOf('proche')
const OTHER_EMAIL = emailOf('autre')
const BUYER_EMAIL = emailOf('acquereur')
/** Adresse de foyer partagée par la fiche Un et la fiche Autre (s54, ADR 057). */
const SHARED_EMAIL = emailOf('foyer')
const PROFILE_ONE = nameOf('Fiche Un')
const PROFILE_TWO = nameOf('Fiche Deux')
const PROFILE_OTHER = nameOf('Fiche Autre')
const PROFILE_BUYER = nameOf('Fiche Acquereur')
const HOLDER_NAME = nameOf('Titulaire')
const RELATIVE_NAME = nameOf('Proche')
const PARCEL_PREFIX = `S40${RUN.toUpperCase()}-`
const METER_PREFIX = `C40${RUN.toUpperCase()}-`

/** Jours avant aujourd'hui : la vente reste dans le délai de 6 mois du seed. */
const SALE_DAYS_AGO = 20

const MEMBER_CARD = 'Copie de mes données'
const BUREAU_CARD = 'Copie des données'
const EXPORT_ROOT = process.env.DATA_EXPORT_ROOT ?? '.exports'

test.use({locale: 'fr-FR'})
test.describe.configure({mode: 'serial'})

type Fixture = {
  organizationId: string
  holderUserId: string
  relativeUserId: string
  one: string
  two: string
  other: string
  buyer: string
  saleDay: string
  sharedRecipientId: string
  relativeRoleEventId: string
}

let fixture: Fixture

const parisDayOf = (offsetDays: number): string => {
  const instant = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000)
  return new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(instant)
}

const insertUser = (email: string, name: string) =>
  asMaintenance(async (client) => {
    const result = await client.query<{id: string}>(
      `insert into "user" (name, email, email_verified) values ($1, $2, true)
       returning id`,
      [name, email]
    )
    await client.query(
      `insert into member (organization_id, user_id, role, created_at)
       select id, $2, 'member', now() from organization where slug = $1`,
      [TENANT_A_SLUG, result.rows[0].id]
    )
    return result.rows[0].id
  })

const insertProfile = (organizationId: string, name: string) =>
  asMaintenance(async (client) => {
    const result = await client.query<{id: string}>(
      `insert into member_profile (organization_id, name) values ($1, $2)
       returning id`,
      [organizationId, name]
    )
    return result.rows[0].id
  })

const categoryOf = (organizationId: string, domain: string) =>
  asMaintenance(async (client) => {
    const existing = await client.query<{id: string}>(
      `select id from association_category
        where organization_id = $1 and domain = $2 and deleted_at is null
        order by created_at limit 1`,
      [organizationId, domain]
    )
    if (existing.rows[0]) return existing.rows[0].id
    const created = await client.query<{id: string}>(
      `insert into association_category (organization_id, domain, name)
       values ($1, $2, $3) returning id`,
      [organizationId, domain, nameOf(`Catégorie ${domain}`)]
    )
    return created.rows[0].id
  })

/** Le jeu d'essai : comptes, fiches, adresses, parcelles et leurs données. */
const seedFixture = async (): Promise<Fixture> => {
  const organizationId = await tenantIdOf(TENANT_A_SLUG)
  const holderUserId = await insertUser(HOLDER_EMAIL, HOLDER_NAME)
  const relativeUserId = await insertUser(RELATIVE_EMAIL, RELATIVE_NAME)
  const one = await insertProfile(organizationId, PROFILE_ONE)
  const two = await insertProfile(organizationId, PROFILE_TWO)
  const other = await insertProfile(organizationId, PROFILE_OTHER)
  const buyer = await insertProfile(organizationId, PROFILE_BUYER)
  const questionCategory = await categoryOf(organizationId, 'question')
  const reportCategory = await categoryOf(organizationId, 'report')
  const documentCategory = await categoryOf(organizationId, 'member_document')

  const seeded = await asMaintenance(async (client) => {
    const day = await client.query<{day: string}>(
      `select (${PARIS_DAY_SQL} - $1::int)::text as day`,
      [SALE_DAYS_AGO]
    )
    const sale = day.rows[0].day

    for (const [profile, email, role] of [
      [one, HOLDER_EMAIL, 'holder'],
      [one, RELATIVE_EMAIL, 'additional'],
      [two, HOLDER_EMAIL, 'holder'],
      [other, OTHER_EMAIL, 'holder'],
      [buyer, BUYER_EMAIL, 'holder'],
    ] as const) {
      await client.query(
        `insert into member_profile_email
           (organization_id, member_profile_id, email, role, status, origin)
         values ($1, $2, $3, $4, 'active', 'site')`,
        [organizationId, profile, email, role]
      )
    }
    for (const [profile, userId] of [
      [one, holderUserId],
      [one, relativeUserId],
      [two, holderUserId],
    ]) {
      await client.query(
        `insert into member_profile_account (organization_id, member_profile_id, user_id)
         values ($1, $2, $3)`,
        [organizationId, profile, userId]
      )
    }

    const parcels: Record<string, string> = {}
    for (const suffix of ['UN', 'DEUX', 'AUTRE']) {
      const parcel = await client.query<{id: string}>(
        `insert into parcel (organization_id, number, meter_number)
         values ($1, $2, $3) returning id`,
        [
          organizationId,
          `${PARCEL_PREFIX}${suffix}`,
          `${METER_PREFIX}${suffix}`,
        ]
      )
      parcels[suffix] = parcel.rows[0].id
    }
    const periods: [string, string, string, string | null][] = [
      [parcels.UN, one, '2020-01-01', null],
      [parcels.DEUX, two, '2018-01-01', sale],
      [parcels.DEUX, buyer, sale, null],
      [parcels.AUTRE, other, '2019-01-01', null],
    ]
    for (const [parcel, profile, startsOn, endsOn] of periods) {
      await client.query(
        `insert into parcel_ownership
           (organization_id, parcel_id, member_profile_id, starts_on, ends_on)
         values ($1, $2, $3, $4::date, $5::date)`,
        [organizationId, parcel, profile, startsOn, endsOn]
      )
    }

    const readings: [string, string, string][] = [
      [parcels.UN, 'UN', '2025-06-01'],
      [parcels.DEUX, 'DEUX', '2025-06-01'],
      [parcels.DEUX, 'DEUX', sale],
      [parcels.AUTRE, 'AUTRE', '2025-06-01'],
    ]
    for (const [parcel, suffix, readOn] of readings) {
      await client.query(
        `insert into water_reading
           (organization_id, parcel_id, meter_number, read_on, index_value)
         values ($1, $2, $3, $4::date, 100)`,
        [organizationId, parcel, `${METER_PREFIX}${suffix}`, readOn]
      )
    }

    const invoices: [string, string, string][] = [
      [two, parcels.DEUX, '2025-03-01'],
      [two, parcels.DEUX, sale],
      [other, parcels.AUTRE, '2025-03-01'],
    ]
    for (const [profile, parcel, issuedOn] of invoices) {
      await client.query(
        `insert into member_invoice
           (organization_id, member_profile_id, parcel_id, source, year,
            issued_on, due_on, amount_cents, status)
         values ($1, $2, $3, 'site', extract(year from $4::date)::int,
                 $4::date, $4::date + 30, 12000, 'à payer')`,
        [organizationId, profile, parcel, issuedOn]
      )
    }

    for (const [profile, title, documentDate] of [
      [two, nameOf('Document avant la vente'), '2025-03-01'],
      [two, nameOf('Document après la vente'), sale],
      [other, nameOf('Document autre'), '2025-03-01'],
    ]) {
      await client.query(
        `insert into member_document
           (organization_id, member_profile_id, title, category_id,
            document_date, file_key, file_bytes)
         values ($1, $2, $3, $4, $5::date,
                 $1::uuid::text || '/member-documents/' || $2::uuid::text || '/' || gen_random_uuid()::text || '.pdf',
                 10)`,
        [organizationId, profile, title, documentCategory, documentDate]
      )
    }

    await client.query(
      `insert into member_note
         (organization_id, member_profile_id, kind, channel, entry_date, body, author_name)
       values ($1, $2, 'note', null, ${PARIS_DAY_SQL}, $3, 'Bureau'),
              ($1, $2, 'exchange', 'phone', ${PARIS_DAY_SQL}, $4, 'Bureau')`,
      [organizationId, one, nameOf('Note interne'), nameOf('Échange consigné')]
    )
    await client.query(
      `insert into member_question (organization_id, member_id, category_id, body)
       values ($1, $2, $3, $4)`,
      [organizationId, one, questionCategory, nameOf('Question du titulaire')]
    )
    await client.query(
      `insert into incident_report
         (organization_id, category_id, location, description, reporter_name, member_id)
       values ($1, $2, $3, $4, $5, $6)`,
      [
        organizationId,
        reportCategory,
        nameOf('Chemin'),
        nameOf('Signalement du titulaire'),
        HOLDER_NAME,
        one,
      ]
    )

    const campaign = await client.query<{id: string}>(
      `insert into campaign
         (organization_id, submission_id, subject, body_markdown, target_kind,
          recipient_count, without_email_count, unsubscribed_count, status, send_date)
       values ($1, gen_random_uuid(), $2, 'Corps', 'all', 2, 0, 0, 'sent', ${PARIS_DAY_SQL})
       returning id`,
      [organizationId, nameOf('Campagne')]
    )
    const part = await client.query<{id: string}>(
      `insert into campaign_part
         (organization_id, campaign_id, number, scheduled_for, recipient_count, status)
       values ($1, $2, 1, ${PARIS_DAY_SQL}, 2, 'sent') returning id`,
      [organizationId, campaign.rows[0].id]
    )
    for (const [profile, email] of [
      [one, HOLDER_EMAIL],
      [other, OTHER_EMAIL],
    ]) {
      const recipient = await client.query<{id: string}>(
        `insert into campaign_recipient
           (organization_id, campaign_id, member_profile_id, email, part_id,
            status, unsubscribe_token)
         values ($1, $2, $3, $4, $5, 'sent', $6) returning id`,
        [
          organizationId,
          campaign.rows[0].id,
          profile,
          email,
          part.rows[0].id,
          `jeton-${RUN}-${email}`,
        ]
      )
      await client.query(
        `insert into campaign_recipient_profile
           (organization_id, campaign_recipient_id, member_profile_id)
         values ($1, $2, $3)`,
        [organizationId, recipient.rows[0].id, profile]
      )
    }

    const shared = await client.query<{id: string}>(
      `insert into campaign_recipient
         (organization_id, campaign_id, member_profile_id, email, part_id,
          status, unsubscribe_token)
       values ($1, $2, $3, $4, $5, 'sent', $6) returning id`,
      [
        organizationId,
        campaign.rows[0].id,
        other,
        SHARED_EMAIL,
        part.rows[0].id,
        `jeton-${RUN}-${SHARED_EMAIL}`,
      ]
    )
    for (const profile of [one, other]) {
      await client.query(
        `insert into campaign_recipient_profile
           (organization_id, campaign_recipient_id, member_profile_id)
         values ($1, $2, $3)`,
        [organizationId, shared.rows[0].id, profile]
      )
    }

    const roleEvent = await client.query<{id: string}>(
      `insert into member_role_event
         (organization_id, member_profile_id, target_user_id, target_name,
          author_name, from_role, to_role, reason)
       values ($1, $2, $3, $4, 'Bureau', null, 'member', 'assignment')
       returning id`,
      [organizationId, one, relativeUserId, RELATIVE_NAME]
    )
    return {
      sale,
      sharedRecipientId: shared.rows[0].id,
      relativeRoleEventId: roleEvent.rows[0].id,
    }
  })

  return {
    organizationId,
    holderUserId,
    relativeUserId,
    one,
    two,
    other,
    buyer,
    saleDay: seeded.sale,
    sharedRecipientId: seeded.sharedRecipientId,
    relativeRoleEventId: seeded.relativeRoleEventId,
  }
}

const cleanUp = () =>
  asMaintenance(async (client) => {
    const profiles = `(select id from member_profile where name like '%${MARK}')`
    await client.query(
      `delete from scheduled_job where kind like 'member_data_copy.%'
          and payload->>'copyId' in (
            select id::text from member_data_copy
             where requester_user_id in (select id from "user" where email like $1)
                or member_profile_ids && array(select id from member_profile where name like $2))`,
      [`s40-%-${RUN}@example.test`, `%${MARK}`]
    )
    await client.query(
      `delete from member_data_copy
        where requester_user_id in (select id from "user" where email like $1)
           or member_profile_ids && array(select id from member_profile where name like $2)`,
      [`s40-%-${RUN}@example.test`, `%${MARK}`]
    )
    await client.query(`delete from campaign where subject like $1`, [
      `%${MARK}`,
    ])
    await client.query(
      `delete from member_role_event where target_name like $1`,
      [`%${MARK}`]
    )
    for (const table of [
      'member_note',
      'member_question',
      'member_document',
      'member_invoice',
    ]) {
      const column =
        table === 'member_question' ? 'member_id' : 'member_profile_id'
      await client.query(`delete from ${table} where ${column} in ${profiles}`)
    }
    await client.query(
      `delete from incident_report where member_id in ${profiles}`
    )
    await client.query(`delete from water_reading where meter_number like $1`, [
      `${METER_PREFIX}%`,
    ])
    await client.query(
      `delete from parcel_ownership where member_profile_id in ${profiles}`
    )
    await client.query(`delete from parcel where number like $1`, [
      `${PARCEL_PREFIX}%`,
    ])
    await client.query(`delete from member_profile where name like $1`, [
      `%${MARK}`,
    ])
    await client.query(`delete from association_category where name like $1`, [
      `%${MARK}`,
    ])
    await client.query(`delete from "user" where email like $1`, [
      `s40-%-${RUN}@example.test`,
    ])
  })

const removeArchives = async () => {
  fs.rmSync(
    path.join(EXPORT_ROOT, await tenantIdOf(TENANT_A_SLUG), 'member-copies'),
    {recursive: true, force: true}
  )
}

const resetRateLimits = () =>
  asMaintenance((client) =>
    client.query(
      `delete from rate_limit_event
        where organization_id in (select id from organization where slug = any($1))`,
      [[TENANT_A_SLUG, TENANT_B_SLUG]]
    )
  )

const VISITOR_RUN = Date.now().toString(16).slice(-4)
let visitorCount = 0
const nextVisitorIp = () =>
  `2001:db8:540:${VISITOR_RUN}::${(++visitorCount).toString(16)}`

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

/** Connexion du bureau par `/login/prestataire` (mot de passe). */
const newBureauSession = async (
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

const memberCard = (page: Page) => page.getByRole('region', {name: MEMBER_CARD})
const bureauCard = (page: Page) => page.getByRole('region', {name: BUREAU_CARD})

const openMemberSpace = async (page: Page) => {
  await page.goto(`${TENANT_A}/dashboard`, {waitUntil: 'load'})
  await expect(memberCard(page)).toBeVisible({timeout: 20_000})
}

const openProfile = async (page: Page, profileId: string) => {
  await page.goto(`${TENANT_A}/bureau/proprietaires/${profileId}`, {
    waitUntil: 'load',
  })
  await expect(bureauCard(page)).toBeVisible({timeout: 20_000})
}

/** Rechargements bornés jusqu'à l'état attendu de la carte. */
const waitForBadge = async (
  open: () => Promise<void>,
  card: () => Locator,
  badge: string
) => {
  await expect(async () => {
    await open()
    await expect(card().getByText(badge, {exact: true}).first()).toBeVisible({
      timeout: 2_000,
    })
  }).toPass({timeout: 120_000, intervals: [2_000, 3_000, 5_000]})
}

type Archive = {names: string[]; text: (name: string) => string; all: string}

const downloadFrom = async (page: Page, href: string): Promise<Archive> => {
  const response = await page.request.get(`${TENANT_A}${href}`)
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toBe('application/zip')
  expect(response.headers()['content-disposition']).toMatch(
    /^attachment; filename="copie-donnees-\d{4}-\d{2}-\d{2}\.zip"$/
  )
  const entries = unzipSync(new Uint8Array(await response.body()))
  const text = (name: string) => Buffer.from(entries[name]).toString('utf8')
  const names = Object.keys(entries)
  return {
    names,
    text,
    all: names.map((name) => `${name}\n${text(name)}`).join('\n'),
  }
}

const hrefOf = async (card: Locator, name: string) =>
  (await card.getByRole('link', {name}).getAttribute('href')) ?? ''

/** Les lignes d'un CSV de l'archive, en-tête compris, champs décotés. */
const parseCsv = (csv: string): string[][] => {
  const rows: string[][] = []
  let field = ''
  let row: string[] = []
  let quoted = false
  const body = csv.slice(1)
  for (let index = 0; index < body.length; index += 1) {
    const char = body[index]
    if (quoted) {
      if (char === '"' && body[index + 1] === '"') {
        field += '"'
        index += 1
      } else if (char === '"') quoted = false
      else field += char
    } else if (char === '"') quoted = true
    else if (char === ';') {
      row.push(field)
      field = ''
    } else if (char === '\r' && body[index + 1] === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
      index += 1
    } else field += char
  }
  return rows
}

/** Les valeurs d'une colonne d'un CSV de l'archive. */
const columnOf = (archive: Archive, file: string, column: string) => {
  const [header, ...rows] = parseCsv(archive.text(file))
  const index = header.indexOf(column)
  expect(index, `${file} : ${column}`).toBeGreaterThanOrEqual(0)
  return rows.map((row) => row[index])
}

const latestCopyOf = (where: string, values: unknown[]) =>
  inTenant(TENANT_A_SLUG, async (client) => {
    const result = await client.query<{
      id: string
      status: string
      delivered_on: string | null
      delivery_mode: string | null
      member_profile_ids: string[]
    }>(
      `select id, status, delivered_on::text, delivery_mode, member_profile_ids
         from member_data_copy where ${where}
        order by requested_at desc limit 1`,
      values
    )
    return result.rows[0]
  })

/** Rien de l'autre membre ni de l'acquéreur, dans aucune entrée. */
const expectNothingOfOthers = (archive: Archive) => {
  for (const forbidden of [
    fixture.other,
    fixture.buyer,
    PROFILE_OTHER,
    PROFILE_BUYER,
    OTHER_EMAIL,
    BUYER_EMAIL,
  ]) {
    expect(archive.all, forbidden).not.toContain(forbidden)
  }
}

test.describe('Copie des données d’un membre (s40)', () => {
  test.beforeAll(async () => {
    await removeArchives()
    fixture = await seedFixture()
  })

  test.afterAll(async () => {
    await cleanUp()
    await removeArchives()
  })

  test.beforeEach(async () => {
    await resetRateLimits()
  })

  test('critères 1 à 5 et 7 : le titulaire reçoit ses deux fiches, rien d’autre, la vente coupe la fiche vendue', async ({
    browser,
  }) => {
    test.setTimeout(300_000)
    const before = outboxFiles()
    const page = await newMemberSession(browser, TENANT_A, HOLDER_EMAIL)

    await openMemberSpace(page)
    await expect(memberCard(page)).toContainText(PROFILE_ONE)
    await expect(memberCard(page)).toContainText(PROFILE_TWO)
    await memberCard(page)
      .getByRole('button', {name: 'Demander ma copie'})
      .click()
    await expect(
      page.getByRole('status').filter({hasText: 'Demande enregistrée.'})
    ).toBeVisible({timeout: 15_000})

    runSchedulerProcess()
    await waitForBadge(
      () => openMemberSpace(page),
      () => memberCard(page),
      'Prête'
    )

    const copy = await latestCopyOf('requester_user_id = $1', [
      fixture.holderUserId,
    ])
    expect(copy.status).toBe('ready')
    expect(copy.delivered_on).toBeNull()
    expect([...copy.member_profile_ids].sort()).toEqual(
      [fixture.one, fixture.two].sort()
    )

    const archive = await downloadFrom(
      page,
      await hrefOf(memberCard(page), 'Télécharger ma copie')
    )
    expect(archive.names).toContain('README.txt')
    expect(archive.names).toContain('compte/compte.csv')
    expect(archive.names).not.toContain('tables/member_note.csv')
    expect(archive.names).not.toContain('tables/contact_message.csv')
    expect(archive.names).not.toContain('contenus-structures.json')
    expect(archive.all).not.toContain(nameOf('Note interne'))
    expect(archive.all).not.toContain(nameOf('Échange consigné'))
    expect(archive.text('README.txt')).toContain('bureau')
    expectNothingOfOthers(archive)

    expect(
      [...columnOf(archive, 'tables/member_profile.csv', 'id')].sort()
    ).toEqual([fixture.one, fixture.two].sort())
    expect(archive.text('tables/member_question.csv')).toContain(
      nameOf('Question du titulaire')
    )
    expect(archive.text('tables/incident_report.csv')).toContain(
      nameOf('Signalement du titulaire')
    )

    const readDays = columnOf(archive, 'tables/water_reading.csv', 'read_on')
    expect(readDays).not.toContain(fixture.saleDay)
    for (const file of ['member_invoice', 'member_document']) {
      const column = file === 'member_invoice' ? 'issued_on' : 'document_date'
      for (const day of columnOf(archive, `tables/${file}.csv`, column)) {
        expect(day < fixture.saleDay, `${file} ${day}`).toBe(true)
      }
    }
    expect(archive.all).not.toContain(nameOf('Document après la vente'))
    expect(
      columnOf(archive, 'tables/parcel_ownership.csv', 'member_profile_id')
    ).not.toContain(fixture.buyer)
    expect(parseCsv(archive.text('tables/parcel.csv'))[0]).not.toContain(
      'meter_number'
    )
    expect(
      new Set(
        columnOf(
          archive,
          'tables/campaign_recipient_profile.csv',
          'member_profile_id'
        )
      )
    ).toEqual(new Set([fixture.one]))
    expect(columnOf(archive, 'compte/compte.csv', 'email')).toEqual([
      HOLDER_EMAIL,
    ])

    // M2 : l'adresse de foyer, partagée avec la fiche Autre, entre dans la
    // copie sans l'identifiant de la fiche qu'elle désigne.
    const recipientsHeader = parseCsv(
      archive.text('tables/campaign_recipient.csv')
    )[0]
    expect(recipientsHeader).not.toContain('member_profile_id')
    expect(columnOf(archive, 'tables/campaign_recipient.csv', 'id')).toContain(
      fixture.sharedRecipientId
    )
    expect(archive.text('tables/campaign_recipient.csv')).toContain(
      SHARED_EMAIL
    )

    const delivered = await latestCopyOf('id = $1', [copy.id])
    expect(delivered.delivery_mode).toBe('download')
    expect(delivered.delivered_on).toBeTruthy()
    await openMemberSpace(page)
    await expect(memberCard(page)).toContainText('Téléchargée le')

    await expect(async () => {
      const mails = newMessagesTo(before, HOLDER_EMAIL).filter((mail) =>
        mail.subject?.includes('copie')
      )
      expect(mails).toHaveLength(1)
      expect(mails[0].text).toContain(`${TENANT_A}/dashboard`)
      expect(mails[0].text).not.toContain('/api/member-data-copy')
    }).toPass({timeout: 30_000})
    expect(newMessagesTo(before, RELATIVE_EMAIL)).toHaveLength(0)
    expect(newMessagesTo(before, OTHER_EMAIL)).toHaveLength(0)
    await page.context().close()
  })

  test('critère 3 : le proche ne reçoit que son compte, aucune ligne de la fiche du parent', async ({
    browser,
  }) => {
    test.setTimeout(300_000)
    const page = await newMemberSession(browser, TENANT_A, RELATIVE_EMAIL)

    await openMemberSpace(page)
    await expect(memberCard(page)).toContainText(
      'adresse supplémentaire sur la fiche de'
    )
    await memberCard(page)
      .getByRole('button', {name: 'Demander ma copie'})
      .click()
    await expect(
      page.getByRole('status').filter({hasText: 'Demande enregistrée.'})
    ).toBeVisible({timeout: 15_000})
    runSchedulerProcess()
    await waitForBadge(
      () => openMemberSpace(page),
      () => memberCard(page),
      'Prête'
    )

    const archive = await downloadFrom(
      page,
      await hrefOf(memberCard(page), 'Télécharger ma copie')
    )
    expect(columnOf(archive, 'compte/compte.csv', 'email')).toEqual([
      RELATIVE_EMAIL,
    ])
    for (const table of [
      'member_profile',
      'member_profile_email',
      'member_profile_account',
      'member_invoice',
      'member_question',
      'parcel_ownership',
    ]) {
      expect(archive.names, table).not.toContain(`tables/${table}.csv`)
    }
    expect(archive.all).not.toContain(fixture.one)
    expect(archive.all).not.toContain(PROFILE_ONE)
    expect(archive.all).not.toContain(HOLDER_EMAIL)
    expectNothingOfOthers(archive)

    // M2 : sa trace de rôle, posée sur la fiche du parent, entre dans sa
    // copie par son compte, la fiche du parent vidée.
    const events = parseCsv(archive.text('tables/member_role_event.csv'))
    const [header] = events
    const trace = events.find(
      (row) => row[header.indexOf('id')] === fixture.relativeRoleEventId
    )
    expect(trace, 'trace de rôle du proche').toBeDefined()
    expect(trace?.[header.indexOf('member_profile_id')]).toBe('')
    expect(trace?.[header.indexOf('target_user_id')]).toBe(
      fixture.relativeUserId
    )
    await page.context().close()
  })

  test('critère 6 : le bureau produit la copie complète, fil s24 compris, et trace la remise', async ({
    browser,
  }) => {
    test.setTimeout(300_000)
    const before = outboxFiles()
    const page = await newBureauSession(browser, TENANT_A, OWNER_A)

    await openProfile(page, fixture.one)
    const card = bureauCard(page)
    await expect(card).toContainText(PROFILE_TWO)
    await card.getByLabel('Demande reçue le', {exact: true}).fill(parisDayOf(2))
    await card.getByRole('radio', {name: 'Courrier'}).check()
    await card.getByRole('button', {name: 'Produire la copie complète'}).click()
    await expect(card).toContainText('après aujourd’hui')
    expect(
      await latestCopyOf(
        `channel <> 'online' and subject_member_profile_id = $1`,
        [fixture.one]
      )
    ).toBeUndefined()

    await card.getByLabel('Demande reçue le', {exact: true}).fill(parisDayOf(0))
    await card.getByRole('button', {name: 'Produire la copie complète'}).click()
    await expect(
      page.getByRole('status').filter({hasText: 'Copie demandée.'})
    ).toBeVisible({timeout: 15_000})
    runSchedulerProcess()
    await waitForBadge(
      () => openProfile(page, fixture.one),
      () => bureauCard(page),
      'Prête'
    )

    const copy = await latestCopyOf(
      `channel = 'mail' and subject_member_profile_id = $1`,
      [fixture.one]
    )
    expect([...copy.member_profile_ids].sort()).toEqual(
      [fixture.one, fixture.two].sort()
    )
    const archive = await downloadFrom(
      page,
      await hrefOf(bureauCard(page), 'Télécharger la copie')
    )
    expect(
      new Set(columnOf(archive, 'tables/member_note.csv', 'kind'))
    ).toEqual(new Set(['note', 'exchange']))
    expect(archive.all).toContain(nameOf('Document après la vente'))
    expectNothingOfOthers(archive)
    expect((await latestCopyOf('id = $1', [copy.id])).delivered_on).toBeNull()

    await bureauCard(page)
      .getByRole('button', {name: 'Marquer comme remise'})
      .click()
    const dialog = page.getByRole('dialog', {
      name: 'Marquer la copie comme remise',
    })
    await dialog.getByLabel('Remise le', {exact: true}).fill(parisDayOf(0))
    await dialog.getByRole('radio', {name: 'Par courrier'}).check()
    await dialog.getByRole('button', {name: 'Enregistrer la remise'}).click()
    await expect(
      page.getByRole('status').filter({hasText: 'Remise enregistrée.'})
    ).toBeVisible({timeout: 15_000})
    await openProfile(page, fixture.one)
    await expect(
      bureauCard(page).getByRole('region', {name: 'Historique des demandes'})
    ).toContainText('par courrier')
    const traced = await latestCopyOf('id = $1', [copy.id])
    expect(traced.delivery_mode).toBe('mail')
    expect(traced.delivered_on).toBeTruthy()

    await openProfile(page, fixture.other)
    await expect(bureauCard(page)).toContainText('n’a pas de compte')
    await bureauCard(page).getByRole('radio', {name: 'En personne'}).check()
    await bureauCard(page)
      .getByRole('button', {name: 'Produire la copie complète'})
      .click()
    await expect(
      page.getByRole('status').filter({hasText: 'Copie demandée.'})
    ).toBeVisible({timeout: 15_000})
    runSchedulerProcess()
    await waitForBadge(
      () => openProfile(page, fixture.other),
      () => bureauCard(page),
      'Prête'
    )
    const otherCopy = await latestCopyOf(
      `channel = 'in_person' and subject_member_profile_id = $1`,
      [fixture.other]
    )
    expect(otherCopy.member_profile_ids).toEqual([fixture.other])
    const otherArchive = await downloadFrom(
      page,
      await hrefOf(bureauCard(page), 'Télécharger la copie')
    )
    expect(otherArchive.all).not.toContain(fixture.one)
    expect(otherArchive.all).not.toContain(HOLDER_EMAIL)

    await expect(async () => {
      const mails = newMessagesTo(before, OWNER_A).filter(
        (mail) =>
          mail.subject?.includes('copie') &&
          mail.text.includes(`/bureau/proprietaires/${fixture.one}`)
      )
      expect(mails).toHaveLength(1)
      expect(mails[0].text).not.toContain('/api/member-data-copy')
    }).toPass({timeout: 30_000})
    expect(
      newMessagesTo(before, HOLDER_EMAIL).filter((mail) =>
        mail.subject?.includes('copie')
      )
    ).toHaveLength(0)
    await page.context().close()
  })

  test('accès croisé : la route et la table refusent tout ce qui n’est pas à soi', async ({
    browser,
  }) => {
    test.setTimeout(180_000)
    const holderCopy = await latestCopyOf(
      `channel = 'online' and requester_user_id = $1`,
      [fixture.holderUserId]
    )
    const relativeCopy = await latestCopyOf(
      `channel = 'online' and requester_user_id = $1`,
      [fixture.relativeUserId]
    )
    const bureauCopy = await latestCopyOf(
      `channel = 'mail' and subject_member_profile_id = $1`,
      [fixture.one]
    )

    const holder = await newMemberSession(browser, TENANT_A, HOLDER_EMAIL)
    for (const id of [relativeCopy.id, bureauCopy.id]) {
      const response = await holder.request.get(
        `${TENANT_A}/api/member-data-copy/${id}`
      )
      expect(response.status(), id).toBe(404)
    }
    await holder.context().close()

    const ownerB = await newBureauSession(browser, TENANT_B, OWNER_B)
    const crossTenant = await ownerB.request.get(
      `${TENANT_B}/api/member-data-copy/${holderCopy.id}`
    )
    expect(crossTenant.status()).toBe(404)
    await ownerB.context().close()

    const anonymous = await browser.newContext()
    const unauthenticated = await anonymous.request.get(
      `${TENANT_A}/api/member-data-copy/${holderCopy.id}`
    )
    expect(unauthenticated.status()).toBe(401)
    await anonymous.close()

    await inTenant(TENANT_B_SLUG, async (client) => {
      const read = await client.query(
        `select 1 from member_data_copy where organization_id = $1`,
        [fixture.organizationId]
      )
      expect(read.rowCount).toBe(0)
      const write = await client.query(
        `update member_data_copy set status = 'failed' where organization_id = $1`,
        [fixture.organizationId]
      )
      expect(write.rowCount).toBe(0)
    })
    await withClient(async (client) => {
      const unscoped = await client.query(`select 1 from member_data_copy`)
      expect(unscoped.rowCount).toBe(0)
    })
  })

  test('purge : à l’échéance, l’archive est effacée et la trace reste', async ({
    browser,
  }) => {
    test.setTimeout(180_000)
    const copy = await latestCopyOf(
      `channel = 'online' and requester_user_id = $1`,
      [fixture.holderUserId]
    )
    await asMaintenance(async (client) => {
      await client.query(
        `update member_data_copy set expires_at = now() - interval '1 minute'
          where id = $1`,
        [copy.id]
      )
      await client.query(
        `update scheduled_job set run_after = now() - interval '1 minute'
          where kind = 'member_data_copy.purge' and idempotency_key = $1`,
        [copy.id]
      )
    })

    runSchedulerProcess()

    const page = await newMemberSession(browser, TENANT_A, HOLDER_EMAIL)
    await openMemberSpace(page)
    await expect(
      memberCard(page).getByText('Expirée', {exact: true})
    ).toBeVisible()
    const served = await page.request.get(
      `${TENANT_A}/api/member-data-copy/${copy.id}`
    )
    expect(served.status()).toBe(404)
    expect(
      fs.existsSync(
        path.join(
          EXPORT_ROOT,
          fixture.organizationId,
          'member-copies',
          `${copy.id}.zip`
        )
      )
    ).toBe(false)
    const traced = await latestCopyOf('id = $1', [copy.id])
    expect(traced.status).toBe('expired')
    expect(traced.delivery_mode).toBe('download')
    await page.context().close()
  })
})
