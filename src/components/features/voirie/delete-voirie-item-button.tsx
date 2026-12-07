'use client'

import {CircleAlert} from 'lucide-react'
import {useTranslations} from 'next-intl'
import {useState} from 'react'

import type {DeleteVoirieItemResult} from '@/app/[locale]/(bureau)/bureau/voirie/actions'
import {Alert, AlertDescription} from '@/components/ui/alert'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import {Button} from '@/components/ui/button'
import type {VoirieItemKind} from '@/services/types/domain/voirie-types'

/**
 * Suppression d'un chemin ou d'un portail (design s34, E3) : `outline` sous un
 * filet, jamais a cote du bouton principal ; un `alert-dialog` dit ce qui
 * disparait et son bouton `destructive` nomme l'acte. Le succes renvoie a la
 * liste ; un echec s'ecrit ici.
 */
export function DeleteVoirieItemButton({
  itemId,
  name,
  kind,
  deleteAction,
}: {
  itemId: string
  name: string
  kind: VoirieItemKind
  deleteAction: (itemId: string) => Promise<DeleteVoirieItemResult>
}) {
  const t = useTranslations('BureauVoirieFormPage.delete')
  const [error, setError] = useState<string>()
  const [isPending, setIsPending] = useState(false)
  const [open, setOpen] = useState(false)

  const confirm = async () => {
    setIsPending(true)
    setError(undefined)
    const result = await deleteAction(itemId)
    setIsPending(false)
    setOpen(false)
    if (result?.status === 'error') setError(result.message)
  }

  return (
    <div className="mt-8 flex flex-col gap-4 border-t pt-8">
      {error && (
        <Alert variant="destructive" className="border-destructive border-2">
          <CircleAlert strokeWidth={1.75} />
          <AlertDescription className="text-foreground">
            {error}
          </AlertDescription>
        </Alert>
      )}
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogTrigger asChild>
          <Button
            type="button"
            variant="outline"
            className="h-14 w-full sm:h-12 sm:w-auto sm:self-start"
          >
            {t('trigger', {name})}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('title', {name})}</AlertDialogTitle>
            <AlertDialogDescription className="text-base">
              {t(`description.${kind}`)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-14 sm:h-11">
              {t('cancel')}
            </AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              disabled={isPending}
              className="h-14 sm:h-11"
              onClick={() => void confirm()}
            >
              {t(`confirm.${kind}`)}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
