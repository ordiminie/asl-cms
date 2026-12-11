import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/server', () => ({after: vi.fn()}))
vi.mock('next/cache', () => ({revalidatePath: vi.fn()}))
vi.mock('next-intl/server', async () => {
  const {createTranslator} = await import('next-intl')
  const messages = (await import('../../../../../../../messages/fr.json'))
    .default
  return {
    getTranslations: async (namespace: string) =>
      createTranslator({locale: 'fr', messages, namespace: namespace as never}),
  }
})
vi.mock('@/app/dal/tenant-dal', () => ({requireCurrentTenantDal: vi.fn()}))
vi.mock('@/app/dal/user-dal', () => ({requireActionAuth: vi.fn()}))
vi.mock('@/services/facades/member-data-copy-service-facade', () => ({
  requestMemberDataCopyService: vi.fn(),
  retryMemberDataCopyService: vi.fn(),
  recordMemberDataCopyDeliveryService: vi.fn(),
}))

import {revalidatePath} from 'next/cache'
import {after} from 'next/server'
import {z} from 'zod'

import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {requireActionAuth} from '@/app/dal/user-dal'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {MemberDataCopySubjectDeletedError} from '@/services/errors/member-data-copy-errors'
import {ValidationParsedZodError} from '@/services/errors/validation-error'
import {
  recordMemberDataCopyDeliveryService,
  requestMemberDataCopyService,
  retryMemberDataCopyService,
} from '@/services/facades/member-data-copy-service-facade'

import {
  recordMemberDataCopyDeliveryAction,
  requestMemberDataCopyAction,
  retryMemberDataCopyAction,
} from './data-copy-actions'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'
const PROFILE = '33333333-3333-4333-8333-333333333333'
const COPY = '22222222-2222-4222-8222-222222222222'

const formOf = (values: Record<string, string>) => {
  const formData = new FormData()
  for (const [key, value] of Object.entries(values)) formData.set(key, value)
  return formData
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({toFake: ['Date']})
  vi.setSystemTime(new Date('2026-12-10T08:00:00.000Z'))
  vi.mocked(requireCurrentTenantDal).mockResolvedValue({
    id: TENANT_ID,
  } as never)
  vi.mocked(requireActionAuth).mockResolvedValue({id: 'user'} as never)
})

describe('requestMemberDataCopyAction (s40, B1 à B3)', () => {
  it('demande la copie de la fiche, date convertie en ISO, génération dans after()', async () => {
    const run = vi.fn()
    vi.mocked(requestMemberDataCopyService).mockResolvedValue({
      status: 'requested',
      run,
    })

    expect(
      await requestMemberDataCopyAction(
        PROFILE,
        formOf({receivedOn: '08/12/2026', channel: 'mail'})
      )
    ).toEqual({status: 'requested'})
    expect(requestMemberDataCopyService).toHaveBeenCalledWith(
      TENANT_ID,
      PROFILE,
      {receivedOn: '2026-12-08', channel: 'mail'}
    )
    expect(after).toHaveBeenCalledWith(run)
    expect(revalidatePath).toHaveBeenCalled()
  })

  it('date future : erreurs de saisie, sans appel au service', async () => {
    expect(
      await requestMemberDataCopyAction(
        PROFILE,
        formOf({receivedOn: '24/12/2026', channel: 'mail'})
      )
    ).toEqual({
      status: 'invalid',
      errors: [
        {
          field: 'receivedOn',
          message: 'La date ne peut pas être après aujourd’hui.',
        },
      ],
    })
    expect(requestMemberDataCopyService).not.toHaveBeenCalled()
    expect(after).not.toHaveBeenCalled()
  })

  it('erreur de validation du service : rendue en message traduit sous le champ', async () => {
    const zod = z
      .object({
        receivedOn: z.string().refine(() => false, {message: 'futureDate'}),
      })
      .safeParse({receivedOn: 'x'})
    vi.mocked(requestMemberDataCopyService).mockRejectedValue(
      new ValidationParsedZodError(zod.error)
    )

    expect(
      await requestMemberDataCopyAction(
        PROFILE,
        formOf({receivedOn: '08/12/2026', channel: 'mail'})
      )
    ).toEqual({
      status: 'invalid',
      errors: [
        {
          field: 'receivedOn',
          message: 'La date ne peut pas être après aujourd’hui.',
        },
      ],
    })
  })

  it('déjà en préparation : message, sans after()', async () => {
    vi.mocked(requestMemberDataCopyService).mockResolvedValue({
      status: 'already_running',
    })

    expect(
      await requestMemberDataCopyAction(
        PROFILE,
        formOf({receivedOn: '08/12/2026', channel: 'mail'})
      )
    ).toEqual({
      status: 'already_running',
      message: 'Une copie est déjà en préparation pour cette fiche.',
    })
    expect(after).not.toHaveBeenCalled()
  })

  it('refus : rendu comme résultat', async () => {
    vi.mocked(requestMemberDataCopyService).mockRejectedValue(
      new AuthorizationError()
    )

    expect(
      await requestMemberDataCopyAction(
        PROFILE,
        formOf({receivedOn: '08/12/2026', channel: 'mail'})
      )
    ).toEqual({
      status: 'error',
      message:
        'Vous n’avez pas le droit de produire la copie des données d’un membre.',
    })
  })
})

