'use client'

import Link from 'next/link'
import {useTranslations} from 'next-intl'
import {useId} from 'react'

import {memberProfilePathOf} from '@/components/features/member-profile/member-profile-paths'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type {
  MemberDataCopyDTO,
  MemberDataCopyPanelDTO,
} from '@/services/types/domain/member-data-copy-types'

import {CopyStatusBadge, dayOf, shortDateOf} from './member-data-copy-parts'

const DASH = '—'
const DATA_CLASS = 'font-mono font-medium tabular-nums whitespace-nowrap'

/** L'adresse d'une page de l'historique : la fiche, avec le paramètre `copies`. */
export const copiesPagePathOf = (memberProfileId: string, page: number) =>
  `${memberProfilePathOf(memberProfileId)}?copies=${page}`

/** L'état affiché d'une copie : « Remise » dès qu'une remise est tracée. */
export const displayedStatusOf = (copy: MemberDataCopyDTO) =>
  copy.deliveredOn ? ('delivered' as const) : copy.status

function Delivered({copy}: {copy: MemberDataCopyDTO}) {
  const t = useTranslations('MemberDataCopyPanel')
  if (!copy.deliveredOn || !copy.deliveryMode) return <>{DASH}</>
  return (
    <>
      <span className={DATA_CLASS}>{dayOf(copy.deliveredOn)}</span>{' '}
      <span className="text-muted-foreground">
        {t(`deliveryModes.${copy.deliveryMode}`)}
      </span>
    </>
  )
}

/**
 * « Historique des demandes » (critère 7, preuve du délai) : chaque copie qui
 * couvre la fiche, du bureau et en ligne, plus récentes d'abord ; aucune
 * action par ligne. Cartes empilées sous 640 px (§3.5) ; « Précédent /
 * Suivant » écrits s'il y a plus d'une page.
 */
export function MemberDataCopyHistory({
  memberProfileId,
  history,
}: {
  memberProfileId: string
  history: MemberDataCopyPanelDTO['history']
}) {
  const t = useTranslations('MemberDataCopyPanel')
  const titleId = useId()
  const {items, page, pageCount} = history

  return (
    <section
      aria-labelledby={titleId}
      className="border-border flex flex-col gap-4 border-t pt-5"
    >
      <h3 id={titleId} className="text-[17px] font-semibold">
        {t('history.title')}
      </h3>
      {items.length === 0 ? (
        <p className="text-[17px]">{t('history.empty')}</p>
      ) : (
        <>
          <Table className="hidden text-[15px] sm:table">
            <TableCaption className="sr-only">
              {t('history.caption')}
            </TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>{t('history.columns.receivedOn')}</TableHead>
                <TableHead>{t('history.columns.channel')}</TableHead>
                <TableHead>{t('history.columns.readyAt')}</TableHead>
                <TableHead>{t('history.columns.deliveredOn')}</TableHead>
                <TableHead>{t('history.columns.status')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((copy) => (
                <TableRow key={copy.id}>
                  <TableCell className={DATA_CLASS}>
                    {dayOf(copy.receivedOn)}
                  </TableCell>
                  <TableCell>{t(`channels.${copy.channel}`)}</TableCell>
                  <TableCell className={DATA_CLASS}>
                    {copy.readyAt ? shortDateOf(copy.readyAt) : DASH}
                  </TableCell>
                  <TableCell>
                    <Delivered copy={copy} />
                  </TableCell>
                  <TableCell>
                    <CopyStatusBadge
                      status={displayedStatusOf(copy)}
                      namespace="MemberDataCopyPanel"
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <ul className="flex flex-col gap-3 sm:hidden">
            {items.map((copy) => (
              <li key={copy.id} className="rounded-lg border p-4 text-[15px]">
                <div className="flex items-center justify-between gap-2">
                  <span>
                    {t('history.columns.receivedOn')}{' '}
                    <span className={DATA_CLASS}>{dayOf(copy.receivedOn)}</span>
                  </span>
                  <CopyStatusBadge
                    status={displayedStatusOf(copy)}
                    namespace="MemberDataCopyPanel"
                  />
                </div>
                <p>
                  {t('history.columns.channel')} :{' '}
                  {t(`channels.${copy.channel}`)}
                </p>
                <p>
                  {t('history.columns.readyAt')} :{' '}
                  {copy.readyAt ? shortDateOf(copy.readyAt) : DASH}
                </p>
                <p>
                  {t('history.columns.deliveredOn')} : <Delivered copy={copy} />
                </p>
              </li>
            ))}
          </ul>
          {pageCount > 1 && (
            <nav className="flex items-center gap-4 text-[15px]">
              {page > 1 && (
                <Link
                  href={copiesPagePathOf(memberProfileId, page - 1)}
                  className="text-primary font-semibold underline underline-offset-4"
                >
                  {t('history.previous')}
                </Link>
              )}
              <span className="text-muted-foreground">
                {t('history.page', {page, count: pageCount})}
              </span>
              {page < pageCount && (
                <Link
                  href={copiesPagePathOf(memberProfileId, page + 1)}
                  className="text-primary font-semibold underline underline-offset-4"
                >
                  {t('history.next')}
                </Link>
              )}
            </nav>
          )}
        </>
      )}
    </section>
  )
}
