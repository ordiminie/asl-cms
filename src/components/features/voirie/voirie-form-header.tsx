import Link from 'next/link'
import {useTranslations} from 'next-intl'

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import type {VoirieItemKind} from '@/services/types/domain/voirie-types'

type VoirieFormHeaderProps =
  | {mode: 'create'}
  | {
      mode: 'edit'
      name: string
      kind: VoirieItemKind
      position: number
      total: number
    }

/**
 * En-tete des pages du formulaire (design s34, E1 et E3) : `breadcrumb`
 * « Voirie › … », `h1`, puis la ligne `meta` qui dit ou l'element paraitra.
 */
export function VoirieFormHeader(props: VoirieFormHeaderProps) {
  const t = useTranslations('BureauVoirieFormPage')

  const current = props.mode === 'create' ? t('create.title') : props.name
  const title =
    props.mode === 'create'
      ? t('create.title')
      : t('edit.title', {name: props.name})
  const lead =
    props.mode === 'create'
      ? t('create.lead')
      : t('edit.lead', {
          kind: t(`edit.kinds.${props.kind}`),
          position: props.position,
          total: props.total,
        })

  return (
    <div className="flex flex-col gap-3">
      <Breadcrumb aria-label={t('breadcrumb.label')}>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href="/bureau/voirie">{t('breadcrumb.parent')}</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{current}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <h1 className="font-serif text-[34px] leading-tight font-semibold text-pretty">
        {title}
      </h1>
      <p className="text-muted-foreground text-[15px]">{lead}</p>
    </div>
  )
}
