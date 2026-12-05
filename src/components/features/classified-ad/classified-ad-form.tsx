'use client'

import {zodResolver} from '@hookform/resolvers/zod'
import {AlertTriangle} from 'lucide-react'
import Link from 'next/link'
import {useTranslations} from 'next-intl'
import {type MouseEvent, type Ref, useEffect, useRef, useState} from 'react'
import {useForm, useWatch} from 'react-hook-form'

import {Alert, AlertDescription, AlertTitle} from '@/components/ui/alert'
import {Button} from '@/components/ui/button'
import {Card} from '@/components/ui/card'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import {Input} from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {Textarea} from '@/components/ui/textarea'
import {cn} from '@/lib/utils'
import type {PublicCategoryDTO} from '@/services/types/domain/association-category-types'
import {
  CLASSIFIED_AD_BODY_MAX_LENGTH,
  CLASSIFIED_AD_TITLE_MAX_LENGTH,
} from '@/services/types/domain/classified-ad-types'

import {
  CLASSIFIED_AD_FORM_FIELDS,
  type ClassifiedAdFormField,
  type ClassifiedAdFormState,
  type ClassifiedAdFormValues,
  CONTACT_GROUP_FIELD,
  createClassifiedAdFormSchema,
} from './classified-ad-form-validation'
import {CLASSIFIED_ADS_PAGE_PATH} from './classified-ad-paths'

export type ClassifiedAdFormAction = (
  state: ClassifiedAdFormState,
  formData: FormData
) => Promise<ClassifiedAdFormState>

/**
 * `submit` : un membre publie ; `resubmit` : il corrige une annonce rejetée ;
 * `board` : le bureau modifie puis accepte (s35b, écran F3). Le formulaire
 * reste le même — mêmes champs, mêmes règles — seuls les libellés changent.
 */
export type ClassifiedAdFormMode = 'submit' | 'resubmit' | 'board'

const EMPTY_VALUES: ClassifiedAdFormValues = {
  categoryId: '',
  title: '',
  body: '',
  contactPhone: '',
  contactEmail: '',
}

const fieldAnchorOf = (field: ClassifiedAdFormField) =>
  `classified-ad-field-${field}`

const FIELD_MESSAGE_CLASS = 'text-base font-medium'
const FIELD_INVALID_CLASS = 'aria-invalid:border-2'
const LABEL_CLASS = 'text-base font-medium'
const SUMMARY_FIELDS: readonly ClassifiedAdFormField[] = [
  'categoryId',
  'title',
  'body',
  CONTACT_GROUP_FIELD,
  'contactPhone',
  'contactEmail',
]

const toFormData = (values: ClassifiedAdFormValues) => {
  const formData = new FormData()
  for (const field of CLASSIFIED_AD_FORM_FIELDS) {
    formData.set(field, values[field] ?? '')
  }
  return formData
}

/**
 * Formulaire d'une petite annonce (design s35a, écran D) : catégorie, titre,
 * texte, et le groupe « Vos coordonnées dans l'annonce » — téléphone et email
 * vides par défaut, jamais pré-remplis depuis la fiche (D4), au moins l'un
 * des deux. **Aucun champ d'identité.** Le succès renvoie à la page des
 * annonces ; un échec technique garde la saisie (D3).
 */
