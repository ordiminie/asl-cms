import {beforeEach, describe, expect, it, vi} from 'vitest'

import {createMemoryTransport} from '@/lib/emails/transport/memory-transport'

const memoryTransport = createMemoryTransport()

vi.mock('server-only', () => ({}))
vi.mock('@/lib/logger', () => ({
  logger: {
    debug: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    log: vi.fn(),
    warn: vi.fn(),
  },
}))
vi.mock('@/lib/emails/transport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/emails/transport')>()),
  getEmailTransport: vi.fn(() => memoryTransport),
}))
vi.mock('@/services/app-settings-service', () => ({
  getBooleanSettingService: vi.fn(() => Promise.resolve(false)),
  getStringSettingService: vi.fn(() => Promise.resolve('')),
}))
vi.mock('@/services/subscription-service', () => ({
  getPlanByPriceIdService: vi.fn(),
}))
vi.mock('@/lib/stripe/stripe-utils', () => ({
  getFormattedPriceFromSubscription: vi.fn(),
  getSubscriptionDetails: vi.fn(),
}))
vi.mock('@/db/tenant-scope', () => ({
  withTenant: vi.fn((_organizationId: string, callback: () => unknown) =>
    callback()
  ),
}))
vi.mock('@/db/repositories/email-send-budget-repository', () => ({
  claimReportableSendTxnDao: vi.fn(async () => true),
  countLoginSendTxnDao: vi.fn(async () => undefined),
  refundReportableSendTxnDao: vi.fn(async () => undefined),
}))
vi.mock('@/db/repositories/deferred-email-repository', () => ({
  createDeferredEmailTxnDao: vi.fn(async () => ({id: 'deferred-1'})),
}))
vi.mock('@/db/repositories/scheduled-job-repository', () => ({
  enqueueScheduledJobTxnDao: vi.fn(),
}))
vi.mock('@/services/association-settings-service', async () => {
  const settings =
    await import('@/services/types/domain/association-settings-types')
  return {
    getAssociationSettingsService: vi.fn(async () =>
      settings.resolveSettings(settings.ASSOCIATION_SETTINGS_REGISTRY, [])
    ),
  }
})

import {createDeferredEmailTxnDao} from '@/db/repositories/deferred-email-repository'
import {claimReportableSendTxnDao} from '@/db/repositories/email-send-budget-repository'
import {sendWaterReadingsReportEmailService} from '@/services/email-service'
import {WaterReadingImportReportDTO} from '@/services/types/domain/water-reading-import-types'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const IMPORT_URL = 'https://rives-vertes.test/bureau/proprietaires/releves-eau'

/** Donnees fictives : le nom et les parcelles ne doivent jamais sortir. */
const OWNER_NAME = 'Fiche Confidentielle'
const FILE_PARCEL = 'ZZ 901'
const SITE_PARCEL = 'ZZ 902'

const report = (
  overrides: Partial<WaterReadingImportReportDTO> = {}
): WaterReadingImportReportDTO => ({
  linesRead: 4,
  linesImported: 2,
  linesRejected: 2,
  membersConcerned: 2,
  readingsRecorded: 7,
  readingsAlreadyPresent: 1,
  metersRecorded: 2,
  period: {from: '2025-01-10', to: '2027-02-03'},
  estimatedReadings: 1,
  rejections: [
    {
      line: 3,
      meterNumber: '99XX000003',
      parcelNumber: FILE_PARCEL,
      reason: 'unknown_meter',
    },
    {
      line: 5,
      meterNumber: '99XX000005',
      parcelNumber: FILE_PARCEL,
      reason: 'index_decrease',
      readOn: '2027-02-03',
      value: 412,
      previousReadOn: '2026-08-08',
      previousValue: 436,
    },
  ],
  parcelMismatches: [
    {
      line: 2,
      meterNumber: '99XX000002',
      fileParcelNumber: FILE_PARCEL,
      siteParcelNumber: SITE_PARCEL,
      memberProfileId: 'profile-1',
      memberName: OWNER_NAME,
    },
  ],
  unownedReadings: [
    {
      line: 4,
      meterNumber: '99XX000004',
      parcelNumber: SITE_PARCEL,
      dates: ['2025-07-10'],
    },
  ],
  ...overrides,
})

