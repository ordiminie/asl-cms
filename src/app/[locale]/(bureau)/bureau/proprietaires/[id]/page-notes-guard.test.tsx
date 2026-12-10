import {ReactElement} from 'react'
import {beforeEach, describe, expect, it, vi} from 'vitest'

const navigation = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
}))

vi.mock('server-only', () => ({}))
vi.mock('next/navigation', () => ({
  notFound: navigation.notFound,
  useRouter: () => ({push: vi.fn()}),
}))
vi.mock('next-intl/server', async () => {
  const actual =
    await vi.importActual<typeof import('next-intl/server')>('next-intl/server')

  return {...actual, setRequestLocale: vi.fn()}
})
vi.mock('@/app/dal/tenant-dal', () => ({requireCurrentTenantDal: vi.fn()}))
vi.mock('@/app/dal/document-template-dal', () => ({
  canManageCurrentDocumentTemplatesDal: vi.fn(),
}))
vi.mock('@/app/dal/member-profile-dal', () => ({
  canManageCurrentMemberProfilesDal: vi.fn(),
  getMemberParcelsForBureauDal: vi.fn(),
  getMemberProfileForBureauDal: vi.fn(),
}))
vi.mock('@/app/dal/member-note-dal', () => ({
  canManageCurrentMemberNotesDal: vi.fn(),
  getMemberNotesForBureauDal: vi.fn(),
}))
vi.mock('@/app/dal/member-invoice-dal', () => ({
  getMemberInvoicesForBureauDal: vi.fn(),
}))
vi.mock('@/app/dal/member-document-dal', () => ({
  getMemberDocumentsOfProfileForBureauDal: vi.fn(),
}))
vi.mock('../../documents-nominatifs/actions', () => ({
  removeMemberDocumentAction: vi.fn(),
}))
vi.mock('@/app/dal/association-settings-dal', () => ({
  getAssociationSettingsDal: vi.fn(),
}))
vi.mock('@/app/dal/unsubscribe-dal', () => ({
  getMemberUnsubscribeForBureauDal: vi.fn(),
}))
vi.mock('../notes-actions', () => ({
  addMemberNoteAction: vi.fn(),
  addMemberExchangeAction: vi.fn(),
  updateMemberNoteAction: vi.fn(),
  deleteMemberNoteAction: vi.fn(),
}))
vi.mock('../actions', () => ({
  attachParcelAction: vi.fn(),
  changeMemberRoleAction: vi.fn(),
  inviteMemberProfileAction: vi.fn(),
  updateMemberProfileContactAction: vi.fn(),
}))
vi.mock('@/app/dal/member-data-copy-dal', () => ({
  canProduceMemberDataCopyDal: vi.fn(async () => false),
  getMemberDataCopyPanelDal: vi.fn(),
}))
vi.mock('./data-copy-actions', () => ({
  requestMemberDataCopyAction: vi.fn(),
  retryMemberDataCopyAction: vi.fn(),
  recordMemberDataCopyDeliveryAction: vi.fn(),
}))
vi.mock('./actions', () => ({
  addMemberProfileEmailAction: vi.fn(),
  designateMemberProfileHolderAction: vi.fn(),
  removeMemberProfileEmailAction: vi.fn(),
  updateMemberProfileEmailAction: vi.fn(),
  updateMemberProfilePennylaneIdAction: vi.fn(),
}))

import {render, screen} from '@/__tests__/customRender'
import {getAssociationSettingsDal} from '@/app/dal/association-settings-dal'
import {getMemberDocumentsOfProfileForBureauDal} from '@/app/dal/member-document-dal'
import {getMemberInvoicesForBureauDal} from '@/app/dal/member-invoice-dal'
import {
  canManageCurrentMemberNotesDal,
  getMemberNotesForBureauDal,
} from '@/app/dal/member-note-dal'
import {
  canManageCurrentMemberProfilesDal,
  getMemberParcelsForBureauDal,
  getMemberProfileForBureauDal,
} from '@/app/dal/member-profile-dal'
import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {getMemberUnsubscribeForBureauDal} from '@/app/dal/unsubscribe-dal'
import {
  ASSOCIATION_SETTINGS_REGISTRY,
  resolveSettings,
} from '@/services/types/domain/association-settings-types'

