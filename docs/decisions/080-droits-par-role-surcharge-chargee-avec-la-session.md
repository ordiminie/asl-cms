# ADR 080 — Droits par rôle : la surcharge du tenant voyage avec la session, `canPerformAction` reste synchrone

- Status: accepted
- Date: 2026-12-03
- Scope: story s37a-droits-par-role-sans-ecran (décision configurable) ; s37b-ecran-droits-par-role
  (écran de la matrice) s'appuie dessus. Les deux sont scindées de s37 le 3 décembre 2026.

## Context

s37 (scindée en s37a et s37b) rend réglable, par association, le registre d'actions de l'ADR 018. L'ADR 018 a posé la règle :
la surcharge d'un tenant **prime** sur le registre pour les actions qu'il a réglées, le registre reste
la définition et le défaut. Reste à décider **par quel canal** cette surcharge atteint la décision.

Les forces :

- La décision a un point d'accroche unique, `canPerformAction(user, organizationId, actionId)`
  (`src/services/authorization/action-registry-authorization.ts`). Elle est **synchrone** et appelée
  49 fois dans 33 fichiers, sous la forme `if (!canPerformAction(...)) throw`.
- Critère 3 (s37a) : la suite de tests d'autorisation des stories précédentes doit passer **sans
  modification** avec la configuration par défaut. Les tests de services n'ont pas de base :
  `src/services/__tests__/setup-mocks.ts` remplace `@/db/models/db` par `{}` et `getAuthUser` par un
  `vi.fn()` que chaque test alimente avec un `User` qui porte `organizations[].role`. Toute lecture de
  base ajoutée sous `canPerformAction` plante dans les 31 fichiers qui ne la mockent pas.
- Critère 2 (s37a côté serveur, s37b de bout en bout) : un retrait de droit doit bloquer l'action **immédiatement**, côté serveur.
- La nouvelle table est sous RLS forcée (ADR 002) : elle ne se lit que dans `withTenant`, donc pas
  par la relation `with` de `getUserByIdDao`, qui s'exécute hors scope.
- `customSession` (`src/lib/better-auth/auth.ts`) s'exécute à **chaque** `getSession` — même quand le
  cache de cookie de Better Auth sert la session (vérifié dans
  `node_modules/better-auth/dist/plugins/custom-session/index.mjs` : `fn(session.response, ctx)` est
  appelé après `getSession()` à chaque appel de `/get-session`), et reçoit `ctx.headers`
  (`requireHeaders: true`). C'est déjà le canal qui relit le compte et ses appartenances à chaque
  requête (ADR 038).
- Trois tests existants comparent l'entrée exacte du registre avec `toEqual`
  (`{id, defaultRoles}` pour `member.role.assign`, `member.note.manage`, `campaign.group.manage`,
  `action-registry-authorization.test.ts` l. 360, 417, 588). Tout champ ajouté à ces entrées les fait
  échouer.

## Decision

1. **La surcharge est chargée avec la session.** `customSession` résout l'association du domaine
   appelé (`organizationOfRequest(requestHostOf(ctx.headers))`), lit ses lignes de surcharge sous
   `withTenant` par une façade sans contrôle d'autorisation (lecture préalable à la session, comme
   `getAssociationSettingsService`), et les attache au compte :
   `user.actionOverrides = {organizationId, overrides}`. Sans association de domaine, le champ est
   absent. Une erreur de lecture se propage (pas de repli silencieux sur le défaut).
2. **`canPerformAction` reste synchrone, même signature.** Après le SuperAdmin et l'appartenance, elle
   compose le registre et la surcharge par une règle pure, paramétrée par le registre :
   - `owner` : toujours autorisé pour une action déclarée (présidence intouchable, arbitrage Q2/Q3) ;
   - `board` : la ligne de surcharge `(action, board)` si elle existe, sinon le défaut ;
   - `member` : la ligne `(action, member)` **seulement pour une action de l'espace membre**, sinon le
     défaut (une ligne `member` sur une action du back-office est ignorée, défense en profondeur
     derrière la validation du service) ;
   - action absente du registre : refusée ; ligne dont l'action n'est plus au registre : ignorée.
   - `user.actionOverrides` présent **pour une autre association** que `organizationId` : refus
     (défaut fermé). Champ absent : défaut du registre — c'est le cas des doubles de test, et
     d'aucun chemin de production (un compte sans association de domaine est déjà refusé par
     `getAuthUser`, ADR 038, hors SuperAdmin qui passe avant).
