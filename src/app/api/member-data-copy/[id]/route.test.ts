import {Readable} from 'node:stream'

import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/app/dal/tenant-dal', () => ({getCurrentTenantDal: vi.fn()}))
vi.mock('@/services/facades/member-data-copy-service-facade', () => ({
  openMemberDataCopyArchiveService: vi.fn(),
}))

import {getCurrentTenantDal} from '@/app/dal/tenant-dal'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {NotFoundError} from '@/services/errors/not-found-error'
import {UnauthenticatedError} from '@/services/errors/unauthenticated-error'
import {ValidationParsedZodError} from '@/services/errors/validation-error'
import {openMemberDataCopyArchiveService} from '@/services/facades/member-data-copy-service-facade'

import {GET} from './route'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const GEN = '22222222-2222-4222-8222-222222222222'

const tenant = {
  id: ORG_ID,
  name: 'ASL Rives Vertes',
  slug: 'rives-vertes',
  domain: 'rives-vertes.test',
  enabledModules: [],
  logoKey: null,
  faviconKey: null,
}

const call = (id = GEN) =>
  GET(new Request(`http://localhost/api/member-data-copy/${id}`), {
    params: Promise.resolve({id}),
  })

const expectEmpty = async (response: Response) => {
  expect(response.headers.get('Content-Type')).not.toBe('application/zip')
  expect(response.headers.get('Content-Disposition')).toBeNull()
  expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff')
  expect(response.headers.get('Cache-Control')).toBe('no-store')
  expect(await response.text()).toBe('')
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getCurrentTenantDal).mockResolvedValue(tenant)
})

describe('GET /api/member-data-copy/[id] — la copie en flux (s40, choix 7)', () => {
  it('sans association pour le domaine : 404, sans appel au service', async () => {
    vi.mocked(getCurrentTenantDal).mockResolvedValue(undefined)

    const response = await call()

    expect(response.status).toBe(404)
    await expectEmpty(response)
    expect(openMemberDataCopyArchiveService).not.toHaveBeenCalled()
  })

  it('sans session : 401', async () => {
    vi.mocked(openMemberDataCopyArchiveService).mockRejectedValue(
      new UnauthenticatedError()
    )

    const response = await call()

    expect(response.status).toBe(401)
    await expectEmpty(response)
  })

  it.each([
    ['droit refusé', new AuthorizationError()],
    [
      'autre compte, copie du bureau par un membre, expirée ou pas prête',
      new NotFoundError(),
    ],
    [
      'identifiant invalide',
      new ValidationParsedZodError({issues: []} as never),
    ],
  ])('%s : 404', async (_label, error) => {
    vi.mocked(openMemberDataCopyArchiveService).mockRejectedValue(error)

    const response = await call()

    expect(response.status).toBe(404)
    await expectEmpty(response)
  })

  it('passe au service le tenant du domaine et l’identifiant de la copie', async () => {
    vi.mocked(openMemberDataCopyArchiveService).mockRejectedValue(
      new NotFoundError()
    )

    await call('pas-un-uuid')

    expect(openMemberDataCopyArchiveService).toHaveBeenCalledWith(
      ORG_ID,
      'pas-un-uuid'
    )
  })

  it('succès : un flux non bufferisé, en-têtes exacts', async () => {
    vi.mocked(openMemberDataCopyArchiveService).mockResolvedValue({
      stream: Readable.from([Buffer.from('PK'), Buffer.from('-zip')]),
      byteSize: 6,
      fileName: 'copie-donnees-2026-12-09.zip',
    })

    const response = await call()

    expect(response.status).toBe(200)
    expect(response.body).toBeInstanceOf(ReadableStream)
    expect(response.headers.get('Content-Type')).toBe('application/zip')
    expect(response.headers.get('Content-Length')).toBe('6')
    expect(response.headers.get('Content-Disposition')).toBe(
      'attachment; filename="copie-donnees-2026-12-09.zip"'
    )
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(await response.text()).toBe('PK-zip')
  })
})
