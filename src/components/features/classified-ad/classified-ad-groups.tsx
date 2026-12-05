import {useTranslations} from 'next-intl'
import {useId} from 'react'

import {Card} from '@/components/ui/card'
import type {
  ClassifiedAdCategoryGroupDTO,
  PublicClassifiedAdDTO,
} from '@/services/types/domain/classified-ad-types'

import {ClassifiedAdDate} from './classified-ad-date'
import {telHrefOf} from './classified-ad-paths'

/**
 * Les annonces publiées, une `card` par catégorie non vide (design s35a,
 * écran B, manque 1). **Aucune identité de l'auteur** : seules les
 * coordonnées qu'il a choisi d'afficher. Sans annonce : l'état vide (B2).
 */
export function ClassifiedAdGroups({
  groups,
}: {
  groups: ClassifiedAdCategoryGroupDTO[]
}) {
  const t = useTranslations('ClassifiedAdsPage')

  if (groups.length === 0) {
    return (
      <Card className="px-4 py-6 shadow-none sm:px-6">
        <p className="text-[17px]">{t('empty')}</p>
      </Card>
    )
  }

  return (
    <>
      {groups.map((group) => (
        <ClassifiedAdGroup key={group.categoryId} group={group} />
      ))}
    </>
  )
}

function ClassifiedAdGroup({group}: {group: ClassifiedAdCategoryGroupDTO}) {
  const t = useTranslations('ClassifiedAdsPage')
  const titleId = useId()

  return (
    <section aria-labelledby={titleId}>
      <Card className="gap-5 px-4 py-6 shadow-none sm:px-6">
        <h2 id={titleId} className="font-serif text-xl font-semibold">
          {group.categoryDeleted
            ? t('deletedCategory', {name: group.categoryName})
            : group.categoryName}
        </h2>
        <ul className="flex flex-col divide-y">
          {group.ads.map((ad) => (
            <PublishedClassifiedAd key={ad.id} ad={ad} />
          ))}
        </ul>
      </Card>
    </section>
  )
}

/**
 * Une annonce telle que les membres la lisent (écran B) ; réutilisée telle
 * quelle par l'aperçu de l'examen du bureau (s35b, choix 9), où l'annonce
 * n'a pas encore de date de publication.
 */
export function PublishedClassifiedAd({
  ad,
}: {
  ad: Omit<PublicClassifiedAdDTO, 'publishedAt'> & {publishedAt: Date | null}
}) {
  const t = useTranslations('ClassifiedAdsPage.ad')

  return (
    <li className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
      <h3 className="text-[17px] font-semibold">{ad.title}</h3>
      <p className="max-w-[68ch] text-[17px] whitespace-pre-line">{ad.body}</p>
      <dl className="flex flex-col gap-1 text-[15px] sm:flex-row sm:flex-wrap sm:gap-x-6">
        {ad.contactPhone && (
          <ContactPair label={t('phone')}>
            <a
              href={telHrefOf(ad.contactPhone)}
              className="text-primary font-semibold underline underline-offset-4"
            >
              {ad.contactPhone}
            </a>
          </ContactPair>
        )}
        {ad.contactEmail && (
          <ContactPair label={t('email')}>
            <a
              href={`mailto:${ad.contactEmail}`}
              className="text-primary font-semibold break-all underline underline-offset-4"
            >
              {ad.contactEmail}
            </a>
          </ContactPair>
        )}
        {ad.publishedAt && (
          <ContactPair label={t('publishedOn')}>
            <ClassifiedAdDate date={ad.publishedAt} />
          </ContactPair>
        )}
      </dl>
    </li>
  )
}

function ContactPair({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-wrap gap-x-2">
      <dt className="font-semibold">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}
