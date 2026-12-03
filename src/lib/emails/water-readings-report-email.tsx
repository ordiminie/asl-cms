import {getTranslations} from 'next-intl/server'
import {type CSSProperties} from 'react'
import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from 'react-email'

import type {SupportedLocale} from '@/lib/helper/locale-helper'
import type {AccentHue} from '@/services/types/domain/association-settings-types'
import {receivedAtPartsOf} from '@/services/types/domain/contact-message-types'
import {
  displayReadOn,
  WaterReadingImportReportDTO,
  WaterReadingRejection,
} from '@/services/types/domain/water-reading-import-types'

import {
  CONTACT_MESSAGE_PREVIEW_MAX_LENGTH,
  CONTACT_MESSAGE_SUBJECT_MAX_LENGTH,
  fitToLength,
} from './contact-message-email'
import {
  EMAIL_COLORS,
  EMAIL_DARK_CLASSES,
  EMAIL_FONTS,
  emailDarkModeCss,
  getEmailAccent,
} from './theme'

/** L'association telle que l'email la montre : nom, teinte, logo PNG. */
export type WaterReadingsReportEmailAssociation = {
  name: string
  /** URL absolue d'un logo PNG ; absente, le nom seul. */
  logoUrl?: string
  hue: AccentHue
}

/**
 * Ce que l'email transporte du rapport : des comptages, des numeros de ligne
 * et des compteurs. **Ni nom ni parcelle** : aucune donnee nominative ne
 * quitte le site (plan s17, tache 7).
 */
export type WaterReadingsReportEmailSummary = {
  linesRead: number
  linesImported: number
  linesRejected: number
  readingsRecorded: number
  readingsAlreadyPresent: number
  parcelMismatches: number
  unownedReadings: number
  period: {from: string; to: string} | null
  rejections: {
    line: number
    meterNumber: string
    reason: WaterReadingRejection
  }[]
}

/** Reduit le rapport a ce que l'email a le droit de porter. */
export const emailSummaryOf = (
  report: WaterReadingImportReportDTO
): WaterReadingsReportEmailSummary => ({
  linesRead: report.linesRead,
  linesImported: report.linesImported,
  linesRejected: report.linesRejected,
  readingsRecorded: report.readingsRecorded,
  readingsAlreadyPresent: report.readingsAlreadyPresent,
  parcelMismatches: report.parcelMismatches.length,
  unownedReadings: report.unownedReadings.length,
  period: report.period,
  rejections: report.rejections.map(({line, meterNumber, reason}) => ({
    line,
    meterNumber,
    reason,
  })),
})

export type WaterReadingsReportMailProps = {
  association: WaterReadingsReportEmailAssociation
  summary: WaterReadingsReportEmailSummary
  fileName: string
  importedAt: Date
  /** Adresse absolue de l'import des releves dans le back-office. */
  importUrl: string
  locale: SupportedLocale
}

/** Objet : 60 caracteres au plus, pre-en-tete : 90 (design system §5.6). */
export const WATER_READINGS_REPORT_SUBJECT_MAX_LENGTH =
  CONTACT_MESSAGE_SUBJECT_MAX_LENGTH
export const WATER_READINGS_REPORT_PREVIEW_MAX_LENGTH =
  CONTACT_MESSAGE_PREVIEW_MAX_LENGTH

export const WATER_READINGS_REPORT_NAMESPACE = 'email.waterReadings.report'

type Translate = Awaited<ReturnType<typeof getTranslations>>

/** Les paires du bilan, dans l'ordre de l'ecran. */
export const summaryRowsOf = (
  t: Translate,
  summary: WaterReadingsReportEmailSummary
): {label: string; value: string}[] => [
  {label: t('labels.linesRead'), value: String(summary.linesRead)},
  {label: t('labels.linesImported'), value: String(summary.linesImported)},
  {label: t('labels.linesRejected'), value: String(summary.linesRejected)},
  {
    label: t('labels.readingsRecorded'),
    value: String(summary.readingsRecorded),
  },
  {
    label: t('labels.readingsAlreadyPresent'),
    value: String(summary.readingsAlreadyPresent),
  },
  {
    label: t('labels.parcelMismatches'),
    value: String(summary.parcelMismatches),
  },
  {label: t('labels.unownedReadings'), value: String(summary.unownedReadings)},
  {
    label: t('labels.period'),
    value: summary.period
      ? t('periodValue', {
          from: displayReadOn(summary.period.from),
          to: displayReadOn(summary.period.to),
        })
      : t('noPeriod'),
  },
]

