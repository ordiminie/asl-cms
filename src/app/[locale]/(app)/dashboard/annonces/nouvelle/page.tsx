import {ArrowLeft} from 'lucide-react'
import Link from 'next/link'
import {notFound} from 'next/navigation'
import {getTranslations} from 'next-intl/server'

import {getMyClassifiedAdCategoriesDal} from '@/app/dal/classified-ad-dal'
import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import withAuth from '@/components/features/auth/with-auth'
import {ClassifiedAdForm} from '@/components/features/classified-ad/classified-ad-form'
import {CLASSIFIED_ADS_PAGE_PATH} from '@/components/features/classified-ad/classified-ad-paths'
import {Card} from '@/components/ui/card'

import {submitMyClassifiedAdAction} from '../actions'

/**
 * « Publier une annonce » (s35a, écran D). Les catégories sont celles du
 * domaine `classified_ad` de l'association du domaine appelé ; sans aucune,
 * pas de formulaire (D5). Un compte sans fiche n'a pas cette page.
 */
async function Page() {
  const t = await getTranslations('ClassifiedAdFormPage')
  const categories = await getMyClassifiedAdCategoriesDal()
  if (!categories) notFound()

  return (
    <div className="mx-auto flex w-full max-w-[68ch] flex-col gap-6">
      <Link
        href={CLASSIFIED_ADS_PAGE_PATH}
        className="text-primary focus-visible:outline-ring inline-flex h-12 items-center gap-2 self-start font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <ArrowLeft className="size-5" aria-hidden="true" />
        {t('back')}
      </Link>
      <h1 className="font-serif text-[34px] leading-tight font-semibold">
        {t('title')}
      </h1>
      {categories.length === 0 ? (
        <Card className="items-start gap-5 px-4 py-6 shadow-none sm:px-8">
          <p className="text-[17px]">{t('noCategories.text')}</p>
          <Link
            href={CLASSIFIED_ADS_PAGE_PATH}
            className="text-primary font-semibold underline underline-offset-4"
          >
            {t('noCategories.action')}
          </Link>
        </Card>
      ) : (
        <ClassifiedAdForm
          categories={categories}
          action={submitMyClassifiedAdAction}
        />
      )}
    </div>
  )
}

const AuthenticatedPage = withAuth(Page)

/** La garde du module passe d'abord (ADR 010, ADR 081). */
export default async function NewClassifiedAdPage(props: object) {
  await requireEnabledModuleDal('annonces')
  return AuthenticatedPage(props)
}
