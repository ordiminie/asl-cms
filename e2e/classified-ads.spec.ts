/* eslint-disable no-restricted-properties -- une spec e2e tourne hors de
   l'application : le fichier env.ts typé n'y est pas chargé. */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import {Browser, expect, Page, test} from '@playwright/test'
import dotenv from 'dotenv'
import {Client} from 'pg'

/**
 * Petites annonces entre membres — s35a (critères 1 à 4) et s35b (modération
 * par le bureau, critères 1 à 3), isolation entre associations (ADR 081).
 *
 * Ce que seuls un navigateur, deux domaines et une vraie base prouvent : une
 * annonce soumise depuis l'espace membre reste invisible des autres membres
 * tant qu'elle est en attente ; le bureau la rejette avec un motif, que
 * l'auteur lit avant de la corriger et de la renvoyer ; le bureau la modifie
 * puis l'accepte : elle apparaît dans sa catégorie avec les seules
 * coordonnées saisies, et l'auteur lit « publiée après modification » ; le
 * bureau la supprime. Son auteur supprime la sienne. Le module désactivé n'a
 * aucun point d'entrée ; la RLS isole les deux associations.
 *
 * `localhost` sert TechCorp Solutions (module `annonces` actif dans le seed),
 * `127.0.0.1` Marketing Pro (module inactif).
 */

const PORT = process.env.PLAYWRIGHT_PORT ?? '3000'
/** TechCorp Solutions dans le seed. */
const TENANT_A = `http://localhost:${PORT}`
/** Marketing Pro dans le seed. */
const TENANT_B = `http://127.0.0.1:${PORT}`

const PASSWORD = 'Azerty123'
/** Présidente de TechCorp Solutions. */
const OWNER_A = 'user-owner@gmail.com'
/** Membre du bureau (rôle `board`) de Marketing Pro. */
const BOARD_B = 'user-admin@gmail.com'

/** Autrice des annonces : une fiche de TechCorp liée à un compte. */
const MOREAU = {
  email: 'lucie.moreau@example.test',
  name: 'Lucie Moreau',
  profileId: 'a1200000-0000-4000-8000-000000000006',
}
/** Un autre membre de TechCorp, lecteur de la page des annonces. */
const LEFEVRE_EMAIL = 'bernard.lefevre@example.test'
/** Une fiche dans chaque association : il sert le cas « module désactivé ». */
const POMMIER_EMAIL = 'gerard.pommier@example.test'

/** Les catégories de départ, lues à la même source que l'activation (ADR 081). */
const STARTING_CATEGORIES: readonly string[] = (
  JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'messages/fr.json'), 'utf8')
  ) as {ClassifiedAdStartingCategories: {names: string[]}}
).ClassifiedAdStartingCategories.names
const CATEGORY = 'Services'

const ADS_ROUTE = '/dashboard/annonces'
const NEW_AD_ROUTE = '/dashboard/annonces/nouvelle'
const BUREAU_ADS_ROUTE = '/bureau/annonces'
const CATEGORIES_ROUTE = '/bureau/annonces/categories'
const LINK_SENT_TITLE = 'Consultez votre boîte mail'
const SIDEBAR = '[data-sidebar="sidebar"]'

const RUN = `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`
const markerOf = (label: string) => `${label} s35a-${RUN}`

const VISITOR_RUN = Date.now().toString(16).slice(-4)
let visitorCount = 0
/** Adresse IPv6 de documentation, propre à cet essai et à ce navigateur. */
const nextVisitorIp = () =>
  `2001:db8:535:${VISITOR_RUN}::${(++visitorCount).toString(16)}`

type OutboxMessage = {to: string; text: string}

test.use({locale: 'fr-FR'})
test.describe.configure({mode: 'serial'})

const outboxDir = () =>
  process.env.EMAIL_OUTBOX_DIR ?? path.join(os.tmpdir(), 'asl-cms-email-outbox')

const outboxFiles = (): Set<string> => {
  const dir = outboxDir()
  return new Set(
    fs.existsSync(dir)
      ? fs.readdirSync(dir).filter((file) => file.endsWith('.json'))
      : []
  )
}