export function ClassifiedAdForm({
  categories,
  action,
  mode = 'submit',
  initialValues = EMPTY_VALUES,
  cancelHref = CLASSIFIED_ADS_PAGE_PATH,
}: {
  categories: PublicCategoryDTO[]
  action: ClassifiedAdFormAction
  mode?: ClassifiedAdFormMode
  initialValues?: ClassifiedAdFormValues
  /** Où mène « Annuler » : la page des annonces, ou l'examen du bureau. */
  cancelHref?: string
}) {
  const t = useTranslations('ClassifiedAdFormPage')
  const isBoard = mode === 'board'
  const contactKey = isBoard ? 'board.contact' : 'fields.contact'
  const form = useForm<ClassifiedAdFormValues>({
    resolver: zodResolver(
      createClassifiedAdFormSchema(
        t,
        categories.map((category) => category.id)
      )
    ),
    defaultValues: initialValues,
    mode: 'onBlur',
    reValidateMode: 'onChange',
    shouldFocusError: false,
  })
  const {errors, isSubmitting} = form.formState
  const titleLength = useWatch({control: form.control, name: 'title'}).length
  const bodyLength = useWatch({control: form.control, name: 'body'}).length
  const summaryRef = useRef<HTMLDivElement>(null)
  const [summaryRequest, setSummaryRequest] = useState(0)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (summaryRequest > 0) summaryRef.current?.focus()
  }, [summaryRequest])

  const showSummary = () => setSummaryRequest((count) => count + 1)

  const onValid = async (values: ClassifiedAdFormValues) => {
    setFailed(false)
    try {
      const result = await action({status: 'idle'}, toFormData(values))
      if (result?.status === 'invalid') {
        for (const error of result.errors) {
          form.setError(error.field as keyof ClassifiedAdFormValues, {
            message: error.message,
          })
        }
        showSummary()
      } else if (result?.status === 'failed') {
        setFailed(true)
      }
    } catch {
      setFailed(true)
    }
  }

  const errorOf = (field: ClassifiedAdFormField): string | undefined =>
    (errors as Record<string, {message?: string} | undefined>)[field]?.message
  const invalidFields = SUMMARY_FIELDS.flatMap((field) => {
    const message = errorOf(field)
    return message ? [{field, message}] : []
  })
  const contactError = errorOf(CONTACT_GROUP_FIELD)

  return (
    <Card className="px-4 py-6 shadow-none sm:px-8">
      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(onValid, showSummary)}
          noValidate
          className="flex flex-col gap-6"
        >
          {summaryRequest > 0 && invalidFields.length > 0 && (
            <ErrorSummary
              ref={summaryRef}
              errors={invalidFields}
              onFocusField={(field) =>
                form.setFocus(
                  field === CONTACT_GROUP_FIELD ? 'contactPhone' : field
                )
              }
            />
          )}
          {failed && (
            <Alert variant="destructive" className="border-2">
              <AlertTriangle aria-hidden="true" />
              <AlertDescription className="text-base">
                {t('errors.generic')}
              </AlertDescription>
            </Alert>
          )}

          <FormField
            control={form.control}
            name="categoryId"
            render={({field}) => (
              <FormItem id={fieldAnchorOf('categoryId')}>
                <FormLabel className={LABEL_CLASS}>
                  {t('fields.categoryId.label')}
                </FormLabel>
                <Select
                  value={field.value === '' ? undefined : field.value}
                  onValueChange={field.onChange}
                >
                  <FormControl>
                    <SelectTrigger
                      ref={field.ref}
                      onBlur={field.onBlur}
                      className={FIELD_INVALID_CLASS}
                    >
                      <SelectValue
                        placeholder={t('fields.categoryId.placeholder')}
                      />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {categories.map((category) => (
                      <SelectItem
                        key={category.id}
                        value={category.id}
                        className="text-[17px]"
                      >
                        {category.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage className={FIELD_MESSAGE_CLASS} />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="title"
            render={({field}) => (
              <FormItem id={fieldAnchorOf('title')}>
                <FormLabel className={LABEL_CLASS}>
                  {t('fields.title.label')}
                </FormLabel>
                <FormControl>
                  <Input className={FIELD_INVALID_CLASS} {...field} />
                </FormControl>
                <Counter
                  count={titleLength}
                  max={CLASSIFIED_AD_TITLE_MAX_LENGTH}
                />
                <FormMessage className={FIELD_MESSAGE_CLASS} />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="body"
            render={({field}) => (
              <FormItem id={fieldAnchorOf('body')}>
                <FormLabel className={LABEL_CLASS}>
                  {t('fields.body.label')}
                </FormLabel>
                <FormControl>
                  <Textarea
                    rows={6}
                    className={`min-h-36 resize-y text-[17px] ${FIELD_INVALID_CLASS}`}
                    {...field}
                  />
                </FormControl>
                <Counter
                  count={bodyLength}
                  max={CLASSIFIED_AD_BODY_MAX_LENGTH}
                />
                <FormMessage className={FIELD_MESSAGE_CLASS} />
              </FormItem>
            )}
          />

          <fieldset
            id={fieldAnchorOf(CONTACT_GROUP_FIELD)}
            aria-describedby={`${fieldAnchorOf(CONTACT_GROUP_FIELD)}-help`}
            className={cn(
              'flex flex-col gap-4 rounded-md border p-4',
              contactError && 'border-destructive border-2'
            )}
          >
            <legend className="px-1 text-base font-semibold">
              {t(`${contactKey}.legend`)}
            </legend>
            {contactError ? (
              <p
                id={`${fieldAnchorOf(CONTACT_GROUP_FIELD)}-help`}
                className="text-destructive-text text-base font-medium"
              >
                {contactError}
              </p>
            ) : (
              <p
                id={`${fieldAnchorOf(CONTACT_GROUP_FIELD)}-help`}
                className="text-muted-foreground text-base"
              >
                {t(`${contactKey}.help`)}
              </p>
            )}
            <FormField
              control={form.control}
              name="contactPhone"
              render={({field}) => (
                <FormItem id={fieldAnchorOf('contactPhone')}>
                  <FormLabel className={LABEL_CLASS}>
                    {t('fields.contactPhone.label')}
                  </FormLabel>
                  <FormControl>
                    <Input
                      type="tel"
                      autoComplete="off"
                      className={FIELD_INVALID_CLASS}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage className={FIELD_MESSAGE_CLASS} />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="contactEmail"
              render={({field}) => (
                <FormItem id={fieldAnchorOf('contactEmail')}>
                  <FormLabel className={LABEL_CLASS}>
                    {t('fields.contactEmail.label')}
                  </FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      autoComplete="off"
                      className={FIELD_INVALID_CLASS}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage className={FIELD_MESSAGE_CLASS} />
                </FormItem>
              )}
            />
          </fieldset>

          {isBoard ? (
            <div className="border-t" />
          ) : (
            <p className="border-t pt-6 text-base">{t('review')}</p>
          )}

          <div className="flex flex-col gap-3 sm:flex-row">
            <Button
              type="submit"
              disabled={isSubmitting}
              className="h-14 w-full text-base sm:h-12 sm:w-auto"
            >
              <SubmitLabel mode={mode} pending={isSubmitting} />
            </Button>
            <Button
              asChild
              variant="outline"
              className="h-14 w-full text-base sm:h-12 sm:w-auto"
            >
              <Link href={cancelHref}>{t('cancel')}</Link>
            </Button>
          </div>
        </form>
      </Form>
    </Card>
  )
}

/** Compteur de caractères (§3.9). */
function Counter({count, max}: {count: number; max: number}) {
  const t = useTranslations('ClassifiedAdFormPage.fields')

  return (
    <p className="text-muted-foreground text-right text-[14px] tabular-nums">
      {t('counter', {count, max})}
    </p>
  )
}

/**
 * Les deux libellés superposés : la largeur du bouton est celle du plus long,
 * l'état `disabled` dit l'envoi en cours (D3).
 */
function SubmitLabel({
  mode,
  pending,
}: {
  mode: ClassifiedAdFormMode
  pending: boolean
}) {
  const t = useTranslations(`ClassifiedAdFormPage.${mode}`)

  return (
    <span className="grid">
      <span
        aria-hidden={pending}
        className={`[grid-area:1/1] ${pending ? 'invisible' : ''}`}
      >
        {t('idle')}
      </span>
      <span
        aria-hidden={!pending}
        className={`[grid-area:1/1] ${pending ? '' : 'invisible'}`}
      >
        {t('pending')}
      </span>
    </span>
  )
}

function ErrorSummary({
  ref,
  errors,
  onFocusField,
}: {
  ref: Ref<HTMLDivElement>
  errors: {field: ClassifiedAdFormField; message: string}[]
  onFocusField: (field: ClassifiedAdFormField) => void
}) {
  const t = useTranslations('ClassifiedAdFormPage.summary')

  const focusField =
    (field: ClassifiedAdFormField) =>
    (event: MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault()
      onFocusField(field)
    }

  return (
    <Alert
      ref={ref}
      tabIndex={-1}
      variant="destructive"
      className="border-destructive border-2 [&>svg]:size-5"
    >
      <AlertTriangle aria-hidden="true" />
      <AlertTitle className="text-destructive-text line-clamp-none text-base font-bold">
        {t('title', {count: errors.length})}
      </AlertTitle>
      <AlertDescription className="text-foreground text-base">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          {errors.map(({field, message}) => (
            <li key={field}>
              <a
                href={`#${fieldAnchorOf(field)}`}
                onClick={focusField(field)}
                className="text-destructive-text underline underline-offset-4"
              >
                {message}
              </a>
            </li>
          ))}
        </ul>
        <p>{t('kept')}</p>
      </AlertDescription>
    </Alert>
  )
}
