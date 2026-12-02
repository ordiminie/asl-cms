'use client'

import {
  AlertTriangle,
  CircleCheck,
  Clock,
  Lock,
  Mail,
  Upload,
} from 'lucide-react'
import Link from 'next/link'
import {useTranslations} from 'next-intl'
import {ReactNode, useId, useState} from 'react'

import {
  pageOf,
  Pager,
} from '@/components/features/admin/member-import/member-import-report'
import {
  MEMBER_PROFILES_PATH,
  memberProfilePathOf,
} from '@/components/features/member-profile/member-profile-paths'
import {Alert, AlertDescription, AlertTitle} from '@/components/ui/alert'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  displayReadOn,
  type WaterReadingImportReportDTO,
  type WaterReadingRejectionDTO,
  type WaterReadingReportEmailOutcome,
} from '@/services/types/domain/water-reading-import-types'

/** Lignes par page : 25 en tableau, 10 en cartes sous 640 px (§3.5). */
const TABLE_PAGE_SIZE = 25
const CARD_PAGE_SIZE = 10

const NAMESPACE = 'BureauWaterReadingImport.report'

type Translate = ReturnType<typeof useTranslations>

type WaterReadingImportReportProps = {
  report: WaterReadingImportReportDTO
  email: WaterReadingReportEmailOutcome
  fileName: string
  associationName: string
  /** Fin de l'import, ISO 8601. */
  importedAt: string
  onImportAnother: () => void
}

type ReportKind = 'done' | 'nothing_new' | 'none_useful'

const kindOf = (report: WaterReadingImportReportDTO): ReportKind => {
  if (report.linesImported === 0) return 'none_useful'
  return report.readingsRecorded > 0 ? 'done' : 'nothing_new'
}

const formatImportedAt = (iso: string): string =>
  new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(iso))

/** Le motif d'une ligne mise de cote, avec les valeurs en cause. */
const reasonOf = (t: Translate, rejection: WaterReadingRejectionDTO) => {
  const key = `reasons.${rejection.reason}`
  const date = rejection.readOn ? displayReadOn(rejection.readOn) : ''
  switch (rejection.reason) {
    case 'duplicate_meter': {
      return t(key, {related: rejection.relatedLine ?? 0})
    }
    case 'unreadable_index': {
      return t(key, {date})
    }
    case 'index_decrease': {
      return t(key, {
        value: rejection.value ?? 0,
        date,
        previousValue: rejection.previousValue ?? 0,
        previousDate: rejection.previousReadOn
          ? displayReadOn(rejection.previousReadOn)
          : '',
      })
    }
    case 'conflicting_reading': {
      return t(key, {
        storedValue: rejection.storedValue ?? 0,
        date,
        value: rejection.value ?? 0,
      })
    }
    default: {
      return t(key)
    }
  }
}

/** Une ligne d'une section : des cellules, dans l'ordre des colonnes. */
type SectionRow = {key: string; cells: ReactNode[]}

const mono = (value: ReactNode) => (
  <span className="font-mono break-all">{value}</span>
)

/**
 * Ecran 2 du design s17 : le rapport d'import des releves, rendu avec le
 * resultat de l'action et conserve nulle part (ADR 047). Bandeau, mention
 * d'envoi par email, bilan (compteur `dl`, §3.13), puis trois sections.
 */
