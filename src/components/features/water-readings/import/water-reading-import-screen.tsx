'use client'

import Link from 'next/link'
import {useTranslations} from 'next-intl'
import {startTransition, useActionState, useState} from 'react'

import {MEMBER_PROFILES_PATH} from '@/components/features/member-profile/member-profile-paths'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'

import {WaterReadingImportForm} from './water-reading-import-form'
import {WaterReadingImportReport} from './water-reading-import-report'
import type {WaterReadingImportFormState} from './water-reading-import-state'

type ImportAction = (
  prevState?: WaterReadingImportFormState,
  formData?: FormData
) => Promise<WaterReadingImportFormState>

type WaterReadingImportScreenProps = {
  associationName: string
  importAction: ImportAction
}

/**
 * Les deux ecrans de l'import des releves (s17) sur une meme route : le
 * depot, puis le rapport rendu avec le resultat de l'action. « Importer un
 * autre fichier » revient au depot ; le rapport n'est garde nulle part.
 */
export function WaterReadingImportScreen({
  associationName,
  importAction,
}: WaterReadingImportScreenProps) {
  const t = useTranslations('BureauWaterReadingImport')
  const [state, dispatch, pending] = useActionState<
    WaterReadingImportFormState | undefined,
    FormData
  >(importAction, undefined)
  const [dismissed, setDismissed] = useState<WaterReadingImportFormState>()
  const [round, setRound] = useState(0)

  const done = state?.success && state !== dismissed ? state : undefined

  return (
    <div className="flex w-full flex-col gap-6 px-4 pt-6 pb-12 sm:px-8 sm:pt-8">
      <Breadcrumb aria-label={t('breadcrumb.label')}>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href={MEMBER_PROFILES_PATH}>{t('breadcrumb.parent')}</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{t('breadcrumb.current')}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      {done?.report && done.email && done.fileName && done.importedAt ? (
        <WaterReadingImportReport
          report={done.report}
          email={done.email}
          fileName={done.fileName}
          associationName={associationName}
          importedAt={done.importedAt}
          onImportAnother={() => {
            setDismissed(done)
            setRound((value) => value + 1)
          }}
        />
      ) : (
        <>
          <div className="flex max-w-[880px] flex-col gap-2">
            <h1 className="font-serif text-[34px] leading-tight font-semibold">
              {t('title')}
            </h1>
            <p className="text-muted-foreground text-[17px]">{t('intro')}</p>
          </div>
          <WaterReadingImportForm
            key={round}
            formAction={(formData) => startTransition(() => dispatch(formData))}
            pending={pending}
            state={state?.success ? undefined : state}
          />
        </>
      )}
    </div>
  )
}
