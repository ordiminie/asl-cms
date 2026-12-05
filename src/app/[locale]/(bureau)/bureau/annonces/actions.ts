'use server'

import {revalidatePath} from 'next/cache'
import {redirect} from 'next/navigation'
import {getTranslations} from 'next-intl/server'

import {getClassifiedAdCategoriesForBoardDal} from '@/app/dal/classified-ad-dal'
import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import {requireActionAuth} from '@/app/dal/user-dal'
import {
  CLASSIFIED_AD_FORM_FIELDS,
  type ClassifiedAdFormField,
  type ClassifiedAdFormState,
  createClassifiedAdFormSchema,
} from '@/components/features/classified-ad/classified-ad-form-validation'
import {
  BUREAU_CLASSIFIED_ADS_PATH,
  bureauDecisionPathOf,
  CLASSIFIED_ADS_PAGE_PATH,
  type ClassifiedAdDecisionNotice,
  ClassifiedAdDecisionNoticeConst,
} from '@/components/features/classified-ad/classified-ad-paths'
import {
  type AcceptClassifiedAdResult,
  createRejectionReasonSchema,
  type RejectClassifiedAdState,
} from '@/components/features/classified-ad/classified-ad-rejection-validation'
import type {DeleteMyClassifiedAdResult} from '@/components/features/classified-ad/delete-my-classified-ad-button'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {ValidationError} from '@/services/errors/validation-error'
import {
  acceptClassifiedAdService,
  deleteClassifiedAdService,
  editAndAcceptClassifiedAdService,
  rejectClassifiedAdService,
} from '@/services/facades/classified-ad-service-facade'
import type {ClassifiedAdDecisionResult} from '@/services/types/domain/classified-ad-types'

/**
 * Server Actions de la modération des petites annonces (s35b). Chacune passe
 * d'abord la garde du module (ADR 010, ADR 081), puis rejoue le contrôle de
 * session avant la façade — le service revérifie `annonce.manage`. Une
 * décision réussie revalide les pages des membres et du bureau, puis renvoie
 * sur la file (E3) ; une annonce déjà traitée renvoie sur la file avec
 * l'erreur E3. Un refus ou un échec est rendu, jamais levé. Aucun email.
 */

const readField = (formData: FormData, key: string): string =>
  formData.get(key)?.toString() ?? ''

const revalidateClassifiedAdScreens = () => {
  revalidatePath(CLASSIFIED_ADS_PAGE_PATH)
  revalidatePath(BUREAU_CLASSIFIED_ADS_PATH, 'layout')
}

type Translator = Awaited<ReturnType<typeof getTranslations>>

const failureMessageOf = (error: unknown, t: Translator): string =>
  error instanceof AuthorizationError
    ? t('errors.forbidden')
    : t('errors.failed')

/** Retour sur la file : la décision prise, ou l'erreur « déjà traitée ». */
const redirectAfterDecision = (
  result: ClassifiedAdDecisionResult,
  adId: string,
  decided: ClassifiedAdDecisionNotice
): never => {
  revalidateClassifiedAdScreens()
  redirect(
    result.status === 'decided'
      ? bureauDecisionPathOf(decided, adId)
      : bureauDecisionPathOf(ClassifiedAdDecisionNoticeConst.ALREADY_DECIDED)
  )
}

/** « Accepter telle quelle » (critère 1) : l'annonce est publiée. */
export async function acceptClassifiedAdAction(
  adId: string
): Promise<AcceptClassifiedAdResult> {
  const tenant = await requireEnabledModuleDal('annonces')
  const t = await getTranslations('BureauClassifiedAdsPage')

  let result: ClassifiedAdDecisionResult
  try {
    await requireActionAuth()
    result = await acceptClassifiedAdService(tenant.id, adId)
  } catch (error) {
    return {status: 'error', message: failureMessageOf(error, t)}
  }

  return redirectAfterDecision(
    result,
    adId,
    ClassifiedAdDecisionNoticeConst.ACCEPTED
  )
}

/**
 * « Rejeter l'annonce » (critère 1) : le motif est obligatoire. L'identifiant
 * est lié par la page (`bind`).
 */
export async function rejectClassifiedAdAction(
  adId: string,
  _prevState: RejectClassifiedAdState,
  formData: FormData
): Promise<RejectClassifiedAdState> {
  const tenant = await requireEnabledModuleDal('annonces')
  const t = await getTranslations('BureauClassifiedAdsPage')
  const tDialog = await getTranslations('BureauClassifiedAdsPage.rejectDialog')

  const reason = readField(formData, 'reason')
  const validation = createRejectionReasonSchema(tDialog).safeParse({reason})
  if (!validation.success) {
    return {status: 'invalid', message: validation.error.issues[0].message}
  }

  let result: ClassifiedAdDecisionResult
  try {
    await requireActionAuth()
    result = await rejectClassifiedAdService({
      organizationId: tenant.id,
      adId,
      reason: validation.data.reason,
    })
  } catch (error) {
    return {status: 'error', message: failureMessageOf(error, t)}
  }

  return redirectAfterDecision(
    result,
    adId,
    ClassifiedAdDecisionNoticeConst.REJECTED
  )
}

/**
 * « Accepter avec ces modifications » (critère 1, écran F3) : les mêmes
 * champs et les mêmes règles que le formulaire du membre, parmi les
 * catégories actives lues par le bureau (choix 7).
 */
export async function editAndAcceptClassifiedAdAction(
  adId: string,
  _prevState: ClassifiedAdFormState,
  formData: FormData
): Promise<ClassifiedAdFormState> {
  const tenant = await requireEnabledModuleDal('annonces')
  const t = await getTranslations('ClassifiedAdFormPage')

  let result: ClassifiedAdDecisionResult
  try {
    await requireActionAuth()
    const categories = await getClassifiedAdCategoriesForBoardDal(tenant.id)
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
        status: 'invalid',
        errors: validation.error.issues.map((issue) => ({
          field: issue.path[0] as ClassifiedAdFormField,
          message: issue.message,
        })),
      }
    }

    result = await editAndAcceptClassifiedAdService({
      organizationId: tenant.id,
      adId,
      ...validation.data,
    })
  } catch (error) {
    if (error instanceof ValidationError) {
      return {
        status: 'invalid',
        errors: [
          {field: 'categoryId', message: t('validation.categoryRequired')},
        ],
      }
    }
    return {status: 'failed'}
  }

  return redirectAfterDecision(
    result,
    adId,
    ClassifiedAdDecisionNoticeConst.ACCEPTED
  )
}

/**
 * Le bureau supprime une annonce, publiée ou en attente (critère 3, F4) :
 * suppression physique ; avec la suppression par son auteur, la seule façon
 * dont une annonce quitte la page — aucune expiration.
 */
export async function deleteClassifiedAdAction(
  adId: string
): Promise<DeleteMyClassifiedAdResult> {
  const tenant = await requireEnabledModuleDal('annonces')
  const t = await getTranslations('BureauClassifiedAdsPage')

  try {
    await requireActionAuth()
    const result = await deleteClassifiedAdService(tenant.id, adId)
    if (result.status === 'already_decided') {
      revalidateClassifiedAdScreens()
      return {status: 'error', message: t('decision.alreadyDecided')}
    }
  } catch (error) {
    return {
      status: 'error',
      message:
        error instanceof AuthorizationError
          ? t('errors.forbidden')
          : t('errors.deleteFailed'),
    }
  }

  revalidateClassifiedAdScreens()
  return {status: 'deleted'}
}
