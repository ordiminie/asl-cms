import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({revalidatePath: vi.fn()}))
vi.mock('@/app/dal/tenant-dal', () => ({requireCurrentTenantDal: vi.fn()}))
vi.mock('@/app/dal/user-dal', () => ({requireActionAuth: vi.fn()}))
vi.mock('@/services/facades/water-reading-import-service-facade', () => ({
  importWaterReadingsService: vi.fn(),
}))
vi.mock('next-intl/server', async () => {
  const messages = (await import('../../../../../../../messages/fr.json'))
    .default

  return {
    getTranslations:
      async (namespace: string) =>
      (key: string, values?: Record<string, unknown>) => {
        const text = [
          ...namespace.split('.'),
          ...key.split('.'),
        ].reduce<unknown>(
          (node, part) => (node as Record<string, unknown>)?.[part],
          messages
        ) as string
        return values ? `${text} ${JSON.stringify(values)}` : text
      },
  }
})

import {revalidatePath} from 'next/cache'

import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {requireActionAuth} from '@/app/dal/user-dal'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {importWaterReadingsService} from '@/services/facades/water-reading-import-service-facade'
import {MEMBER_IMPORT_MAX_FILE_BYTES} from '@/services/types/domain/member-import-types'
import {WaterReadingImportReportDTO} from '@/services/types/domain/water-reading-import-types'

import {importWaterReadingsAction} from './actions'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'
const OTHER_ID = '22222222-2222-4222-8222-222222222222'

const REPORT: WaterReadingImportReportDTO = {
  linesRead: 1,
  linesImported: 1,
  linesRejected: 0,
  membersConcerned: 1,
  readingsRecorded: 2,
  readingsAlreadyPresent: 0,
  metersRecorded: 1,
  period: {from: '2026-01-10', to: '2026-07-10'},
  estimatedReadings: 0,
  rejections: [],
  parcelMismatches: [],
  unownedReadings: [],
}

const csvFile = (name = 'releves-eau-2027.csv') =>
  new File(['N° compteur;Index 10/01/2026\nM1;1\n'], name, {type: 'text/csv'})

const form = (
  file: File | null = csvFile(),
  extra: Record<string, string> = {}
) => {
  const formData = new FormData()
  if (file) formData.set('file', file)
  for (const [key, value] of Object.entries(extra)) formData.set(key, value)
  return formData
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireCurrentTenantDal).mockResolvedValue({
    id: TENANT_ID,
    name: 'Rives Vertes',
  } as never)
  vi.mocked(requireActionAuth).mockResolvedValue({} as never)
  vi.mocked(importWaterReadingsService).mockResolvedValue({
    status: 'imported',
    report: REPORT,
    email: {status: 'sent', recipients: 3},
  })
})

describe('importWaterReadingsAction (s17)', () => {
  it('importe pour l’association du domaine, jamais celle du formulaire', async () => {
    const state = await importWaterReadingsAction(
      undefined,
      form(csvFile(), {organizationId: OTHER_ID})
    )

    expect(requireActionAuth).toHaveBeenCalled()
    expect(importWaterReadingsService).toHaveBeenCalledWith({
      organizationId: TENANT_ID,
      content: expect.any(Uint8Array),
      fileName: 'releves-eau-2027.csv',
    })
    expect(state).toMatchObject({
      success: true,
      report: REPORT,
      email: {status: 'sent', recipients: 3},
      fileName: 'releves-eau-2027.csv',
      importedAt: expect.any(String),
    })
    expect(revalidatePath).toHaveBeenCalledWith(
      '/[locale]/(bureau)/bureau/proprietaires',
      'layout'
    )
  })

  it('un rôle refusé par le service : rendu, jamais levé', async () => {
    vi.mocked(importWaterReadingsService).mockRejectedValue(
      new AuthorizationError('non')
    )

    const state = await importWaterReadingsAction(undefined, form())

    expect(state).toMatchObject({success: false, error: 'forbidden'})
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('sans session : refusé, rien n’est importé', async () => {
    vi.mocked(requireActionAuth).mockRejectedValue(new AuthorizationError())

    const state = await importWaterReadingsAction(undefined, form())

    expect(state).toMatchObject({success: false, error: 'forbidden'})
    expect(importWaterReadingsService).not.toHaveBeenCalled()
  })

  it('refuse un formulaire sans fichier', async () => {
    const state = await importWaterReadingsAction(undefined, form(null))

    expect(state).toMatchObject({success: false, error: 'invalid_data'})
    expect(importWaterReadingsService).not.toHaveBeenCalled()
  })

  it('refuse un fichier qui n’est pas un .csv', async () => {
    const state = await importWaterReadingsAction(
      undefined,
      form(csvFile('releves.xlsx'))
    )

    expect(state).toMatchObject({success: false, error: 'file_type'})
    expect(importWaterReadingsService).not.toHaveBeenCalled()
  })

  it('refuse un fichier de plus de 16 Mo', async () => {
    const file = csvFile()
    Object.defineProperty(file, 'size', {
      value: MEMBER_IMPORT_MAX_FILE_BYTES + 1,
    })

    const state = await importWaterReadingsAction(undefined, form(file))

    expect(state).toMatchObject({success: false, error: 'file_too_large'})
    expect(importWaterReadingsService).not.toHaveBeenCalled()
  })

  it('colonnes manquantes : la phrase des relevés et « aucun relevé enregistré » (1d)', async () => {
    vi.mocked(importWaterReadingsService).mockResolvedValue({
      status: 'file_refused',
      reason: 'missing_columns',
      missingColumns: ['N° compteur'],
    })

    const state = await importWaterReadingsAction(undefined, form())

    expect(state).toMatchObject({
      success: false,
      error: 'file_unreadable',
      title: 'Le fichier ne peut pas être lu.',
      detail:
        'Il manque la colonne « N° compteur », ou aucune colonne « Index jj/mm/aaaa ».',
      message: 'Aucun relevé n’a été enregistré.',
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('fichier illisible : la phrase du lecteur de s13', async () => {
    vi.mocked(importWaterReadingsService).mockResolvedValue({
      status: 'file_refused',
      reason: 'unclosed_quote',
    })

    const state = await importWaterReadingsAction(undefined, form())

    expect(state.detail).toBe(
      'Un guillemet n’est jamais refermé : le fichier est mal formé.'
    )
  })

  it('arrêt en cours : relancer le même fichier termine (1e)', async () => {
    vi.mocked(importWaterReadingsService).mockRejectedValue(
      new Error('coupure')
    )

    const state = await importWaterReadingsAction(undefined, form())

    expect(state).toMatchObject({
      success: false,
      error: 'failed',
      title: 'L’import s’est arrêté en cours de route.',
    })
    expect(revalidatePath).toHaveBeenCalled()
  })
})
