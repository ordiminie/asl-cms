import {useTranslations} from 'next-intl'

import {Badge} from '@/components/ui/badge'
import {isoToFrenchDate} from '@/components/ui/date-field-format'
import {receivedAtPartsOf} from '@/services/types/domain/contact-message-types'
import type {MemberDataCopyStatus} from '@/services/types/domain/member-data-copy-types'

/**
 * Formes partagées des deux cartes de la copie (s40) : paires d'état (forme
 * « Compteur » de §3.13), dates `jj/mm/aaaa à hh:mm` (heure de Paris), taille
 * écrite, badge d'état d'une tâche de fond (§3.23). Les textes viennent du
 * namespace de la carte appelante.
 */

type Translate = (
  key: string,
  values?: Record<string, string | number>
) => string

const BYTES_PER_MEGABYTE = 1_000_000
const BYTES_PER_GIGABYTE = 1_000_000_000

/** `jj/mm/aaaa à hh:mm`, heure de Paris (§3.6). */
export const dateTimeOf = (t: Translate, instant: Date): string => {
  const parts = receivedAtPartsOf(instant, 'fr')
  return t('dateTime', {
    date: parts.shortDate,
    hour: parts.hour,
    minute: parts.minute,
  })
}

/** `jj/mm/aaaa` d'un instant, jour de Paris. */
export const shortDateOf = (instant: Date): string =>
  receivedAtPartsOf(instant, 'fr').shortDate

/** `jj/mm/aaaa` d'un jour ISO. */
export const dayOf = (isoDay: string): string => isoToFrenchDate(isoDay)

/** Taille écrite : « 248 Mo », « 1,5 Go ». */
export const sizeOf = (t: Translate, bytes: number): string =>
  bytes >= BYTES_PER_GIGABYTE
    ? t('sizeGigabytes', {
        size: (bytes / BYTES_PER_GIGABYTE).toLocaleString('fr-FR', {
          maximumFractionDigits: 1,
        }),
      })
    : t('sizeMegabytes', {
        size: Math.max(1, Math.round(bytes / BYTES_PER_MEGABYTE)),
      })

export type CopyPair = {label: string; value: string; text?: boolean}

/** Les paires d'état : 4 colonnes, 2 sous 1 024 px, une par ligne sous 640 px. */
export function CopyPairs({pairs}: {pairs: CopyPair[]}) {
  return (
    <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
      {pairs.map((pair) => (
        <div
          key={pair.label}
          className="flex flex-row justify-between gap-1 sm:flex-col"
        >
          <dt className="text-muted-foreground text-[15px]">{pair.label}</dt>
          <dd
            className={
              pair.text
                ? 'text-[17px]'
                : 'font-mono text-[17px] font-medium tabular-nums'
            }
          >
            {pair.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

const BADGE_VARIANTS = {
  requested: 'secondary',
  running: 'secondary',
  ready: 'outline',
  failed: 'destructive',
  expired: 'outline',
  delivered: 'outline',
} as const

/** Le badge d'état ; « Remise » prend la forme « terminé » (manque 1 du design). */
export function CopyStatusBadge({
  status,
  namespace,
}: {
  status: MemberDataCopyStatus | 'delivered'
  namespace: 'MemberDataCopyCard' | 'MemberDataCopyPanel'
}) {
  const t = useTranslations(namespace)
  const muted =
    status === 'ready' || status === 'expired' || status === 'delivered'
  return (
    <Badge
      variant={BADGE_VARIANTS[status]}
      className={muted ? 'text-muted-foreground' : undefined}
    >
      {t(`badges.${status}`)}
    </Badge>
  )
}
