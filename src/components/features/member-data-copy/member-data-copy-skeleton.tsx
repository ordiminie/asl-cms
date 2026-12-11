import {useTranslations} from 'next-intl'

import {Card} from '@/components/ui/card'
import {Skeleton} from '@/components/ui/skeleton'

/**
 * Ouverture de la fiche (B8) : la carte attend son état derrière son propre
 * `<Suspense>` ; titre, lignes en attente, aucun champ ni bouton (§3.23).
 */
export function MemberDataCopySkeleton() {
  const t = useTranslations('MemberDataCopyPanel')

  return (
    <section aria-label={t('loading')} aria-busy="true">
      <Card className="gap-5 px-4 py-6 shadow-none sm:px-6">
        <h2 className="font-serif text-2xl font-semibold">{t('title')}</h2>
        <Skeleton className="h-5 w-3/5" />
        <Skeleton className="h-5 w-4/5" />
        <Skeleton className="h-12 w-2/5 rounded-lg" />
      </Card>
    </section>
  )
}
