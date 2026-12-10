'use client'

import {zodResolver} from '@hookform/resolvers/zod'
import {AlertTriangle} from 'lucide-react'
import {useTranslations} from 'next-intl'
import {useState} from 'react'
import {Controller, useForm} from 'react-hook-form'

import {Alert, AlertDescription} from '@/components/ui/alert'
import {Button} from '@/components/ui/button'
import {DateField, isoToFrenchDate} from '@/components/ui/date-field'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {Label} from '@/components/ui/label'
import type {
  MemberDataCopyBureauDeliveryMode,
  MemberDataCopyDTO,
} from '@/services/types/domain/member-data-copy-types'

import {ChoiceGroup} from './member-data-copy-fields'
import {
  createMemberDataCopyDeliveryFormSchema,
  type MemberDataCopyDeliveryFormAction,
  type MemberDataCopyDeliveryFormValues,
} from './member-data-copy-validation'

type Translate = (
  key: string,
  values?: Record<string, string | number>
) => string

const DELIVERED_ON_ID = 'member-data-copy-delivered-on'
const MODE_ID = 'member-data-copy-mode'

export type RecordedDelivery = {
  deliveredOn: string
  mode: MemberDataCopyBureauDeliveryMode
}

type DeliveryDialogProps = {
  memberProfileId: string
  copy: MemberDataCopyDTO
  today: string
  open: boolean
  onClose: () => void
  onRecorded: (delivery: RecordedDelivery) => void
  action: MemberDataCopyDeliveryFormAction
}

/**
 * « Marquer la copie comme remise » (B5) : un `dialog` à deux champs (limite
 * de §2.1). Ni après aujourd'hui, ni avant la réception. Ancré en bas sous
 * 640 px, boutons de 56 px empilés, le principal en premier ; Échap ferme.
 * Pas d'`alert-dialog` : rien n'est supprimé.
 */
export function MemberDataCopyDeliveryDialog(props: DeliveryDialogProps) {
  const t = useTranslations('MemberDataCopyPanel.dialog')
  const {copy, open, onClose} = props

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none"
      >
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">
            {t('title')}
          </DialogTitle>
          <DialogDescription className="text-muted-foreground text-[15px]">
            {t('summary', {
              date: isoToFrenchDate(copy.receivedOn),
              channel:
                copy.channel === 'in_person'
                  ? t('channels.in_person')
                  : t('channels.mail'),
            })}
          </DialogDescription>
        </DialogHeader>
        {open && <DeliveryForm {...props} />}
      </DialogContent>
    </Dialog>
  )
}

function DeliveryForm({
  memberProfileId,
  copy,
  today,
  onClose,
  onRecorded,
  action,
}: DeliveryDialogProps) {
  const t = useTranslations('MemberDataCopyPanel')
  const form = useForm<MemberDataCopyDeliveryFormValues>({
    resolver: zodResolver(
      createMemberDataCopyDeliveryFormSchema(
        t as unknown as Translate,
        today,
        copy.receivedOn
      )
    ),
    defaultValues: {deliveredOn: isoToFrenchDate(today), mode: ''},
  })
  const {errors, isSubmitting} = form.formState
  const [failure, setFailure] = useState<string | null>(null)

  const onValid = async (values: MemberDataCopyDeliveryFormValues) => {
    setFailure(null)
    const formData = new FormData()
    formData.set('deliveredOn', values.deliveredOn)
    formData.set('mode', values.mode)
    formData.set('receivedOn', copy.receivedOn)
    const result = await action(memberProfileId, copy.id, formData)
    if (result.status === 'invalid') {
      for (const error of result.errors) {
        form.setError(error.field, {message: error.message})
      }
    } else if (result.status === 'error') {
      setFailure(result.message)
    } else {
      onRecorded({
        deliveredOn: values.deliveredOn,
        mode: values.mode as MemberDataCopyBureauDeliveryMode,
      })
    }
  }

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit(onValid)}
      className="flex flex-col gap-6"
    >
      {failure && (
        <Alert role="alert" variant="destructive" className="border-2">
          <AlertTriangle aria-hidden="true" />
          <AlertDescription className="text-foreground text-base">
            {failure}
          </AlertDescription>
        </Alert>
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor={DELIVERED_ON_ID} className="text-base font-medium">
          {t('dialog.deliveredOn')}
        </Label>
        <p
          id={`${DELIVERED_ON_ID}-help`}
          className="text-muted-foreground text-[15px]"
        >
          {t('dialog.deliveredOnHelp', {
            date: isoToFrenchDate(copy.receivedOn),
          })}
        </p>
        <Controller
          control={form.control}
          name="deliveredOn"
          render={({field}) => (
            <DateField
              id={DELIVERED_ON_ID}
              ref={field.ref}
              value={field.value}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
              aria-describedby={`${DELIVERED_ON_ID}-help`}
              error={errors.deliveredOn?.message}
            />
          )}
        />
      </div>
      <Controller
        control={form.control}
        name="mode"
        render={({field}) => (
          <ChoiceGroup
            id={MODE_ID}
            legend={t('dialog.mode')}
            value={field.value}
            onChange={field.onChange}
            disabled={isSubmitting}
            error={errors.mode?.message}
            options={[
              {value: 'mail', label: t('dialog.modes.mail')},
              {value: 'in_person', label: t('dialog.modes.in_person')},
            ]}
          />
        )}
      />
      <DialogFooter className="flex flex-col gap-4 sm:flex-row-reverse sm:justify-start sm:gap-2">
        <Button
          type="submit"
          disabled={isSubmitting}
          aria-busy={isSubmitting}
          className="h-14 w-full text-base sm:h-12 sm:w-auto"
        >
          {isSubmitting ? t('dialog.pending') : t('dialog.submit')}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          className="h-14 w-full text-base sm:h-12 sm:w-auto"
        >
          {t('dialog.cancel')}
        </Button>
      </DialogFooter>
    </form>
  )
}
