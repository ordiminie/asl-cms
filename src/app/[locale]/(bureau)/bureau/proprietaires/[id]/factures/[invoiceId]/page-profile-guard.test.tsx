import {ReactElement} from 'react'
import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/navigation', () => ({
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
  useRouter: () => ({push: vi.fn()}),
}))
vi.mock('next-intl/server', async () => {
  const actual =
    await vi.importActual<typeof import('next-intl/server')>('next-intl/server')

  return {...actual, setRequestLocale: vi.fn()}
})
vi.mock('@/app/dal/tenant-dal', () => ({requireCurrentTenantDal: vi.fn()}))
vi.mock('@/app/dal/member-profile-dal', () => ({
  canManageCurrentMemberProfilesDal: vi.fn(),
  getMemberParcelsForBureauDal: vi.fn(),
  getMemberProfileForBureauDal: vi.fn(),
}))
vi.mock('@/app/dal/member-invoice-dal', () => ({
  canManageCurrentMemberInvoicesDal: vi.fn(),
  getMemberInvoiceForBureauDal: vi.fn(),
  getMemberInvoicesForBureauDal: vi.fn(),
}))
vi.mock('@/app/dal/association-settings-dal', () => ({
  getAssociationSettingsDal: vi.fn(),
}))
vi.mock('../../actions', () => ({
  createMemberInvoiceAction: vi.fn(),
  updateMemberInvoiceAction: vi.fn(),
}))

import {render, screen} from '@/__tests__/customRender'
import {canManageCurrentMemberInvoicesDal} from '@/app/dal/member-invoice-dal'
import {
  canManageCurrentMemberProfilesDal,
  getMemberProfileForBureauDal,
} from '@/app/dal/member-profile-dal'
import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'

import Page from './page'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'
const PROFILE_ID = '33333333-3333-4333-8333-333333333333'

const renderPage = async () => {
  const element = (await Page({
    params: Promise.resolve({
      locale: 'fr',
      id: PROFILE_ID,
      invoiceId: '44444444-4444-4444-8444-444444444444',
    }),
  })) as ReactElement<{children: ReactElement}>
  const section = element.props.children
  const type = section.type as (props: unknown) => Promise<ReactElement>

  render(await type(section.props))
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireCurrentTenantDal).mockResolvedValue({id: TENANT_ID} as never)
  vi.mocked(canManageCurrentMemberInvoicesDal).mockResolvedValue(true)
})

/**
 * Garde conjointe (s37a, decision 10) : l'ecran lit la fiche, il exige donc
 * aussi `member.profile.manage` ; sans lui, refus au lieu d'une exception.
 */
describe('/bureau/proprietaires/[id]/factures/[invoiceId] — garde conjointe avec member.profile.manage', () => {
  it('refuse sans member.profile.manage, sans lire la fiche', async () => {
    vi.mocked(canManageCurrentMemberProfilesDal).mockResolvedValue(false)

    await renderPage()

    expect(
      screen.getByText(
        'Cette page relève d’un droit qui n’est pas ouvert à votre rôle. Pour qu’il vous soit ouvert, adressez-vous à la présidence de l’association.'
      )
    ).toBeInTheDocument()
    expect(getMemberProfileForBureauDal).not.toHaveBeenCalled()
  })
})
