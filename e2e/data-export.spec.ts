/* eslint-disable no-restricted-properties -- une spec e2e tourne hors de
   l'application : le fichier env.ts typé n'y est pas chargé. */
import fs from 'node:fs'
import path from 'node:path'

import {Browser, expect, Page, test} from '@playwright/test'
import {unzipSync} from 'fflate'

import {EXPORT_EXCLUDED_TABLES} from '../src/services/rules/data-export-inventory-rules'
import {
  asMaintenance,
  inTenant,
  tenantIdOf,
  withClient,
} from './support/database'
import {newMessagesTo, outboxFiles} from './support/outbox'
import {runSchedulerProcess} from './support/scheduler'

/**
 * Export des données de l'association — s38, critères 1 à 11 (ADR 084 à 086).
 *
 * Ce que seuls un navigateur, deux domaines, la base migrée et le vrai
 * planificateur prouvent : la demande répond tout de suite et le site reste
 * servi pendant la génération ; l'archive contient un CSV par table sous RLS
 * forcée (liste lue **dans le catalogue**, jamais écrite ici) ; elle ne
 * contient **rien** de l'autre association (critère 10, sur l'archive
 * produite) ; la route et la table refusent l'accès croisé ; la purge
 * planifiée expire l'archive.
 *
 * `localhost` sert TechCorp Solutions (module `voirie` actif), `127.0.0.1`
 * sert Marketing Pro (aucun module actif).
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
/** Membre simple de TechCorp. */
const MEMBER_A = 'user@gmail.com'

const EXPORT_ROUTE = '/bureau/export'
const LAUNCH = 'Lancer un export'
const REQUESTED = 'Export demandé.'
const RUNNING_BADGE = 'En préparation'
const READY_BADGE = 'Prête'
const EXPIRED_BADGE = 'Expirée'
const DOWNLOAD = 'Télécharger l’archive'
const EXPORT_ROOT = process.env.DATA_EXPORT_ROOT ?? '.exports'

const BOM = '﻿'

test.use({locale: 'fr-FR'})
test.describe.configure({mode: 'serial'})

const cleanUp = () =>
  asMaintenance(async (client) => {
    await client.query(
      `delete from scheduled_job
        where kind like 'data_export.%'
          and organization_id in (select id from organization where slug = any($1))`,
      [[TENANT_A_SLUG, TENANT_B_SLUG]]
    )
    await client.query(
      `delete from data_export
        where organization_id in (select id from organization where slug = any($1))`,
      [[TENANT_A_SLUG, TENANT_B_SLUG]]
    )
  })

const removeArchives = async () => {
  for (const slug of [TENANT_A_SLUG, TENANT_B_SLUG]) {
    fs.rmSync(path.join(EXPORT_ROOT, await tenantIdOf(slug)), {
      recursive: true,
      force: true,
    })
  }
}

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

const statusCard = (page: Page) =>
  page.getByRole('region', {name: 'Votre export'})

const openExport = async (page: Page, base: string) => {
  await page.goto(`${base}${EXPORT_ROUTE}`, {waitUntil: 'load'})
  await expect(statusCard(page)).toBeVisible({timeout: 15_000})
}

/** Rechargements bornés jusqu'à l'état attendu de la carte. */
const waitForBadge = async (page: Page, base: string, badge: string) => {
  await expect(async () => {
    await openExport(page, base)
    await expect(statusCard(page).getByText(badge, {exact: true})).toBeVisible({
      timeout: 2_000,
    })
  }).toPass({timeout: 120_000, intervals: [2_000, 3_000, 5_000]})
}

const launchAndWaitReady = async (page: Page, base: string) => {
  await openExport(page, base)
  await statusCard(page).getByRole('button', {name: LAUNCH}).click()
  await expect(
    page.getByRole('status').filter({hasText: REQUESTED})
  ).toBeVisible({timeout: 15_000})
  await waitForBadge(page, base, READY_BADGE)
}

const downloadHrefOf = async (page: Page) =>
  (await statusCard(page)
    .getByRole('link', {name: DOWNLOAD})
    .getAttribute('href')) ?? ''

type Archive = {names: string[]; text: (name: string) => string; all: string}

