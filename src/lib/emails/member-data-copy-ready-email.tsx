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
import {receivedAtPartsOf} from '@/services/types/domain/contact-message-types'
import type {MemberDataCopyChannel} from '@/services/types/domain/member-data-copy-types'

import {
  CONTACT_MESSAGE_PREVIEW_MAX_LENGTH,
  CONTACT_MESSAGE_SUBJECT_MAX_LENGTH,
  fitToLength,
} from './contact-message-email'
import type {DataExportReadyEmailAssociation} from './data-export-ready-email'
import {
  EMAIL_COLORS,
  EMAIL_DARK_CLASSES,
  EMAIL_FONTS,
  emailDarkModeCss,
  getEmailAccent,
} from './theme'

/** Qui reçoit l'email : le membre (copie en ligne) ou le bureau (D7). */
export type MemberDataCopyEmailAudience = 'member' | 'bureau'

export type MemberDataCopyReadyMailProps = {
  audience: MemberDataCopyEmailAudience
  association: DataExportReadyEmailAssociation
  /** Adresse absolue de l'écran : l'espace membre, ou la fiche du bureau. */
  screenUrl: string
  /** Échéance de l'archive, affichée en jour de Paris. */
  expiresAt: Date
  /** Jour de réception de la demande (ISO). */
  receivedOn: string
  channel: MemberDataCopyChannel
  /** Le membre concerné, pour l'email du bureau. */
  memberName: string | null
  locale: SupportedLocale
}

/** Objet : 60 caractères au plus, pré-en-tête : 90 (design system §5.6). */
export const MEMBER_DATA_COPY_READY_SUBJECT_MAX_LENGTH =
  CONTACT_MESSAGE_SUBJECT_MAX_LENGTH
export const MEMBER_DATA_COPY_READY_PREVIEW_MAX_LENGTH =
  CONTACT_MESSAGE_PREVIEW_MAX_LENGTH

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

type Translator = Awaited<ReturnType<typeof getTranslations>>

/** `AAAA-MM-JJ` → `jj/mm/aaaa`. */
const frenchDayOf = (isoDay: string): string =>
  isoDay.split('-').reverse().join('/')

/** Les paragraphes du corps, dans l'ordre ; le texte brut les reprend. */
export const memberDataCopyReadyParagraphsOf = (
  t: Translator,
  props: Pick<
    MemberDataCopyReadyMailProps,
    'audience' | 'expiresAt' | 'receivedOn' | 'channel' | 'locale'
  >
): string[] => {
  const expires = receivedAtPartsOf(props.expiresAt, props.locale).date
  const received = frenchDayOf(props.receivedOn)
  if (props.audience === 'member') {
    return [
      t('intro', {date: received}),
      t('howTo'),
      t('availability', {date: expires}),
      t('boardThread'),
    ]
  }
  return [
    t('intro', {date: received, channel: t(`channels.${props.channel}`)}),
    t('howTo', {expires}),
    t('delivery'),
  ]
}

/**
 * Email « copie prête » (s40, D7), au demandeur seul : gabarit de s38 (en-tête
 * accent, corps, pied `muted`), plus un bouton en table doublé de l'URL en
 * clair (§5.1). Le lien mène à un écran, **session requise**, jamais au
 * fichier. Jumelles sombres de §5.2 par les classes du thème.
 */
export default async function MemberDataCopyReadyMail(
  props: MemberDataCopyReadyMailProps
) {
  const {association, screenUrl, locale, audience, memberName} = props
  const t = await getTranslations({
    locale,
    namespace: `email.memberDataCopy.ready.${audience}`,
  })
  const accent = getEmailAccent(association.hue)
  const expires = receivedAtPartsOf(props.expiresAt, locale).date
  const preview = fitToLength(
    t('preview', {date: expires}),
    MEMBER_DATA_COPY_READY_PREVIEW_MAX_LENGTH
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
              {t('title', {member: memberName ?? ''})}
            </Heading>
            {memberDataCopyReadyParagraphsOf(t, props).map((paragraph) => (
              <Text key={paragraph} className={c.text} style={paragraphStyle}>
                {paragraph}
              </Text>
            ))}
            <ActionButton url={screenUrl} label={t('action')} />
            <Text
              className={c.text}
              style={{...paragraphStyle, wordBreak: 'break-all'}}
            >
              {t('urlIntro')}{' '}
              <Link
                href={screenUrl}
                className={c.link}
                style={{color: EMAIL_COLORS.link}}
              >
                {screenUrl}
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

/** Le bouton en table de §5.1, jumelle sombre par les classes du thème. */
function ActionButton({url, label}: {url: string; label: string}) {
  return (
    <table
      role="presentation"
      cellPadding={0}
      cellSpacing={0}
      align="center"
      style={{margin: '8px auto 20px'}}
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
