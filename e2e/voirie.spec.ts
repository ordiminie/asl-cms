/* eslint-disable no-restricted-properties -- une spec e2e tourne hors de
   l'application : le fichier env.ts typé n'y est pas chargé. */
import fs from 'node:fs'
import path from 'node:path'

import {Browser, expect, Page, test} from '@playwright/test'
import dotenv from 'dotenv'
import {Client} from 'pg'

/**
 * Module voirie — s34 (critères 1 à 4), ADR 082 et ADR 083.
 *
 * Ce que seuls un navigateur, deux domaines et une vraie base prouvent : le
 * bureau crée un chemin et un portail avec statut et message, change le
 * statut d'un chemin et réordonne les chemins, et la page publique `/voirie`
 * les montre dans cet ordre ; il dépose puis remplace le plan, l'adresse de
 * l'image change et l'ancienne clé quitte la base ; un plan trop lourd est
 * refusé. Module désactivé : ni page, ni entrée de barre, ni entrée libre du
 * menu, ni ligne du sitemap. La RLS isole les deux associations.
 *
 * `localhost` sert TechCorp Solutions (module `voirie` actif dans le seed),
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

const PUBLIC_ROUTE = '/voirie'
const BUREAU_ROUTE = '/bureau/voirie'
const NEW_ROUTE = '/bureau/voirie/nouveau'
const STATUSES_ROUTE = '/bureau/voirie/statuts'
const NAVIGATION_ROUTE = '/bureau/navigation'
const SIDEBAR = '[data-sidebar="sidebar"]'
const ADD_LINK_DIALOG = 'Ajouter une adresse au menu'

const RUN = `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`
const markerOf = (label: string) => `${label} s34-${RUN}`

/** Un PNG minimal valide : la validation juge la signature binaire. */
const PNG_FIXTURE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
)
/** Au-delà du plafond des images de contenu (5 Mo) : signature PNG en tête. */
const heavyPng = () => {
  const buffer = Buffer.alloc(6 * 1024 * 1024)
  PNG_FIXTURE.copy(buffer)
  return buffer
}

test.use({locale: 'fr-FR'})
test.describe.configure({mode: 'serial'})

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

type StoredItem = {
  id: string
  kind: string
  rank: number
  status: string
  name: string
}

/** Les éléments de TechCorp de cet essai, lus sous son scope, par rang. */
const storedItemsOfTenantA = async (): Promise<StoredItem[]> => {
  const {a} = await tenantIds()
  return inTenantScope(a, async (client) => {
    const result = await client.query<StoredItem>(
      `select i.id, i.kind, i.rank, c.name as status, i.name
         from voirie_item i join association_category c on c.id = i.status_id
        order by i.kind, i.rank`
    )
    return result.rows
  })
}

type StoredPlan = {image_key: string; byte_size: number; uploaded_at: Date}

const storedPlanOf = async (
  organizationId: string
): Promise<StoredPlan | undefined> =>
  inTenantScope(organizationId, async (client) => {
    const result = await client.query<StoredPlan>(
      `select image_key, byte_size, uploaded_at from voirie_plan`
    )
    return result.rows[0]
  })

const storedFileExists = (key: string): boolean | undefined => {
  const root = process.env.LOCAL_STORAGE_ROOT
  if (!root) return undefined
  return fs.existsSync(path.join(root, key))
}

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

/** Remplit et envoie le formulaire d'un chemin ou d'un portail. */
const submitItem = async (
  page: Page,
  input: {
    kind: 'Chemin' | 'Portail'
    name: string
    status: string
    message?: string
  },
  submitLabel: string
) => {
  await expect(page.getByRole('textbox', {name: /Nom/})).toBeVisible({
    timeout: 20_000,
  })
  await page.getByRole('radio', {name: input.kind}).click()
  await page.getByRole('textbox', {name: /Nom/}).fill(input.name)
  await page.getByRole('combobox', {name: 'Statut'}).click()
  await page.getByRole('option', {name: input.status, exact: true}).click()
  await page.getByRole('textbox', {name: /Message/}).fill(input.message ?? '')
  await page.getByRole('button', {name: submitLabel}).click()
  await page.waitForURL(/\/bureau\/voirie\?enregistre=/, {timeout: 20_000})
}

const listRegion = (page: Page, list: 'Chemins' | 'Portails') =>
  page.getByRole('region', {name: new RegExp(`^${list} \\(\\d+\\)$`)})

