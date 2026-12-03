# Revue — Story s37a-droits-par-role-sans-ecran

> Revue faite avec un regard neuf : chaque point est classé critique, majeur ou mineur.
> Diff relu : `git diff main...feature/s37a-droits-par-role-sans-ecran` (un commit, 49f02d42, 93 fichiers).
> Références : plan validé, y compris l'« Amendement du 03/12/2026 » ; section « Arbitrages » de la recherche ; AGENTS.md ; ADR 002, 010, 018, 039 et 080.

## Conformité au plan

- [x] Le code fait ce que le plan demande, et rien de plus.

Les tâches 1 à 9 sont toutes présentes, et chacune a été vérifiée dans le code :

- **T1** : action `association.permissions.manage` (`['owner']`). `ACTION_MATRIX` est typée exhaustivement sur `ActionId`. Règle pure dans `action-permission-rules.ts`. Le fichier `messages/fr.json` contient 25 libellés et les groupes.
- **T2** : modèle, enregistrement dans `db.ts`, migrations `0090` (générée) et `0091` (custom), repository passant par `getDb()`, test de forme hors du glob des modèles.
- **T3** : `withActionOverrides` est branchée dans `customSession`, avec un service sans autorisation sous `withTenant`, sa façade et son intercepteur. `canPerformAction` reste synchrone et garde sa signature.
- **T4** : `capableRoles` est facultatif et vaut le défaut d'avant ; `countCapableMembersDao(orgId, roles = CAPABLE_ROLES)`.
- **T5** : les 4 gardes en dur passent désormais par `canPerformAction`. Ajout de `canAccessBureauService` / `canAccessCurrentBureauDal` (accès par le rôle) et de `canManageCurrentAssociationSettingsDal`.
- **T6** : `getPageChoicesService` + DAL branchés sur l'accueil et la navigation. Garde conjointe sur les 4 sous-pages de la fiche. Notes internes traitées selon l'amendement : DAL et carte inchangées, garde dédiée `canManageCurrentMemberNotesDal`, fiche sans carte quand le droit manque.
- **T7** : `listAllowedActionsService` + `getCurrentBureauRightsDal` (seulement `cache()` de React). Les 21 entrées existantes déclarent leur `actionId`. Pas d'entrée « Droits par rôle ».
- **T8** : spec e2e RLS.
- **T9** : architecture (61 tables, 42 scopées) et ADR 080.

Rien du design ni du plan de s37b n'est commité, et `docs/logs/` non plus.

## Anti-hallucination

