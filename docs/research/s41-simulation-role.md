# Research — Story s41-simulation-role

> Recherche du 14 décembre 2026, sur `main` à `78c562eb` (s40 livrée ; s48 livrée par `b5b6204e`,
> PR 50). Le code n'a pas été modifié. Chaque nom, signature et ligne citée a été relu dans le fichier.
> La question centrale est **produit** : s48 couvre-t-elle le besoin de s41 (note de s48,
> `docs/stories.md:3876-3878` : « Si s48 couvre le besoin de support, s41 pourra être revue (fusion
> ou retrait) à sa recherche ») ?

## Target story

**s41-simulation-role — Déboguer en se mettant à la place d'un utilisateur** (complexité 2 ;
dépendances s01, s03b, s24, s37a, s37b, s38, s39 — toutes livrées). `docs/stories.md:3232`.

En tant que SuperAdmin, consulter le site avec le rôle d'un utilisateur d'une association, pour
reproduire un problème signalé par le bureau sans lui demander ses accès. PRD : « SuperAdmin —
support et débogage, simulation de rôle, non exposé aux associations » (`docs/prd.md:52`) ; ligne de
périmètre « Écritures tracées au SuperAdmin » (`docs/prd.md:102`).

Critères :

1. Le SuperAdmin choisit **une association et un rôle**, et navigue avec exactement les droits de ce rôle.
2. Bannière permanente signalant la simulation, sortie depuis n'importe quelle page.
3. La simulation respecte la matrice configurée de l'association (s37), pas les droits par défaut.
4. Chaque entrée en simulation est tracée : SuperAdmin, association, rôle, horodatage.
5. Trace exportée (s38) ou déclarée au registre des exclusions avec motif ; s39 reste vert.
6. Aucun rôle d'association ne peut déclencher une simulation.
7. Une écriture faite en simulation est attribuée au SuperAdmin, pas au rôle simulé.

Notes de la story : le piège est l'attribution ; « la simulation consulte le site sous une autre
identité ». La note de s48 distingue : s41 = les droits **d'un rôle, sans personne derrière** ; s48 =
**une personne précise**.

## Current state of the code

### s48 : la session à la place d'un compte (livrée)

- **Ouverture / sortie** : `src/services/impersonation-service.ts:122-171` (`openImpersonationService`)
  et `:178-211` (`stopImpersonationService`). Seul chemin : les routes HTTP du plugin sont fermées
  (`IMPERSONATION_DISABLED_HTTP_PATHS`, `src/lib/better-auth/impersonation-guard.ts:18-21`, fusionnées
  dans `disabledPaths`, `src/lib/better-auth/auth.ts:72-76`) ; le service appelle
  `auth.api.impersonateUser` (`impersonation-service.ts:80-83`).
- **Cible obligatoire = un compte réel membre de l'association** : `checkTarget`
  (`impersonation-service.ts:59-72`) exige `getUserByIdDao(userId)` **et** une appartenance à
  l'association (`isMemberOf`, l. 53-56) ; refuse un SuperAdmin (l. 67-69) et un compte suspendu
  (l. 70). L'écran liste les lignes `member` avec compte (`organization-members-table.tsx:104-130`,
  cellules `table.noAccount` / `table.superAdminImpossible` ; plan s48 D8). **Un rôle sans titulaire
  n'est pas simulable** ; une fiche sans compte non plus.
- **Domaine** : refus `wrong_domain` si l'hôte n'est pas celui de l'association
  (`impersonation-service.ts:139-142`).
- **Réservé au SuperAdmin** : `canImpersonateAccount` (`authorization/impersonation-authorization.ts`,
  `user?.role === RoleConst.SUPER_ADMIN`) ; enchaînement refusé (`already_impersonating`, l. 126).
- **Trace** : table `impersonation_event` (`src/db/models/impersonation-event-model.ts:32-62`) —
  `kind` `opened|closed`, `admin_user_id`/`admin_name`, `target_user_id`/`target_name`, `session_id`,
  `reason`, `created_at`, `organization_id`, RLS forcée (migration 0038, `docs/architecture.md:555`).
  **Pas de colonne rôle** : le rôle du compte visé au moment de l'ouverture n'est pas copié.
