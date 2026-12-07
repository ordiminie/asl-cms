# ADR 083 — Page publique d'un module : entrées du menu et du sitemap filtrées hors du cache de navigation

- Status: accepted
- Date: 2026-12-07
- Scope: story s34-module-voirie (première page **publique** de module) ; s33 (vote) s'y conformera.

## Context

L'ADR 081 filtre par module les points d'entrée de l'espace membre et du back-office. s34 livre la
première page de module **du site public**, `/voirie`, et son critère 4 exige que, module désactivé,
« la page n'existe pas et aucune navigation n'y renvoie ».

Le site public n'a aucune entrée fixe : le menu est composé par le bureau (ADR 021, 078), et le seul
moyen d'y conduire un visiteur vers `/voirie` est une **entrée libre** d'adresse `/voirie`. Le rendu
(`toPublicMenuEntry`, `src/services/site-navigation-service.ts`) ignore les modules, et la lecture est
cachée sous `siteNavigationTag(organizationId)` (`'use cache'`, `cacheLife('hours')`), tag que
l'activation d'un module (`updateOrganizationModulesAction`) n'invalide pas — l'ADR 078 l'avait noté
« à surveiller ». Le sitemap (`src/app/sitemap.ts`) liste des chemins fixes servis à toutes les
associations.

## Decision

- Une table de correspondance **en code**, `MODULE_PUBLIC_PATHS: Readonly<Record<OrganizationModule,
readonly string[]>>` (`src/services/types/domain/organization-types.ts`), dit quelles adresses
  publiques appartiennent à quel module (`voirie: ['/voirie']`, les autres vides). Ce sont des routes du
  produit, pas des valeurs d'association (ADR 010 non concerné).
- Une règle pure, `isPublicPathInEnabledModules(href, enabledModules)` (`src/services/rules/`), dit
  qu'une adresse interne qui vise une adresse d'un module inactif — l'adresse elle-même ou une
  sous-adresse, requête et ancre ignorées — n'est pas offerte ; une adresse externe ou hors module
  l'est toujours.
- Le filtre s'applique **après** la lecture cachée, dans `getCurrentPublicSiteNavigationDal`
  (`src/app/dal/site-navigation-dal.ts`), avec `tenant.enabledModules` déjà résolu par domaine et caché
  sous `TENANT_CACHE_TAG` — que l'activation invalide déjà. Le sitemap ajoute les adresses des modules
  actifs à ses chemins fixes, par la même table.
- La page elle-même reste gardée par `requireEnabledModuleDal` (ADR 010), dans le composant **et** dans
  `generateMetadata` (un titre de page ne doit pas sortir pour un module désactivé).

## Considered options

- **Ajouter `siteNavigationTag` aux invalidations de l'activation d'un module** — rejeté : l'action du
  SuperAdmin devrait connaître le cache d'un autre domaine, et filtrer dans le service caché lie la clé
  du cache aux modules ; un oubli à la prochaine invalidation rouvrirait le lien.
- **Passer `enabledModules` en argument de la lecture cachée** (clé de cache distincte par état des
  modules) — rejeté : correct, mais multiplie les entrées de cache et mêle les modules au service de
  navigation, qui n'a pas à les connaître.
- **Refuser à la saisie une entrée libre vers un module inactif** — rejeté : la désactivation vient
  après la saisie ; il faudrait de toute façon filtrer au rendu.
- **Accepter le lien affiché (comme l'espace membre avant s35a)** — rejeté : contraire au critère 4, et
  le menu est le seul chemin public vers la page.

## Consequences

- L'entrée libre reste en base et réapparaît à la réactivation du module ; l'écran de navigation du
  bureau la montre toujours (aucun avertissement ajouté par s34).
- Un lien vers `/voirie` écrit dans le **pied de page** (Markdown libre) ou dans un **bloc de page** n'est
  filtré par rien : c'est du texte rédigé par le bureau, hors du périmètre « navigation ». La page visée
  est introuvable quand le module est désactivé.
- Chaque nouvelle page publique de module (s33) ajoute son adresse à `MODULE_PUBLIC_PATHS` : menu et
  sitemap suivent sans autre code.
