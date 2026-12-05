import {Info} from 'lucide-react'
import Link from 'next/link'
import {useTranslations} from 'next-intl'
import {useId} from 'react'

import {Alert, AlertDescription} from '@/components/ui/alert'
import {Button} from '@/components/ui/button'
import {Card} from '@/components/ui/card'
import type {MyClassifiedAdsSummaryDTO} from '@/services/types/domain/classified-ad-types'

/** La page des petites annonces de l'espace membre (s35a, écran B). */
export const CLASSIFIED_ADS_PATH = '/dashboard/annonces'

/**
 * « Petites annonces » (s35a, écran A) : une phrase et un bouton `outline`.
 * Quand une annonce du membre a été rejetée, une `alert` neutre le prévient
 * (D1, sans email). Rendue seulement si le module est actif (ADR 081).
 */
export function MyClassifiedAdsCard({
  summary,
}: {
  summary: MyClassifiedAdsSummaryDTO
}) {
  const t = useTranslations('MemberSpacePage.classifiedAds')
  const titleId = useId()

  return (
    <section aria-labelledby={titleId}>
      <Card className="gap-5 px-4 py-6 shadow-none sm:px-6">
        <h2 id={titleId} className="font-serif text-xl font-semibold">
          {t('title')}
        </h2>
        {summary.hasRejected ? (
          <Alert role="status" className="bg-muted [&>svg]:size-5">
            <Info aria-hidden="true" className="text-primary" />
            <AlertDescription className="text-foreground text-base">
              {t('rejected')}
            </AlertDescription>
          </Alert>
        ) : (
          <p className="text-[17px]">{t('description')}</p>
        )}
        <Button
          asChild
          variant="outline"
          className="h-14 w-full text-base sm:h-12 sm:w-auto sm:self-start"
        >
          <Link href={CLASSIFIED_ADS_PATH}>{t('open')}</Link>
        </Button>
      </Card>
    </section>
  )
}
