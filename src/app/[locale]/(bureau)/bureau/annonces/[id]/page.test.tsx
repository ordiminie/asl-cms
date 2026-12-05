import {ReactElement} from 'react'
import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/navigation', () => ({
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
  redirect: vi.fn((path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`)
  }),
  useRouter: () => ({push: vi.fn()}),
}))
vi.mock('next-intl/server', async () => {
  const actual =
    await vi.importActual<typeof import('next-intl/server')>('next-intl/server')

  return {...actual, setRequestLocale: vi.fn()}
})
vi.mock('@/app/dal/tenant-dal', () => ({requireEnabledModuleDal: vi.fn()}))
vi.mock('@/app/dal/classified-ad-dal', () => ({
  canManageCurrentClassifiedAdsDal: vi.fn(),
  getClassifiedAdForReviewDal: vi.fn(),
}))
vi.mock('../actions', () => ({
  acceptClassifiedAdAction: vi.fn(),
  deleteClassifiedAdAction: vi.fn(),
  rejectClassifiedAdAction: vi.fn(),
}))

import {render, screen, within} from '@/__tests__/customRender'
import {
  canManageCurrentClassifiedAdsDal,
  getClassifiedAdForReviewDal,
} from '@/app/dal/classified-ad-dal'
import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import type {BoardClassifiedAdDTO} from '@/services/types/domain/classified-ad-types'

import BureauClassifiedAdReviewPage from './page'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'
const AD_ID = '22222222-2222-4222-8222-222222222222'

const ad = (
  overrides: Partial<BoardClassifiedAdDTO> = {}
): BoardClassifiedAdDTO => ({
  id: AD_ID,
  memberId: 'm1',
  memberName: 'Lucie Moreau',
  categoryId: 'c1',
  categoryName: 'Services',
  categoryDeleted: false,
  title: 'Garde de chats',
  body: 'Je peux passer nourrir vos chats.',
  contactPhone: null,
  contactEmail: 'lucie@example.org',
  status: 'pending',
  rejectionReason: 'Merci de retirer le tarif horaire.',
  rejectedAt: new Date('2026-11-28T10:00:00Z'),
  resubmittedAt: new Date('2026-12-04T08:12:00Z'),
  editedByBoard: false,
  submittedAt: new Date('2026-12-01T08:12:00Z'),
  publishedAt: null,
  ...overrides,
})

const resolveSection = async () => {
  const element = (await BureauClassifiedAdReviewPage({
    params: Promise.resolve({locale: 'fr', id: AD_ID}),
  })) as ReactElement<{children: ReactElement}>
  const section = element.props.children
  const type = section.type as (props: unknown) => Promise<ReactElement>
  return type(section.props)
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireEnabledModuleDal).mockResolvedValue({id: TENANT_ID} as never)
  vi.mocked(canManageCurrentClassifiedAdsDal).mockResolvedValue(true)
  vi.mocked(getClassifiedAdForReviewDal).mockResolvedValue(ad())
})

describe('/bureau/annonces/[id] — écran F1 (s35b)', () => {
  it('module inactif : introuvable avant toute lecture', async () => {
    vi.mocked(requireEnabledModuleDal).mockRejectedValue(
      new Error('NEXT_NOT_FOUND')
    )

    await expect(resolveSection()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(getClassifiedAdForReviewDal).not.toHaveBeenCalled()
  })

  it('examine l’annonce : historique sans le décideur, aperçu sans identité', async () => {
    render(await resolveSection())

    expect(getClassifiedAdForReviewDal).toHaveBeenCalledWith(TENANT_ID, AD_ID)
    const history = screen.getByText(/Rejetée le/)
    expect(history).toHaveTextContent(
      'Rejetée le 28/11/2026 : « Merci de retirer le tarif horaire. », puis renvoyée après correction.'
    )
    expect(history.textContent).not.toMatch(/ par /)
    const preview = screen.getByRole('region', {
      name: 'Ce que les membres liront',
    })
    expect(within(preview).queryByText('Lucie Moreau')).not.toBeInTheDocument()
  })

  it('annonce introuvable (supprimée, autre tenant) : 404', async () => {
    vi.mocked(getClassifiedAdForReviewDal).mockResolvedValue(undefined)

    await expect(resolveSection()).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it.each(['published', 'rejected'] as const)(
    'annonce déjà traitée (%s) : retour sur la file avec l’erreur E3',
    async (status) => {
      vi.mocked(getClassifiedAdForReviewDal).mockResolvedValue(ad({status}))

      await expect(resolveSection()).rejects.toThrow(
        'NEXT_REDIRECT:/bureau/annonces?decision=deja-traitee'
      )
    }
  )

  it('sans annonce.manage : le refus de s59, sans lire l’annonce', async () => {
    vi.mocked(canManageCurrentClassifiedAdsDal).mockResolvedValue(false)

    render(await resolveSection())

    expect(
      screen.getByText(/n’est pas ouvert à votre rôle/)
    ).toBeInTheDocument()
    expect(getClassifiedAdForReviewDal).not.toHaveBeenCalled()
  })
})
