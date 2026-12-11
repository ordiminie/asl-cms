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
import {sendMemberDataCopyReadyEmailService} from '@/services/email-service'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const COPY_ID = '88888888-8888-4888-8888-888888888888'
const PROFILE_ID = '99999999-9999-4999-8999-999999999999'
const MEMBER_URL = 'https://rives-vertes.test/dashboard'
const BUREAU_URL = `https://rives-vertes.test/bureau/proprietaires/${PROFILE_ID}`

const ready = (audience: 'member' | 'bureau') => ({
  organizationId: ORG_ID,
  copyId: COPY_ID,
  audience,
  to: 'demandeur@rives-vertes.test',
  locale: 'fr' as const,
  association: {name: 'Rives Vertes', hue: 195 as const},
  screenUrl: audience === 'member' ? MEMBER_URL : BUREAU_URL,
  expiresAt: new Date('2026-12-17T07:04:00.000Z'),
  receivedOn: '2026-12-08',
  channel: audience === 'member' ? ('online' as const) : ('mail' as const),
  memberName: audience === 'member' ? null : 'Jean Morel',
})

const withoutDevPrefix = (subject: string) => subject.replace(/^\[DEV\] /, '')

describe('sendMemberDataCopyReadyEmailService — copie prête (s40, D7)', () => {
  beforeEach(() => {
    memoryTransport.messages.length = 0
    vi.mocked(getEmailTransport).mockReturnValue(memoryTransport)
    vi.mocked(claimReportableSendTxnDao).mockResolvedValue(true)
    vi.mocked(createDeferredEmailTxnDao).mockClear()
  })

  it('part vers le demandeur seul, une seule fois, jamais vers EMAIL_TO', async () => {
    await sendMemberDataCopyReadyEmailService(ready('member'))

    expect(memoryTransport.messages).toHaveLength(1)
    expect(memoryTransport.messages[0].to).toBe('demandeur@rives-vertes.test')
    expect(memoryTransport.messages[0].to).not.toBe(env.EMAIL_TO)
  })

  it('membre : objet de 60 caractères au plus, lien vers l’espace, jamais vers le fichier, fil s24 rappelé', async () => {
    await sendMemberDataCopyReadyEmailService(ready('member'))

    const {subject, text, html} = memoryTransport.messages[0]
    expect(withoutDevPrefix(subject)).toBe(
      'ASL Rives Vertes — votre copie de données est prête'
    )
    expect(withoutDevPrefix(subject).length).toBeLessThanOrEqual(60)
    expect(text).toContain('17 décembre 2026')
    expect(text).toContain(MEMBER_URL)
    expect(text).toContain('bureau')
    expect(html).toContain(MEMBER_URL)
    expect(text).not.toContain('/api/member-data-copy')
    expect(html).not.toContain('/api/member-data-copy')
  })

  it('bureau : objet nommant le membre, lien vers la fiche, rappel de la remise', async () => {
    await sendMemberDataCopyReadyEmailService(ready('bureau'))

    const {subject, text} = memoryTransport.messages[0]
    expect(withoutDevPrefix(subject)).toBe(
      'ASL Rives Vertes — copie des données de Jean Morel prête'
    )
    expect(withoutDevPrefix(subject).length).toBeLessThanOrEqual(60)
    expect(text).toContain(BUREAU_URL)
    expect(text).toContain('08/12/2026')
    expect(text).toContain('remise')
  })

  it('membre : décompte le budget ; reportée, nature member_notification et référence de la copie', async () => {
    vi.mocked(claimReportableSendTxnDao).mockResolvedValue(false)

    const result = await sendMemberDataCopyReadyEmailService(ready('member'))

    expect(result.status).toBe('deferred')
    expect(memoryTransport.messages).toHaveLength(0)
    expect(createDeferredEmailTxnDao).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: ORG_ID,
        nature: 'member_notification',
        recipient: 'demandeur@rives-vertes.test',
        referenceType: 'member_data_copy',
        referenceId: COPY_ID,
      })
    )
  })

  it('bureau : nature board_notification', async () => {
    vi.mocked(claimReportableSendTxnDao).mockResolvedValue(false)

    await sendMemberDataCopyReadyEmailService(ready('bureau'))

    expect(createDeferredEmailTxnDao).toHaveBeenCalledWith(
      expect.objectContaining({
        nature: 'board_notification',
        referenceType: 'member_data_copy',
      })
    )
  })
})