- **Bannière** : `ImpersonationBarSlot` derrière `<Suspense>` dans `src/app/[locale]/base-layout.tsx:86-88`,
  alimentée par `getImpersonationBarDal` (`src/app/dal/impersonation-dal.ts:18-40`) qui affiche le nom
  du compte, **son rôle** (`member|board|owner`, l. 30-33), l'association et l'heure de fin.
- **Durée** : `IMPERSONATION_SESSION_DURATION_SECONDS` (ADR 042), passée à `admin()` (`auth.ts`, bloc
  `admin({... impersonationSessionDuration ...})`).
- **Écritures sensibles du compte visé refusées** : `impersonationGuard` (`impersonation-guard.ts:23-38`).

### Comment les droits se résolvent

- `customSession` (`auth.ts:317-324`) relit le compte de `session.userId` puis
  `withActionOverrides(fullUser, ctx.headers)` (`src/lib/better-auth/session-action-overrides.ts:17-30`) :
  la surcharge s37a de **l'association du domaine** est attachée au compte (`user.actionOverrides`,
  `user-types.ts:32`), à chaque `getSession` (ADR 080 §1).
- `getAuthUser` (`src/services/authentication/auth-service.ts:27-40`) rend `session.user` après
  `canOpenSessionOn(..., {impersonated})`.
- `canPerformAction` (`src/services/authorization/action-registry-authorization.ts:22-47`) :
  **`super_admin` → `true` sans regarder la matrice** (l. 28) ; sinon rôle d'appartenance dans
  l'association + `user.actionOverrides` (refus si surcharge d'une autre association, l. 35-38) →
  `isActionAllowedForTenant(ACTION_REGISTRY, ACTION_MATRIX, overrides, actionId, role)`.
- Hors registre : `canManageAssociation` (`association-authorization.ts:22-34`, SuperAdmin ou
  `owner|board`, sans matrice) ; CASL `defineAbilitiesFor` (`authorization-service.ts:42-67`,
  `super_admin` → tout) ; `isUserAdmin` (`authorization-service.ts:161-164`) ; 28 tests directs
  `role === RoleConst.SUPER_ADMIN` dans `src/` hors tests.
- Barre latérale du bureau : `listAllowedActionsService` (`action-permission-service.ts:82-95`) filtre
  par `canPerformAction(getAuthUser())`.

Conséquences :

| Session                     | Compte vu par `getAuthUser`             | Matrice s37 appliquée ?                                                |
| --------------------------- | --------------------------------------- | ---------------------------------------------------------------------- |
| SuperAdmin sous son compte  | `role: super_admin`                     | **Non** : tout passe (l. 28)                                           |
| s48, à la place d'un compte | le compte visé, `role: user` + son rôle | **Oui** : surcharge du domaine chargée par `customSession`, règle pure |

Un seul écart connu à « exactement les droits du compte » pendant s48 :
`canEditSuperAdminOnlySettingsService` (`association-settings-service.ts:156-163`) ouvre les réglages
`editableBy: 'super_admin'` quand `acting.impersonator` est posé.

### Espace membre

Toutes les lectures « mes … » partent de `authUser.id` → fiches accessibles du compte. Exemple :
`getMyLandsService` (`src/services/member-space-service.ts:107-128`) rend `undefined` si
`getMyAccessibleProfiles` ne trouve aucune fiche (l. 121-122). Le tableau de bord
(`src/app/[locale]/(app)/dashboard/page.tsx:3-14`) agrège ces DAL (terrains, factures, eau, documents,
signalements, annonces, copie de données). **Un « membre » sans personne derrière voit un espace vide**,
ce qui ne reproduit pas un problème de membre (qui dépend presque toujours de ses fiches).

`canOpenSessionOn` (`src/lib/better-auth/association-membership.ts:79-95`) : SuperAdmin partout (l. 84) ;
session imitée acceptée dès l'appartenance (l. 90) ; un `member` sans fiche passe aussi (l. 94, « ou
n'en a aucune »).

### Attribution des écritures (s48)

- `getActingContext` (`auth-service.ts:91-107`) rend `{user, impersonator?}` depuis
  `session.impersonatedBy`.
- `effectiveAuthor` (`src/services/types/domain/impersonation-types.ts:27-43`) : auteur = SuperAdmin,
  `on_behalf_of_*` = compte visé. Colonnes `on_behalf_of_user_id/name` sur `member_role_event`,
  `incident_report_event`, `member_note`, `campaign` (modèles l. 58/100/65/109).
