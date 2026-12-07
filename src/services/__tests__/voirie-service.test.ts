import {beforeEach, describe, expect, it, vi} from 'vitest'

const scope = vi.hoisted(() => ({current: undefined as string | undefined}))
const storage = vi.hoisted(() => ({
  upload: vi.fn(),
  download: vi.fn(),
  delete: vi.fn(),
  list: vi.fn(),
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
vi.mock('@/db/repositories/voirie-repository', () => ({
  countVoirieItemsByStatusDao: vi.fn(),
  createVoirieItemAtEndTxnDao: vi.fn(),
  deleteVoirieItemAndRenumberTxnDao: vi.fn(),
  getVoirieItemByIdDao: vi.fn(),
  getVoiriePlanDao: vi.fn(),
  listVoirieItemsDao: vi.fn(),
  reorderVoirieItemsTxnDao: vi.fn(),
  replaceVoiriePlanTxnDao: vi.fn(),
  updateVoirieItemTxnDao: vi.fn(),
}))
vi.mock('@/db/repositories/association-category-repository', () => ({
  listActiveCategoriesDao: vi.fn(),
}))
vi.mock('@/lib/files/storage/storage-factory', () => ({
  createStorage: vi.fn(() => storage),
}))

import {listActiveCategoriesDao} from '@/db/repositories/association-category-repository'
import {
  createVoirieItemAtEndTxnDao,
  deleteVoirieItemAndRenumberTxnDao,
  getVoirieItemByIdDao,
  getVoiriePlanDao,
  listVoirieItemsDao,
  reorderVoirieItemsTxnDao,
  replaceVoiriePlanTxnDao,
  updateVoirieItemTxnDao,
} from '@/db/repositories/voirie-repository'

import {AuthorizationError} from '../errors/authorization-error'
import {NotFoundError} from '../errors/not-found-error'
import {ValidationError} from '../errors/validation-error'
import {TenantActionOverrides} from '../types/domain/action-matrix-types'
import {ActionIdConst} from '../types/domain/action-registry-types'
import {CONTENT_FILE_MAX_BYTES} from '../types/domain/content-file-types'
import {OrganizationRole} from '../types/domain/organization-types'
import {User} from '../types/domain/user-types'
import {
  canManageVoirieService,
  createVoirieItemService,
  deleteVoirieItemService,
  getPublicVoirieService,
  getVoirieForBureauService,
  getVoirieItemForBureauService,
  listVoirieStatusesService,
  reorderVoirieItemsService,
  replaceVoiriePlanService,
  updateVoirieItemService,
} from '../voirie-service'
import {setupAuthUserMocked} from './helper-service-test'
import {userTest, userTestSuperAdmin} from './service-test-data'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const OTHER_ORG_ID = '22222222-2222-4222-8222-222222222222'
const PATH_1 = '33333333-3333-4333-8333-333333333331'
const PATH_2 = '33333333-3333-4333-8333-333333333332'
const GATE_1 = '33333333-3333-4333-8333-333333333339'
const STATUS_ID = '44444444-4444-4444-8444-444444444444'
const OTHER_STATUS_ID = '55555555-5555-4555-8555-555555555555'
const NOW = new Date('2026-12-07T10:00:00Z')

const OLD_PLAN_KEY = `${ORG_ID}/voirie/${ORG_ID}/plan-old.png`

const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
])
const planFile = (bytes: Uint8Array = PNG_BYTES) =>
  new File([bytes as BlobPart], 'plan.png', {type: 'image/png'})

const withRole = (
  role: OrganizationRole,
  options: {
    organizationId?: string
    actionOverrides?: TenantActionOverrides
  } = {}
): User => ({
  ...userTest,
  organizations: [
    {
      id: 'membership',
      organizationId: options.organizationId ?? ORG_ID,
      userId: userTest.id,
      role,
      createdAt: new Date(),
    },
  ],
  ...(options.actionOverrides
    ? {actionOverrides: options.actionOverrides}
    : {}),
})

const boardWithoutVoirie = (): User =>
  withRole('board', {
    actionOverrides: {
      organizationId: ORG_ID,
      overrides: [
        {actionId: ActionIdConst.VOIRIE_MANAGE, role: 'board', allowed: false},
      ],
    },
  })

const itemRow = (
  id: string,
  kind: 'path' | 'gate',
  rank: number,
  overrides: Record<string, unknown> = {}
) => ({
  id,
  organizationId: ORG_ID,
  kind,
  name: `Élément ${id.slice(-1)}`,
  statusId: STATUS_ID,
  statusName: 'Bon état',
  message: null as string | null,
  rank,
  createdAt: NOW,
  updatedAt: NOW,
  ...overrides,
})

const statusRow = (id = STATUS_ID, name = 'Bon état') => ({
  id,
  organizationId: ORG_ID,
  domain: 'voirie_status',
  name,
  routingEmail: null,
  createdAt: NOW,
  deletedAt: null,
})

const itemInput = (overrides: Record<string, unknown> = {}) => ({
  organizationId: ORG_ID,
  kind: 'path' as const,
  name: 'Impasse des Fougères',
  statusId: STATUS_ID,
  message: 'Rénovation prévue le 12 janvier 2027',
  ...overrides,
})

const ALL_WRITES = () => [
  createVoirieItemAtEndTxnDao,
  updateVoirieItemTxnDao,
  deleteVoirieItemAndRenumberTxnDao,
  reorderVoirieItemsTxnDao,
  replaceVoiriePlanTxnDao,
]

beforeEach(() => {
  vi.clearAllMocks()
  scope.current = undefined
  storage.upload.mockResolvedValue({path: 'ok'})
  storage.delete.mockResolvedValue(undefined)
  vi.mocked(listVoirieItemsDao).mockResolvedValue([
    itemRow(PATH_1, 'path', 0),
    itemRow(GATE_1, 'gate', 0, {message: 'Portail à remplacer.'}),
    itemRow(PATH_2, 'path', 1, {statusName: 'À réparer'}),
  ])
  vi.mocked(getVoiriePlanDao).mockResolvedValue(undefined)
  vi.mocked(listActiveCategoriesDao).mockResolvedValue([statusRow()])
  vi.mocked(getVoirieItemByIdDao).mockResolvedValue(itemRow(PATH_1, 'path', 0))
  vi.mocked(createVoirieItemAtEndTxnDao).mockImplementation(async (input) => ({
    status: 'created',
    row: itemRow(PATH_2, input.kind, 2, input),
  }))
  vi.mocked(updateVoirieItemTxnDao).mockImplementation(
    async (_org, id, input) => ({
      status: 'updated',
      row: itemRow(id, input.kind, 0, input),
    })
  )
  vi.mocked(deleteVoirieItemAndRenumberTxnDao).mockResolvedValue(true)
  vi.mocked(reorderVoirieItemsTxnDao).mockResolvedValue(undefined)
  vi.mocked(replaceVoiriePlanTxnDao).mockImplementation(async (input) => ({
    previousKey: OLD_PLAN_KEY,
    plan: {...input, uploadedAt: NOW},
  }))
})

describe('[PUBLIC] getPublicVoirieService — la page publique (critère 2)', () => {
  it('lit sans session, sous le tenant, chemins puis portails dans l ordre du bureau', async () => {
    setupAuthUserMocked(undefined)
    let readUnder: string | undefined
    vi.mocked(listVoirieItemsDao).mockImplementation(async () => {
      readUnder = scope.current
      return [
        itemRow(PATH_1, 'path', 0),
        itemRow(PATH_2, 'path', 1, {
          statusName: 'À réparer',
          message: 'Ligne 1\nLigne 2',
        }),
        itemRow(GATE_1, 'gate', 0),
      ]
    })

    const page = await getPublicVoirieService(ORG_ID)

    expect(readUnder).toBe(ORG_ID)
    expect(page.paths).toEqual([
      {id: PATH_1, name: 'Élément 1', statusName: 'Bon état', message: null},
      {
        id: PATH_2,
        name: 'Élément 2',
        statusName: 'À réparer',
        message: 'Ligne 1\nLigne 2',
      },
    ])
    expect(page.gates.map((item) => item.id)).toEqual([GATE_1])
    expect(page.plan).toBeNull()
  })

  it('n expose ni rang, ni statut technique, ni date', async () => {
    setupAuthUserMocked(undefined)

    const page = await getPublicVoirieService(ORG_ID)

    for (const item of [...page.paths, ...page.gates]) {
      expect(Object.keys(item).sort()).toEqual(
        ['id', 'message', 'name', 'statusName'].sort()
      )
    }
  })

  it('rend le plan avec son adresse publique, son format et son poids', async () => {
    setupAuthUserMocked(undefined)
    vi.mocked(getVoiriePlanDao).mockResolvedValue({
      organizationId: ORG_ID,
      imageKey: OLD_PLAN_KEY,
      byteSize: 1_800_000,
      uploadedAt: NOW,
    })

    const page = await getPublicVoirieService(ORG_ID)

    expect(page.plan).toEqual({
      url: `/api/files/${OLD_PLAN_KEY}`,
      format: 'png',
      byteSize: 1_800_000,
    })
  })

  it('refuse un identifiant d association invalide sans lire', async () => {
    await expect(getPublicVoirieService('x')).rejects.toThrow()
    expect(listVoirieItemsDao).not.toHaveBeenCalled()
  })
})

describe.each([
  ['[ORGANIZATION OWNER]', () => withRole('owner')],
  ['[ORGANIZATION BOARD]', () => withRole('board')],
  ['[SUPER_ADMIN]', () => userTestSuperAdmin as User],
])('%s gère la voirie (critères 1 et 3)', (_label, user) => {
  beforeEach(() => {
    setupAuthUserMocked(user())
  })

  it('peut gérer la voirie', async () => {
    expect(await canManageVoirieService(ORG_ID)).toBe(true)
  })

  it('lit l écran du bureau : plan daté, chemins et portails avec statut et rang', async () => {
    vi.mocked(getVoiriePlanDao).mockResolvedValue({
      organizationId: ORG_ID,
      imageKey: OLD_PLAN_KEY,
      byteSize: 1_800_000,
      uploadedAt: NOW,
    })

    const view = await getVoirieForBureauService(ORG_ID)

    expect(view.plan).toEqual(
      expect.objectContaining({byteSize: 1_800_000, uploadedAt: NOW})
    )
    expect(view.paths.map((item) => [item.id, item.rank])).toEqual([
      [PATH_1, 0],
      [PATH_2, 1],
    ])
    expect(view.gates[0]).toEqual(
      expect.objectContaining({kind: 'gate', statusId: STATUS_ID})
    )
  })

  it('lit un élément à modifier, ou dit qu il est introuvable', async () => {
    const item = await getVoirieItemForBureauService({
      organizationId: ORG_ID,
      itemId: PATH_1,
    })
    expect(item).toEqual(expect.objectContaining({id: PATH_1, kind: 'path'}))

    vi.mocked(getVoirieItemByIdDao).mockResolvedValue(undefined)
    await expect(
      getVoirieItemForBureauService({organizationId: ORG_ID, itemId: PATH_1})
    ).rejects.toThrow(NotFoundError)
  })

  it('crée un élément en fin de sa liste, sous le tenant, message facultatif', async () => {
    let createdUnder: string | undefined
    vi.mocked(createVoirieItemAtEndTxnDao).mockImplementation(async (input) => {
      createdUnder = scope.current
      return {status: 'created', row: itemRow(PATH_2, input.kind, 2, input)}
    })

    const created = await createVoirieItemService(itemInput({message: '  '}))

    expect(createVoirieItemAtEndTxnDao).toHaveBeenCalledWith({
      organizationId: ORG_ID,
      kind: 'path',
      name: 'Impasse des Fougères',
      statusId: STATUS_ID,
      message: null,
    })
    expect(createdUnder).toBe(ORG_ID)
    expect(created).toEqual(
      expect.objectContaining({rank: 2, statusName: 'Bon état', message: null})
    )
  })

  it('modifie le statut et le message d un élément', async () => {
    vi.mocked(updateVoirieItemTxnDao).mockImplementation(
      async (_org, id, input) => ({
        status: 'updated',
        row: itemRow(id, input.kind, 0, {...input, statusName: 'À réparer'}),
      })
    )

    const updated = await updateVoirieItemService({
      ...itemInput({statusId: OTHER_STATUS_ID, message: 'Nids-de-poule'}),
      itemId: PATH_1,
    })

    expect(updateVoirieItemTxnDao).toHaveBeenCalledWith(ORG_ID, PATH_1, {
      kind: 'path',
      name: 'Impasse des Fougères',
      statusId: OTHER_STATUS_ID,
      message: 'Nids-de-poule',
    })
    expect(updated.statusName).toBe('À réparer')
  })

  it('dit introuvable un élément modifié ou supprimé qui n existe plus', async () => {
    vi.mocked(updateVoirieItemTxnDao).mockResolvedValue({status: 'not_found'})
    vi.mocked(deleteVoirieItemAndRenumberTxnDao).mockResolvedValue(false)

    await expect(
      updateVoirieItemService({...itemInput(), itemId: PATH_1})
    ).rejects.toThrow(NotFoundError)
    await expect(
      deleteVoirieItemService({organizationId: ORG_ID, itemId: PATH_1})
    ).rejects.toThrow(NotFoundError)
  })

  it('supprime un élément sous le tenant', async () => {
    await deleteVoirieItemService({organizationId: ORG_ID, itemId: PATH_1})

    expect(deleteVoirieItemAndRenumberTxnDao).toHaveBeenCalledWith(
      ORG_ID,
      PATH_1
    )
  })

  it('choix 11 / revue M1 — refuse un statut inactif (autre domaine, autre association, supprimé entre-temps), sans rien écrire', async () => {
    vi.mocked(createVoirieItemAtEndTxnDao).mockResolvedValue({
      status: 'inactive_status',
    })
    vi.mocked(updateVoirieItemTxnDao).mockResolvedValue({
      status: 'inactive_status',
    })

    await expect(
      createVoirieItemService(itemInput({statusId: OTHER_STATUS_ID}))
    ).rejects.toThrow(ValidationError)
    await expect(
      updateVoirieItemService({
        ...itemInput({statusId: OTHER_STATUS_ID}),
        itemId: PATH_1,
      })
    ).rejects.toThrow(ValidationError)
  })

  it('revue M1 — vérifie le statut dans la transaction d écriture, jamais par une lecture séparée', async () => {
    const scopes: (string | undefined)[] = []
    vi.mocked(createVoirieItemAtEndTxnDao).mockImplementation(async (input) => {
      scopes.push(scope.current)
      return {status: 'created', row: itemRow(PATH_2, input.kind, 2, input)}
    })
    vi.mocked(updateVoirieItemTxnDao).mockImplementation(
      async (_org, id, input) => {
        scopes.push(scope.current)
        return {status: 'updated', row: itemRow(id, input.kind, 0, input)}
      }
    )

    await createVoirieItemService(itemInput())
    await updateVoirieItemService({...itemInput(), itemId: PATH_1})

    expect(listActiveCategoriesDao).not.toHaveBeenCalled()
    expect(scopes).toEqual([ORG_ID, ORG_ID])
  })

  it('liste les statuts actifs pour le formulaire', async () => {
    vi.mocked(listActiveCategoriesDao).mockResolvedValue([
      statusRow(OTHER_STATUS_ID, 'À réparer'),
      statusRow(),
    ])

    expect(await listVoirieStatusesService(ORG_ID)).toEqual([
      {id: OTHER_STATUS_ID, name: 'À réparer'},
      {id: STATUS_ID, name: 'Bon état'},
    ])
  })

  it('réordonne une liste quand l ordre est exactement celle-ci', async () => {
    await reorderVoirieItemsService({
      organizationId: ORG_ID,
      kind: 'path',
      orderedIds: [PATH_2, PATH_1],
    })

    expect(reorderVoirieItemsTxnDao).toHaveBeenCalledWith(ORG_ID, 'path', [
      PATH_2,
      PATH_1,
    ])
  })

  it('refuse un ordre incomplet, mêlé ou étranger, sans rien écrire', async () => {
    for (const orderedIds of [
      [PATH_1],
      [PATH_1, PATH_2, GATE_1],
      [PATH_1, OTHER_STATUS_ID],
    ]) {
      await expect(
        reorderVoirieItemsService({
          organizationId: ORG_ID,
          kind: 'path',
          orderedIds,
        })
      ).rejects.toThrow(ValidationError)
    }
    expect(reorderVoirieItemsTxnDao).not.toHaveBeenCalled()
  })
})

describe('replaceVoiriePlanService — remplacer le plan (critère 3)', () => {
  beforeEach(() => {
    setupAuthUserMocked(withRole('board'))
  })

  it('écrit le nouveau fichier, remplace la ligne, puis efface l ancien — dans cet ordre', async () => {
    const order: string[] = []
    storage.upload.mockImplementation(async () => {
      order.push('upload')
      return {path: 'ok'}
    })
    vi.mocked(replaceVoiriePlanTxnDao).mockImplementation(async (input) => {
      order.push('row')
      return {previousKey: OLD_PLAN_KEY, plan: {...input, uploadedAt: NOW}}
    })
    storage.delete.mockImplementation(async () => {
      order.push('delete-old')
    })

    const result = await replaceVoiriePlanService(ORG_ID, planFile())

    expect(order).toEqual(['upload', 'row', 'delete-old'])
    const newKey = storage.upload.mock.calls[0][1] as string
    expect(newKey).toMatch(
      new RegExp(`^${ORG_ID}/voirie/${ORG_ID}/plan-[0-9a-f-]{36}\\.png$`)
    )
    expect(replaceVoiriePlanTxnDao).toHaveBeenCalledWith({
      organizationId: ORG_ID,
      imageKey: newKey,
      byteSize: PNG_BYTES.length,
    })
    expect(storage.delete).toHaveBeenCalledWith(OLD_PLAN_KEY)
    expect(result).toEqual({
      status: 'replaced',
      plan: {
        url: `/api/files/${newKey}`,
        format: 'png',
        byteSize: PNG_BYTES.length,
        uploadedAt: NOW,
      },
    })
  })

  it('n efface rien au premier dépôt', async () => {
    vi.mocked(replaceVoiriePlanTxnDao).mockImplementation(async (input) => ({
      previousKey: null,
      plan: {...input, uploadedAt: NOW},
    }))

    await replaceVoiriePlanService(ORG_ID, planFile())

    expect(storage.delete).not.toHaveBeenCalled()
  })

  it('efface le nouveau fichier et propage l erreur si la ligne échoue', async () => {
    vi.mocked(replaceVoiriePlanTxnDao).mockRejectedValue(new Error('db down'))

    await expect(replaceVoiriePlanService(ORG_ID, planFile())).rejects.toThrow(
      'db down'
    )

    const newKey = storage.upload.mock.calls[0][1]
    expect(storage.delete).toHaveBeenCalledWith(newKey)
    expect(storage.delete).not.toHaveBeenCalledWith(OLD_PLAN_KEY)
  })

  it('garde le succès quand l ancien fichier ne s efface pas (orphelin journalisé)', async () => {
    storage.delete.mockRejectedValue(new Error('disk'))

    const result = await replaceVoiriePlanService(ORG_ID, planFile())

    expect(result.status).toBe('replaced')
  })

  it('refuse un format qui n est pas une image PNG, JPEG ou WebP, avant toute écriture', async () => {
    const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37])

    const result = await replaceVoiriePlanService(ORG_ID, planFile(pdf))

    expect(result).toEqual({status: 'rejected', reason: 'format'})
    expect(storage.upload).not.toHaveBeenCalled()
    expect(replaceVoiriePlanTxnDao).not.toHaveBeenCalled()
  })

  it('refuse un plan de plus de 5 Mo avant toute écriture, et dit son poids', async () => {
    const heavy = new Uint8Array(CONTENT_FILE_MAX_BYTES.image + 1)
    heavy.set(PNG_BYTES)

    const result = await replaceVoiriePlanService(ORG_ID, planFile(heavy))

    expect(result).toEqual({
      status: 'rejected',
      reason: 'size',
      byteSize: CONTENT_FILE_MAX_BYTES.image + 1,
      maxBytes: CONTENT_FILE_MAX_BYTES.image,
    })
    expect(CONTENT_FILE_MAX_BYTES.image).toBe(5 * 1024 * 1024)
    expect(storage.upload).not.toHaveBeenCalled()
    expect(replaceVoiriePlanTxnDao).not.toHaveBeenCalled()
  })
})