- [x] Aucune API, fonction ou import inventé : chacun a été ouvert et vérifié.
  - Vérifiés à leur emplacement exact : `organizationOfRequest`, `requestHostOf`, `isModuleEnabled`, `withTenant`/`getDb`, `createServiceInterceptor`, `organizationRoleEnum`, `CAPABLE_ROLES`, `toPageDto`, `getPagesByOrganizationDao`, `requireCurrentTenantDal`.
  - Le second argument `ctx` de `customSession` porte bien `headers` (l'ADR cite `custom-session/index.mjs`).
  - `tsc --noEmit` : 0 erreur.
- [x] Aucune valeur ni logique plausible mais fausse.
  - SuperAdmin évalué en premier.
  - `owner` toujours autorisé sur une action déclarée.
  - Une ligne `member` n'est retenue que pour le groupe `memberSpace` (seule action concernée : `shared.document.read`).
  - Action inconnue refusée, ligne orpheline ignorée.
  - Surcharge d'une autre association → refus.
- [x] Le code fait ce qu'il annonce.
  - Les 15 DAL de garde des écrans de la barre latérale ont été suivies jusqu'à leur service : chacune appelle `canPerformAction` avec la même action que celle déclarée par l'entrée de la barre latérale. Aucune garde ne passe plus par `canManageAssociation`, hors accès au back-office et `postLoginPathOf`.
  - Les 35 fichiers qui appellent `canPerformAction` lisent tous le compte par `getAuthUser` (directement ou via les wrappers) : aucun `User` fabriqué ailleurs.
  - Hors domaine d'association, `getAuthUser` ne rend rien, sauf au SuperAdmin (`canOpenSessionOn`). Le cas « champ absent → défaut » n'existe donc en production que pour le SuperAdmin, qui passe avant.

## Conformité aux règles

- [x] Conventions du dépôt respectées (AGENTS.md).
  - Nouvelle table avec `organization_id`, RLS `ENABLE` + `FORCE`, policy `tenant_isolation` identique à `0089`.
  - Journal et snapshots cohérents : chaîne `prevId` 0089 → 0090 → 0091 ; le snapshot 0090 ne diffère de 0089 que par la nouvelle table ; 0091 est identique à 0090 hors identifiants.
  - `pnpm db:generate` sur la branche : « No schema changes, nothing to migrate ».
  - Repository via `getDb()`, aucun `withRlsBypass` ajouté.
  - Libellés dans `fr.json`, rien en dur au sens de l'ADR 010.
  - `pnpm check:rules` : « Règles et documentation alignées sur le code ».
  - ESLint sur les fichiers modifiés : propre.
- [x] Aucun ADR accepté contredit.
  - L'ADR 018 est complété : le registre reste la définition et le défaut.
  - L'ADR 039 D3 est redéfini explicitement par l'ADR 080.
  - Aucun `'use cache'` ni `unstable_cache` sur les chemins d'autorisation ou sur `getCurrentBureauRightsDal` : seulement `cache()` de React, donc un retrait s'applique à la requête suivante. `customSession` relit la surcharge à chaque `getSession`, même quand le cookie de session est en cache.
- [x] Design system respecté.
  - Pas d'écran nouveau.
  - La barre latérale ne fait que filtrer `NAV_GROUPS` : aucune classe, aucun composant, aucun token nouveau.

## Tests

- [x] Suite lancée par le relecteur, sur une copie en disque local (worktree), `pnpm test --run` :
  - Résultat : `Test Files  1 failed | 546 passed (547)` / `Tests  4 failed | 7402 passed | 1 skipped (7407)`.
  - Les 4 échecs sont tous dans `src/components/features/association/association-settings-form.test.tsx`, tous en `Test timed out in 5000ms`. Ce fichier n'est pas touché par la story.
  - Lancé seul, il passe `Tests 48 passed (48)` **sur main comme sur la branche**.
  - Le signalement de l'implementer est donc confirmé sur le fond : il s'agit de timeouts sous la charge de la suite complète, pas d'une régression. J'en ai observé 4, il en avait vu 6. Un timeout n'est pas compté comme vert, mais il est ici reproduit à l'identique hors story.
- [x] Les assertions fixent les critères.
  - **C1, côté serveur** : `publishNewsService` → `AuthorizationError` sans lecture du DAO. Liste et téléchargement des documents partagés refusés au `member`.
  - **C1, côté interface** : test de la barre latérale (entrée masquée, groupe vide masqué, 21 entrées avec les droits par défaut du Bureau) et gardes des écrans.
  - **C2** : équivalence exhaustive registre × rôles, et `canPerformAction` sans champ = `defaultRoles`.
  - **C3** : registre ad hoc.
  - **C4/C5** : module de test `vote` actif ou inactif, sans titre de groupe orphelin.
  - **C6** : e2e lu. L'insertion est commitée dans le scope A ; lecture vide depuis B et hors scope ; écriture de B vers A rejetée, et seule la policy peut expliquer ce rejet (FK valide, PK sans collision, `role='member'` conforme au CHECK).
- [x] Critère 3 au sens de l'amendement :
  - aucun test d'autorisation (services, règles, DAO, autorisation, DAL de garde) n'est modifié, et `setup-mocks.ts` non plus ;
  - les 9 tests de présentation modifiés correspondent exactement à la liste autorisée. Hunk par hunk, ils ne font qu'**ajouter** des exports aux factories `vi.mock`, qui reproduisent l'état d'avant (`true`, délégation à `getPagesForBureauDal` ou à `canManageCurrentAssociationIdentityDal`, `getCurrentBureauRightsDal → undefined`). Aucune assertion n'est modifiée ni supprimée.

## Régressions

- [x] Aucun impact sur les chemins existants sans ligne de surcharge.
  - Les gardes réécrites rendent le même résultat (toutes les actions concernées valent `['owner','board']`).
  - Page publique `[slug]` / `actualites/[slug]` : l'aperçu brouillon suit désormais `page.manage` / `news.manage`, comme attendu.
  - Fiche : documents et factures étaient déjà dégradés (`undefined`), le refus de campagne est déjà capturé.

## Constats

- **mineur** — `src/app/dal/user-dal.ts` (`getCurrentUserDal`) et `/api/auth/get-session`. `user.actionOverrides` part au navigateur : le compte brut passe par `AuthProvider` et par la réponse `customSession`. La promesse « jamais exposé » ne vaut que pour `getAuthUserDTO`. L'ADR 080 l'assume (configuration de sa propre association, sans donnée personnelle), et seul un compte admis sur le domaine peut la lire. À retirer de l'objet envoyé au client quand s37b touchera la session.
- **mineur** — `src/services/rules/member-role-rules.ts` (`capableRolesOfAccount`). Si la surcharge chargée est celle d'une autre association, le **défaut** s'applique au décompte au lieu de fermer. Ce cas n'est atteignable que par un SuperAdmin agissant depuis le domaine A sur l'association B (un non-SuperAdmin est déjà refusé en amont par `canAssignMemberRole`). Le défaut compte plus de rôles capables, donc le verrou « dernier capable » peut être un peu plus permissif dans ce seul cas. Risque faible, couvert par la règle « SuperAdmin pleins pouvoirs ». À documenter ou fermer dans s37b.
- **mineur** — `src/components/features/association/bureau-sidebar.tsx`. `allowedActions` est facultatif et ne filtre rien quand il est absent. Le seul appel en production (layout `(bureau)`) le fournit toujours. Le risque est un futur appelant qui l'oublierait : impact limité à l'interface, puisque les gardes d'écran tiennent. Ce choix sert à préserver `layout.test.tsx` existant.
- **mineur** — `src/services/page-service.ts` (`getPageChoicesService`). Il rend `PageDTO[]` complet là où la décision 10 évoquait `{id, title, status}` pour l'accueil. La page d'accueil réduit déjà la liste avant de la passer au formulaire ; la navigation garde sa forme d'avant. Écart signalé par l'implementer, sans effet.
- **mineur** — `src/app/dal/association-identity-dal.ts`. `getCurrentBureauRightsDal` est rangée avec l'accès au back-office plutôt que dans une DAL dédiée (écart signalé). C'est une question de rangement, pas de correction.
- **mineur** — `src/app/[locale]/(bureau)/bureau/proprietaires/[id]/page.tsx`. `await canManageCurrentMemberNotesDal()` est attendu en série avant de lancer les autres promesses de la fiche : un petit coût de latence.
- **mineur (processus)** — test de forme du modèle non vu rouge d'abord (TDD), signalé par l'implementer. Le test fixe PK, CHECK, FK et `organization_id`, et sa valeur est vérifiée.
- **point d'attention (pas un défaut)** — une erreur de lecture des surcharges remonte dans `customSession` et rend la session illisible. C'est un défaut fermé voulu (ADR 080). Il faut donc appliquer les migrations 0090/0091 **avant** le code au déploiement.
- **hors story** — `association-settings-form.test.tsx` expire sous la charge de la suite complète (4 timeouts ici), mais passe seul sur main comme sur la branche (48/48). C'est une instabilité préexistante, à traiter à part.

## Verdict

Aucun constat critique ni majeur. Les points de sécurité demandés sont vérifiés dans le code et fixés par des tests nouveaux :

- contournement SuperAdmin conservé ;
- présidence intouchable ;
- ligne `member` ignorée hors espace membre ;
- action inconnue refusée ;
- surcharge d'une autre association refusée ;
- aucune décision derrière un cache ;
- RLS forcée et prouvée en e2e.

L'e2e reste à confirmer vert en CI.

Max severity: minor
Ship allowed: yes
