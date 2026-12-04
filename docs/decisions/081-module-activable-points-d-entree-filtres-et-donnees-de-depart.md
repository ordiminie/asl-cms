# ADR 081 — Module activable : points d'entrée filtrés par module, données de départ créées à l'activation

- Status: accepted
- Date: 2026-12-04
- Scope: story s35a-annonces-socle-membre (premier module activable réel ; s35b-annonces-moderation
  y ajoute la modération) ; s33 (vote) et s34 (voirie) s'y conforment.

## Context

L'ADR 010 a posé le mécanisme d'activation d'un module par association : la colonne
`organization.enabled_modules` (énuméré `organization_module` = `vote`, `voirie`, `annonces`), réglée
par le SuperAdmin seul, et un helper unique, `requireEnabledModuleDal(moduleKey)`
(`src/app/dal/tenant-dal.ts`), qui rend la page introuvable en tête de toute route et de toute Server
Action du module. Aucun module réel n'était livré : s35 est le premier.

Deux questions que l'ADR 010 ne tranche pas se posent dès le premier module :

1. **Les points d'entrée.** Le critère 6 de s35 exige qu'un module désactivé n'ait **aucun point
   d'entrée** — pas un lien grisé, pas une entrée vide. Or la décision d'autorisation
   (`canPerformAction`, ADR 018, rendue synchrone par l'ADR 080) **ignore le module** : une action
   déclarée `module: 'annonces'` dans `ACTION_MATRIX` reste « permise » quand le module est inactif.
   `listAllowedActionsService`, qui nourrit la barre latérale du bureau (s37a), la renvoie donc, et
   l'entrée de la barre apparaîtrait. Seul l'écran des droits (`buildPermissionMatrix`, s37b) masque
   déjà les actions d'un module inactif. Le hub de l'espace membre (`MemberSpace`) ne connaît pas les
   modules.
2. **Les données de départ.** Un module peut avoir besoin de données pour être utilisable dès son
   activation : s35 exige cinq catégories de départ (arbitrage de l'utilisatrice du 4 décembre 2026 :
   créées à l'activation quand le domaine n'en a aucune, libellés tirés de `messages/fr.json`). Le seed
   (`src/db/scripts/seed.ts`) refuse la production, et le provisionnement d'une association ne crée
   aucune catégorie : il n'y a aucun précédent.

## Decision

**1. Le module filtre les points d'entrée, pas la décision d'autorisation.**

- `canPerformAction` reste inchangée (synchrone, sans lecture de base, ADR 080). La garde serveur du
  module reste `requireEnabledModuleDal` en tête de chaque page **et** de chaque Server Action du module
  (ADR 010) ; un test statique vérifie sa présence dans tous les `page.tsx` et `actions.ts` des routes
  du module.
- Une règle pure, `isActionInEnabledModule(matrix, actionId, enabledModules)`
  (`src/services/rules/action-permission-rules.ts`), dit qu'une action sans `module` est toujours
  offerte, et qu'une action d'un module ne l'est que si ce module est actif. `buildPermissionMatrix` et
  `listAllowedActionsService` l'appliquent tous deux : la barre latérale du bureau perd l'entrée d'un
  module inactif sans connaître les modules.
- Le hub de l'espace membre reçoit, pour chaque carte de module, une promesse qui rend `undefined`
  quand le module est inactif (la DAL lit `tenant.enabledModules`, déjà résolu et caché par domaine) :
  pas de carte, ni grisée ni vide.

**2. Les données de départ d'un module sont créées à son activation, idempotentes, depuis les
messages.**

- `updateOrganizationModulesService` (SuperAdmin), après l'écriture des modules, appelle pour chaque
  module actif qui en déclare une la création de ses données de départ, dans `withTenant` de
  l'association visée.
- Pour les catégories : une DAO transactionnelle prend le même verrou `pg_advisory_xact_lock` que le
  plafond de l'ADR 028 sur `(association, domaine)`, compte les catégories **actives** du domaine, et
  n'insère les noms de départ que si ce compte est nul. Réactiver un module, ou réenregistrer la liste
  des modules, ne duplique rien et ne recrée rien à côté d'une catégorie existante.
- Les noms viennent de `messages/fr.json`, sous forme d'un tableau lu par `t.raw(...)` (ADR 008 :
  locale `fr` seule) : ni leur nombre ni leurs libellés ne sont dans le code (ADR 010). Un test vérifie
  qu'ils respectent le plafond de 10 et la longueur maximale d'un nom de catégorie.

## Considered options

- **Rendre `canPerformAction` sensible au module** — rejeté : il faudrait faire voyager
  `enabledModules` avec la session ou lire l'organisation sous la décision ; l'ADR 080 a écarté toute
  lecture de base sous `canPerformAction` (31 fichiers de tests de services sans base la mockeraient),
  et la session porterait une donnée qui change sans reconnexion (le SuperAdmin active un module à tout
  moment). La garde de route et d'action de l'ADR 010 rend déjà le module introuvable côté serveur.
- **Filtrer la barre latérale dans le composant client par une liste de modules** — rejeté : deux
  sources de vérité (action et module) dans un composant de présentation, et `NAV_GROUPS` devrait
  dupliquer le rattachement au module que porte déjà `ACTION_MATRIX`.
- **Catégories de départ par le seed seulement** — rejeté : le seed ne tourne pas en production ; la
  première association réelle n'aurait aucune catégorie, et le formulaire membre serait inutilisable
  jusqu'à une saisie du bureau.
- **Catégories de départ à chaque activation, sans condition** — rejeté : désactiver puis réactiver le
  module dupliquerait les catégories, ou heurterait l'index unique des noms actifs.
- **Libellés de départ en constantes TypeScript** — rejeté par l'ADR 010 (rien en dur) ; les messages
  restent hors du code (next-intl conservé).
- **Création au provisionnement de l'association** — rejeté : un module s'active par décision, souvent
  après le provisionnement ; et une association sans le module n'a pas à porter ses catégories.

## Consequences

- s33 et s34 déclarent leurs actions avec `module` dans `ACTION_MATRIX` et obtiennent sans code le
  retrait de leur entrée de barre ; leurs cartes du hub suivent le patron de la promesse `undefined`.
- Une action d'un module inactif reste « permise » à `canPerformAction` : tout service d'un module est
  appelé seulement derrière une page ou une action gardée par `requireEnabledModuleDal`. L'oubli de
  cette garde reste un point d'arrêt de revue (ADR 010), désormais aussi un test qui échoue.
- Si le bureau supprime toutes les catégories du module, une réactivation ultérieure recrée les
  catégories de départ : comportement assumé (« quand le domaine n'en a aucune »).
- Le SuperAdmin qui active un module écrit, en plus de `enabled_modules`, des lignes d'une table sous
  RLS : l'écriture passe par `withTenant` de l'association visée, jamais par `withRlsBypass`.
