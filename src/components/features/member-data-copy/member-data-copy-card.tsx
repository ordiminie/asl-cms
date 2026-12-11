'use client'

import {AlertTriangle, CircleCheck, Download} from 'lucide-react'
import {useFormatter, useTranslations} from 'next-intl'
import {useState, useTransition} from 'react'

import {DetailCard} from '@/components/features/member-profile/member-profile-detail-card'
import {Alert, AlertDescription, AlertTitle} from '@/components/ui/alert'
import {Button} from '@/components/ui/button'
import {
  type MemberDataCopyDTO,
  memberDataCopyFileNameOf,
  type MemberDataCopyPanelDTO,
} from '@/services/types/domain/member-data-copy-types'

import type {MemberDataCopyActionResult} from './member-data-copy-action-types'
import {
  MemberDataCopyDeliveryDialog,
  type RecordedDelivery,
} from './member-data-copy-delivery-dialog'
import {
  displayedStatusOf,
  MemberDataCopyHistory,
} from './member-data-copy-history'
import {
  type CopyPair,
  CopyPairs,
  CopyStatusBadge,
  dateTimeOf,
  dayOf,
  shortDateOf,
  sizeOf,
} from './member-data-copy-parts'
import {MemberDataCopyRequestForm} from './member-data-copy-request-form'
import type {
  MemberDataCopyDeliveryFormAction,
  MemberDataCopyRequestFormAction,
} from './member-data-copy-validation'

const DOWNLOAD_PATH = '/api/member-data-copy'
const ACTION_CLASS = 'h-14 w-full text-base sm:h-12 sm:w-auto'

/** Les trois Server Actions de la carte, passées par la page. */
export type MemberDataCopyActions = {
  requestAction: MemberDataCopyRequestFormAction
  retryAction: (
    memberProfileId: string,
    copyId: string
  ) => Promise<MemberDataCopyActionResult>
  deliveryAction: MemberDataCopyDeliveryFormAction
}

type Translate = ReturnType<typeof useTranslations<'MemberDataCopyPanel'>>

type Notice =
  | {kind: 'requested'}
  | {kind: 'delivered'; receivedOn: string; delivery: RecordedDelivery}
  | {kind: 'error'; message: string}

