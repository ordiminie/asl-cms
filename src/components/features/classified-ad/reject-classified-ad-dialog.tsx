'use client'

import {zodResolver} from '@hookform/resolvers/zod'
import {AlertTriangle} from 'lucide-react'
import {useTranslations} from 'next-intl'
import {useState} from 'react'
import {useForm, useWatch} from 'react-hook-form'

import {Alert, AlertDescription, AlertTitle} from '@/components/ui/alert'
import {Button} from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import {Textarea} from '@/components/ui/textarea'
import {CLASSIFIED_AD_REJECTION_REASON_MAX_LENGTH} from '@/services/types/domain/classified-ad-types'

import {
  createRejectionReasonSchema,
  type RejectClassifiedAdAction,
  type RejectionReasonValues,
} from './classified-ad-rejection-validation'

const REASON_FIELD_ID = 'classified-ad-rejection-reason'
const BUTTON_CLASS = 'h-14 w-full text-base sm:h-11 sm:w-auto'

/**
 * « Rejeter » (s35b, écran F2) : un `dialog` à un champ, le motif, obligatoire
 * et compté sur 500. Rejeter n'est pas irréversible (l'auteur corrige et
 * renvoie) : bouton `default`, pas `destructive`. Sous 640 px, ancré en bas,
 * boutons empilés, le principal en premier (§3.11). Le succès renvoie sur la
 * file ; une erreur garde le `dialog` ouvert.
 */
export function RejectClassifiedAdDialog({
  title,
  rejectAction,
}: {
  title: string
  rejectAction: RejectClassifiedAdAction
}) {
  const t = useTranslations('BureauClassifiedAdsPage')
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className={BUTTON_CLASS}>
          {t('review.reject')}
        </Button>
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className="max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:rounded-t-lg"
      >
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">
            {t('rejectDialog.title', {title})}
          </DialogTitle>
        </DialogHeader>
        {open && (
          <RejectionForm
            rejectAction={rejectAction}
            onCancel={() => setOpen(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function RejectionForm({
  rejectAction,
  onCancel,
}: {
  rejectAction: RejectClassifiedAdAction
  onCancel: () => void
}) {
  const t = useTranslations('BureauClassifiedAdsPage.rejectDialog')
  const tErrors = useTranslations('BureauClassifiedAdsPage.errors')
  const form = useForm<RejectionReasonValues>({
    resolver: zodResolver(createRejectionReasonSchema(t)),
    defaultValues: {reason: ''},
    mode: 'onBlur',
    reValidateMode: 'onChange',
  })
  const {errors, isSubmitting} = form.formState
  const [submitted, setSubmitted] = useState(false)
  const [failure, setFailure] = useState<string>()
  const reasonLength = useWatch({control: form.control, name: 'reason'}).length

  const onValid = async (values: RejectionReasonValues) => {
    setFailure(undefined)
    const formData = new FormData()
    formData.set('reason', values.reason)
    try {
      const result = await rejectAction({status: 'idle'}, formData)
      if (result?.status === 'invalid') {
        form.setError('reason', {message: result.message})
      } else if (result?.status === 'error') {
        setFailure(result.message)
      }
    } catch {
      setFailure(tErrors('failed'))
    }
  }

  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={(event) => {
          setSubmitted(true)
          return form.handleSubmit(onValid)(event)
        }}
        className="flex flex-col gap-6"
      >
        {submitted && errors.reason && (
          <Alert
            variant="destructive"
            className="border-destructive border-2 [&>svg]:size-5"
          >
            <AlertTriangle aria-hidden="true" />
            <AlertTitle className="text-destructive-text line-clamp-none text-base font-bold">
              {t('summary')}
            </AlertTitle>
            <AlertDescription className="text-foreground text-base">
              <a
                href={`#${REASON_FIELD_ID}`}
                onClick={(event) => {
                  event.preventDefault()
                  form.setFocus('reason')
                }}
                className="text-destructive-text underline underline-offset-4"
              >
                {errors.reason.message}
              </a>
            </AlertDescription>
          </Alert>
        )}
        {failure && (
          <Alert variant="destructive" className="border-2">
            <AlertTriangle aria-hidden="true" />
            <AlertDescription className="text-base">{failure}</AlertDescription>
          </Alert>
        )}

        <FormField
          control={form.control}
          name="reason"
          render={({field}) => (
            <FormItem id={REASON_FIELD_ID}>
              <FormLabel className="text-base font-medium">
                {t('label')}
              </FormLabel>
              <FormDescription className="text-base">
                {t('help')}
              </FormDescription>
              <FormControl>
                <Textarea
                  rows={5}
                  className="min-h-36 resize-y text-[17px] aria-invalid:border-2"
                  {...field}
                />
              </FormControl>
              <FormMessage className="text-base font-medium" />
              <p className="text-muted-foreground text-right text-[14px] tabular-nums">
                {t('counter', {
                  count: reasonLength,
                  max: CLASSIFIED_AD_REJECTION_REASON_MAX_LENGTH,
                })}
              </p>
            </FormItem>
          )}
        />

        <DialogFooter className="flex-col gap-3 sm:flex-row sm:justify-end">
          <Button
            type="submit"
            disabled={isSubmitting}
            onMouseDown={(event) => event.preventDefault()}
            className={`${BUTTON_CLASS} sm:order-2`}
          >
            {isSubmitting ? t('pending') : t('confirm')}
          </Button>
          <Button
            type="button"
            variant="outline"
            className={`${BUTTON_CLASS} sm:order-1`}
            onClick={onCancel}
          >
            {t('cancel')}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  )
}