export function WaterReadingImportReport({
  report,
  email,
  fileName,
  associationName,
  importedAt,
  onImportAnother,
}: WaterReadingImportReportProps) {
  const t = useTranslations(NAMESPACE)
  const kind = kindOf(report)

  return (
    <div className="flex w-full max-w-[960px] flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="font-serif text-[34px] leading-tight font-semibold">
          {t('title')}
        </h1>
        <p className="text-muted-foreground text-[15px]">
          <span className="font-mono">{fileName}</span> · {associationName} ·{' '}
          <span className="font-mono">{formatImportedAt(importedAt)}</span>
        </p>
      </div>

      <ResultBanner
        report={report}
        kind={kind}
        associationName={associationName}
      />
      <EmailNotice email={email} />

      <p className="text-muted-foreground flex items-start gap-2 text-[15px]">
        <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        {t('privacy')}
      </p>

      <Summary report={report} kind={kind} />

      <ReportSection
        name="rejections"
        columns={[
          t('columns.line'),
          t('columns.meter'),
          t('columns.fileParcel'),
          t('columns.reason'),
        ]}
        rows={report.rejections.map((row) => ({
          key: `${row.line}-${row.reason}`,
          cells: [
            mono(row.line),
            mono(row.meterNumber || t('noValue')),
            mono(row.parcelNumber || t('noValue')),
            reasonOf(t, row),
          ],
        }))}
      />
      {kind !== 'none_useful' && (
        <>
          <ReportSection
            name="parcelMismatches"
            columns={[
              t('columns.line'),
              t('columns.meter'),
              t('columns.parcelInFile'),
              t('columns.parcelOnSite'),
              t('columns.profile'),
            ]}
            rows={report.parcelMismatches.map((row) => ({
              key: String(row.line),
              cells: [
                mono(row.line),
                mono(row.meterNumber),
                mono(row.fileParcelNumber),
                mono(row.siteParcelNumber),
                row.memberProfileId ? (
                  <Link
                    href={memberProfilePathOf(row.memberProfileId)}
                    className="font-semibold underline underline-offset-4"
                  >
                    {row.memberName}
                  </Link>
                ) : (
                  t('noProfile')
                ),
              ],
            }))}
          />
          <ReportSection
            name="unowned"
            columns={[
              t('columns.line'),
              t('columns.meter'),
              t('columns.parcel'),
              t('columns.unownedDates'),
            ]}
            rows={report.unownedReadings.map((row) => ({
              key: String(row.line),
              cells: [
                mono(row.line),
                mono(row.meterNumber),
                mono(row.parcelNumber),
                mono(row.dates.map(displayReadOn).join(', ')),
              ],
            }))}
          />
        </>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <Button asChild className="h-14 w-full sm:h-12 sm:w-auto">
          <Link href={MEMBER_PROFILES_PATH}>{t('backToList')}</Link>
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-14 w-full sm:h-12 sm:w-auto"
          onClick={onImportAnother}
        >
          <Upload aria-hidden="true" />
          {t('importAnother')}
        </Button>
      </div>
    </div>
  )
}

function ResultBanner({
  report,
  kind,
  associationName,
}: {
  report: WaterReadingImportReportDTO
  kind: ReportKind
  associationName: string
}) {
  const t = useTranslations(NAMESPACE)

  if (kind === 'none_useful') {
    return (
      <Alert variant="destructive" className="border-2">
        <AlertTriangle aria-hidden="true" />
        <AlertTitle>{t('noneUsefulTitle')}</AlertTitle>
        <AlertDescription>
          {t('noneUsefulBody', {name: associationName})}
        </AlertDescription>
      </Alert>
    )
  }

  const rejected = report.rejections.length
  return (
    <Alert role="status">
      <CircleCheck aria-hidden="true" />
      <AlertTitle className="text-[17px]">
        {kind === 'done'
          ? t('done', {
              readings: report.readingsRecorded,
              meters: report.metersRecorded,
            })
          : t('nothingNew')}
      </AlertTitle>
      <AlertDescription>
        {kind === 'done'
          ? t('toReview', {
              rejected,
              points:
                report.parcelMismatches.length + report.unownedReadings.length,
            })
          : t('stillRejected', {rejected})}
      </AlertDescription>
    </Alert>
  )
}

/** L'envoi du rapport par email : parti, reporte (2d), ou non. */
function EmailNotice({email}: {email: WaterReadingReportEmailOutcome}) {
  const t = useTranslations(NAMESPACE)

  if (email.status === 'deferred') {
    return (
      <Alert>
        <Clock aria-hidden="true" />
        <AlertTitle>{t('emailDeferredTitle')}</AlertTitle>
        <AlertDescription>
          {t('emailDeferredBody', {date: displayReadOn(email.until)})}
        </AlertDescription>
      </Alert>
    )
  }

  const text =
    email.status === 'sent'
      ? t('emailSent', {count: email.recipients})
      : email.status === 'failed'
        ? t('emailFailed')
        : t('emailNoRecipient')
  return (
    <p className="text-muted-foreground flex items-start gap-2 text-[15px]">
      <Mail aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      {text}
    </p>
  )
}

/** Le bilan : un compteur `dl` (§3.13), une paire par ligne sous 640 px. */
function Summary({
  report,
  kind,
}: {
  report: WaterReadingImportReportDTO
  kind: ReportKind
}) {
  const t = useTranslations(NAMESPACE)
  const headingId = useId()
  const lines: [string, ReactNode][] = [
    [t('summary.linesRead'), report.linesRead],
    [t('summary.linesImported'), report.linesImported],
    [t('summary.linesRejected'), report.linesRejected],
    [t('summary.membersConcerned'), report.membersConcerned],
  ]
  const readings: [string, ReactNode][] = [
    [t('summary.readingsRecorded'), report.readingsRecorded],
    [t('summary.readingsAlreadyPresent'), report.readingsAlreadyPresent],
    [
      t('summary.period'),
      report.period
        ? t('periodValue', {
            from: displayReadOn(report.period.from),
            to: displayReadOn(report.period.to),
          })
        : t('noPeriod'),
    ],
    [t('summary.estimatedReadings'), report.estimatedReadings],
  ]

  return (
    <section aria-labelledby={headingId}>
      <Card className="gap-4 shadow-none">
        <CardContent className="flex flex-col gap-4">
          <h2 id={headingId} className="font-serif text-[26px] font-semibold">
            {t('summaryTitle')}
          </h2>
          <Figures figures={lines} />
          {kind !== 'none_useful' && (
            <>
              <hr className="border-border" />
              <Figures figures={readings} />
            </>
          )}
        </CardContent>
      </Card>
    </section>
  )
}

function Figures({figures}: {figures: [string, ReactNode][]}) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-4">
      {figures.map(([label, value]) => (
        <div
          key={label}
          className="flex items-baseline justify-between gap-3 sm:flex-col sm:items-start sm:gap-1"
        >
          <dt className="text-muted-foreground text-[15px]">{label}</dt>
          <dd className="font-mono text-[17px] tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

type SectionName = 'rejections' | 'parcelMismatches' | 'unowned'

/**
 * Une carte de section : titre et decompte, phrase d'usage, tableau pagine a
 * 25 en ordinateur, cartes paginees a 10 sous 640 px. Vide, elle se reduit a
 * son titre « (0) » et une ligne en `muted-foreground`.
 */
function ReportSection({
  name,
  columns,
  rows,
}: {
  name: SectionName
  columns: string[]
  rows: SectionRow[]
}) {
  const t = useTranslations(`${NAMESPACE}.sections`)
  const headingId = useId()

  return (
    <section aria-labelledby={headingId}>
      <Card className="gap-4 shadow-none">
        <CardContent className="flex flex-col gap-4">
          <h3 id={headingId} className="text-[20px] font-semibold">
            {t(`${name}.title`)}{' '}
            <span className="font-mono font-medium">({rows.length})</span>
          </h3>
          {rows.length === 0 ? (
            <p className="text-muted-foreground text-[15px]">
              {t(`${name}.empty`)}
            </p>
          ) : (
            <>
              <p className="text-[15px]">{t(`${name}.intro`)}</p>
              <PagedRows
                caption={t(`${name}.title`)}
                columns={columns}
                rows={rows}
              />
            </>
          )}
        </CardContent>
      </Card>
    </section>
  )
}

function PagedRows({
  caption,
  columns,
  rows,
}: {
  caption: string
  columns: string[]
  rows: SectionRow[]
}) {
  const [tablePage, setTablePage] = useState(1)
  const [cardPage, setCardPage] = useState(1)
  const tableRows = pageOf(rows, tablePage, TABLE_PAGE_SIZE)
  const cardRows = pageOf(rows, cardPage, CARD_PAGE_SIZE)

  return (
    <>
      <div className="hidden flex-col gap-3 sm:flex">
        <Table aria-label={caption}>
          <TableHeader className="bg-muted">
            <TableRow>
              {columns.map((column) => (
                <TableHead key={column}>{column}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {tableRows.map((row) => (
              <TableRow key={row.key} className="even:bg-muted/40 h-14">
                {row.cells.map((cell, index) => (
                  <TableCell key={columns[index]} className="whitespace-normal">
                    {cell}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Pager
          page={tablePage}
          pageSize={TABLE_PAGE_SIZE}
          total={rows.length}
          onPage={setTablePage}
        />
      </div>
      <div className="flex flex-col gap-3 sm:hidden">
        <ul className="flex flex-col gap-3">
          {cardRows.map((row) => (
            <li key={row.key}>
              <Card className="gap-1 py-4 shadow-none">
                <CardContent>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[16px]">
                    {row.cells.map((cell, index) => (
                      <CardPair
                        key={columns[index]}
                        label={columns[index]}
                        value={cell}
                      />
                    ))}
                  </dl>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
        <Pager
          page={cardPage}
          pageSize={CARD_PAGE_SIZE}
          total={rows.length}
          onPage={setCardPage}
          compact
        />
      </div>
    </>
  )
}

function CardPair({label, value}: {label: string; value: ReactNode}) {
  return (
    <>
      <dt className="text-muted-foreground text-[15px]">{label}</dt>
      <dd>{value}</dd>
    </>
  )
}
