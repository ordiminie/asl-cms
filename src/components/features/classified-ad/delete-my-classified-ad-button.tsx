'use client'

import {CircleAlert} from 'lucide-react'
import {useRouter} from 'next/navigation'
import {useTranslations} from 'next-intl'
import {useState, useTransition} from 'react'

import {Alert, AlertDescription} from '@/components/ui/alert'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import {Button, buttonVariants} from '@/components/ui/button'

export type DeleteMyClassifiedAdResult =
  {status: 'deleted'} | {status: 'error'; message: string}

export type DeleteMyClassifiedAdAction = (
  adId: string
) => Promise<DeleteMyClassifiedAdResult>

/**
 * « Supprimer » une annonce (design s35a, C2 ; F4 pour le bureau, s35b) :
 * irréversible, donc un `alert-dialog` qui nomme l'annonce ; un échec est dit
 * sous le bouton, l'annonce reste dans la liste.
 */
export function DeleteMyClassifiedAdButton({
  adId,
  title,
  deleteAction,
  label,
  afterDeleteHref,
  namespace = 'ClassifiedAdsPage.mine',
  authorName,
}: {
  adId: string
  title: string
  deleteAction: DeleteMyClassifiedAdAction
  /** Le libellé du bouton déclencheur ; « Supprimer » par défaut. */
  label?: string
  /** Où aller après la suppression (page de correction, D4) ; sinon rester. */
  afterDeleteHref?: string
  /** Les textes : ceux de l'auteur par défaut, ceux du bureau en s35b. */
  namespace?: 'ClassifiedAdsPage.mine' | 'BureauClassifiedAdsPage.delete'
  /** Le nom de la fiche de l'auteur, que le bureau lit dans le dialogue. */
  authorName?: string
}) {
  const t = useTranslations(namespace)
  const router = useRouter()
  const [isPending, startDeleting] = useTransition()
  const [error, setError] = useState<string>()

  const confirm = () => {
    setError(undefined)
    startDeleting(async () => {
      const result = await deleteAction(adId)
      if (result.status === 'error') setError(result.message)
      else if (afterDeleteHref) router.push(afterDeleteHref)
    })
  }

  return (
    <div className="flex flex-col gap-2">
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button
            type="button"
            variant="outline"
            className="h-14 w-full text-base sm:h-12 sm:w-auto"
            disabled={isPending}
          >
            {isPending ? t('deleteDialog.pending') : (label ?? t('delete'))}
            <span className="sr-only"> {t('deleteLabel', {title})}</span>
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('deleteDialog.title', {title})}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('deleteDialog.description', {name: authorName ?? ''})}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('deleteDialog.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({variant: 'destructive'})}
              onClick={confirm}
            >
              {t('deleteDialog.confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {error && (
        <Alert variant="destructive">
          <CircleAlert strokeWidth={1.75} />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </div>
  )
}
