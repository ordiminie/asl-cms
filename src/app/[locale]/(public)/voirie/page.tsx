import {Metadata} from 'next'
import {getTranslations, setRequestLocale} from 'next-intl/server'

import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import {getPublicVoirieDal} from '@/app/dal/voirie-dal'
import {PublicVoirieSection} from '@/components/features/voirie/public-voirie-section'
import {voiriePlanFormatLabel} from '@/components/features/voirie/voirie-plan-format'
import {publicPageMetadata} from '@/lib/seo/public-metadata'
import {resolveFixedPageSeo} from '@/lib/seo/resolve-metadata'
import {formatFileWeight} from '@/services/types/domain/water-analysis-types'

type VoiriePageParams = {
  params: Promise<{locale: string}>
}

/**
 * Gardee comme la page (choix 13 du plan s34) : un module desactive ne laisse
 * sortir aucun titre « Voirie » dans `<title>`.
 */
export async function generateMetadata({
  params,
}: VoiriePageParams): Promise<Metadata> {
  const {locale} = await params
  setRequestLocale(locale)
  await requireEnabledModuleDal('voirie')

  const t = await getTranslations({locale, namespace: 'VoiriePage'})
  const title = t('metadata.title')
  return publicPageMetadata(
    (association) => resolveFixedPageSeo({path: '/voirie', title}, association),
    {fallback: {title}}
  )
}

/**
 * Page publique du module voirie (s34, design ecran B, ADR 082, ADR 083),
 * servie a `/voirie` — slug reserve aux pages (ADR 020). Sous `(public)/` :
 * visiteurs et membres la lisent sans compte.
 *
 * Garde de module **en tete** : desactive, la page n'existe pas (critere 4),
 * avant toute lecture. Le tenant vient du domaine appele.
 *
 * Aucune action, aucune date, aucun filtre : le plan (s'il existe), puis les
 * chemins, puis les portails, dans l'ordre du bureau. Une section vide n'est
 * pas rendue ; rien de publie rend une phrase sans action.
 */
export default async function PublicVoiriePage({params}: VoiriePageParams) {
  const {locale} = await params
  setRequestLocale(locale)

  const tenant = await requireEnabledModuleDal('voirie')
  const [voirie, t] = await Promise.all([
    getPublicVoirieDal(tenant.id),
    getTranslations('VoiriePage'),
  ])

  const isEmpty =
    !voirie.plan && voirie.paths.length === 0 && voirie.gates.length === 0

  return (
    <div className="mx-auto flex w-full max-w-[68ch] flex-col gap-10 px-[18px] pt-8 pb-16 sm:px-6">
      <div className="flex flex-col gap-4">
        <h1 className="font-serif text-[34px] leading-tight font-semibold">
          {t('title')}
        </h1>
        <p className="text-[18px] leading-[1.65]">
          {isEmpty ? t('empty') : t('intro')}
        </p>
      </div>

      {voirie.plan && (
        <section className="flex flex-col gap-4">
          <h2 className="font-serif text-[26px] leading-tight font-semibold">
            {t('plan.title')}
          </h2>
          <figure className="bg-muted -mx-[18px] flex justify-center sm:mx-0 sm:rounded-md">
            {/* eslint-disable-next-line @next/next/no-img-element -- ratio d'origine inconnu : next/image exige des dimensions, et le plan ne se rogne jamais */}
            <img
              src={voirie.plan.url}
              alt={t('plan.alt', {association: tenant.name})}
              loading="lazy"
              className="h-auto max-h-[520px] w-auto max-w-full object-contain"
            />
          </figure>
          <a
            href={voirie.plan.url}
            className="self-start text-[18px] underline underline-offset-4"
          >
            {t('plan.open')}{' '}
            <span className="text-muted-foreground">
              {t('plan.openMeta', {
                format: voiriePlanFormatLabel(voirie.plan.format),
                weight: formatFileWeight(voirie.plan.byteSize),
              })}
            </span>
          </a>
        </section>
      )}

      {voirie.paths.length > 0 && (
        <PublicVoirieSection title={t('paths.title')} items={voirie.paths} />
      )}
      {voirie.gates.length > 0 && (
        <PublicVoirieSection title={t('gates.title')} items={voirie.gates} />
      )}
    </div>
  )
}
