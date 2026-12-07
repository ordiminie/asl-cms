'use client'

import {CircleAlert, CircleCheck, Upload} from 'lucide-react'
import {useTranslations} from 'next-intl'
import {useRef, useState} from 'react'

import type {VoiriePlanActionResult} from '@/app/[locale]/(bureau)/bureau/voirie/actions'
import {Alert, AlertDescription, AlertTitle} from '@/components/ui/alert'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {FileUpload} from '@/components/ui/file-upload'
import {Progress} from '@/components/ui/progress'
import {
  CONTENT_FILE_ACCEPTED_FORMATS,
  CONTENT_FILE_CONTENT_TYPES,
  CONTENT_FILE_MAX_BYTES,
} from '@/services/types/domain/content-file-types'
import type {BureauVoiriePlanDTO} from '@/services/types/domain/voirie-types'
import {formatFileWeight} from '@/services/types/domain/water-analysis-types'

import {voiriePlanDay, voiriePlanFormatLabel} from './voirie-plan-format'

export type VoiriePlanAction = (
  formData: FormData
) => Promise<VoiriePlanActionResult>

type CardState =
  | {status: 'idle'}
  | {status: 'uploading'; fileName: string}
  | {status: 'success'; message: string}
  | {status: 'error'; message: string}

const MAX_BYTES = CONTENT_FILE_MAX_BYTES.image
const ACCEPT = CONTENT_FILE_ACCEPTED_FORMATS.image
  .map((format) => CONTENT_FILE_CONTENT_TYPES[format])
  .join(',')

/**
 * Carte « Plan des voiries » (design s34, ecrans C et D) : apercu contenu sur
 * bandeau `muted`, date, format et poids, description deduite du nom de
 * l'association, puis le depot. Un fichier choisi part aussitot ; pendant
 * l'envoi l'apercu actuel reste visible. Echec et succes s'ecrivent **dans la
 * carte**, jamais en toast. Consignes annoncees avant tout echec, avec la
 * limite reellement appliquee.
 */
export function VoiriePlanCard({
  plan: initialPlan,
  associationName,
  replaceAction,
}: {
  plan: BureauVoiriePlanDTO | null
  associationName: string
  replaceAction: VoiriePlanAction
}) {
  const t = useTranslations('BureauVoiriePage.plan')
  const tErrors = useTranslations('BureauVoiriePage.errors')
  const [plan, setPlan] = useState(initialPlan)
  const [state, setState] = useState<CardState>({status: 'idle'})
  const inputRef = useRef<HTMLInputElement>(null)
  const isUploading = state.status === 'uploading'
  const limit = formatFileWeight(MAX_BYTES)
  const alt = t('alt', {association: associationName})

  const fail = (reason: string) =>
    setState({
      status: 'error',
      message: plan ? t('notReplaced', {reason}) : t('notUploaded', {reason}),
    })

  const upload = async (file: File | undefined) => {
    if (!file || isUploading) return

    if (file.size > MAX_BYTES) {
      fail(tErrors('tooLarge', {size: formatFileWeight(file.size), limit}))
      return
    }

    setState({status: 'uploading', fileName: file.name})
    const formData = new FormData()
    formData.set('file', file)

    try {
      const result = await replaceAction(formData)
      if (result.status === 'error') {
        fail(result.message)
        return
      }
      setState({
        status: 'success',
        message: plan ? t('replaced') : t('uploaded'),
      })
      setPlan(result.plan)
    } catch {
      fail(tErrors('uploadFailed'))
    }
  }

  return (
    <Card className="gap-4 px-4 py-4 shadow-none sm:px-6 sm:py-6">
      <CardHeader className="gap-1 px-0">
        <CardTitle>
          <h2 className="text-xl leading-snug font-semibold">{t('title')}</h2>
        </CardTitle>
      </CardHeader>

      <CardContent className="flex flex-col gap-4 px-0">
        {plan ? (
          <div className="flex flex-col gap-2">
            <figure className="bg-muted flex justify-center rounded-md">
              {/* eslint-disable-next-line @next/next/no-img-element -- ratio d'origine inconnu : next/image exige des dimensions, et le plan ne se rogne jamais */}
              <img
                src={plan.url}
                alt={alt}
                className="h-auto max-h-60 w-auto max-w-full object-contain"
              />
            </figure>
            <p className="text-muted-foreground text-[15px]">
              {t('meta', {
                date: voiriePlanDay(plan.uploadedAt),
                format: voiriePlanFormatLabel(plan.format),
                weight: formatFileWeight(plan.byteSize),
              })}
            </p>
            <p className="text-muted-foreground text-[15px]">
              {t('altNotice', {alt})}
            </p>
          </div>
        ) : (
          <p className="text-[17px]">{t('empty')}</p>
        )}

        <PlanFeedback
          state={state}
          kept={plan ? t('kept') : undefined}
          nextStep={t('nextStep')}
        />

        <div className="flex flex-col gap-3">
          <h3 className="text-[17px] font-semibold">
            {plan ? t('replace') : t('upload')}
          </h3>
          <p className="text-muted-foreground text-[15px]">
            {plan
              ? t('guidelinesReplace', {limit})
              : t('guidelinesFirst', {limit})}
          </p>
          <div className="hidden w-full pointer-fine:block">
            <FileUpload
              onChange={(files) => upload(files[0])}
              isUploading={isUploading}
              maxSize={Number.POSITIVE_INFINITY}
            />
          </div>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            className="hidden"
            data-testid="voirie-plan-input"
            disabled={isUploading}
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              void upload(file)
            }}
          />
          <Button
            type="button"
            variant="outline"
            className="h-14 w-full sm:h-12 sm:w-auto sm:min-w-53 sm:self-start"
            disabled={isUploading}
            onClick={() => inputRef.current?.click()}
          >
            <Upload aria-hidden="true" className="size-5" strokeWidth={1.75} />
            {isUploading ? t('uploading') : t('choose')}
          </Button>
          {state.status === 'uploading' && (
            <div className="flex w-full flex-col gap-2">
              <p className="text-[15px]">
                {t('progress', {fileName: state.fileName})}
              </p>
              <Progress
                value={null}
                aria-label={t('progress', {fileName: state.fileName})}
                className="animate-pulse"
              />
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

function PlanFeedback({
  state,
  kept,
  nextStep,
}: {
  state: CardState
  kept?: string
  nextStep: string
}) {
  if (state.status === 'success') {
    return (
      <Alert role="status">
        <CircleCheck className="text-primary" strokeWidth={1.75} />
        <AlertDescription className="text-foreground text-[17px]">
          {state.message}
        </AlertDescription>
      </Alert>
    )
  }

  if (state.status !== 'error') return null

  return (
    <Alert variant="destructive" className="border-destructive border-2">
      <CircleAlert strokeWidth={1.75} />
      <AlertTitle className="text-[17px] font-semibold">
        {state.message}
      </AlertTitle>
      <AlertDescription className="text-foreground text-[17px]">
        <p>
          {kept && <strong>{kept} </strong>}
          {nextStep}
        </p>
      </AlertDescription>
    </Alert>
  )
}
