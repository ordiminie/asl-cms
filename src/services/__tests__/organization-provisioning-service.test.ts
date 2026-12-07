import {faker} from '@faker-js/faker'
import {getTranslations} from 'next-intl/server'
import {beforeEach, describe, expect, it, vi} from 'vitest'

import {createStartingCategoriesIfNoneTxnDao} from '@/db/repositories/association-category-repository'
import * as organizationRepository from '@/db/repositories/organization-repository'
import * as organizationSettingRepository from '@/db/repositories/organization-setting-repository'
import * as userRepository from '@/db/repositories/user-repository'
import {withTenant} from '@/db/tenant-scope'

import messages from '../../../messages/fr.json'
import {AuthorizationError} from '../errors/authorization-error'
import {
  getOrganizationByDomainService,
  provisionOrganizationService,
  updateOrganizationModulesService,
} from '../organization-service'
import {UserOrganizationRoleConst} from '../types/domain/auth-types'
import {Organization} from '../types/domain/organization-types'
import {setupAuthUserMocked} from './helper-service-test'
import {userTest, userTestSuperAdmin} from './service-test-data'

const scope = vi.hoisted(() => ({current: undefined as string | undefined}))

vi.mock('@/db/repositories/organization-repository')
vi.mock('@/db/repositories/association-category-repository', () => ({
  createStartingCategoriesIfNoneTxnDao: vi.fn(),
}))
vi.mock('@/db/repositories/organization-setting-repository', () => ({
  upsertOrganizationSettingsDao: vi.fn(),
}))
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
vi.mock('@/db/repositories/user-repository', () => ({
  getUserByIdDao: vi.fn(),
  getUserByEmailDao: vi.fn(),
  createUserDao: vi.fn(),
}))

const ORGANIZATION_ID = faker.string.uuid()
const ADMIN_USER_ID = faker.string.uuid()

const provisionParams = {
  name: 'ASL La Fourche',
  slug: 'asl-la-fourche',
  domain: 'asl-lafourche.fr',
  adminEmail: 'presidence@asl-lafourche.fr',
  contactEmail: 'contact@asl-provisionnee.test',
  enabledModules: ['voirie' as const],
}

const provisionedOrganization = {
  id: ORGANIZATION_ID,
  name: provisionParams.name,
  slug: provisionParams.slug,
  domain: provisionParams.domain,
  enabledModules: provisionParams.enabledModules,
  identityLogoKey: null,
  identityFaviconKey: null,
  description: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  logo: null,
  metadata: null,
  limitOverrides: null,
} satisfies Organization

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(
    organizationRepository.getOrganizationByDomainDao
  ).mockResolvedValue(undefined)
  vi.mocked(organizationRepository.createOrganizationDao).mockResolvedValue(
    provisionedOrganization
  )
  vi.mocked(
    organizationRepository.createOrganizationMemberDao
  ).mockResolvedValue(undefined as never)
  vi.mocked(userRepository.getUserByEmailDao).mockResolvedValue(undefined)
  vi.mocked(
    organizationSettingRepository.upsertOrganizationSettingsDao
  ).mockResolvedValue(undefined)
  vi.mocked(userRepository.createUserDao).mockResolvedValue({
    ...userTest,
    id: ADMIN_USER_ID,
    email: provisionParams.adminEmail,
  } as never)
})

