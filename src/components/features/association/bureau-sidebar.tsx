'use client'

import {AlertTriangle, type LucideIcon} from 'lucide-react'
import Link from 'next/link'
import {usePathname} from 'next/navigation'
import {useTranslations} from 'next-intl'

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'
import {
  ActionId,
  ActionIdConst,
} from '@/services/types/domain/action-registry-types'

import {AssociationMark} from './association-mark'

type NavItem = {
  href: string
  labelKey: string
  icon?: LucideIcon
  /** Actif aussi sur les routes en dessous (s25 : `/bureau/campagnes…`). */
  matchesSubroutes?: boolean
  /** Action du registre qui garde la page (s37a) : sans elle, pas d'entree. */
  actionId: ActionId
}

/** Les groupes de la barre laterale, dans l'ordre du design (s04 : « Le site » en tete). */
const NAV_GROUPS: {labelKey: string; items: NavItem[]}[] = [
  {
    labelKey: 'siteGroup',
    items: [
      {
        href: '/bureau/pages',
        labelKey: 'pages',
        actionId: ActionIdConst.PAGE_MANAGE,
      },
      {
        href: '/bureau/page-accueil',
        labelKey: 'homePage',
        actionId: ActionIdConst.HOME_PAGE_MANAGE,
      },
      {
        href: '/bureau/actualites',
        labelKey: 'news',
        actionId: ActionIdConst.NEWS_MANAGE,
      },
      {
        href: '/bureau/analyses-eau',
        labelKey: 'waterAnalysis',
        actionId: ActionIdConst.WATER_ANALYSIS_MANAGE,
      },
      {
        href: '/bureau/voirie',
        labelKey: 'voirie',
        matchesSubroutes: true,
        actionId: ActionIdConst.VOIRIE_MANAGE,
      },
      {
        href: '/bureau/navigation',
        labelKey: 'navigation',
        actionId: ActionIdConst.SITE_NAVIGATION_MANAGE,
      },
      {
        href: '/bureau/messages',
        labelKey: 'messages',
        actionId: ActionIdConst.CONTACT_MESSAGE_READ,
      },
      {
        href: '/bureau/signalements',
        labelKey: 'reports',
        actionId: ActionIdConst.REPORT_MANAGE,
      },
      {
        href: '/bureau/le-bureau',
        labelKey: 'board',
        actionId: ActionIdConst.BOARD_MEMBER_MANAGE,
      },
      {
        href: '/bureau/alerte',
        labelKey: 'alert',
        icon: AlertTriangle,
        actionId: ActionIdConst.SITE_ALERT_MANAGE,
      },
    ],
  },
  {
    labelKey: 'group',
    items: [
      {
        href: '/bureau/proprietaires',
        labelKey: 'memberProfiles',
        matchesSubroutes: true,
        actionId: ActionIdConst.MEMBER_PROFILE_MANAGE,
      },
      {
        href: '/bureau/questions',
        labelKey: 'memberQuestions',
        matchesSubroutes: true,
        actionId: ActionIdConst.QUESTION_MANAGE,
      },
      {
        href: '/bureau/annonces',
        labelKey: 'classifiedAds',
        matchesSubroutes: true,
        actionId: ActionIdConst.CLASSIFIED_AD_MANAGE,
      },
      {
        href: '/bureau/documents',
        labelKey: 'sharedDocuments',
        matchesSubroutes: true,
        actionId: ActionIdConst.SHARED_DOCUMENT_MANAGE,
      },
      {
        href: '/bureau/documents-nominatifs',
        labelKey: 'memberDocuments',
        matchesSubroutes: true,
        actionId: ActionIdConst.MEMBER_DOCUMENT_MANAGE,
      },
      {
        href: '/bureau/modeles-documents',
        labelKey: 'documentTemplates',
        matchesSubroutes: true,
        actionId: ActionIdConst.DOCUMENT_TEMPLATE_MANAGE,
      },
      {
        href: '/bureau/groupes',
        labelKey: 'recipientGroups',
        matchesSubroutes: true,
        actionId: ActionIdConst.CAMPAIGN_GROUP_MANAGE,
      },
      {
        href: '/bureau/campagnes',
        labelKey: 'campaigns',
        matchesSubroutes: true,
        actionId: ActionIdConst.CAMPAIGN_MANAGE,
      },
      {
        href: '/bureau/relances',
        labelKey: 'unpaidReminders',
        actionId: ActionIdConst.CAMPAIGN_MANAGE,
      },
      {
        href: '/bureau/invitations',
        labelKey: 'memberInvitations',
        actionId: ActionIdConst.CAMPAIGN_MANAGE,
      },
      {
        href: '/bureau/envois',
        labelKey: 'sends',
        actionId: ActionIdConst.CAMPAIGN_MANAGE,
      },
      {
        href: '/bureau/identite',
        labelKey: 'identity',
        actionId: ActionIdConst.ASSOCIATION_IDENTITY_UPDATE,
      },
      {
        href: '/bureau/reglages',
        labelKey: 'settings',
        actionId: ActionIdConst.ASSOCIATION_SETTINGS_UPDATE,
      },
      {
        href: '/bureau/droits',
        labelKey: 'permissions',
        actionId: ActionIdConst.ASSOCIATION_PERMISSIONS_MANAGE,
      },
      {
        href: '/bureau/export',
        labelKey: 'dataExport',
        actionId: ActionIdConst.DATA_EXPORT,
      },
    ],
  },
]