describe.each([
  ['[PUBLIC]', () => undefined],
  ['[ORGANIZATION MEMBER]', () => withRole('member')],
  ['[BOARD WITHOUT voirie.manage]', boardWithoutVoirie],
  [
    '[OTHER ORGANIZATION OWNER]',
    () => withRole('owner', {organizationId: OTHER_ORG_ID}),
  ],
])('%s ne gère pas la voirie', (_label, user) => {
  beforeEach(() => {
    setupAuthUserMocked(user())
  })

  it('ne peut pas gérer la voirie', async () => {
    expect(await canManageVoirieService(ORG_ID)).toBe(false)
  })

  it('est refusé partout, avant toute lecture ou écriture', async () => {
    const attempts = [
      () => getVoirieForBureauService(ORG_ID),
      () =>
        getVoirieItemForBureauService({organizationId: ORG_ID, itemId: PATH_1}),
      () => createVoirieItemService(itemInput()),
      () => updateVoirieItemService({...itemInput(), itemId: PATH_1}),
      () => deleteVoirieItemService({organizationId: ORG_ID, itemId: PATH_1}),
      () =>
        reorderVoirieItemsService({
          organizationId: ORG_ID,
          kind: 'path',
          orderedIds: [PATH_2, PATH_1],
        }),
      () => replaceVoiriePlanService(ORG_ID, planFile()),
      () => listVoirieStatusesService(ORG_ID),
    ]
    for (const attempt of attempts) {
      await expect(attempt()).rejects.toThrow(AuthorizationError)
    }
    ALL_WRITES().forEach((dao) => expect(dao).not.toHaveBeenCalled())
    expect(listVoirieItemsDao).not.toHaveBeenCalled()
    expect(storage.upload).not.toHaveBeenCalled()
  })
})