const rowOf = (page: Page, list: 'Chemins' | 'Portails', name: string) =>
  listRegion(page, list).locator('li', {hasText: name})

/** Ajoute une entrée libre au menu (s50), effet immédiat. */
const addMenuLink = async (page: Page, base: string, label: string) => {
  await page.goto(`${base}${NAVIGATION_ROUTE}`, {waitUntil: 'load'})
  const dialog = page.getByRole('dialog', {name: ADD_LINK_DIALOG})
  await expect(async () => {
    if (!(await dialog.isVisible())) {
      await page.getByRole('button', {name: 'Ajouter une adresse'}).click()
    }
    await expect(dialog).toBeVisible({timeout: 2000})
  }).toPass({timeout: 30_000})
  await dialog.getByLabel('Libellé', {exact: true}).fill(label)
  await dialog.getByLabel('Adresse', {exact: true}).fill(PUBLIC_ROUTE)
  await dialog.getByRole('button', {name: 'Ajouter au menu'}).click()
  await expect(dialog).toBeHidden({timeout: 20_000})
}

/** Retire une entrée du menu par l'écran, qui invalide la navigation. */
const removeMenuLink = async (page: Page, base: string, label: string) => {
  await expect(async () => {
    await page.goto(`${base}${NAVIGATION_ROUTE}`, {waitUntil: 'load'})
    const row = page.locator('li', {hasText: label})
    if (await row.isVisible()) {
      await row.getByRole('button', {name: 'Retirer du menu'}).click()
      await page.goto(`${base}${NAVIGATION_ROUTE}`, {waitUntil: 'load'})
    }
    await expect(page.locator('li', {hasText: label})).toBeHidden({
      timeout: 5000,
    })
  }).toPass({timeout: 30_000})
}

/** Chaque essai nettoie ce qu'il a écrit. */
const cleanUpRun = () =>
  asMaintenance(async (client) => {
    await client.query(`delete from voirie_item where name like $1`, [
      `%s34-${RUN}%`,
    ])
    await client.query(`delete from menu_item where label like $1`, [
      `%s34-${RUN}%`,
    ])
  })

test.afterAll(async () => {
  await cleanUpRun()
})

