import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({updateTag: vi.fn()}))
vi.mock('next/navigation', () => ({
  redirect: vi.fn(() => {
    throw Object.assign(new Error('NEXT_REDIRECT'), {digest: 'NEXT_REDIRECT'})
  }),
}))
vi.mock('next-intl/server', () => ({
  getTranslations: vi.fn(() =>
    Promise.resolve(
      (key: string, values?: Record<string, string>) =>
        `${key}${values ? JSON.stringify(values) : ''}`
    )
  ),
}))
vi.mock('@/app/dal/tenant-dal', () => ({requireEnabledModuleDal: vi.fn()}))
vi.mock('@/app/dal/user-dal', () => ({requireActionAuth: vi.fn()}))
vi.mock('@/app/dal/voirie-dal', () => ({
  voirieTag: (id: string) => `voirie:${id}`,
  listVoirieStatusesDal: vi.fn(),
}))
vi.mock('@/services/facades/voirie-service-facade', () => ({
  createVoirieItemService: vi.fn(),
  deleteVoirieItemService: vi.fn(),
  reorderVoirieItemsService: vi.fn(),
  replaceVoiriePlanService: vi.fn(),
  updateVoirieItemService: vi.fn(),
}))

import {updateTag} from 'next/cache'
import {redirect} from 'next/navigation'

import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import {requireActionAuth} from '@/app/dal/user-dal'
import {listVoirieStatusesDal} from '@/app/dal/voirie-dal'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {NotFoundError} from '@/services/errors/not-found-error'
import {ValidationError} from '@/services/errors/validation-error'
import {
  createVoirieItemService,
  deleteVoirieItemService,
  reorderVoirieItemsService,
  replaceVoiriePlanService,
  updateVoirieItemService,
} from '@/services/facades/voirie-service-facade'

import {
  createVoirieItemAction,
  deleteVoirieItemAction,
  reorderVoirieItemsAction,
  replaceVoiriePlanAction,
  updateVoirieItemAction,
} from './actions'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'
const VOIRIE_TAG = `voirie:${TENANT_ID}`
const PATH_1 = '33333333-3333-4333-8333-333333333331'
const PATH_2 = '33333333-3333-4333-8333-333333333332'
const NOW = new Date('2026-12-07T10:00:00Z')

const STATUS_ID = '44444444-4444-4444-8444-444444444444'

const savedItem = {
  id: PATH_2,
  kind: 'path' as const,
  name: 'Impasse des Fougères',
  statusId: STATUS_ID,
  statusName: 'Bon état',
  message: null,
  rank: 2,
}

const itemForm = (values: Record<string, string> = {}) => {
  const formData = new FormData()
  const entries = {
    kind: 'path',
    name: 'Impasse des Fougères',
    statusId: STATUS_ID,
    message: '',
    ...values,
  }
  for (const [key, value] of Object.entries(entries)) {
    formData.set(key, value)
  }
  return formData
}

const redirectTarget = () => vi.mocked(redirect).mock.calls[0]?.[0]

const planForm = (file = new File([new Uint8Array([1])], 'plan.png')) => {
  const formData = new FormData()
  formData.append('file', file)
  return formData
}

const plan = {
  url: '/api/files/k.png',
  format: 'png' as const,
  byteSize: 2_100_000,
  uploadedAt: NOW,
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireEnabledModuleDal).mockResolvedValue({id: TENANT_ID} as never)
  vi.mocked(requireActionAuth).mockResolvedValue({id: 'user'} as never)
  vi.mocked(reorderVoirieItemsService).mockResolvedValue(undefined)
  vi.mocked(replaceVoiriePlanService).mockResolvedValue({
    status: 'replaced',
    plan,
  })
  vi.mocked(listVoirieStatusesDal).mockResolvedValue([
    {id: STATUS_ID, name: 'Bon état'},
  ])
  vi.mocked(createVoirieItemService).mockResolvedValue(savedItem)
  vi.mocked(updateVoirieItemService).mockResolvedValue(savedItem)
  vi.mocked(deleteVoirieItemService).mockResolvedValue(undefined)
})

