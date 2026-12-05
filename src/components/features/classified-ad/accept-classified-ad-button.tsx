'use client'

import {AlertTriangle} from 'lucide-react'
import {useTranslations} from 'next-intl'
import {useState, useTransition} from 'react'

import {Alert, AlertDescription} from '@/components/ui/alert'
import {Button} from '@/components/ui/button'

import type {AcceptClassifiedAdAction} from './classified-ad-rejection-validation'

/**
 * « Accepter telle quelle » (s35b, F1) : le seul bouton `default` de
 * l'examen. Le succès renvoie sur la file (E3) ; un échec est dit sous les
 * décisions, l'annonce reste à examiner.
 */
export function AcceptClassifiedAdButton({
  acceptAction,
}: {
  acceptAction: AcceptClassifiedAdAction
}) {
  const t = useTranslations('BureauClassifiedAdsPage')
  const [isPending, startAccepting] = useTransition()
  const [error, setError] = useState<string>()

  const accept = () => {
    setError(undefined)
    startAccepting(async () => {
      try {
        const result = await acceptAction()
        if (result?.status === 'error') setError(result.message)
      } catch {
        setError(t('errors.failed'))
      }
    })
  }

  return (
    <>
      <Button
        type="button"
        onClick={accept}
        disabled={isPending}
        className="h-14 w-full text-base sm:h-11 sm:w-auto"
      >
        {isPending ? t('review.accepting') : t('review.accept')}
      </Button>
      {error && (
        <Alert
          variant="destructive"
          className="order-last border-2 sm:basis-full"
        >
          <AlertTriangle aria-hidden="true" />
          <AlertDescription className="text-base">{error}</AlertDescription>
        </Alert>
      )}
    </>
  )
}
