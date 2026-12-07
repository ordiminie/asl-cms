import {ReactElement} from 'react'
import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/navigation', () => ({
  redirect: vi.fn((target: string) => {
    throw Object.assign(new Error(`NEXT_REDIRECT ${target}`), {
      digest: 'NEXT_REDIRECT',
    })
  }),
}))
vi.mock('next-intl/server', async () => {
  const actual =
    await vi.importActual<typeof import('next-intl/server')>('next-intl/server')

  return {...actual, setRequestLocale: vi.fn()}
})
vi.mock('@/app/dal/tenant-dal', () => ({requireEnabledModuleDal: vi.fn()}))
vi.mock('@/app/dal/voirie-dal', () => ({
  canManageCurrentVoirieDal: vi.fn(),
  getVoirieForBureauDal: vi.fn(),
  getVoirieItemForBureauDal: vi.fn(),
  listVoirieStatusesDal: vi.fn(),
}))
vi.mock('../actions', () => ({
  deleteVoirieItemAction: vi.fn(),
  updateVoirieItemAction: vi.fn(),
}))

import {redirect} from 'next/navigation'

import {render, screen} from '@/__tests__/customRender'
import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import {
  canManageCurrentVoirieDal,
  getVoirieForBureauDal,
  getVoirieItemForBureauDal,
  listVoirieStatusesDal,
} from '@/app/dal/voirie-dal'
import type {BureauVoirieItemDTO} from '@/services/types/domain/voirie-types'

import EditVoirieItemPage from './page'

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const TENANT_ID = '11111111-1111-4111-8111-111111111111'
const ITEM_ID = '22222222-2222-4222-8222-222222222222'

const item = (
  id: string,
  rank: number,
  name: string,
  overrides: Partial<BureauVoirieItemDTO> = {}
): BureauVoirieItemDTO => ({
  id,
  kind: 'path',
  rank,
  name,
  statusId: 's1',
  statusName: 'Bon état',
  message: null,
  ...overrides,
})

const TARGET = item(ITEM_ID, 1, 'Chemin du Moulin-Bas', {
  message: 'Reprise de l enrobé.',
})

const renderPage = async () => {
  const element = (await EditVoirieItemPage({
    params: Promise.resolve({locale: 'fr', id: ITEM_ID}),
  })) as ReactElement<{children: ReactElement}>
  const section = element.props.children
  const type = section.type as (props: unknown) => Promise<ReactElement>

  render(await type(section.props))
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireEnabledModuleDal).mockResolvedValue({id: TENANT_ID} as never)
  vi.mocked(canManageCurrentVoirieDal).mockResolvedValue(true)
  vi.mocked(listVoirieStatusesDal).mockResolvedValue([
    {id: 's1', name: 'Bon état'},
  ])
  vi.mocked(getVoirieItemForBureauDal).mockResolvedValue(TARGET)
  vi.mocked(getVoirieForBureauDal).mockResolvedValue({
    plan: null,
    paths: [item('p0', 0, 'Allée'), TARGET, item('p2', 2, 'Impasse')],
    gates: [],
  })
})

describe('/bureau/voirie/[id] — écran E3 (s34)', () => {
  it('titre, position dans la liste, formulaire pré-rempli et suppression séparée', async () => {
    await renderPage()

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Modifier « Chemin du Moulin-Bas »',
      })
    ).toBeInTheDocument()
    expect(
      screen.getByText(/En ligne sur \/voirie, chemin 2 sur 3\./)
    ).toBeInTheDocument()
    expect(screen.getByRole('textbox', {name: /Nom/})).toHaveValue(
      'Chemin du Moulin-Bas'
    )
    expect(
      screen.getByRole('button', {name: 'Supprimer « Chemin du Moulin-Bas »'})
    ).toBeInTheDocument()
    expect(getVoirieItemForBureauDal).toHaveBeenCalledWith(TENANT_ID, ITEM_ID)
  })

  it('un élément introuvable renvoie à la liste, qui le dit', async () => {
    vi.mocked(getVoirieItemForBureauDal).mockResolvedValue(undefined)

    await expect(renderPage()).rejects.toThrow('NEXT_REDIRECT')
    expect(redirect).toHaveBeenCalledWith('/bureau/voirie?statut=introuvable')
  })

  it('module inactif : introuvable avant toute lecture', async () => {
    vi.mocked(requireEnabledModuleDal).mockRejectedValue(
      new Error('NEXT_NOT_FOUND')
    )

    await expect(renderPage()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(getVoirieItemForBureauDal).not.toHaveBeenCalled()
  })
})