describe('reorderVoirieItemsAction (s34)', () => {
  it('écrit l ordre d une liste puis invalide la page publique', async () => {
    const result = await reorderVoirieItemsAction('path', [PATH_2, PATH_1])

    expect(requireEnabledModuleDal).toHaveBeenCalledWith('voirie')
    expect(requireActionAuth).toHaveBeenCalled()
    expect(reorderVoirieItemsService).toHaveBeenCalledWith({
      organizationId: TENANT_ID,
      kind: 'path',
      orderedIds: [PATH_2, PATH_1],
    })
    expect(updateTag).toHaveBeenCalledWith(VOIRIE_TAG)
    expect(result).toEqual({status: 'ok'})
  })

  it('rend un ordre refusé comme un résultat, sans invalider', async () => {
    vi.mocked(reorderVoirieItemsService).mockRejectedValue(
      new ValidationError('ordre')
    )

    const result = await reorderVoirieItemsAction('path', [PATH_1])

    expect(result).toEqual({status: 'error', message: 'reorderFailed'})
    expect(updateTag).not.toHaveBeenCalled()
  })

  it('rend un refus d autorisation comme un résultat', async () => {
    vi.mocked(reorderVoirieItemsService).mockRejectedValue(
      new AuthorizationError()
    )

    expect(await reorderVoirieItemsAction('gate', [PATH_1])).toEqual({
      status: 'error',
      message: 'forbidden',
    })
  })

  it('module inactif : introuvable avant tout service', async () => {
    vi.mocked(requireEnabledModuleDal).mockRejectedValue(
      new Error('NEXT_NOT_FOUND')
    )

    await expect(reorderVoirieItemsAction('path', [PATH_1])).rejects.toThrow(
      'NEXT_NOT_FOUND'
    )
    expect(requireActionAuth).not.toHaveBeenCalled()
    expect(reorderVoirieItemsService).not.toHaveBeenCalled()
  })
})

describe('replaceVoiriePlanAction (s34, critère 3)', () => {
  it('remplace le plan puis invalide la page publique', async () => {
    const file = new File([new Uint8Array([1])], 'plan.png')

    const result = await replaceVoiriePlanAction(planForm(file))

    expect(replaceVoiriePlanService).toHaveBeenCalledWith(TENANT_ID, file)
    expect(updateTag).toHaveBeenCalledWith(VOIRIE_TAG)
    expect(result).toEqual({status: 'replaced', plan})
  })

  it('rend un plan trop lourd comme un résultat qui dit son poids et la limite', async () => {
    vi.mocked(replaceVoiriePlanService).mockResolvedValue({
      status: 'rejected',
      reason: 'size',
      byteSize: 7_549_747,
      maxBytes: 5_242_880,
    })

    const result = await replaceVoiriePlanAction(planForm())

    expect(result).toEqual({
      status: 'error',
      message: 'tooLarge{"size":"7,2 Mo","limit":"5 Mo"}',
    })
    expect(updateTag).not.toHaveBeenCalled()
  })

  it('rend un format refusé comme un résultat', async () => {
    vi.mocked(replaceVoiriePlanService).mockResolvedValue({
      status: 'rejected',
      reason: 'format',
    })

    expect(await replaceVoiriePlanAction(planForm())).toEqual({
      status: 'error',
      message: 'format',
    })
  })

  it('refuse une soumission sans fichier, sans appeler le service', async () => {
    const result = await replaceVoiriePlanAction(new FormData())

    expect(result).toEqual({status: 'error', message: 'missingFile'})
    expect(replaceVoiriePlanService).not.toHaveBeenCalled()
  })

  it('rend une panne comme un résultat', async () => {
    vi.mocked(replaceVoiriePlanService).mockRejectedValue(new Error('disk'))

    expect(await replaceVoiriePlanAction(planForm())).toEqual({
      status: 'error',
      message: 'uploadFailed',
    })
  })

  it('module inactif : introuvable avant tout service', async () => {
    vi.mocked(requireEnabledModuleDal).mockRejectedValue(
      new Error('NEXT_NOT_FOUND')
    )

    await expect(replaceVoiriePlanAction(planForm())).rejects.toThrow(
      'NEXT_NOT_FOUND'
    )
    expect(replaceVoiriePlanService).not.toHaveBeenCalled()
  })
})

