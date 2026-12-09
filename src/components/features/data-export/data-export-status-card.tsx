'use client'

import {AlertTriangle, CircleCheck, Download} from 'lucide-react'
import {useTranslations} from 'next-intl'
import {useState, useTransition} from 'react'

import type {RequestDataExportActionResult} from '@/app/[locale]/(bureau)/bureau/export/actions'
import {Alert, AlertDescription, AlertTitle} from '@/components/ui/alert'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card} from '@/components/ui/card'
import {receivedAtPartsOf} from '@/services/types/domain/contact-message-types'
import {
  dataExportFileNameOf,
  type DataExportStatusDTO,
} from '@/services/types/domain/data-export-types'

type DataExportStatusCardProps = {
  status: DataExportStatusDTO
  requestAction: () => Promise<RequestDataExportActionResult>
}

type Translate = ReturnType<typeof useTranslations>

const DOWNLOAD_PATH = '/api/data-export'
const BYTES_PER_MEGABYTE = 1_000_000
const BYTES_PER_GIGABYTE = 1_000_000_000

const BADGE_VARIANTS = {
  requested: 'secondary',
  running: 'secondary',
  ready: 'outline',
  failed: 'destructive',
  expired: 'outline',
} as const

/** `jj/mm/aaaa à hh:mm`, heure de Paris (§3.6). */
const dateTimeOf = (t: Translate, instant: Date): string => {
  const parts = receivedAtPartsOf(instant, 'fr')
  return t('dateTime', {
    date: parts.shortDate,
    hour: parts.hour,
    minute: parts.minute,
  })
}

/** Taille écrite : « 248 Mo », « 1,5 Go ». */
const sizeOf = (t: Translate, bytes: number): string =>
  bytes >= BYTES_PER_GIGABYTE
    ? t('sizeGigabytes', {
        size: (bytes / BYTES_PER_GIGABYTE).toLocaleString('fr-FR', {
          maximumFractionDigits: 1,
        }),
      })
    : t('sizeMegabytes', {
        size: Math.max(1, Math.round(bytes / BYTES_PER_MEGABYTE)),
      })

type Pair = {label: string; value: string; text?: boolean}

const pairsOf = (
  t: Translate,
  status: Exclude<DataExportStatusDTO, {status: 'none'}>
): Pair[] => {
  const pairs: Pair[] = [
    {label: t('labels.requestedAt'), value: dateTimeOf(t, status.requestedAt)},
  ]
  if (status.status === 'requested' || status.status === 'running') {
    pairs.push({
      label: t('labels.requestedBy'),
      value: status.requestedByName ?? t('unknownRequester'),
      text: true,
    })
  }
  if (status.status === 'ready' && status.readyAt) {
    pairs.push({
      label: t('labels.readyAt'),
      value: dateTimeOf(t, status.readyAt),
    })
    if (status.byteSize !== null) {
      pairs.push({label: t('labels.size'), value: sizeOf(t, status.byteSize)})
    }
    if (status.expiresAt) {
      pairs.push({
        label: t('labels.expiresAt'),
        value: dateTimeOf(t, status.expiresAt),
      })
    }
  }
  if (status.status === 'failed' && status.failedAt) {
    pairs.push({
      label: t('labels.failedAt'),
      value: dateTimeOf(t, status.failedAt),
    })
  }
  return pairs
}

