import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'

const scope = vi.hoisted(() => ({current: undefined as string | undefined}))

vi.mock('@/db/tenant-scope', () => ({
  withTenant: vi.fn(async (organizationId: string, callback: () => unknown) => {
    scope.current = organizationId
    try {
      return await callback()
    } finally {
      scope.current = undefined
    }
  }),
}))
vi.mock('@/db/repositories/organization-setting-repository', () => ({
  getOrganizationSettingsDao: vi.fn(),
  saveOrganizationSettingsTxnDao: vi.fn(),
}))

import {
  getOrganizationSettingsDao,
  saveOrganizationSettingsTxnDao,
} from '@/db/repositories/organization-setting-repository'
import {withTenant} from '@/db/tenant-scope'

import {
  canEditSuperAdminOnlySettingsService,
  getAssociationSettingsService,
  updateAssociationSettingsService,
} from '../association-settings-service'
import {getActingContext, getAuthUser} from '../authentication/auth-service'
import {AuthorizationError} from '../errors/authorization-error'
import {
  ACCENT_HUE_SETTING_KEY,
  BILLING_SETTLED_STATUSES_SETTING_KEY,
  BILLING_UNPAID_STATUSES_SETTING_KEY,
  CONTACT_EMAIL_SETTING_KEY,
  EMAIL_DAILY_SEND_LIMIT_SETTING_KEY,
  EMAIL_LOGIN_RESERVE_SETTING_KEY,
  FORAGE_EMAIL_SETTING_KEY,
} from '../types/domain/association-settings-types'
import {UserOrganizationRoleConst} from '../types/domain/auth-types'
import {OrganizationRole} from '../types/domain/organization-types'
import {User} from '../types/domain/user-types'
import {setupAuthUserMocked} from './helper-service-test'
import {userTest, userTestSuperAdmin} from './service-test-data'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const OTHER_ORG_ID = '22222222-2222-4222-8222-222222222222'

const withRole = (role: OrganizationRole, organizationId = ORG_ID): User => ({
  ...userTest,
  organizations: [
    {
      id: 'membership',
      organizationId,
      userId: userTest.id,
      role,
      createdAt: new Date(),
    },
  ],
})

const row = (key: string, value: string) => ({
  organizationId: ORG_ID,
  key,
  value,
  updatedAt: new Date(),
  updatedBy: null,
})

beforeEach(() => {
  vi.clearAllMocks()
  setupAuthUserMocked(withRole(UserOrganizationRoleConst.OWNER))
  vi.mocked(getOrganizationSettingsDao).mockImplementation(async () => {
    expect(scope.current).toBe(ORG_ID)
    return [row(CONTACT_EMAIL_SETTING_KEY, 'contact@asl.test')]
  })
  vi.mocked(saveOrganizationSettingsTxnDao).mockImplementation(async () => {
    expect(scope.current).toBe(ORG_ID)
  })
})

describe('getAssociationSettingsService — lecture resolue', () => {
  it('[PUBLIC] lit sans session, sous le scope de l association', async () => {
    setupAuthUserMocked(undefined)

    const settings = await getAssociationSettingsService(ORG_ID)

    expect(withTenant).toHaveBeenCalledWith(ORG_ID, expect.any(Function))
    expect(getOrganizationSettingsDao).toHaveBeenCalledWith(ORG_ID)
    expect(settings[CONTACT_EMAIL_SETTING_KEY].value).toBe('contact@asl.test')
    expect(settings[FORAGE_EMAIL_SETTING_KEY]).toEqual({
      value: 'contact@asl.test',
      storedValue: null,
      defaultFromKey: CONTACT_EMAIL_SETTING_KEY,
    })
    expect(settings[ACCENT_HUE_SETTING_KEY].value).toBe('195')
  })

  it('refuse un identifiant d association invalide, sans lecture', async () => {
    await expect(getAssociationSettingsService('pas-un-uuid')).rejects.toThrow()
    expect(getOrganizationSettingsDao).not.toHaveBeenCalled()
  })
})

