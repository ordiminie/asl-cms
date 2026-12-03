---
validated: yes
---

# Plan — Story s37a-droits-par-role-sans-ecran

Branch: `feature/s37a-droits-par-role-sans-ecran`, créée depuis `main` à jour (vérifier
`origin/main..main` vide avant de brancher). Ne pas embarquer `docs/logs/`. Le commit de story embarque
la recherche, ce plan et l'ADR 080, puis la revue au ship. Le design et le plan de s37b
(`docs/designs/s37b-ecran-droits-par-role.*`, `docs/plans/s37b-ecran-droits-par-role.md`,
`docs/research/s37b-ecran-droits-par-role.md`) voyagent avec `feature/s37b-ecran-droits-par-role` : ne
pas les commiter ici.

Sources : `docs/research/s37a-droits-par-role-sans-ecran.md` (section « Arbitrages » liante),
`docs/designs/s37b-ecran-droits-par-role.md` (groupes, libellés et dépendances écrites des actions,
filtrage de la barre latérale — manque 7), [ADR 080](../decisions/080-droits-par-role-surcharge-chargee-avec-la-session.md)
(complète l'ADR 018 et redéfinit le « compte capable » de l'ADR 039).

Scission : s37 a été scindée le 3 décembre 2026 (décision de l'utilisatrice, plan validé). Ce plan
reprend les tâches 1 à 7 du plan unique de s37, sans l'entrée « Droits par rôle » de la barre latérale
(passée à s37b), plus le bloc d'isolation RLS de la nouvelle table (tiré de l'ancienne tâche 10), puisque
la table est livrée ici. **Aucun écran n'écrit de surcharge dans s37a** : les surcharges n'existent que
si des lignes sont insérées (tests, maintenance). Sans ligne, rien ne change.

## Target story

La décision d'autorisation devient configurable par association, sans écran : une surcharge par tenant
compose avec le registre d'actions, la matrice se calcule, et l'interface suit la décision. Critères,
dans l'ordre de la story :

