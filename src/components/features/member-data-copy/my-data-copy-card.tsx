'use client'

import {AlertTriangle, CircleCheck, Download, Info} from 'lucide-react'
import Link from 'next/link'
import {useFormatter, useTranslations} from 'next-intl'
import {type ReactNode, useId, useState, useTransition} from 'react'

import {Alert, AlertDescription, AlertTitle} from '@/components/ui/alert'
import {Button} from '@/components/ui/button'
import {Card} from '@/components/ui/card'
import {
  type CoveredProfileDTO,
  type MemberDataCopyDTO,
  memberDataCopyFileNameOf,
  type MyDataCopyDTO,
} from '@/services/types/domain/member-data-copy-types'

import type {MemberDataCopyActionResult} from './member-data-copy-action-types'
import {
  type CopyPair,
  CopyPairs,
  CopyStatusBadge,
  dateTimeOf,
  dayOf,
  shortDateOf,
  sizeOf,
} from './member-data-copy-parts'

const DOWNLOAD_PATH = '/api/member-data-copy'
const CONTACT_PATH = '/contact'
const ACTION_CLASS = 'h-14 w-full text-base sm:h-12 sm:w-auto sm:min-w-56'

type Translate = ReturnType<typeof useTranslations<'MemberDataCopyCard'>>

const contactLink = (chunks: ReactNode) => (
  <Link
    href={CONTACT_PATH}
    className="text-primary font-semibold underline underline-offset-4"
  >
    {chunks}
  </Link>
)

function MutedNotice({children}: {children: ReactNode}) {
  return (
    <Alert role="note" className="bg-muted [&>svg]:size-5">
      <Info aria-hidden="true" />
      <AlertDescription className="text-foreground text-base">
        <p>{children}</p>
      </AlertDescription>
    </Alert>
  )
}

