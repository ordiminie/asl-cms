import {CircleAlert, CircleCheck} from 'lucide-react'
import Link from 'next/link'
import {useTranslations} from 'next-intl'

import {Alert, AlertDescription, AlertTitle} from '@/components/ui/alert'
import {Button} from '@/components/ui/button'
import type {
  BureauVoirieDTO,
  VoirieItemKind,
} from '@/services/types/domain/voirie-types'

import {VoirieItemList, type VoirieReorderAction} from './voirie-item-list'
import {type VoiriePlanAction, VoiriePlanCard} from './voirie-plan-card'

/** Ce que l'ecran dit au retour du formulaire (patron s09). */
export type BureauVoirieNotice =
  | {
      kind: 'saved'
      name: string
      statusName: string
      list: VoirieItemKind
      position: number
      total: number
    }
  | {kind: 'deleted'}
  | {kind: 'not_found'}

/**
 * Ecran « Voirie » du bureau (design s34, ecran C) : titre, barre d'outils
 * (un seul `default`), message de retour ancre sous le titre, puis trois
 * cartes dans l'ordre de la page publique — le plan, les chemins, les
 * portails.
 */
export function BureauVoirie({
  voirie,
  associationName,
  notice,
  reorderAction,
  replacePlanAction,
}: {
  voirie: BureauVoirieDTO
  associationName: string
  notice?: BureauVoirieNotice
  reorderAction: VoirieReorderAction
  replacePlanAction: VoiriePlanAction
}) {
  const t = useTranslations('BureauVoiriePage')

  return (
    <div className="flex w-full max-w-190 flex-col gap-6 px-4 pt-6 pb-12 sm:px-8 sm:pt-8">
      <div className="flex flex-col gap-2">
        <h1 className="font-serif text-[34px] leading-tight font-semibold">
          {t('title')}
        </h1>
        <p className="text-muted-foreground text-[15px]">{t('lead')}</p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <Button
          asChild
          variant="outline"
          className="h-14 w-full sm:h-12 sm:w-auto"
        >
          <Link href="/bureau/voirie/statuts">{t('manageStatuses')}</Link>
        </Button>
        <Button asChild className="h-14 w-full sm:h-12 sm:w-auto">
          <Link href="/bureau/voirie/nouveau">{t('add')}</Link>
        </Button>
      </div>

      {notice && <VoirieNotice notice={notice} />}

      <VoiriePlanCard
        plan={voirie.plan}
        associationName={associationName}
        replaceAction={replacePlanAction}
      />
      <VoirieItemList
        kind="path"
        items={voirie.paths}
        reorderAction={reorderAction}
      />
      <VoirieItemList
        kind="gate"
        items={voirie.gates}
        reorderAction={reorderAction}
      />
    </div>
  )
}

function VoirieNotice({notice}: {notice: BureauVoirieNotice}) {
  const t = useTranslations('BureauVoiriePage.notice')

  if (notice.kind === 'not_found') {
    return (
      <Alert variant="destructive" className="border-destructive border-2">
        <CircleAlert strokeWidth={1.75} />
        <AlertTitle>{t('notFound')}</AlertTitle>
        <AlertDescription className="text-foreground">
          {t('notFoundHelp')}
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <Alert role="status">
      <CircleCheck className="text-primary" strokeWidth={1.75} />
      <AlertDescription className="text-foreground text-[17px]">
        {notice.kind === 'deleted' ? (
          t('deleted')
        ) : (
          <p>
            <strong>
              {t('saved', {name: notice.name, status: notice.statusName})}
            </strong>{' '}
            {t('savedPosition', {
              position: notice.position,
              total: notice.total,
              list: t(`lists.${notice.list}`),
            })}
          </p>
        )}
      </AlertDescription>
    </Alert>
  )
}
