import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({revalidatePath: vi.fn()}))
vi.mock('next-intl/server', () => ({
  getTranslations: vi.fn(() =>
    Promise.resolve((key: string) => `BureauClassifiedAdCategoriesPage.${key}`)
  ),
}))
vi.mock('@/app/dal/tenant-dal', () => ({requireEnabledModuleDal: vi.fn()}))
vi.mock('@/app/dal/user-dal', () => ({requireActionAuth: vi.fn()}))
vi.mock('@/services/facades/association-category-service-facade', () => ({
  createAssociationCategoryService: vi.fn(),
  deleteAssociationCategoryService: vi.fn(),
  updateAssociationCategoryService: vi.fn(),
}))

import {revalidatePath} from 'next/cache'

import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import {requireActionAuth} from '@/app/dal/user-dal'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {CategoryLimitReachedError} from '@/services/errors/category-errors'
import {
  createAssociationCategoryService,
  deleteAssociationCategoryService,
  updateAssociationCategoryService,
} from '@/services/facades/association-category-service-facade'

import {
  createClassifiedAdCategoryAction,
  deleteClassifiedAdCategoryAction,
  updateClassifiedAdCategoryAction,
} from './actions'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'
const CATEGORY_ID = '33333333-3333-4333-8333-333333333333'

const categoryForm = (values: Record<string, string>) => {
  const formData = new FormData()
  for (const [key, value] of Object.entries(values)) formData.set(key, value)
  return formData
}

const savedCategory = {
  id: CATEGORY_ID,
  organizationId: TENANT_ID,
  domain: 'classified_ad' as const,
  name: 'Services',
  routingEmail: null,
  createdAt: new Date(),
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireEnabledModuleDal).mockResolvedValue({id: TENANT_ID} as never)
  vi.mocked(requireActionAuth).mockResolvedValue({id: 'u1'} as never)
  vi.mocked(createAssociationCategoryService).mockResolvedValue(savedCategory)
  vi.mocked(updateAssociationCategoryService).mockResolvedValue(savedCategory)
  vi.mocked(deleteAssociationCategoryService).mockResolvedValue()
})

describe('catégories des annonces — garde du module (ADR 081)', () => {
  it.each([
    [
      'créer',
      () =>
        createClassifiedAdCategoryAction(
          undefined,
          categoryForm({name: 'Services'})
        ),
    ],
    [
      'modifier',
      () =>
        updateClassifiedAdCategoryAction(
          undefined,
          categoryForm({name: 'Services', categoryId: CATEGORY_ID})
        ),
    ],
    ['supprimer', () => deleteClassifiedAdCategoryAction(CATEGORY_ID)],
  ])(
    '%s : module inactif, introuvable avant toute session',
    async (_l, run) => {
      vi.mocked(requireEnabledModuleDal).mockRejectedValue(
        new Error('NEXT_NOT_FOUND')
      )

      await expect(run()).rejects.toThrow('NEXT_NOT_FOUND')
      expect(requireEnabledModuleDal).toHaveBeenCalledWith('annonces')
      expect(requireActionAuth).not.toHaveBeenCalled()
    }
  )
})

describe('createClassifiedAdCategoryAction (critère 2)', () => {
  it('crée la catégorie dans le domaine classified_ad, sans adresse de routage', async () => {
    const result = await createClassifiedAdCategoryAction(
      undefined,
      categoryForm({name: 'Services', routingEmail: 'glisse@x.test'})
    )

    expect(result).toEqual({status: 'saved', name: 'Services'})
    expect(createAssociationCategoryService).toHaveBeenCalledWith({
      organizationId: TENANT_ID,
      domain: 'classified_ad',
      name: 'Services',
      routingEmail: '',
    })
    expect(revalidatePath).toHaveBeenCalled()
  })

  it('refuse la 11ᵉ catégorie', async () => {
    vi.mocked(createAssociationCategoryService).mockRejectedValue(
      new CategoryLimitReachedError(10)
    )

    await expect(
      createClassifiedAdCategoryAction(
        undefined,
        categoryForm({name: 'Onzième'})
      )
    ).resolves.toEqual({status: 'limit_reached', max: 10})
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('rend un refus traduit sans annonce.manage', async () => {
    vi.mocked(createAssociationCategoryService).mockRejectedValue(
      new AuthorizationError()
    )

    await expect(
      createClassifiedAdCategoryAction(
        undefined,
        categoryForm({name: 'Services'})
      )
    ).resolves.toEqual({
      status: 'error',
      message: 'BureauClassifiedAdCategoriesPage.errors.forbidden',
    })
  })
})

describe('update / delete — domaine classified_ad', () => {
  it('modifie la catégorie du domaine', async () => {
    await updateClassifiedAdCategoryAction(
      undefined,
      categoryForm({name: 'Services', categoryId: CATEGORY_ID})
    )

    expect(updateAssociationCategoryService).toHaveBeenCalledWith({
      organizationId: TENANT_ID,
      domain: 'classified_ad',
      categoryId: CATEGORY_ID,
      name: 'Services',
      routingEmail: '',
    })
  })

  it('supprime la catégorie du domaine', async () => {
    await expect(
      deleteClassifiedAdCategoryAction(CATEGORY_ID)
    ).resolves.toEqual({status: 'deleted'})
    expect(deleteAssociationCategoryService).toHaveBeenCalledWith({
      organizationId: TENANT_ID,
      domain: 'classified_ad',
      categoryId: CATEGORY_ID,
    })
  })
})