/** La liste des fiches couvertes, forme du « plan écrit » (§3.13). */
function Coverage({profiles}: {profiles: CoveredProfileDTO[]}) {
  const t = useTranslations('MemberDataCopyCard')
  const format = useFormatter()

  return (
    <div className="flex flex-col gap-2">
      <p className="text-[17px]">{t('coverage', {count: profiles.length})}</p>
      <ul className="border-border flex flex-col gap-1 border-l-2 pl-4">
        {profiles.map((profile) => (
          <li key={profile.id} className="text-[17px]">
            {profile.name} —{' '}
            <span className="font-mono font-medium tabular-nums">
              {t('parcels', {
                count: profile.parcelNumbers.length,
                numbers: format.list(profile.parcelNumbers, {
                  type: 'conjunction',
                }),
              })}
            </span>
            {profile.soldOn && (
              <span className="text-muted-foreground">
                {', '}
                {t('sold', {date: dayOf(profile.soldOn)})}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

const pairsOf = (t: Translate, copy: MemberDataCopyDTO): CopyPair[] => {
  const pairs: CopyPair[] = [
    {label: t('labels.requestedAt'), value: dateTimeOf(t, copy.requestedAt)},
  ]
  if (copy.status === 'ready' && copy.readyAt) {
    pairs.push({label: t('labels.readyAt'), value: dateTimeOf(t, copy.readyAt)})
    if (copy.byteSize !== null) {
      pairs.push({label: t('labels.size'), value: sizeOf(t, copy.byteSize)})
    }
    if (copy.expiresAt) {
      pairs.push({
        label: t('labels.expiresAt'),
        value: dateTimeOf(t, copy.expiresAt),
      })
    }
  }
  if (copy.deliveredOn && copy.status !== 'failed') {
    pairs.push({label: t('labels.deliveredOn'), value: dayOf(copy.deliveredOn)})
  }
  if (copy.status === 'failed' && copy.failedAt) {
    pairs.push({
      label: t('labels.failedAt'),
      value: dateTimeOf(t, copy.failedAt),
    })
  }
  return pairs
}

function ResultAlert({result}: {result: MemberDataCopyActionResult}) {
  const t = useTranslations('MemberDataCopyCard')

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
    <Alert role="alert" variant="destructive" className="border-2">
      <AlertTriangle aria-hidden="true" />
      <AlertTitle className="text-[17px]">{result.message}</AlertTitle>
    </Alert>
  )
}

type MyDataCopyCardProps = {
  status: MyDataCopyDTO
  requestAction: () => Promise<MemberDataCopyActionResult>
  retryAction: (copyId: string) => Promise<MemberDataCopyActionResult>
}

/**
 * Carte « Copie de mes données » de l'espace membre (s40, design M1 à M5 et
 * copie expirée) : ce que contient la copie, les fiches dont le compte est
 * titulaire, la mention du fil s24, l'état de la dernière demande et son
 * action. Pas de rafraîchissement automatique (§3.23) : l'email prévient.
 */
export function MyDataCopyCard({
  status,
  requestAction,
  retryAction,
}: MyDataCopyCardProps) {
  const t = useTranslations('MemberDataCopyCard')
  const [result, setResult] = useState<MemberDataCopyActionResult | null>(null)
  const [isPending, startTransition] = useTransition()
  const {coverage, copy} = status
  const isRelative = coverage.profiles.length === 0
  const inProgress = copy?.status === 'requested' || copy?.status === 'running'

  const run = (action: () => Promise<MemberDataCopyActionResult>) =>
    startTransition(async () => {
      setResult(await action())
    })

  const action =
    copy?.status === 'failed'
      ? {label: t('actions.retry'), run: () => run(() => retryAction(copy.id))}
      : !copy
        ? {label: t('actions.request'), run: () => run(requestAction)}
        : copy.status === 'expired'
          ? {label: t('actions.newCopy'), run: () => run(requestAction)}
          : null

  return (
    <MyDataCopySection>
      {result && <ResultAlert result={result} />}
      {copy && (
        <div className="flex flex-wrap items-center gap-3">
          <CopyStatusBadge
            status={copy.status}
            namespace="MemberDataCopyCard"
          />
        </div>
      )}

      {!copy || copy.status === 'expired' ? (
        <>
          <p className="text-[17px]">
            {isRelative ? t('introAccount') : t('intro')}
          </p>
          <p className="text-muted-foreground text-[15px]">{t('format')}</p>
        </>
      ) : (
        <CopyPairs pairs={pairsOf(t, copy)} />
      )}

      {inProgress && (
        <p className="text-[17px]">
          {t('running')}{' '}
          {t('runningCoverage', {count: coverage.profiles.length})}
        </p>
      )}

      {(!copy || copy.status === 'expired') && !isRelative && (
        <Coverage profiles={coverage.profiles} />
      )}

      {copy?.status === 'ready' && copy.readyAt && (
        <ReadyCopy copy={copy} readyAt={copy.readyAt} />
      )}

      {copy?.status === 'expired' && copy.readyAt && (
        <p className="text-[17px]">
          {t('expired', {date: shortDateOf(copy.readyAt)})}
        </p>
      )}

      {copy?.status === 'failed' && (
        <Alert role="alert" variant="destructive" className="border-2">
          <AlertTriangle aria-hidden="true" />
          <AlertTitle className="text-[17px]">{t('failedTitle')}</AlertTitle>
          <AlertDescription className="text-[15px]">
            {t('failedDescription')}
          </AlertDescription>
        </Alert>
      )}

      {isRelative && (!copy || copy.status === 'expired') ? (
        <MutedNotice>
          {t.rich('relative', {
            names: coverage.additionalOn.join(', '),
            contact: contactLink,
          })}
        </MutedNotice>
      ) : (
        copy?.status !== 'failed' && (
          <>
            {!isRelative && coverage.additionalOn.length > 0 && !copy && (
              <MutedNotice>
                {t.rich('relativeMixed', {
                  names: coverage.additionalOn.join(', '),
                  contact: contactLink,
                })}
              </MutedNotice>
            )}
            {!isRelative && (
              <MutedNotice>
                {t.rich('boardThread', {contact: contactLink})}
              </MutedNotice>
            )}
          </>
        )
      )}

      {(!copy || copy.status === 'expired') && (
        <p className="text-muted-foreground text-[15px]">{t('notify')}</p>
      )}

      {action && (
        <div>
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            aria-busy={isPending}
            onClick={action.run}
            className={ACTION_CLASS}
          >
            {isPending ? t('actions.pending') : action.label}
          </Button>
        </div>
      )}
    </MyDataCopySection>
  )
}

function ReadyCopy({copy, readyAt}: {copy: MemberDataCopyDTO; readyAt: Date}) {
  const t = useTranslations('MemberDataCopyCard')

  return (
    <>
      <p className="text-muted-foreground text-[15px]">
        {t('file')}{' '}
        <span className="text-foreground font-mono">
          {memberDataCopyFileNameOf(readyAt)}
        </span>
      </p>
      <div>
        <Button asChild variant="outline" className={ACTION_CLASS}>
          <a href={`${DOWNLOAD_PATH}/${copy.id}`}>
            <Download aria-hidden="true" className="size-5" />
            {t('download')}
          </a>
        </Button>
      </div>
      {!copy.deliveredOn && copy.expiresAt && (
        <p className="text-muted-foreground text-[15px]">
          {t('downloadNotice', {date: shortDateOf(copy.expiresAt)})}
        </p>
      )}
    </>
  )
}

/** Le gabarit des cartes membres : section titrée, titre serif 20 px. */
export function MyDataCopySection({
  busy = false,
  label,
  children,
}: {
  busy?: boolean
  /** Nom accessible pendant le chargement, à la place du titre. */
  label?: string
  children: ReactNode
}) {
  const t = useTranslations('MemberDataCopyCard')
  const titleId = useId()

  return (
    <section
      aria-labelledby={label ? undefined : titleId}
      aria-label={label}
      aria-busy={busy || undefined}
    >
      <Card className="gap-5 px-4 py-6 shadow-none sm:px-6">
        <h2 id={titleId} className="font-serif text-xl font-semibold">
          {t('title')}
        </h2>
        {children}
      </Card>
    </section>
  )
}
