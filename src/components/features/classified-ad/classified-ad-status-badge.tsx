import {useTranslations} from 'next-intl'

import {Badge} from '@/components/ui/badge'
import type {ClassifiedAdStatus} from '@/services/types/domain/classified-ad-types'

/**
 * Statut de modération d'une annonce (design s35a, manque 2), composé avec la
 * règle des statuts de workflow du §3.10 : en attente = `secondary` ; rejetée
 * (attend l'auteur) = `outline` + point `primary`, jamais en rouge ; publiée
 * (étape close) = `outline`, texte `muted-foreground`.
 */
export function ClassifiedAdStatusBadge({
  status,
}: {
  status: ClassifiedAdStatus
}) {
  const t = useTranslations('ClassifiedAdsPage.mine.status')

  if (status === 'pending') {
    return <Badge variant="secondary">{t(status)}</Badge>
  }

  if (status === 'rejected') {
    return (
      <Badge variant="outline" className="gap-2">
        <span aria-hidden="true" className="bg-primary size-2 rounded-full" />
        {t(status)}
      </Badge>
    )
  }

  return (
    <Badge variant="outline" className="text-muted-foreground">
      {t(status)}
    </Badge>
  )
}