function Pairs({pairs}: {pairs: Pair[]}) {
  return (
    <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
      {pairs.map((pair) => (
        <div
          key={pair.label}
          className="flex flex-row justify-between gap-1 sm:flex-col"
        >
          <dt className="text-muted-foreground text-[15px]">{pair.label}</dt>
          <dd
            className={
              pair.text
                ? 'text-[17px]'
                : 'font-mono text-[17px] font-medium tabular-nums'
            }
          >
            {pair.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function LaunchResultAlert({result}: {result: RequestDataExportActionResult}) {
  const t = useTranslations('BureauDataExportPage')

  if (result.status === 'requested') {
    return (
      <Alert role="status">
        <CircleCheck aria-hidden="true" className="text-primary" />
        <AlertTitle className="text-[17px]">{t('requested.title')}</AlertTitle>
        <AlertDescription className="text-[15px]">
          {t('requested.description')}
        </AlertDescription>
      </Alert>
    )
  }
  return (
    <Alert variant="destructive" className="border-2">
      <AlertTriangle aria-hidden="true" />
      <AlertTitle className="text-[17px]">{result.message}</AlertTitle>
    </Alert>
  )
}

/**
 * Carte « Votre export » (design s38, planches A à D et archive expirée) :
 * l'état lu au chargement, l'action de lancement. Pas de rafraîchissement
 * automatique en V1 : l'email prévient, un rechargement relit l'état.
 */
export function DataExportStatusCard({
  status,
  requestAction,
}: DataExportStatusCardProps) {
  const t = useTranslations('BureauDataExportPage.status')
  const tLaunch = useTranslations('BureauDataExportPage.launch')
  const [result, setResult] = useState<RequestDataExportActionResult | null>(
    null
  )
  const [isPending, startTransition] = useTransition()

  const inProgress =
    status.status === 'requested' || status.status === 'running'
  const launch = () =>
    startTransition(async () => {
      setResult(await requestAction())
    })

  const launchLabel =
    status.status === 'failed'
      ? tLaunch('relaunch')
      : status.status === 'ready'
        ? tLaunch('newExport')
        : tLaunch('launch')

  return (
    <div className="flex flex-col gap-4">
      {result && <LaunchResultAlert result={result} />}
      <Card
        role="region"
        aria-labelledby="data-export-status-title"
        className="gap-4 px-4 py-4 shadow-none sm:px-6 sm:py-6"
      >
        <div className="flex flex-wrap items-center gap-3">
          <h2
            id="data-export-status-title"
            className="font-serif text-[20px] leading-snug font-semibold"
          >
            {t('title')}
          </h2>
          {status.status !== 'none' && (
            <Badge
              variant={BADGE_VARIANTS[status.status]}
              className={
                status.status === 'ready' || status.status === 'expired'
                  ? 'text-muted-foreground'
                  : undefined
              }
            >
              {t(`badges.${status.status}`)}
            </Badge>
          )}
        </div>

        {status.status === 'none' ? (
          <>
            <p className="text-[17px]">{t('empty')}</p>
            <p className="text-muted-foreground text-[15px]">
              {t('emptyHelp')}
            </p>
          </>
        ) : (
          <Pairs pairs={pairsOf(t, status)} />
        )}

        {inProgress && <p className="text-[17px]">{t('running')}</p>}

        {status.status === 'ready' && status.readyAt && (
          <p className="text-muted-foreground text-[15px]">
            {t('file')}{' '}
            <span className="text-foreground font-mono">
              {dataExportFileNameOf(status.readyAt)}
            </span>
          </p>
        )}

        {status.status === 'expired' && status.readyAt && (
          <p className="text-[17px]">
            {t('expired', {
              date: receivedAtPartsOf(status.readyAt, 'fr').shortDate,
            })}
          </p>
        )}

        {status.status === 'failed' && (
          <Alert variant="destructive" className="border-2">
            <AlertTriangle aria-hidden="true" />
            <AlertTitle className="text-[17px]">{t('failedTitle')}</AlertTitle>
            <AlertDescription className="text-[15px]">
              {t('failedDescription')}
            </AlertDescription>
          </Alert>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          {status.status === 'ready' && (
            <Button asChild className="h-14 w-full sm:h-12 sm:w-auto">
              <a href={`${DOWNLOAD_PATH}/${status.generationId}`}>
                <Download aria-hidden="true" className="size-5" />
                {tLaunch('download')}
              </a>
            </Button>
          )}
          <Button
            type="button"
            variant={status.status === 'ready' ? 'outline' : 'default'}
            disabled={inProgress || isPending}
            aria-busy={isPending}
            onClick={launch}
            className="h-14 w-full sm:h-12 sm:w-auto sm:min-w-56"
          >
            {isPending ? tLaunch('launching') : launchLabel}
          </Button>
          {inProgress && (
            <span className="text-muted-foreground text-[15px]">
              {t('alreadyRunning')}
            </span>
          )}
          {status.status === 'ready' && (
            <span className="text-muted-foreground text-[15px]">
              {tLaunch('replaceNotice')}
            </span>
          )}
        </div>
      </Card>
    </div>
  )
}
