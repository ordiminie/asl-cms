import type {ContentFileFormat} from '@/services/types/domain/content-file-types'

const FORMAT_LABELS: Partial<Record<ContentFileFormat, string>> = {
  png: 'PNG',
  jpeg: 'JPEG',
  webp: 'WebP',
}

/** Le format du plan, tel qu'on l'ecrit a cote de son poids. */
export const voiriePlanFormatLabel = (format: ContentFileFormat): string =>
  FORMAT_LABELS[format] ?? format.toUpperCase()

const DAY_FORMAT = new Intl.DateTimeFormat('fr', {
  timeZone: 'Europe/Paris',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

/** Le jour de depot du plan, en `jj/mm/aaaa` heure de Paris. */
export const voiriePlanDay = (uploadedAt: Date | string): string =>
  DAY_FORMAT.format(new Date(uploadedAt))
