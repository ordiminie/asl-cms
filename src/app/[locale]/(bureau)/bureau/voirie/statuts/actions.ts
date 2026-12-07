'use server'

import {revalidatePath, updateTag} from 'next/cache'
import {getTranslations} from 'next-intl/server'

import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import {requireActionAuth} from '@/app/dal/user-dal'
import {voirieTag} from '@/app/dal/voirie-dal'
import {
  CATEGORY_FORM_FIELDS,
  type CategoryActionResult,
  type CategoryDeleteResult,
  type CategoryFormField,
  createCategoryFormSchema,
} from '@/components/features/incident-report/category-form-validation'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {
  CategoryInUseError,
  CategoryLimitReachedError,
  DuplicateCategoryNameError,
} from '@/services/errors/category-errors'
import {
  createAssociationCategoryService,
  deleteAssociationCategoryService,
  updateAssociationCategoryService,
} from '@/services/facades/association-category-service-facade'
import {CategoryDomainConst} from '@/services/types/domain/association-category-types'

/**
 * Server Actions des statuts de la voirie (s34, ecran F), sur le patron des
 * categories des petites annonces : le domaine `voirie_status`, **sans
 * adresse de routage**.
 *
 * Chacune passe d'abord la garde du module (ADR 010), puis rejoue le controle
 * de session avant la facade — le service reverifie `voirie.manage`. Apres le
 * succes : revalidation des ecrans du bureau **et** `updateTag(voirieTag)`,
 * car renommer ou supprimer un statut change la page publique. Plafond,
 * doublon et statut encore porte (A2) sont rendus comme des resultats.
 */

const STATUSES_PATH = '/bureau/voirie/statuts'
const VOIRIE_PATH = '/bureau/voirie'

const readField = (formData: FormData, key: string): string =>
  formData.get(key)?.toString() ?? ''

const afterChange = (organizationId: string) => {
  revalidatePath(STATUSES_PATH)
  revalidatePath(VOIRIE_PATH)
  updateTag(voirieTag(organizationId))
}

type Translator = Awaited<ReturnType<typeof getTranslations>>

const toFailure = (
  error: unknown,
  t: Translator
): CategoryActionResult & CategoryDeleteResult => ({
  status: 'error',
  message:
    error instanceof AuthorizationError
      ? t('errors.forbidden')
      : t('errors.failed'),
})

const saveStatus = async (
  formData: FormData,
  save: (values: {
    organizationId: string
    name: string
    routingEmail: string
  }) => Promise<{name: string}>
): Promise<CategoryActionResult> => {
  const tenant = await requireEnabledModuleDal('voirie')
  const t = await getTranslations('BureauVoirieStatusesPage')

  try {
    await requireActionAuth()

    const validation = createCategoryFormSchema(t).safeParse({
      ...Object.fromEntries(
        CATEGORY_FORM_FIELDS.map((field) => [field, readField(formData, field)])
      ),
      routingEmail: '',
    })
    if (!validation.success) {
      return {
        status: 'invalid',
        errors: validation.error.issues.map((issue) => ({
          field: issue.path[0] as CategoryFormField,
          message: issue.message,
        })),
      }
    }

    const saved = await save({organizationId: tenant.id, ...validation.data})
    afterChange(tenant.id)
    return {status: 'saved', name: saved.name}
  } catch (error) {
    if (error instanceof CategoryLimitReachedError) {
      return {status: 'limit_reached', max: error.max}
    }
    if (error instanceof DuplicateCategoryNameError) {
      return {
        status: 'invalid',
        errors: [{field: 'name', message: t('validation.duplicate')}],
      }
    }
    return toFailure(error, t)
  }
}

/** « Ajouter un statut ». Le 11ᵉ est refuse. */
export async function createVoirieStatusAction(
  _prevState: CategoryActionResult | undefined,
  formData: FormData
): Promise<CategoryActionResult> {
  return saveStatus(formData, (values) =>
    createAssociationCategoryService({
      ...values,
      domain: CategoryDomainConst.VOIRIE_STATUS,
    })
  )
}

/** Renomme un statut : la page publique suit. */
export async function updateVoirieStatusAction(
  _prevState: CategoryActionResult | undefined,
  formData: FormData
): Promise<CategoryActionResult> {
  return saveStatus(formData, (values) =>
    updateAssociationCategoryService({
      ...values,
      domain: CategoryDomainConst.VOIRIE_STATUS,
      categoryId: readField(formData, 'categoryId'),
    })
  )
}

/**
 * Supprime un statut que plus aucun element ne porte. Un statut encore porte
 * est refuse (A2) : le message dit combien d'elements le portent.
 */
export async function deleteVoirieStatusAction(
  categoryId: string
): Promise<CategoryDeleteResult> {
  const tenant = await requireEnabledModuleDal('voirie')
  const t = await getTranslations('BureauVoirieStatusesPage')

  try {
    await requireActionAuth()

    await deleteAssociationCategoryService({
      organizationId: tenant.id,
      domain: CategoryDomainConst.VOIRIE_STATUS,
      categoryId,
    })
    afterChange(tenant.id)
    return {status: 'deleted'}
  } catch (error) {
    if (error instanceof CategoryInUseError) {
      return {
        status: 'error',
        message: t('errors.inUse', {count: error.usageCount}),
      }
    }
    return toFailure(error, t)
  }
}
