---
validated: yes
---

# Plan — Story s41-simulation-role

Branch: `feature/s41-simulation-role`, créée depuis `main` à jour (vérifier `git log origin/main..main`
vide avant de brancher). Ne pas embarquer `docs/logs/`. Le commit de story embarque la recherche
(`docs/research/s41-simulation-role.md`), ce plan, l'ADR 090, `docs/architecture.md` et l'amendement de
`docs/stories.md`. La migration peut faire l'objet d'un second commit (revert isolé) ; la revue arrive au
ship. Commiter chemin par chemin, jamais `git add -A` (arbre partagé). Pas de `/ks-design` : aucune
interface nouvelle (la barre affiche déjà le rôle, la page Réglages sait déjà rendre un réglage en
lecture seule).

Sources : `docs/research/s41-simulation-role.md` (dont « Arbitrages rendus (14/12/2026, utilisatrice) »,
contraignant), ADR 041 (§3 attribution, §5 dette), ADR 042, ADR 053 (décision 7), ADR 002 (l. 19, 43),
ADR 014 (l. 82-85), ADR 080 (l. 111), ADR 084, 087, 088, **ADR 090** (nouvelle, écrite avec ce plan).

### Gabarits de code relus (au moins trois par couche)

| Couche                                          | Exemples à suivre                                                                                                                                                                                                                                                                                                   |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Colonne ajoutée à une table existante (générée) | `on_behalf_of_*` ajoutées par s48 à `member-role-event-model.ts:54-58` et `incident-report-model.ts:96-100` ; `member-note-model.ts:61-65` ; enum réutilisé `organizationRoleEnum` (`auth-model.ts:201-205`)                                                                                                        |
| Auteur effectif d'une écriture                  | `authorOf` (`member-profile-support.ts:104-118`, lu **avant** `withTenant`, commentaire l. 100-102) ; `incident-report-service.ts:420` ; `campaign-service.ts:658` ; `member-note-service.ts:88` ; `effectiveAuthor` (`impersonation-types.ts:27-43`) ; `getActingContext` (`auth-service.ts:91-107`)               |
| Trace de session                                | `openImpersonationService` (`impersonation-service.ts:122-171`, insertion l. 153-165) ; `stopImpersonationService` (l. 178-211, insertion l. 195-206) ; `getImpersonationBarDal` (`impersonation-dal.ts:18-40`, lecture du rôle dans `acting.user.organizations`)                                                   |
| Garde de droits                                 | `canEditSuperAdminOnlySettingsService` (`association-settings-service.ts:155-163`) et son usage l. 98-105 ; `canImpersonateAccount` ; `canOpenSessionOn` (`association-membership.ts:79-95`)                                                                                                                        |
| Test de sources                                 | `src/db/data-export-inventory-sources.test.ts`, `src/db/member-data-copy-scope-sources.test.ts`, `src/db/rls-inventory.test.ts` (lecture des fichiers, registre, message d'échec qui nomme le fichier)                                                                                                              |
| e2e                                             | `e2e/impersonation.spec.ts` (s48 : `inTenant` l. 105-112, `asMaintenance` l. 114-115, `impersonationEventsOf` l. 139-151, `cleanUpRun` l. 162-180, `actAs` l. 211-227) ; `e2e/site-alert.spec.ts` (écran `/bureau/alerte`, l. 118-156) ; `e2e/authorization.spec.ts:41-60` (UI « Accès non autorisé » sur `/admin`) |

Règles lues (`.claude/rules/RULES-INDEX.md`) : `rule-architecture`, `rule-service`,
`rule-authorization-service`, `rule-persistence`, `rule-services-tests`, `rule-logger`,
`rule-react-cache-next-cache`, `rule-ci-cd-devops`. Migration : uniquement `pnpm db:generate`.

## Target story

**s41-simulation-role — Déboguer en se mettant à la place d'un utilisateur** (`docs/stories.md:3232`).
**En tant que** SuperAdmin Zourite Studio **je veux** consulter le site avec le rôle d'un utilisateur
d'une association **afin de** reproduire un problème signalé par le bureau sans lui demander ses accès.
Dépendances : s01, s03b, s24, s37a, s37b, s38, s39, et s48 (livrée), toutes livrées.

Arbitrage du 14/12/2026 : **option B, fusion légère dans s48**. Critères reformulés en conséquence
(à reporter dans `docs/stories.md`, tâche 9) :

1. Le SuperAdmin choisit une association et un **titulaire** du rôle voulu (écran SuperAdmin des membres,
   s48) et navigue avec **exactement** les droits de ce compte, matrice s37 comprise, **sans** ses
   réglages réservés (`editableBy: 'super_admin'`). Un rôle sans titulaire ne se simule pas (assumé).
2. Bannière permanente, sortie depuis n'importe quelle page — **acquis s48**.
3. La matrice configurée de l'association s'applique — **acquis s48**.
4. Chaque entrée (et sortie) est tracée : SuperAdmin, association, compte visé, **rôle**, horodatage.
5. La trace est exportée (s38) ; s39 reste vert ; la copie s40 la classe déjà (`attached`).
6. Aucun rôle d'association ne peut déclencher la session — **acquis s48**.
7. **Toute** écriture faite pendant la session est attribuée au SuperAdmin (dette de l'ADR 041 §5 soldée),
   ou n'est pas écrite quand elle prouverait un fait que seul le compte vu peut établir.

## Décisions

### Arbitrages de l'utilisatrice (14/12/2026) — inscrits tels quels

- **A1 (Q1 → B)** : la trace porte le rôle du compte visé ; pendant la session, exactement les droits du
  rôle vu, sans les réglages réservés ; choix « par rôle » = choix d'un titulaire ; compte synthétique
  écarté ; rôle sans titulaire hors périmètre, assumé.
- **A2 (Q2)** : la ligne PRD « Simulation de rôle SuperAdmin » est couverte par s48 complétée ; une
  nouvelle ADR consigne la fusion et note que les ADR 002/014 ne réservent plus `withRlsBypass` à s41.
- **A3 (Q3 → oui)** : la dette d'attribution de l'ADR 041 §5 est soldée dans s41, patron `effectiveAuthor`.

### Décisions de plan (consignées dans l'ADR 090)

- **D1 — Colonne `target_role`** sur `impersonation_event`, nullable, type existant `organization_role`
  (aucun nouvel enum, seules valeurs `member | board | owner`). Copiée de l'appartenance du compte vu à
  `organizationId` : à l'ouverture depuis `target.organizations` (déjà chargé par `checkTarget`,
  `impersonation-service.ts:59-72`), à la sortie depuis `acting.user.organizations`. Appartenance
  absente → `NULL` (jamais de refus d'écrire la trace pour ça). Lignes historiques : `NULL`, aucun
  rattrapage. Migration générée (`pnpm db:generate`), aucun SQL à la main ; la policy RLS est au niveau
  de la table, rien à régénérer en `--custom`.
- **D2 — Droits exacts** : `canEditSuperAdminOnlySettingsService` rend
  `acting.user.role === RoleConst.SUPER_ADMIN && !acting.impersonator`. (Le compte vu n'est jamais
  `super_admin` : `checkTarget` l. 67-69 ; la seconde condition est une ceinture.) Remplace l'ADR 053 §7
  sur ce point.
- **D3 — Autres élévations recherchées** : relu chaque lecteur de `impersonator` / `impersonatedBy` hors
  tests (16 fichiers, `grep -rln "impersonator\|impersonatedBy" src`) : schéma (`auth-model.ts:55`) et
  type (`impersonation-types.ts`), attribution (7 écrivains de s48 + `getActingContext`), refus
  (`impersonation-guard.ts`, `user/action.ts:601-606`), affichage (`impersonation-dal.ts`), ouverture
  (`association-session-guard.ts`, `auth-service.ts:27-40`, `impersonation-service.ts`). Seul `association-settings-service.ts:161` donnait un droit. Les chemins
  SuperAdmin (`/admin`, `withAuthAdmin`, `requireActionAuth` rôle `SUPER_ADMIN`, `admin/organizations/actions.ts`
  et son `withRlsBypass`) jugent `getAuthUser()` / `session.user`, donc le compte vu : refus pendant la
  session. **Conservé** : `canOpenSessionOn(..., {impersonated: true})` (`association-membership.ts:90`)
  ouvre la session même si toutes les fiches du compte sont closes : c'est l'ouverture voulue par s48,
  pas un droit dans la session (l'espace y est vide). Un test de sources fige la liste des lecteurs
  (tâche 4) ; l'e2e prouve `/admin` fermé et les réglages réservés en lecture seule pendant la session.
- **D4 — Attribution, par colonne** (tableau complet dans l'ADR 090, décision 4) :
  - **auteur effectif, sans colonne `on_behalf_of_*`** : `organization_setting.updated_by`
    (`association-settings-service.ts:135`, `home-page-service.ts:111`, `site-alert-service.ts:99`,
    `site-navigation-service.ts:334`), `action_permission_override.updated_by`
    (`action-permission-service.ts:259`, même nature, postérieure à l'ADR 041), `data_export.requested_by_user_id`
    (`data-export-service.ts:339`), `member_data_copy.requester_user_id` **du canal bureau**
    (`member-data-copy-service.ts:749`) et `delivered_by_user_id` de la remise du bureau (l. 927).
    Motif : colonnes d'état écrasées à l'écriture suivante ; le « pour le compte de » est dans
    `impersonation_event` (une seule session à la place à la fois, bornée, rôle compris).
  - **inchangées, clés fonctionnelles** : `member_data_copy.requester_user_id` **en ligne** (l. 683 :
    personne concernée, portée et droit de téléchargement), `member_profile_email.added_by_user_id`
    (`my-email-service.ts:359`, `:460` : activation d'une attente liée à l'auteur), `posts.authorid`
    (`post-service.ts:127-128` : blog hors produit, aucun appelant hors façade, propriété CASL).
  - **rien à solder** : `news` n'a pas de colonne d'auteur (`news-model.ts`) ; « `authorId` des
    actualités » de l'ADR 041 §5 et de la recherche visait `posts` (constat, pas arbitrage).
  - **non écrit** : la livraison en ligne au premier téléchargement (`member-data-copy-service.ts:978-986`)
    n'est pas posée quand le téléchargement a lieu pendant une session à la place : elle prouve la remise
    au membre (s40, critère 7). Le téléchargement lui-même reste permis (droit du compte vu).
  - L'auteur se lit par `getActingContext()` **avant** tout `withTenant` (piège du pool,
    `member-profile-support.ts:100-102`).
- **D5 — Export, complétude, copie** : `impersonation_event` reste exportée (moteur au catalogue : la
  colonne suit seule), aucune table nouvelle ; `EXPORT_EXCLUDED_TABLES`
  (`data-export-inventory-rules.ts:45`), `MEMBER_COPY_TABLE_SCOPES` (`member-data-copy-scope-rules.ts:134-138`,
  `attached` par `target_user_id`) et `MEMBER_COPY_EXCLUDED_COLUMNS` inchangés : `target_role` est le rôle
  du membre lui-même, il entre dans sa copie. Seule la description README de la table
  (`messages/fr.json:7092`) dit désormais « et son rôle ». `rls-inventory.test.ts` : décomptes inchangés.
- **D6 — Aucun `withRlsBypass` nouveau** ; ADR 002/014 complétées par l'ADR 090 (immuables, non éditées).
  ADR 053 §7 remplacée sur ce point par l'ADR 090 (non éditée non plus).
- **D7 — PRD** (`docs/prd.md:102`, et `:52`) : **non modifié** — document de cadrage sur `main`, le besoin
  décrit reste vrai et est couvert ; l'ADR 090 et l'amendement de `docs/stories.md` le consignent.

## Tasks (ordered)

1. [x] **Branche.** `git fetch origin` ; `git log origin/main..main` doit être vide (sinon pousser `main`
       d'abord) ; `git switch -c feature/s41-simulation-role` depuis `main`. Vérifier que `docs/logs/`
       reste hors index.
2. [x] **Persistance — `target_role`.** Test d'abord : `src/db/repositories/impersonation-event-repository.test.ts`
       attend `target_role` dans l'`insert` (valeur liée `owner`, et `null`). Puis
       `src/db/models/impersonation-event-model.ts` : `targetRole: organizationRoleEnum('target_role')`
       (import depuis `./auth-model`, nullable), commentaire du modèle complété (rôle copié à l'écriture,
       nul pour l'historique). `pnpm db:generate` → `drizzle/migrations/0100_*.sql` : vérifier qu'il ne
       contient **que** `ALTER TABLE "impersonation_event" ADD COLUMN "target_role" "organization_role";`,
       journal et snapshot générés. Vérification : test du DAO vert, `rls-inventory.test.ts` vert inchangé.
3. [x] **Service — copier le rôle.** Tests d'abord (`src/services/__tests__/impersonation-service.test.ts`,
       attentes l. 124 et 157 étendues) : ouverture à la place d'un `owner`, d'un `board`, d'un `member` →
       `targetRole` correspondant dans la ligne `opened` ; sortie → `targetRole` lu dans
       `acting.user.organizations` pour l'association du domaine ; appartenance absente à la sortie →
       `targetRole: null`, la trace est quand même écrite. Puis un helper pur
       `membershipRoleOf(account, organizationId): OrganizationRole | null` (à côté de `isMemberOf`,
       `impersonation-service.ts:53-56`, ou dans `impersonation-types.ts` s'il sert aussi à la barre —
       ne pas modifier `impersonation-dal.ts` pour autant) et son branchement l. 155-164 et 196-205.
4. [x] **Droits exacts pendant la session.** Tests d'abord (`src/services/__tests__/association-settings-service.test.ts`) :
       le cas `[SUPER_ADMIN] … et pendant une session à la place d'un compte aussi` (l. 322-331) devient
       « SuperAdmin sous son compte : oui ; à la place d'un compte : **non** » ; le cas `[IMPERSONATION]`
       (l. 276-288) devient un refus `AuthorizationError` de `updateAssociationSettingsService` sur un
       réglage réservé, **rien d'écrit** (`saveOrganizationSettingsTxnDao` non appelé), et un lot sans
       réglage réservé passe toujours. Puis D2 dans `association-settings-service.ts:150-163` (commentaire
       JSDoc mis à jour : ADR 090). Test de sources nouveau
       `src/services/__tests__/impersonation-readers-sources.test.ts` : lit les fichiers non-tests de `src/`
       qui mentionnent `impersonator` ou `impersonatedBy` et les compare à un registre classé
       (`schema` / `attribution` / `refusal` / `display` / `opening`, motif en clair) ; un fichier non classé ou
       disparu fait échouer avec son chemin. Vérification : `page.test.tsx` et `page-guard.test.tsx` de
       `bureau/reglages` verts inchangés.
5. [x] **Attribution — réglages, accueil, bandeau, pied de page, matrice.** Tests d'abord, un par écrivain
       (`association-settings-service.test.ts`, `home-page-service.test.ts`, `site-alert-service.test.ts`,
       `site-navigation-service.test.ts`, `action-permission-service.test.ts`) : avec
       `getActingContext` mocké `{user: bureau, impersonator: {id: 'superadmin', …}}`, `updatedBy` (ou le
       3e argument de `replaceActionOverridesTxnDao`) = `'superadmin'` ; sans imitateur = id du compte vu ;
       et `getActingContext` appelé **avant** `withTenant` (ordre des appels mockés). Puis, dans chaque
       service, `effectiveAuthor(authUser, (await getActingContext())?.impersonator).authorUserId` à la
       place de `authUser?.id` / `authUser.id` (l. 135, 111, 99, 334, 259), lu avant `withTenant`. Les mocks
       de `getActingContext` sont ajoutés aux fichiers de test qui ne l'ont pas (`vi.mock` du module
       `auth-service`, patron `association-settings-service.test.ts:31`).
6. [x] **Attribution — export et copie du bureau ; livraison en ligne.** Tests d'abord
       (`data-export-service.test.ts`, `member-data-copy-service.test.ts`) : en session à la place,
       `requestDataExportTxnDao` reçoit `requestedByUserId` = SuperAdmin ; `requestMemberDataCopyService`
       (bureau) écrit `requesterUserId` = SuperAdmin ; `recordMemberDataCopyDeliveryService` passe
       `byUserId` = SuperAdmin ; `requestMyDataCopyService` (en ligne) garde `requesterUserId` = compte vu ;
       `openMemberDataCopyArchiveService` rend l'archive au compte vu en session à la place **sans** appeler
       `markDownloadedMemberDataCopyDao`, et l'appelle hors session (inchangé). Puis le code
       (`data-export-service.ts:321-339`, `member-data-copy-service.ts:723-753`, `:895-930`, `:950-987`) ;
       l'auteur lu avant `withTenant`.
7. [x] **Export, complétude, copie — vérification.** `messages/fr.json:7092` : description de
       `impersonation_event` complétée (« …, avec le rôle du compte visé »). Lancer, sans les modifier :
       `src/db/data-export-completeness.test.ts`, `src/db/data-export-inventory-sources.test.ts`,
       `src/db/member-data-copy-scope-sources.test.ts`, `src/services/rules/member-data-copy-scope-rules.test.ts`,
       `src/db/rls-inventory.test.ts`, `data-export-build-service.test.ts`,
       `member-data-copy-build-service.test.ts` : tous verts. Si l'un d'eux échoue, c'est un écart au plan
       à remonter, pas un test à ajuster.
8. [x] **e2e — étendre `e2e/impersonation.spec.ts`** (CI seulement, jamais en local ; paramètres SQL
       **typés explicitement**, un seul type déduit par paramètre : `$1::uuid`, `$2::timestamptz`,
       `$3::text`, et `$1::uuid::text` si un uuid sert aussi de texte ; uniquement les valeurs d'enum
       `member | board | owner`, `opened | closed`) : - type `ImpersonationEvent` et `impersonationEventsOf` (l. 128-151) lisent `target_role` ; test
       « critères 1, 2 et 5 » : `opened` et `closed` portent `target_role = 'member'` (MEMBER_A) ;
       test « critère 6 » : la ligne `opened` porte `'owner'` (OWNER_A) ; - nouveau test **droits exacts** : à la place d'OWNER_A, `/bureau/reglages` montre les réglages
       réservés en lecture seule (« Réglé par l’équipe technique de la plateforme : vous ne pouvez pas le
       modifier. », `messages/fr.json:2185`) ; `/admin` montre l'UI « Accès non autorisé »
       (assertion de `e2e/authorization.spec.ts:51-53`) ; sortie par la barre ; - nouveau test **attribution** : instantané sous `inTenant` des lignes `site.alert_message` /
       `site.alert_active` de TechCorp (`where organization_id = $1::uuid and key = any($2::text[])`) ;
       à la place d'OWNER_A, `/bureau/alerte`, enregistrer un message marqué `s41-<run>` ; sous
       `inTenant`, `updated_by = admin.id` pour les deux clés ; sortie ; restauration de l'instantané en
       `afterAll` sous `asMaintenance` (`insert … on conflict (organization_id, key) do update`, ou
       `delete` si la ligne n'existait pas ; `$4::uuid` pour `updated_by`, nul permis) ; - test **accès croisé** (l. 459-511) étendu : la ligne insérée sous TechCorp porte
       `target_role = 'board'` (`'board'::organization_role` en littéral) ; invisible sous Marketing Pro
       et sans scope ; insertion de TechCorp depuis Marketing Pro refusée par la RLS ; - `cleanUpRun` (l. 162-180) nettoie aussi ce que les nouveaux tests écrivent. Vérification locale :
       `pnpm lint` et `tsc` sur le fichier ; l'exécution est la CI.
9. [x] **Documentation.** ADR 090 relue (déjà écrite avec ce plan). `docs/architecture.md` : ligne
       `impersonation_event` du classement (l. 555 : colonne `target_role`, « exportée par s38 » au lieu de
       « s38 l'exportera ») ; paragraphe « Agir à la place d'un compte » (l. 790-812) : rôle copié, droits
       exacts (réglages réservés fermés pendant la session), dette d'attribution **soldée** (liste de l'ADR
       090 à la place de la phrase « Dette déclarée »), test de sources des lecteurs de l'imitateur ;
       l. 500 : « (s40, s41 : traces) » → s40 seule, s41 n'ajoute pas de table. `docs/stories.md` : section
       s41 (l. 3232-3275) — critères reformulés comme ci-dessus, cochés à la livraison, note « Fusionnée dans
       s48 par l'arbitrage du 14/12/2026 (ADR 090) ; rôle sans titulaire hors périmètre » ; note de s48
       (l. 3876-3878) complétée par le renvoi à l'ADR 090 ; ligne du tableau (l. 4585) : dépendances
       complétées de s48. PRD inchangé (D7). Vérification : `pnpm check:rules`, `pnpm format` sur les docs.
10. [x] **Vérifications finales.** `pnpm lint`, `pnpm tsc --noEmit` (si seules des erreurs de `.next/`
        sortent, supprimer `.next/types/routes.d.ts` et relancer), `pnpm test --run` (jamais le mode watch).
        Montage 9p : si des workers Vitest expirent, rejouer sur une copie en disque local (scratchpad,
        `node_modules` en lien symbolique vers `/workspace/node_modules`) ; un timeout n'est jamais un vert.
        `grep -rn "withRlsBypass(" src` : aucune occurrence nouvelle. Pas de `pnpm build` local.

## Files touched

- Modèle / migration : `src/db/models/impersonation-event-model.ts`, `drizzle/migrations/0100_*.sql`
  (généré), `drizzle/migrations/meta/_journal.json` et snapshot (générés).
- Persistance : `src/db/repositories/impersonation-event-repository.test.ts` (le DAO lui-même prend la
  colonne par le type inféré).
- Services : `src/services/impersonation-service.ts`, `src/services/association-settings-service.ts`,
  `src/services/home-page-service.ts`, `src/services/site-alert-service.ts`,
  `src/services/site-navigation-service.ts`, `src/services/action-permission-service.ts`,
  `src/services/data-export-service.ts`, `src/services/member-data-copy-service.ts`, éventuellement
  `src/services/types/domain/impersonation-types.ts` (helper de rôle).
- Tests : `src/services/__tests__/{impersonation-service,association-settings-service,home-page-service,site-alert-service,site-navigation-service,action-permission-service,data-export-service,member-data-copy-service}.test.ts`,
  nouveau `src/services/__tests__/impersonation-readers-sources.test.ts`, `e2e/impersonation.spec.ts`.
- Données et docs : `messages/fr.json` (une description README), `docs/decisions/090-simulation-de-role-fusionnee-dans-la-session-a-la-place.md`,
  `docs/architecture.md`, `docs/stories.md`, `docs/research/s41-simulation-role.md` (embarquée), ce plan.

Inchangés et verts : `rls-inventory.test.ts`, `data-export-completeness.test.ts`,
`data-export-inventory-sources.test.ts`, `member-data-copy-scope-sources.test.ts`,
`member-data-copy-scope-rules.test.ts`, `auth.test.ts`, `auth-service-acting-context.test.ts`,
`impersonation.real-auth.test.ts`, `impersonation-guard.test.ts`, `impersonation-dal.test.ts`,
`action-registry-authorization.test.ts`, `bureau/reglages/page*.test.tsx`, `e2e/data-export.spec.ts`,
`e2e/member-data-copy.spec.ts`, `e2e/site-alert.spec.ts`.

## Test strategy

- **TDD par tâche** : chaque tâche 2 à 6 part d'un test rouge ; le test de sources (tâche 4) est écrit
  avant d'éditer le service des réglages et doit lister les 16 fichiers actuels.
- **Unitaires (Vitest, `pnpm test --run`)** : DAO (colonne dans l'`insert`) ; service d'imitation (rôle
  copié à l'ouverture et à la sortie, nul si appartenance absente, trace toujours écrite) ; garde des
  réglages réservés (SuperAdmin sous son compte oui, à la place non, bureau non, public non) et refus
  sans écriture ; chaque écrivain soldé, en session à la place et hors session, avec l'ordre
  `getActingContext` → `withTenant` ; clés fonctionnelles inchangées (copie en ligne) ; livraison en
  ligne non posée en session à la place. Base et Better Auth mockés : la RLS n'est pas testable en
  unitaire.
- **Sources** : registre des lecteurs de l'imitateur (défaut fermé, message qui nomme le fichier).
- **e2e (Playwright, CI GitHub uniquement, build de production)** : rôle dans la trace (`member`,
  `owner`) ; droits exacts (réglages réservés en lecture seule, `/admin` fermé) ; attribution en base
  d'une écriture de bandeau ; accès croisé sur `impersonation_event` avec `target_role`. SQL typé
  explicitement (leçon de s40, `docs/plans/s40-export-membre.md` tâche 17).
- **Preuves exigées par les critères** : 1 (garde des réglages + e2e lecture seule + `/admin`), 4 (DAO,
  service, e2e), 5 (suite s38/s39/s40 verte sans modification), 7 (un test par écrivain + e2e bandeau).

## Definition of Done

- Une PR, un commit de story (+ un commit de migration au besoin), branche `feature/s41-simulation-role` ;
  le commit embarque recherche, plan, ADR 090, `docs/architecture.md`, `docs/stories.md`.
- Les critères reformulés 1, 4, 5 et 7 couverts par au moins un test ; 2, 3 et 6 restent couverts par
  les tests de s48 (verts).
- Migration générée par `pnpm db:generate` (jamais écrite à la main), job « migrations sur la base de
  `main` » (ADR 035) vert ; aucune variable d'environnement nouvelle.
- `withRlsBypass` : aucune occurrence nouvelle ; aucune table nouvelle ; `getDb()` + `withTenant` partout.
- Aucune écriture faite en session à la place n'enregistre le compte vu comme auteur, hors clés
  fonctionnelles listées dans l'ADR 090.
- Aucune régression : s48 (ouverture, barre, garde, attribution), réglages, accueil, bandeau,
  navigation, matrice, export s38/s39, copie s40.
- Revue passée (`Ship allowed: yes`), CI verte (e2e compris) ; déploiement selon la stratégie de ship
  (manuelle) — migration à appliquer au déploiement, rien d'autre côté serveur.

## Taille

Complexité **2**, conforme à l'estimation de la story. Plus que le « 1 » de l'option B dans la recherche :
la dette d'attribution touche sept écrivains dans six services (et non cinq : la recherche n'avait pas
compté les réglages, la matrice ni la copie du bureau), plus une garde de droits, un test de sources et
quatre scénarios e2e. Chaque tâche reste petite et locale (une colonne, une garde, une ligne d'auteur par
écrivain) ; dix tâches, sous le seuil de découpage. Si la tâche 6 (copie du bureau et livraison en ligne)
se révèle plus large à l'exécution, elle peut sortir en story de suite sans toucher au reste ; ne pas
répartir le reste sur deux PR.