import BureauMemberProfilePage from './page'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'
const PROFILE_ID = '33333333-3333-4333-8333-333333333333'

const profile = {
  id: PROFILE_ID,
  organizationId: TENANT_ID,
  name: 'Hélène Roy',
  email: null,
  phone: null,
  homeAddressLine: '8 chemin des Pins',
  homeAddressComplement: null,
  homePostalCode: '33680',
  homeCity: 'Lacanau',
  landAddressLine: null,
  landAddressComplement: null,
  landPostalCode: null,
  landCity: null,
  companyName: 'Épicerie du Clos' as string | null,
  mailOnly: true,
  incomplete: false,
  emails: [],
  account: {status: 'mail_only' as const},
  accessWindow: null,
  pennylaneCustomerId: null,
  roleCard: {
    reading: 'no_account' as const,
    canEdit: false,
    notice: null,
    options: [],
    self: false,
  },
}

/** Le composant de page est asynchrone : on resout son arbre avant de rendre. */
const renderPage = async (
  searchParams: {
    cree?: string
    vente?: string
    notes?: string
    facture?: string
    documents?: string
    document?: string
  } = {}
) => {
  const element = (await BureauMemberProfilePage({
    params: Promise.resolve({locale: 'fr', id: PROFILE_ID}),
    searchParams: Promise.resolve(searchParams),
  })) as ReactElement<{children: ReactElement}>
  const section = element.props.children
  const type = section.type as (props: unknown) => Promise<ReactElement>

  render(await type(section.props))
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireCurrentTenantDal).mockResolvedValue({id: TENANT_ID} as never)
  vi.mocked(getMemberProfileForBureauDal).mockResolvedValue(profile)
  vi.mocked(getMemberParcelsForBureauDal).mockResolvedValue({
    current: [],
    former: [],
  })
  vi.mocked(getMemberNotesForBureauDal).mockReturnValue(new Promise(() => {}))
  vi.mocked(getMemberUnsubscribeForBureauDal).mockReturnValue(
    new Promise(() => {})
  )
  vi.mocked(getMemberInvoicesForBureauDal).mockReturnValue(
    new Promise(() => {})
  )
  vi.mocked(getMemberDocumentsOfProfileForBureauDal).mockReturnValue(
    new Promise(() => {})
  )
  vi.mocked(getAssociationSettingsDal).mockResolvedValue(
    resolveSettings(ASSOCIATION_SETTINGS_REGISTRY, [])
  )
})

/**
 * Notes internes de la fiche (s37a, amendement du 03/12) : la fiche est
 * gardee par `member.profile.manage`, la carte des notes par
 * `member.note.manage`. Sans ce droit, la carte n'est ni lue ni rendue.
 */
describe('/bureau/proprietaires/[id] — carte des notes selon le droit', () => {
  beforeEach(() => {
    vi.mocked(canManageCurrentMemberProfilesDal).mockResolvedValue(true)
  })

  it('sans member.note.manage : ni lecture du fil, ni carte', async () => {
    vi.mocked(canManageCurrentMemberNotesDal).mockResolvedValue(false)

    await renderPage()

    expect(
      screen.getByRole('heading', {level: 1, name: 'Hélène Roy'})
    ).toBeInTheDocument()
    expect(getMemberNotesForBureauDal).not.toHaveBeenCalled()
    expect(
      screen.queryByRole('heading', {level: 2, name: 'Notes et échanges'})
    ).toBeNull()
  })

  it('avec le droit : le fil est lu et la carte rendue', async () => {
    vi.mocked(canManageCurrentMemberNotesDal).mockResolvedValue(true)

    await renderPage()

    expect(getMemberNotesForBureauDal).toHaveBeenCalledWith(
      TENANT_ID,
      PROFILE_ID,
      1
    )
    expect(
      screen.getByRole('heading', {level: 2, name: 'Notes et échanges'})
    ).toBeInTheDocument()
  })
})
