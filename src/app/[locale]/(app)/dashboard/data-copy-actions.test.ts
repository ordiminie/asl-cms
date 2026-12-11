import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/server', () => ({after: vi.fn()}))
vi.mock('next/cache', () => ({revalidatePath: vi.fn()}))
vi.mock('next-intl/server', async () => {
  const messages = (await import('../../../../../messages/fr.json')).default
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
vi.mock('@/services/facades/member-data-copy-service-facade', () => ({
  requestMyDataCopyService: vi.fn(),
  retryMemberDataCopyService: vi.fn(),
}))

import {revalidatePath} from 'next/cache'
import {after} from 'next/server'

import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {requireActionAuth} from '@/app/dal/user-dal'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {
  requestMyDataCopyService,
  retryMemberDataCopyService,
} from '@/services/facades/member-data-copy-service-facade'

import {
  requestMyDataCopyAction,
  retryMyDataCopyAction,
} from './data-copy-actions'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'
const COPY = '22222222-2222-4222-8222-222222222222'

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireCurrentTenantDal).mockResolvedValue({
    id: TENANT_ID,
  } as never)
  vi.mocked(requireActionAuth).mockResolvedValue({id: 'user'} as never)
})

describe('requestMyDataCopyAction (s40)', () => {
  it('demande la copie sur le tenant du domaine, pose la génération dans after() une fois, revalide', async () => {
    const run = vi.fn()
    vi.mocked(requestMyDataCopyService).mockResolvedValue({
      status: 'requested',
      run,
    })

    expect(await requestMyDataCopyAction()).toEqual({status: 'requested'})
    expect(requestMyDataCopyService).toHaveBeenCalledWith(TENANT_ID)
    expect(after).toHaveBeenCalledTimes(1)
    expect(after).toHaveBeenCalledWith(run)
    expect(revalidatePath).toHaveBeenCalledWith(
      '/[locale]/(app)/dashboard',
      'page'
    )
  })

  it('déjà en préparation : message, sans after()', async () => {
    vi.mocked(requestMyDataCopyService).mockResolvedValue({
      status: 'already_running',
    })

    expect(await requestMyDataCopyAction()).toEqual({
      status: 'already_running',
      message: 'Une copie est déjà en préparation.',
    })
    expect(after).not.toHaveBeenCalled()
  })

  it('sans session ou sans espace membre : refus rendu comme résultat', async () => {
    vi.mocked(requireActionAuth).mockRejectedValue(new AuthorizationError())

    expect(await requestMyDataCopyAction()).toEqual({
      status: 'error',
      message: 'Vous ne pouvez pas demander de copie depuis ce compte.',
    })
    expect(requestMyDataCopyService).not.toHaveBeenCalled()
    expect(after).not.toHaveBeenCalled()
  })

  it('panne : message de la carte, sans after()', async () => {
    vi.mocked(requestMyDataCopyService).mockRejectedValue(new Error('base'))

    expect(await requestMyDataCopyAction()).toEqual({
      status: 'error',
      message:
        'Votre demande n’a pas pu être enregistrée. Aucune copie n’a été demandée. Réessayez dans un instant.',
    })
    expect(after).not.toHaveBeenCalled()
  })
})

describe('retryMyDataCopyAction (s40, M5)', () => {
  it('relance la copie donnée, pose la génération dans after()', async () => {
    const run = vi.fn()
    vi.mocked(retryMemberDataCopyService).mockResolvedValue({
      status: 'requested',
      run,
    })

    expect(await retryMyDataCopyAction(COPY)).toEqual({status: 'requested'})
    expect(retryMemberDataCopyService).toHaveBeenCalledWith(TENANT_ID, COPY)
    expect(after).toHaveBeenCalledWith(run)
  })

  it('un refus du service est rendu comme résultat', async () => {
    vi.mocked(retryMemberDataCopyService).mockRejectedValue(new Error('x'))

    expect((await retryMyDataCopyAction(COPY)).status).toBe('error')
    expect(after).not.toHaveBeenCalled()
  })
})
