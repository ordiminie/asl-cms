import {ReactElement} from 'react'
import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next-intl/server', async () => {
  const actual =
    await vi.importActual<typeof import('next-intl/server')>('next-intl/server')

  return {...actual, setRequestLocale: vi.fn()}
})
vi.mock('@/app/dal/tenant-dal', () => ({requireEnabledModuleDal: vi.fn()}))
vi.mock('@/app/dal/voirie-dal', () => ({
  canManageCurrentVoirieDal: vi.fn(),
  listVoirieStatusesDal: vi.fn(),
}))
vi.mock('../actions', () => ({createVoirieItemAction: vi.fn()}))

import {render, screen} from '@/__tests__/customRender'
import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import {
  canManageCurrentVoirieDal,
  listVoirieStatusesDal,
} from '@/app/dal/voirie-dal'

import NewVoirieItemPage from './page'

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const TENANT_ID = '11111111-1111-4111-8111-111111111111'

const renderPage = async () => {
  const element = (await NewVoirieItemPage({
    params: Promise.resolve({locale: 'fr'}),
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
})

describe('/bureau/voirie/nouveau — écran E1 (s34)', () => {
  it('fil d Ariane, titre, phrase « fin de sa liste », formulaire vierge', async () => {
    await renderPage()

    expect(screen.getByRole('link', {name: 'Voirie'})).toHaveAttribute(
      'href',
      '/bureau/voirie'
    )
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Ajouter un chemin ou un portail',
      })
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        'Il est visible sur /voirie dès son enregistrement, à la fin de sa liste.'
      )
    ).toBeInTheDocument()
    expect(listVoirieStatusesDal).toHaveBeenCalledWith(TENANT_ID)
    expect(
      screen.getByRole('button', {name: 'Ajouter à la liste'})
    ).toBeInTheDocument()
  })

  it('refus s59 : sans le droit, aucune lecture', async () => {
    vi.mocked(canManageCurrentVoirieDal).mockResolvedValue(false)

    await renderPage()

    expect(listVoirieStatusesDal).not.toHaveBeenCalled()
  })

  it('module inactif : introuvable avant toute lecture', async () => {
    vi.mocked(requireEnabledModuleDal).mockRejectedValue(
      new Error('NEXT_NOT_FOUND')
    )

    await expect(renderPage()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(requireEnabledModuleDal).toHaveBeenCalledWith('voirie')
    expect(listVoirieStatusesDal).not.toHaveBeenCalled()
  })
})
