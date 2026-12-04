import {ReactElement} from 'react'
import {beforeEach, describe, expect, it, vi} from 'vitest'

import {render, screen} from '@/__tests__/customRender'

vi.mock('server-only', () => ({}))
vi.mock('next/navigation', () => ({
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
  redirect: vi.fn(),
  forbidden: vi.fn(),
  useRouter: () => ({push: vi.fn(), refresh: vi.fn()}),
}))
vi.mock('next-intl/server', async () => {
  const messages = (await import('../../../../../../../messages/fr.json'))
    .default

  return {
    getTranslations: async (namespace: string) => (key: string) =>
      [...namespace.split('.'), ...key.split('.')].reduce<unknown>(
        (node, part) => (node as Record<string, unknown>)?.[part],
        messages
      ) as string,
  }
})
vi.mock('@/services/authentication/auth-service', () => ({
  getAuthUser: vi.fn(async () => ({
    id: '3f5a0a5e-0000-4000-8000-000000000001',
    name: 'Lucie Moreau',
    email: 'lucie.moreau@exemple.fr',
    role: 'user',
    visibility: 'private',
  })),
  getSessionAuth: vi.fn(),
}))
vi.mock('@/app/dal/tenant-dal', () => ({requireEnabledModuleDal: vi.fn()}))
vi.mock('@/app/dal/classified-ad-dal', () => ({
  getMyClassifiedAdCategoriesDal: vi.fn(),
}))
vi.mock('../actions', () => ({submitMyClassifiedAdAction: vi.fn()}))

import {getMyClassifiedAdCategoriesDal} from '@/app/dal/classified-ad-dal'
import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'

import NewClassifiedAdPage from './page'

const renderPage = async () => {
  const outer = (await NewClassifiedAdPage({})) as ReactElement
  const type = outer.type as (props: unknown) => Promise<ReactElement>
  render(await type(outer.props))
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireEnabledModuleDal).mockResolvedValue({id: 't1'} as never)
  vi.mocked(getMyClassifiedAdCategoriesDal).mockResolvedValue([
    {id: '44444444-4444-4444-8444-444444444444', name: 'Prêt de matériel'},
  ])
})

describe('/dashboard/annonces/nouvelle — écran D', () => {
  it('module inactif : introuvable, avant toute lecture (critère 4)', async () => {
    vi.mocked(requireEnabledModuleDal).mockRejectedValue(
      new Error('NEXT_NOT_FOUND')
    )

    await expect(renderPage()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(requireEnabledModuleDal).toHaveBeenCalledWith('annonces')
    expect(getMyClassifiedAdCategoriesDal).not.toHaveBeenCalled()
  })

  it('compte sans fiche : introuvable', async () => {
    vi.mocked(getMyClassifiedAdCategoriesDal).mockResolvedValue(undefined)

    await expect(renderPage()).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('D1 : retour aux annonces, titre et formulaire', async () => {
    await renderPage()

    expect(
      screen.getByRole('link', {name: 'Revenir aux annonces'})
    ).toHaveAttribute('href', '/dashboard/annonces')
    expect(
      screen.getByRole('heading', {level: 1, name: 'Publier une annonce'})
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', {name: 'Envoyer l’annonce au bureau'})
    ).toBeInTheDocument()
  })

  it('D5 : aucune catégorie ouverte, pas de formulaire, une phrase et un retour', async () => {
    vi.mocked(getMyClassifiedAdCategoriesDal).mockResolvedValue([])

    await renderPage()

    expect(
      screen.getByText(/Le bureau n’a ouvert aucune catégorie d’annonces/)
    ).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
  })
})
