'use client'

import {CircleAlert} from 'lucide-react'
import Link from 'next/link'
import {useTranslations} from 'next-intl'
import {useId, useState, useTransition} from 'react'

import type {VoirieActionResult} from '@/app/[locale]/(bureau)/bureau/voirie/actions'
import {Alert, AlertDescription, AlertTitle} from '@/components/ui/alert'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {SortableList} from '@/components/ui/sortable-list'
import type {
  BureauVoirieItemDTO,
  VoirieItemKind,
} from '@/services/types/domain/voirie-types'

import {VoirieStatusBadge} from './voirie-status-badge'

export type VoirieReorderAction = (
  kind: VoirieItemKind,
  orderedIds: string[]
) => Promise<VoirieActionResult>

/**
 * Une liste ordonnable du bureau, chemins **ou** portails (design s34, ecran C,
 * manque 4) : sa propre `<SortableList />`, donc sa propre bande d'annulation
 * et sa propre annonce `aria-live`. Un element ne se deplace que dans sa
 * liste. L'ecriture est optimiste ; un echec remet l'ordre precedent et le dit
 * au-dessus de **cette** liste.
 */
export function VoirieItemList({
  kind,
  items: initialItems,
  reorderAction,
}: {
  kind: VoirieItemKind
  items: BureauVoirieItemDTO[]
  reorderAction: VoirieReorderAction
}) {
  const t = useTranslations('BureauVoiriePage')
  const headingId = useId()
  const [items, setItems] = useState(initialItems)
  const [failed, setFailed] = useState(false)
  const [, startTransition] = useTransition()

  const reorder = (nextItems: BureauVoirieItemDTO[]) => {
    const previousItems = items
    setFailed(false)
    setItems(nextItems)

    startTransition(async () => {
      try {
        const result = await reorderAction(
          kind,
          nextItems.map((item) => item.id)
        )
        if (result.status === 'ok') return
      } catch {
        // L'echec est dit ci-dessous, comme un refus.
      }
      setItems(previousItems)
      setFailed(true)
    })
  }

  return (
    <section aria-labelledby={headingId}>
      <Card className="gap-4 px-4 py-4 shadow-none sm:px-6 sm:py-6">
        <CardHeader className="px-0">
          <CardTitle>
            <h2 id={headingId} className="text-xl leading-snug font-semibold">
              {t(`lists.${kind}.title`, {count: items.length})}
            </h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 px-0">
          {failed && (
            <Alert
              variant="destructive"
              className="border-destructive border-2"
            >
              <CircleAlert strokeWidth={1.75} />
              <AlertTitle>
                {t('errors.reorderTitle', {
                  list: t(`notice.lists.${kind}`),
                })}
              </AlertTitle>
              <AlertDescription className="text-foreground">
                {t('errors.reorderHelp')}
              </AlertDescription>
            </Alert>
          )}

          {items.length === 0 ? (
            <div className="flex flex-col items-start gap-3">
              <p className="text-muted-foreground text-[17px]">
                {t(`lists.${kind}.empty`)}
              </p>
              <Button asChild variant="outline" className="h-14 sm:h-11">
                <Link href="/bureau/voirie/nouveau">
                  {t(`lists.${kind}.emptyAction`)}
                </Link>
              </Button>
            </div>
          ) : (
            <SortableList
              items={items}
              getId={(item) => item.id}
              getLabel={(item) => item.name}
              onReorder={(nextItems) => reorder(nextItems)}
              renderItem={(item) => <VoirieItemRow item={item} />}
            />
          )}
        </CardContent>
      </Card>
    </section>
  )
}

function VoirieItemRow({item}: {item: BureauVoirieItemDTO}) {
  const t = useTranslations('BureauVoiriePage.lists')

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-[17px] font-semibold">{item.name}</span>
          <VoirieStatusBadge name={item.statusName} />
        </div>
        {item.message && (
          <p className="text-muted-foreground text-[15px] whitespace-pre-line">
            {item.message}
          </p>
        )}
      </div>
      <Button
        asChild
        variant="outline"
        className="h-14 w-full shrink-0 sm:h-11 sm:w-auto"
      >
        <Link
          href={`/bureau/voirie/${item.id}`}
          aria-label={t('editLabel', {name: item.name})}
        >
          {t('edit')}
        </Link>
      </Button>
    </div>
  )
}
