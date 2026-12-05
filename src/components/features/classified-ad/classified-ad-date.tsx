import {useLocale} from 'next-intl'

import {receivedAtPartsOf} from '@/services/types/domain/contact-message-types'

/** Une date `jj/mm/aaaa` en chiffres tabulaires (§3.9, `data`). */
export function ClassifiedAdDate({date}: {date: Date}) {
  const locale = useLocale()

  return (
    <span className="font-mono tabular-nums">
      {receivedAtPartsOf(date, locale).shortDate}
    </span>
  )
}
