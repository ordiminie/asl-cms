import {ArrowLeft, Info} from 'lucide-react'
import Link from 'next/link'
import {notFound} from 'next/navigation'
import {getTranslations} from 'next-intl/server'

import {
  getMyClassifiedAdCategoriesDal,
  getMyRejectedClassifiedAdDal,
} from '@/app/dal/classified-ad-dal'
import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import withAuth from '@/components/features/auth/with-auth'
import {ClassifiedAdForm} from '@/components/features/classified-ad/classified-ad-form'
import {CLASSIFIED_ADS_PAGE_PATH} from '@/components/features/classified-ad/classified-ad-paths'
import {DeleteMyClassifiedAdButton} from '@/components/features/classified-ad/delete-my-classified-ad-button'
import {Alert, AlertDescription} from '@/components/ui/alert'
import {PRODUCT_LOCALE} from '@/lib/helper/locale-helper'
import {receivedAtPartsOf} from '@/services/types/domain/contact-message-types'

import {
  deleteMyClassifiedAdAction,
  resubmitMyClassifiedAdAction,
} from '../../actions'

type CorrectClassifiedAdPageProps = {
  params: Promise<{id: string}>
}

/**
 * « Corriger votre annonce » (s35a, écran D4) : une annonce **rejetée** d'une
 * fiche du membre, sinon introuvable. Le motif du bureau en tête, le même
 * formulaire pré-rempli ; une catégorie supprimée depuis n'est pas reprise,
 * il faut en choisir une active (choix tranché 4). « Supprimer l'annonce »
 * vit ici, sous un filet.
 */
async function Page({params}: CorrectClassifiedAdPageProps) {
  const t = await getTranslations('ClassifiedAdFormPage')
  const {id} = await params
  const [ad, categories] = await Promise.all([
    getMyRejectedClassifiedAdDal(id),
    getMyClassifiedAdCategoriesDal(),
  ])
  if (!ad || !categories) notFound()

  const rejectedOn = ad.rejectedAt
    ? receivedAtPartsOf(ad.rejectedAt, PRODUCT_LOCALE).shortDate
    : undefined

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
        {t('correctTitle')}
      </h1>
      <Alert className="bg-muted [&>svg]:size-5">
        <Info aria-hidden="true" className="text-primary" />
        <AlertDescription className="text-foreground flex flex-col gap-2 text-base">
          <p>
            {rejectedOn
              ? t('rejected.intro', {date: rejectedOn})
              : t('rejected.introUndated')}
          </p>
          {ad.rejectionReason && (
            <p className="border-border border-l-2 pl-3">
              {ad.rejectionReason}
            </p>
          )}
          <p>{t('rejected.next')}</p>
        </AlertDescription>
      </Alert>
      <ClassifiedAdForm
        categories={categories}
        action={resubmitMyClassifiedAdAction.bind(null, ad.id)}
        mode="resubmit"
        initialValues={{
          categoryId: ad.categoryDeleted ? '' : ad.categoryId,
          title: ad.title,
          body: ad.body,
          contactPhone: ad.contactPhone ?? '',
          contactEmail: ad.contactEmail ?? '',
        }}
      />
      <div className="border-t pt-6">
        <DeleteMyClassifiedAdButton
          adId={ad.id}
          title={ad.title}
          deleteAction={deleteMyClassifiedAdAction}
          label={t('delete')}
          afterDeleteHref={CLASSIFIED_ADS_PAGE_PATH}
        />
      </div>
    </div>
  )
}

const AuthenticatedPage = withAuth(Page)

/** La garde du module passe d'abord (ADR 010, ADR 081). */
export default async function CorrectClassifiedAdPage(
  props: CorrectClassifiedAdPageProps
) {
  await requireEnabledModuleDal('annonces')
  return AuthenticatedPage(props)
}
