import Link from 'next/link'
import {useTranslations} from 'next-intl'

import {Button} from '@/components/ui/button'

type BureauAccessDeniedProps = {
  /**
   * Le texte du refus : celui du refus de role du layout par defaut ; celui
   * d'un droit non ouvert au role pour une page gardee par une action (s59) ;
   * celui, dedie, de l'ecran des droits (s37b).
   */
  namespace?:
    | 'BureauIdentityPage.denied'
    | 'BureauActionDenied'
    | 'BureauPermissionsPage.denied'
  /** Le lien de retour : l'accueil par defaut. */
  backHref?: string
}

/**
 * Refus d'acces a l'espace bureau. Par defaut, ecran B du design s01b : le
 * layout refuse a qui n'est pas au bureau de l'association du domaine appele,
 * sans barre laterale d'administration. Rendu par une page gardee par une
 * action du registre, il garde la barre laterale du layout et passe son texte
 * (s59 ; s37b pour l'ecran des droits).
 */
export function BureauAccessDenied({
  namespace = 'BureauIdentityPage.denied',
  backHref = '/',
}: BureauAccessDeniedProps = {}) {
  const t = useTranslations(namespace)

  return (
    <div className="mx-auto flex w-full max-w-190 flex-col items-start gap-4 px-4 py-12 sm:px-8">
      <h1 className="font-serif text-[34px] leading-tight font-semibold text-pretty">
        {t('title')}
      </h1>
      <p className="text-muted-foreground text-[17px]">{t('description')}</p>
      <Button
        asChild
        variant="outline"
        className="h-14 w-full sm:h-12 sm:w-auto"
      >
        <Link href={backHref}>{t('back')}</Link>
      </Button>
    </div>
  )
}
