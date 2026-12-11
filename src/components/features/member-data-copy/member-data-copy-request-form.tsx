'use client'

import {zodResolver} from '@hookform/resolvers/zod'
import {useTranslations} from 'next-intl'
import {Controller, useForm} from 'react-hook-form'

import {Button} from '@/components/ui/button'
import {DateField, isoToFrenchDate} from '@/components/ui/date-field'
import {Label} from '@/components/ui/label'

import {ChoiceGroup, ErrorSummary} from './member-data-copy-fields'
import {
  createMemberDataCopyRequestFormSchema,
  type MemberDataCopyRequestFormAction,
  type MemberDataCopyRequestFormValues,
} from './member-data-copy-validation'

type Translate = (
  key: string,
  values?: Record<string, string | number>
) => string

const RECEIVED_ON_ID = 'member-data-copy-received-on'
const CHANNEL_ID = 'member-data-copy-channel'
const ACTION_CLASS = 'h-14 w-full text-base sm:h-12 sm:w-auto sm:min-w-56'

/**
 * « Nouvelle demande » (B1, B2) : « Demande reçue le » pré-rempli au jour de
 * Paris, jamais dans le futur ; « Reçue par » courrier ou en personne. Les
 * erreurs, du client comme du serveur, sous le champ et dans le résumé.
 */
export function MemberDataCopyRequestForm({
  memberProfileId,
  today,
  action,
  onRequested,
  onFailure,
}: {
  memberProfileId: string
  /** Jour calendaire de Paris, ISO. */
  today: string
  action: MemberDataCopyRequestFormAction
  onRequested: () => void
  onFailure: (message: string) => void
}) {
  const t = useTranslations('MemberDataCopyPanel')
  const form = useForm<MemberDataCopyRequestFormValues>({
    resolver: zodResolver(
      createMemberDataCopyRequestFormSchema(t as unknown as Translate, today)
    ),
    defaultValues: {receivedOn: isoToFrenchDate(today), channel: 'mail'},
  })
  const {errors, isSubmitting} = form.formState

  const onValid = async (values: MemberDataCopyRequestFormValues) => {
    const formData = new FormData()
    formData.set('receivedOn', values.receivedOn)
    formData.set('channel', values.channel)
    const result = await action(memberProfileId, formData)
    if (result.status === 'invalid') {
      for (const error of result.errors) {
        form.setError(error.field, {message: error.message})
      }
    } else if (result.status === 'requested') {
      onRequested()
    } else {
      onFailure(result.message)
    }
  }

  const summary = [
    errors.receivedOn && {
      fieldId: RECEIVED_ON_ID,
      label: t('form.receivedOn'),
      message: errors.receivedOn.message ?? '',
    },
    errors.channel && {
      fieldId: CHANNEL_ID,
      label: t('form.channel'),
      message: errors.channel.message ?? '',
    },
  ].filter((entry) => !!entry)

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit(onValid)}
      className="border-border flex flex-col gap-5 border-t pt-5"
    >
      <h3 className="text-[17px] font-semibold">{t('form.title')}</h3>
      <ErrorSummary title={t('form.errorSummary')} errors={summary} />

      <div className="flex flex-col gap-2">
        <Label htmlFor={RECEIVED_ON_ID} className="text-base font-medium">
          {t('form.receivedOn')}
        </Label>
        <p
          id={`${RECEIVED_ON_ID}-help`}
          className="text-muted-foreground text-[15px]"
        >
          {t('form.receivedOnHelp')}
        </p>
        <Controller
          control={form.control}
          name="receivedOn"
          render={({field}) => (
            <DateField
              id={RECEIVED_ON_ID}
              ref={field.ref}
              value={field.value}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
              aria-describedby={`${RECEIVED_ON_ID}-help`}
              error={errors.receivedOn?.message}
            />
          )}
        />
      </div>

      <Controller
        control={form.control}
        name="channel"
        render={({field}) => (
          <ChoiceGroup
            id={CHANNEL_ID}
            legend={t('form.channel')}
            value={field.value}
            onChange={field.onChange}
            disabled={isSubmitting}
            error={errors.channel?.message}
            options={[
              {value: 'mail', label: t('form.channels.mail')},
              {value: 'in_person', label: t('form.channels.in_person')},
            ]}
          />
        )}
      />

      <div>
        <Button
          type="submit"
          variant="outline"
          disabled={isSubmitting}
          aria-busy={isSubmitting}
          className={ACTION_CLASS}
        >
          {isSubmitting ? t('form.pending') : t('form.submit')}
        </Button>
      </div>
      <p className="text-muted-foreground text-[15px]">{t('form.identity')}</p>
    </form>
  )
}