- Écrivains branchés : `member-role-service.ts:281`, `incident-report-service.ts:420`,
  `member-note-service.ts:88` (s24, dépendance de s41), `campaign-service.ts:658`,
  `member-invitation-campaign-service.ts:122`, `member-profile-support.ts:110`,
  `organization-service.ts:952`.
- **Dette déclarée (ADR 041 §5)**, toujours présente : `updated_by` / `authorId` reçoivent le compte vu —
  `home-page-service.ts:111`, `site-alert-service.ts:99`, `site-navigation-service.ts:334`,
  `post-service.ts:127-128` ; idem `data_export.requested_by_user_id` (`data-export-service.ts:339`).

### Export et complétude

- s38 inventorie les tables sous RLS forcée depuis le catalogue (ADR 084) ; `impersonation_event`
  n'est **pas** dans `EXPORT_EXCLUDED_TABLES` (`src/services/rules/data-export-inventory-rules.ts:45-78`) :
  elle est **exportée** (plan s38 l. 76, ADR 084 l. 46).
- s40 la classe `attached` par `target_user_id` (`member-data-copy-scope-rules.ts:134-137`).
- Toute nouvelle table scopée doit : RLS forcée + classement `docs/architecture.md` +
  `rls-inventory.test.ts` (l. 146) ; export ou exclusion motivée (ADR 087 l. 70) ; classement
  `MEMBER_COPY_TABLE_SCOPES` (ADR 088 l. 90-92, « s41 devra classer sa trace »).

## Couverture des critères de s41 par s48

| #   | Critère s41                                   | Couvert par s48 ?   | Preuve / écart                                                                                                                                                                                                                              |
| --- | --------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Choisir association + **rôle**, droits exacts | **Partiel**         | On choisit un **compte**, donc un rôle porté par une personne réelle (`checkTarget` l. 59-72). Impossible pour un rôle sans titulaire. Écart : réglages SuperAdmin ouverts pendant l'imitation (`association-settings-service.ts:156-163`). |
| 2   | Bannière permanente + sortie partout          | **Oui**             | `base-layout.tsx:86-88`, `impersonation-dal.ts` ; sortie `stopImpersonationService`. Affiche déjà le rôle.                                                                                                                                  |
| 3   | Matrice s37 de l'association                  | **Oui**             | Compte vu = `user` ; `customSession` → `withActionOverrides` ; `canPerformAction` l. 35-46.                                                                                                                                                 |
| 4   | Trace SuperAdmin, association, **rôle**, date | **Partiel**         | `impersonation_event` trace SuperAdmin, compte visé, association, date ; **pas le rôle** (déductible seulement du rôle courant, qui peut avoir changé depuis).                                                                              |
| 5   | Export s38 / exclusion motivée                | **Oui**             | `impersonation_event` exportée (absente de `EXPORT_EXCLUDED_TABLES`), classée en s40.                                                                                                                                                       |
| 6   | Aucun rôle d'association ne déclenche         | **Oui**             | `canImpersonateAccount` ; routes HTTP fermées (404) ; tests s48.                                                                                                                                                                            |
| 7   | Écritures attribuées au SuperAdmin            | **Oui, avec dette** | `effectiveAuthor` sur 7 écrivains dont `member_note` (s24) ; dette `updated_by`/`authorId`/`requested_by` (ADR 041 §5).                                                                                                                     |

Réponse directe : **aujourd'hui, un SuperAdmin ne peut pas voir le site « en tant que rôle X de
l'association Y » sans passer par un vrai compte titulaire de ce rôle**, donc sans ouvrir une session
au nom d'une personne réelle (avec ses données personnelles affichées). Pour un rôle porté par au
moins un compte, s48 donne exactement les droits de ce rôle, matrice comprise.

## Anchor points

Selon l'option retenue (voir « Open questions ») :

