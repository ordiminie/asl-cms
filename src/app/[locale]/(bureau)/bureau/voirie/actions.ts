'use server'

import {updateTag} from 'next/cache'
import {redirect} from 'next/navigation'
import {getTranslations} from 'next-intl/server'

import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import {requireActionAuth} from '@/app/dal/user-dal'
import {listVoirieStatusesDal, voirieTag} from '@/app/dal/voirie-dal'
import {
  createVoirieItemFormSchema,
  VOIRIE_ITEM_FORM_FIELDS,
  type VoirieItemFormField,
  type VoirieItemFormState,
  type VoirieItemFormValues,
} from '@/components/features/voirie/voirie-form-validation'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {NotFoundError} from '@/services/errors/not-found-error'
import {ValidationError} from '@/services/errors/validation-error'
import {
  createVoirieItemService,
  deleteVoirieItemService,
  reorderVoirieItemsService,
  replaceVoiriePlanService,
  updateVoirieItemService,
} from '@/services/facades/voirie-service-facade'
import type {
  BureauVoiriePlanDTO,
  VoirieItemKind,
} from '@/services/types/domain/voirie-types'
import {formatFileWeight} from '@/services/types/domain/water-analysis-types'

/**
 * Server Actions de l'ecran « Voirie » du bureau (s34, ecrans C a E).
 *
 * Chacune passe d'abord la garde du module (ADR 010 : desactive, rien n'est
 * atteignable), puis rejoue le controle de session avant la facade — le
 * service reverifie l'autorisation. `voirieTag` est invalide **apres** le
 * succes seulement. Un refus est rendu comme un resultat traduit, jamais
 * leve.
 */

export type VoirieActionResult =
  {status: 'ok'} | {status: 'error'; message: string}

export type VoiriePlanActionResult =
  | {status: 'replaced'; plan: BureauVoiriePlanDTO}
  | {status: 'error'; message: string}

const errorsOf = () => getTranslations('BureauVoiriePage.errors')

/**
 * Ecrit l'ordre d'**une** liste (chemins ou portails). Souris et clavier
 * empruntent ce seul chemin.
 */
export async function reorderVoirieItemsAction(
  kind: VoirieItemKind,
  orderedIds: string[]
): Promise<VoirieActionResult> {
  const tenant = await requireEnabledModuleDal('voirie')
  const t = await errorsOf()

  try {
    await requireActionAuth()
    await reorderVoirieItemsService({
      organizationId: tenant.id,
      kind,
      orderedIds,
    })
  } catch (error) {
    return {
      status: 'error',
      message:
        error instanceof AuthorizationError
          ? t('forbidden')
          : t('reorderFailed'),
    }
  }

  updateTag(voirieTag(tenant.id))
  return {status: 'ok'}
}

/**
 * Depose ou remplace le plan des voiries (critere 3). Un refus (format,
 * poids) n'ecrit rien et dit pourquoi ; le poids ecrit est celui du fichier
 * recu, la limite celle reellement appliquee.
 */
export async function replaceVoiriePlanAction(
  formData: FormData
): Promise<VoiriePlanActionResult> {
  const tenant = await requireEnabledModuleDal('voirie')
  const t = await errorsOf()

  const file = formData.get('file')
  if (!(file instanceof File) || file.size === 0) {
    return {status: 'error', message: t('missingFile')}
  }

  try {
    await requireActionAuth()
    const result = await replaceVoiriePlanService(tenant.id, file)

    if (result.status === 'rejected') {
      return {
        status: 'error',
        message:
          result.reason === 'size'
            ? t('tooLarge', {
                size: formatFileWeight(result.byteSize),
                limit: formatFileWeight(result.maxBytes),
              })
            : t('format'),
      }
    }

    updateTag(voirieTag(tenant.id))
    return {status: 'replaced', plan: result.plan}
  } catch (error) {
    return {
      status: 'error',
      message:
        error instanceof AuthorizationError
          ? t('forbidden')
          : t('uploadFailed'),
    }
  }
}

const VOIRIE_PATH = '/bureau/voirie'
const FAILED: VoirieItemFormState = {status: 'failed'}

