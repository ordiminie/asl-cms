# Research — Story s37a-droits-par-role-sans-ecran

> **Scindée le 3 décembre 2026.** Cette recherche a été menée pour s37, avant sa scission en
> **s37a-droits-par-role-sans-ecran** (décision configurable, sans écran) et
> **s37b-ecran-droits-par-role** (écran de la matrice). Elle reste le contexte de code partagé des deux
> stories ; `docs/research/s37b-ecran-droits-par-role.md` y renvoie. Les critères ci-dessous sont ceux
> de s37 avant scission (numérotation d'origine) ; leur répartition est dans `docs/stories.md`
> (s37a : 2 côté serveur et masquage d'interface, 3, 4, 5, 6 et isolation du stockage ; s37b : 1, 2
> de bout en bout, 7 vu par l'écran, 8).

## Target story

**En tant que** présidente **je veux** régler ce que chaque rôle peut faire depuis le back-office
**afin de** réserver ou d'ouvrir une action sans dépendre du prestataire. Complexité 4 avant scission
(s37a : 4, s37b : 3). Dépendance déclarée : s03b seule (couplage lâche voulu : la matrice lit le
registre d'actions, pas les stories).

### Acceptance criteria de s37 avant scission (docs/stories.md, aujourd'hui `## Story s37a-…` et `## Story s37b-…`)

1. Une page de back-office présente la matrice rôle × action et permet d'accorder ou de retirer un droit.
2. Retirer un droit à un rôle bloque **immédiatement** l'action pour ses titulaires, en interface
   **et** côté serveur (test sur l'appel serveur direct, pas seulement sur le bouton masqué).
3. Toute action déclarée au registre apparaît dans la matrice avec, par défaut, exactement les rôles
   qui l'exécutaient avant : la suite de tests d'autorisation des stories précédentes passe **sans
   modification** une fois la matrice branchée.
4. Une story ultérieure qui déclare une action la voit apparaître sans modification du code de la
   matrice (vérifié en enregistrant une action de test).
5. Les actions d'un module désactivé, ou non encore livré, n'apparaissent pas et ne laissent pas de
   ligne orpheline.
6. Un module de test déclarant une action réservée à la présidente la voit apparaître, réservée par
   défaut, refusée aux autres rôles.
7. La configuration est propre à chaque association, sans fuite d'un tenant à l'autre.
8. La présidente ne peut jamais perdre le droit de modifier la matrice elle-même (anti-blocage).

### Notes de la story à retenir

- CASL est dans le boilerplate : « rendre ses règles paramétrables par tenant, ne pas remplacer la
  brique ». (Voir plus bas : aujourd'hui, **le registre ne passe pas par CASL** — ADR 018.)
- Le vrai piège est la régression silencieuse (critère 3) : les tests existants font foi.
- Piège s44 : un écran peut lire sous une action et écrire sous une autre — à corriger et à chercher
  ailleurs avant de rendre la matrice éditable (recensement complet ci-dessous).
- Le verrou anti-blocage est le pendant de celui de s14 (« dernier compte capable d'attribuer les
  rôles »), stories.md l.1635.
- Aval : s38 exporte « la matrice de permissions » (configuration) ; s41 simule un rôle « en
  respectant la matrice configurée » ; s33 (vote) vérifiera ses propres actions réservées.

---

## Current state of the code

Vérifié le 3 décembre 2026 sur `main` (`73fd81a3`, s18 mergée). Aucun design, plan ni revue s37
n'existait alors (`docs/designs`, `docs/plans`, `docs/reviews` : rien).

### 1. Le registre d'actions (s03b, ADR 018)

**Emplacement** : `src/services/types/domain/action-registry-types.ts` — module de code
**isomorphe**, sans table, sans écran, sans libellé.

**Forme exacte** :

```ts
export type ActionDefinition = {id: string; defaultRoles: readonly OrganizationRole[]}
export type ActionRegistry = readonly ActionDefinition[]
export const isActionAllowedForRole = (registry: ActionRegistry, actionId: string, role: OrganizationRole): boolean
export const ActionIdConst = { ... } as const   // 24 identifiants
export const ACTION_REGISTRY: ActionRegistry = [ ... ]  // 24 entrées
```

- Pas de champ `module`, pas de `labelKey`, pas de description : la matrice n'a aujourd'hui **aucun
  libellé humain** à afficher ni de rattachement à un module.
- `isActionAllowedForRole` est **paramétrée par le registre** (patron de `resolveSettings` /
  `ASSOCIATION_SETTINGS_REGISTRY`, ADR 016) : un test lui passe un registre ad hoc. C'est le levier
  naturel des critères 4 et 6.
- Défaut fermé : un `actionId` absent du registre est refusé.

**Les 24 actions déclarées (identifiant → rôles par défaut → story)** :

| Constante                     | Identifiant                   | Rôles par défaut         | Story |
| ----------------------------- | ----------------------------- | ------------------------ | ----- |
| `ASSOCIATION_IDENTITY_UPDATE` | `association.identity.update` | owner, board             | s01b  |
| `ASSOCIATION_SETTINGS_UPDATE` | `association.settings.update` | owner, board             | s02   |
| `PAGE_MANAGE`                 | `page.manage`                 | owner, board             | s04   |
| `SITE_NAVIGATION_MANAGE`      | `site.navigation.manage`      | owner, board             | s04b  |
| `NEWS_MANAGE`                 | `news.manage`                 | owner, board             | s05   |
| `BOARD_MEMBER_MANAGE`         | `board.member.manage`         | owner, board             | s06   |
| `SITE_ALERT_MANAGE`           | `site.alert.manage`           | owner, board             | s07   |
| `CONTACT_MESSAGE_READ`        | `contact.message.read`        | owner, board             | s08   |
| `WATER_ANALYSIS_MANAGE`       | `water.analysis.manage`       | owner, board             | s09   |
| `REPORT_MANAGE`               | `report.manage`               | owner, board             | s10   |
| `MEMBER_PROFILE_MANAGE`       | `member.profile.manage`       | owner, board             | s12   |
| `HOME_PAGE_MANAGE`            | `site.home.manage`            | owner, board             | s44   |
| `MEMBER_ROLE_ASSIGN`          | `member.role.assign`          | owner, board             | s14   |
| `MEMBER_NOTE_MANAGE`          | `member.note.manage`          | owner, board             | s24   |
| `CAMPAIGN_MANAGE`             | `campaign.manage`             | owner, board             | s25   |
| `QUESTION_MANAGE`             | `question.manage`             | owner, board             | s23   |
| `INVOICE_MANAGE`              | `member.invoice.manage`       | owner, board             | s19   |
| `CAMPAIGN_GROUP_MANAGE`       | `campaign.group.manage`       | owner, board             | s27   |
| `SHARED_DOCUMENT_MANAGE`      | `shared.document.manage`      | owner, board             | s31   |
| `SHARED_DOCUMENT_READ`        | `shared.document.read`        | owner, board, **member** | s31   |
| `MEMBER_DOCUMENT_MANAGE`      | `member.document.manage`      | owner, board             | s32   |
| `DOCUMENT_TEMPLATE_MANAGE`    | `document.template.manage`    | owner, board             | s36   |
| `MEMBER_CONTACT_IMPORT`       | `member.contact.import`       | **owner seul**           | s56   |
| `WATER_READING_IMPORT`        | `water.reading.import`        | owner, board             | s17   |

Aucune action n'appartient à un module activable (vote, voirie, annonces ne sont pas livrés). Aucune
action n'existe encore pour « modifier la matrice » elle-même.

**Hors registre (contrôles volontairement à part, ne relèvent pas de la matrice)** : import initial
des membres (`canImportMembers`, SuperAdmin seul, `member-import-authorization.ts`), connexion à la
place (s48, SuperAdmin), réglages réservés au SuperAdmin (`isSuperAdminOnlySetting`, s52), gestion de
l'abonnement Stripe (`subscription-service.ts:333`, owner/board en dur, facturation plateforme).

### 2. Consommation à l'autorisation

**Point d'accroche unique** : `canPerformAction` —
`src/services/authorization/action-registry-authorization.ts:18`

```ts
export const canPerformAction = (user: User | undefined, organizationId: string, actionId: string): boolean
// !user → false ; user.role === 'super_admin' → true ;
// sinon membership = user.organizations.find(org.organizationId === organizationId) ;
// isActionAllowedForRole(ACTION_REGISTRY, actionId, membership.role)
```

⚠️ **Synchrone**, sans accès base, lit `ACTION_REGISTRY` de production en dur, et tire le rôle de
`user.organizations` (déjà chargé avec l'utilisateur).

**Appels** : **49 appels à `canPerformAction(` dans 33 fichiers** hors tests (services +
wrappers d'autorisation). Fichiers : `association-identity-service`, `association-settings-service`,
`association-category-service` (via `MANAGE_ACTION_OF_DOMAIN`, l.53), `board-member-service`,
`campaign-service`, `campaign-letter-service`, `contact-message-service`, `document-template-service`,
`email-sending-service`, `home-page-service`, `incident-report-service`, `member-document-service`,
`member-invitation-campaign-service`, `member-invoice-service`, `member-note-service`,
`member-profile-service`, `member-profile-support`, `member-question-service`, `news-service`,
`page-service`, `parcel-ownership-service`, `pennylane-sync-service`, `shared-document-service` (l.70,
`actionId` variable : lecture membre ou gestion), `site-alert-service`, `site-navigation-service`,
`unpaid-reminder-service`, `unsubscribe-service`, `water-analysis-service`, et les wrappers
`authorization/member-contact-import-authorization.ts` (async, appelle `getAuthUser`),
`water-reading-import-authorization.ts` (async), `member-account-authorization.ts`,
`recipient-group-authorization.ts`, `member-role-authorization.ts` (sync).

Patron constant côté service : `getAuthUser()` → `canPerformAction(...)` → `throw new
AuthorizationError(...)` ; les Server Actions appellent `requireActionAuth()` **sans rôle** puis la
façade, et traduisent `AuthorizationError` en message (`page-accueil/actions.ts`). Le contrôle de
rôle vit exclusivement dans le service.

**Contrôles encore écrits à la main, hors registre** (le doublon que s03b voulait supprimer, resté
pour les lectures d'interface) — `canManageAssociation(user, orgId)`
(`src/services/authorization/association-authorization.ts:22`, owner/board en dur, SuperAdmin) :

| Appelant                                                                      | Rôle                                                                                                                            |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `canManageAssociationIdentityService` (`association-identity-service.ts:216`) | via `canManageCurrentAssociationIdentityDal` : **garde de tout le layout `(bureau)`** et des pages `identite` **et** `reglages` |
| `canManagePagesService` (`page-service.ts:421`)                               | garde de l'écran Pages (`canManageCurrentPagesDal`)                                                                             |
| `canManageNewsService` (`news-service.ts:471`)                                | garde de l'écran Actualités                                                                                                     |
| `canManageBoardMembersService` (`board-member-service.ts:370`)                | garde de l'écran Le bureau                                                                                                      |
| `postLoginPathOf` (`association-authorization.ts:57`)                         | page d'arrivée après connexion (`/bureau/pages` pour owner/board)                                                               |

Conséquence directe pour le critère 2 (« en interface ») : retirer `page.manage`, `news.manage`,
`board.member.manage` ou `association.identity.update` à un rôle **n'efface pas l'écran** —
la garde dit oui, puis la lecture du service lève `AuthorizationError`. Et retirer
`association.identity.update` au Bureau ne lui ferme pas le back-office (garde du layout en dur), ni
n'en ouvre l'accès à un rôle `member` à qui on accorderait une action.

Les autres gardes d'écran (`canManageCurrent*Dal`) passent par des services qui appellent
`canPerformAction` (home-page l.165, site-navigation l.383, campaign l.1036, etc.) : elles suivront la
matrice si `canPerformAction` la suit.

**Barre latérale** : `src/components/features/association/bureau-sidebar.tsx:30` — `NAV_GROUPS`
**statique**, composant client, aucune entrée filtrée par action. Une entrée retirée reste visible et
mène à `BureauAccessDenied`.

### 3. Rôles

- Rôles d'association : `organizationRoleEnum = pgEnum('organization_role', ['board','member','owner'])`
  (`src/db/models/auth-model.ts:201`), colonne `member.role` (l.220), table `member` **exemptée de
  RLS** (ADR 014). Type `OrganizationRole` (`organization-types.ts:26`).
- Constantes : `UserOrganizationRoleConst = {OWNER:'owner', ADMIN:'board', MEMBER:'member'}`
  (`auth-types.ts:49`, la clé `ADMIN` porte `board`) ; `OrganizationRoleConst = {admin:'board',
member, owner}` (`organization-types.ts:32`) ; `MemberAccountRoleConst = {MEMBER, BOARD, OWNER}`
  (`member-account-types.ts:9`).
- Rôle global : `roleEnum = pgEnum('role_type', ['user','super_admin'])` (`auth-model.ts:20`),
  `RoleConst.SUPER_ADMIN`. SuperAdmin passe **toujours** dans `canPerformAction` (avant tout rôle).
- Correspondance : Membre = `member`, Bureau = `board`, Président(e) = `owner`, SuperAdmin =
  `user.role = 'super_admin'`.
- **Résolution du rôle à la requête** : `getAuthUser` (`src/services/authentication/auth-service.ts:27`,
  React `cache()`) → `auth.api.getSession` → `customSession` (`src/lib/better-auth/auth.ts:316`) qui
  relit **à chaque appel** l'utilisateur et ses appartenances via `getUserByIdDao` → contrôle
  d'ouverture de session sur l'association du domaine (ADR 034/038). Le rôle n'est donc jamais
  périmé d'une requête à l'autre.
- Présidence unique : garantie **par la règle applicative seulement** (`decideRoleChange`,
  `src/services/rules/member-role-rules.ts:44` ; aucune contrainte d'unicité en base sur
  `member.role = 'owner'`). Le SuperAdmin peut porter une ligne `owner` d'amorçage mais n'agit
  jamais « comme présidente » (`actsAsPresident`, l.35). Une association peut donc, en théorie,
  n'avoir aucune présidente active (départ, seed).
- « Compte capable d'attribuer les rôles » (verrou de s14, D3) : `isCapable = role !== 'member'`
  (`member-role-rules.ts:40`) — **défini par le rôle, en dur**. ADR 039 l.78 : « s37 réglera
  l'action `member.role.assign` ; ce jour-là, “compte capable” se redéfinit par l'action, pas par le
  rôle. »

### 4. CASL

`src/services/authorization/casl-abilities.ts` (`buildOrganizationalAbilities`, switch sur
owner/board/member, sujets `Organization`, `User`, `Subscription`, `File`) et
`authorization-service.ts` (`defineAbilitiesFor`:42, `userCan`:73, `userCannot`:86,
`userCanOnResource`:99). **CASL n'a aucun lien avec le registre** : aucun import croisé, sujets et
actions CASL (`create/read/update/delete/manage` × `User/Organization/...`) sans rapport avec les 24
identifiants. ADR 018 a **rejeté** « CASL directement, sans registre séparé ». La note de la story
(« rendre ses règles paramétrables par tenant ») se heurte à cet état : c'est `canPerformAction` qui
tranche, pas CASL. Voir Open questions.

### 5. Modules par tenant (ADR 010)

- `organizationModuleEnum = pgEnum('organization_module', ['vote','voirie','annonces'])`
  (`auth-model.ts:152`) ; colonne `organization.enabled_modules` (tableau d'énuméré, défaut `{}`,
  l.186). `ORGANIZATION_MODULES` (`organization-types.ts:95`).
- `isModuleEnabled(enabledModules, moduleKey)` (`src/lib/helper/tenant-helper.ts:36`, pure : clé
  inconnue = inactive).
- `requireEnabledModuleDal(moduleKey)` (`src/app/dal/tenant-dal.ts:131`, `notFound()` sinon) ; seul
  appelant : `src/app/[locale]/(public)/modules/[module]/page.tsx`.
- `TenantDTO.enabledModules` disponible via `requireCurrentTenantDal()` (`'use cache'` + tag
  `TENANT_CACHE_TAG`, invalidé par le provisioning et `updateOrganizationModulesService`,
  `organization-service.ts:736`, écran SuperAdmin `organization-modules-card.tsx`).
- « Module non encore livré » = aucune action déclarée ; « module désactivé » = clé absente de
  `enabledModules`. Le registre n'a pas encore de quoi rattacher une action à un module.

### 6. Persistance par tenant

- Précédent direct : `organization_setting` (`src/db/models/organization-setting-model.ts`) — PK
  composite `(organization_id, key)`, `value`, `updated_at`, `updated_by` (FK `user`, `set null`),
  RLS forcée ; registre en code, **absence de ligne = défaut du registre** (ADR 016). Repository
  `src/db/repositories/organization-setting-repository.ts` (`getOrganizationSettingsDao`:14,
  `upsertOrganizationSettingsDao`:22, `deleteOrganizationSettingsDao`:40,
  `saveOrganizationSettingsTxnDao`:68). Service `association-settings-service.ts` : lecture sans
  contrôle (l.48), écriture `safeParse` → `canPerformAction` → validation registre → `withTenant`.
- Scope : `getDb()` (`src/db/tenant-scope.ts:122`), `withTenant(orgId, cb)` (l.128),
  `withRlsBypass` (l.146, seule porte dérobée applicative).
- Nouvelle table tenant (patron le plus récent, s17) : modèle `src/db/models/water-reading-model.ts`
  - migration générée + migration **custom** `drizzle/migrations/0089_water_reading_rls.sql`
    (`ENABLE` + `FORCE ROW LEVEL SECURITY` + policy `tenant_isolation` sur
    `organization_id = NULLIF(current_setting('app.organization_id', true), '')::uuid OR
current_setting('app.bypass_rls', true) = 'on'`), test de forme hors du glob de schéma
    (`src/db/water-reading-model.test.ts`), enregistrement du module dans `src/db/models/db.ts`.
- Garde d'inventaire : `src/db/rls-inventory.test.ts` exige que chaque `pgTable` soit classée dans
  `docs/architecture.md` (« Classement RLS des 60 tables du schéma ») et que le décompte des tables
  forcées corresponde aux migrations. Une table s37 = 61 tables, liste et décompte à mettre à jour.
- Isolation e2e : `e2e/tenant-isolation.spec.ts` et le bloc RLS de
  `e2e/water-readings-import.spec.ts:340-410` (scope A écrit, scope B ne lit rien, hors scope rien,
  écriture pour un autre tenant refusée) ; helpers `e2e/support/database.ts` (`tenantIdOf`:64,
  `inTenant`:75, `asMaintenance`:86).

### 7. Back-office

- Routes : `src/app/[locale]/(bureau)/bureau/<rubrique>/page.tsx` (+ `actions.ts`), 22 rubriques.
- Garde : layout `src/app/[locale]/(bureau)/layout.tsx` (`BureauShell` derrière `<Suspense>`,
  `canManageCurrentAssociationIdentityDal` → `BureauAccessDenied` ou `MemberSpaceAccessDenied`),
  **puis chaque page répète sa garde** (`canManageCurrent<X>Dal()`, une navigation client ne rejoue
  pas le layout) et rend `<BureauAccessDenied />`. `/bureau` est dans `AUTHENTICATED_SEGMENTS`
  (`src/proxy.ts`).
- Navigation : `NAV_GROUPS` dans `bureau-sidebar.tsx:30`, groupe `group` (« L'association ») où se
  rangent `identite` et `reglages` ; libellés `BureauIdentityPage.nav.*` dans `messages/fr.json`.
- Écrans comparables : `bureau/reglages` + `association-settings-form.tsx` (page **générée depuis un
  registre**, `Checkbox` pour les booléens, l.786) — le plus proche de « une action déclarée apparaît
  sans toucher l'écran » ; `organization-modules-card.tsx` (admin, liste de `Switch`).
- Design system (`docs/design-system.md`) : `checkbox`, `switch`, `table` existent dans
  `src/components/ui/`. Règles applicables : booléen enregistré = `checkbox` (pas de `switch` :
  « l'effet attend l'enregistrement », §2.2 l.634) ; `switch` « réservé aux réglages à effet
  immédiat, avec libellé d'état » (l.412) ; `table` : « **Une seule action par ligne** » (l.413) ;
  sous 640 px, **cartes empilées**, jamais de défilement horizontal (§3.5, l.690). Une matrice
  case-par-cellule n'est décrite nulle part : candidat « design system gap » à porter au design.

### 8. Cache et effet immédiat

- Toutes les gardes d'autorisation sont **par requête, non cachées** : `canManageCurrent*Dal` =
  React `cache()` seul ; `getAuthUser` relit l'utilisateur en base à chaque requête. Un retrait de
  droit lu par requête prend donc effet à la requête suivante sans invalidation.
- Si la configuration de la matrice est lue via un DAL `'use cache'` (comme les réglages,
  `association-settings-dal.ts:29`, tag `association-settings:<orgId>`), il faut un `updateTag`
  dans la Server Action d'écriture — **mais** les services lisent hors DAL : une lecture cachée
  côté présentation et une lecture directe côté service divergeraient. `getCurrentUserDal`
  (`user-dal.ts:144`, `'use cache: private'`, `cacheLife('minutes')`) n'est consommé que par la
  chrome cliente, pas par les gardes.

---

## Anchor points

- **Registre** : `src/services/types/domain/action-registry-types.ts` — étendre `ActionDefinition`
  (champ module facultatif, clé de libellé ?) sans changer la signature de `isActionAllowedForRole`
  (appelée par les tests existants). Ajouter l'action « modifier la matrice ».
- **Décision** : `canPerformAction` (`action-registry-authorization.ts:18`) — c'est là que la
  surcharge par tenant doit composer avec le défaut du registre (ADR 018 : « elle prime sur le
  registre de code pour les tenants qui l'ont configurée ; le registre reste la définition et le
  défaut »). Un seul point à changer pour les 49 appels.
- **Gardes d'interface à rebrancher sur le registre** : `canManageAssociation` et ses 5 appelants
  (tableau ci-dessus), le layout `(bureau)`, éventuellement `NAV_GROUPS`.
- **Persistance** : nouveau modèle tenant sur le gabarit `organization_setting` (lignes de
  surcharge seulement, absence = défaut), migration générée + migration custom RLS, inventaire
  `docs/architecture.md` + `rls-inventory.test.ts`.
- **Écran** : nouvelle rubrique `src/app/[locale]/(bureau)/bureau/<slug>/page.tsx` + `actions.ts`,
  entrée dans `NAV_GROUPS`, libellés `messages/fr.json`.
- **Filtre de modules** : `isModuleEnabled(tenant.enabledModules, def.module)` sur la liste affichée
  **et** sur la décision (une action d'un module inactif ne devrait pas être accordable).
- **Verrou de s14** : `isCapable` (`member-role-rules.ts:40`) à redéfinir par
  `member.role.assign` (ADR 039 l.78).
- **Cas de lecture croisée** (section suivante) : chacun est un point d'accroche à corriger.

## Verified APIs / functions

| Symbole                                                | Signature / valeur                                                                  | Emplacement                                             |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `ActionDefinition`                                     | `{id: string; defaultRoles: readonly OrganizationRole[]}`                           | `action-registry-types.ts:15`                           |
| `isActionAllowedForRole`                               | `(registry, actionId, role) => boolean`, défaut fermé                               | `action-registry-types.ts:25`                           |
| `ACTION_REGISTRY` / `ActionIdConst`                    | 24 entrées                                                                          | `action-registry-types.ts`                              |
| `canPerformAction`                                     | `(user: User \| undefined, organizationId: string, actionId: string) => boolean`    | `authorization/action-registry-authorization.ts:18`     |
| `canManageAssociation`                                 | `(user, organizationId) => boolean`, owner/board en dur                             | `authorization/association-authorization.ts:22`         |
| `postLoginPathOf`                                      | `(user, organizationId?) => '/admin' \| '/bureau/pages' \| '/dashboard'`            | `association-authorization.ts:57`                       |
| `getAuthUser`                                          | `cache(async () => User \| undefined)`                                              | `services/authentication/auth-service.ts:27`            |
| `requireActionAuth`                                    | `(options?) => Promise<User>`, session seule                                        | `app/dal/user-dal.ts:47`                                |
| `organizationRoleEnum`                                 | `['board','member','owner']`                                                        | `db/models/auth-model.ts:201`                           |
| `organizationModuleEnum` / `enabledModules`            | `['vote','voirie','annonces']` / `organization_module[]` défaut `{}`                | `auth-model.ts:152`, `:186`                             |
| `isModuleEnabled`                                      | `(enabledModules: readonly string[], moduleKey: string) => boolean`                 | `lib/helper/tenant-helper.ts:36`                        |
| `requireEnabledModuleDal`                              | `(moduleKey) => Promise<TenantDTO>`, `notFound()` sinon                             | `app/dal/tenant-dal.ts:131`                             |
| `requireCurrentTenantDal` / `TenantDTO`                | `enabledModules: OrganizationModule[]` inclus                                       | `tenant-dal.ts:18`, `:93`                               |
| `getDb` / `withTenant` / `withRlsBypass`               | client scopé / scope tenant / bypass                                                | `db/tenant-scope.ts:122/128/146`                        |
| `organizationSetting`                                  | PK `(organization_id,key)`, `value`, `updated_at`, `updated_by`                     | `db/models/organization-setting-model.ts`               |
| `getAssociationSettingsDal` / `associationSettingsTag` | `'use cache'` + `cacheTag('association-settings:'+id)`                              | `app/dal/association-settings-dal.ts:29`, `:17`         |
| `getPagesForBureauDal` → `getPagesForBureauService`    | `requirePageManager` → `PAGE_MANAGE`                                                | `app/dal/page-dal.ts:86`, `page-service.ts:353`, `:108` |
| `decideRoleChange` / `isCapable`                       | règle pure de s14 ; `isCapable = role !== 'member'`                                 | `services/rules/member-role-rules.ts:44`, `:40`         |
| `defineAbilitiesFor` / `userCan` / `userCanOnResource` | CASL, sans lien avec le registre                                                    | `authorization/authorization-service.ts:42/73/99`       |
| Mocks globaux des tests serveur                        | `@/db/models/db` → `{default: {}}`, `getAuthUser: vi.fn()`, `user-repository` mocké | `src/services/__tests__/setup-mocks.ts`                 |

## Traps & constraints

### A. Critère 3 et les tests existants — la contrainte la plus forte

- Les tests serveur (`vitest` projet `server`, `src/services/**`) chargent
  `src/services/__tests__/setup-mocks.ts` : la base est mockée en `{}` (`@/db/models/db` →
  `{default: {}}`), `getAuthUser` est un `vi.fn()` que chaque test alimente avec un `User` portant
  `organizations[].role`. **Toute lecture de base ajoutée dans `canPerformAction` (ou sous lui)
  plante dans chaque test qui ne mocke pas le nouveau repository** : `getDb()` rend `{}` et
  `.select` n'existe pas. 31 fichiers de test couvrent des services appelant
  `canPerformAction`/`canManageAssociation` (87 fichiers de test de services au total ; 55 mockent
  `withTenant` fichier par fichier, pas globalement). Le chemin par défaut doit donc fonctionner
  **sans accès base** dans ces tests, ou la surcharge doit arriver par un canal déjà mocké
  (l'utilisateur rendu par `getAuthUser`, ou un module mocké globalement — mais modifier
  `setup-mocks.ts` est-il « modifier les tests » ? voir Open questions).
- `canPerformAction` est **synchrone** et appelé tel quel (`if (!canPerformAction(...))`) dans
  49 sites. Le rendre asynchrone impose `await` partout : un oubli donne `!Promise` = `false` →
  **autorisation silencieusement accordée** (une promesse est truthy). Risque de sécurité majeur, à
  verrouiller (type de retour, lint `no-misused-promises`, test).
- `src/services/__tests__/document-template-service.test.ts:7` **mocke `canPerformAction`** en
  l'enveloppant de façon synchrone (`!denied.actions.includes(args[2]) && actual.canPerformAction(...args)`).
  Si la fonction devient asynchrone, ce double reste compatible seulement si les appelants
  `await` ; un changement de signature (arguments) le casse.
- Tests directs du registre : `src/services/types/domain/action-registry-types.test.ts` et
  `src/services/__tests__/action-registry-authorization.test.ts` (70 cas) appellent
  `isActionAllowedForRole(ACTION_REGISTRY, id, role)` et `canPerformAction(user, org, id)` : leurs
  signatures doivent survivre.
- e2e : chaque story a sa spec « membre refusé / bureau autorisé » (`association-settings`,
  `home-page`, `site-navigation`, `member-roles`, `member-annual-import`, `water-readings-import`…)
  sur la base seedée ; avec zéro ligne de surcharge, elles doivent rester vertes.

### B. Lectures croisées entre deux actions du registre (piège s44, recensement)

Recensement des écrans du bureau : garde d'écran sous une action, lecture non protégée sous une
autre, qui **lève** `AuthorizationError` dès qu'un rôle a l'une sans l'autre.

| Écran (fichier)                                                           | Garde de l'écran                                 | Lecture sous une autre action                                                                                                                                    |
| ------------------------------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bureau/page-accueil/page.tsx:52-62`                                      | `site.home.manage`                               | `getPagesForBureauDal` (l.61) → `page.manage` — **cas connu (s44)**                                                                                              |
| `bureau/navigation/page.tsx:57-70`                                        | `site.navigation.manage`                         | `getPagesForBureauDal` (l.69) → `page.manage` — **même défaut, non signalé jusqu'ici**                                                                           |
| `bureau/proprietaires/[id]/page.tsx:123-164`                              | `member.profile.manage`                          | `getMemberNotesForBureauDal` (l.139) → `listMemberNotesService` → `member.note.manage`, **lève** (déroulé par `use()` dans `member-notes-card.tsx:276`)          |
| `bureau/proprietaires/[id]/factures/nouvelle/page.tsx:62-83`              | `member.invoice.manage`                          | `getMemberProfileForBureauDal` (l.69) et `getMemberParcelsForBureauDal` (l.82) → `member.profile.manage`                                                         |
| `bureau/proprietaires/[id]/factures/[invoiceId]/page.tsx:70-98`           | `member.invoice.manage`                          | idem (l.78, l.97)                                                                                                                                                |
| `bureau/proprietaires/[id]/documents/nouveau/page.tsx:60-74`              | `member.document.manage`                         | `getMemberProfileForBureauDal` (l.67), `getMemberParcelsForBureauDal` (l.73) → `member.profile.manage`                                                           |
| `bureau/proprietaires/[id]/documents/generer/page.tsx:68-87`              | `document.template.manage`                       | `getMemberProfileForBureauDal` (l.75), `getMemberParcelsForBureauDal` (l.81) → `member.profile.manage` (la catégorie nominative, elle, est conditionnée l.84-87) |
| `bureau/reglages/page.tsx`                                                | `canManageAssociation` en dur (garde d'identité) | écrit sous `association.settings.update` ; garde et écriture ne suivent pas la même règle                                                                        |
| `bureau/identite`, `pages`, `actualites`, `le-bureau` + layout `(bureau)` | `canManageAssociation` en dur                    | lectures et écritures sous `association.identity.update`, `page.manage`, `news.manage`, `board.member.manage`                                                    |

Lectures croisées **déjà dégradées proprement** (patron à imiter) : sur la fiche, factures
(`getMemberInvoicesForBureauDal`, `member-invoice-dal.ts:38`) et documents nominatifs
(`member-document-dal.ts:45`) rendent `undefined` si le droit manque ; le refus de campagne
(`unsubscribe-dal.ts:31`, `.catch(() => null)`) ; la synchro Pennylane sur Réglages
(`getBillingSyncOverviewForBureauDal`, `member-invoice-dal.ts:74`) ; les groupes sur la liste des
propriétaires (conditionnés par `canManageCurrentRecipientGroupsDal`, `proprietaires/page.tsx:108`) ;
la génération et les modèles (`canManageCurrentDocumentTemplatesDal` conditionnel).

**Conjonctions côté serveur, voulues par ADR** (ne pas « corriger », mais l'écran doit les rendre
compréhensibles quand la matrice les découple) :

- `member.contact.import` (s56) : les services appelés rejouent `member.profile.manage` ;
- `document.template.manage` (s36, ADR 074) : tout dépôt revérifie `member.document.manage` ;
- `member.invoice.manage` (s19) : `ownsParcelAt` appelle `getParcelOwnerAtService` sous
  `member.profile.manage` (`member-invoice-service.ts:111`, message `PARCEL_CHECK_DENIED`).

### C. Autres pièges

1. **Gardes d'interface en dur** (`canManageAssociation`, 5 appelants) : sans rebranchement, le
   critère 2 « en interface » est faux pour pages, actualités, le bureau, identité, réglages et
   l'accès même au back-office.
2. **Accès au back-office** : le layout n'ouvre `/bureau` qu'à owner/board. Accorder une action
   bureau au rôle `member` ne lui donnerait aucun écran (il voit `MemberSpaceAccessDenied`) — mais
   le serveur l'autoriserait. Incohérence à trancher.
3. **Barre latérale statique** : une rubrique retirée reste un lien vers un refus.
4. **Rôle `member` et `shared.document.read`** : seule action déjà ouverte au rôle `member` (espace
   membre). La lui retirer couperait la consultation des documents partagés à tous les membres.
5. **Anti-blocage** : la présidence est unique mais seulement par règle applicative ; une
   association peut se trouver sans présidente active (seed, départ). Le verrou doit tenir sans
   supposer qu'elle existe, et sans jamais limiter le SuperAdmin (mémoire : « le SuperAdmin peut
   tout faire », passe déjà avant le registre).
6. **Verrou de s14** : `isCapable` en dur sur le rôle. Si `member.role.assign` devient réglable sans
   que `isCapable` suive, le verrou « au moins un compte capable » compte des comptes qui ne peuvent
   plus attribuer — exactement le scénario de blocage que les deux verrous protègent.
7. **Libellés** : le registre n'a pas de clé de traduction. Critère 4 (« sans modification du code
   de la matrice ») impose que le libellé vienne de la déclaration (ex. clé `messages/fr.json`
   déduite de l'`id` ou portée par l'entrée) ; next-intl est conservé, aucun texte en base.
8. **Lignes orphelines** (critère 5) : une ligne de surcharge dont l'action n'est plus au registre,
   ou dont le module est inactif, doit être ignorée à la lecture (règle d'ADR 016 pour les réglages :
   « une ligne dont la clé n'est plus au registre est ignorée »).
9. **Nouvelle table = inventaires** : `docs/architecture.md` (classement RLS, décompte 60 → 61),
   `rls-inventory.test.ts`, `src/db/models/db.ts` (schéma), test de forme hors du glob
   `src/db/models/*` (un fichier de test dans ce dossier casse drizzle-kit). Migrations par
   `pnpm db:generate` + `drizzle-kit generate --custom` pour la RLS, jamais de SQL ni de journal à
   la main.
10. **Aval** : s38 exportera la matrice (la table doit porter `organization_id` pour l'inventaire
    des tables scopées), s39 vérifiera la complétude, s41 simulera un rôle selon la matrice
    configurée.
11. **Cache** : ne pas mettre la décision d'autorisation derrière `'use cache'` sans `updateTag` à
    l'écriture ; les tags sont stockés en clair (identifiant d'association seulement). Ne pas
    logger dans un scope `'use cache'`.
12. **Impersonation (s48)** : l'autorisation juge le compte vu ; la matrice s'applique donc au compte
    vu, pas au SuperAdmin qui agit.
13. Machine : `pnpm test --run` (jamais le mode watch) ; montage 9p lent (mémoire) ; e2e en CI.

## Open questions

1. **Qui modifie la matrice ?** La présidente seule (comme `member.contact.import`), ou aussi le
   Bureau ? La story dit « En tant que présidente » et le critère 8 protège la présidente, sans dire
   si le Bureau y a accès par défaut.
2. **Quelles colonnes ?** Membre / Bureau / Président(e) seulement ? La colonne SuperAdmin est-elle
   absente (il passe toujours) ou affichée en lecture seule ?
3. **La colonne Président(e) est-elle éditable ?** Peut-on retirer une action à la présidente
   (hors l'édition de la matrice, verrouillée par le critère 8) ? Peut-on accorder à `member` des
   actions de back-office alors que le layout lui ferme `/bureau` (piège C.2) ?
4. **CASL** : la note demande de « rendre ses règles paramétrables par tenant », mais l'autorisation
   par action ne passe pas par CASL (ADR 018 l'a rejeté). Faut-il brancher la matrice sur
   `canPerformAction` (constat du code) et acter par un ADR que CASL n'est pas concerné, ou faire
   transiter le registre par CASL ? À trancher en plan/ADR, idéalement avec l'utilisatrice.
5. **Comment la surcharge atteint `canPerformAction` sans casser les tests** (critère 3) : lecture
   asynchrone en base (49 sites à `await`, nouveau repository à mocker partout), surcharge chargée
   avec l'utilisateur par `getAuthUser`/`customSession` (déjà mocké dans les tests, mais
   `getUserByIdDao` lit hors scope tenant et la table serait sous RLS forcée), ou autre. Et
   modifier le fichier partagé `setup-mocks.ts` compte-t-il comme « modifier la suite de tests » ?
6. **Correction des lectures croisées** : lecture dédiée par écran (ex. liste des pages publiées
   pour l'accueil et la navigation), dégradation en `undefined` (patron des factures), ou garde
   conjointe ? À décider cas par cas pour les 7 écrans du tableau B.
7. **Barre latérale** : filtrer les entrées selon les droits (elle devient dépendante de la
   session) ou laisser les liens vers un refus ?
8. **Granularité de stockage** : stocker l'ensemble des rôles accordés par action, ou des deltas
   (accordé/retiré) par rapport au défaut ? Effet sur une action dont le défaut change plus tard
   dans le code (le tenant qui n'a rien réglé suit le nouveau défaut ; celui qui a réglé garde-t-il
   son réglage ?).
9. **Module des actions** : le registre doit porter un rattachement à un module (`vote`, `voirie`,
   `annonces`) ; une action d'un module inactif est-elle seulement masquée de la matrice, ou aussi
   refusée par `canPerformAction` (aujourd'hui, c'est `requireEnabledModuleDal` qui ferme les
   routes du module) ?
10. **Verrou de s14** : redéfinir « compte capable » par `member.role.assign` (ADR 039) est-il dans
    le périmètre de s37 ? Que faire si la matrice retire `member.role.assign` au Bureau alors que la
    présidente est absente ?
11. **Traçabilité** : faut-il tracer qui a modifié la matrice (`updated_by` comme
    `organization_setting`, ou un journal comme `member_role_event`) ? Rien dans les critères ; s38
    exporte « la matrice », pas son historique.
12. **Libellés et regroupement** des 24 actions dans l'écran (par rubrique du bureau ?) et forme de
    la matrice sous 640 px : à porter au design (`/ks-design`), probable « design system gap »
    (matrice de cases, « une seule action par ligne »).

## Arbitrages (orchestrateur, 03/12/2026)

Tranchés par les ADR, sans arbitrage :

- **Q4 (CASL)** : la matrice compose avec le registre d'actions (ADR 018) comme table de surcharge
  par tenant ; CASL n'est pas concerné (ADR 018 a rejeté « CASL sans registre »).
- **Q8 (stockage)** : la surcharge d'un tenant prime sur le registre pour les actions qu'il a
  réglées ; une action non réglée suit le défaut du code (ADR 018, « le lire comme défaut »).
- **Q9 (modules)** : une action d'un module inactif ou non livré est masquée de la matrice
  (critère 5) ; le refus reste porté par la garde de module existante.
- **Q10 (verrou de s14)** : dans le périmètre — « compte capable » se redéfinit par l'action
  `member.role.assign` (ADR 039).
- **Q11 (traçabilité)** : hors critères ; pas de journal, au plus `updated_by` comme
  `organization_setting`.

Tranchés par l'utilisatrice :

- **Q1 (accès)** : la modification de la matrice est une action du registre, réservée à la
  présidente par défaut ; la présidente peut l'ouvrir au Bureau depuis la matrice elle-même, sans
  jamais pouvoir se la retirer (critère 8).
- **Q2/Q3 (colonnes)** : Présidente — tout coché et verrouillé (présidence intouchable). Bureau —
  modifiable sur toutes les actions. Membre — modifiable seulement sur les actions de l'espace
  membre (ex. `shared.document.read`), jamais sur les actions du back-office. Pas de colonne
  SuperAdmin (il a tous les droits).
- **Q7 (menu)** : la barre latérale et les écrans masquent ce que le rôle ne peut plus faire.
- **Scission (03/12/2026)** : s37 est scindée en s37a (tâches 1 à 7 du plan d'origine, sans l'entrée
  « Droits par rôle » de la barre latérale, plus l'isolation RLS de la table) et s37b (service de la
  matrice, écran `/bureau/droits`, entrée « Droits par rôle », e2e de l'écran). Plans :
  `docs/plans/s37a-droits-par-role-sans-ecran.md`, `docs/plans/s37b-ecran-droits-par-role.md`.