const downloadArchive = async (page: Page, base: string): Promise<Archive> => {
  const response = await page.request.get(
    `${base}${await downloadHrefOf(page)}`
  )
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toBe('application/zip')
  expect(response.headers()['content-disposition']).toMatch(
    /^attachment; filename="export-donnees-\d{4}-\d{2}-\d{2}\.zip"$/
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

/** Les tables sous RLS forcée, lues dans le catalogue de la base de test. */
const forcedTablesOfCatalog = () =>
  withClient(async (client) => {
    const result = await client.query<{relname: string}>(
      `select c.relname
         from pg_class c
         join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r' and c.relforcerowsecurity`
    )
    return result.rows.map((row) => row.relname)
  })

const generationOf = (slug: string) =>
  inTenant(slug, async (client, organizationId) => {
    const result = await client.query<{generation_id: string}>(
      `select generation_id from data_export where organization_id = $1`,
      [organizationId]
    )
    return result.rows[0]?.generation_id
  })

const profileNamesOf = (slug: string) =>
  inTenant(slug, async (client) => {
    const result = await client.query<{name: string}>(
      `select name from member_profile`
    )
    return result.rows.map((row) => row.name)
  })

/** Les lignes d'un CSV de l'archive, en-tête compris, champs décotés. */
const parseCsv = (csv: string): string[][] => {
  const rows: string[][] = []
  let field = ''
  let row: string[] = []
  let quoted = false
  const body = csv.slice(BOM.length)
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

const ISO_UTC_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/

/** Chaque valeur non vide d'une colonne est un horodatage ISO 8601 UTC. */
const expectIsoUtcColumn = (csv: string, column: string) => {
  const [header, ...rows] = parseCsv(csv)
  const index = header.indexOf(column)
  expect(index, column).toBeGreaterThanOrEqual(0)
  const values = rows.map((row) => row[index]).filter((value) => value !== '')
  for (const value of values) expect(value, column).toMatch(ISO_UTC_TIMESTAMP)
  return values
}

/** Chaque ligne d'un CSV a le nombre de colonnes de son en-tête. */
const expectConstantColumns = (csv: string) => {
  const rows = parseCsv(csv)
  const width = rows[0]?.length ?? 0
  expect(width).toBeGreaterThan(0)
  for (const line of rows) expect(line).toHaveLength(width)
}

test.describe('Export des données — /bureau/export (s38)', () => {
  test.beforeAll(async () => {
    await cleanUp()
    await removeArchives()
  })

  test.afterAll(async () => {
    await cleanUp()
    await removeArchives()
  })

  test('critères 1 à 9 et 11 : la présidente lance l’export, le site répond, l’archive arrive, l’email aussi', async ({
    browser,
  }) => {
    test.setTimeout(240_000)
    const before = outboxFiles()
    const page = await newSession(browser, TENANT_A, OWNER_A)

    await openExport(page, TENANT_A)
    await statusCard(page).getByRole('button', {name: LAUNCH}).click()
    await expect(
      page.getByRole('status').filter({hasText: REQUESTED})
    ).toBeVisible({timeout: 15_000})
    const publicPage = await page.request.get(`${TENANT_A}/`)
    expect(publicPage.status()).toBe(200)
    await openExport(page, TENANT_A)
    await expect(
      statusCard(page)
        .getByText(RUNNING_BADGE, {exact: true})
        .or(statusCard(page).getByText(READY_BADGE, {exact: true}))
        .first()
    ).toBeVisible()

    await waitForBadge(page, TENANT_A, READY_BADGE)

    await expect(async () => {
      const mails = newMessagesTo(before, OWNER_A)
      expect(mails).toHaveLength(1)
      expect(mails[0].text).toContain(`${EXPORT_ROUTE}`)
      expect(mails[0].text).not.toContain('/api/data-export')
    }).toPass({timeout: 30_000})
    expect(newMessagesTo(before, MEMBER_A)).toHaveLength(0)

    const archive = await downloadArchive(page, TENANT_A)
    expect(archive.names).toContain('README.txt')
    expect(archive.text('README.txt')).toContain('point-virgule (;)')
    expect(() =>
      JSON.parse(archive.text('contenus-structures.json'))
    ).not.toThrow()

    const excluded = new Set(EXPORT_EXCLUDED_TABLES.map((entry) => entry.table))
    const expectedTables = (await forcedTablesOfCatalog()).filter(
      (table) => !excluded.has(table)
    )
    for (const table of expectedTables) {
      expect(archive.names, table).toContain(`tables/${table}.csv`)
    }
    for (const table of excluded) {
      expect(archive.names).not.toContain(`tables/${table}.csv`)
    }

    for (const table of [
      'member_profile',
      'parcel_ownership',
      'water_reading',
      'member_invoice',
      'member_note',
      'member_invitation_state',
      'member_role_event',
      'page',
      'content_block',
      'menu_item',
      'news',
      'board_member',
      'water_analysis',
      'shared_document',
      'member_document',
      'document_template',
      'campaign',
      'campaign_part',
      'unpaid_reminder',
      'recipient_group',
      'incident_report',
      'contact_message',
      'member_question',
      'organization_setting',
      'action_permission_override',
      'voirie_item',
    ]) {
      const csv = archive.text(`tables/${table}.csv`)
      expect(csv.startsWith(BOM), table).toBe(true)
      expect(csv.split('\r\n')[0], table).toContain(';')
      expectConstantColumns(csv)
    }
    expect(archive.text('tables/campaign_recipient.csv')).not.toContain(
      'unsubscribe_token'
    )
    expect(archive.names).toEqual(
      expect.arrayContaining(['comptes/comptes.csv', 'comptes/invitations.csv'])
    )
    expect(
      expectIsoUtcColumn(
        archive.text('tables/member_profile.csv'),
        'created_at'
      ).length
    ).toBeGreaterThan(0)
    expectIsoUtcColumn(archive.text('comptes/invitations.csv'), 'created_at')

    const logoKey = await withClient(async (client) => {
      const result = await client.query<{identity_logo_key: string | null}>(
        `select identity_logo_key from organization where slug = $1`,
        [TENANT_A_SLUG]
      )
      return result.rows[0]?.identity_logo_key
    })
    if (logoKey) {
      expect(archive.names).toContain(
        `fichiers/${logoKey.slice(logoKey.indexOf('/') + 1)}`
      )
    }
  })

  test('critère 10 : l’archive de TechCorp ne contient rien de Marketing Pro, et réciproquement', async ({
    browser,
  }) => {
    test.setTimeout(240_000)
    const [idA, idB] = await Promise.all([
      tenantIdOf(TENANT_A_SLUG),
      tenantIdOf(TENANT_B_SLUG),
    ])
    const [namesA, namesB] = await Promise.all([
      profileNamesOf(TENANT_A_SLUG),
      profileNamesOf(TENANT_B_SLUG),
    ])

    const pageA = await newSession(browser, TENANT_A, OWNER_A)
    await openExport(pageA, TENANT_A)
    const archiveA = await downloadArchive(pageA, TENANT_A)
    expect(archiveA.all).not.toContain(idB)
    for (const name of namesB.filter((name) => !namesA.includes(name))) {
      expect(archiveA.all).not.toContain(name)
    }
    expect(archiveA.names.filter((name) => name.includes(idB))).toEqual([])

    const pageB = await newSession(browser, TENANT_B, OWNER_B)
    await launchAndWaitReady(pageB, TENANT_B)
    const archiveB = await downloadArchive(pageB, TENANT_B)
    expect(archiveB.names).toContain('tables/voirie_item.csv')
    expect(archiveB.text('tables/voirie_item.csv').startsWith(BOM)).toBe(true)
    expect(archiveB.all).not.toContain(idA)
    for (const name of namesA.filter((name) => !namesB.includes(name))) {
      expect(archiveB.all).not.toContain(name)
    }
  })

  test('accès croisé : la route et la table refusent tout ce qui n’est pas à soi', async ({
    browser,
  }) => {
    const generationA = await generationOf(TENANT_A_SLUG)
    expect(generationA).toBeTruthy()
    const idA = await tenantIdOf(TENANT_A_SLUG)

    const ownerB = await newSession(browser, TENANT_B, OWNER_B)
    const crossTenant = await ownerB.request.get(
      `${TENANT_B}/api/data-export/${generationA}`
    )
    expect(crossTenant.status()).toBe(404)

    const memberA = await newSession(browser, TENANT_A, MEMBER_A)
    const member = await memberA.request.get(
      `${TENANT_A}/api/data-export/${generationA}`
    )
    expect(member.status()).toBe(404)

    await inTenant(TENANT_B_SLUG, async (client) => {
      const read = await client.query(
        `select 1 from data_export where organization_id = $1`,
        [idA]
      )
      expect(read.rowCount).toBe(0)
      const write = await client.query(
        `update data_export set status = 'failed' where organization_id = $1`,
        [idA]
      )
      expect(write.rowCount).toBe(0)
    })
    await withClient(async (client) => {
      const unscoped = await client.query(`select 1 from data_export`)
      expect(unscoped.rowCount).toBe(0)
    })
  })

  test('purge : à l’échéance, le planificateur expire l’archive et l’efface du disque', async ({
    browser,
  }) => {
    test.setTimeout(180_000)
    const generationA = await generationOf(TENANT_A_SLUG)
    const idA = await tenantIdOf(TENANT_A_SLUG)
    await asMaintenance(async (client) => {
      await client.query(
        `update data_export set expires_at = now() - interval '1 minute'
          where organization_id = $1`,
        [idA]
      )
      await client.query(
        `update scheduled_job set run_after = now() - interval '1 minute'
          where organization_id = $1 and kind = 'data_export.purge'
            and idempotency_key = $2`,
        [idA, generationA]
      )
    })

    runSchedulerProcess()

    const page = await newSession(browser, TENANT_A, OWNER_A)
    await openExport(page, TENANT_A)
    await expect(
      statusCard(page).getByText(EXPIRED_BADGE, {exact: true})
    ).toBeVisible()
    const served = await page.request.get(
      `${TENANT_A}/api/data-export/${generationA}`
    )
    expect(served.status()).toBe(404)
    expect(
      fs.existsSync(path.join(EXPORT_ROOT, idA, `${generationA}.zip`))
    ).toBe(false)
    await inTenant(TENANT_A_SLUG, async (client) => {
      const result = await client.query<{status: string}>(
        `select status from data_export`
      )
      expect(result.rows[0]?.status).toBe('expired')
    })
  })
})