test.describe('Module voirie (s34)', () => {
  test('critères 1 et 2 — le bureau saisit et ordonne, /voirie montre dans cet ordre', async ({
    browser,
  }) => {
    test.setTimeout(180_000)
    const firstPath = markerOf('Allée des Saules')
    const secondPath = markerOf('Chemin des Prés')
    const gate = markerOf('Portail du lavoir')
    const owner = await newBoardSession(browser, TENANT_A, OWNER_A)
    try {
      await owner.goto(`${TENANT_A}${NEW_ROUTE}`, {waitUntil: 'load'})
      await submitItem(
        owner,
        {
          kind: 'Chemin',
          name: firstPath,
          status: 'À réparer',
          message:
            'Nid-de-poule devant le n° 7.\nIntervention prévue en janvier.',
        },
        'Ajouter à la liste'
      )
      await expect(owner.getByText(`« ${firstPath} » enregistré`)).toBeVisible()

      await owner.goto(`${TENANT_A}${NEW_ROUTE}`, {waitUntil: 'load'})
      await submitItem(
        owner,
        {kind: 'Chemin', name: secondPath, status: 'Bon état'},
        'Ajouter à la liste'
      )
      await owner.goto(`${TENANT_A}${NEW_ROUTE}`, {waitUntil: 'load'})
      await submitItem(
        owner,
        {
          kind: 'Portail',
          name: gate,
          status: 'À remplacer',
          message: 'Portail à remplacer.',
        },
        'Ajouter à la liste'
      )

      // Création en fin de liste : le second chemin suit le premier.
      const created = (await storedItemsOfTenantA()).filter((item) =>
        [firstPath, secondPath, gate].includes(item.name)
      )
      expect(created).toHaveLength(3)

      // Modifier le statut d'un chemin.
      await owner.goto(`${TENANT_A}${BUREAU_ROUTE}`, {waitUntil: 'load'})
      await rowOf(owner, 'Chemins', firstPath)
        .getByRole('link', {name: `Modifier « ${firstPath} »`})
        .click()
      await submitItem(
        owner,
        {
          kind: 'Chemin',
          name: firstPath,
          status: 'Travaux en cours',
          message:
            'Nid-de-poule devant le n° 7.\nIntervention prévue en janvier.',
        },
        'Enregistrer les modifications'
      )
      await expect(owner.getByText('statut « Travaux en cours »')).toBeVisible()

      // Réordonner les chemins : le second monte au-dessus du premier.
      await owner.goto(`${TENANT_A}${BUREAU_ROUTE}`, {waitUntil: 'load'})
      await rowOf(owner, 'Chemins', secondPath)
        .getByRole('button', {name: 'Monter'})
        .click()
      await expect
        .poll(
          async () => {
            const items = await storedItemsOfTenantA()
            const rankOf = (name: string) =>
              items.find((item) => item.name === name)?.rank ?? -1
            return rankOf(secondPath) < rankOf(firstPath)
          },
          {timeout: 20_000}
        )
        .toBe(true)
    } finally {
      await owner.context().close()
    }

    // Le visiteur : chemins puis portails, ordre du bureau, badge et message.
    const visitor = await browser.newContext({locale: 'fr-FR'})
    const page = await visitor.newPage()
    try {
      await page.goto(`${TENANT_A}${PUBLIC_ROUTE}`, {waitUntil: 'load'})
      await expect(
        page.getByRole('heading', {level: 1, name: 'Voirie'})
      ).toBeVisible({timeout: 20_000})
      const paths = page.getByRole('region', {name: 'Chemins'})
      const pathNames = await paths.locator('h3').allTextContents()
      expect(pathNames.indexOf(secondPath)).toBeLessThan(
        pathNames.indexOf(firstPath)
      )
      const firstRow = paths.locator('li', {hasText: firstPath})
      await expect(firstRow.getByText('Travaux en cours')).toBeVisible()
      await expect(
        firstRow.getByText(/Intervention prévue en janvier/)
      ).toBeVisible()
      const gates = page.getByRole('region', {name: 'Portails'})
      await expect(gates.locator('li', {hasText: gate})).toContainText(
        'À remplacer'
      )
      await expect(page.getByRole('button')).toHaveCount(0)
    } finally {
      await visitor.close()
    }
  })

  test('critère 3 — déposer puis remplacer le plan met à jour la page ; trop lourd, refusé', async ({
    browser,
  }) => {
    test.setTimeout(180_000)
    const {a} = await tenantIds()
    const original = await storedPlanOf(a)
    const owner = await newBoardSession(browser, TENANT_A, OWNER_A)
    try {
      await owner.goto(`${TENANT_A}${BUREAU_ROUTE}`, {waitUntil: 'load'})
      const input = owner.getByTestId('voirie-plan-input')
      await input.setInputFiles({
        name: 'plan-voiries.png',
        mimeType: 'image/png',
        buffer: PNG_FIXTURE,
      })
      await expect(owner.getByText(/^Plan (déposé|remplacé)\./)).toBeVisible({
        timeout: 20_000,
      })
      const first = await storedPlanOf(a)
      expect(first?.image_key).toMatch(new RegExp(`^${a}/voirie/${a}/plan-`))

      const visitor = await browser.newContext({locale: 'fr-FR'})
      const page = await visitor.newPage()
      await page.goto(`${TENANT_A}${PUBLIC_ROUTE}`, {waitUntil: 'load'})
      const plan = page.getByRole('img', {name: /^Plan des voiries de /})
      await expect(plan).toHaveAttribute(
        'src',
        `/api/files/${first?.image_key}`,
        {timeout: 20_000}
      )
      await expect(
        page.getByRole('link', {name: /Ouvrir le plan en taille réelle/})
      ).toHaveAttribute('href', `/api/files/${first?.image_key}`)

      // Remplacer : l'adresse de l'image change, l'ancienne clé quitte la base.
      await owner.goto(`${TENANT_A}${BUREAU_ROUTE}`, {waitUntil: 'load'})
      await owner.getByTestId('voirie-plan-input').setInputFiles({
        name: 'plan-voiries-2027.png',
        mimeType: 'image/png',
        buffer: PNG_FIXTURE,
      })
      await expect(owner.getByText(/^Plan remplacé\./)).toBeVisible({
        timeout: 20_000,
      })
      const second = await storedPlanOf(a)
      expect(second?.image_key).toBeTruthy()
      expect(second?.image_key).not.toBe(first?.image_key)
      if (first) expect(storedFileExists(first.image_key)).not.toBe(true)

      await page.goto(`${TENANT_A}${PUBLIC_ROUTE}`, {waitUntil: 'load'})
      await expect(
        page.getByRole('img', {name: /^Plan des voiries de /})
      ).toHaveAttribute('src', `/api/files/${second?.image_key}`, {
        timeout: 20_000,
      })
      await visitor.close()

      // Trop lourd : refusé, le plan en ligne reste.
      await owner.getByTestId('voirie-plan-input').setInputFiles({
        name: 'plan-scanne.png',
        mimeType: 'image/png',
        buffer: heavyPng(),
      })
      await expect(owner.getByText(/au-delà de 5 Mo/)).toBeVisible({
        timeout: 20_000,
      })
      expect((await storedPlanOf(a))?.image_key).toBe(second?.image_key)

      // Nettoyage : la ligne d'origine revient, le fichier de l'essai part.
      await asMaintenance(async (client) => {
        if (original) {
          await client.query(
            `update voirie_plan set image_key = $2, byte_size = $3, uploaded_at = $4
              where organization_id = $1`,
            [a, original.image_key, original.byte_size, original.uploaded_at]
          )
        } else {
          await client.query(
            `delete from voirie_plan where organization_id = $1`,
            [a]
          )
        }
      })
      const root = process.env.LOCAL_STORAGE_ROOT
      if (root && second) {
        fs.rmSync(path.join(root, second.image_key), {force: true})
      }
    } finally {
      await owner.context().close()
    }
  })

  test('critère 4 — module désactivé (Marketing Pro) : ni page, ni barre, ni menu, ni sitemap ; présents chez TechCorp', async ({
    browser,
  }) => {
    test.setTimeout(240_000)
    const labelA = markerOf('Voirie A')
    const labelB = markerOf('Voirie B')

    const boardB = await newBoardSession(browser, TENANT_B, BOARD_B)
    const owner = await newBoardSession(browser, TENANT_A, OWNER_A)
    const visitor = await browser.newContext({locale: 'fr-FR'})
    const page = await visitor.newPage()
    try {
      // Barre du bureau : l'entrée n'existe que module actif.
      await boardB.goto(`${TENANT_B}/bureau`, {waitUntil: 'load'})
      await expect(boardB.locator(SIDEBAR)).toBeVisible({timeout: 20_000})
      await expect(
        boardB.locator(SIDEBAR).getByRole('link', {name: 'Voirie'})
      ).toHaveCount(0)
      await owner.goto(`${TENANT_A}/bureau`, {waitUntil: 'load'})
      await expect(
        owner.locator(SIDEBAR).getByRole('link', {name: 'Voirie'})
      ).toBeVisible({timeout: 20_000})

      // `notFound()` rend un 200 sous Cache Components (ADR 013) : la preuve
      // est l'absence du contenu du module, jamais le statut.
      for (const route of [BUREAU_ROUTE, NEW_ROUTE, STATUSES_ROUTE]) {
        await boardB.goto(`${TENANT_B}${route}`, {waitUntil: 'load'})
        for (const name of [
          'Voirie',
          'Ajouter un chemin ou un portail',
          'Statuts de la voirie',
        ]) {
          await expect(
            boardB.getByRole('heading', {level: 1, name})
          ).toHaveCount(0)
        }
        await expect(boardB.getByText('Plan des voiries')).toHaveCount(0)
      }

      await page.goto(`${TENANT_B}${PUBLIC_ROUTE}`, {waitUntil: 'load'})
      await expect(
        page.getByRole('heading', {level: 1, name: 'Voirie'})
      ).toHaveCount(0)
      await expect(page.getByText('Chemins', {exact: true})).toHaveCount(0)
      await expect(page).not.toHaveTitle(/Voirie/)

      // Entrée libre `/voirie` : posée chez les deux, rendue chez TechCorp seule.
      await addMenuLink(boardB, TENANT_B, labelB)
      await addMenuLink(owner, TENANT_A, labelA)

      await page.goto(`${TENANT_B}/actualites`, {waitUntil: 'load'})
      await expect(page.getByRole('heading', {level: 1})).toBeVisible({
        timeout: 20_000,
      })
      await expect(page.getByText(labelB)).toHaveCount(0)
      await expect(page.locator(`a[href="${PUBLIC_ROUTE}"]`)).toHaveCount(0)

      await page.goto(`${TENANT_A}/actualites`, {waitUntil: 'load'})
      await expect(
        page
          .getByRole('navigation', {name: 'Menu du site'})
          .getByRole('link', {name: labelA})
      ).toHaveAttribute('href', PUBLIC_ROUTE, {timeout: 20_000})

      // Sitemap : `/voirie` chez TechCorp seule.
      const sitemapB = await page.request.get(`${TENANT_B}/sitemap.xml`)
      expect(sitemapB.ok()).toBe(true)
      expect(await sitemapB.text()).not.toContain('/voirie</loc>')
      const sitemapA = await page.request.get(`${TENANT_A}/sitemap.xml`)
      expect(await sitemapA.text()).toContain('/voirie</loc>')

      await removeMenuLink(boardB, TENANT_B, labelB)
      await removeMenuLink(owner, TENANT_A, labelA)
    } finally {
      await visitor.close()
      await boardB.context().close()
      await owner.context().close()
    }
  })

  test('isolation — depuis Marketing Pro, aucun élément ni plan de TechCorp n’est lisible, modifiable ni supprimable', async () => {
    const ids = await tenantIds()
    const name = markerOf('Isolation RLS')

    const {itemId, insertedPlan} = await inTenantScope(
      ids.a,
      async (client) => {
        const status = await client.query<{id: string}>(
          `select id from association_category
          where domain = 'voirie_status' and deleted_at is null limit 1`
        )
        expect(status.rowCount, 'TechCorp porte ses statuts de départ').toBe(1)
        const item = await client.query<{id: string}>(
          `insert into voirie_item (organization_id, kind, name, status_id, rank)
         values ($1, 'path', $2, $3, 9999) returning id`,
          [ids.a, name, status.rows[0].id]
        )
        const plan = await client.query(
          `insert into voirie_plan (organization_id, image_key, byte_size)
         values ($1, $2, 10) on conflict (organization_id) do nothing`,
          [ids.a, `${ids.a}/voirie/${ids.a}/plan-s34-${RUN}.png`]
        )
        return {itemId: item.rows[0].id, insertedPlan: plan.rowCount === 1}
      }
    )

    try {
      const seenFromB = await inTenantScope(ids.b, async (client) => ({
        item: await client.query(`select id from voirie_item where id = $1`, [
          itemId,
        ]),
        itemsOfA: await client.query(
          `select id from voirie_item where organization_id = $1`,
          [ids.a]
        ),
        planOfA: await client.query(
          `select organization_id from voirie_plan where organization_id = $1`,
          [ids.a]
        ),
        updatedItem: await client.query(
          `update voirie_item set name = 'détourné' where id = $1`,
          [itemId]
        ),
        updatedPlan: await client.query(
          `update voirie_plan set byte_size = 1 where organization_id = $1`,
          [ids.a]
        ),
        deletedItem: await client.query(
          `delete from voirie_item where id = $1`,
          [itemId]
        ),
        deletedPlan: await client.query(
          `delete from voirie_plan where organization_id = $1`,
          [ids.a]
        ),
      }))
      expect(seenFromB.item.rowCount, 'un oubli de scope ne fuite pas').toBe(0)
      expect(seenFromB.itemsOfA.rowCount).toBe(0)
      expect(seenFromB.planOfA.rowCount).toBe(0)
      expect(seenFromB.updatedItem.rowCount).toBe(0)
      expect(seenFromB.updatedPlan.rowCount).toBe(0)
      expect(seenFromB.deletedItem.rowCount).toBe(0)
      expect(seenFromB.deletedPlan.rowCount).toBe(0)

      const withoutScope = await withAppRoleClient(async (client) => ({
        items: await client.query(`select id from voirie_item`),
        plans: await client.query(`select organization_id from voirie_plan`),
      }))
      expect(withoutScope.items.rowCount).toBe(0)
      expect(withoutScope.plans.rowCount).toBe(0)

      const stillThere = await inTenantScope(ids.a, (client) =>
        client.query(`select id from voirie_item where id = $1`, [itemId])
      )
      expect(stillThere.rowCount).toBe(1)
    } finally {
      if (insertedPlan) {
        await asMaintenance((client) =>
          client.query(`delete from voirie_plan where organization_id = $1`, [
            ids.a,
          ])
        )
      }
    }
  })
})
