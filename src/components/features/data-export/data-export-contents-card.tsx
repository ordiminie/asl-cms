import {useTranslations} from 'next-intl'

import {Card} from '@/components/ui/card'

const FILES = ['csv', 'json', 'originals', 'readme'] as const
const FAMILIES = [
  'owners',
  'site',
  'documents',
  'campaigns',
  'messages',
  'configuration',
] as const

/**
 * « Ce que contient l'archive » (design s38, carte 2) : statique, toujours
 * rendue. Les modules ne sont pas énumérés en dur (critère 9) : cités en
 * exemple.
 */
export function DataExportContentsCard() {
  const t = useTranslations('BureauDataExportPage.contents')

  return (
    <Card
      role="region"
      aria-labelledby="data-export-contents-title"
      className="gap-4 px-4 py-4 shadow-none sm:px-6 sm:py-6"
    >
      <h2
        id="data-export-contents-title"
        className="font-serif text-[20px] leading-snug font-semibold"
      >
        {t('title')}
      </h2>
      <p className="text-[17px]">{t('intro')}</p>
      <ul className="flex list-disc flex-col gap-1 pl-5 text-[17px]">
        {FILES.map((file) => (
          <li key={file}>{t(`files.${file}`)}</li>
        ))}
      </ul>
      <ul className="flex flex-col gap-3">
        {FAMILIES.map((family) => (
          <li key={family} className="border-l-2 pl-3 text-[17px]">
            <span className="block font-semibold">
              {t(`families.${family}.title`)}
            </span>
            {t(`families.${family}.description`)}
          </li>
        ))}
      </ul>
      <p className="text-[17px]">{t('modules')}</p>
      <p className="text-muted-foreground text-[15px]">{t('privacy')}</p>
    </Card>
  )
}
