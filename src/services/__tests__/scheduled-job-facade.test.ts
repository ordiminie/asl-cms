import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('../scheduled-job-service', () => ({
  runDueScheduledJobsService: vi.fn(async () => ({
    organizations: 0,
    processed: 0,
    failed: [],
  })),
}))
vi.mock('../email-service', () => ({
  emailScheduledJobHandlers: {
    'email.deliver_deferred': vi.fn(),
  },
}))
vi.mock('../pennylane-sync-service', () => ({
  pennylaneSyncScheduledJobHandlers: {
    'billing.sync_pennylane': vi.fn(),
  },
}))
vi.mock('../unpaid-reminder-service', () => ({
  unpaidReminderScheduledJobHandlers: {
    'billing.unpaid_reminders': vi.fn(),
  },
}))
vi.mock('../data-export-service', () => ({
  dataExportScheduledJobHandlers: {
    'data_export.build': vi.fn(),
    'data_export.purge': vi.fn(),
  },
}))
vi.mock('../member-data-copy-service', () => ({
  memberDataCopyScheduledJobHandlers: {
    'member_data_copy.build': vi.fn(),
    'member_data_copy.purge': vi.fn(),
  },
}))
vi.mock('../campaign-service', () => ({
  deliverCampaignPartService: vi.fn(),
  campaignScheduledJobHandlers: {
    'campaign.deliver_part': vi.fn(),
  },
}))

import {campaignScheduledJobHandlers} from '../campaign-service'
import {dataExportScheduledJobHandlers} from '../data-export-service'
import {emailScheduledJobHandlers} from '../email-service'
import * as scheduledJobFacade from '../facades/scheduled-job-service-facade'
import {memberDataCopyScheduledJobHandlers} from '../member-data-copy-service'
import {pennylaneSyncScheduledJobHandlers} from '../pennylane-sync-service'
import {runDueScheduledJobsService} from '../scheduled-job-service'
import {unpaidReminderScheduledJobHandlers} from '../unpaid-reminder-service'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const NOW = new Date('2026-11-12T13:32:00.000Z')

beforeEach(() => {
  vi.clearAllMocks()
})

describe('façade du planificateur (s26, ADR 052)', () => {
  it('n’expose que le passage du planificateur', () => {
    expect(Object.keys(scheduledJobFacade)).toEqual([
      'runDueScheduledJobsService',
    ])
  })

  it('compose le registre des gestionnaires à partir du service des campagnes', async () => {
    await scheduledJobFacade.runDueScheduledJobsService(NOW)

    expect(runDueScheduledJobsService).toHaveBeenCalledWith({
      handlers: expect.objectContaining({
        'campaign.deliver_part':
          campaignScheduledJobHandlers['campaign.deliver_part'],
      }),
      now: NOW,
    })
  })

  it('enregistre le rejeu des emails reportés : sans lui, la tâche ne serait jamais prise (s52)', async () => {
    await scheduledJobFacade.runDueScheduledJobsService(NOW)

    expect(runDueScheduledJobsService).toHaveBeenCalledWith(
      expect.objectContaining({
        handlers: expect.objectContaining({
          'email.deliver_deferred':
            emailScheduledJobHandlers['email.deliver_deferred'],
        }),
      })
    )
  })

  it('enregistre la relance des impayés : sans elle, la tâche quotidienne ne serait jamais prise (s29)', async () => {
    await scheduledJobFacade.runDueScheduledJobsService(NOW)

    expect(runDueScheduledJobsService).toHaveBeenCalledWith(
      expect.objectContaining({
        handlers: expect.objectContaining({
          'billing.unpaid_reminders':
            unpaidReminderScheduledJobHandlers['billing.unpaid_reminders'],
        }),
      })
    )
  })

  it('enregistre la synchronisation Pennylane : sans elle, la tâche horaire ne serait jamais prise (s20)', async () => {
    await scheduledJobFacade.runDueScheduledJobsService(NOW)

    expect(runDueScheduledJobsService).toHaveBeenCalledWith(
      expect.objectContaining({
        handlers: expect.objectContaining({
          'billing.sync_pennylane':
            pennylaneSyncScheduledJobHandlers['billing.sync_pennylane'],
        }),
      })
    )
  })

  it('enregistre la génération et la purge de l’export : sans elles, l’archive ne serait jamais prête ni purgée (s38)', async () => {
    await scheduledJobFacade.runDueScheduledJobsService(NOW)

    expect(runDueScheduledJobsService).toHaveBeenCalledWith(
      expect.objectContaining({
        handlers: expect.objectContaining({
          'data_export.build':
            dataExportScheduledJobHandlers['data_export.build'],
          'data_export.purge':
            dataExportScheduledJobHandlers['data_export.purge'],
        }),
      })
    )
  })

  it('enregistre la génération et la purge de la copie de membre : sans elles, la copie ne serait jamais prête ni purgée (s40)', async () => {
    await scheduledJobFacade.runDueScheduledJobsService(NOW)

    expect(runDueScheduledJobsService).toHaveBeenCalledWith(
      expect.objectContaining({
        handlers: expect.objectContaining({
          'member_data_copy.build':
            memberDataCopyScheduledJobHandlers['member_data_copy.build'],
          'member_data_copy.purge':
            memberDataCopyScheduledJobHandlers['member_data_copy.purge'],
        }),
      })
    )
  })

  it('peut ne passer qu’une association', async () => {
    await scheduledJobFacade.runDueScheduledJobsService(NOW, ORG_ID)

    expect(
      vi.mocked(runDueScheduledJobsService).mock.calls[0][0]
    ).toMatchObject({now: NOW, organizationId: ORG_ID})
  })
})
