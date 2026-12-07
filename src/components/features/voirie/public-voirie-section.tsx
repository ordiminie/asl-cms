import {useId} from 'react'

import type {PublicVoirieItemDTO} from '@/services/types/domain/voirie-types'

import {VoirieStatusBadge} from './voirie-status-badge'

/**
 * Une section de la page publique (design s34, manque 3) : un `h2`, puis les
 * elements dans l'ordre du bureau, separes par un filet, sans carte. Un
 * element : nom, badge neutre, puis le message s'il existe — retours a la
 * ligne conserves. Une section vide n'est pas rendue (par l'appelant).
 */
export function PublicVoirieSection({
  title,
  items,
}: {
  title: string
  items: readonly PublicVoirieItemDTO[]
}) {
  const headingId = useId()

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <h2
        id={headingId}
        className="font-serif text-[26px] leading-tight font-semibold"
      >
        {title}
      </h2>
      <ul className="divide-border flex list-none flex-col divide-y">
        {items.map((item) => (
          <li key={item.id} className="flex flex-col gap-2 py-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <h3 className="text-[18px] leading-snug font-semibold">
                {item.name}
              </h3>
              <VoirieStatusBadge name={item.statusName} />
            </div>
            {item.message && (
              <p className="text-[18px] leading-[1.65] whitespace-pre-line">
                {item.message}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
