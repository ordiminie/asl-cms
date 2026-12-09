import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/server', () => ({after: vi.fn()}))
vi.mock('next/cache', () => ({revalidatePath: vi.fn()}))
vi.mock('next-intl/server', async () => {
  const messages = (await import('../../../../../../messages/fr.json')).default
  const lookup = (namespace: string, key: string) =>
    [...namespace.split('.'), ...key.split('.')].reduce<unknown>(
      (node, part) => (node as Record<string, unknown>)?.[part],
      messages
    ) as string
  return {
    getTranslations: async (namespace: string) => (key: string) =>
      lookup(namespace, key),
  }
})
vi.mock('@/app/dal/tenant-dal', () => ({requireCurrentTenantDal: vi.fn()}))
vi.mock('@/app/dal/user-dal', () => ({requireActionAuth: vi.fn()}))
vi.mock('@/services/facades/data-export-service-facade', () => ({
  requestDataExportService: vi.fn(),
}))

import {revalidatePath} from 'next/cache'
import {after} from 'next/server'

import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {requireActionAuth} from '@/app/dal/user-dal'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {requestDataExportService} from '@/services/facades/data-export-service-facade'

import {requestDataExportAction} from './actions'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireCurrentTenantDal).mockResolvedValue({
    id: TENANT_ID,
  } as never)
  vi.mocked(requireActionAuth).mockResolvedValue({id: 'user'} as never)
})

describe('requestDataExportAction (s38)', () => {
  it('demande l’export du tenant du domaine, pose la génération dans after() une fois, revalide', async () => {
    const run = vi.fn()
    vi.mocked(requestDataExportService).mockResolvedValue({
      status: 'requested',
      run,
    })

    expect(await requestDataExportAction()).toEqual({status: 'requested'})
    expect(requestDataExportService).toHaveBeenCalledWith(TENANT_ID)
    expect(after).toHaveBeenCalledTimes(1)
    expect(after).toHaveBeenCalledWith(run)
    expect(revalidatePath).toHaveBeenCalledWith(
      '/[locale]/(bureau)/bureau/export',
      'page'
    )
  })

  it('déjà en préparation : message, sans after()', async () => {
    vi.mocked(requestDataExportService).mockResolvedValue({
      status: 'already_running',
    })

    expect(await requestDataExportAction()).toEqual({
      status: 'already_running',
      message: 'Un export est déjà en préparation.',
    })
    expect(after).not.toHaveBeenCalled()
  })

  it('sans session : refus rendu comme résultat, ni façade ni after()', async () => {
    vi.mocked(requireActionAuth).mockRejectedValue(new AuthorizationError())

    expect(await requestDataExportAction()).toEqual({
      status: 'error',
      message: 'Vous n’avez pas le droit de lancer un export.',
    })
    expect(requestDataExportService).not.toHaveBeenCalled()
    expect(after).not.toHaveBeenCalled()
  })

  it('droit refusé par le service : refus rendu comme résultat', async () => {
    vi.mocked(requestDataExportService).mockRejectedValue(
      new AuthorizationError()
    )

    expect(await requestDataExportAction()).toEqual({
      status: 'error',
      message: 'Vous n’avez pas le droit de lancer un export.',
    })
    expect(after).not.toHaveBeenCalled()
  })

  it('panne : « L’export n’a pas pu être lancé », sans after()', async () => {
    vi.mocked(requestDataExportService).mockRejectedValue(new Error('base'))

    expect(await requestDataExportAction()).toEqual({
      status: 'error',
      message:
        'L’export n’a pas pu être lancé. Aucun export n’a été demandé. Réessayez dans un instant.',
    })
    expect(after).not.toHaveBeenCalled()
  })
})
