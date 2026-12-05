import {AlertTriangle, CircleCheck} from 'lucide-react'
import Link from 'next/link'
import {useTranslations} from 'next-intl'
import {type ReactNode, useId} from 'react'

import {Alert, AlertDescription} from '@/components/ui/alert'
import {Button} from '@/components/ui/button'
import {Card} from '@/components/ui/card'
import {Skeleton} from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {cn} from '@/lib/utils'
import type {
  BoardClassifiedAdDTO,
  BoardClassifiedAdsPageDTO,
} from '@/services/types/domain/classified-ad-types'

import {ClassifiedAdDate} from './classified-ad-date'
import {
  BUREAU_CLASSIFIED_AD_CATEGORIES_PATH,
  bureauClassifiedAdPathOf,
  bureauClassifiedAdsPagePathOf,
} from './classified-ad-paths'
import {
  type DeleteMyClassifiedAdAction,
  DeleteMyClassifiedAdButton,
} from './delete-my-classified-ad-button'

/** Ce que la file dit après une décision (écran E3). */
export type BureauClassifiedAdsNotice =
  | {kind: 'accepted'; title: string; category: string}
  | {kind: 'rejected'; title: string}
  | {kind: 'already_decided'}

const PENDING_COLUMNS = [
  'receivedAt',
  'category',
  'title',
  'author',
  'action',
] as const
const PUBLISHED_COLUMNS = [
  'publishedAt',
  'category',
  'title',
  'author',
  'action',
] as const

const ACTION_CLASS = 'h-14 w-full text-base sm:h-11 sm:w-auto'

/**
 * « Petites annonces » du bureau (s35b, écran E) : « À modérer », la plus
 * ancienne d'abord, action unique « Examiner » ; « Publiées », la plus récente
 * d'abord, action unique « Supprimer », paginées. Un tableau en desktop, des
 * cartes empilées sous 640 px (§3.5). Les annonces rejetées n'attendent rien
 * du bureau : elles ne figurent nulle part.
 */
export function BureauClassifiedAds({
  pending,
  published,
  hasOpenCategories,
  notice,
  deleteAction,
}: {
  pending: BoardClassifiedAdDTO[]
  published: BoardClassifiedAdsPageDTO
  hasOpenCategories: boolean
  notice?: BureauClassifiedAdsNotice
  deleteAction: DeleteMyClassifiedAdAction
}) {
  return (
    <div className="flex w-full flex-col gap-6 px-4 pt-6 pb-12 sm:px-8 sm:pt-8">
      <ListHeader />
      {notice && <DecisionNotice notice={notice} />}
      <PendingCard pending={pending} hasOpenCategories={hasOpenCategories} />
      <PublishedCard published={published} deleteAction={deleteAction} />
    </div>
  )
}

function ListHeader() {
  const t = useTranslations('BureauClassifiedAdsPage')

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex flex-col gap-2">
        <h1 className="font-serif text-[34px] leading-tight font-semibold">
          {t('title')}
        </h1>
        <p className="text-muted-foreground text-[15px]">{t('intro')}</p>
      </div>
      <Button asChild variant="outline" className={ACTION_CLASS}>
        <Link href={BUREAU_CLASSIFIED_AD_CATEGORIES_PATH}>
          {t('manageCategories')}
        </Link>
      </Button>
    </div>
  )
}

