/* eslint-disable no-restricted-properties -- une spec e2e tourne hors de
   l'application : le fichier env.ts typé n'y est pas chargé. */
import {Browser, expect, Page, test} from '@playwright/test'

import {asMaintenance} from './support/database'

/**
 * Écran « Droits par rôle » — s37b, critères 1 à 4 (ADR 080).
 *
 * Ce que seuls un navigateur, deux domaines et la base prouvent : la matrice
 * se règle depuis l'écran, un droit retiré s'applique dès la requête suivante
 * en interface (barre latérale) **et** côté serveur (adresse directe), la
 * configuration reste propre à chaque association, et la présidence ne perd
 * jamais le droit de régler la matrice.
 *
 * Deux hôtes du loopback, deux associations du seed : `localhost` sert
 * TechCorp Solutions, `127.0.0.1` sert Marketing Pro. Le seed de TechCorp n'a
 * pas de compte Bureau : `admin@gmail.com`, membre de TechCorp et Bureau de
 * Marketing Pro, y est promu le temps de la spec, puis rendu membre.
 */
const PORT = process.env.PLAYWRIGHT_PORT ?? '3000'
/** TechCorp Solutions dans le seed. */
const TENANT_A = `http://localhost:${PORT}`
/** Marketing Pro dans le seed. */
const TENANT_B = `http://127.0.0.1:${PORT}`
const TENANT_A_SLUG = 'techcorp-solutions'
const TENANT_B_SLUG = 'marketing-pro'

const PASSWORD = 'Azerty123'
/** Présidente de TechCorp. */
const OWNER_A = 'user-owner@gmail.com'
/** Membre de TechCorp promu au Bureau ; Bureau de Marketing Pro au seed. */
const BOARD_A_BOARD_B = 'admin@gmail.com'
/** Membre simple de TechCorp. */
const MEMBER_A = 'user@gmail.com'

const PERMISSIONS_ROUTE = '/bureau/droits'
const NEWS_ROUTE = '/bureau/actualites'
const PAGE_TITLE = 'Droits par rôle'
const DENIED_TITLE = 'Cette page ne vous est pas accessible'
/** Refus d'une page du bureau dont le droit n'est pas ouvert au rôle (s59). */
const ACTION_DENIED_DESCRIPTION =
  'Cette page relève d’un droit qui n’est pas ouvert à votre rôle. Pour qu’il vous soit ouvert, adressez-vous à la présidence de l’association.'
const ACTION_DENIED_BACK = 'Revenir à l’accueil du site'
const SAVE_BUTTON = 'Enregistrer les droits'
const SAVED = 'Droits enregistrés.'
const SHARED_DOCUMENTS_CARD = 'Documents de l’association'

test.use({locale: 'fr-FR'})
test.describe.configure({mode: 'serial'})