describe('[SUPER_ADMIN] provisionOrganizationService', () => {
  beforeEach(() => {
    setupAuthUserMocked(userTestSuperAdmin)
  })

  it('cree l association avec son domaine et ses modules', async () => {
    const result = await provisionOrganizationService(provisionParams)

    expect(organizationRepository.createOrganizationDao).toHaveBeenCalledWith(
      expect.objectContaining({
        name: provisionParams.name,
        slug: provisionParams.slug,
        domain: provisionParams.domain,
        enabledModules: provisionParams.enabledModules,
      })
    )
    expect(result.organization.id).toBe(ORGANIZATION_ID)
  })

  it('cree le compte de l administrateur initial quand il n existe pas', async () => {
    const result = await provisionOrganizationService(provisionParams)

    expect(userRepository.createUserDao).toHaveBeenCalledWith(
      expect.objectContaining({email: provisionParams.adminEmail})
    )
    expect(result.adminAccountCreated).toBe(true)
  })

  it('reutilise le compte existant plutot que d en creer un second', async () => {
    vi.mocked(userRepository.getUserByEmailDao).mockResolvedValue({
      ...userTest,
      id: ADMIN_USER_ID,
      email: provisionParams.adminEmail,
    } as never)

    const result = await provisionOrganizationService(provisionParams)

    expect(userRepository.createUserDao).not.toHaveBeenCalled()
    expect(result.adminAccountCreated).toBe(false)
    expect(result.adminUserId).toBe(ADMIN_USER_ID)
  })

  it('rattache l administrateur a ce tenant, et a lui seul', async () => {
    await provisionOrganizationService(provisionParams)

    expect(
      organizationRepository.createOrganizationMemberDao
    ).toHaveBeenCalledTimes(1)
    expect(
      organizationRepository.createOrganizationMemberDao
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: ADMIN_USER_ID,
        organizationId: ORGANIZATION_ID,
        role: UserOrganizationRoleConst.OWNER,
      })
    )
  })

  it('refuse un domaine deja servi par une autre association, en la nommant', async () => {
    vi.mocked(
      organizationRepository.getOrganizationByDomainDao
    ).mockResolvedValue({
      ...provisionedOrganization,
      id: faker.string.uuid(),
      name: 'ASL Les Sources',
    })

    await expect(provisionOrganizationService(provisionParams)).rejects.toThrow(
      /ASL Les Sources/
    )
    expect(organizationRepository.createOrganizationDao).not.toHaveBeenCalled()
    expect(userRepository.createUserDao).not.toHaveBeenCalled()
  })

  it('refuse un domaine qui n en est pas un, avant tout acces base', async () => {
    await expect(
      provisionOrganizationService({
        ...provisionParams,
        domain: 'pas un domaine',
      })
    ).rejects.toThrow()

    expect(organizationRepository.createOrganizationDao).not.toHaveBeenCalled()
  })

  it('refuse une adresse email d administrateur invalide', async () => {
    await expect(
      provisionOrganizationService({
        ...provisionParams,
        adminEmail: 'pas-un-email',
      })
    ).rejects.toThrow()

    expect(organizationRepository.createOrganizationDao).not.toHaveBeenCalled()
  })

  it('ecrit l adresse de contact sous le scope de la nouvelle association', async () => {
    let scopeAtWrite: string | undefined
    vi.mocked(
      organizationSettingRepository.upsertOrganizationSettingsDao
    ).mockImplementation(async () => {
      scopeAtWrite = scope.current
    })

    await provisionOrganizationService(provisionParams)

    expect(withTenant).toHaveBeenCalledWith(
      ORGANIZATION_ID,
      expect.any(Function)
    )
    expect(scopeAtWrite).toBe(ORGANIZATION_ID)
    expect(
      organizationSettingRepository.upsertOrganizationSettingsDao
    ).toHaveBeenCalledWith([
      expect.objectContaining({
        organizationId: ORGANIZATION_ID,
        key: 'contact.email',
        value: provisionParams.contactEmail,
      }),
    ])
  })

  it('refuse une creation sans adresse de contact, avant tout acces base', async () => {
    await expect(
      provisionOrganizationService({...provisionParams, contactEmail: ''})
    ).rejects.toThrow()

    expect(organizationRepository.createOrganizationDao).not.toHaveBeenCalled()
    expect(
      organizationSettingRepository.upsertOrganizationSettingsDao
    ).not.toHaveBeenCalled()
  })

  it('refuse une adresse de contact invalide, avant tout acces base', async () => {
    await expect(
      provisionOrganizationService({
        ...provisionParams,
        contactEmail: 'pas-une-adresse',
      })
    ).rejects.toThrow()

    expect(organizationRepository.createOrganizationDao).not.toHaveBeenCalled()
  })

  it('refuse une cle de module inconnue', async () => {
    await expect(
      provisionOrganizationService({
        ...provisionParams,
        enabledModules: ['module-fictif'] as never,
      })
    ).rejects.toThrow()

    expect(organizationRepository.createOrganizationDao).not.toHaveBeenCalled()
  })
})

describe('[USER] provisionOrganizationService', () => {
  beforeEach(() => {
    setupAuthUserMocked(userTest)
  })

  it('refuse', async () => {
    await expect(provisionOrganizationService(provisionParams)).rejects.toThrow(
      AuthorizationError
    )

    expect(organizationRepository.createOrganizationDao).not.toHaveBeenCalled()
  })
})