function DecisionNotice({notice}: {notice: BureauClassifiedAdsNotice}) {
  const t = useTranslations('BureauClassifiedAdsPage.decision')

  if (notice.kind === 'already_decided') {
    return (
      <Alert variant="destructive" className="border-2 [&>svg]:size-5">
        <AlertTriangle aria-hidden="true" />
        <AlertDescription className="text-base">
          {t('alreadyDecided')}
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <Alert role="status" className="[&>svg]:size-5">
      <CircleCheck aria-hidden="true" className="text-primary" />
      <AlertDescription className="text-foreground text-base">
        {notice.kind === 'accepted'
          ? t('accepted', {title: notice.title, category: notice.category})
          : t('rejected', {title: notice.title})}
      </AlertDescription>
    </Alert>
  )
}

function Section({title, children}: {title: string; children: ReactNode}) {
  const titleId = useId()

  return (
    <section aria-labelledby={titleId}>
      <Card className="gap-5 px-0 py-6 shadow-none">
        <h2 id={titleId} className="px-4 text-xl font-semibold sm:px-6">
          {title}
        </h2>
        {children}
      </Card>
    </section>
  )
}

function PendingCard({
  pending,
  hasOpenCategories,
}: {
  pending: BoardClassifiedAdDTO[]
  hasOpenCategories: boolean
}) {
  const t = useTranslations('BureauClassifiedAdsPage')

  return (
    <Section title={t('pending.title', {count: pending.length})}>
      {pending.length === 0 ? (
        <PendingEmpty hasOpenCategories={hasOpenCategories} />
      ) : (
        <>
          <div className="hidden sm:block">
            <Table>
              <ColumnsHeader columns={PENDING_COLUMNS} />
              <TableBody>
                {pending.map((ad) => (
                  <TableRow key={ad.id} className="h-14">
                    <TableCell className="px-4 align-top sm:px-6">
                      <ClassifiedAdDate date={ad.submittedAt} />
                    </TableCell>
                    <TableCell className="align-top text-[17px]">
                      <CategoryName ad={ad} />
                    </TableCell>
                    <TableCell className="max-w-80 align-top">
                      <AdTitle ad={ad} />
                    </TableCell>
                    <TableCell className="align-top text-[17px]">
                      {ad.memberName}
                    </TableCell>
                    <TableCell className="align-top">
                      <ReviewLink ad={ad} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <ul className="flex flex-col gap-4 px-4 sm:hidden">
            {pending.map((ad) => (
              <li key={ad.id}>
                <AdCard ad={ad} dateLabel={t('columns.receivedAt')}>
                  <ReviewLink ad={ad} />
                </AdCard>
              </li>
            ))}
          </ul>
        </>
      )}
    </Section>
  )
}

/** E2 : la file se vide seule, pas d'action ; sans catégorie, les créer. */
function PendingEmpty({hasOpenCategories}: {hasOpenCategories: boolean}) {
  const t = useTranslations('BureauClassifiedAdsPage.pending')

  return (
    <div className="flex flex-col items-start gap-3 px-4 sm:px-6">
      <p className="text-muted-foreground text-[17px]">
        {hasOpenCategories ? t('empty') : t('emptyNoCategories')}
      </p>
      {!hasOpenCategories && (
        <Button asChild variant="outline" className={ACTION_CLASS}>
          <Link href={BUREAU_CLASSIFIED_AD_CATEGORIES_PATH}>
            {t('emptyAction')}
          </Link>
        </Button>
      )}
    </div>
  )
}

function PublishedCard({
  published,
  deleteAction,
}: {
  published: BoardClassifiedAdsPageDTO
  deleteAction: DeleteMyClassifiedAdAction
}) {
  const t = useTranslations('BureauClassifiedAdsPage')

  return (
    <Section title={t('published.title', {count: published.total})}>
      {published.items.length === 0 ? (
        <p className="text-muted-foreground px-4 text-[17px] sm:px-6">
          {t('published.empty')}
        </p>
      ) : (
        <>
          <div className="hidden sm:block">
            <Table>
              <ColumnsHeader columns={PUBLISHED_COLUMNS} />
              <TableBody>
                {published.items.map((ad) => (
                  <TableRow key={ad.id} className="h-14">
                    <TableCell className="px-4 align-top sm:px-6">
                      {ad.publishedAt && (
                        <ClassifiedAdDate date={ad.publishedAt} />
                      )}
                    </TableCell>
                    <TableCell className="align-top text-[17px]">
                      <CategoryName ad={ad} />
                    </TableCell>
                    <TableCell className="max-w-80 align-top">
                      <AdTitle ad={ad} />
                    </TableCell>
                    <TableCell className="align-top text-[17px]">
                      {ad.memberName}
                    </TableCell>
                    <TableCell className="align-top">
                      <DeleteAd ad={ad} deleteAction={deleteAction} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <ul className="flex flex-col gap-4 px-4 sm:hidden">
            {published.items.map((ad) => (
              <li key={ad.id}>
                <AdCard ad={ad} dateLabel={t('columns.publishedAt')}>
                  <DeleteAd ad={ad} deleteAction={deleteAction} />
                </AdCard>
              </li>
            ))}
          </ul>
          <div className="px-4 sm:px-6">
            <Pagination
              page={published.page}
              totalPages={published.totalPages}
            />
          </div>
        </>
      )}
    </Section>
  )
}

function ColumnsHeader({
  columns,
}: {
  columns: typeof PENDING_COLUMNS | typeof PUBLISHED_COLUMNS
}) {
  const t = useTranslations('BureauClassifiedAdsPage.columns')

  return (
    <TableHeader>
      <TableRow>
        {columns.map((column, index) => (
          <TableHead key={column} className={cn(index === 0 && 'px-4 sm:px-6')}>
            {t(column)}
          </TableHead>
        ))}
      </TableRow>
    </TableHeader>
  )
}

/** Le titre, suivi de « Renvoyée après correction » le cas échéant. */
function AdTitle({ad}: {ad: BoardClassifiedAdDTO}) {
  const t = useTranslations('BureauClassifiedAdsPage.pending')

  return (
    <div className="flex flex-col gap-1">
      <span className="text-[17px] font-semibold break-words">{ad.title}</span>
      {ad.status === 'pending' && ad.resubmittedAt && (
        <span className="text-muted-foreground text-[15px]">
          {t('resubmitted')}
        </span>
      )}
    </div>
  )
}

/** Le nom de la catégorie, suivi de « catégorie supprimée » si elle l'a été. */
export function CategoryName({
  ad,
}: {
  ad: Pick<BoardClassifiedAdDTO, 'categoryName' | 'categoryDeleted'>
}) {
  const t = useTranslations('BureauClassifiedAdsPage')

  return (
    <>
      {ad.categoryName}
      {ad.categoryDeleted && (
        <span className="text-muted-foreground text-[15px]">
          {' '}
          {t('categoryDeleted')}
        </span>
      )}
    </>
  )
}

function ReviewLink({ad}: {ad: BoardClassifiedAdDTO}) {
  const t = useTranslations('BureauClassifiedAdsPage.pending')

  return (
    <Button asChild variant="outline" className={ACTION_CLASS}>
      <Link href={bureauClassifiedAdPathOf(ad.id)}>
        {t('review')}
        <span className="sr-only"> {t('reviewLabel', {title: ad.title})}</span>
      </Link>
    </Button>
  )
}

function DeleteAd({
  ad,
  deleteAction,
}: {
  ad: BoardClassifiedAdDTO
  deleteAction: DeleteMyClassifiedAdAction
}) {
  return (
    <DeleteMyClassifiedAdButton
      adId={ad.id}
      title={ad.title}
      deleteAction={deleteAction}
      namespace="BureauClassifiedAdsPage.delete"
      authorName={ad.memberName}
    />
  )
}

/** Une ligne sous 640 px : titre en tête, paires dans l'ordre des colonnes. */
function AdCard({
  ad,
  dateLabel,
  children,
}: {
  ad: BoardClassifiedAdDTO
  dateLabel: string
  children: ReactNode
}) {
  const t = useTranslations('BureauClassifiedAdsPage.columns')
  const date = ad.status === 'published' ? ad.publishedAt : ad.submittedAt

  return (
    <Card className="gap-3 px-4 py-4 shadow-none">
      <AdTitle ad={ad} />
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[17px]">
        <dt className="text-muted-foreground">{dateLabel}</dt>
        <dd>{date && <ClassifiedAdDate date={date} />}</dd>
        <dt className="text-muted-foreground">{t('category')}</dt>
        <dd>
          <CategoryName ad={ad} />
        </dd>
        <dt className="text-muted-foreground">{t('author')}</dt>
        <dd>{ad.memberName}</dd>
      </dl>
      {children}
    </Card>
  )
}

/**
 * « Précédent / Suivant » écrits (§2.1, §3.13). Un contrôle désactivé reste
 * annoncé : le bureau lit qu'il est au bout de la liste.
 */
function Pagination({page, totalPages}: {page: number; totalPages: number}) {
  const t = useTranslations('BureauClassifiedAdsPage.pagination')

  return (
    <nav
      className="flex flex-wrap items-center justify-between gap-3"
      aria-label={t('label')}
    >
      <PageLink page={page - 1} disabled={page <= 1} label={t('previous')} />
      <span className="text-muted-foreground text-[15px]">
        {t('position', {page, total: totalPages})}
      </span>
      <PageLink
        page={page + 1}
        disabled={page >= totalPages}
        label={t('next')}
      />
    </nav>
  )
}

function PageLink({
  page,
  disabled,
  label,
}: {
  page: number
  disabled: boolean
  label: string
}) {
  if (disabled) {
    return (
      <Button
        type="button"
        variant="outline"
        className="h-14 sm:h-11"
        disabled
        aria-disabled="true"
      >
        {label}
      </Button>
    )
  }

  return (
    <Button asChild variant="outline" className="h-14 sm:h-11">
      <Link href={bureauClassifiedAdsPagePathOf(page)}>{label}</Link>
    </Button>
  )
}

/** Chargement (E2) : `skeleton` sur les listes seules. */
export function BureauClassifiedAdsSkeleton() {
  return (
    <div
      aria-busy="true"
      className="flex w-full flex-col gap-6 px-4 pt-6 pb-12 sm:px-8 sm:pt-8"
    >
      <ListHeader />
      {['pending', 'published'].map((list) => (
        <Card key={list} className="gap-4 px-4 py-6 shadow-none sm:px-6">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </Card>
      ))}
    </div>
  )
}