- **Option B (étendre s48)** : `impersonation-event-model.ts` (colonne `target_role` nullable copiée
  à l'ouverture, `pnpm db:generate`) ; `insertImpersonationEventDao` ; `openImpersonationService`
  (`impersonation-service.ts:153-165`, le rôle est connu par `target.organizations`) ; éventuellement
  `canEditSuperAdminOnlySettingsService` si « droits exacts » doit l'emporter.
- **Option C (simulation sans personne)** — seams vérifiés :
  - état de simulation : nouvelle colonne de `session` (`auth-model.ts:42-56`, aujourd'hui aucune
    `additionalFields` dans `auth.ts`) ou cookie signé ;
  - substitution du compte : `getAuthUser` (`auth-service.ts:27-40`) ou `customSession`
    (`auth.ts:317-324`) rendrait un compte simulé `{...superAdmin, role: 'user', organizations:
[{organizationId, role: simulé}], actionOverrides}` ; c'est le seul point qui neutralise à la fois
    `canPerformAction` l. 28, `canManageAssociation` l. 27, CASL l. 54, `isUserAdmin`,
    `postLoginPathOf` l. 61 et les 28 tests directs de `super_admin` ;
  - `getActingContext` devrait exposer un « simulateur » pour `effectiveAuthor` ;
  - bannière : `impersonation-dal.ts` / `ImpersonationBarSlot` réutilisables ;
  - nouvelle table de trace (ou `impersonation_event` étendue : `kind 'simulated'`, `target_user_id`
    nul, `role`) + RLS + inventaire + export + classement s40.

## Verified APIs / functions

- `openImpersonationService(input: OpenImpersonationInput): Promise<OpenImpersonationResult>` —
  `src/services/impersonation-service.ts:122`.
- `stopImpersonationService(): Promise<StopImpersonationResult>` — l. 178.
- `getActingContext(): Promise<ActingContext | undefined>` — `auth-service.ts:91` ;
  `ActingContext = {user: User; impersonator?: Impersonator}` — `impersonation-types.ts:10`.
- `effectiveAuthor(viewer, impersonator?): TraceAuthor` — `impersonation-types.ts:27`.
- `canPerformAction(user, organizationId, actionId): boolean` — `action-registry-authorization.ts:22`.
- `withActionOverrides(user, headers)` — `session-action-overrides.ts:17`.
- `getTenantActionOverridesService(organizationId): Promise<TenantActionOverrides>` —
  `action-permission-service.ts:55`.
- `canOpenSessionOn(user, organization, {impersonated?})` — `association-membership.ts:79`.
- `canImpersonateAccount(user): boolean` — `authorization/impersonation-authorization.ts`.
- `getImpersonationBarDal(): Promise<ImpersonationBarDTO | null>` — `impersonation-dal.ts:18`.
- `getCurrentUserDal()` — `'use cache: private'`, `cacheLife('minutes')`, `src/app/dal/user-dal.ts:144-163`.
- `EXPORT_EXCLUDED_TABLES` — `data-export-inventory-rules.ts:45` ; `MEMBER_COPY_TABLE_SCOPES` —
  `member-data-copy-scope-rules.ts`.
- `countCapableMembersDao(organizationId, roles)` — `organization-repository.ts` (~l. 565-580 : rôles
  capables, comptes SuperAdmin exclus) ; `getOrganizationBoardEmailsDao` — l. 609-619, utilisé par
  `water-reading-import-service.ts:197`.

## Traps & constraints

1. **Compte synthétique (variante de B) = faux membre de l'association.** Un compte « Simulation
   Bureau » portant une ligne `member` :
   - compterait comme compte capable (`countCapableMembersDao`, il n'est pas `super_admin`) et
     fausserait la règle « au moins un compte capable » (ADR 039 D3) ;
   - recevrait les emails destinés au bureau (`getOrganizationBoardEmailsDao`,
     `water-reading-import-service.ts:197`) et consommerait le budget Brevo (300/jour) ;
   - exigerait une adresse (`user.email` NOT NULL UNIQUE, `auth-model.ts:26`) ;
   - **ne peut pas être `owner`** : une seule Présidence (règle s14, `member-role-rules.ts:29-31`,
     arbitrage du 23/10) — le rôle le plus souvent concerné par un blocage n'est pas simulable ainsi ;
   - apparaîtrait dans les listes de membres, l'export (s38) et les décomptes.
2. **Option C : le compte simulé garde l'id du SuperAdmin.** L'attribution (critère 7) est alors
   automatique pour tout écrivain qui lit `authUser.id`, mais toute écriture « de membre » (annonce,
   question, signalement, demande de copie) créerait des lignes **possédées par le compte SuperAdmin**
   dans l'association. Il faudrait soit bloquer les écritures en simulation (contredit la note « une
   écriture reste possible »), soit les accepter comme pollution tracée.
3. **Option C : l'espace membre est vide** (`member-space-service.ts:121-122`) : un problème de membre
   ne se reproduit pas sans ses fiches. La simulation n'apporte qu'une valeur pour les rôles `board`
   (et `owner`), dont les écrans du bureau ne dépendent pas d'une fiche.
4. **Option C : `getAuthUser` est la vérité de 65 appels `canPerformAction` (39 fichiers)** et de
   `canOpenSessionOn` : substituer le compte à ce niveau est puissant mais transverse ; un oubli
   (chemin qui relit `session.user.role` ou `getSessionAuth()` directement, comme
   `impersonation-dal.ts`) donnerait les pleins pouvoirs SuperAdmin en pleine simulation — faux positif
   silencieux dans un outil de débogage. Les tests de `auth-service` comparent le compte rendu avec
   `toEqual` (ADR 080, rejet de l'option « chargement dans `getAuthUser` ») : ils seraient à modifier.
5. **Caches par utilisateur.** Aucun `cacheTag` indexé par utilisateur n'existe (tous par
   `organizationId`, `src/app/dal/*`). Le seul cache privé est `getCurrentUserDal`
   (`'use cache: private'`, stale 5 min) : le chrome (menu, rôle affiché) peut montrer l'identité
   précédente après bascule. s48 l'a contourné par navigation pleine (`window.location.assign`, plan
   D10) ; C devrait faire de même. Si l'état vit dans un cookie distinct de la session, vérifier que la
   clé du cache privé le couvre (non vérifié dans la doc Next installée).
