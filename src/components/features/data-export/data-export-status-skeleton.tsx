import {useTranslations} from 'next-intl'

import {Card} from '@/components/ui/card'
import {Skeleton} from '@/components/ui/skeleton'

/**
 * Ouverture de la page (planche E) : la carte « Votre export » attend la
 * lecture de l'état derrière `<Suspense>`, occupée, sans aucun bouton.
 */
export function DataExportStatusSkeleton() {
  const t = useTranslations('BureauDataExportPage.status')

  return (
    <Card
      role="region"
      aria-busy="true"
      aria-label={t('loading')}
      className="gap-4 px-4 py-4 shadow-none sm:px-6 sm:py-6"
    >
      <h2 className="font-serif text-[20px] leading-snug font-semibold">
        {t('title')}
      </h2>
      <Skeleton className="h-5 w-3/5" />
      <Skeleton className="h-5 w-4/5" />
      <Skeleton className="h-12 w-2/5 rounded-lg" />
    </Card>
  )
}