1. Une surcharge qui retire un droit à un rôle bloque l'action dès la requête suivante, **côté serveur**
   (test sur l'appel serveur direct) **et** en interface (entrée de barre latérale et écran gardé).
2. Toute action du registre apparaît dans la matrice calculée avec, par défaut, exactement les rôles
   d'avant : la suite de tests d'autorisation des stories précédentes passe **sans modification**.
3. Une action déclarée plus tard apparaît dans la matrice calculée sans modifier le code de la matrice
   (action de test).
4. Les actions d'un module désactivé ou non livré n'apparaissent pas dans la matrice calculée, sans ligne
   orpheline.
5. Un module de test déclarant une action réservée à la présidente la voit apparaître dans la matrice
   calculée, réservée par défaut, refusée aux autres rôles.
6. Le stockage des surcharges est propre à chaque association, sans fuite d'un tenant à l'autre (RLS).

## Décisions

**Arbitrages déjà rendus** (recherche, 03/12/2026 — non rouverts) :

1. **Q4 CASL** : non concerné ; la matrice compose avec le registre (ADR 018). **Q8** : la surcharge
   prime pour les cases réglées, une case non réglée suit le défaut du code. **Q9** : une action d'un
   module inactif ou non livré est masquée de la matrice ; le refus reste porté par la garde de module
   existante (`requireEnabledModuleDal`). **Q10** : « compte capable » se redéfinit par
   `member.role.assign`. **Q11** : pas de journal, `updated_by` seulement.
2. **Q1** : régler la matrice est une action du registre, présidence seule par défaut, ouvrable au
   Bureau, jamais retirable à la présidence. **Q2/Q3** : colonne Président(e) toute cochée et
   verrouillée ; Bureau réglable partout ; Membre réglable seulement sur les actions de l'espace membre ;
   pas de colonne SuperAdmin. **Q7** : barre latérale et écrans masquent ce que le rôle ne peut plus
   faire.

**Choix du plan** (validés avec la scission) :

3. **Canal de la surcharge** (ADR 080) : chargée par `customSession` pour l'association du domaine et
   attachée au compte (`user.actionOverrides = {organizationId, overrides}`) ; `canPerformAction` reste
   synchrone et garde sa signature. **`setup-mocks.ts` n'est pas modifié**, ni aucun fichier de test
   existant : les doubles de `getAuthUser` n'ont pas le champ, la règle rend alors exactement le défaut.
4. **Règle de décision** (pure, paramétrée par le registre) : `owner` toujours autorisé sur une action
   déclarée ; `board` = ligne de surcharge sinon défaut ; `member` = ligne de surcharge **seulement**
   pour une action de l'espace membre, sinon défaut ; action inconnue refusée ; ligne orpheline
   ignorée ; surcharge chargée pour une autre association que celle demandée = refus (défaut fermé).
5. **Nouvelle action** : `ActionIdConst.ASSOCIATION_PERMISSIONS_MANAGE = 'association.permissions.manage'`,
   `defaultRoles: ['owner']`, groupe « L'association ». Libellé « Modifier les droits par rôle ». Elle
   n'est consommée que par s37b (écran) ; s37a la déclare pour que la matrice calculée soit complète.
6. **Métadonnées de la matrice hors des entrées du registre** : `ACTION_MATRIX` (nouveau module
   isomorphe), `Record<ActionId, {group, module?, requires?}>`, exhaustif sur `ActionIdConst` (ajouter
   une action sans son entrée ne compile pas). Les entrées de `ACTION_REGISTRY` restent `{id,
defaultRoles}` : trois tests existants comparent l'entrée exacte avec `toEqual` (ADR 080). Groupes,
   dans l'ordre du design : `site`, `members`, `documents`, `campaigns`, `association`, `memberSpace`.
   La portée se déduit du groupe : `memberSpace` = espace membre, tout le reste = back-office.
   Libellés : `BureauPermissionsPage.actions.<id, « . » → « _ »>.label` (+ `.hint` facultatif pour la
   phrase anti-blocage), groupes `BureauPermissionsPage.groups.<group>.title` (+ `.description` pour
   l'espace membre) — un test vérifie que chaque action du registre a son libellé. Les libellés sont
   posés ici parce qu'une story ultérieure déclare son action **avec** son libellé (critère 3).
7. **Dépendances écrites (`requires`)** : métadonnées seulement, affichées par s37b, rien n'est coché à
   la place de l'utilisatrice (design). `member.invoice.manage` → `member.profile.manage` ;
   `member.contact.import` → `member.profile.manage` ; `document.template.manage` →
   `member.document.manage` + `member.profile.manage` ; **ajout au design** : `member.document.manage`
   → `member.profile.manage` (les écrans de dépôt sont des sous-pages de la fiche, décision 10).
8. **Stockage** : table `action_permission_override`, PK `(organization_id, action_id, role)`, `allowed`
   booléen, `updated_at`, `updated_by` (FK `user`, `set null`), `CHECK (role <> 'owner')`, RLS forcée.
   Seuls les écarts au défaut sont écrits ; le repository offre l'écriture qui remplace l'ensemble des
   lignes du tenant dans une transaction (supprimer puis insérer les écarts), qu'utilisera le service de
   s37b ; « Rétablir le défaut » revient à ne plus écrire la ligne.
9. **Accès au back-office** : le layout `(bureau)` s'ouvre au **rôle** (`owner`, `board`, SuperAdmin —
   `canManageAssociation`, inchangée), plus à l'action `association.identity.update`. Retirer l'identité
   au Bureau ne lui ferme donc plus le back-office ; le rôle `member` n'y entre toujours pas (aucune
   action du back-office ne lui est accordable). `postLoginPathOf` inchangé (`/bureau/pages`) : si
   `page.manage` est retiré, la page d'arrivée affiche le refus avec la barre latérale filtrée — limite
   acceptée, notée.