describe('updateAssociationSettingsService — acces accordes', () => {
  it.each<[string, User]>([
    ['[ORGANIZATION OWNER] la presidente', withRole('owner')],
    [
      '[ORGANIZATION ADMIN] le bureau',
      withRole(UserOrganizationRoleConst.ADMIN),
    ],
    ['[SUPER_ADMIN]', userTestSuperAdmin],
  ])('%s enregistre', async (_label, user) => {
    setupAuthUserMocked(user)

    const result = await updateAssociationSettingsService(ORG_ID, {
      [CONTACT_EMAIL_SETTING_KEY]: 'bureau@asl.test',
      [FORAGE_EMAIL_SETTING_KEY]: 'forage@asl.test',
    })

    expect(result).toEqual({status: 'saved'})
    expect(saveOrganizationSettingsTxnDao).toHaveBeenCalledWith({
      organizationId: ORG_ID,
      upserts: [
        {key: CONTACT_EMAIL_SETTING_KEY, value: 'bureau@asl.test'},
        {key: FORAGE_EMAIL_SETTING_KEY, value: 'forage@asl.test'},
      ],
      deletions: [],
      updatedBy: user.id,
    })
  })
})

describe('updateAssociationSettingsService — refus d acces, sans aucun appel DAO', () => {
  it.each<[string, User | undefined]>([
    ['[PUBLIC]', undefined],
    ['[ORGANIZATION MEMBER]', withRole('member')],
    [
      '[OTHER ORGANIZATION ADMIN]',
      withRole(UserOrganizationRoleConst.ADMIN, OTHER_ORG_ID),
    ],
    ['[OTHER ORGANIZATION OWNER]', withRole('owner', OTHER_ORG_ID)],
    ['[USER NOT IN ORGANIZATION]', userTest],
  ])('%s est refuse', async (_label, user) => {
    setupAuthUserMocked(user)

    await expect(
      updateAssociationSettingsService(ORG_ID, {
        [CONTACT_EMAIL_SETTING_KEY]: 'bureau@asl.test',
      })
    ).rejects.toThrow(AuthorizationError)
    expect(getOrganizationSettingsDao).not.toHaveBeenCalled()
    expect(saveOrganizationSettingsTxnDao).not.toHaveBeenCalled()
    expect(withTenant).not.toHaveBeenCalled()
  })
})

describe('updateAssociationSettingsService — validation du registre', () => {
  it('une valeur invalide : rien n est ecrit, erreur par cle', async () => {
    const result = await updateAssociationSettingsService(ORG_ID, {
      [CONTACT_EMAIL_SETTING_KEY]: 'bureau@asl.test',
      [FORAGE_EMAIL_SETTING_KEY]: 'pas-une-adresse',
    })

    expect(result).toEqual({
      status: 'rejected',
      errors: {[FORAGE_EMAIL_SETTING_KEY]: {code: 'invalidEmail'}},
    })
    expect(saveOrganizationSettingsTxnDao).not.toHaveBeenCalled()
  })

  it('l adresse de contact videe est refusee, rien n est ecrit', async () => {
    const result = await updateAssociationSettingsService(ORG_ID, {
      [CONTACT_EMAIL_SETTING_KEY]: '',
    })

    expect(result).toEqual({
      status: 'rejected',
      errors: {[CONTACT_EMAIL_SETTING_KEY]: {code: 'required'}},
    })
    expect(saveOrganizationSettingsTxnDao).not.toHaveBeenCalled()
  })

  it('l adresse du forage videe : sa ligne est supprimee', async () => {
    const result = await updateAssociationSettingsService(ORG_ID, {
      [CONTACT_EMAIL_SETTING_KEY]: 'contact@asl.test',
      [FORAGE_EMAIL_SETTING_KEY]: '  ',
    })

    expect(result).toEqual({status: 'saved'})
    expect(saveOrganizationSettingsTxnDao).toHaveBeenCalledWith(
      expect.objectContaining({
        upserts: [{key: CONTACT_EMAIL_SETTING_KEY, value: 'contact@asl.test'}],
        deletions: [FORAGE_EMAIL_SETTING_KEY],
      })
    )
  })

  it('une teinte hors des six teintes est refusee', async () => {
    const result = await updateAssociationSettingsService(ORG_ID, {
      [ACCENT_HUE_SETTING_KEY]: '10',
    })

    expect(result).toEqual({
      status: 'rejected',
      errors: {[ACCENT_HUE_SETTING_KEY]: {code: 'invalidChoice'}},
    })
    expect(saveOrganizationSettingsTxnDao).not.toHaveBeenCalled()
  })

  it('refuse des modifications mal formees, sans appel DAO', async () => {
    await expect(
      updateAssociationSettingsService(ORG_ID, {
        [CONTACT_EMAIL_SETTING_KEY]: 42 as unknown as string,
      })
    ).rejects.toThrow()
    expect(saveOrganizationSettingsTxnDao).not.toHaveBeenCalled()
  })
})

