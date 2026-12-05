'use server'

import {revalidatePath} from 'next/cache'
import {getTranslations} from 'next-intl/server'

import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import {requireActionAuth} from '@/app/dal/user-dal'
import {
  CLASSIFIED_ADS_PAGE_PATH,
  NEW_CLASSIFIED_AD_PATH,
} from '@/components/features/classified-ad/classified-ad-paths'
import {
  CATEGORY_FORM_FIELDS,
  type CategoryActionResult,
  type CategoryDeleteResult,
  type CategoryFormField,
  createCategoryFormSchema,
} from '@/components/features/incident-report/category-form-validation'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {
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
 * Server Actions des catégories des petites annonces (s35a, écran G), sur le
 * patron des catégories de documents partagés (s31) : le domaine
 * `classified_ad`, **sans adresse de routage**.
 *
 * Chacune passe d'abord la garde du module (ADR 010, ADR 081), puis rejoue
 * le contrôle de session avant la façade — le service revérifie
 * `annonce.manage` — et revalide après le succès seulement. Plafond et
 * doublon sont rendus comme des résultats, jamais levés.
 */

const readField = (formData: FormData, key: string): string =>
  formData.get(key)?.toString() ?? ''

const CATEGORIES_PATH = '/bureau/annonces/categories'

const revalidateCategoryScreens = () => {
  revalidatePath(CATEGORIES_PATH)
  revalidatePath(CLASSIFIED_ADS_PAGE_PATH)
  revalidatePath(NEW_CLASSIFIED_AD_PATH)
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

const saveCategory = async (
  formData: FormData,
  save: (values: {
    organizationId: string
    name: string
    routingEmail: string
  }) => Promise<{name: string}>
): Promise<CategoryActionResult> => {
  const tenant = await requireEnabledModuleDal('annonces')
  const t = await getTranslations('BureauClassifiedAdCategoriesPage')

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
    revalidateCategoryScreens()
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

/** « Ajouter une catégorie ». La 11ᵉ est refusée (critère 2). */
export async function createClassifiedAdCategoryAction(
  _prevState: CategoryActionResult | undefined,
  formData: FormData
): Promise<CategoryActionResult> {
  return saveCategory(formData, (values) =>
    createAssociationCategoryService({
      ...values,
      domain: CategoryDomainConst.CLASSIFIED_AD,
    })
  )
}

/** « Enregistrer la catégorie » depuis le `dialog` de modification. */
export async function updateClassifiedAdCategoryAction(
  _prevState: CategoryActionResult | undefined,
  formData: FormData
): Promise<CategoryActionResult> {
  return saveCategory(formData, (values) =>
    updateAssociationCategoryService({
      ...values,
      domain: CategoryDomainConst.CLASSIFIED_AD,
      categoryId: readField(formData, 'categoryId'),
    })
  )
}

/**
 * Supprime une catégorie (logiquement) : elle n'est plus proposée aux
 * membres, les annonces publiées restent en ligne sous son nom.
 */
export async function deleteClassifiedAdCategoryAction(
  categoryId: string
): Promise<CategoryDeleteResult> {
  const tenant = await requireEnabledModuleDal('annonces')
  const t = await getTranslations('BureauClassifiedAdCategoriesPage')

  try {
    await requireActionAuth()

    await deleteAssociationCategoryService({
      organizationId: tenant.id,
      domain: CategoryDomainConst.CLASSIFIED_AD,
      categoryId,
    })
    revalidateCategoryScreens()
    return {status: 'deleted'}
  } catch (error) {
    return toFailure(error, t)
  }
}