describe('retryMemberDataCopyAction (s40, B7)', () => {
  it('relance la copie, génération dans after()', async () => {
    const run = vi.fn()
    vi.mocked(retryMemberDataCopyService).mockResolvedValue({
      status: 'requested',
      run,
    })

    expect(await retryMemberDataCopyAction(PROFILE, COPY)).toEqual({
      status: 'requested',
    })
    expect(retryMemberDataCopyService).toHaveBeenCalledWith(TENANT_ID, COPY)
    expect(after).toHaveBeenCalledWith(run)
  })

  it('la fiche de la copie a été supprimée : refus explicite, traduit (m1)', async () => {
    vi.mocked(retryMemberDataCopyService).mockRejectedValue(
      new MemberDataCopySubjectDeletedError()
    )

    expect(await retryMemberDataCopyAction(PROFILE, COPY)).toEqual({
      status: 'error',
      message:
        'La fiche de cette copie a été supprimée : la copie ne peut pas être relancée.',
    })
    expect(after).not.toHaveBeenCalled()
  })
})

describe('recordMemberDataCopyDeliveryAction (s40, B5, B6)', () => {
  it('enregistre la remise, date en ISO', async () => {
    vi.mocked(recordMemberDataCopyDeliveryService).mockResolvedValue({
      status: 'recorded',
    })

    expect(
      await recordMemberDataCopyDeliveryAction(
        PROFILE,
        COPY,
        formOf({
          deliveredOn: '10/12/2026',
          mode: 'in_person',
          receivedOn: '2026-12-08',
        })
      )
    ).toEqual({status: 'recorded'})
    expect(recordMemberDataCopyDeliveryService).toHaveBeenCalledWith(
      TENANT_ID,
      COPY,
      {deliveredOn: '2026-12-10', mode: 'in_person'}
    )
  })

  it('remise avant la réception : erreur de saisie, sans appel au service', async () => {
    expect(
      await recordMemberDataCopyDeliveryAction(
        PROFILE,
        COPY,
        formOf({
          deliveredOn: '07/12/2026',
          mode: 'mail',
          receivedOn: '2026-12-08',
        })
      )
    ).toEqual({
      status: 'invalid',
      errors: [
        {
          field: 'deliveredOn',
          message:
            'La remise ne peut pas être avant la réception de la demande.',
        },
      ],
    })
    expect(recordMemberDataCopyDeliveryService).not.toHaveBeenCalled()
  })

  it('déjà remise : message', async () => {
    vi.mocked(recordMemberDataCopyDeliveryService).mockResolvedValue({
      status: 'already_delivered',
    })

    expect(
      await recordMemberDataCopyDeliveryAction(
        PROFILE,
        COPY,
        formOf({
          deliveredOn: '10/12/2026',
          mode: 'mail',
          receivedOn: '2026-12-08',
        })
      )
    ).toEqual({
      status: 'error',
      message: 'Cette copie est déjà marquée comme remise.',
    })
  })
})
