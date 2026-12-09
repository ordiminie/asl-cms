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
import {env} from '@/env'
import {getEmailTransport} from '@/lib/emails/transport'
import {sendDataExportReadyEmailService} from '@/services/email-service'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const GENERATION_ID = '88888888-8888-4888-8888-888888888888'
const EXPORT_URL = 'https://rives-vertes.test/bureau/export'

const ready = () => ({
  organizationId: ORG_ID,
  generationId: GENERATION_ID,
  to: 'presidente@rives-vertes.test',
  locale: 'fr' as const,
  association: {name: 'Rives Vertes', hue: 195 as const},
  exportUrl: EXPORT_URL,
  expiresAt: new Date('2026-12-16T07:04:00.000Z'),
})

const withoutDevPrefix = (subject: string) => subject.replace(/^\[DEV\] /, '')

describe('sendDataExportReadyEmailService — archive d’export prête (s38, ADR 086 §5)', () => {
  beforeEach(() => {
    memoryTransport.messages.length = 0
    vi.mocked(getEmailTransport).mockReturnValue(memoryTransport)
    vi.mocked(claimReportableSendTxnDao).mockResolvedValue(true)
    vi.mocked(createDeferredEmailTxnDao).mockClear()
  })

  it('part vers le demandeur seul, une seule fois, jamais vers EMAIL_TO', async () => {
    await sendDataExportReadyEmailService(ready())

    expect(memoryTransport.messages).toHaveLength(1)
    expect(memoryTransport.messages[0].to).toBe('presidente@rives-vertes.test')
    expect(memoryTransport.messages[0].to).not.toBe(env.EMAIL_TO)
  })

  it('objet préfixé du nom de l’association, 60 caractères au plus', async () => {
    await sendDataExportReadyEmailService(ready())

    const subject = withoutDevPrefix(memoryTransport.messages[0].subject)
    expect(subject).toBe('ASL Rives Vertes — l’export des données est prêt')
    expect(subject.length).toBeLessThanOrEqual(60)
  })

  it('texte brut et HTML : l’échéance et le lien vers l’écran, jamais vers le fichier', async () => {
    await sendDataExportReadyEmailService(ready())

    const {text, html} = memoryTransport.messages[0]
    expect(text).toContain('16 décembre 2026')
    expect(text).toContain(EXPORT_URL)
    expect(text).not.toMatch(/<[a-z]/i)
    expect(html).toContain(EXPORT_URL)
    expect(text).not.toContain('/api/data-export')
    expect(html).not.toContain('/api/data-export')
  })

  it('décompte le budget du tenant ; reportée, elle désigne l’export (nature board_notification)', async () => {
    vi.mocked(claimReportableSendTxnDao).mockResolvedValue(false)

    const result = await sendDataExportReadyEmailService(ready())

    expect(result.status).toBe('deferred')
    expect(memoryTransport.messages).toHaveLength(0)
    expect(createDeferredEmailTxnDao).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: ORG_ID,
        nature: 'board_notification',
        recipient: 'presidente@rives-vertes.test',
        referenceType: 'data_export',
        referenceId: GENERATION_ID,
      })
    )
  })
})
