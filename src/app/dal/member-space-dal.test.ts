import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/app/dal/tenant-dal', () => ({
  requireCurrentTenantDal: vi.fn(),
}))
vi.mock('@/services/facades/member-space-service-facade', () => ({
  getMyContactService: vi.fn(),
  getMyInvoicesService: vi.fn(),
  getMyLandsService: vi.fn(),
  getMyWaterConsumptionService: vi.fn(),
  isPlainMemberOfService: vi.fn(),
}))
vi.mock('@/lib/logger', () => ({
  logger: {debug: vi.fn(), error: vi.fn(), info: vi.fn(), warn: vi.fn()},
}))
vi.mock('@/services/facades/incident-report-service-facade', () => ({
  getMyIncidentReportsService: vi.fn(),
  getMyReportIdentityService: vi.fn(),
}))

import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {logger} from '@/lib/logger'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {
  getMyIncidentReportsService,
  getMyReportIdentityService,
} from '@/services/facades/incident-report-service-facade'
import {
  getMyInvoicesService,
  getMyWaterConsumptionService,
} from '@/services/facades/member-space-service-facade'

import {
  getMyIncidentReportsDal,
  getMyInvoicesDal,
  getMyReportIdentityDal,
  getMyWaterConsumptionDal,
} from './member-space-dal'

const ORG_A = '11111111-1111-4111-8111-111111111111'

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireCurrentTenantDal).mockResolvedValue({id: ORG_A} as never)
})

describe('member-space-dal — signalements du membre (s22)', () => {
  it('lit « Mes signalements » sur l’association du domaine, avec son seul identifiant', async () => {
    const reports = [
      {
        id: 'r1',
        categoryName: null,
        location: 'Portail',
        status: 'reported' as const,
        createdAt: new Date(),
        updatedAt: null,
      },
    ]
    vi.mocked(getMyIncidentReportsService).mockResolvedValue(reports)

    await expect(getMyIncidentReportsDal()).resolves.toBe(reports)
    expect(getMyIncidentReportsService).toHaveBeenCalledWith(ORG_A)
  })

  it('lit l’identité transmise au bureau sur l’association du domaine, avec son seul identifiant', async () => {
    const identity = {name: 'Lucie Moreau', email: null, phone: null}
    vi.mocked(getMyReportIdentityService).mockResolvedValue(identity)

    await expect(getMyReportIdentityDal()).resolves.toBe(identity)
    expect(getMyReportIdentityService).toHaveBeenCalledWith(ORG_A)
  })
})

describe('member-space-dal — factures du membre (s19)', () => {
  it('lit « Mes factures » sur l’association du domaine, avec son seul identifiant', async () => {
    const invoices = {
      landCount: 1,
      invoices: [],
      syncedFromPennylane: false,
      syncedAt: null,
      lastSyncFailed: false,
      unlinked: false,
    }
    vi.mocked(getMyInvoicesService).mockResolvedValue(invoices)

    await expect(getMyInvoicesDal()).resolves.toBe(invoices)
    expect(getMyInvoicesService).toHaveBeenCalledWith(ORG_A)
  })
})

describe('member-space-dal — consommation d’eau du membre (s18)', () => {
  it('lit « Ma consommation d’eau » sur l’association du domaine, avec son seul identifiant', async () => {
    const consumption = {
      status: 'ready' as const,
      landCount: 1,
      hasAnyReading: false,
      meters: [],
    }
    vi.mocked(getMyWaterConsumptionService).mockResolvedValue(consumption)

    await expect(getMyWaterConsumptionDal()).resolves.toBe(consumption)
    expect(getMyWaterConsumptionService).toHaveBeenCalledWith(ORG_A)
  })

  it('une erreur de lecture inattendue : « indisponible », journalisée par sa seule classe', async () => {
    class DatabaseDown extends Error {
      name = 'DatabaseDown'
    }
    vi.mocked(getMyWaterConsumptionService).mockRejectedValue(
      new DatabaseDown('relevé 00TS000012 de Jeanne Fictive illisible')
    )

    await expect(getMyWaterConsumptionDal()).resolves.toEqual({
      status: 'unavailable',
    })
    expect(logger.error).toHaveBeenCalledTimes(1)
    const logged = JSON.stringify(vi.mocked(logger.error).mock.calls[0])
    expect(logged).toContain('DatabaseDown')
    expect(logged).not.toContain('00TS000012')
    expect(logged).not.toContain('Jeanne Fictive')
  })

  it('un refus d’autorisation n’est pas maquillé en indisponibilité', async () => {
    vi.mocked(getMyWaterConsumptionService).mockRejectedValue(
      new AuthorizationError('Connectez-vous pour voir vos releves')
    )

    await expect(getMyWaterConsumptionDal()).rejects.toThrow(AuthorizationError)
    expect(logger.error).not.toHaveBeenCalled()
  })
})
