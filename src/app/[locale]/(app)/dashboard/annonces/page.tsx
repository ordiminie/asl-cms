import {ArrowLeft} from 'lucide-react'
import Link from 'next/link'
import {notFound} from 'next/navigation'
import {getTranslations} from 'next-intl/server'

import {getClassifiedAdsPageDal} from '@/app/dal/classified-ad-dal'
import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import withAuth from '@/components/features/auth/with-auth'
import {ClassifiedAdGroups} from '@/components/features/classified-ad/classified-ad-groups'
import {
  CLASSIFIED_AD_SENT,
  NEW_CLASSIFIED_AD_PATH,
} from '@/components/features/classified-ad/classified-ad-paths'
import {MyClassifiedAds} from '@/components/features/classified-ad/my-classified-ads'
import {Button} from '@/components/ui/button'

import {deleteMyClassifiedAdAction} from './actions'

type ClassifiedAdsPageProps = {
  searchParams: Promise<{annonce?: string}>
}

/**
 * Page des petites annonces de l'espace membre (s35a, écrans B et C). Les
 * annonces publiées, une carte par catégorie ; « Mes annonces » en tête quand
 * le membre en a. Un compte sans fiche n'a pas cette page (choix tranché 7).
 */
async function Page({searchParams}: ClassifiedAdsPageProps) {
  const t = await getTranslations('ClassifiedAdsPage')
  const [data, {annonce}] = await Promise.all([
    getClassifiedAdsPageDal(),
    searchParams,
  ])
  if (!data) notFound()

  return (
    <div className="flex w-full flex-col gap-6">
      <Link
        href="/dashboard"
        className="text-primary focus-visible:outline-ring inline-flex h-12 items-center gap-2 self-start font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <ArrowLeft className="size-5" aria-hidden="true" />
        {t('back')}
      </Link>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex max-w-[68ch] flex-col gap-2">
          <h1 className="font-serif text-[34px] leading-tight font-semibold">
            {t('title')}
          </h1>
          <p className="text-[17px]">{t('intro')}</p>
        </div>
        <Button asChild className="h-14 w-full text-base sm:h-12 sm:w-auto">
          <Link href={NEW_CLASSIFIED_AD_PATH}>{t('publish')}</Link>
        </Button>
      </div>
      {data.mine.length > 0 && (
        <MyClassifiedAds
          ads={data.mine}
          sent={annonce === CLASSIFIED_AD_SENT}
          deleteAction={deleteMyClassifiedAdAction}
        />
      )}
      <ClassifiedAdGroups groups={data.groups} />
    </div>
  )
}

const AuthenticatedPage = withAuth(Page)

/**
 * La garde du module passe **d'abord** (ADR 010, ADR 081) : module inactif,
 * la page est introuvable avant toute lecture de session.
 */
export default async function ClassifiedAdsPage(props: ClassifiedAdsPageProps) {
  await requireEnabledModuleDal('annonces')
  return AuthenticatedPage(props)
}