const readField = (formData: FormData, key: string): string =>
  formData.get(key)?.toString() ?? ''

type ValidatedItem =
  | {ok: true; organizationId: string; values: VoirieItemFormValues}
  | {ok: false; state: VoirieItemFormState}

/**
 * Socle commun de la creation et de la modification : garde du module
 * (d'abord), session, statuts actifs offerts, validation serveur des seuls
 * champs du formulaire — un rang ou une association glisses ne sont jamais
 * lus.
 */
const validateItemForm = async (formData: FormData): Promise<ValidatedItem> => {
  const tenant = await requireEnabledModuleDal('voirie')
  let statuses: {id: string}[]
  try {
    await requireActionAuth()
    statuses = await listVoirieStatusesDal(tenant.id)
  } catch {
    return {ok: false, state: FAILED}
  }

  const t = await getTranslations('BureauVoirieFormPage')
  const validation = createVoirieItemFormSchema(
    t,
    statuses.map((status) => status.id)
  ).safeParse(
    Object.fromEntries(
      VOIRIE_ITEM_FORM_FIELDS.map((field) => [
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
          field: issue.path[0] as VoirieItemFormField,
          message: issue.message,
        })),
      },
    }
  }
  return {ok: true, organizationId: tenant.id, values: validation.data}
}

/** Un statut refuse par le service (supprime entre-temps) : une erreur du champ. */
const toWriteFailure = async (error: unknown): Promise<VoirieItemFormState> => {
  if (!(error instanceof ValidationError)) return FAILED
  const t = await getTranslations('BureauVoirieFormPage')
  return {
    status: 'invalid',
    errors: [{field: 'statusId', message: t('validation.statusRequired')}],
  }
}

/**
 * « Ajouter a la liste » (critere 1) : l'element prend la derniere place de
 * sa liste. Succes : invalidation, puis retour a la liste qui le dit —
 * `redirect` **hors du `try`**, il leve `NEXT_REDIRECT`.
 */
export async function createVoirieItemAction(
  _state: VoirieItemFormState,
  formData: FormData
): Promise<VoirieItemFormState> {
  const validated = await validateItemForm(formData)
  if (!validated.ok) return validated.state

  let itemId: string
  try {
    const created = await createVoirieItemService({
      organizationId: validated.organizationId,
      ...validated.values,
    })
    itemId = created.id
  } catch (error) {
    return toWriteFailure(error)
  }

  updateTag(voirieTag(validated.organizationId))
  redirect(`${VOIRIE_PATH}?enregistre=${itemId}`)
}

/**
 * « Enregistrer les modifications » (critere 1). Un element supprime
 * entre-temps renvoie a la liste, qui le dit.
 */
export async function updateVoirieItemAction(
  _state: VoirieItemFormState,
  formData: FormData
): Promise<VoirieItemFormState> {
  const validated = await validateItemForm(formData)
  if (!validated.ok) return validated.state

  const itemId = readField(formData, 'itemId')
  let notFound = false
  try {
    await updateVoirieItemService({
      organizationId: validated.organizationId,
      itemId,
      ...validated.values,
    })
  } catch (error) {
    if (!(error instanceof NotFoundError)) return toWriteFailure(error)
    notFound = true
  }

  if (notFound) redirect(`${VOIRIE_PATH}?statut=introuvable`)
  updateTag(voirieTag(validated.organizationId))
  redirect(`${VOIRIE_PATH}?enregistre=${itemId}`)
}

export type DeleteVoirieItemResult = {status: 'error'; message: string}

/** Supprime un element (E3), definitivement ; sa liste est renumerotee. */
export async function deleteVoirieItemAction(
  itemId: string
): Promise<DeleteVoirieItemResult> {
  const tenant = await requireEnabledModuleDal('voirie')

  try {
    await requireActionAuth()
    await deleteVoirieItemService({organizationId: tenant.id, itemId})
  } catch {
    const t = await getTranslations('BureauVoirieFormPage.errors')
    return {status: 'error', message: t('deleteFailed')}
  }

  updateTag(voirieTag(tenant.id))
  redirect(`${VOIRIE_PATH}?statut=supprime`)
}
