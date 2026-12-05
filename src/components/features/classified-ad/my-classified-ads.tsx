import {CircleCheck} from 'lucide-react'
import Link from 'next/link'
import {useTranslations} from 'next-intl'
import {useId} from 'react'

import {Alert, AlertDescription} from '@/components/ui/alert'
import {Button} from '@/components/ui/button'
import {Card} from '@/components/ui/card'
import type {MyClassifiedAdDTO} from '@/services/types/domain/classified-ad-types'

import {ClassifiedAdDate} from './classified-ad-date'
import {correctClassifiedAdPathOf} from './classified-ad-paths'
import {ClassifiedAdStatusBadge} from './classified-ad-status-badge'
import {
  type DeleteMyClassifiedAdAction,
  DeleteMyClassifiedAdButton,
} from './delete-my-classified-ad-button'

/**
 * « Mes annonces » (design s35a, écran C) : les annonces des fiches du
 * membre, statut, motif d'un rejet, « publiée après modification ». **Une
 * seule action par ligne** : corriger une rejetée, supprimer les autres.
 */
export function MyClassifiedAds({
  ads,
  sent,
  deleteAction,
}: {
  ads: MyClassifiedAdDTO[]
  sent: boolean
  deleteAction: DeleteMyClassifiedAdAction
}) {
  const t = useTranslations('ClassifiedAdsPage.mine')
  const titleId = useId()

  return (
    <section aria-labelledby={titleId}>
      <Card className="gap-5 px-4 py-6 shadow-none sm:px-6">
        <h2 id={titleId} className="font-serif text-xl font-semibold">
          {t('title')}
        </h2>
        {sent && (
          <Alert role="status" className="[&>svg]:size-5">
            <CircleCheck aria-hidden="true" className="text-primary" />
            <AlertDescription className="text-foreground text-base">
              <p className="font-semibold">{t('sentTitle')}</p>
              <p>{t('sentDetail')}</p>
            </AlertDescription>
          </Alert>
        )}
        <ul className="flex flex-col divide-y">
          {ads.map((ad) => (
            <MyClassifiedAdLine
              key={ad.id}
              ad={ad}
              deleteAction={deleteAction}
            />
          ))}
        </ul>
      </Card>
    </section>
  )
}

function MyClassifiedAdLine({
  ad,
  deleteAction,
}: {
  ad: MyClassifiedAdDTO
  deleteAction: DeleteMyClassifiedAdAction
}) {
  const t = useTranslations('ClassifiedAdsPage')
  const category = ad.categoryDeleted
    ? t('deletedCategory', {name: ad.categoryName})
    : ad.categoryName
  const published = ad.status === 'published' && ad.publishedAt

  return (
    <li className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <div className="flex min-w-0 flex-col gap-2">
        <span className="text-[17px] font-semibold">{ad.title}</span>
        <span className="text-muted-foreground text-[15px]">
          {published ? (
            <>
              {t('mine.publishedOn', {category})}{' '}
              <ClassifiedAdDate date={ad.publishedAt as Date} />
            </>
          ) : (
            <>
              {t('mine.sentOn', {category})}{' '}
              <ClassifiedAdDate date={ad.submittedAt} />
            </>
          )}
        </span>
        <div>
          <ClassifiedAdStatusBadge status={ad.status} />
        </div>
        {ad.status === 'published' && ad.editedByBoard && (
          <span className="text-muted-foreground text-[15px]">
            {t('mine.editedByBoard')}
          </span>
        )}
        {ad.status === 'rejected' && ad.rejectionReason && (
          <p className="border-border border-l-2 pl-3 text-[17px]">
            <span className="font-semibold">{t('mine.reason')}</span>{' '}
            {ad.rejectionReason}
          </p>
        )}
      </div>
      <div className="shrink-0">
        {ad.status === 'rejected' ? (
          <Button
            asChild
            variant="outline"
            className="h-14 w-full text-base sm:h-12 sm:w-auto"
          >
            <Link href={correctClassifiedAdPathOf(ad.id)}>
              {t('mine.correct')}
            </Link>
          </Button>
        ) : (
          <DeleteMyClassifiedAdButton
            adId={ad.id}
            title={ad.title}
            deleteAction={deleteAction}
          />
        )}
      </div>
    </li>
  )
}
