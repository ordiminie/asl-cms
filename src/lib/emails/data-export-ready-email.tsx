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
export type DataExportReadyEmailAssociation = {
  name: string
  /** URL absolue d'un logo PNG ; absente, le nom seul. */
  logoUrl?: string
  hue: AccentHue
}

export type DataExportReadyMailProps = {
  association: DataExportReadyEmailAssociation
  /** Adresse absolue de l'écran « Export des données » du back-office. */
  exportUrl: string
  /** Échéance de l'archive, affichée en jour de Paris. */
  expiresAt: Date
  locale: SupportedLocale
}

/** Objet : 60 caractères au plus, pré-en-tête : 90 (design system §5.6). */
export const DATA_EXPORT_READY_SUBJECT_MAX_LENGTH =
  CONTACT_MESSAGE_SUBJECT_MAX_LENGTH
export const DATA_EXPORT_READY_PREVIEW_MAX_LENGTH =
  CONTACT_MESSAGE_PREVIEW_MAX_LENGTH

const EMAIL_WIDTH = 600
const LOGO_SIZE = 36
const NAMESPACE = 'email.dataExport.ready'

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

/**
 * Email au demandeur seul : l'archive d'export est prête (s38, ADR 086 §5),
 * sur le patron des notifications au bureau (design system §5). Le lien mène
 * à l'écran d'export, **session requise**, jamais au fichier.
 */
export default async function DataExportReadyMail({
  association,
  exportUrl,
  expiresAt,
  locale,
}: DataExportReadyMailProps) {
  const t = await getTranslations({locale, namespace: NAMESPACE})
  const accent = getEmailAccent(association.hue)
  const preview = fitToLength(
    t('preview'),
    DATA_EXPORT_READY_PREVIEW_MAX_LENGTH
  )
  const expiresOn = receivedAtPartsOf(expiresAt, locale).date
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
              {t('intro')}
            </Text>
            <Text className={c.text} style={paragraphStyle}>
              {t('availability', {date: expiresOn})}
            </Text>
            <Text className={c.text} style={paragraphStyle}>
              {t('howTo')}
            </Text>
            <Text
              className={c.text}
              style={{...paragraphStyle, wordBreak: 'break-all'}}
            >
              {t('urlIntro')}{' '}
              <Link
                href={exportUrl}
                className={c.link}
                style={{color: EMAIL_COLORS.link}}
              >
                {exportUrl}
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