describe('updateAssociationSettingsService — limite et réserve réservées au SuperAdmin (s52, ADR 053)', () => {
  const restrictedChanges = {
    [EMAIL_DAILY_SEND_LIMIT_SETTING_KEY]: '250',
    [EMAIL_LOGIN_RESERVE_SETTING_KEY]: '50',
  }

  it.each<[string, User]>([
    ['[ORGANIZATION OWNER] la présidente', withRole('owner')],
    [
      '[ORGANIZATION ADMIN] le bureau',
      withRole(UserOrganizationRoleConst.ADMIN),
    ],
  ])('%s ne peut pas les modifier, rien n’est écrit', async (_label, user) => {
    setupAuthUserMocked(user)
    vi.mocked(getActingContext).mockResolvedValue({user})

    await expect(
      updateAssociationSettingsService(ORG_ID, restrictedChanges)
    ).rejects.toThrow(AuthorizationError)
    expect(saveOrganizationSettingsTxnDao).not.toHaveBeenCalled()
  })

  it('[ORGANIZATION ADMIN] le bureau modifie toujours les autres réglages', async () => {
    const user = withRole(UserOrganizationRoleConst.ADMIN)
    setupAuthUserMocked(user)
    vi.mocked(getActingContext).mockResolvedValue({user})

    await expect(
      updateAssociationSettingsService(ORG_ID, {
        [CONTACT_EMAIL_SETTING_KEY]: 'bureau@asl.test',
      })
    ).resolves.toEqual({status: 'saved'})
  })

  it('[SUPER_ADMIN] les modifie', async () => {
    setupAuthUserMocked(userTestSuperAdmin)
    vi.mocked(getActingContext).mockResolvedValue({user: userTestSuperAdmin})

    const result = await updateAssociationSettingsService(
      ORG_ID,
      restrictedChanges
    )

    expect(result).toEqual({status: 'saved'})
    expect(saveOrganizationSettingsTxnDao).toHaveBeenCalledWith(
      expect.objectContaining({
        upserts: [
          {key: EMAIL_DAILY_SEND_LIMIT_SETTING_KEY, value: '250'},
          {key: EMAIL_LOGIN_RESERVE_SETTING_KEY, value: '50'},
        ],
      })
    )
  })

  it('[IMPERSONATION] un SuperAdmin connecté à la place du bureau ne les modifie pas, rien n’est écrit (s41, ADR 090)', async () => {
    const user = withRole(UserOrganizationRoleConst.ADMIN)
    setupAuthUserMocked(user)
    vi.mocked(getActingContext).mockResolvedValue({
      user,
      impersonator: {id: 'superadmin', name: 'Zoé Support'},
    })

    await expect(
      updateAssociationSettingsService(ORG_ID, restrictedChanges)
    ).rejects.toThrow(AuthorizationError)
    expect(saveOrganizationSettingsTxnDao).not.toHaveBeenCalled()
  })

  it('[IMPERSONATION] un lot sans réglage réservé passe toujours', async () => {
    const user = withRole(UserOrganizationRoleConst.ADMIN)
    setupAuthUserMocked(user)
    vi.mocked(getActingContext).mockResolvedValue({
      user,
      impersonator: {id: 'superadmin', name: 'Zoé Support'},
    })

    await expect(
      updateAssociationSettingsService(ORG_ID, {
        [CONTACT_EMAIL_SETTING_KEY]: 'bureau@asl.test',
      })
    ).resolves.toEqual({status: 'saved'})
    expect(saveOrganizationSettingsTxnDao).toHaveBeenCalledTimes(1)
  })

  it('[SUPER_ADMIN] une réserve qui atteint la limite enregistrée est refusée', async () => {
    setupAuthUserMocked(userTestSuperAdmin)
    vi.mocked(getActingContext).mockResolvedValue({user: userTestSuperAdmin})
    vi.mocked(getOrganizationSettingsDao).mockResolvedValue([
      row(EMAIL_DAILY_SEND_LIMIT_SETTING_KEY, '120'),
    ])

    const result = await updateAssociationSettingsService(ORG_ID, {
      [EMAIL_LOGIN_RESERVE_SETTING_KEY]: '120',
    })

    expect(result).toEqual({
      status: 'rejected',
      errors: {[EMAIL_LOGIN_RESERVE_SETTING_KEY]: {code: 'notBelow', max: 120}},
    })
    expect(saveOrganizationSettingsTxnDao).not.toHaveBeenCalled()
  })
})