const input = (overrides: Record<string, unknown> = {}) => ({
  organizationId: ORG_ID,
  recipients: ['bureau@rives-vertes.test', 'presidence@rives-vertes.test'],
  locale: 'fr' as const,
  association: {name: 'Rives Vertes', hue: 195 as const},
  fileName: 'releves-eau-2027.csv',
  importedAt: new Date('2027-02-12T09:14:00Z'),
  report: report(),
  importUrl: IMPORT_URL,
  ...overrides,
})

const withoutDevPrefix = (subject: string) => subject.replace(/^\[DEV\] /, '')

describe('sendWaterReadingsReportEmailService — rapport d’import des relevés (s17, écran 3)', () => {
  beforeEach(() => {
    memoryTransport.messages.length = 0
    vi.mocked(claimReportableSendTxnDao).mockResolvedValue(true)
    vi.mocked(createDeferredEmailTxnDao).mockClear()
  })

  it('part une fois vers chaque adresse du Bureau et de la Présidence', async () => {
    const results = await sendWaterReadingsReportEmailService(input())

    expect(memoryTransport.messages.map((message) => message.to)).toEqual([
      'bureau@rives-vertes.test',
      'presidence@rives-vertes.test',
    ])
    expect(results).toEqual([{status: 'sent'}, {status: 'sent'}])
  })

  it('objet : le nombre de lignes mises de côté', async () => {
    await sendWaterReadingsReportEmailService(input())

    expect(withoutDevPrefix(memoryTransport.messages[0].subject)).toBe(
      'Relevés d’eau importés : 2 lignes mises de côté'
    )
  })

  it('objet : aucune ligne mise de côté', async () => {
    await sendWaterReadingsReportEmailService(
      input({report: report({rejections: [], linesRejected: 0})})
    )

    expect(withoutDevPrefix(memoryTransport.messages[0].subject)).toBe(
      'Relevés d’eau importés : aucune ligne mise de côté'
    )
  })

  it('donne comptages, période et lignes mises de côté (ligne, compteur, motif), en HTML et en texte', async () => {
    await sendWaterReadingsReportEmailService(input())

    const {text, html} = memoryTransport.messages[0]
    for (const content of [text, html]) {
      expect(content).toContain('releves-eau-2027.csv')
      expect(content).toContain('12/02/2027')
      expect(content).toContain('10/01/2025 → 03/02/2027')
      expect(content).toContain('99XX000003')
      expect(content).toContain('Compteur inconnu du site')
      expect(content).toContain('Index en recul')
      expect(content).toContain(IMPORT_URL)
    }
    expect(text).toMatch(/Lignes lues : 4/)
    expect(text).toMatch(/Relevés enregistrés : 7/)
    expect(text).not.toMatch(/<[a-z]/i)
  })

  it('ne transporte ni nom ni parcelle', async () => {
    await sendWaterReadingsReportEmailService(input())

    const {text, html, subject} = memoryTransport.messages[0]
    for (const content of [text, html, subject]) {
      expect(content).not.toContain(OWNER_NAME)
      expect(content).not.toContain(FILE_PARCEL)
      expect(content).not.toContain(SITE_PARCEL)
    }
  })

  it('double le bouton de l’URL de l’import en clair', async () => {
    await sendWaterReadingsReportEmailService(input())

    const html = memoryTransport.messages[0].html ?? ''
    expect(html).toContain('Ouvrir l’import des relevés')
    expect(html.split(`href="${IMPORT_URL}"`)).toHaveLength(3)
  })

  it('notification au bureau : décompte le budget, et un report est rendu tel quel (s52)', async () => {
    vi.mocked(claimReportableSendTxnDao).mockResolvedValue(false)

    const results = await sendWaterReadingsReportEmailService(
      input({recipients: ['bureau@rives-vertes.test']})
    )

    expect(results).toEqual([{status: 'deferred', until: expect.any(String)}])
    expect(memoryTransport.messages).toHaveLength(0)
    expect(createDeferredEmailTxnDao).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: ORG_ID,
        nature: 'board_notification',
        recipient: 'bureau@rives-vertes.test',
      })
    )
  })
})
