import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({revalidatePath: vi.fn()}))
vi.mock('next/navigation', () => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`)
  }),
}))
vi.mock('next-intl/server', () => ({
  getTranslations: vi.fn((namespace: string) =>
    Promise.resolve((key: string) => `${namespace}.${key}`)
  ),
}))
vi.mock('@/app/dal/classified-ad-dal', () => ({
  getClassifiedAdCategoriesForBoardDal: vi.fn(),
}))
vi.mock('@/app/dal/tenant-dal', () => ({requireEnabledModuleDal: vi.fn()}))
vi.mock('@/app/dal/user-dal', () => ({requireActionAuth: vi.fn()}))
vi.mock('@/services/facades/classified-ad-service-facade', () => ({
  acceptClassifiedAdService: vi.fn(),
  deleteClassifiedAdService: vi.fn(),
  editAndAcceptClassifiedAdService: vi.fn(),
  rejectClassifiedAdService: vi.fn(),
}))

import {revalidatePath} from 'next/cache'

import {getClassifiedAdCategoriesForBoardDal} from '@/app/dal/classified-ad-dal'
import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import {requireActionAuth} from '@/app/dal/user-dal'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {ValidationError} from '@/services/errors/validation-error'
import {
  acceptClassifiedAdService,
  deleteClassifiedAdService,
  editAndAcceptClassifiedAdService,
  rejectClassifiedAdService,
} from '@/services/facades/classified-ad-service-facade'

import {
  acceptClassifiedAdAction,
  deleteClassifiedAdAction,
  editAndAcceptClassifiedAdAction,
  rejectClassifiedAdAction,
} from './actions'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'
const AD_ID = '22222222-2222-4222-8222-222222222222'
const CATEGORY_ID = '44444444-4444-4444-8444-444444444444'

const formOf = (values: Record<string, string>) => {
  const formData = new FormData()
  for (const [key, value] of Object.entries(values)) formData.set(key, value)
  return formData
}

const adForm = (overrides: Record<string, string> = {}) =>
  formOf({
    categoryId: CATEGORY_ID,
    title: 'Remorque à prêter',
    body: 'Remorque bâchée.',
    contactPhone: '06 00 00 00 02',
    contactEmail: '',
    ...overrides,
  })

const reject = (reason: string) =>
  rejectClassifiedAdAction(AD_ID, {status: 'idle'}, formOf({reason}))
const editAndAccept = (overrides: Record<string, string> = {}) =>
  editAndAcceptClassifiedAdAction(AD_ID, {status: 'idle'}, adForm(overrides))

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireEnabledModuleDal).mockResolvedValue({id: TENANT_ID} as never)
  vi.mocked(requireActionAuth).mockResolvedValue({id: 'u1'} as never)
  vi.mocked(getClassifiedAdCategoriesForBoardDal).mockResolvedValue([
    {id: CATEGORY_ID, name: 'Prêt de matériel'},
  ])
  vi.mocked(acceptClassifiedAdService).mockResolvedValue({status: 'decided'})
  vi.mocked(rejectClassifiedAdService).mockResolvedValue({status: 'decided'})
  vi.mocked(editAndAcceptClassifiedAdService).mockResolvedValue({
    status: 'decided',
  })
  vi.mocked(deleteClassifiedAdService).mockResolvedValue({status: 'decided'})
})

describe('actions du bureau — garde du module d’abord (ADR 081)', () => {
  it.each([
    ['accepter', () => acceptClassifiedAdAction(AD_ID)],
    ['rejeter', () => reject('Motif')],
    ['modifier puis accepter', () => editAndAccept()],
    ['supprimer', () => deleteClassifiedAdAction(AD_ID)],
  ])('%s : module inactif, introuvable avant tout appel', async (_l, run) => {
    vi.mocked(requireEnabledModuleDal).mockRejectedValue(
      new Error('NEXT_NOT_FOUND')
    )

    await expect(run()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(requireEnabledModuleDal).toHaveBeenCalledWith('annonces')
    expect(requireActionAuth).not.toHaveBeenCalled()
    expect(acceptClassifiedAdService).not.toHaveBeenCalled()
    expect(rejectClassifiedAdService).not.toHaveBeenCalled()
    expect(editAndAcceptClassifiedAdService).not.toHaveBeenCalled()
    expect(deleteClassifiedAdService).not.toHaveBeenCalled()
  })
})

describe('acceptClassifiedAdAction', () => {
  it('succès : revalide les pages membre et bureau, puis renvoie sur la file (E3)', async () => {
    await expect(acceptClassifiedAdAction(AD_ID)).rejects.toThrow(
      `NEXT_REDIRECT:/bureau/annonces?decision=acceptee&annonce=${AD_ID}`
    )
    expect(acceptClassifiedAdService).toHaveBeenCalledWith(TENANT_ID, AD_ID)
    expect(revalidatePath).toHaveBeenCalledWith('/dashboard/annonces')
    expect(revalidatePath).toHaveBeenCalledWith('/bureau/annonces', 'layout')
  })

  it('déjà décidée : renvoie sur la file avec l’erreur E3', async () => {
    vi.mocked(acceptClassifiedAdService).mockResolvedValue({
      status: 'already_decided',
    })

    await expect(acceptClassifiedAdAction(AD_ID)).rejects.toThrow(
      'NEXT_REDIRECT:/bureau/annonces?decision=deja-traitee'
    )
  })

  it('refus : rendu traduit, sans revalidation', async () => {
    vi.mocked(acceptClassifiedAdService).mockRejectedValue(
      new AuthorizationError('Refus')
    )

    await expect(acceptClassifiedAdAction(AD_ID)).resolves.toEqual({
      status: 'error',
      message: 'BureauClassifiedAdsPage.errors.forbidden',
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})

describe('rejectClassifiedAdAction', () => {
  it('succès : écrit le motif et renvoie sur la file', async () => {
    await expect(reject('  Merci de préciser le lieu. ')).rejects.toThrow(
      `NEXT_REDIRECT:/bureau/annonces?decision=rejetee&annonce=${AD_ID}`
    )
    expect(rejectClassifiedAdService).toHaveBeenCalledWith({
      organizationId: TENANT_ID,
      adId: AD_ID,
      reason: '  Merci de préciser le lieu. ',
    })
  })

  it('motif vide : refusé, rien n’est envoyé au service', async () => {
    await expect(reject('   ')).resolves.toEqual({
      status: 'invalid',
      message: 'BureauClassifiedAdsPage.rejectDialog.required',
    })
    expect(rejectClassifiedAdService).not.toHaveBeenCalled()
  })

  it('déjà décidée : renvoie sur la file avec l’erreur E3', async () => {
    vi.mocked(rejectClassifiedAdService).mockResolvedValue({
      status: 'already_decided',
    })

    await expect(reject('Motif')).rejects.toThrow(
      'NEXT_REDIRECT:/bureau/annonces?decision=deja-traitee'
    )
  })

  it('échec : rendu traduit, le dialog reste ouvert', async () => {
    vi.mocked(rejectClassifiedAdService).mockRejectedValue(new Error('boom'))

    await expect(reject('Motif')).resolves.toEqual({
      status: 'error',
      message: 'BureauClassifiedAdsPage.errors.failed',
    })
  })
})

describe('editAndAcceptClassifiedAdAction', () => {
  it('succès : publie le contenu modifié et renvoie sur la file', async () => {
    await expect(editAndAccept()).rejects.toThrow(
      `NEXT_REDIRECT:/bureau/annonces?decision=acceptee&annonce=${AD_ID}`
    )
    expect(getClassifiedAdCategoriesForBoardDal).toHaveBeenCalledWith(TENANT_ID)
    expect(editAndAcceptClassifiedAdService).toHaveBeenCalledWith({
      organizationId: TENANT_ID,
      adId: AD_ID,
      categoryId: CATEGORY_ID,
      title: 'Remorque à prêter',
      body: 'Remorque bâchée.',
      contactPhone: '06 00 00 00 02',
      contactEmail: '',
    })
  })

  it('erreurs de saisie : mêmes règles que le membre, rien n’est envoyé', async () => {
    const state = await editAndAccept({contactPhone: '', title: ''})

    expect(state.status).toBe('invalid')
    expect(editAndAcceptClassifiedAdService).not.toHaveBeenCalled()
  })

  it('catégorie supprimée entre-temps : erreur sur le champ', async () => {
    vi.mocked(editAndAcceptClassifiedAdService).mockRejectedValue(
      new ValidationError('Catégorie')
    )

    await expect(editAndAccept()).resolves.toEqual({
      status: 'invalid',
      errors: [
        {
          field: 'categoryId',
          message: 'ClassifiedAdFormPage.validation.categoryRequired',
        },
      ],
    })
  })

  it('déjà décidée : renvoie sur la file avec l’erreur E3', async () => {
    vi.mocked(editAndAcceptClassifiedAdService).mockResolvedValue({
      status: 'already_decided',
    })

    await expect(editAndAccept()).rejects.toThrow(
      'NEXT_REDIRECT:/bureau/annonces?decision=deja-traitee'
    )
  })
})

describe('deleteClassifiedAdAction (critère 3)', () => {
  it('succès : supprimée, pages revalidées', async () => {
    await expect(deleteClassifiedAdAction(AD_ID)).resolves.toEqual({
      status: 'deleted',
    })
    expect(deleteClassifiedAdService).toHaveBeenCalledWith(TENANT_ID, AD_ID)
    expect(revalidatePath).toHaveBeenCalledWith('/dashboard/annonces')
  })

  it('déjà supprimée : l’erreur E3 est rendue', async () => {
    vi.mocked(deleteClassifiedAdService).mockResolvedValue({
      status: 'already_decided',
    })

    await expect(deleteClassifiedAdAction(AD_ID)).resolves.toEqual({
      status: 'error',
      message: 'BureauClassifiedAdsPage.decision.alreadyDecided',
    })
  })

  it('refus : rendu traduit', async () => {
    vi.mocked(deleteClassifiedAdService).mockRejectedValue(
      new AuthorizationError('Refus')
    )

    await expect(deleteClassifiedAdAction(AD_ID)).resolves.toEqual({
      status: 'error',
      message: 'BureauClassifiedAdsPage.errors.forbidden',
    })
  })
})