describe('canEditSuperAdminOnlySettingsService — qui modifie la limite et la réserve (s52)', () => {
  it('[PUBLIC] non', async () => {
    vi.mocked(getActingContext).mockResolvedValue(undefined)
    await expect(canEditSuperAdminOnlySettingsService()).resolves.toBe(false)
  })

  it('[ORGANIZATION ADMIN] le bureau : non', async () => {
    vi.mocked(getActingContext).mockResolvedValue({
      user: withRole(UserOrganizationRoleConst.ADMIN),
    })
    await expect(canEditSuperAdminOnlySettingsService()).resolves.toBe(false)
  })

  it('[SUPER_ADMIN] sous son compte : oui', async () => {
    vi.mocked(getActingContext).mockResolvedValue({user: userTestSuperAdmin})
    await expect(canEditSuperAdminOnlySettingsService()).resolves.toBe(true)
  })

  it('[IMPERSONATION] à la place d’un compte : non, exactement les droits du compte vu (s41, ADR 090)', async () => {
    vi.mocked(getActingContext).mockResolvedValue({
      user: withRole(UserOrganizationRoleConst.ADMIN),
      impersonator: {id: 'superadmin', name: 'Zoé Support'},
    })
    await expect(canEditSuperAdminOnlySettingsService()).resolves.toBe(false)
  })
})

describe('updateAssociationSettingsService — classement des statuts de facture (s19, ADR 059 §4)', () => {
  it('refuse un statut présent dans les deux listes, rien n’est écrit', async () => {
    const result = await updateAssociationSettingsService(ORG_ID, {
      [BILLING_UNPAID_STATUSES_SETTING_KEY]: 'En attente\nRelance 1',
      [BILLING_SETTLED_STATUSES_SETTING_KEY]: 'Payée\n Relance 1 ',
    })

    expect(result).toEqual({
      status: 'rejected',
      errors: {
        [BILLING_UNPAID_STATUSES_SETTING_KEY]: {code: 'statusInBothLists'},
        [BILLING_SETTLED_STATUSES_SETTING_KEY]: {code: 'statusInBothLists'},
      },
    })
    expect(saveOrganizationSettingsTxnDao).not.toHaveBeenCalled()
  })

  it('juge la liste modifiée contre l’autre liste déjà enregistrée', async () => {
    vi.mocked(getOrganizationSettingsDao).mockResolvedValue([
      row(CONTACT_EMAIL_SETTING_KEY, 'contact@asl.test'),
      row(BILLING_SETTLED_STATUSES_SETTING_KEY, 'Payée'),
    ])

    const result = await updateAssociationSettingsService(ORG_ID, {
      [BILLING_UNPAID_STATUSES_SETTING_KEY]: 'Payée',
    })

    expect(result).toEqual({
      status: 'rejected',
      errors: {
        [BILLING_UNPAID_STATUSES_SETTING_KEY]: {code: 'statusInBothLists'},
      },
    })
    expect(saveOrganizationSettingsTxnDao).not.toHaveBeenCalled()
  })

  it('deux listes disjointes s’enregistrent', async () => {
    const result = await updateAssociationSettingsService(ORG_ID, {
      [BILLING_UNPAID_STATUSES_SETTING_KEY]: 'En attente',
      [BILLING_SETTLED_STATUSES_SETTING_KEY]: 'Payée',
    })

    expect(result).toEqual({status: 'saved'})
    expect(saveOrganizationSettingsTxnDao).toHaveBeenCalledTimes(1)
  })
})