const messagesTo = (before: Set<string>, to: string): OutboxMessage[] =>
  [...outboxFiles()]
    .filter((file) => !before.has(file))
    .map(
      (file) =>
        JSON.parse(
          fs.readFileSync(path.join(outboxDir(), file), 'utf8')
        ) as OutboxMessage
    )
    .filter((message) => message.to === to)

const databaseUrl = () => {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL

  const testEnvPath = path.resolve(process.cwd(), '.env.test')
  const parsed = fs.existsSync(testEnvPath)
    ? dotenv.parse(fs.readFileSync(testEnvPath))
    : {}
  if (!parsed.DATABASE_URL) {
    throw new Error(
      'DATABASE_URL introuvable : les preuves SQL attaquent la base en direct.'
    )
  }
  return parsed.DATABASE_URL
}

/** Une connexion sous le rôle applicatif, soumis à la RLS forcée. */
const withAppRoleClient = async <T>(
  callback: (client: Client) => Promise<T>
): Promise<T> => {
  const client = new Client({connectionString: databaseUrl()})
  await client.connect()
  try {
    return await callback(client)
  } finally {
    await client.end()
  }
}

const inTransaction = async <T>(
  client: Client,
  setting: [string, string],
  callback: () => Promise<T>
): Promise<T> => {
  await client.query('begin')
  try {
    await client.query(`select set_config($1, $2, true)`, setting)
    const result = await callback()
    await client.query('commit')
    return result
  } catch (error) {
    await client.query('rollback')
    throw error
  }
}

/** Sous le scope d'une association, comme le produit. */
const inTenantScope = <T>(
  organizationId: string,
  callback: (client: Client) => Promise<T>
) =>
  withAppRoleClient((client) =>
    inTransaction(client, ['app.organization_id', organizationId], () =>
      callback(client)
    )
  )

/** Préparation et nettoyage hors scope : le seul `bypass` de la spec. */
const asMaintenance = <T>(callback: (client: Client) => Promise<T>) =>
  withAppRoleClient((client) =>
    inTransaction(client, ['app.bypass_rls', 'on'], () => callback(client))
  )

const tenantIds = () =>
  withAppRoleClient(async (client) => {
    const result = await client.query<{slug: string; id: string}>(
      `select slug, id from organization where slug in ('techcorp-solutions', 'marketing-pro')`
    )
    const bySlug = new Map(result.rows.map((row) => [row.slug, row.id]))
    const a = bySlug.get('techcorp-solutions')
    const b = bySlug.get('marketing-pro')
    expect(a, 'le seed doit porter les deux associations').toBeTruthy()
    expect(b, 'le seed doit porter les deux associations').toBeTruthy()
    return {a: a as string, b: b as string}
  })

/** Les catégories actives des annonces de TechCorp, lues sous son scope. */
const activeCategoriesOfTenantA = async () => {
  const {a} = await tenantIds()
  return inTenantScope(a, async (client) => {
    const result = await client.query<{id: string; name: string}>(
      `select id, name from association_category
        where domain = 'classified_ad' and deleted_at is null order by name`
    )
    return result.rows
  })
}

const categoryIdOf = async (name: string) => {
  const found = (await activeCategoriesOfTenantA()).find(
    (row) => row.name === name
  )
  expect(found, `la catégorie « ${name} » doit exister`).toBeTruthy()
  return (found as {id: string}).id
}

type StoredAd = {
  id: string
  member_id: string
  status: string
  contact_phone: string | null
  contact_email: string | null
  rejection_reason: string | null
  resubmitted_at: Date | null
  edited_by_board: boolean
  published_at: Date | null
}

/** L'annonce de TechCorp dont le titre porte `marker`, lue sous son scope. */
const storedAdOfTenantA = async (
  marker: string
): Promise<StoredAd | undefined> => {
  const {a} = await tenantIds()
  return inTenantScope(a, async (client) => {
    const result = await client.query<StoredAd>(
      `select id, member_id, status, contact_phone, contact_email,
              rejection_reason, resubmitted_at, edited_by_board, published_at
         from classified_ad where title like $1`,
      [`%${marker}%`]
    )
    return result.rows[0]
  })
}