describe('[PUBLIC] provisionOrganizationService', () => {
  beforeEach(() => {
    setupAuthUserMocked(undefined)
  })

  it('refuse', async () => {
    await expect(provisionOrganizationService(provisionParams)).rejects.toThrow(
      AuthorizationError
    )

    expect(organizationRepository.createOrganizationDao).not.toHaveBeenCalled()
  })
})

describe('getOrganizationByDomainService', () => {
  it('[PUBLIC] rend l association servie par le domaine : la resolution precede toute session', async () => {
    setupAuthUserMocked(undefined)
    vi.mocked(
      organizationRepository.getOrganizationByDomainDao
    ).mockResolvedValue(provisionedOrganization)

    const organization = await getOrganizationByDomainService(
      provisionParams.domain
    )

    expect(organization?.id).toBe(ORGANIZATION_ID)
  })

  it('ne rend rien pour un domaine qu aucune association ne sert', async () => {
    setupAuthUserMocked(undefined)

    await expect(
      getOrganizationByDomainService('domaine-inconnu.fr')
    ).resolves.toBeUndefined()
  })

  it('ne touche pas la base pour un domaine vide', async () => {
    setupAuthUserMocked(undefined)

    await expect(getOrganizationByDomainService('')).resolves.toBeUndefined()
    expect(
      organizationRepository.getOrganizationByDomainDao
    ).not.toHaveBeenCalled()
  })
})

describe('updateOrganizationModulesService', () => {
  beforeEach(() => {
    vi.mocked(
      organizationRepository.updateOrganizationModulesDao
    ).mockResolvedValue(undefined)
    vi.mocked(getTranslations).mockResolvedValue(
      Object.assign((key: string) => key, {raw: () => []}) as never
    )
  })

  it('[SUPER_ADMIN] remplace les drapeaux de modules de l association', async () => {
    setupAuthUserMocked(userTestSuperAdmin)

    await updateOrganizationModulesService(ORGANIZATION_ID, ['vote', 'voirie'])

    expect(
      organizationRepository.updateOrganizationModulesDao
    ).toHaveBeenCalledWith(ORGANIZATION_ID, ['vote', 'voirie'])
  })

  it('[SUPER_ADMIN] accepte la liste vide : desactiver tout est une decision', async () => {
    setupAuthUserMocked(userTestSuperAdmin)

    await updateOrganizationModulesService(ORGANIZATION_ID, [])

    expect(
      organizationRepository.updateOrganizationModulesDao
    ).toHaveBeenCalledWith(ORGANIZATION_ID, [])
  })

  it('[SUPER_ADMIN] refuse une cle inconnue, sans rien persister', async () => {
    setupAuthUserMocked(userTestSuperAdmin)

    await expect(
      updateOrganizationModulesService(ORGANIZATION_ID, [
        'module-fictif',
      ] as never)
    ).rejects.toThrow()

    expect(
      organizationRepository.updateOrganizationModulesDao
    ).not.toHaveBeenCalled()
  })

  it('[USER] refuse', async () => {
    setupAuthUserMocked(userTest)

    await expect(
      updateOrganizationModulesService(ORGANIZATION_ID, ['vote'])
    ).rejects.toThrow(AuthorizationError)

    expect(
      organizationRepository.updateOrganizationModulesDao
    ).not.toHaveBeenCalled()
  })

  it('[PUBLIC] refuse', async () => {
    setupAuthUserMocked(undefined)

    await expect(
      updateOrganizationModulesService(ORGANIZATION_ID, ['vote'])
    ).rejects.toThrow(AuthorizationError)

    expect(
      organizationRepository.updateOrganizationModulesDao
    ).not.toHaveBeenCalled()
  })
})

