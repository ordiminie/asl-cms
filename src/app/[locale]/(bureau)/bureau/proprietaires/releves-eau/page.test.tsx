import {ReactElement} from 'react'
import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next-intl/server', async () => {
  const actual =
    await vi.importActual<typeof import('next-intl/server')>('next-intl/server')

  return {...actual, setRequestLocale: vi.fn()}
})
vi.mock('@/app/dal/tenant-dal', () => ({requireCurrentTenantDal: vi.fn()}))
vi.mock('@/app/dal/water-reading-import-dal', () => ({
  canImportCurrentWaterReadingsDal: vi.fn(),
}))
vi.mock('./actions', () => ({importWaterReadingsAction: vi.fn()}))

import {render, screen} from '@/__tests__/customRender'
import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {canImportCurrentWaterReadingsDal} from '@/app/dal/water-reading-import-dal'

import BureauWaterReadingImportPage from './page'

/** Le composant de page est asynchrone : on resout son arbre avant de rendre. */
const renderPage = async () => {
  const element = (await BureauWaterReadingImportPage({
    params: Promise.resolve({locale: 'fr'}),
  })) as ReactElement<{children: ReactElement}>
  const section = element.props.children
  const type = section.type as (props: unknown) => Promise<ReactElement>

  render(await type(section.props))
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireCurrentTenantDal).mockResolvedValue({
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Rives Vertes',
  } as never)
})

describe('/bureau/proprietaires/releves-eau (s17)', () => {
  it('le Bureau a l’écran de dépôt', async () => {
    vi.mocked(canImportCurrentWaterReadingsDal).mockResolvedValue(true)

    await renderPage()

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Importer les relevés d’eau',
      })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', {name: 'Importer les relevés'})
    ).toBeDisabled()
  })

  it('1f : un rôle retiré par l’association reçoit le refus, sans formulaire', async () => {
    vi.mocked(canImportCurrentWaterReadingsDal).mockResolvedValue(false)

    await renderPage()

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Cette page ne vous est pas accessible',
      })
    ).toBeInTheDocument()
    expect(
      screen.getByText(/L’import des relevés d’eau est réservé aux rôles/)
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', {name: 'Revenir aux propriétaires'})
    ).toHaveAttribute('href', '/bureau/proprietaires')
    expect(
      screen.queryByRole('button', {name: 'Importer les relevés'})
    ).toBeNull()
  })
})
