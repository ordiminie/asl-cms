import {ReactElement} from 'react'
import {beforeEach, describe, expect, it, vi} from 'vitest'

import {render, screen} from '@/__tests__/customRender'
import type {MyClassifiedAdDTO} from '@/services/types/domain/classified-ad-types'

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
  const messages = (await import('../../../../../../../../messages/fr.json'))
    .default
  const lookup = (path: string[]) =>
    path.reduce<unknown>(
      (node, part) => (node as Record<string, unknown>)?.[part],
      messages
    ) as string

  return {
    getTranslations: async (namespace: string) => {
      const t = (key: string, values: Record<string, string> = {}) =>
        Object.entries(values).reduce(
          (text, [name, value]) => text.replace(`{${name}}`, value),
          lookup([...namespace.split('.'), ...key.split('.')])
        )
      return t
    },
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
  getMyRejectedClassifiedAdDal: vi.fn(),
}))
vi.mock('../../actions', () => ({
  deleteMyClassifiedAdAction: vi.fn(),
  resubmitMyClassifiedAdAction: {bind: vi.fn(() => vi.fn())},
}))

import {
  getMyClassifiedAdCategoriesDal,
  getMyRejectedClassifiedAdDal,
} from '@/app/dal/classified-ad-dal'
import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'

import CorrectClassifiedAdPage from './page'

const AD_ID = '22222222-2222-4222-8222-222222222222'
const CATEGORY_ID = '44444444-4444-4444-8444-444444444444'

const rejected = (
  overrides: Partial<MyClassifiedAdDTO> = {}
): MyClassifiedAdDTO => ({
  id: AD_ID,
  categoryId: CATEGORY_ID,
  categoryName: 'Services',
  categoryDeleted: false,
  title: 'Garde de chats pendant les vacances',
  body: 'Matin et soir.',
  contactPhone: null,
  contactEmail: 'lucie.moreau@exemple.fr',
  status: 'rejected',
  rejectionReason: 'Merci de retirer le tarif horaire.',
  rejectedAt: new Date('2026-11-28T10:00:00Z'),
  editedByBoard: false,
  submittedAt: new Date('2026-11-27T10:00:00Z'),
  publishedAt: null,
  ...overrides,
})

const renderPage = async () => {
  const outer = (await CorrectClassifiedAdPage({
    params: Promise.resolve({id: AD_ID}),
  })) as ReactElement
  const type = outer.type as (props: unknown) => Promise<ReactElement>
  render(await type(outer.props))
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireEnabledModuleDal).mockResolvedValue({id: 't1'} as never)
  vi.mocked(getMyClassifiedAdCategoriesDal).mockResolvedValue([
    {id: CATEGORY_ID, name: 'Services'},
  ])
  vi.mocked(getMyRejectedClassifiedAdDal).mockResolvedValue(rejected())
})

describe('/dashboard/annonces/[id]/corriger — écran D4', () => {
  it('module inactif : introuvable, avant toute lecture', async () => {
    vi.mocked(requireEnabledModuleDal).mockRejectedValue(
      new Error('NEXT_NOT_FOUND')
    )

    await expect(renderPage()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(getMyRejectedClassifiedAdDal).not.toHaveBeenCalled()
  })

  it('introuvable pour une annonce qui n’est pas une rejetée de sa fiche', async () => {
    vi.mocked(getMyRejectedClassifiedAdDal).mockResolvedValue(undefined)

    await expect(renderPage()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(getMyRejectedClassifiedAdDal).toHaveBeenCalledWith(AD_ID)
  })

  it('montre le motif et la date du rejet, pré-remplit le formulaire, propose de supprimer', async () => {
    await renderPage()

    expect(
      screen.getByRole('heading', {level: 1, name: 'Corriger votre annonce'})
    ).toBeInTheDocument()
    expect(screen.getByText(/28\/11\/2026/)).toBeInTheDocument()
    expect(
      screen.getByText('Merci de retirer le tarif horaire.')
    ).toBeInTheDocument()
    expect(screen.getByRole('textbox', {name: 'Titre'})).toHaveValue(
      'Garde de chats pendant les vacances'
    )
    expect(screen.getByRole('textbox', {name: 'Email'})).toHaveValue(
      'lucie.moreau@exemple.fr'
    )
    expect(screen.getByRole('textbox', {name: 'Téléphone'})).toHaveValue('')
    expect(
      screen.getByRole('button', {name: 'Renvoyer l’annonce au bureau'})
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', {name: /Supprimer l’annonce/})
    ).toBeInTheDocument()
  })

  it('oblige à choisir une catégorie active quand la sienne a été supprimée', async () => {
    vi.mocked(getMyRejectedClassifiedAdDal).mockResolvedValue(
      rejected({categoryDeleted: true})
    )

    await renderPage()

    expect(screen.getByRole('combobox', {name: 'Catégorie'})).toHaveTextContent(
      'Choisissez…'
    )
  })
})