/** Une annonce de Moreau écrite directement sous le scope de TechCorp. */
const insertAdOfTenantA = async (input: {
  title: string
  status: 'pending' | 'published'
  rejectionReason?: string
}) => {
  const {a} = await tenantIds()
  const categoryId = await categoryIdOf(CATEGORY)
  return inTenantScope(a, async (client) => {
    const result = await client.query<{id: string}>(
      `insert into classified_ad
         (organization_id, member_id, category_id, title, body, contact_email,
          status, rejection_reason, rejected_at, published_at)
       values ($1, $2, $3, $4, 'Texte de l’annonce.', $5, $6, $7, $8, $9)
       returning id`,
      [
        a,
        MOREAU.profileId,
        categoryId,
        input.title,
        MOREAU.email,
        input.status,
        input.rejectionReason ?? null,
        null,
        input.status === 'published' ? new Date() : null,
      ]
    )
    return result.rows[0].id
  })
}

/** Chaque essai nettoie ce qu'il a écrit. */
const cleanUpRun = () =>
  asMaintenance((client) =>
    client.query(`delete from classified_ad where title like $1`, [`%${RUN}%`])
  )

/**
 * Les liens de connexion sont plafonnés par adresse et par jour : chaque essai
 * repart de compteurs vides (précédent : `member-questions.spec.ts`).
 */
const resetRateLimits = () =>
  asMaintenance((client) =>
    client.query(
      `delete from rate_limit_event
        where organization_id in (select id from organization where slug = any($1))`,
      [['techcorp-solutions', 'marketing-pro']]
    )
  )

const login = async (page: Page, base: string, email: string) => {
  await page.goto(`${base}/login/prestataire`)
  await expect(page.locator('form')).toBeVisible()
  await page.fill('input[name="email"]', email)
  await page.fill('input[name="password"]', PASSWORD)
  await page.click('button[type="submit"]')
  await page.waitForURL((url) => !url.toString().includes('/login'), {
    timeout: 15_000,
  })
}

/** Session du bureau ; le cookie `NEXT_LOCALE` fait répondre les actions en français. */
const newBoardSession = async (
  browser: Browser,
  base: string,
  email: string
) => {
  const context = await browser.newContext({locale: 'fr-FR'})
  await context.addCookies([{name: 'NEXT_LOCALE', value: 'fr', url: base}])
  const page = await context.newPage()
  await login(page, base, email)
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
  await expect(
    page.getByRole('heading', {level: 1, name: LINK_SENT_TITLE})
  ).toBeVisible({timeout: 15_000})
  await expect
    .poll(() => messagesTo(before, email).length, {timeout: 10_000})
    .toBe(1)
  const link = messagesTo(before, email)[0].text.match(
    /https?:\/\/\S+\/magic-link\/verify\?\S+/
  )?.[0]
  expect(link, 'la version texte porte l’URL en clair').toBeTruthy()
  await page.goto(link as string)
  await expect(page).toHaveURL(`${base}/dashboard`, {timeout: 15_000})
  return page
}

const hubCard = (page: Page) =>
  page.getByRole('region', {name: 'Petites annonces'})
const myAds = (page: Page) => page.getByRole('region', {name: 'Mes annonces'})
const myAdLine = (page: Page, title: string) =>
  myAds(page).getByRole('listitem').filter({hasText: title})

const openAds = async (page: Page, base = TENANT_A) => {
  await page.goto(`${base}${ADS_ROUTE}`, {waitUntil: 'networkidle'})
  await expect(
    page.getByRole('heading', {level: 1, name: 'Petites annonces'})
  ).toBeVisible({timeout: 60_000})
}