3. **Le stockage ne retient que les écarts au défaut** : une ligne par `(organization_id, action_id,
role)` avec `allowed`, jamais pour `owner`. Une case remise au défaut supprime sa ligne. Une action
   jamais réglée suit donc le défaut du code, même si une story ultérieure le change (ADR 018).
4. **Les métadonnées de la matrice ne vont pas dans les entrées de `ACTION_REGISTRY`.** Groupe,
   portée (espace membre ou back-office), module facultatif et dépendances écrites vivent dans une
   déclaration voisine, `ACTION_MATRIX`, typée exhaustivement sur les identifiants de `ActionIdConst`
   (un identifiant sans entrée ne compile pas). Le libellé se déduit de l'identifiant
   (`BureauPermissionsPage.actions.<id, points remplacés par des soulignés>`), vérifié par un test.

## Considered options

- **`canPerformAction` asynchrone, lecture en base à chaque décision** — rejeté : 49 sites à passer
  en `await` ; un oubli donne `!Promise` = `false`, donc une **autorisation accordée en silence**
  (une promesse est vraie) ; chaque test de service devrait mocker le nouveau repository, ce qui
  modifie la suite que le critère 3 déclare intouchable.
- **Chargement dans `getAuthUser`** (l'association du domaine y est déjà résolue) — rejeté : les tests
  de session qui chargent le vrai `auth-service` (`auth-service-session-access.test.ts`,
  `auth-service-acting-context.test.ts`) comparent le compte rendu avec `toEqual` et n'ont pas de base ;
  il faudrait les modifier. `customSession` est derrière `@/lib/better-auth/auth`, mocké partout.
- **Relation `with` dans `getUserByIdDao`** — rejeté : la requête tourne hors `withTenant`, la RLS
  forcée ne rendrait rien ; la contourner demanderait `withRlsBypass`, interdit hors SuperAdmin.
- **Mock global du nouveau repository dans `setup-mocks.ts`** — rejeté : il faudrait toujours
  `await` dans `canPerformAction` (premier rejet), et modifier le fichier partagé des tests revient à
  modifier la suite que le critère 3 protège.
- **Cache `'use cache'` de la configuration, invalidé par `updateTag`** — rejeté : les services lisent
  hors DAL ; un cache côté présentation et une lecture directe côté service divergeraient, et un retrait
  ne serait plus « immédiat » pour une instance qui n'a pas reçu l'invalidation.
- **Faire passer le registre par CASL** (note de la story) — rejeté : l'ADR 018 a déjà écarté CASL pour
  l'autorisation par action ; CASL ne porte aucun des 25 identifiants. La matrice compose avec le
  registre ; CASL n'est pas concerné.
- **Stocker l'ensemble des rôles accordés par action réglée** — rejeté : une case réglée figerait aussi
  les cases voisines restées au défaut ; les écarts par case suivent la règle de l'ADR 018 au plus près.
- **Champs `group` / `scope` ajoutés aux entrées de `ACTION_REGISTRY`** — rejeté : casse trois tests
  existants (`toEqual` sur l'entrée exacte), contraire au critère 3.

## Consequences

- Aucun test existant n'est modifié : `setup-mocks.ts` reste tel quel, les doubles de `getAuthUser`
  sans `actionOverrides` donnent exactement le défaut d'avant.
- Un retrait prend effet à la requête suivante, sans invalidation : chaque `getSession` relit la
  surcharge. Une lecture indexée de plus par appel de session (deux à trois par requête aujourd'hui).
- La surcharge de l'association du domaine part aussi dans la session côté navigateur (`useSession`) :
  c'est la configuration de sa propre association, sans donnée personnelle.
- `getCurrentUserDal` (`'use cache: private'`, `minutes`) en garde une copie jusqu'à cinq minutes : il
  ne doit jamais servir de garde. Les gardes et la barre latérale lisent `getAuthUser`.
- Tout `User` passé à `canPerformAction` doit venir de `getAuthUser` (audit à l'exécution des 33
  fichiers ; les wrappers `member-account`, `member-role`, `recipient-group` reçoivent l'utilisateur
  de leurs appelants).
- « Compte capable d'attribuer les rôles » (ADR 039, D3) se redéfinit par l'action
  `member.role.assign` : la présidence toujours, le Bureau si la surcharge du tenant le lui laisse.
  Le service le calcule depuis `user.actionOverrides` du compte qui agit.
- Une association sans présidente active dont le Bureau se retire le droit de régler la matrice ne
  peut plus la corriger elle-même : le SuperAdmin passe toujours (règle « pleins pouvoirs »).
- s38 exporte la table (elle porte `organization_id`), s41 simulera un rôle avec la même règle pure.
