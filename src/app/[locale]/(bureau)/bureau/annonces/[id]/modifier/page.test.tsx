import {ReactElement} from 'react'
import {beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/navigation', () => ({
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
  redirect: vi.fn((path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`)
  }),
}))
vi.mock('next-intl/server', async () => {
  const actual =
    await vi.importActual<typeof import('next-intl/server')>('next-intl/server')

  return {...actual, setRequestLocale: vi.fn()}
})
vi.mock('@/app/dal/tenant-dal', () => ({requireEnabledModuleDal: vi.fn()}))
vi.mock('@/app/dal/classified-ad-dal', () => ({
  canManageCurrentClassifiedAdsDal: vi.fn(),
  getClassifiedAdCategoriesForBoardDal: vi.fn(),
  getClassifiedAdForReviewDal: vi.fn(),
}))
vi.mock('../../actions', () => ({editAndAcceptClassifiedAdAction: vi.fn()}))

import {render, screen} from '@/__tests__/customRender'
import {
  canManageCurrentClassifiedAdsDal,
  getClassifiedAdCategoriesForBoardDal,
  getClassifiedAdForReviewDal,
} from '@/app/dal/classified-ad-dal'
import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import type {BoardClassifiedAdDTO} from '@/services/types/domain/classified-ad-types'

import BureauEditClassifiedAdPage from './page'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'
const AD_ID = '22222222-2222-4222-8222-222222222222'

const ad = (
  overrides: Partial<BoardClassifiedAdDTO> = {}
): BoardClassifiedAdDTO => ({
  id: AD_ID,
  memberId: 'm1',
  memberName: 'Lucie Moreau',
  categoryId: 'c1',
  categoryName: 'Prêt de matériel',
  categoryDeleted: false,
  title: 'Débroussailleuse à prêter',
  body: 'Débroussailleuse thermique.',
  contactPhone: '06 00 00 00 02',
  contactEmail: null,
  status: 'pending',
  rejectionReason: null,
  rejectedAt: null,
  resubmittedAt: null,
  editedByBoard: false,
  submittedAt: new Date('2026-12-01T08:12:00Z'),
  publishedAt: null,
  ...overrides,
})

const resolveSection = async () => {
  const element = (await BureauEditClassifiedAdPage({
    params: Promise.resolve({locale: 'fr', id: AD_ID}),
  })) as ReactElement<{children: ReactElement}>
  const section = element.props.children
  const type = section.type as (props: unknown) => Promise<ReactElement>
  return type(section.props)
}

beforeAll(() => {
  Element.prototype.hasPointerCapture = vi.fn(() => false)
  Element.prototype.scrollIntoView = vi.fn()
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireEnabledModuleDal).mockResolvedValue({id: TENANT_ID} as never)
  vi.mocked(canManageCurrentClassifiedAdsDal).mockResolvedValue(true)
  vi.mocked(getClassifiedAdForReviewDal).mockResolvedValue(ad())
  vi.mocked(getClassifiedAdCategoriesForBoardDal).mockResolvedValue([
    {id: 'c1', name: 'Prêt de matériel'},
  ])
})

describe('/bureau/annonces/[id]/modifier — écran F3 (s35b)', () => {
  it('module inactif : introuvable avant toute lecture', async () => {
    vi.mocked(requireEnabledModuleDal).mockRejectedValue(
      new Error('NEXT_NOT_FOUND')
    )

    await expect(resolveSection()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(getClassifiedAdForReviewDal).not.toHaveBeenCalled()
  })

  it('le formulaire pré-rempli, l’information et le seul bouton principal', async () => {
    render(await resolveSection())

    expect(
      screen.getByRole('heading', {level: 1, name: 'Modifier puis accepter'})
    ).toBeInTheDocument()
    expect(
      screen.getByText(/L’annonce sera publiée avec vos modifications/)
    ).toBeInTheDocument()
    expect(screen.getByRole('textbox', {name: 'Titre'})).toHaveValue(
      'Débroussailleuse à prêter'
    )
    expect(
      screen.getByRole('button', {name: 'Accepter avec ces modifications'})
    ).toBeInTheDocument()
    expect(getClassifiedAdCategoriesForBoardDal).toHaveBeenCalledWith(TENANT_ID)
  })

  it('annonce introuvable : 404', async () => {
    vi.mocked(getClassifiedAdForReviewDal).mockResolvedValue(undefined)

    await expect(resolveSection()).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('annonce déjà traitée : retour sur la file avec l’erreur E3', async () => {
    vi.mocked(getClassifiedAdForReviewDal).mockResolvedValue(
      ad({status: 'published'})
    )

    await expect(resolveSection()).rejects.toThrow(
      'NEXT_REDIRECT:/bureau/annonces?decision=deja-traitee'
    )
  })

  it('sans annonce.manage : le refus de s59', async () => {
    vi.mocked(canManageCurrentClassifiedAdsDal).mockResolvedValue(false)

    render(await resolveSection())

    expect(
      screen.getByText(/n’est pas ouvert à votre rôle/)
    ).toBeInTheDocument()
    expect(getClassifiedAdForReviewDal).not.toHaveBeenCalled()
  })
})