describe('createVoirieItemAction (s34, critère 1)', () => {
  it('crée l élément, invalide la page publique, puis renvoie à la liste avec le message', async () => {
    await expect(
      createVoirieItemAction(
        {status: 'idle'},
        itemForm({message: ' Ligne 1\nLigne 2 '})
      )
    ).rejects.toThrow('NEXT_REDIRECT')

    expect(requireEnabledModuleDal).toHaveBeenCalledWith('voirie')
    expect(createVoirieItemService).toHaveBeenCalledWith({
      organizationId: TENANT_ID,
      kind: 'path',
      name: 'Impasse des Fougères',
      statusId: STATUS_ID,
      message: ' Ligne 1\nLigne 2 ',
    })
    expect(updateTag).toHaveBeenCalledWith(VOIRIE_TAG)
    expect(redirectTarget()).toBe(`/bureau/voirie?enregistre=${PATH_2}`)
  })

  it('rend les erreurs de champ sans appeler le service', async () => {
    const result = await createVoirieItemAction(
      {status: 'idle'},
      itemForm({name: '  ', message: 'm'.repeat(523)})
    )

    expect(result.status).toBe('invalid')
    expect(
      result.status === 'invalid' && result.errors.map((error) => error.field)
    ).toEqual(['name', 'message'])
    expect(createVoirieItemService).not.toHaveBeenCalled()
    expect(updateTag).not.toHaveBeenCalled()
  })

  it('refuse un statut absent des statuts actifs', async () => {
    const result = await createVoirieItemAction(
      {status: 'idle'},
      itemForm({statusId: PATH_1})
    )

    expect(
      result.status === 'invalid' && result.errors.map((error) => error.field)
    ).toEqual(['statusId'])
    expect(createVoirieItemService).not.toHaveBeenCalled()
  })

  it('un statut supprimé entre-temps (refus du service) devient une erreur du champ', async () => {
    vi.mocked(createVoirieItemService).mockRejectedValue(
      new ValidationError('statut')
    )

    const result = await createVoirieItemAction({status: 'idle'}, itemForm())

    expect(
      result.status === 'invalid' && result.errors.map((error) => error.field)
    ).toEqual(['statusId'])
  })

  it('une panne garde la saisie', async () => {
    vi.mocked(createVoirieItemService).mockRejectedValue(new Error('db'))

    expect(await createVoirieItemAction({status: 'idle'}, itemForm())).toEqual({
      status: 'failed',
    })
  })

  it('module inactif : introuvable avant tout service', async () => {
    vi.mocked(requireEnabledModuleDal).mockRejectedValue(
      new Error('NEXT_NOT_FOUND')
    )

    await expect(
      createVoirieItemAction({status: 'idle'}, itemForm())
    ).rejects.toThrow('NEXT_NOT_FOUND')
    expect(createVoirieItemService).not.toHaveBeenCalled()
  })
})

describe('updateVoirieItemAction (s34, critère 1)', () => {
  it('modifie l élément, invalide, et renvoie à la liste avec le message', async () => {
    await expect(
      updateVoirieItemAction(
        {status: 'idle'},
        itemForm({itemId: PATH_2, kind: 'gate'})
      )
    ).rejects.toThrow('NEXT_REDIRECT')

    expect(updateVoirieItemService).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: TENANT_ID,
        itemId: PATH_2,
        kind: 'gate',
      })
    )
    expect(updateTag).toHaveBeenCalledWith(VOIRIE_TAG)
    expect(redirectTarget()).toBe(`/bureau/voirie?enregistre=${PATH_2}`)
  })

  it('un élément supprimé entre-temps renvoie à la liste qui le dit', async () => {
    vi.mocked(updateVoirieItemService).mockRejectedValue(new NotFoundError())

    await expect(
      updateVoirieItemAction({status: 'idle'}, itemForm({itemId: PATH_2}))
    ).rejects.toThrow('NEXT_REDIRECT')
    expect(redirectTarget()).toBe('/bureau/voirie?statut=introuvable')
    expect(updateTag).not.toHaveBeenCalled()
  })
})

describe('deleteVoirieItemAction (s34, E3)', () => {
  it('supprime l élément, invalide, et renvoie à la liste', async () => {
    await expect(deleteVoirieItemAction(PATH_2)).rejects.toThrow(
      'NEXT_REDIRECT'
    )

    expect(deleteVoirieItemService).toHaveBeenCalledWith({
      organizationId: TENANT_ID,
      itemId: PATH_2,
    })
    expect(updateTag).toHaveBeenCalledWith(VOIRIE_TAG)
    expect(redirectTarget()).toBe('/bureau/voirie?statut=supprime')
  })

  it('rend un échec comme un résultat, sans invalider', async () => {
    vi.mocked(deleteVoirieItemService).mockRejectedValue(new Error('db'))

    expect(await deleteVoirieItemAction(PATH_2)).toEqual({
      status: 'error',
      message: 'deleteFailed',
    })
    expect(updateTag).not.toHaveBeenCalled()
  })

  it('module inactif : introuvable avant tout service', async () => {
    vi.mocked(requireEnabledModuleDal).mockRejectedValue(
      new Error('NEXT_NOT_FOUND')
    )

    await expect(deleteVoirieItemAction(PATH_2)).rejects.toThrow(
      'NEXT_NOT_FOUND'
    )
    expect(deleteVoirieItemService).not.toHaveBeenCalled()
  })
})