10. **Lectures croisées (piège s44)**, par écran :
    - `page-accueil` et `navigation` : **lecture dédiée** — `getPageChoicesService(organizationId,
purpose: 'home' | 'navigation')` dans `page-service.ts`, autorisée par `site.home.manage` ou
      `site.navigation.manage`, qui rend ce que chaque écran consomme aujourd'hui
      (`{id, title, status}` pour l'accueil ; forme actuelle de `PageDTO` attendue par l'éditeur de
      navigation, à vérifier) ; DAL `getPageChoicesForBureauDal` non cachée.
    - fiche `proprietaires/[id]` : **dégradation** des notes internes, patron de
      `getMemberInvoicesForBureauDal` (`member-invoice-dal.ts:38`) : `undefined` sans
      `member.note.manage`, carte absente.
    - `factures/nouvelle`, `factures/[invoiceId]`, `documents/nouveau`, `documents/generer` : **garde
      conjointe** (action de l'écran ∧ `member.profile.manage`, déjà exigée côté serveur pour les
      factures) → `<BureauAccessDenied />` au lieu d'une exception.
    - `reglages` : garde `association.settings.update` (nouvelle `canManageCurrentAssociationSettingsDal`) ;
      `identite` : garde `association.identity.update`.
11. **Gardes en dur remplacées** : `canManageAssociationIdentityService`, `canManagePagesService`,
    `canManageNewsService`, `canManageBoardMembersService` appellent `canPerformAction` avec leur
    action (résultat identique au défaut : owner/board/SuperAdmin oui, member et non-membre non).
    `canManageAssociation` ne garde plus que l'accès au back-office et `postLoginPathOf`.
12. **Barre latérale filtrée** : chaque entrée **existante** de `NAV_GROUPS` déclare l'action de sa page
    (`relances`, `invitations`, `envois` → `campaign.manage`, comme leurs gardes) ; le layout passe la
    liste des actions permises, lue par requête via `getAuthUser` (jamais `getCurrentUserDal`) ; une
    entrée sans droit disparaît, un groupe vide aussi. **L'entrée « Droits par rôle » n'est pas ajoutée
    ici** : elle arrive avec son écran (s37b).
13. **Verrou de s14 (ADR 039 D3)** : « capable » = `owner` toujours, `board` si `member.role.assign`
    lui reste accordé dans le tenant (lu sur `user.actionOverrides` du compte qui agit, chargé pour
    l'association du domaine même pour le SuperAdmin). `countCapableMembersDao(organizationId, roles =
CAPABLE_ROLES)` et `decideRoleChange` reçoivent les rôles capables en entrée **facultative**, avec
    le défaut d'aujourd'hui : leurs tests existants ne changent pas.

## Tasks (ordered)

1. [x] **Registre, métadonnées et règle pure** — `action-registry-types.ts` : nouvelle action
       (décision 5), type `ActionId` ; `src/services/types/domain/action-matrix-types.ts` (nouveau) :
       `ActionGroup`, `ActionMatrixEntry`, `ACTION_MATRIX` exhaustif, `ActionRoleOverride = {actionId,
role: 'board' | 'member', allowed}`, `TenantActionOverrides = {organizationId, overrides}`,
       `actionLabelKeyOf(id)` ; `src/services/rules/action-permission-rules.ts` (nouveau, pur) :
       `isActionAllowedForTenant(registry, matrix, overrides, actionId, role)` (décision 4),
       `buildPermissionMatrix(registry, matrix, overrides, enabledModules)` (groupes ordonnés, lignes
       filtrées par `isModuleEnabled`, groupe vide non rendu, cellules `{value, defaultValue, editable}`,
       `owner` verrouillé, `modified`), `overridesFromMatrix(registry, matrix, cells)` (écarts seuls).
       `messages/fr.json` : `BureauPermissionsPage.actions.*` (25 libellés du design) et `groups.*`.
       **Vérif** : tests unitaires — **équivalence** : pour chaque action × rôle, avec zéro surcharge,
       `isActionAllowedForTenant` = `isActionAllowedForRole` (critère 2) ; retrait Bureau → refusé ;
       ligne `member` sur une action back-office ignorée ; `owner` toujours vrai ; ligne orpheline
       ignorée ; registre **ad hoc** avec une action de test → elle apparaît dans la matrice calculée sans
       autre code (critère 3) ; module de test `vote` avec action `defaultRoles: ['owner']` : présente
       module actif, présidence cochée verrouillée, Bureau et Membre décochés et refusés ; absente module
       inactif, sans titre de groupe (critères 4, 5) ; chaque id du registre a son entrée `ACTION_MATRIX`
       et son libellé dans `fr.json` ; chaque `defaultRoles` contient `owner`.
2. [x] **Table et RLS** — `src/db/models/action-permission-override-model.ts` (décision 8), enregistré
       dans `src/db/models/db.ts` ; `pnpm db:generate`, puis `drizzle-kit generate --custom` pour la
       migration RLS sur le patron de `0089_water_reading_rls.sql` (`ENABLE` + `FORCE` + policy
       `tenant_isolation`) — jamais de SQL ni de journal écrit à la main ; test de forme hors du glob des
       modèles (patron `src/db/water-reading-model.test.ts`) ;
       `src/db/repositories/action-permission-override-repository.ts` : `listActionOverridesDao(orgId)`,
       `replaceActionOverridesTxnDao(orgId, overrides, userId)` (via `getDb()`) ; `docs/architecture.md`
       (classement RLS 60 → 61 tables, liste et décompte) et `src/db/rls-inventory.test.ts` si le
       décompte y est écrit. **Vérif** : test de forme (PK, `CHECK`, FK, `organization_id`) ;
       `rls-inventory.test.ts` vert ; `pnpm db:generate` ne produit plus rien.
3. [x] **Canal de session et décision (ADR 080)** — service `action-permission-service.ts` (nouveau) :
       `getTenantActionOverridesService(organizationId)` sans contrôle d'autorisation (JSDoc qui le dit),
       sous `withTenant` ; façade + intercepteur (patron des façades existantes) ;
       `src/lib/better-auth/session-action-overrides.ts` (nouveau) : `withActionOverrides(user, headers)`
       (association du domaine par `organizationOfRequest(requestHostOf(headers))`, champ absent sans
       association, erreur propagée), appelée dans `customSession` ; `User.actionOverrides?:
