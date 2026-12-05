import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({revalidatePath: vi.fn()}))
vi.mock('next/navigation', () => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`)
  }),
}))
vi.mock('@/app/dal/classified-ad-dal', () => ({
  getMyClassifiedAdCategoriesDal: vi.fn(),
}))
vi.mock('next-intl/server', () => ({
  getTranslations: vi.fn((namespace: string) =>
    Promise.resolve((key: string) => `${namespace}.${key}`)
  ),
}))
vi.mock('@/app/dal/tenant-dal', () => ({requireEnabledModuleDal: vi.fn()}))
vi.mock('@/app/dal/user-dal', () => ({requireActionAuth: vi.fn()}))
vi.mock('@/services/facades/classified-ad-service-facade', () => ({
  deleteMyClassifiedAdService: vi.fn(),
  resubmitMyClassifiedAdService: vi.fn(),
  submitMyClassifiedAdService: vi.fn(),
}))

import {revalidatePath} from 'next/cache'

import {getMyClassifiedAdCategoriesDal} from '@/app/dal/classified-ad-dal'
import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import {requireActionAuth} from '@/app/dal/user-dal'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {NotFoundError} from '@/services/errors/not-found-error'
import {ValidationError} from '@/services/errors/validation-error'
import {
  deleteMyClassifiedAdService,
  resubmitMyClassifiedAdService,
  submitMyClassifiedAdService,
} from '@/services/facades/classified-ad-service-facade'

import {
  deleteMyClassifiedAdAction,
  resubmitMyClassifiedAdAction,
  submitMyClassifiedAdAction,
} from './actions'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'
const AD_ID = '22222222-2222-4222-8222-222222222222'
const CATEGORY_ID = '44444444-4444-4444-8444-444444444444'

const adForm = (overrides: Record<string, string> = {}) => {
  const formData = new FormData()
  const values = {
    categoryId: CATEGORY_ID,
    title: 'Remorque à prêter',
    body: 'Remorque bâchée.',
    contactPhone: '06 00 00 00 02',
    contactEmail: '',
    ...overrides,
  }
  for (const [key, value] of Object.entries(values)) formData.set(key, value)
  return formData
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireEnabledModuleDal).mockResolvedValue({
    id: TENANT_ID,
  } as never)
  vi.mocked(requireActionAuth).mockResolvedValue({} as never)
  vi.mocked(deleteMyClassifiedAdService).mockResolvedValue(undefined)
  vi.mocked(getMyClassifiedAdCategoriesDal).mockResolvedValue([
    {id: CATEGORY_ID, name: 'Prêt de matériel'},
  ])
  vi.mocked(submitMyClassifiedAdService).mockResolvedValue({id: AD_ID})
  vi.mocked(resubmitMyClassifiedAdService).mockResolvedValue(undefined)
})

describe('deleteMyClassifiedAdAction — l’auteur supprime son annonce (critère 3)', () => {
  it('module inactif : introuvable avant toute session ni service', async () => {
    vi.mocked(requireEnabledModuleDal).mockRejectedValue(
      new Error('NEXT_NOT_FOUND')
    )

    await expect(deleteMyClassifiedAdAction(AD_ID)).rejects.toThrow(
      'NEXT_NOT_FOUND'
    )
    expect(requireEnabledModuleDal).toHaveBeenCalledWith('annonces')
    expect(requireActionAuth).not.toHaveBeenCalled()
    expect(deleteMyClassifiedAdService).not.toHaveBeenCalled()
  })

  it('refuse sans session, sans rien supprimer', async () => {
    vi.mocked(requireActionAuth).mockRejectedValue(new AuthorizationError())

    await expect(deleteMyClassifiedAdAction(AD_ID)).resolves.toEqual({
      status: 'error',
      message: 'ClassifiedAdsPage.mine.deleteFailed',
    })
    expect(deleteMyClassifiedAdService).not.toHaveBeenCalled()
  })

  it('supprime sur l’association du domaine, puis revalide la page', async () => {
    await expect(deleteMyClassifiedAdAction(AD_ID)).resolves.toEqual({
      status: 'deleted',
    })
    expect(deleteMyClassifiedAdService).toHaveBeenCalledWith(TENANT_ID, AD_ID)
    expect(revalidatePath).toHaveBeenCalledWith('/dashboard/annonces')
  })

  it('rend un échec traduit quand l’annonce n’est pas à lui, sans revalider', async () => {
    vi.mocked(deleteMyClassifiedAdService).mockRejectedValue(
      new NotFoundError()
    )

    await expect(deleteMyClassifiedAdAction(AD_ID)).resolves.toEqual({
      status: 'error',
      message: 'ClassifiedAdsPage.mine.deleteFailed',
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})

describe('submitMyClassifiedAdAction — le membre soumet une annonce (critère 1)', () => {
  it('module inactif : introuvable avant toute session ni service', async () => {
    vi.mocked(requireEnabledModuleDal).mockRejectedValue(
      new Error('NEXT_NOT_FOUND')
    )

    await expect(
      submitMyClassifiedAdAction({status: 'idle'}, adForm())
    ).rejects.toThrow('NEXT_NOT_FOUND')
    expect(requireActionAuth).not.toHaveBeenCalled()
    expect(submitMyClassifiedAdService).not.toHaveBeenCalled()
  })

  it('refuse sans session, sans rien écrire', async () => {
    vi.mocked(requireActionAuth).mockRejectedValue(new AuthorizationError())

    await expect(
      submitMyClassifiedAdAction({status: 'idle'}, adForm())
    ).resolves.toEqual({status: 'failed'})
    expect(submitMyClassifiedAdService).not.toHaveBeenCalled()
  })

  it('rend les erreurs traduites, groupe de coordonnées compris, sans écrire', async () => {
    const result = await submitMyClassifiedAdAction(
      {status: 'idle'},
      adForm({title: '  ', contactPhone: ''})
    )

    expect(result).toEqual({
      status: 'invalid',
      errors: [
        {
          field: 'title',
          message: 'ClassifiedAdFormPage.validation.titleRequired',
        },
        {
          field: 'contact',
          message: 'ClassifiedAdFormPage.validation.contactRequired',
        },
      ],
    })
    expect(submitMyClassifiedAdService).not.toHaveBeenCalled()
  })

  it('écrit sur l’association du domaine, sans identité, puis renvoie à la page des annonces', async () => {
    const formData = adForm()
    formData.set('memberId', '99999999-9999-4999-8999-999999999999')

    await expect(
      submitMyClassifiedAdAction({status: 'idle'}, formData)
    ).rejects.toThrow('NEXT_REDIRECT:/dashboard/annonces?annonce=envoyee')
    expect(submitMyClassifiedAdService).toHaveBeenCalledWith({
      organizationId: TENANT_ID,
      categoryId: CATEGORY_ID,
      title: 'Remorque à prêter',
      body: 'Remorque bâchée.',
      contactPhone: '06 00 00 00 02',
      contactEmail: '',
    })
  })

  it('rend la catégorie refusée par le service comme une erreur de champ', async () => {
    vi.mocked(submitMyClassifiedAdService).mockRejectedValue(
      new ValidationError('Catégorie')
    )

    await expect(
      submitMyClassifiedAdAction({status: 'idle'}, adForm())
    ).resolves.toEqual({
      status: 'invalid',
      errors: [
        {
          field: 'categoryId',
          message: 'ClassifiedAdFormPage.validation.categoryRequired',
        },
      ],
    })
  })

  it('rend un échec technique sans perdre la saisie', async () => {
    vi.mocked(submitMyClassifiedAdService).mockRejectedValue(new Error('boom'))

    await expect(
      submitMyClassifiedAdAction({status: 'idle'}, adForm())
    ).resolves.toEqual({status: 'failed'})
  })
})

describe('resubmitMyClassifiedAdAction — l’auteur corrige une annonce rejetée (D2)', () => {
  it('module inactif : introuvable avant tout service', async () => {
    vi.mocked(requireEnabledModuleDal).mockRejectedValue(
      new Error('NEXT_NOT_FOUND')
    )

    await expect(
      resubmitMyClassifiedAdAction(AD_ID, {status: 'idle'}, adForm())
    ).rejects.toThrow('NEXT_NOT_FOUND')
    expect(resubmitMyClassifiedAdService).not.toHaveBeenCalled()
  })

  it('renvoie l’annonce corrigée, puis la page des annonces', async () => {
    await expect(
      resubmitMyClassifiedAdAction(AD_ID, {status: 'idle'}, adForm())
    ).rejects.toThrow('NEXT_REDIRECT:/dashboard/annonces?annonce=envoyee')
    expect(resubmitMyClassifiedAdService).toHaveBeenCalledWith(
      expect.objectContaining({organizationId: TENANT_ID, adId: AD_ID})
    )
  })

  it('rend un échec quand l’annonce n’est plus à corriger', async () => {
    vi.mocked(resubmitMyClassifiedAdService).mockRejectedValue(
      new NotFoundError()
    )

    await expect(
      resubmitMyClassifiedAdAction(AD_ID, {status: 'idle'}, adForm())
    ).resolves.toEqual({status: 'failed'})
  })
})
