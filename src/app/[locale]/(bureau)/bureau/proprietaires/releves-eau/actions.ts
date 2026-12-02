'use server'

import {revalidatePath} from 'next/cache'
import {getTranslations} from 'next-intl/server'

import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {requireActionAuth} from '@/app/dal/user-dal'
import {MEMBER_PROFILES_ROUTE_PATTERN} from '@/components/features/member-profile/member-profile-paths'
import type {
  WaterReadingImportError,
  WaterReadingImportFormState,
} from '@/components/features/water-readings/import/water-reading-import-state'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {importWaterReadingsService} from '@/services/facades/water-reading-import-service-facade'
import {
  MEMBER_IMPORT_FILE_EXTENSION,
  MEMBER_IMPORT_MAX_FILE_BYTES,
} from '@/services/types/domain/member-import-types'
import type {ImportWaterReadingsResult} from '@/services/types/domain/water-reading-import-types'

type Translate = Awaited<ReturnType<typeof getTranslations>>

type FileRefusal = Extract<ImportWaterReadingsResult, {status: 'file_refused'}>

/**
 * La cause du refus : la phrase propre aux releves pour les colonnes, celles
 * du lecteur de s13 pour le reste.
 */
const refusalDetail = (
  t: Translate,
  tReader: Translate,
  refusal: FileRefusal
): string => {
  if (refusal.reason === 'missing_columns') return t('errors.missingColumns')
  const key = `errors.unreadable.${refusal.reason}`
  if (refusal.reason === 'too_many_lines') {
    return tReader(key, {max: refusal.maxLines ?? 0})
  }
  return tReader(key)
}

const failure = (
  error: WaterReadingImportError,
  message: string,
  extra: Partial<WaterReadingImportFormState> = {}
): WaterReadingImportFormState => ({success: false, error, message, ...extra})

const isCsvName = (name: string): boolean =>
  name.toLowerCase().endsWith(MEMBER_IMPORT_FILE_EXTENSION)

/**
 * Importe les releves d'eau du fichier (s17) : l'association est **celle du
 * domaine appele**, jamais lue du formulaire (ADR 003). La session est
 * rejouee ici, le role par le service. Toute erreur est rendue comme un
 * resultat, jamais levee vers l'ecran.
 */
export async function importWaterReadingsAction(
  _prevState?: WaterReadingImportFormState,
  formData?: FormData
): Promise<WaterReadingImportFormState> {
  const t = await getTranslations('BureauWaterReadingImport')
  const tReader = await getTranslations('AdminMemberImport')

  try {
    await requireActionAuth()
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return failure('forbidden', t('errors.forbidden'))
    }
    throw error
  }

  const file = formData?.get('file')
  if (!(file instanceof File) || file.name === '') {
    return failure('invalid_data', t('errors.invalidData'))
  }
  if (!isCsvName(file.name)) {
    return failure('file_type', t('errors.fileType'))
  }
  if (file.size > MEMBER_IMPORT_MAX_FILE_BYTES) {
    return failure('file_too_large', t('errors.fileTooLarge'))
  }

  const tenant = await requireCurrentTenantDal()
  try {
    const result = await importWaterReadingsService({
      organizationId: tenant.id,
      content: new Uint8Array(await file.arrayBuffer()),
      fileName: file.name,
    })
    if (result.status === 'file_refused') {
      return failure('file_unreadable', t('errors.nothingRecorded'), {
        title: t('errors.unreadableTitle'),
        detail: refusalDetail(t, tReader, result),
        nextStep: t('errors.chooseAnotherFile'),
      })
    }
    revalidatePath(MEMBER_PROFILES_ROUTE_PATTERN, 'layout')
    return {
      success: true,
      report: result.report,
      email: result.email,
      fileName: file.name,
      importedAt: new Date().toISOString(),
    }
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return failure('forbidden', t('errors.forbidden'))
    }
    revalidatePath(MEMBER_PROFILES_ROUTE_PATTERN, 'layout')
    return failure('failed', t('errors.failed'), {
      title: t('errors.failedTitle'),
    })
  }
}