describe('updateAssociationSettingsService — variables de la relance (s29, ADR 070 §9)', () => {
  it('le texte de la relance accepte {nom}, {parcelle}, {date} et {factures}', async () => {
    const result = await updateAssociationSettingsService(ORG_ID, {
      'billing.reminder.body':
        'Bonjour {nom}, parcelle {parcelle}, le {date}.\n\n{factures}',
    })

    expect(result).toEqual({status: 'saved'})
  })

  it('refuse une variable inconnue dans le texte, rien n’est écrit', async () => {
    const result = await updateAssociationSettingsService(ORG_ID, {
      'billing.reminder.body': 'Bonjour {prenom}',
    })

    expect(result).toEqual({
      status: 'rejected',
      errors: {'billing.reminder.body': {code: 'unknownVariable'}},
    })
    expect(saveOrganizationSettingsTxnDao).not.toHaveBeenCalled()
  })

  it('{factures} n’est pas reconnue dans l’objet : une liste ne tient pas dans un objet', async () => {
    const result = await updateAssociationSettingsService(ORG_ID, {
      'billing.reminder.subject': 'Vos factures {factures}',
    })

    expect(result).toEqual({
      status: 'rejected',
      errors: {'billing.reminder.subject': {code: 'unknownVariable'}},
    })
  })
})

describe('updateAssociationSettingsService — auteur effectif pendant une session à la place (s41, ADR 090)', () => {
  const actingScopes: (string | undefined)[] = []

  const actingAs = (impersonator?: {id: string; name: string}) =>
    vi.mocked(getActingContext).mockImplementation(async () => {
      actingScopes.push(scope.current)
      const user = await getAuthUser()
      return user ? {user, impersonator} : undefined
    })

  beforeEach(() => {
    actingScopes.length = 0
  })

  afterEach(() => {
    vi.mocked(getActingContext).mockReset()
  })

  it('à la place du compte vu : le SuperAdmin est l’auteur, lu avant withTenant', async () => {
    actingAs({id: 'superadmin', name: 'Zoé Support'})

    await updateAssociationSettingsService(ORG_ID, {
      [CONTACT_EMAIL_SETTING_KEY]: 'bureau@asl.test',
    })

    expect(saveOrganizationSettingsTxnDao).toHaveBeenCalledWith(
      expect.objectContaining({updatedBy: 'superadmin'})
    )
    expect(actingScopes).toEqual([undefined])
    expect(
      vi.mocked(getActingContext).mock.invocationCallOrder[0]
    ).toBeLessThan(vi.mocked(withTenant).mock.invocationCallOrder.at(-1) ?? 0)
  })

  it('hors session à la place : le compte connecté est l’auteur', async () => {
    actingAs()

    await updateAssociationSettingsService(ORG_ID, {
      [CONTACT_EMAIL_SETTING_KEY]: 'bureau@asl.test',
    })

    expect(saveOrganizationSettingsTxnDao).toHaveBeenCalledWith(
      expect.objectContaining({updatedBy: userTest.id})
    )
  })
})