TenantActionOverrides` (`user-types.ts`), jamais exposé par `getAuthUserDTO` ;
       `canPerformAction` compose `isActionAllowedForTenant` (signature inchangée). Audit : tout `User`
       passé à `canPerformAction` vient de `getAuthUser` (consigner au rapport). **Vérif** : tests de
       `withActionOverrides` (façade mockée : champ posé pour l'association du domaine, absent sans
       domaine, erreur propagée) ; tests nouveaux de `canPerformAction` (surcharge de l'association →
       appliquée ; surcharge d'une autre association → refus ; sans champ → défaut) ; **critère 1, appel
       serveur direct** : `publishNewsService` avec un `authUser` dont la surcharge retire
       `news.manage` au Bureau → `AuthorizationError`, et `getSharedDocumentsForMemberService` et
       `readSharedDocumentFileService` (lecture membre) refusé quand `shared.document.read` est retiré à
       `member` ; **toute la suite existante verte sans modification** (`pnpm test --run`,
       `git diff --stat main -- '*.test.ts*'` ne liste que des fichiers nouveaux).
4. [x] **Verrou de s14 redéfini (décision 13)** — `member-role-rules.ts` : entrée facultative
       `capableRoles` dans `MemberRoleChangeInput` (défaut `owner`, `board`), `isCapable` la lit ;
       `countCapableMembersDao(organizationId, roles?)` ; `member-role-service.ts` et le retrait de
       membre (`organization-service.ts`, même décompte) calculent les rôles capables par
       `isActionAllowedForTenant(…, MEMBER_ROLE_ASSIGN, …)` sur `authUser.actionOverrides`. **Vérif** :
       nouveaux tests de règle (Bureau privé de `member.role.assign` : rétrograder un Bureau n'est plus
       refusé `last_capable` ; avec une présidente seule capable, la rétrograder reste impossible) et de
       service (rôles passés au décompte) ; tests existants inchangés et verts.
5. [x] **Gardes d'interface sur le registre (décisions 9, 11)** — `canManageAssociationIdentityService`,
       `canManagePagesService`, `canManageNewsService`, `canManageBoardMembersService` →
       `canPerformAction` ; nouvelle `canAccessCurrentBureauDal` (rôle, `canManageAssociation`) pour le
       layout `(bureau)` ; nouvelle `canManageCurrentAssociationSettingsDal` (service
       `canManageAssociationSettingsService`, `association.settings.update`) pour `reglages`. **Vérif** :
       nouveaux tests de service (Bureau privé de l'action → faux, présidente → vrai) ; tests existants
       verts ; test du layout ou de la DAL : un Bureau privé de `association.identity.update` garde
       l'accès au back-office, un `member` ne l'a pas.
6. [x] **Lectures croisées corrigées (décision 10)** — `getPageChoicesService` + DAL, branchés dans
       `page-accueil/page.tsx` et `navigation/page.tsx` ; `getMemberNotesForBureauDal` dégradé et
       `member-notes-card.tsx` / fiche sans carte quand `undefined` ; gardes conjointes des quatre
       sous-pages de la fiche. **Vérif** : tests de service (`getPageChoicesService` autorisé par
       `site.home.manage` seul, sans `page.manage` ; refusé sans l'action de l'écran) ; test de la DAL
       des notes (refus → `undefined`) ; tests de page ou de composant existants verts.
7. [x] **Barre latérale filtrée (décision 12)** — `listAllowedActionsService(organizationId)`
       (`canPerformAction` sur chaque action du registre, `getAuthUser`) + `getCurrentBureauRightsDal`
       (React `cache()` seul, pas de `'use cache'`) ; `BureauShell` la lit et passe `allowedActions` à
       `BureauSidebar` ; `NavItem.actionId` sur les entrées existantes. **Pas d'entrée « Droits par
       rôle »** (s37b). **Vérif** : test du composant (entrée masquée sans droit, groupe vide masqué,
       toutes les entrées visibles avec les droits par défaut) ; test du service (critère 1 en
       interface).
8. [x] **Isolation RLS de la table (critère 6)** — `e2e/action-permission-override-rls.spec.ts`
       (nouveau), sur le patron du bloc RLS de `e2e/water-readings-import.spec.ts:340-410` et des helpers
       `e2e/support/database.ts` (`tenantIdOf`, `inTenant`, `asMaintenance`) : dans le scope de l'
       association A, une ligne de surcharge s'écrit et se relit ; dans le scope de B, rien n'est lu ;
       hors scope, rien ; une écriture pour l'association A depuis le scope de B est refusée par la
       policy. Lignes nettoyées en `afterAll` par `asMaintenance`. **Vérif** : e2e en CI GitHub (jamais
       en local) ; suites existantes (`association-settings`, `home-page`, `site-navigation`,
       `member-roles`, `member-annual-import`, `water-readings-import`, `tenant-isolation`) vertes sans
       modification — c'est la preuve e2e du critère 2.
9. [x] **Docs et contrôles** — `docs/architecture.md` (table au classement RLS 60 → 61, canal de
       l'ADR 080, accès au back-office par rôle) ; ADR 080 (portée s37a, s37b s'y appuie). **Vérif** :
       `pnpm lint`, typecheck, `pnpm check:rules`, `pnpm test --run` verts (copie sur disque local si le
       montage 9p fait expirer les workers ; un timeout ne compte jamais comme vert).

## Files touched

- Registre et règles : `src/services/types/domain/action-registry-types.ts`,
  `src/services/types/domain/action-matrix-types.ts` (nouveau),
  `src/services/rules/action-permission-rules.ts` (nouveau), `src/services/rules/member-role-rules.ts`,
  `src/services/types/domain/member-role-types.ts`, `src/services/types/domain/user-types.ts`.
- Autorisation et services : `authorization/action-registry-authorization.ts`,
  `action-permission-service.ts` (nouveau, lecture des surcharges et liste des actions permises) +
  façade et intercepteur (nouveaux), `association-identity-service.ts`,
  `association-settings-service.ts`, `page-service.ts`, `news-service.ts`, `board-member-service.ts`,
  `member-role-service.ts`, `organization-service.ts` (retrait de membre).
- Session : `src/lib/better-auth/session-action-overrides.ts` (nouveau), `src/lib/better-auth/auth.ts`
  (`customSession`).
- Persistance : `src/db/models/action-permission-override-model.ts` (nouveau), `src/db/models/db.ts`,
  `src/db/repositories/action-permission-override-repository.ts` (nouveau),
  `src/db/repositories/organization-repository.ts` (`countCapableMembersDao`), migrations générées
  (`drizzle/migrations/0090_*`, `0091_*_rls.sql` custom + `meta/`),
  `src/db/action-permission-override-model.test.ts`.
- DAL : `association-identity-dal.ts` / `association-settings-dal.ts` (gardes), `page-dal.ts`,
  `member-note-dal.ts`, DAL des droits du bureau (`getCurrentBureauRightsDal`).
- Présentation : layout `(bureau)`, `bureau/reglages`, `bureau/identite`, `bureau/page-accueil`,
  `bureau/navigation`, `bureau/proprietaires/[id]` et ses quatre sous-pages, `bureau-sidebar.tsx`,
  carte des notes, `messages/fr.json` (`BureauPermissionsPage.actions.*`, `groups.*`).
- Tests : nouveaux fichiers seulement (règles, services, session, barre latérale) ;
  `e2e/action-permission-override-rls.spec.ts` (nouveau). Aucun test existant modifié.
- Docs : ADR 080, `docs/architecture.md`, recherche, plan.

## Test strategy

- **Critère 2 d'abord** : test d'équivalence exhaustif (registre × rôles, zéro surcharge) ; la suite
  existante passe **sans modification**, `setup-mocks.ts` compris — vérifié par le diff des fichiers de
  test (nouveaux seulement).
- **Unitaires (Vitest, `pnpm test --run <chemin>`)** : règle pure et `buildPermissionMatrix` avec
  registres ad hoc (action de test, module de test réservé à la présidente) ; `canPerformAction` avec
  surcharge ; canal de session ; verrou de s14 ; gardes rebranchées ; lectures croisées ; barre latérale.
- **Autorisation par appel direct** (critère 1) : services appelés avec un compte dont la surcharge
  retire le droit, sans passer par l'interface.
- **e2e (Playwright, CI)** : isolation RLS de `action_permission_override` (critère 6) ; suites
  existantes inchangées et vertes. La RLS ne se teste pas en unitaire. L'effet d'un retrait vu de bout
  en bout depuis l'écran appartient à s37b.

## Definition of Done

- Une PR, branche `feature/s37a-droits-par-role-sans-ecran` ; un commit de story, plus un commit séparé
  pour la migration si on veut pouvoir la reverter seule.
- Les six critères couverts par un test nommé ; critère 2 prouvé par l'équivalence et par une suite
  existante inchangée.
- `canPerformAction` synchrone, signature inchangée ; aucune décision d'autorisation derrière un cache.
- Nouvelle table : `organization_id`, RLS forcée, migrations générées, inventaire à 61 tables, isolation
  e2e.
- Aucun écran ni entrée de barre latérale nouvelle ; sans ligne de surcharge, comportement identique à
  `main`.
- Textes dans `messages/fr.json`.
- `/ks-review` passée sans critique ; e2e verts en CI.

## Amendement du 03/12/2026 (orchestrateur, en cours d'exécution)

**Portée du critère 3 précisée.** La story dit « la suite de tests **d'autorisation** des stories
précédentes passe sans modification ». Le plan l'avait étendu à tout fichier de test existant, ce qui
bloquait le branchement des gardes dans la présentation (factories `vi.mock` sans les nouvelles
fonctions). Règle retenue :

- **Intouchables** : les tests d'autorisation — services, règles, DAO, autorisation, DAL de garde — et
  `src/services/__tests__/setup-mocks.ts`. Contrôle : `git diff --stat main` sur ces fichiers ne liste
  que des fichiers nouveaux.
- **Autorisé** : dans les tests de présentation existants (`layout.test.tsx` du `(bureau)`,
  `reglages`, `page-accueil`, `navigation`, les quatre sous-pages de la fiche, et la page de la fiche),
  **ajouter** dans les factories `vi.mock` les exports nouvellement appelés, avec une valeur qui
  reproduit le comportement d'avant (droit accordé). Aucune assertion existante modifiée ni supprimée.
- **Notes internes de la fiche** : la DAL `getMemberNotesForBureauDal` et la carte
  `member-notes-card.tsx` gardent leur comportement de `main` (retour arrière de la dégradation par
  capture d'`AuthorizationError`). La page de la fiche consulte une garde dédiée (DAL
  `canManageCurrentMemberNotesDal`, action `member.note.manage`) et ne rend ni ne lit la carte sans le
  droit. `member-notes-card.test.tsx` et `member-note-dal.test.ts` restent inchangés ; le test
  `member-note-dal-degraded.test.ts` est remplacé par un test de la garde et de la page.