/** Soumet une annonce depuis l'espace : la carte du hub, puis le formulaire. */
const submitAsMember = async (
  page: Page,
  input: {title: string; body: string; phone: string}
) => {
  await page.goto(`${TENANT_A}/dashboard`, {waitUntil: 'networkidle'})
  await hubCard(page).getByRole('link', {name: 'Voir les annonces'}).click()
  await expect(
    page.getByRole('heading', {level: 1, name: 'Petites annonces'})
  ).toBeVisible({timeout: 60_000})
  await page.getByRole('link', {name: 'Publier une annonce'}).click()
  await expect(
    page.getByRole('heading', {level: 1, name: 'Publier une annonce'})
  ).toBeVisible({timeout: 60_000})
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('textbox', {name: 'Téléphone'})).toHaveValue('')
  await expect(page.getByRole('textbox', {name: 'Email'})).toHaveValue('')
  await page.getByRole('combobox', {name: 'Catégorie'}).click()
  await page.getByRole('option', {name: CATEGORY}).click()
  await page.getByRole('textbox', {name: 'Titre'}).fill(input.title)
  await page.getByRole('textbox', {name: 'Texte de l’annonce'}).fill(input.body)
  await page.getByRole('textbox', {name: 'Téléphone'}).fill(input.phone)
  await page.getByRole('button', {name: 'Envoyer l’annonce au bureau'}).click()
  await expect(page).toHaveURL(`${TENANT_A}${ADS_ROUTE}?annonce=envoyee`, {
    timeout: 15_000,
  })
}

const queueRow = (page: Page, title: string) =>
  page
    .getByRole('region', {name: /^À modérer/})
    .getByRole('row')
    .filter({hasText: title})
const publishedRow = (page: Page, title: string) =>
  page
    .getByRole('region', {name: /^Publiées/})
    .getByRole('row')
    .filter({hasText: title})

const openBureauAds = async (page: Page) => {
  await page.goto(`${TENANT_A}${BUREAU_ADS_ROUTE}`, {waitUntil: 'networkidle'})
  await expect(
    page.getByRole('heading', {level: 1, name: 'Petites annonces'})
  ).toBeVisible({timeout: 60_000})
}

/** De la file à l'examen d'une annonce (écran F1). */
const reviewFromQueue = async (page: Page, title: string) => {
  await openBureauAds(page)
  await queueRow(page, title)
    .getByRole('link', {name: /Examiner/})
    .click()
  await expect(
    page.getByRole('heading', {level: 1, name: 'Examiner l’annonce'})
  ).toBeVisible({timeout: 60_000})
  await page.waitForLoadState('networkidle')
}

