import {AlertTriangle, Droplet, Info} from 'lucide-react'
import Link from 'next/link'
import {useFormatter, useTranslations} from 'next-intl'
import {type ReactNode, useId} from 'react'

import {Alert, AlertDescription, AlertTitle} from '@/components/ui/alert'
import {Badge} from '@/components/ui/badge'
import {Card} from '@/components/ui/card'
import {isoToFrenchDate} from '@/components/ui/date-field-format'
import {Skeleton} from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type {
  MyMeterHistoryDTO,
  MyWaterConsumptionDTO,
  MyWaterReadingDTO,
  MyWaterReadingYearDTO,
} from '@/services/types/domain/member-space-types'

const LOADING_LINES = [0, 1, 2]

const mono = (chunks: ReactNode) => (
  <span className="font-mono font-medium tabular-nums">{chunks}</span>
)

const PARCEL_LIST = new Intl.ListFormat('fr', {
  style: 'long',
  type: 'conjunction',
})

/**
 * « Ma consommation d'eau » (s18, ecran 1) : une section par terrain — un
 * compteur — dans l'ordre de « Mes terrains », puis un tableau par annee,
 * releves decroissants. Aucun total, aucun identifiant de fiche, de parcelle
 * ni de releve. Sans aucun releve, le seul message d'attente (1d) ; une
 * lecture echouee, la seule alerte (1f).
 */
export function MyWaterConsumptionCard({
  consumption,
}: {
  consumption: MyWaterConsumptionDTO
}) {
  const t = useTranslations('MemberSpacePage.waterConsumption')

  if (consumption.status === 'unavailable') {
    return (
      <MyWaterConsumptionSection footer={null}>
        <Alert className="border-warning-border bg-warning text-warning-foreground [&>svg]:size-5">
          <AlertTriangle aria-hidden="true" />
          <AlertTitle className="text-base">{t('unavailableTitle')}</AlertTitle>
          <AlertDescription className="text-warning-foreground text-base">
            {t('unavailableBody')}
          </AlertDescription>
        </Alert>
      </MyWaterConsumptionSection>
    )
  }

  if (!consumption.hasAnyReading) {
    return (
      <MyWaterConsumptionSection footer={t('question')}>
        <IconLine icon={Droplet}>{t('empty')}</IconLine>
      </MyWaterConsumptionSection>
    )
  }

  return (
    <MyWaterConsumptionSection footer={t('mistake')}>
      <p className="text-muted-foreground text-[15px]">
        {t('intro', {count: consumption.landCount})}
      </p>
      <div className="flex flex-col divide-y">
        {consumption.meters.map((meter, index) => (
          <MeterHistory key={index} meter={meter} />
        ))}
      </div>
    </MyWaterConsumptionSection>
  )
}

/** Chargement (1e) : trois lignes en `skeleton`. */
export function MyWaterConsumptionCardLoading() {
  return (
    <MyWaterConsumptionSection busy footer={null}>
      {LOADING_LINES.map((line) => (
        <Skeleton key={line} className="bg-muted h-14 w-full" />
      ))}
    </MyWaterConsumptionSection>
  )
}

function MyWaterConsumptionSection({
  busy = false,
  footer,
  children,
}: {
  busy?: boolean
  footer: string | null
  children: ReactNode
}) {
  const t = useTranslations('MemberSpacePage.waterConsumption')
  const titleId = useId()

  return (
    <section aria-labelledby={titleId} aria-busy={busy || undefined}>
      <Card className="gap-5 px-4 py-6 shadow-none sm:px-6">
        <h2 id={titleId} className="font-serif text-xl font-semibold">
          {t('title')}
        </h2>
        {children}
        {footer && (
          <p className="border-t pt-4 text-[17px]">
            {footer}{' '}
            <Link
              href="/contact"
              className="text-primary font-semibold underline underline-offset-4"
            >
              {t('contact')}
            </Link>
          </p>
        )}
      </Card>
    </section>
  )
}

function IconLine({
  icon: Icon,
  children,
}: {
  icon: typeof Droplet
  children: ReactNode
}) {
  return (
    <p className="flex items-start gap-3 text-[17px]">
      <Icon
        aria-hidden="true"
        className="text-primary mt-0.5 size-5 shrink-0"
        strokeWidth={1.75}
      />
      <span>{children}</span>
    </p>
  )
}

/**
 * Un terrain (1a a 1c) : titre par ses parcelles, le nom de la fiche s'il
 * differe du compte, le compteur et la date de vente ; puis ses annees, ou
 * la phrase du compteur sans releve ou du terrain sans compteur.
 */
