'use client'

import {zodResolver} from '@hookform/resolvers/zod'
import {AlertTriangle, Info} from 'lucide-react'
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
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import {Input} from '@/components/ui/input'
import {RadioGroup, RadioGroupItem} from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {Textarea} from '@/components/ui/textarea'
import {cn} from '@/lib/utils'
import {
  VOIRIE_ITEM_KINDS,
  VOIRIE_ITEM_MESSAGE_MAX_LENGTH,
  VOIRIE_ITEM_NAME_MAX_LENGTH,
  type VoirieStatusOptionDTO,
} from '@/services/types/domain/voirie-types'

import {
  createVoirieItemFormSchema,
  VOIRIE_ITEM_FORM_FIELDS,
  type VoirieItemFormField,
  type VoirieItemFormState,
  type VoirieItemFormValues,
} from './voirie-form-validation'

export type VoirieItemFormAction = (
  state: VoirieItemFormState,
  formData: FormData
) => Promise<VoirieItemFormState>

const VOIRIE_PATH = '/bureau/voirie'
const STATUSES_PATH = '/bureau/voirie/statuts'

const EMPTY_VALUES: VoirieItemFormValues = {
  kind: 'path',
  name: '',
  statusId: '',
  message: '',
}

const FIELD_MESSAGE_CLASS = 'text-base font-medium'
const FIELD_INVALID_CLASS = 'aria-invalid:border-2'
const LABEL_CLASS = 'text-base font-medium'

const fieldAnchorOf = (field: VoirieItemFormField) => `voirie-field-${field}`

/**
 * Formulaire d'un chemin ou d'un portail (design s34, ecran E) : type, nom,
 * statut, message facultatif (A3). Une page, pas un `dialog`. Les erreurs
 * s'ecrivent dans un resume ancre (cible du focus) et sous chaque champ ; un
 * echec technique garde la saisie. Le succes renvoie a la liste.
 */
