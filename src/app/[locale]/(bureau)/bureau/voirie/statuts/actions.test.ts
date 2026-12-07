import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({revalidatePath: vi.fn(), updateTag: vi.fn()}))
vi.mock('next-intl/server', () => ({
  getTranslations: vi.fn(() =>
    Promise.resolve(
      (key: string, values?: Record<string, unknown>) =>
        `BureauVoirieStatusesPage.${key}${values ? JSON.stringify(values) : ''}`
    )
  ),
}))
vi.mock('@/app/dal/tenant-dal', () => ({requireEnabledModuleDal: vi.fn()}))
vi.mock('@/app/dal/user-dal', () => ({requireActionAuth: vi.fn()}))
vi.mock('@/services/facades/association-category-service-facade', () => ({
  createAssociationCategoryService: vi.fn(),
  deleteAssociationCategoryService: vi.fn(),
  updateAssociationCategoryService: vi.fn(),
}))

import {revalidatePath, updateTag} from 'next/cache'

import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import {requireActionAuth} from '@/app/dal/user-dal'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {
  CategoryInUseError,
  CategoryLimitReachedError,
} from '@/services/errors/category-errors'
import {
  createAssociationCategoryService,
  deleteAssociationCategoryService,
  updateAssociationCategoryService,
} from '@/services/facades/association-category-service-facade'

import {
  createVoirieStatusAction,
  deleteVoirieStatusAction,
  updateVoirieStatusAction,
} from './actions'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'
const STATUS_ID = '33333333-3333-4333-8333-333333333333'
const VOIRIE_TAG = `voirie:${TENANT_ID}`

const statusForm = (values: Record<string, string>) => {
  const formData = new FormData()
  for (const [key, value] of Object.entries(values)) formData.set(key, value)
  return formData
}

const saved = {
  id: STATUS_ID,
  organizationId: TENANT_ID,
  domain: 'voirie_status' as const,
  name: 'Bon état',
  routingEmail: null,
  createdAt: new Date(),
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireEnabledModuleDal).mockResolvedValue({id: TENANT_ID} as never)
  vi.mocked(requireActionAuth).mockResolvedValue({id: 'u1'} as never)
  vi.mocked(createAssociationCategoryService).mockResolvedValue(saved)
  vi.mocked(updateAssociationCategoryService).mockResolvedValue(saved)
  vi.mocked(deleteAssociationCategoryService).mockResolvedValue()
})

describe('statuts de la voirie — garde du module (ADR 010)', () => {
  it.each([
    [
      'créer',
      () => createVoirieStatusAction(undefined, statusForm({name: 'Bon état'})),
    ],
    [
      'modifier',
      () =>
        updateVoirieStatusAction(
          undefined,
          statusForm({name: 'Bon état', categoryId: STATUS_ID})
        ),
    ],
    ['supprimer', () => deleteVoirieStatusAction(STATUS_ID)],
  ])('%s : module inactif, introuvable avant tout service', async (_l, run) => {
    vi.mocked(requireEnabledModuleDal).mockRejectedValue(
      new Error('NEXT_NOT_FOUND')
    )

    await expect(run()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(requireEnabledModuleDal).toHaveBeenCalledWith('voirie')
    expect(createAssociationCategoryService).not.toHaveBeenCalled()
    expect(updateAssociationCategoryService).not.toHaveBeenCalled()
    expect(deleteAssociationCategoryService).not.toHaveBeenCalled()
  })
})

describe('statuts de la voirie — écriture (s34, écran F)', () => {
  it('crée un statut du domaine voirie_status, sans adresse, puis invalide la page publique', async () => {
    const result = await createVoirieStatusAction(
      undefined,
      statusForm({name: 'Bon état', routingEmail: 'x@y.z'})
    )

    expect(createAssociationCategoryService).toHaveBeenCalledWith({
      organizationId: TENANT_ID,
      domain: 'voirie_status',
      name: 'Bon état',
      routingEmail: '',
    })
    expect(result).toEqual({status: 'saved', name: 'Bon état'})
    expect(updateTag).toHaveBeenCalledWith(VOIRIE_TAG)
    expect(revalidatePath).toHaveBeenCalledWith('/bureau/voirie/statuts')
  })

  it('renomme un statut et invalide la page publique', async () => {
    await updateVoirieStatusAction(
      undefined,
      statusForm({name: 'Très bon état', categoryId: STATUS_ID})
    )

    expect(updateAssociationCategoryService).toHaveBeenCalledWith(
      expect.objectContaining({
        domain: 'voirie_status',
        categoryId: STATUS_ID,
        name: 'Très bon état',
      })
    )
    expect(updateTag).toHaveBeenCalledWith(VOIRIE_TAG)
  })

  it('refuse le 11ᵉ statut comme un résultat', async () => {
    vi.mocked(createAssociationCategoryService).mockRejectedValue(
      new CategoryLimitReachedError(10)
    )

    expect(
      await createVoirieStatusAction(undefined, statusForm({name: 'Onze'}))
    ).toEqual({status: 'limit_reached', max: 10})
    expect(updateTag).not.toHaveBeenCalled()
  })

  it('supprime un statut libre et invalide la page publique', async () => {
    expect(await deleteVoirieStatusAction(STATUS_ID)).toEqual({
      status: 'deleted',
    })
    expect(deleteAssociationCategoryService).toHaveBeenCalledWith({
      organizationId: TENANT_ID,
      domain: 'voirie_status',
      categoryId: STATUS_ID,
    })
    expect(updateTag).toHaveBeenCalledWith(VOIRIE_TAG)
  })

  it('A2 : un statut encore porté est refusé avec un message qui dit combien', async () => {
    vi.mocked(deleteAssociationCategoryService).mockRejectedValue(
      new CategoryInUseError(3)
    )

    expect(await deleteVoirieStatusAction(STATUS_ID)).toEqual({
      status: 'error',
      message: 'BureauVoirieStatusesPage.errors.inUse{"count":3}',
    })
    expect(updateTag).not.toHaveBeenCalled()
  })

  it('rend un refus d autorisation comme un résultat', async () => {
    vi.mocked(deleteAssociationCategoryService).mockRejectedValue(
      new AuthorizationError()
    )

    expect(await deleteVoirieStatusAction(STATUS_ID)).toEqual({
      status: 'error',
      message: 'BureauVoirieStatusesPage.errors.forbidden',
    })
  })
})