6. **Domaine et cookie.** Cookie propre à l'hôte (ADR 022) ; s48 exige d'être sur le domaine de
   l'association (`wrong_domain`). Une simulation C devrait aussi charger la surcharge du domaine :
   `withActionOverrides` ne lit que l'association **du domaine** — simuler l'association B depuis
   l'hôte de A donnerait la surcharge de A, donc un refus (`action-registry-authorization.ts:35-38`).
7. **RLS.** ADR 002 (l. 19, 43) et ADR 014 (l. 84) réservent `withRlsBypass()` à « la simulation de
   rôle s41 ». Aucune des options ci-dessous n'en a besoin : tout passe par `withTenant` du domaine,
   comme s48 (« aucun nouveau `withRlsBypass` », revue s48). Si s41 est retirée ou fusionnée, ces deux
   ADR citent une story qui n'existera pas : prévoir une ADR qui le note (immuables).
8. **Données personnelles.** s48 affiche toutes les données du compte visé (factures, documents
   nominatifs). C'est la raison d'être de s41 (« sans demander ses accès ») mais aussi la limite de s48
   pour le débogage : la trace `opened` + `reason` (`impersonation-event-model.ts:51`) est le garde-fou
   actuel.
9. **Dette d'attribution partagée.** Quelle que soit l'option, le critère 7 de s41 hérite de la dette
   ADR 041 §5 (`updated_by` de l'accueil, du bandeau, de la navigation, `authorId` des actualités,
   `requested_by_user_id` de l'export). Si la revue lit le critère 7 strictement, B et C doivent la
   solder ; en A, le critère tombe avec la story.
10. **Tests à garder verts** : `rls-inventory.test.ts`, `data-export-completeness.test.ts`,
    `member-data-copy-scope-sources.test.ts`, `auth.test.ts`, `auth-service-acting-context.test.ts`,
    `impersonation-*.test.ts`, `action-registry-authorization.test.ts`. e2e en CI seulement.

## Open questions

### Arbitrage produit (à trancher par l'utilisatrice avant le plan)

**Q1 — Sort de s41.** Trois options :

- **A — Retirer s41, couverte par s48.** Coût : documentation seulement (stories.md, ADR notant que
  ADR 002/014 ne réservent plus `withRlsBypass` à s41, ligne PRD l. 102). **Non couverts** : rôle sans
  titulaire (critère 1), rôle dans la trace (critère 4), simulation sans exposer les données d'une
  personne. Le besoin « reproduire un problème signalé par le bureau » est couvert en se mettant à la
  place du membre du bureau qui l'a signalé.
- **B — Fusion légère dans s48.** Copier le rôle dans `impersonation_event` (colonne `target_role`,
  critère 4) ; laisser le choix « par rôle » se faire en choisissant un titulaire ; optionnellement
  aligner `canEditSuperAdminOnlySettingsService` sur « droits exacts ». Complexité 1 (une migration
  générée, le service, l'export suit seul). Variante « compte synthétique par rôle » : **déconseillée**
  (piège 1 : décompte des capables, emails du bureau, Présidence unique, pollution des listes et de
  l'export). **Non couverts** : rôle sans titulaire ; données de la personne visibles.
- **C — Simulation de rôle distincte.** Compte simulé construit dans `getAuthUser`/`customSession` à
  partir d'un état de session, bannière et trace propres. Complexité réelle **3-4** (supérieure au 2
  estimé) : colonne de session Better Auth, substitution du compte et ses tests, bannière, table de
  trace + RLS + export + s40, attribution, navigation pleine, e2e. **Couvre** les 7 critères pour
  `board`/`owner` ; pour `member`, l'espace est vide (piège 3) et les écritures de membre créent des
  lignes au nom du SuperAdmin (piège 2).

**Recommandation (à valider, c'est un arbitrage)** : **A**, ou **B** si la trace du rôle importe. s48
répond déjà au besoin de support avec la matrice réelle, la bannière, la trace exportée et
l'attribution ; C coûte deux fois l'estimation pour un gain limité aux rôles sans titulaire, et la
règle « pleins pouvoirs par la connexion à la place » (mémoire du 28/10) a déjà fait de s48 le chemin
unique voulu.

**Q2 — Si A ou B** : la ligne PRD « Simulation de rôle SuperAdmin » (`docs/prd.md:102`) est-elle
déclarée couverte par s48, et ADR 002/014 complétées par une nouvelle ADR ?

**Q3 — Si B ou C** : le critère 7 exige-t-il de solder la dette `updated_by`/`authorId`/`requested_by`
de l'ADR 041 §5 ?

**Q4 — Si C** : en simulation `member`, les écritures de l'espace membre sont-elles bloquées ou
acceptées (lignes au nom du SuperAdmin) ?

### Techniques (au plan, seulement si B ou C)

- Q5 — B : `target_role` copié depuis `target.organizations` à l'ouverture, nullable pour l'historique.
- Q6 — C : état de simulation en colonne `session` (Better Auth `additionalFields`, migration de la
  table `session`) ou en cookie signé ; la colonne meurt avec la session, le cookie demande de vérifier
  la clé du cache privé.
- Q7 — C : une table de trace dédiée, ou `impersonation_event` étendue (`kind 'simulated'`,
  `target_user_id` nul, `role`) ; dans les deux cas classement RLS, export et `MEMBER_COPY_TABLE_SCOPES`
  (une trace sans compte visé serait « hors copie » avec motif).

## Arbitrages rendus (14/12/2026, utilisatrice)

- **Q1 → B, fusion légère dans s48.**
  - La trace `impersonation_event` porte le rôle du compte visé.
  - Pendant une session à la place d'un compte, le SuperAdmin a **exactement** les droits du rôle vu, sans ses réglages réservés (`canEditSuperAdminOnlySettingsService`).
  - Le choix « par rôle » se fait en choisissant un titulaire.
  - La variante « compte synthétique par rôle » est écartée.
  - Simuler un rôle sans titulaire reste hors périmètre, et c'est assumé.
- **Q2 (déduite de B).** La ligne PRD « Simulation de rôle SuperAdmin » est couverte par s48 complétée.
  - Une nouvelle ADR consigne la fusion.
  - Elle note aussi que les ADR 002 et 014 ne réservent plus `withRlsBypass` à s41 : aucun nouvel usage.
- **Q3 → oui.** La dette d'attribution de l'ADR 041 §5 est soldée dans s41 :
  - `updated_by` de l'accueil, du bandeau et de la navigation ;
  - `authorId` des actualités ;
  - `requested_by_user_id` de l'export.

  Elles suivent le patron `effectiveAuthor` de s48. Le critère 7 devient vrai pour toutes les écritures.

- **Q4, Q6, Q7** : sans objet (option C écartée).