export function VoirieItemForm({
  statuses,
  action,
  mode = 'create',
  itemId,
  initialValues = EMPTY_VALUES,
}: {
  statuses: VoirieStatusOptionDTO[]
  action: VoirieItemFormAction
  mode?: 'create' | 'edit'
  itemId?: string
  initialValues?: VoirieItemFormValues
}) {
  const t = useTranslations('BureauVoirieFormPage')
  const form = useForm<VoirieItemFormValues>({
    resolver: zodResolver(
      createVoirieItemFormSchema(
        t,
        statuses.map((status) => status.id)
      )
    ),
    defaultValues: initialValues,
    mode: 'onBlur',
    reValidateMode: 'onChange',
    shouldFocusError: false,
  })
  const {errors, isSubmitting} = form.formState
  const nameLength = useWatch({control: form.control, name: 'name'}).length
  const messageLength = useWatch({
    control: form.control,
    name: 'message',
  }).length
  const summaryRef = useRef<HTMLDivElement>(null)
  const [summaryRequest, setSummaryRequest] = useState(0)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (summaryRequest > 0) summaryRef.current?.focus()
  }, [summaryRequest])

  const showSummary = () => setSummaryRequest((count) => count + 1)

  const onValid = async (values: VoirieItemFormValues) => {
    setFailed(false)
    const formData = new FormData()
    for (const field of VOIRIE_ITEM_FORM_FIELDS) {
      formData.set(field, values[field] ?? '')
    }
    if (itemId) formData.set('itemId', itemId)

    try {
      const result = await action({status: 'idle'}, formData)
      if (result?.status === 'invalid') {
        for (const error of result.errors) {
          form.setError(error.field, {message: error.message})
        }
        showSummary()
      } else if (result?.status === 'failed') {
        setFailed(true)
      }
    } catch (error) {
      if (isRedirect(error)) throw error
      setFailed(true)
    }
  }

  const invalidFields = VOIRIE_ITEM_FORM_FIELDS.flatMap((field) => {
    const message = errors[field]?.message
    return message ? [{field, message}] : []
  })

  return (
    <div className="flex flex-col gap-6">
      {statuses.length === 0 && (
        <Alert className="bg-muted">
          <Info aria-hidden="true" />
          <AlertDescription className="text-foreground text-base">
            <p>
              {t('noStatus.before')}{' '}
              <Link
                href={STATUSES_PATH}
                className="underline underline-offset-4"
              >
                {t('noStatus.link')}
              </Link>
              {t('noStatus.after')}
            </p>
          </AlertDescription>
        </Alert>
      )}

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
                onFocusField={(field) => form.setFocus(field)}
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
              name="kind"
              render={({field}) => (
                <FormItem id={fieldAnchorOf('kind')}>
                  <FormLabel className={LABEL_CLASS}>
                    {t('fields.kind.label')}
                  </FormLabel>
                  <FormControl>
                    <RadioGroup
                      value={field.value}
                      onValueChange={field.onChange}
                      className="flex flex-col gap-3 sm:flex-row sm:gap-6"
                    >
                      {VOIRIE_ITEM_KINDS.map((kind) => (
                        <label
                          key={kind}
                          className="flex min-h-11 items-center gap-3 text-[17px]"
                        >
                          <RadioGroupItem value={kind} />
                          {t(`fields.kind.options.${kind}`)}
                        </label>
                      ))}
                    </RadioGroup>
                  </FormControl>
                  <FormDescription className="text-base">
                    {mode === 'edit'
                      ? t(`fields.kind.moveHelp.${initialValues.kind}`)
                      : t('fields.kind.help')}
                  </FormDescription>
                  <FormMessage className={FIELD_MESSAGE_CLASS} />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="name"
              render={({field}) => (
                <FormItem id={fieldAnchorOf('name')}>
                  <FormLabel className={LABEL_CLASS}>
                    {t('fields.name.label')}
                  </FormLabel>
                  <FormDescription className="text-base">
                    {t('fields.name.help')}
                  </FormDescription>
                  <FormControl>
                    <Input className={FIELD_INVALID_CLASS} {...field} />
                  </FormControl>
                  <Counter
                    count={nameLength}
                    max={VOIRIE_ITEM_NAME_MAX_LENGTH}
                  />
                  <FormMessage className={FIELD_MESSAGE_CLASS} />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="statusId"
              render={({field}) => (
                <FormItem id={fieldAnchorOf('statusId')}>
                  <FormLabel className={LABEL_CLASS}>
                    {t('fields.statusId.label')}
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
                          placeholder={
                            statuses.length === 0
                              ? t('fields.statusId.empty')
                              : t('fields.statusId.placeholder')
                          }
                        />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {statuses.map((status) => (
                        <SelectItem
                          key={status.id}
                          value={status.id}
                          className="text-[17px]"
                        >
                          {status.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription className="text-base">
                    {statuses.length > 0 &&
                      `${t('fields.statusId.help', {
                        names: statuses.map((status) => status.name).join(', '),
                      })} `}
                    <Link
                      href={STATUSES_PATH}
                      className="underline underline-offset-4"
                    >
                      {t('fields.statusId.helpLink')}
                    </Link>
                  </FormDescription>
                  <FormMessage className={FIELD_MESSAGE_CLASS} />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="message"
              render={({field}) => (
                <FormItem id={fieldAnchorOf('message')}>
                  <FormLabel className={LABEL_CLASS}>
                    {t('fields.message.label')}
                    <span className="text-muted-foreground font-normal">
                      {' — '}
                      {t('fields.message.optional')}
                    </span>
                  </FormLabel>
                  <FormDescription className="text-base">
                    {t('fields.message.help')}
                  </FormDescription>
                  <FormControl>
                    <Textarea
                      rows={5}
                      className={`min-h-32 resize-y text-[17px] ${FIELD_INVALID_CLASS}`}
                      {...field}
                    />
                  </FormControl>
                  <Counter
                    count={messageLength}
                    max={VOIRIE_ITEM_MESSAGE_MAX_LENGTH}
                  />
                  <FormMessage className={FIELD_MESSAGE_CLASS} />
                </FormItem>
              )}
            />

            <div className="flex flex-col gap-3 border-t pt-6 sm:flex-row">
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
                <Link href={VOIRIE_PATH}>{t('cancel')}</Link>
              </Button>
            </div>
          </form>
        </Form>
      </Card>
    </div>
  )
}

/** `redirect()` d'une Server Action leve : on la laisse passer. */
const isRedirect = (error: unknown): boolean =>
  typeof (error as {digest?: unknown})?.digest === 'string' &&
  (error as {digest: string}).digest.startsWith('NEXT_REDIRECT')

/**
 * Compteur de caracteres (§3.9) : en `--destructive-text` au depassement
 * seulement, avec le nombre de caracteres de trop ecrit.
 */
function Counter({count, max}: {count: number; max: number}) {
  const t = useTranslations('BureauVoirieFormPage.fields')
  const over = count - max

  return (
    <div className="flex flex-col items-end gap-1 text-[14px] tabular-nums">
      <p
        className={cn(
          over > 0 ? 'text-destructive-text' : 'text-muted-foreground'
        )}
      >
        {t('counter', {count, max})}
      </p>
      {over > 0 && (
        <p className="text-destructive-text">{t('over', {count: over})}</p>
      )}
    </div>
  )
}

/** Les deux libelles superposes : la largeur du bouton est celle du plus long. */
function SubmitLabel({
  mode,
  pending,
}: {
  mode: 'create' | 'edit'
  pending: boolean
}) {
  const t = useTranslations(`BureauVoirieFormPage.${mode}`)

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
  errors: {field: VoirieItemFormField; message: string}[]
  onFocusField: (field: VoirieItemFormField) => void
}) {
  const t = useTranslations('BureauVoirieFormPage.summary')

  const focusField =
    (field: VoirieItemFormField) => (event: MouseEvent<HTMLAnchorElement>) => {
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
      </AlertDescription>
    </Alert>
  )
}