/** Actif si la route courante est cette page, prefixe de langue ou non. */
const isCurrentPage = (pathname: string, item: NavItem) =>
  pathname === item.href ||
  pathname.endsWith(item.href) ||
  (item.matchesSubroutes === true && pathname.includes(`${item.href}/`))

type BureauSidebarProps = {
  associationName: string
  logoVersion?: string
  /**
   * Actions permises au compte connecte (s37a) : une entree sans droit
   * disparait, un groupe vide aussi. Absente, aucune entree n'est filtree.
   */
  allowedActions?: readonly string[]
}

/** Les groupes et leurs entrees permises ; un groupe vide n'est pas rendu. */
const visibleNavGroups = (allowedActions: readonly string[] | undefined) =>
  NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) => !allowedActions || allowedActions.includes(item.actionId)
    ),
  })).filter((group) => group.items.length > 0)

/**
 * Barre laterale de l'espace bureau (designs s01b, s02 et s04) : identite de
 * l'association en tete, puis « Le site » › Pages, Page d'accueil (s44),
 * Actualites, Analyses
 * d'eau (s09), Navigation,
 * Messages recus (s08) et
 * « L'association » › Proprietaires (s12), Questions des membres (s23),
 * Petites annonces (s35a, retiree avec son module, ADR 081),
 * Documents (s31), Groupes (s27), Campagnes (s25), Relances (s29),
 * Invitations (s42b), Envois (s52), Identite, Reglages, Droits par role
 * (s37b) ; l'item actif
 * suit la route. Tiroir
 * sur petit ecran.
 */
export function BureauSidebar({
  associationName,
  logoVersion,
  allowedActions,
}: BureauSidebarProps) {
  const t = useTranslations('BureauIdentityPage.nav')
  const pathname = usePathname()

  return (
    <Sidebar>
      <SidebarHeader className="px-5 pt-6">
        <AssociationMark
          name={associationName}
          logoVersion={logoVersion}
          size="backoffice"
        />
      </SidebarHeader>
      <SidebarContent className="pt-6">
        {visibleNavGroups(allowedActions).map((group) => (
          <SidebarGroup key={group.labelKey}>
            <SidebarGroupLabel className="font-mono text-xs font-semibold tracking-widest uppercase">
              {t(group.labelKey)}
            </SidebarGroupLabel>
            <SidebarMenu>
              {group.items.map((item) => {
                const {href, labelKey, icon: Icon} = item
                const isActive = isCurrentPage(pathname, item)
                return (
                  <SidebarMenuItem key={href}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive}
                      className="h-11 text-base data-[active=true]:font-semibold"
                    >
                      <Link
                        href={href}
                        aria-current={isActive ? 'page' : undefined}
                      >
                        {Icon && <Icon aria-hidden="true" strokeWidth={1.75} />}
                        {t(labelKey)}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>
    </Sidebar>
  )
}