/** L'en-tete du rapport : fichier, date et heure de Paris, association. */
export const introOf = (
  t: Translate,
  props: Pick<
    WaterReadingsReportMailProps,
    'fileName' | 'importedAt' | 'association' | 'locale'
  >
): string => {
  const at = receivedAtPartsOf(props.importedAt, props.locale)
  return t('intro', {
    fileName: props.fileName,
    date: at.shortDate,
    hour: at.hour,
    minute: at.minute,
    name: props.association.name,
  })
}

const EMAIL_WIDTH = 600
const LOGO_SIZE = 36

const bodyStyle: CSSProperties = {
  margin: 0,
  padding: 0,
  backgroundColor: EMAIL_COLORS.background,
  color: EMAIL_COLORS.foreground,
  fontFamily: EMAIL_FONTS.body,
  fontSize: '17px',
  lineHeight: 1.6,
}

const paragraphStyle: CSSProperties = {
  margin: '0 0 20px',
  fontSize: '17px',
  lineHeight: 1.6,
  color: EMAIL_COLORS.foreground,
}

const cellStyle: CSSProperties = {
  padding: '6px 8px',
  borderBottom: `1px solid ${EMAIL_COLORS.border}`,
  fontSize: '15px',
  lineHeight: 1.5,
  color: EMAIL_COLORS.foreground,
  textAlign: 'left',
  verticalAlign: 'top',
}

const headCellStyle: CSSProperties = {
  ...cellStyle,
  fontWeight: 600,
  color: EMAIL_COLORS.mutedForeground,
}

/**
 * Email au Bureau et a la Presidence : le rapport d'un import de releves
 * d'eau (s17, ecran 3), sur le patron des notifications au bureau de s19.
 * Comptages et lignes mises de cote seulement ; le detail se lit sur le site.
 */
