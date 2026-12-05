'use server'

import {revalidatePath} from 'next/cache'
import {redirect} from 'next/navigation'
import {getTranslations} from 'next-intl/server'

import {getMyClassifiedAdCategoriesDal} from '@/app/dal/classified-ad-dal'
import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import {requireActionAuth} from '@/app/dal/user-dal'
import {
  CLASSIFIED_AD_FORM_FIELDS,
  type ClassifiedAdFormField,
  type ClassifiedAdFormState,
  type ClassifiedAdFormValues,
  createClassifiedAdFormSchema,
} from '@/components/features/classified-ad/classified-ad-form-validation'
import {
  CLASSIFIED_AD_SENT_PATH,
  CLASSIFIED_ADS_PAGE_PATH,
} from '@/components/features/classified-ad/classified-ad-paths'
import type {DeleteMyClassifiedAdResult} from '@/components/features/classified-ad/delete-my-classified-ad-button'
import {ValidationError} from '@/services/errors/validation-error'
import {
  deleteMyClassifiedAdService,
  resubmitMyClassifiedAdService,
  submitMyClassifiedAdService,
} from '@/services/facades/classified-ad-service-facade'

/**
 * L'auteur supprime une de ses annonces, quel que soit son statut (s35a,
 * critère 3). Ordre : garde du module (ADR 010, ADR 081) -> session -> façade
 * (la fiche se résout par la session, ADR 049) -> revalidation après le
 * succès seulement. Un échec est rendu, jamais levé.
 */
export async function deleteMyClassifiedAdAction(
  adId: string
): Promise<DeleteMyClassifiedAdResult> {
  const tenant = await requireEnabledModuleDal('annonces')
  const t = await getTranslations('ClassifiedAdsPage')

  try {
    await requireActionAuth()
    await deleteMyClassifiedAdService(tenant.id, adId)
  } catch {
    return {status: 'error', message: t('mine.deleteFailed')}
  }

  revalidatePath(CLASSIFIED_ADS_PAGE_PATH)
  return {status: 'deleted'}
}

const FAILED: ClassifiedAdFormState = {status: 'failed'}

const readField = (formData: FormData, key: string): string =>
  formData.get(key)?.toString() ?? ''

type ValidatedAd =
  | {ok: true; organizationId: string; values: ClassifiedAdFormValues}
  | {ok: false; state: ClassifiedAdFormState}

/**
 * Le socle commun de la soumission et de la correction : garde du module
 * (d'abord), session, catégories offertes, validation serveur des seuls
 * champs du formulaire — un `memberId` glissé n'est jamais lu.
 */
const validateAdForm = async (formData: FormData): Promise<ValidatedAd> => {
  const tenant = await requireEnabledModuleDal('annonces')
  try {
    await requireActionAuth()
  } catch {
    return {ok: false, state: FAILED}
  }

  const t = await getTranslations('ClassifiedAdFormPage')
  const categories = await getMyClassifiedAdCategoriesDal()
  if (!categories) return {ok: false, state: FAILED}

  const validation = createClassifiedAdFormSchema(
    t,
    categories.map((category) => category.id)
  ).safeParse(
    Object.fromEntries(
      CLASSIFIED_AD_FORM_FIELDS.map((field) => [
        field,
        readField(formData, field),
      ])
    )
  )
  if (!validation.success) {
    return {
      ok: false,
      state: {
        status: 'invalid',
        errors: validation.error.issues.map((issue) => ({
          field: issue.path[0] as ClassifiedAdFormField,
          message: issue.message,
        })),
      },
    }
  }
  return {ok: true, organizationId: tenant.id, values: validation.data}
}

/** Une catégorie refusée par le service (supprimée entre-temps) : un champ. */
const toWriteFailure = async (
  error: unknown
): Promise<ClassifiedAdFormState> => {
  if (!(error instanceof ValidationError)) return FAILED
  const t = await getTranslations('ClassifiedAdFormPage')
  return {
    status: 'invalid',
    errors: [{field: 'categoryId', message: t('validation.categoryRequired')}],
  }
}

/**
 * Un membre soumet une annonce (s35a, critère 1) : elle est écrite en attente
 * de modération, au nom de sa fiche ; retour à la page des annonces.
 */
export async function submitMyClassifiedAdAction(
  _prevState: ClassifiedAdFormState,
  formData: FormData
): Promise<ClassifiedAdFormState> {
  const validated = await validateAdForm(formData)
  if (!validated.ok) return validated.state

  try {
    await submitMyClassifiedAdService({
      organizationId: validated.organizationId,
      ...validated.values,
    })
  } catch (error) {
    return toWriteFailure(error)
  }

  revalidatePath(CLASSIFIED_ADS_PAGE_PATH)
  redirect(CLASSIFIED_AD_SENT_PATH)
}

/**
 * L'auteur corrige une annonce rejetée et la renvoie (D2) : elle repasse en
 * attente. L'identifiant est lié par la page (`bind`), la propriété est
 * vérifiée par le service.
 */
export async function resubmitMyClassifiedAdAction(
  adId: string,
  _prevState: ClassifiedAdFormState,
  formData: FormData
): Promise<ClassifiedAdFormState> {
  const validated = await validateAdForm(formData)
  if (!validated.ok) return validated.state

  try {
    await resubmitMyClassifiedAdService({
      organizationId: validated.organizationId,
      adId,
      ...validated.values,
    })
  } catch (error) {
    return toWriteFailure(error)
  }

  revalidatePath(CLASSIFIED_ADS_PAGE_PATH)
  redirect(CLASSIFIED_AD_SENT_PATH)
}