describe('updateOrganizationModulesService — données de départ (s35a, s34, ADR 081)', () => {
  const STARTING_NAMES = messages.ClassifiedAdStartingCategories.names
  const VOIRIE_STATUSES = messages.VoirieStartingStatuses.names

  beforeEach(() => {
    vi.mocked(
      organizationRepository.updateOrganizationModulesDao
    ).mockResolvedValue(undefined)
    vi.mocked(createStartingCategoriesIfNoneTxnDao).mockResolvedValue(5)
    vi.mocked(getTranslations).mockImplementation((async (options: {
      namespace: string
    }) =>
      Object.assign((key: string) => key, {
        raw: (key: string) => {
          if (key !== 'names') return undefined
          return options.namespace === 'VoirieStartingStatuses'
            ? VOIRIE_STATUSES
            : STARTING_NAMES
        },
      })) as never)
  })

  it('[SUPER_ADMIN] activer annonces crée les cinq catégories de départ, sous le tenant visé, après l écriture des modules', async () => {
    setupAuthUserMocked(userTestSuperAdmin)
    const order: string[] = []
    let createdUnder: string | undefined
    vi.mocked(
      organizationRepository.updateOrganizationModulesDao
    ).mockImplementation(async () => {
      order.push('modules')
    })
    vi.mocked(createStartingCategoriesIfNoneTxnDao).mockImplementation(
      async () => {
        order.push('categories')
        createdUnder = scope.current
        return 5
      }
    )

    await updateOrganizationModulesService(ORGANIZATION_ID, ['annonces'])

    expect(getTranslations).toHaveBeenCalledWith({
      locale: 'fr',
      namespace: 'ClassifiedAdStartingCategories',
    })
    expect(createStartingCategoriesIfNoneTxnDao).toHaveBeenCalledTimes(1)
    expect(createStartingCategoriesIfNoneTxnDao).toHaveBeenCalledWith(
      ORGANIZATION_ID,
      'classified_ad',
      STARTING_NAMES
    )
    expect(STARTING_NAMES).toHaveLength(5)
    expect(createdUnder).toBe(ORGANIZATION_ID)
    expect(order).toEqual(['modules', 'categories'])
  })

  it('[SUPER_ADMIN] activer voirie crée les cinq statuts de départ du domaine voirie_status, sous le tenant visé', async () => {
    setupAuthUserMocked(userTestSuperAdmin)
    let createdUnder: string | undefined
    vi.mocked(createStartingCategoriesIfNoneTxnDao).mockImplementation(
      async () => {
        createdUnder = scope.current
        return 5
      }
    )

    await updateOrganizationModulesService(ORGANIZATION_ID, ['voirie'])

    expect(getTranslations).toHaveBeenCalledWith({
      locale: 'fr',
      namespace: 'VoirieStartingStatuses',
    })
    expect(createStartingCategoriesIfNoneTxnDao).toHaveBeenCalledTimes(1)
    expect(createStartingCategoriesIfNoneTxnDao).toHaveBeenCalledWith(
      ORGANIZATION_ID,
      'voirie_status',
      VOIRIE_STATUSES
    )
    expect(VOIRIE_STATUSES).toEqual([
      'Bon état',
      'À réparer',
      'Travaux en cours',
      'À remplacer',
      'Fait',
    ])
    expect(createdUnder).toBe(ORGANIZATION_ID)
  })

  it('[SUPER_ADMIN] activer les deux modules crée les données de chacun, dans son domaine', async () => {
    setupAuthUserMocked(userTestSuperAdmin)

    await updateOrganizationModulesService(ORGANIZATION_ID, [
      'voirie',
      'annonces',
    ])

    expect(createStartingCategoriesIfNoneTxnDao).toHaveBeenCalledWith(
      ORGANIZATION_ID,
      'classified_ad',
      STARTING_NAMES
    )
    expect(createStartingCategoriesIfNoneTxnDao).toHaveBeenCalledWith(
      ORGANIZATION_ID,
      'voirie_status',
      VOIRIE_STATUSES
    )
    expect(createStartingCategoriesIfNoneTxnDao).toHaveBeenCalledTimes(2)
  })

  it.each([[['vote']], [[]]] as const)(
    '[SUPER_ADMIN] sans module à données de départ (%j), rien n est créé',
    async (modules) => {
      setupAuthUserMocked(userTestSuperAdmin)

      await updateOrganizationModulesService(ORGANIZATION_ID, [...modules])

      expect(createStartingCategoriesIfNoneTxnDao).not.toHaveBeenCalled()
    }
  )

  it.each([
    ['[USER]', userTest],
    ['[PUBLIC]', undefined],
  ])('%s refuse avant toute écriture', async (_label, user) => {
    setupAuthUserMocked(user)

    await expect(
      updateOrganizationModulesService(ORGANIZATION_ID, ['annonces', 'voirie'])
    ).rejects.toThrow(AuthorizationError)

    expect(
      organizationRepository.updateOrganizationModulesDao
    ).not.toHaveBeenCalled()
    expect(createStartingCategoriesIfNoneTxnDao).not.toHaveBeenCalled()
  })
})