export default async function WaterReadingsReportMail(
  props: WaterReadingsReportMailProps
) {
  const {association, summary, importUrl, locale} = props
  const t = await getTranslations({
    locale,
    namespace: WATER_READINGS_REPORT_NAMESPACE,
  })
  const accent = getEmailAccent(association.hue)
  const preview = fitToLength(
    t('preview', {
      recorded: summary.readingsRecorded,
      name: association.name,
    }),
    WATER_READINGS_REPORT_PREVIEW_MAX_LENGTH
  )
  const c = EMAIL_DARK_CLASSES

  return (
    <Html lang={locale}>
      <Head>
        <meta name="color-scheme" content="light dark" />
        <meta name="supported-color-schemes" content="light dark" />
        <style>{emailDarkModeCss()}</style>
      </Head>
      <Preview>{preview}</Preview>
      <Body style={bodyStyle} className={`${c.background} ${c.text}`}>
        <Container
          width={EMAIL_WIDTH}
          className={c.background}
          style={{
            maxWidth: `${EMAIL_WIDTH}px`,
            backgroundColor: EMAIL_COLORS.background,
          }}
        >
          <Section
            style={{
              backgroundColor: accent.surface,
              borderBottom: `3px solid ${accent.solid}`,
              padding: '16px 40px',
            }}
          >
            <table role="presentation" cellPadding={0} cellSpacing={0}>
              <tbody>
                <tr>
                  {association.logoUrl && (
                    <td style={{paddingRight: '12px', verticalAlign: 'middle'}}>
                      <Img
                        src={association.logoUrl}
                        alt={association.name}
                        width={LOGO_SIZE}
                        height={LOGO_SIZE}
                        style={{display: 'block'}}
                      />
                    </td>
                  )}
                  <td
                    style={{
                      verticalAlign: 'middle',
                      fontFamily: EMAIL_FONTS.heading,
                      fontSize: '20px',
                      fontWeight: 600,
                      color: accent.foreground,
                    }}
                  >
                    {association.name}
                  </td>
                </tr>
              </tbody>
            </table>
          </Section>

          <Section style={{padding: '32px 40px'}}>
            <Heading
              as="h1"
              className={c.text}
              style={{
                margin: '0 0 20px',
                fontFamily: EMAIL_FONTS.heading,
                fontSize: '24px',
                fontWeight: 600,
                color: EMAIL_COLORS.foreground,
              }}
            >
              {t('title')}
            </Heading>
            <Text className={c.text} style={paragraphStyle}>
              {introOf(t, props)}
            </Text>

            <table
              role="presentation"
              cellPadding={0}
              cellSpacing={0}
              width="100%"
              style={{marginBottom: '24px', borderCollapse: 'collapse'}}
            >
              <tbody>
                {summaryRowsOf(t, summary).map((row) => (
                  <tr key={row.label}>
                    <td className={c.textMuted} style={headCellStyle}>
                      {row.label}
                    </td>
                    <td
                      className={c.text}
                      style={{...cellStyle, textAlign: 'right'}}
                    >
                      {row.value}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <Heading
              as="h2"
              className={c.text}
              style={{
                margin: '0 0 12px',
                fontFamily: EMAIL_FONTS.heading,
                fontSize: '19px',
                fontWeight: 600,
                color: EMAIL_COLORS.foreground,
              }}
            >
              {t('rejectedTitle')}
            </Heading>
            {summary.rejections.length === 0 ? (
              <Text className={c.text} style={paragraphStyle}>
                {t('rejectedNone')}
              </Text>
            ) : (
              <table
                role="presentation"
                cellPadding={0}
                cellSpacing={0}
                width="100%"
                style={{marginBottom: '24px', borderCollapse: 'collapse'}}
              >
                <tbody>
                  <tr>
                    <td className={c.textMuted} style={headCellStyle}>
                      {t('columns.line')}
                    </td>
                    <td className={c.textMuted} style={headCellStyle}>
                      {t('columns.meter')}
                    </td>
                    <td className={c.textMuted} style={headCellStyle}>
                      {t('columns.reason')}
                    </td>
                  </tr>
                  {summary.rejections.map((rejection) => (
                    <tr key={rejection.line}>
                      <td className={c.text} style={cellStyle}>
                        {rejection.line}
                      </td>
                      <td className={c.text} style={cellStyle}>
                        {rejection.meterNumber}
                      </td>
                      <td className={c.text} style={cellStyle}>
                        {t(`reasons.${rejection.reason}`)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            <Text className={c.text} style={paragraphStyle}>
              {t('detail')}
            </Text>
            <ActionButton url={importUrl} label={t('action')} />
            <Text
              className={c.text}
              style={{
                ...paragraphStyle,
                textAlign: 'center',
                fontSize: '15px',
                wordBreak: 'break-all',
              }}
            >
              {t('urlIntro')}{' '}
              <Link
                href={importUrl}
                className={c.link}
                style={{color: EMAIL_COLORS.link}}
              >
                {importUrl}
              </Link>
            </Text>
          </Section>

          <Section
            className={c.background}
            style={{
              backgroundColor: EMAIL_COLORS.muted,
              padding: '16px 40px',
            }}
          >
            <Text
              className={c.textMuted}
              style={{
                margin: 0,
                fontSize: '14px',
                lineHeight: 1.6,
                color: EMAIL_COLORS.mutedForeground,
              }}
            >
              {t('footer', {name: association.name})}
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  )
}

function ActionButton({url, label}: {url: string; label: string}) {
  return (
    <table
      role="presentation"
      cellPadding={0}
      cellSpacing={0}
      align="center"
      style={{margin: '8px auto 12px'}}
    >
      <tbody>
        <tr>
          <td
            className={EMAIL_DARK_CLASSES.button}
            style={{
              backgroundColor: EMAIL_COLORS.primary,
              borderRadius: '8px',
            }}
          >
            <Link
              href={url}
              className={EMAIL_DARK_CLASSES.buttonText}
              style={{
                display: 'inline-block',
                padding: '12px 28px',
                fontSize: '17px',
                fontWeight: 700,
                lineHeight: '24px',
                color: `${EMAIL_COLORS.buttonForeground} !important`,
                textDecoration: 'none',
              }}
            >
              {label}
            </Link>
          </td>
        </tr>
      </tbody>
    </table>
  )
}
