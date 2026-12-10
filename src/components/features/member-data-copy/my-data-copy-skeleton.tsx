import {useTranslations} from 'next-intl'

import {Skeleton} from '@/components/ui/skeleton'

import {MyDataCopySection} from './my-data-copy-card'

/**
 * Ouverture de l'espace (M6) : la carte attend la lecture de son état
 * derrière son propre `<Suspense>`, occupée, sans aucun bouton (§3.23).
 */
export function MyDataCopySkeleton() {
  const t = useTranslations('MemberDataCopyCard')

  return (
    <MyDataCopySection busy label={t('loading')}>
      <Skeleton className="h-5 w-3/5" />
      <Skeleton className="h-5 w-4/5" />
      <Skeleton className="h-12 w-2/5 rounded-lg" />
    </MyDataCopySection>
  )
}
