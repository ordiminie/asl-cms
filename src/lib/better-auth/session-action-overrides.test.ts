import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/better-auth/association-membership', () => ({
  organizationOfRequest: vi.fn(),
}))
vi.mock('@/services/facades/action-permission-service-facade', () => ({
  getTenantActionOverridesService: vi.fn(),
}))

import {organizationOfRequest} from '@/lib/better-auth/association-membership'
import {getTenantActionOverridesService} from '@/services/facades/action-permission-service-facade'
import type {Organization} from '@/services/types/domain/organization-types'

import {withActionOverrides} from './session-action-overrides'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const account = {id: 'user-1', role: 'user', organizations: []}
const requestOn = (host: string) => new Headers({host})

beforeEach(() => {
  vi.clearAllMocks()
})

describe('withActionOverrides (s37a, ADR 080)', () => {
  it('attache la surcharge de l association du domaine appele', async () => {
    vi.mocked(organizationOfRequest).mockResolvedValue({
      id: ORG_ID,
      domain: 'rives.example',
    } as Organization)
    const overrides = {
      organizationId: ORG_ID,
      overrides: [
        {actionId: 'news.manage', role: 'board' as const, allowed: false},
      ],
    }
    vi.mocked(getTenantActionOverridesService).mockResolvedValue(overrides)

    const result = await withActionOverrides(
      account,
      requestOn('rives.example:3000')
    )

    expect(organizationOfRequest).toHaveBeenCalledWith('rives.example:3000')
    expect(getTenantActionOverridesService).toHaveBeenCalledWith(ORG_ID)
    expect(result).toEqual({...account, actionOverrides: overrides})
  })

  it('laisse le champ absent sans association de domaine', async () => {
    vi.mocked(organizationOfRequest).mockResolvedValue(undefined)

    const result = await withActionOverrides(
      account,
      requestOn('platform.example')
    )

    expect(result).toEqual(account)
    expect(result).not.toHaveProperty('actionOverrides')
    expect(getTenantActionOverridesService).not.toHaveBeenCalled()
  })

  it('propage une erreur de lecture, sans repli sur le defaut', async () => {
    vi.mocked(organizationOfRequest).mockResolvedValue({
      id: ORG_ID,
      domain: 'rives.example',
    } as Organization)
    vi.mocked(getTenantActionOverridesService).mockRejectedValue(
      new Error('down')
    )

    await expect(
      withActionOverrides(account, requestOn('rives.example'))
    ).rejects.toThrow('down')
  })

  it('ne lit rien sans compte', async () => {
    await expect(
      withActionOverrides(undefined, requestOn('rives.example'))
    ).resolves.toBeUndefined()
    expect(organizationOfRequest).not.toHaveBeenCalled()
  })
})