const pairsOf = (t: Translate, copy: MemberDataCopyDTO): CopyPair[] => {
  const pairs: CopyPair[] = [
    {label: t('labels.receivedOn'), value: dayOf(copy.receivedOn)},
    {
      label: t('labels.channel'),
      value: t(`channels.${copy.channel}`),
      text: true,
    },
    {label: t('labels.requestedAt'), value: dateTimeOf(t, copy.requestedAt)},
    {
      label: t('labels.requestedBy'),
      value: copy.requestedByName ?? t('unknownRequester'),
      text: true,
    },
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
  if (copy.deliveredOn && copy.deliveryMode) {
    pairs.push(
      {label: t('labels.deliveredOn'), value: dayOf(copy.deliveredOn)},
      {
        label: t('labels.deliveryMode'),
        value: t(`deliveryModes.${copy.deliveryMode}`),
        text: true,
      }
    )
  }
  if (copy.status === 'failed' && copy.failedAt) {
    pairs.push({
      label: t('labels.failedAt'),
      value: dateTimeOf(t, copy.failedAt),
    })
  }
  return pairs
}

function NoticeAlert({notice}: {notice: Notice}) {
  const t = useTranslations('MemberDataCopyPanel')

  if (notice.kind === 'error') {
    return (
      <Alert role="alert" variant="destructive" className="border-2">
        <AlertTriangle aria-hidden="true" />
        <AlertTitle className="text-[17px]">{notice.message}</AlertTitle>
      </Alert>
    )
  }
  return (
    <Alert role="status">
      <CircleCheck aria-hidden="true" className="text-primary" />
      <AlertTitle className="text-[17px]">
        {notice.kind === 'requested'
          ? t('requested.title')
          : t('delivered.title')}
      </AlertTitle>
      <AlertDescription className="text-[15px]">
        {notice.kind === 'requested'
          ? t('requested.description')
          : t('delivered.description', {
              receivedOn: dayOf(notice.receivedOn),
              deliveredOn: notice.delivery.deliveredOn,
              mode: t(`deliveryModes.${notice.delivery.mode}`),
            })}
      </AlertDescription>
    </Alert>
  )
}

function Coverage({coverage}: {coverage: MemberDataCopyPanelDTO['coverage']}) {
  const t = useTranslations('MemberDataCopyPanel')
  const format = useFormatter()

  if (!coverage.hasHolderAccount) {
    return <p className="text-[17px]">{t('coverageNoAccount')}</p>
  }
  if (coverage.otherProfiles.length === 0) {
    return <p className="text-[17px]">{t('coverageAlone')}</p>
  }
  const profiles = format.list(
    coverage.otherProfiles.map((profile) =>
      t('profileItem', {
        name: profile.name,
        parcels: t('parcels', {
          count: profile.parcelNumbers.length,
          numbers: format.list(profile.parcelNumbers, {type: 'conjunction'}),
        }),
      })
    ),
    {type: 'conjunction'}
  )
  return (
    <p className="text-[17px]">
      {t('coverageOthers', {
        profiles,
        count: coverage.otherProfiles.length + 1,
      })}
    </p>
  )
}

/** Le formulaire revient sans copie, ou après une copie remise ou expirée. */
const showsForm = (current: MemberDataCopyDTO | null): boolean =>
  !current || !!current.deliveredOn || current.status === 'expired'

type MemberDataCopyCardProps = MemberDataCopyActions & {
  memberProfileId: string
  panel: MemberDataCopyPanelDTO
  /** Jour calendaire de Paris, ISO. */
  today: string
}

/**
 * Carte « Copie des données » de la fiche (s40, B1 à B7, copie expirée) :
 * pour une demande reçue par courrier ou en personne, la copie complète, fil
 * s24 compris ; la remise tracée et l'historique (critère 7). Pas de
 * rafraîchissement automatique (§3.23).
 */
export function MemberDataCopyCard({
  memberProfileId,
  panel,
  today,
  requestAction,
  retryAction,
  deliveryAction,
}: MemberDataCopyCardProps) {
  const t = useTranslations('MemberDataCopyPanel')
  const [notice, setNotice] = useState<Notice | null>(null)
  const [delivering, setDelivering] = useState(false)
  const [isRetrying, startRetry] = useTransition()
  const {current} = panel

  const retry = (copy: MemberDataCopyDTO) =>
    startRetry(async () => {
      const result = await retryAction(memberProfileId, copy.id)
      setNotice(
        result.status === 'requested'
          ? {kind: 'requested'}
          : {kind: 'error', message: result.message}
      )
    })

  return (
    <DetailCard
      title={t('title')}
      action={
        current && (
          <CopyStatusBadge
            status={displayedStatusOf(current)}
            namespace="MemberDataCopyPanel"
          />
        )
      }
    >
      {notice && <NoticeAlert notice={notice} />}
      <p className="text-[17px]">{t('intro')}</p>
      <Coverage coverage={panel.coverage} />

      {current && <CopyPairs pairs={pairsOf(t, current)} />}

      {current?.status === 'ready' && current.readyAt && (
        <>
          <p className="text-muted-foreground text-[15px]">
            {t('file')}{' '}
            <span className="text-foreground font-mono">
              {memberDataCopyFileNameOf(current.readyAt)}
            </span>
          </p>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Button asChild variant="outline" className={ACTION_CLASS}>
              <a href={`${DOWNLOAD_PATH}/${current.id}`}>
                <Download aria-hidden="true" className="size-5" />
                {t('download')}
              </a>
            </Button>
            {!current.deliveredOn && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setDelivering(true)}
                className={ACTION_CLASS}
              >
                {t('markDelivered')}
              </Button>
            )}
          </div>
          {!current.deliveredOn && (
            <p className="text-muted-foreground text-[15px]">
              {t('deliveryReminder')}
            </p>
          )}
        </>
      )}

      {current?.status === 'expired' && current.readyAt && (
        <p className="text-[17px]">
          {t('expired', {date: shortDateOf(current.readyAt)})}
        </p>
      )}

      {current?.status === 'failed' && (
        <>
          <Alert role="alert" variant="destructive" className="border-2">
            <AlertTriangle aria-hidden="true" />
            <AlertTitle className="text-[17px]">{t('failedTitle')}</AlertTitle>
            <AlertDescription className="text-[15px]">
              {t('failedDescription', {date: dayOf(current.receivedOn)})}
            </AlertDescription>
          </Alert>
          <div>
            <Button
              type="button"
              variant="outline"
              disabled={isRetrying}
              aria-busy={isRetrying}
              onClick={() => retry(current)}
              className={ACTION_CLASS}
            >
              {isRetrying ? t('form.pending') : t('retry')}
            </Button>
          </div>
        </>
      )}

      {showsForm(current) && (
        <MemberDataCopyRequestForm
          memberProfileId={memberProfileId}
          today={today}
          action={requestAction}
          onRequested={() => setNotice({kind: 'requested'})}
          onFailure={(message) => setNotice({kind: 'error', message})}
        />
      )}

      <MemberDataCopyHistory
        memberProfileId={memberProfileId}
        history={panel.history}
      />

      {current && current.status === 'ready' && !current.deliveredOn && (
        <MemberDataCopyDeliveryDialog
          memberProfileId={memberProfileId}
          copy={current}
          today={today}
          open={delivering}
          onClose={() => setDelivering(false)}
          onRecorded={(delivery) => {
            setDelivering(false)
            setNotice({
              kind: 'delivered',
              receivedOn: current.receivedOn,
              delivery,
            })
          }}
          action={deliveryAction}
        />
      )}
    </DetailCard>
  )
}
