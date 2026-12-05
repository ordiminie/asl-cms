import {Info} from 'lucide-react'
import Link from 'next/link'
import {useLocale, useTranslations} from 'next-intl'
import {type ReactNode, useId} from 'react'

import {memberProfilePathOf} from '@/components/features/member-profile/member-profile-paths'
import {Alert, AlertDescription} from '@/components/ui/alert'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import {Button} from '@/components/ui/button'
import {Card} from '@/components/ui/card'
import type {BoardClassifiedAdDTO} from '@/services/types/domain/classified-ad-types'
import {receivedAtPartsOf} from '@/services/types/domain/contact-message-types'

import {AcceptClassifiedAdButton} from './accept-classified-ad-button'
import {CategoryName} from './bureau-classified-ads'
import {PublishedClassifiedAd} from './classified-ad-groups'
import {
  BUREAU_CLASSIFIED_ADS_PATH,
  bureauClassifiedAdPathOf,
  bureauEditClassifiedAdPathOf,
} from './classified-ad-paths'
import type {
  AcceptClassifiedAdAction,
  RejectClassifiedAdAction,
} from './classified-ad-rejection-validation'
import {
  type DeleteMyClassifiedAdAction,
  DeleteMyClassifiedAdButton,
} from './delete-my-classified-ad-button'
import {RejectClassifiedAdDialog} from './reject-classified-ad-dialog'

/**
 * Examiner une annonce (s35b, écran F1) : l'auteur (lien vers sa fiche), la
 * catégorie, la réception, l'historique du dernier rejet — **sans le nom du
 * décideur**, qui n'est pas stocké (D6) —, puis l'annonce exactement comme
 * les membres la liront, sans identité (choix 9). Trois décisions, un seul
 * bouton `default` ; la suppression sous un filet (critère 3).
 */
export function ClassifiedAdReview({
  ad,
  acceptAction,
  rejectAction,
  deleteAction,
}: {
  ad: BoardClassifiedAdDTO
  acceptAction: AcceptClassifiedAdAction
  rejectAction: RejectClassifiedAdAction
  deleteAction: DeleteMyClassifiedAdAction
}) {
  const t = useTranslations('BureauClassifiedAdsPage.review')
  const locale = useLocale()
  const receivedAt = receivedAtPartsOf(ad.submittedAt, locale)

  return (
    <article className="flex w-full max-w-[864px] flex-col gap-6 px-4 pt-6 pb-12 sm:px-8 sm:pt-8">
      <ReviewBreadcrumb />
      <h1 className="font-serif text-[34px] leading-tight font-semibold">
        {t('title')}
      </h1>

      <dl className="grid grid-cols-1 gap-x-6 gap-y-2 border-y py-4 text-[17px] sm:grid-cols-[auto_1fr]">
        <Definition label={t('labels.author')}>
          <Link
            href={memberProfilePathOf(ad.memberId)}
            className="text-link font-semibold underline underline-offset-4"
          >
            {ad.memberName}
          </Link>
        </Definition>
        <Definition label={t('labels.category')}>
          <CategoryName ad={ad} />
        </Definition>
        <Definition label={t('labels.receivedAt')}>
          <span className="font-mono tabular-nums">
            {t('receivedAt', receivedAt)}
          </span>
        </Definition>
        {ad.resubmittedAt && ad.rejectedAt && ad.rejectionReason && (
          <Definition label={t('labels.history')}>
            <RejectionHistory
              rejectedAt={ad.rejectedAt}
              reason={ad.rejectionReason}
            />
          </Definition>
        )}
      </dl>

      <Preview ad={ad} />

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <AcceptClassifiedAdButton acceptAction={acceptAction} />
        <Button
          asChild
          variant="outline"
          className="h-14 w-full text-base sm:h-11 sm:w-auto"
        >
          <Link href={bureauEditClassifiedAdPathOf(ad.id)}>{t('edit')}</Link>
        </Button>
        <RejectClassifiedAdDialog
          title={ad.title}
          rejectAction={rejectAction}
        />
      </div>

      <div className="border-t pt-6">
        <DeleteMyClassifiedAdButton
          adId={ad.id}
          title={ad.title}
          deleteAction={deleteAction}
          label={t('delete')}
          namespace="BureauClassifiedAdsPage.delete"
          authorName={ad.memberName}
          afterDeleteHref={BUREAU_CLASSIFIED_ADS_PATH}
        />
      </div>
    </article>
  )
}

/** « Petites annonces › Examiner une annonce [› Modifier] » (§2.1). */
export function ReviewBreadcrumb({adId}: {adId?: string}) {
  const t = useTranslations('BureauClassifiedAdsPage.review.breadcrumb')

  return (
    <Breadcrumb aria-label={t('label')}>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink asChild>
            <Link href={BUREAU_CLASSIFIED_ADS_PATH}>{t('list')}</Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          {adId ? (
            <BreadcrumbLink asChild>
              <Link href={bureauClassifiedAdPathOf(adId)}>{t('review')}</Link>
            </BreadcrumbLink>
          ) : (
            <BreadcrumbPage>{t('review')}</BreadcrumbPage>
          )}
        </BreadcrumbItem>
        {adId && (
          <>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{t('edit')}</BreadcrumbPage>
            </BreadcrumbItem>
          </>
        )}
      </BreadcrumbList>
    </Breadcrumb>
  )
}

/**
 * En tête de « Modifier puis accepter » (F3) : le fil d'Ariane, le titre et
 * l'`alert` neutre `Info` qui dit ce que l'auteur verra.
 */
export function EditClassifiedAdIntro({adId}: {adId: string}) {
  const t = useTranslations('BureauClassifiedAdsPage.edit')

  return (
    <>
      <ReviewBreadcrumb adId={adId} />
      <h1 className="font-serif text-[34px] leading-tight font-semibold">
        {t('title')}
      </h1>
      <Alert className="bg-muted [&>svg]:size-5">
        <Info aria-hidden="true" className="text-primary" />
        <AlertDescription className="text-foreground text-base">
          {t('info')}
        </AlertDescription>
      </Alert>
    </>
  )
}

/** Historique (§3.10), une phrase : la date et le motif du dernier rejet. */
function RejectionHistory({
  rejectedAt,
  reason,
}: {
  rejectedAt: Date
  reason: string
}) {
  const t = useTranslations('BureauClassifiedAdsPage.review')
  const locale = useLocale()

  return (
    <span className="break-words">
      {t('history', {
        date: receivedAtPartsOf(rejectedAt, locale).shortDate,
        reason,
      })}
    </span>
  )
}

/** « Ce que les membres liront » : le rendu de la page B, tel quel. */
function Preview({ad}: {ad: BoardClassifiedAdDTO}) {
  const t = useTranslations('BureauClassifiedAdsPage.review')
  const titleId = useId()

  return (
    <section aria-labelledby={titleId}>
      <Card className="gap-5 px-4 py-6 shadow-none sm:px-6">
        <h2 id={titleId} className="text-xl font-semibold">
          {t('preview')}
        </h2>
        <ul className="flex flex-col">
          <PublishedClassifiedAd
            ad={{
              id: ad.id,
              title: ad.title,
              body: ad.body,
              contactPhone: ad.contactPhone,
              contactEmail: ad.contactEmail,
              publishedAt: ad.publishedAt,
            }}
          />
        </ul>
      </Card>
    </section>
  )
}

function Definition({label, children}: {label: string; children: ReactNode}) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mb-2 sm:mb-0">{children}</dd>
    </>
  )
}