function MeterHistory({meter}: {meter: MyMeterHistoryDTO}) {
  const t = useTranslations('MemberSpacePage.waterConsumption')
  const titleId = useId()
  const [single] = meter.parcelNumbers

  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0"
    >
      <h3 id={titleId} className="text-[17px]">
        <span className="font-semibold">
          {meter.parcelNumbers.length === 1
            ? t.rich('parcel', {number: single, mono})
            : t.rich('parcels', {
                numbers: PARCEL_LIST.format(meter.parcelNumbers),
                mono,
              })}
        </span>
        <span className="text-muted-foreground text-[15px] font-normal">
          {[
            meter.holderName,
            meter.meterNumber === null
              ? t('meterMissing')
              : t.rich('meter', {number: meter.meterNumber, mono}),
            meter.soldOn && t('soldOn', {date: isoToFrenchDate(meter.soldOn)}),
          ]
            .filter(Boolean)
            .map((part, index) => (
              <span key={index}>
                {' · '}
                {part}
              </span>
            ))}
        </span>
      </h3>
      {meter.meterNumber === null ? (
        <IconLine icon={Info}>{t('noMeter')}</IconLine>
      ) : meter.years.length === 0 ? (
        <IconLine icon={Droplet}>{t('noReading')}</IconLine>
      ) : (
        meter.years.map((year) => <ReadingYear key={year.year} year={year} />)
      )}
      {meter.soldOn && (
        <p className="text-muted-foreground text-[15px]">{t('afterSale')}</p>
      )}
    </section>
  )
}

/** Une annee : un tableau en ordinateur, des cartes sous 640 px (§3.5). */
function ReadingYear({year}: {year: MyWaterReadingYearDTO}) {
  const t = useTranslations('MemberSpacePage.waterConsumption')

  return (
    <>
      <h4 className="text-[17px] font-semibold">{year.year}</h4>
      <div className="hidden sm:block">
        <Table aria-label={t('caption', {year: year.year})}>
          <TableHeader className="bg-muted">
            <TableRow>
              <TableHead>{t('columns.readOn')}</TableHead>
              <TableHead className="text-right">{t('columns.index')}</TableHead>
              <TableHead>{t('columns.consumption')}</TableHead>
              <TableHead>{t('columns.mention')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {year.readings.map((reading) => (
              <TableRow key={reading.readOn} className="h-14">
                <TableCell className="font-mono tabular-nums">
                  {isoToFrenchDate(reading.readOn)}
                </TableCell>
                <TableCell className="text-right font-mono tabular-nums">
                  <Volume value={reading.indexValue} />
                </TableCell>
                <TableCell className="whitespace-normal">
                  <Consumption reading={reading} />
                </TableCell>
                <TableCell>
                  {reading.isEstimated && <EstimatedBadge />}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="flex flex-col gap-3 sm:hidden">
        {year.readings.map((reading) => (
          <li key={reading.readOn}>
            <ReadingCard reading={reading} />
          </li>
        ))}
      </ul>
    </>
  )
}

function Volume({value}: {value: number}) {
  const t = useTranslations('MemberSpacePage.waterConsumption')
  const format = useFormatter()

  return <>{t('volume', {value: format.number(value)})}</>
}

/**
 * La consommation de la periode : le chiffre et la date du releve precedent ;
 * « Premier releve de ce compteur ici » sans precedent visible ; un tiret et
 * le renvoi au bureau pour un index en recul, jamais un chiffre negatif.
 */
function Consumption({reading}: {reading: MyWaterReadingDTO}) {
  const t = useTranslations('MemberSpacePage.waterConsumption')

  if (reading.regression) {
    return (
      <span className="flex flex-col">
        <span className="font-mono tabular-nums">—</span>
        <span className="text-muted-foreground text-[15px]">
          {t('regression')}
        </span>
      </span>
    )
  }
  if (reading.consumption === null || reading.since === null) {
    return (
      <span className="text-muted-foreground text-[15px]">{t('first')}</span>
    )
  }
  return (
    <span className="flex flex-col">
      <span className="font-mono tabular-nums">
        <Volume value={reading.consumption} />
      </span>
      <span className="text-muted-foreground text-[15px]">
        {t('since', {date: isoToFrenchDate(reading.since)})}
      </span>
    </span>
  )
}

function EstimatedBadge() {
  const t = useTranslations('MemberSpacePage.waterConsumption')

  return <Badge variant="secondary">{t('estimated')}</Badge>
}

/** Un releve sous 640 px : la date en titre, le badge, puis les paires. */
function ReadingCard({reading}: {reading: MyWaterReadingDTO}) {
  const t = useTranslations('MemberSpacePage.waterConsumption')

  return (
    <div
      data-testid="my-water-reading-card"
      className="flex flex-col gap-3 rounded-lg border p-4"
    >
      <p className="font-mono text-[17px] font-semibold tabular-nums">
        {isoToFrenchDate(reading.readOn)}
      </p>
      {reading.isEstimated && <EstimatedBadge />}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[17px]">
        <dt className="text-muted-foreground">{t('columns.index')}</dt>
        <dd className="font-mono tabular-nums">
          <Volume value={reading.indexValue} />
        </dd>
        <dt className="text-muted-foreground">{t('columns.consumption')}</dt>
        <dd>
          <Consumption reading={reading} />
        </dd>
      </dl>
    </div>
  )
}