test.describe('Petites annonces entre membres (s35a)', () => {
  test.beforeEach(async () => {
    await resetRateLimits()
  })

  test.afterAll(async () => {
    await cleanUpRun()
  })

  test('critère 2 — les cinq catégories de départ, et leur écran au bureau', async ({
    browser,
  }) => {
    test.setTimeout(120_000)
    const names = (await activeCategoriesOfTenantA()).map((row) => row.name)
    expect(names).toEqual(expect.arrayContaining([...STARTING_CATEGORIES]))
    expect(STARTING_CATEGORIES).toHaveLength(5)

    const owner = await newBoardSession(browser, TENANT_A, OWNER_A)
    try {
      await owner.goto(`${TENANT_A}/bureau`, {waitUntil: 'load'})
      await expect(
        owner.locator(SIDEBAR).getByRole('link', {
          name: 'Petites annonces',
          exact: true,
        })
      ).toHaveAttribute('href', BUREAU_ADS_ROUTE)
      await owner.goto(`${TENANT_A}${CATEGORIES_ROUTE}`, {waitUntil: 'load'})
      await expect(
        owner.getByRole('heading', {level: 1, name: 'Catégories des annonces'})
      ).toBeVisible({timeout: 20_000})
      await expect(owner.getByText(/sur 10 possibles/)).toBeVisible()
      for (const name of STARTING_CATEGORIES) {
        await expect(
          owner.getByRole('table').getByText(name, {exact: true})
        ).toBeVisible()
      }
      await expect(owner.getByText('Adresse de routage')).toHaveCount(0)
    } finally {
      await owner.context().close()
    }
  })

  test('s35a critères 1 et 3 — soumise, en attente et invisible des autres ; supprimée par son auteur', async ({
    browser,
  }) => {
    test.setTimeout(240_000)
    const title = markerOf('Remorque à prêter')
    const phone = '06 00 00 00 03'

    const moreau = await newMemberSession(browser, TENANT_A, MOREAU.email)
    const lefevre = await newMemberSession(browser, TENANT_A, LEFEVRE_EMAIL)
    try {
      await submitAsMember(moreau, {
        title,
        body: 'Remorque bâchée, prêtée le week-end.',
        phone,
      })
      await expect(
        myAds(moreau).getByRole('status').filter({
          hasText: 'Annonce envoyée au bureau.',
        })
      ).toBeVisible({timeout: 15_000})
      await expect(myAdLine(moreau, title)).toContainText(
        'En attente de modération'
      )

      const stored = await storedAdOfTenantA(title)
      expect(stored?.status).toBe('pending')
      expect(stored?.member_id).toBe(MOREAU.profileId)
      expect(stored?.contact_phone).toBe(phone)
      expect(stored?.contact_email).toBeNull()

      await openAds(lefevre)
      await expect(lefevre.getByText(title)).toHaveCount(0)

      await myAdLine(moreau, title)
        .getByRole('button', {name: /Supprimer/})
        .click()
      await moreau
        .getByRole('alertdialog')
        .getByRole('button', {name: 'Supprimer l’annonce'})
        .click()
      await expect(myAdLine(moreau, title)).toHaveCount(0, {timeout: 15_000})
      await expect.poll(() => storedAdOfTenantA(title)).toBeUndefined()
    } finally {
      await moreau.context().close()
      await lefevre.context().close()
    }
  })

  test('s35b critères 1 à 3 — rejetée avec motif, corrigée, modifiée puis acceptée, lue dans sa catégorie, supprimée par le bureau', async ({
    browser,
  }) => {
    test.setTimeout(420_000)
    const title = markerOf('Garde de chats')
    const corrected = markerOf('Garde de chats, sans tarif')
    const edited = markerOf('Garde de chats — relue par le bureau')
    const reason = markerOf('Merci de retirer le tarif horaire.')
    const phone = '06 00 00 00 02'

    const moreau = await newMemberSession(browser, TENANT_A, MOREAU.email)
    const lefevre = await newMemberSession(browser, TENANT_A, LEFEVRE_EMAIL)
    const owner = await newBoardSession(browser, TENANT_A, OWNER_A)
    try {
      await submitAsMember(moreau, {
        title,
        body: 'Je passe nourrir vos chats, 10 € de l’heure.',
        phone,
      })

      // Le bureau rejette avec un motif (F2).
      await reviewFromQueue(owner, title)
      await expect(
        owner.getByRole('link', {name: MOREAU.name, exact: true})
      ).toBeVisible()
      const preview = owner.getByRole('region', {
        name: 'Ce que les membres liront',
      })
      await expect(preview.getByRole('heading', {name: title})).toBeVisible()
      await expect(preview.getByText(MOREAU.name)).toHaveCount(0)
      await owner.getByRole('button', {name: 'Rejeter', exact: true}).click()
      const dialog = owner.getByRole('dialog')
      await dialog.getByRole('button', {name: 'Rejeter l’annonce'}).click()
      await expect(
        dialog.getByText('Un point à corriger.', {exact: true})
      ).toBeVisible()
      await dialog.getByLabel('Motif du rejet').fill(reason)
      await dialog.getByRole('button', {name: 'Rejeter l’annonce'}).click()
      await expect(owner).toHaveURL(/\/bureau\/annonces\?decision=rejetee/, {
        timeout: 15_000,
      })
      await expect(
        owner.getByRole('status').filter({hasText: 'Annonce rejetée'})
      ).toBeVisible({timeout: 15_000})
      expect((await storedAdOfTenantA(title))?.status).toBe('rejected')

      // L'auteur lit le motif, corrige et renvoie (critère 1 : informé).
      await moreau.goto(`${TENANT_A}/dashboard`, {waitUntil: 'networkidle'})
      await expect(hubCard(moreau)).toContainText(
        'Le bureau a rejeté une de vos annonces.'
      )
      await openAds(moreau)
      await expect(myAdLine(moreau, title)).toContainText('Rejetée')
      await expect(myAdLine(moreau, title)).toContainText(reason)
      await myAdLine(moreau, title)
        .getByRole('link', {name: 'Corriger l’annonce'})
        .click()
      await expect(
        moreau.getByRole('heading', {level: 1, name: 'Corriger votre annonce'})
      ).toBeVisible({timeout: 60_000})
      await moreau.waitForLoadState('networkidle')
      await moreau.getByRole('textbox', {name: 'Titre'}).fill(corrected)
      await moreau
        .getByRole('button', {name: 'Renvoyer l’annonce au bureau'})
        .click()
      await expect(moreau).toHaveURL(
        `${TENANT_A}${ADS_ROUTE}?annonce=envoyee`,
        {timeout: 15_000}
      )
      await expect(myAdLine(moreau, corrected)).toContainText(
        'En attente de modération'
      )

      // Le bureau la voit renvoyée, lit l'historique sans décideur, la
      // modifie puis l'accepte (F3).
      await openBureauAds(owner)
      await expect(queueRow(owner, corrected)).toContainText(
        'Renvoyée après correction'
      )
      await reviewFromQueue(owner, corrected)
      const history = owner
        .getByRole('definition')
        .filter({hasText: 'Rejetée le'})
      await expect(history).toContainText(reason)
      await expect(history).toContainText('puis renvoyée après correction')
      await expect(history).not.toContainText(' par ')
      await owner.getByRole('link', {name: 'Modifier puis accepter'}).click()
      await expect(
        owner.getByRole('heading', {level: 1, name: 'Modifier puis accepter'})
      ).toBeVisible({timeout: 60_000})
      await owner.waitForLoadState('networkidle')
      await expect(owner.getByRole('textbox', {name: 'Titre'})).toHaveValue(
        corrected
      )
      await owner.getByRole('textbox', {name: 'Titre'}).fill(edited)
      await owner
        .getByRole('button', {name: 'Accepter avec ces modifications'})
        .click()
      await expect(owner).toHaveURL(/\/bureau\/annonces\?decision=acceptee/, {
        timeout: 15_000,
      })
      await expect(
        owner.getByRole('status').filter({hasText: 'Annonce acceptée'})
      ).toContainText(CATEGORY, {timeout: 15_000})

      const published = await storedAdOfTenantA(edited)
      expect(published?.status).toBe('published')
      expect(published?.edited_by_board).toBe(true)
      expect(published?.published_at).not.toBeNull()

      // Publiée : dans sa catégorie, pour un autre membre, avec les seules
      // coordonnées saisies, sans identité (critère 2).
      await openAds(lefevre)
      const category = lefevre.getByRole('region', {name: CATEGORY})
      await expect(category.getByText(edited)).toBeVisible()
      await expect(category.getByRole('link', {name: phone})).toHaveAttribute(
        'href',
        'tel:0600000002'
      )
      await expect(lefevre.getByText(MOREAU.name)).toHaveCount(0)
      await expect(lefevre.getByText(MOREAU.email)).toHaveCount(0)

      // L'auteur lit « publiée après modification », sans l'ancien motif.
      await openAds(moreau)
      await expect(myAdLine(moreau, edited)).toContainText('Publiée')
      await expect(myAdLine(moreau, edited)).toContainText(
        'Publiée après modification par le bureau.'
      )
      await expect(myAdLine(moreau, edited)).not.toContainText(reason)

      // Le bureau la supprime (critère 3, F4).
      await openBureauAds(owner)
      await publishedRow(owner, edited)
        .getByRole('button', {name: /Supprimer/})
        .click()
      const confirm = owner.getByRole('alertdialog')
      await expect(confirm).toContainText(MOREAU.name)
      await confirm.getByRole('button', {name: 'Supprimer l’annonce'}).click()
      await expect(publishedRow(owner, edited)).toHaveCount(0, {
        timeout: 15_000,
      })
      await expect.poll(() => storedAdOfTenantA(edited)).toBeUndefined()

      await openAds(lefevre)
      await expect(lefevre.getByText(edited)).toHaveCount(0)
    } finally {
      await moreau.context().close()
      await lefevre.context().close()
      await owner.context().close()
    }
  })

  test('critère 4 — module désactivé (Marketing Pro) : aucun point d’entrée, ni page ni formulaire', async ({
    browser,
  }) => {
    test.setTimeout(180_000)
    const pommier = await newMemberSession(browser, TENANT_B, POMMIER_EMAIL)
    try {
      await pommier.goto(`${TENANT_B}/dashboard`, {waitUntil: 'networkidle'})
      await expect(pommier.getByRole('heading', {level: 1})).toBeVisible({
        timeout: 60_000,
      })
      await expect(hubCard(pommier)).toHaveCount(0)
      await expect(pommier.getByText('Petites annonces')).toHaveCount(0)
      await expect(pommier.locator(`a[href*="${ADS_ROUTE}"]`)).toHaveCount(0)

      // `notFound()` rend un 200 sous Cache Components (ADR 013) : la preuve
      // est l'absence du contenu du module.
      for (const route of [ADS_ROUTE, NEW_AD_ROUTE]) {
        await pommier.goto(`${TENANT_B}${route}`, {waitUntil: 'load'})
        await expect(
          pommier.getByRole('heading', {name: 'Petites annonces'})
        ).toHaveCount(0)
        await expect(
          pommier.getByRole('heading', {name: 'Publier une annonce'})
        ).toHaveCount(0)
        await expect(pommier.getByRole('textbox', {name: 'Titre'})).toHaveCount(
          0
        )
      }
    } finally {
      await pommier.context().close()
    }

    const boardB = await newBoardSession(browser, TENANT_B, BOARD_B)
    try {
      await boardB.goto(`${TENANT_B}/bureau`, {waitUntil: 'load'})
      await expect(boardB.locator(SIDEBAR)).toBeVisible({timeout: 20_000})
      await expect(
        boardB.locator(SIDEBAR).getByRole('link', {name: 'Petites annonces'})
      ).toHaveCount(0)
      await boardB.goto(`${TENANT_B}${CATEGORIES_ROUTE}`, {waitUntil: 'load'})
      await expect(
        boardB.getByRole('heading', {name: 'Catégories des annonces'})
      ).toHaveCount(0)
      await expect(boardB.getByText(/sur 10 possibles/)).toHaveCount(0)

      await boardB.goto(`${TENANT_B}${BUREAU_ADS_ROUTE}`, {waitUntil: 'load'})
      await expect(
        boardB.getByRole('heading', {name: 'Petites annonces'})
      ).toHaveCount(0)
      await expect(
        boardB.getByRole('region', {name: /^À modérer/})
      ).toHaveCount(0)
      await expect(boardB.getByRole('region', {name: /^Publiées/})).toHaveCount(
        0
      )
    } finally {
      await boardB.context().close()
    }
  })

  test('isolation — depuis Marketing Pro, aucune annonce ni catégorie d’annonces de TechCorp n’est lisible ni modifiable', async () => {
    const ids = await tenantIds()
    const categoryOfA = await categoryIdOf(CATEGORY)
    const isolated = markerOf('Isolation RLS')
    const adOfA = await insertAdOfTenantA({
      title: isolated,
      status: 'published',
    })

    const seenFromB = await inTenantScope(ids.b, async (client) => ({
      ad: await client.query(`select id from classified_ad where id = $1`, [
        adOfA,
      ]),
      category: await client.query(
        `select id from association_category where id = $1`,
        [categoryOfA]
      ),
      classifiedCategoriesOfA: await client.query(
        `select id from association_category
          where domain = 'classified_ad' and organization_id = $1`,
        [ids.a]
      ),
      updatedAd: await client.query(
        `update classified_ad set title = 'détourné' where id = $1`,
        [adOfA]
      ),
      deletedAd: await client.query(`delete from classified_ad where id = $1`, [
        adOfA,
      ]),
      updatedCategory: await client.query(
        `update association_category set name = 'détourné' where id = $1`,
        [categoryOfA]
      ),
    }))
    expect(seenFromB.ad.rowCount, 'un oubli de scope ne fuite pas').toBe(0)
    expect(seenFromB.category.rowCount).toBe(0)
    expect(seenFromB.classifiedCategoriesOfA.rowCount).toBe(0)
    expect(seenFromB.updatedAd.rowCount).toBe(0)
    expect(seenFromB.deletedAd.rowCount).toBe(0)
    expect(seenFromB.updatedCategory.rowCount).toBe(0)

    const withoutScope = await withAppRoleClient((client) =>
      client.query(`select id from classified_ad where id = $1`, [adOfA])
    )
    expect(withoutScope.rowCount).toBe(0)
    expect((await storedAdOfTenantA(isolated))?.id).toBe(adOfA)
  })

  test('isolation s35b — depuis Marketing Pro, ni la file, ni l’examen, ni les publiées, ni une décision n’atteignent une annonce de TechCorp', async ({
    browser,
  }) => {
    test.setTimeout(120_000)
    const ids = await tenantIds()
    const pendingTitle = markerOf('Isolation file')
    const publishedTitle = markerOf('Isolation publiées')
    const pendingOfA = await insertAdOfTenantA({
      title: pendingTitle,
      status: 'pending',
    })
    const publishedOfA = await insertAdOfTenantA({
      title: publishedTitle,
      status: 'published',
    })

    // Les lectures et l'écriture du bureau, telles que les DAO les posent.
    const seenFromB = await inTenantScope(ids.b, async (client) => ({
      queue: await client.query(
        `select classified_ad.id from classified_ad
           join association_category on classified_ad.category_id = association_category.id
           join member_profile on classified_ad.member_id = member_profile.id
          where classified_ad.organization_id = $1 and classified_ad.status = 'pending'
          order by classified_ad.submitted_at asc, classified_ad.id asc`,
        [ids.a]
      ),
      review: await client.query(
        `select classified_ad.id from classified_ad
           join association_category on classified_ad.category_id = association_category.id
           join member_profile on classified_ad.member_id = member_profile.id
          where classified_ad.id = $1`,
        [pendingOfA]
      ),
      publishedPage: await client.query(
        `select classified_ad.id from classified_ad
           join association_category on classified_ad.category_id = association_category.id
           join member_profile on classified_ad.member_id = member_profile.id
          where classified_ad.organization_id = $1 and classified_ad.status = 'published'
          order by classified_ad.published_at desc, classified_ad.id desc
          limit 25 offset 0`,
        [ids.a]
      ),
      accepted: await client.query(
        `update classified_ad set status = 'published', published_at = now()
          where id = $1 and status = 'pending'`,
        [pendingOfA]
      ),
      rejected: await client.query(
        `update classified_ad set status = 'rejected', rejection_reason = 'détourné',
                rejected_at = now()
          where id = $1 and status = 'pending'`,
        [pendingOfA]
      ),
      deleted: await client.query(`delete from classified_ad where id = $1`, [
        publishedOfA,
      ]),
    }))
    expect(seenFromB.queue.rowCount, 'un oubli de scope ne fuite pas').toBe(0)
    expect(seenFromB.review.rowCount).toBe(0)
    expect(seenFromB.publishedPage.rowCount).toBe(0)
    expect(seenFromB.accepted.rowCount).toBe(0)
    expect(seenFromB.rejected.rowCount).toBe(0)
    expect(seenFromB.deleted.rowCount).toBe(0)
    expect((await storedAdOfTenantA(pendingTitle))?.status).toBe('pending')
    expect((await storedAdOfTenantA(publishedTitle))?.status).toBe('published')

    // Au navigateur, la garde du module répond avant la RLS : l'adresse
    // directe de l'annonce ne rend rien du module (`notFound()` rend un 200).
    const boardB = await newBoardSession(browser, TENANT_B, BOARD_B)
    try {
      await boardB.goto(`${TENANT_B}${BUREAU_ADS_ROUTE}/${pendingOfA}`, {
        waitUntil: 'load',
      })
      await expect(
        boardB.getByRole('heading', {name: 'Examiner l’annonce'})
      ).toHaveCount(0)
      await expect(boardB.getByText(pendingTitle)).toHaveCount(0)
      await boardB.goto(
        `${TENANT_B}${BUREAU_ADS_ROUTE}/${pendingOfA}/modifier`,
        {waitUntil: 'load'}
      )
      await expect(
        boardB.getByRole('heading', {name: 'Modifier puis accepter'})
      ).toHaveCount(0)
      await expect(boardB.getByRole('textbox', {name: 'Titre'})).toHaveCount(0)
    } finally {
      await boardB.context().close()
    }
  })
})