const clearOverrides = () =>
  asMaintenance((client) =>
    client.query(
      `delete from action_permission_override
        where organization_id in (select id from organization where slug = any($1))`,
      [[TENANT_A_SLUG, TENANT_B_SLUG]]
    )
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

const openPermissions = async (page: Page, base: string) => {
  await page.goto(`${base}${PERMISSIONS_ROUTE}`, {waitUntil: 'load'})
  await expect(
    page.getByRole('heading', {level: 1, name: PAGE_TITLE})
  ).toBeVisible({timeout: 15_000})
  await expect(page.getByRole('table').first()).toBeVisible({timeout: 15_000})
}

/** Coche ou décoche une case de la matrice, enregistre, attend le succès. */
const setCellAndSave = async (page: Page, name: string, checked: boolean) => {
  const cell = page.getByRole('checkbox', {name})
  if (checked) await cell.check()
  else await cell.uncheck()
  await page.getByRole('button', {name: SAVE_BUTTON}).click()
  await expect(page.getByRole('status').filter({hasText: SAVED})).toBeVisible({
    timeout: 15_000,
  })
}

const SIDEBAR = '[data-sidebar="sidebar"]'

/** Une entrée de la barre latérale, jamais le fil d'Ariane ni le contenu. */
const sidebarLink = (page: Page, name: string) =>
  page.locator(SIDEBAR).getByRole('link', {name, exact: true})

test.describe('Droits par rôle — écran /bureau/droits (s37b)', () => {
  test.beforeAll(async () => {
    await clearOverrides()
    await setRoleInTenantA(BOARD_A_BOARD_B, 'board')
  })

  test.afterAll(async () => {
    await clearOverrides()
    await setRoleInTenantA(BOARD_A_BOARD_B, 'member')
  })

  test('critères 1 et 4 : la présidente voit la matrice, sa ligne « Modifier les droits par rôle » verrouillée', async ({
    browser,
  }) => {
    const page = await newSession(browser, TENANT_A, OWNER_A)
    try {
      await openPermissions(page, TENANT_A)

      await expect(sidebarLink(page, PAGE_TITLE)).toBeVisible()
      const ownRight = page.getByRole('checkbox', {
        name: 'Président(e) — Modifier les droits par rôle',
      })
      await expect(ownRight).toBeChecked()
      await expect(ownRight).toBeDisabled()
      await expect(
        page.getByText(/La présidence garde toujours ce droit/)
      ).toBeVisible()
      await expect(page.getByRole('button', {name: SAVE_BUTTON})).toBeDisabled()
    } finally {
      await page.context().close()
    }
  })

  test('le Bureau n’a ni l’entrée ni l’écran, puis les reçoit quand la présidente les lui ouvre', async ({
    browser,
  }) => {
    const board = await newSession(browser, TENANT_A, BOARD_A_BOARD_B)
    const owner = await newSession(browser, TENANT_A, OWNER_A)
    try {
      await board.goto(`${TENANT_A}${PERMISSIONS_ROUTE}`, {waitUntil: 'load'})
      await expect(
        board.getByRole('heading', {level: 1, name: DENIED_TITLE})
      ).toBeVisible({timeout: 15_000})
      await expect(board.getByRole('table')).toHaveCount(0)
      await expect(sidebarLink(board, 'Pages')).toBeVisible()
      await expect(sidebarLink(board, PAGE_TITLE)).toHaveCount(0)

      await openPermissions(owner, TENANT_A)
      await setCellAndSave(owner, 'Bureau — Modifier les droits par rôle', true)

      await openPermissions(board, TENANT_A)
      await expect(sidebarLink(board, PAGE_TITLE)).toBeVisible()
    } finally {
      await board.context().close()
      await owner.context().close()
    }
  })

  test('critères 2 et 3 : un droit retiré au Bureau de TechCorp le bloque au rechargement, celui de Marketing Pro le garde', async ({
    browser,
  }) => {
    const owner = await newSession(browser, TENANT_A, OWNER_A)
    const boardA = await newSession(browser, TENANT_A, BOARD_A_BOARD_B)
    const boardB = await newSession(browser, TENANT_B, BOARD_A_BOARD_B)
    try {
      await boardA.goto(`${TENANT_A}${NEWS_ROUTE}`, {waitUntil: 'load'})
      await expect(
        boardA.getByRole('heading', {level: 1, name: 'Actualités'})
      ).toBeVisible({timeout: 15_000})

      await openPermissions(owner, TENANT_A)
      await setCellAndSave(owner, 'Bureau — Publier les actualités', false)

      await boardA.reload({waitUntil: 'load'})
      await expect(boardA.getByText(ACTION_DENIED_DESCRIPTION)).toBeVisible({
        timeout: 15_000,
      })
      await expect(
        boardA.getByRole('link', {name: ACTION_DENIED_BACK})
      ).toHaveAttribute('href', '/')
      await expect(sidebarLink(boardA, 'Pages')).toBeVisible()
      await expect(sidebarLink(boardA, 'Actualités')).toHaveCount(0)

      await boardB.goto(`${TENANT_B}${NEWS_ROUTE}`, {waitUntil: 'load'})
      await expect(
        boardB.getByRole('heading', {level: 1, name: 'Actualités'})
      ).toBeVisible({timeout: 15_000})
      await expect(sidebarLink(boardB, 'Actualités')).toBeVisible()
    } finally {
      await owner.context().close()
      await boardA.context().close()
      await boardB.context().close()
    }
  })

  test('critère 2 : retirer « Consulter les documents partagés » aux membres retire leur carte', async ({
    browser,
  }) => {
    const member = await newSession(browser, TENANT_A, MEMBER_A)
    const owner = await newSession(browser, TENANT_A, OWNER_A)
    try {
      await member.goto(`${TENANT_A}/dashboard`, {waitUntil: 'load'})
      await expect(
        member.getByRole('region', {name: SHARED_DOCUMENTS_CARD})
      ).toBeVisible({timeout: 20_000})

      await openPermissions(owner, TENANT_A)
      await setCellAndSave(
        owner,
        'Membre — Consulter les documents partagés',
        false
      )

      await member.reload({waitUntil: 'load'})
      await expect(member.getByRole('heading', {level: 1}).first()).toBeVisible(
        {timeout: 20_000}
      )
      await expect(
        member.getByRole('region', {name: SHARED_DOCUMENTS_CARD})
      ).toHaveCount(0)
    } finally {
      await member.context().close()
      await owner.context().close()
    }
  })

  test('un membre n’atteint pas /bureau, ni la matrice', async ({browser}) => {
    const member = await newSession(browser, TENANT_A, MEMBER_A)
    try {
      await member.goto(`${TENANT_A}${PERMISSIONS_ROUTE}`, {waitUntil: 'load'})
      await expect(member.getByRole('heading', {level: 1})).toBeVisible({
        timeout: 15_000,
      })
      await expect(
        member.getByRole('heading', {level: 1, name: PAGE_TITLE})
      ).toHaveCount(0)
      await expect(member.getByRole('table')).toHaveCount(0)
      await expect(member.locator(SIDEBAR)).toHaveCount(0)
      await expect(
        member.locator(`a[href$="${PERMISSIONS_ROUTE}"]`)
      ).toHaveCount(0)
    } finally {
      await member.context().close()
    }
  })
})
