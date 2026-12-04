# Research — Story s35a-annonces-socle-membre

> Couvre s35a et s35b (scindées le 4 décembre 2026) ; s35b réutilise ce document.

> Recherche du 4 décembre 2026, sur `main` à `4919f945` (s59 mergée). Tout ce qui suit a été lu dans
> le code, pas dans la documentation ; là où les deux divergent, c'est dit.

## Target story

**s35** — Publier une annonce entre membres (complexité 3,
dépend de s10, s12, s12d ; lot F). Réf. `V5 §5.8`, `CDCT §5.8` (documents client hors git).
Scindée le 4 décembre 2026 en **s35a-annonces-socle-membre** (critères 1, 4, 5 côté auteur, 6) et
**s35b-annonces-moderation** (critères 2, 3, 5 côté bureau) : `docs/stories.md`, sections s35a et s35b.
Les critères ci-dessous sont ceux de s35 entière.

**En tant que** membre propriétaire **je veux** publier une annonce visible des autres membres
**afin de** vendre, prêter ou proposer un service entre voisins.

Critères d'acceptation (recopiés) :

1. Un membre soumet une annonce (catégorie, titre, texte, coordonnées de contact) ; elle est
   enregistrée en attente de modération et n'est visible de personne d'autre.
2. Le bureau accepte telle quelle, modifie puis accepte, ou rejette avec un motif ; l'auteur est
   informé de la décision.
3. Une annonce acceptée apparaît sur la page des annonces, triée par catégorie puis par date, visible
   des seuls membres connectés.
4. Les catégories sont administrables par le bureau, dans la limite de 10 ; les cinq catégories de
   départ sont fournies en seed.
5. Une annonce reste en ligne jusqu'à suppression manuelle par son auteur ou par le bureau — aucune
   expiration automatique.
6. Le module se désactive par tenant : désactivé, ni la page ni le formulaire de soumission
   n'existent, et **aucun point d'entrée n'y renvoie** dans l'espace membre — pas un lien grisé, pas
   une entrée vide.

Notes agentiques : catégories de départ « entretien d'espaces verts, prêt de matériel, recherche de
matériel, services, divers » ; l'annuaire des services est fusionné ici comme catégorie. **Réutiliser
le modèle de catégories de s10** (déjà réutilisé par s23), pas de troisième modèle. **Distinct des
« Contacts utiles »** (contenu CMS, s04). Activable par tenant parce que la modération pèse sur un
bureau bénévole (décision produit, PRD l.113). **Cimetière** : pas de messagerie privée (PRD l.122) —
le contact passe uniquement par les coordonnées que l'auteur affiche.

Mentions ailleurs : s01 (`stories.md:200-204`) livre le mécanisme d'activation, pas les modules ;
s10 (`:1001-1005`) possède le modèle de catégories ; s23 (`:2049-2053`) « s35 fera de même » ;
s38 (`:3029-3037`) : aucun module activable dans les dépendances de l'export, leurs données entrent
« par le test de complétude de s39 dès que le module est livré ».

## Current state of the code

### Ce qui existe

**1. Modèle de catégories générique (s10, ADR 028) — prêt à recevoir un 5ᵉ domaine.**

- Table `association_category` (`src/db/models/association-category-model.ts`) : `id`,
  `organization_id` (FK cascade), `domain` (**`text`, pas un `pgEnum`** — ADR 028 §1 : « s23 et s35
  ajouteront leur valeur sans migration »), `name`, `routing_email` (nullable), `created_at`,
  `deleted_at` (suppression logique). Index unique partiel `association_category_active_name_idx`
  sur `(organization_id, domain, lower(name)) where deleted_at is null`. RLS forcée.
- Domaines déclarés en code (`src/services/types/domain/association-category-types.ts:10-24`) :
  `report`, `question` (s23), `document` (s31), `member_document` (s32). Le commentaire d'en-tête
  annonce encore « s23 et s35 ajouteront la leur ». `MAX_CATEGORIES_PER_DOMAIN = 10` (l.29),
  `CATEGORY_NAME_MAX_LENGTH = 40` (l.32).
- Validation : `categoryDomainSchema = z.enum(CATEGORY_DOMAINS)`
  (`src/services/validation/association-category-validation.ts:18`) — ajouter la valeur au tableau
  suffit.
- Service (`src/services/association-category-service.ts`) : deux tables **exhaustives** typées
  `Record<CategoryDomain, …>` — `MANAGE_ACTION_OF_DOMAIN` (l.53, l'action du registre qui gouverne
  le domaine ; le JSDoc l.51 dit « s35 ajoutera sa ligne ici ») et `USAGE_COUNTS_OF_DOMAIN` (l.64, le
  DAO qui compte les objets par catégorie). Ajouter un domaine sans ces deux lignes **ne compile
  pas**. Plafond atomique : `createCategoryWithinLimitTxnDao` (verrou `pg_advisory_xact_lock` sur
  `(association, domaine)`, `src/db/repositories/association-category-repository.ts:85`).
- s23 a réutilisé ainsi (patron à copier tel quel) : valeur `question` dans `CategoryDomainConst` ;
  ligne dans les deux `Record` ; `countMemberQuestionsByCategoryDao` ; DAL
  `getQuestionCategoriesForBureauDal` (`src/app/dal/association-category-dal.ts:43`) ; page
  `src/app/[locale]/(bureau)/bureau/questions/sujets/page.tsx` qui rend `ReportCategoriesManager`
  avec `labels="BureauQuestionCategoriesPage"` ; Server Actions
  `bureau/questions/sujets/actions.ts` (create/update/delete, domaine passé en dur
  `CategoryDomainConst.QUESTION`) ; lecture membre par `listActiveCategoriesDao(orgId, QUESTION)` dans
  le service métier (`member-question-service.ts:102-113`, catégorie offerte = active du tenant,
  sinon `ValidationError`). **Aucune migration** pour le domaine.
- Écran BO réutilisable : `ReportCategoriesManager`
  (`src/components/features/incident-report/report-categories-manager.tsx:145`), paramétré par
  `labels` (union `CategoryLabelsNamespace`, l.88 — à étendre), `backHref`, `intro`,
  `showUsageCount`, `showRoutingEmail` (s31 le passe à `false` : aucun envoi). Le schéma du
  `dialog` (`category-form-validation.ts`) porte toujours `routingEmail` (vide accepté).
- Seed : `TEST_TENANT_CATEGORIES` (`src/db/scripts/tenant-categories-seed.ts:28`), lu par
  `src/db/scripts/seed.ts:576` (`INSERT … ON CONFLICT … WHERE deleted_at IS NULL`). Tenants de test
  `techcorp-solutions` (domaine `localhost`) et `marketing-pro` (`127.0.0.1`), chacun ses propres
  noms (le test `tenant-categories-seed.test.ts` vérifie l'absence de recouvrement pour `report`).
  `seed.ts` **refuse la production** (`NODE_ENV === 'production'`, l.34).

**2. Activation de module par tenant (s01, ADR 010) — mécanisme livré, aucun module réel.**

- ⚠️ **Ce n'est pas un `organization_setting`.** Colonne `organization.enabled_modules`, tableau du
  `pgEnum` `organization_module` = `['vote', 'voirie', 'annonces']`
  (`src/db/models/auth-model.ts:152-156`, colonne l.186-189, défaut `'{}'`). La clé **`annonces`
  existe déjà** dans l'énuméré : aucune migration pour l'activer.
- Garde unique : `requireEnabledModuleDal(moduleKey)` (`src/app/dal/tenant-dal.ts:131`) →
  `requireCurrentTenantDal()` puis `notFound()` si `!isModuleEnabled(tenant.enabledModules, key)`
  (`src/lib/helper/tenant-helper.ts:36` : clé inconnue = inactive). ADR 010 : à appeler **en tête de
  toute route et de toute Server Action** du module ; son oubli est un point d'arrêt de revue.
- `TenantDTO.enabledModules` voyage avec le tenant résolu par domaine (cache `'use cache'`, tag
  `TENANT_CACHE_TAG`).
- Qui active : **le SuperAdmin seul**, depuis `/admin/organizations/[id]/edit`
  (`OrganizationModulesCard`, `src/components/features/admin/organizations/organization-modules-card.tsx`)
  → `updateOrganizationModulesAction` (`src/app/[locale]/admin/organizations/actions.ts:268`,
  `requireActionAuth({roles: [SUPER_ADMIN]})`, puis `updateTag(TENANT_CACHE_TAG)`) →
  `updateOrganizationModulesService` (`src/services/organization-service.ts:747`). Libellés déjà
  présents : `messages/fr.json:1672-1678` (« Petites annonces », « Petites annonces entre
  membres. »).
- Sonde : `src/app/[locale]/(public)/modules/[module]/page.tsx` (texte nu `data-testid="module-actif"`).
  Son JSDoc : « Les stories s33 à s35 remplacent cette route par les vrais écrans ». Prouvée par
  `e2e/tenant-isolation.spec.ts:93-148` (`/modules/voirie`, `/modules/vote`, `/modules/module-fictif`)
  et `e2e/legacy-routes.spec.ts:162-165`.
- Seed : `techcorp-solutions` a `'{voirie}'`, `marketing-pro` `'{}'` (`seed.ts:279-283`).
- **s33 (vote) et s34 (voirie) ne sont pas livrées** (aucun commit, aucun écran). **s35 serait le
  premier module activable réel** : aucun patron de page de module, de navigation filtrée par module
  ni de test « désactivé = aucun point d'entrée » n'existe à copier.
- Seul consommateur actuel de `isModuleEnabled` hors garde : `buildPermissionMatrix`
  (`src/services/rules/action-permission-rules.ts:132`) retire de l'écran des droits (s37b) les
  actions dont l'entrée `ACTION_MATRIX` porte un `module` inactif. Aucune entrée ne porte encore de
  `module` en production (seul un test : `action-permission-rules.test.ts:162-199`).

**3. Workflow de modération — inexistant.**

Aucune soumission « membre → décision du bureau (accepter / modifier / rejeter + motif) » dans le
code : `grep` de `rejet|reject|moderat|motif` ne remonte que des messages d'erreur d'autres écrans.
Les précédents les plus proches :

- **s10/s22 signalements** : statut de workflow piloté par le bureau ; le membre (s22) **voit** le
  statut à jour dans « Mes signalements » de son espace — **aucun email au déclarant**. Le design
  system §3.10 fixe la forme des statuts (badges) et de l'historique.
- **s23 questions** : soumission membre, email **au bureau** (`sendMemberQuestionNotificationEmailService`,
  `email-service.ts:1429`, nature `board_notification`, `recipientType: 'system'`), témoin
  `notification_failed` si l'envoi échoue, sans faire échouer la soumission.
- Aucun envoi transactionnel **vers un membre** pour l'informer d'une décision n'existe. Les natures
  d'envoi d'association (`TENANT_EMAIL_NATURES`, `src/services/types/domain/email-send-types.ts:15`)
  sont `login`, `campaign`, `board_notification`, `member_email_confirmation`, `invitation` ; les
  références (`EmailSendReferenceType`, l.43) n'ont rien pour une annonce. Tout email passe par
  `sendEmailService(payload, context, options)` (`email-service.ts:474`), qui décompte le budget
  quotidien (s52, ADR 053) et peut **reporter** (`status: 'deferred'`).
- Le système `notifications` in-app (`src/db/models/notification-model.ts`, `notification-service.ts`)
  est celui du boilerplate : par utilisateur, sans `organization_id`, sans écran dans l'espace membre
  ASL. Non utilisé par les stories ASL.

**4. Droits par rôle (s03b, s37a, s37b, s59).**

- Registre : `ActionIdConst` + `ACTION_REGISTRY` (`src/services/types/domain/action-registry-types.ts:43`,
  `:203`), entrée `{id, defaultRoles}`. Métadonnées : `ACTION_MATRIX`
  (`src/services/types/domain/action-matrix-types.ts:60`), typée `Record<ActionId, …>` —
  **exhaustive** : une action sans entrée ne compile pas. Champs `group` (`site`, `members`,
  `documents`, `campaigns`, `association`, `memberSpace`), `module?` (`OrganizationModule`),
  `requires?`.
- Décision : `canPerformAction(user, organizationId, actionId)`
  (`src/services/authorization/action-registry-authorization.ts:22`) → SuperAdmin toujours ; sinon
  `isActionAllowedForTenant` (`action-permission-rules.ts:75`) : `owner` toujours, `board` = surcharge
  sinon défaut, `member` = surcharge **seulement** pour une action du groupe `memberSpace`, sinon
  défaut. **Le module n'entre pas dans la décision** : une action d'un module désactivé reste
  « permise ».
- Patron par domaine : une action `*.manage` par fonctionnalité, qui couvre aussi l'administration
  des catégories du domaine (`report.manage`, `question.manage`, `shared.document.manage`). Une seule
  action côté espace membre existe : `shared.document.read` (`defaultRoles: ['owner','board','member']`,
  groupe `memberSpace`).
- Libellé obligatoire `BureauPermissionsPage.actions.<id_à_soulignés>.label` dans `messages/fr.json`
  (`actionLabelKeyOf`, `action-matrix-types.ts:56`), testé.
- Refus de page BO (s59) : `<BureauAccessDenied namespace="BureauActionDenied" />`
  (`src/components/features/association/bureau-access-denied.tsx:27`), rendu après une DAL
  `canManageCurrent…Dal()` (patron : `src/app/dal/member-question-dal.ts:79`).

**5. Espace membre et back-office.**

- Espace membre = groupe `src/app/[locale]/(app)/` (`layout.tsx` : marque de l'association +
  déconnexion, **aucune navigation**). Toutes les pages membres sont sous `/dashboard` :
  `dashboard/page.tsx` (hub de cartes, `withAuth`), `dashboard/question/` (s23),
  `dashboard/signaler/` (s22). Les « points d'entrée » de l'espace membre sont **les cartes de
  `MemberSpace`** (`src/components/features/member-space/member-space.tsx:77`), p. ex.
  `MyQuestionCard` (`my-question-card.tsx`, bouton `outline` vers `/dashboard/question`). Trois états
  du hub : complet, sans parcelle, sans fiche (`MemberSpaceWithoutProfile`) — chaque carte est placée
  à la main dans chacun.
- Fiche du membre connecté : `getMyAccessibleProfiles(organizationId, userId)`
  (`src/services/member-profile-access-service.ts:63`) — fiches hors `closed` (s57 : `owner`,
  `out_of_rule`, `grace`). Patron s23 : la fiche se résout **par la session et le domaine**, jamais
  par un `memberId` lu du `FormData` (ADR 049).
- Segments authentifiés : `AUTHENTICATED_SEGMENTS` (`src/lib/routing/authenticated-segments.ts:9`) =
  `/account`, `/admin`, `/bureau`, `/dashboard` ; une seule liste pour le proxy et `robots.txt`.
- Slugs réservés : `'annonces'` est **déjà** dans `RESERVED_PAGE_SLUGS`
  (`src/services/types/domain/page-block-types.ts:100`), avec `vote` et `voirie` ; aucune route
  `/annonces` n'existe.
- Menu public (s04b, s50) : une entrée libre peut viser un **chemin interne** quelconque
  (`classifyLinkAddress`, ADR 078) — rien n'empêche le bureau d'y mettre `/annonces` ou
  `/dashboard/annonces`.
- BO : layout `src/app/[locale]/(bureau)/layout.tsx` (l.59 : `getCurrentBureauRightsDal()` →
  `BureauSidebar allowedActions`). `BureauSidebar` (`src/components/features/association/bureau-sidebar.tsx`)
  : `NAV_GROUPS` (l.36, non exportée) filtrée **par action seulement** (l.184-190) — **aucun filtre
  par module**. `listAllowedActionsService` (`action-permission-service.ts:80`) ne filtre pas non
  plus par module. Pages liste BO paginées : patron `bureau/questions/page.tsx` (`searchParams.page`,
  `<Suspense key={current}>`, garde puis DAL paginée `getMemberQuestionsForBureauDal(tenantId, page)`),
  détail `bureau/questions/[id]/page.tsx`.

**6. RLS et isolation.**

- Patron de table métier : `organization_id` NOT NULL FK cascade ; migration de table générée
  (`pnpm db:generate`) puis migration **custom** `drizzle-kit generate --custom` pour
  `ENABLE` + `FORCE ROW LEVEL SECURITY` + policy `tenant_isolation`
  (exemple : `drizzle/migrations/0052_workable_johnny_blaze.sql` + `0053_member_question_rls.sql`).
  Dernière migration : `0091_action_permission_override_rls.sql`. Modèle à enregistrer dans
  `src/db/models/db.ts` (import + spread, cf. l.27 et l.87 pour `member-question-model`).
- Repositories : `getDb()` (`src/db/tenant-scope.ts:122`), appelés sous `withTenant(orgId, …)`
  (l.128) depuis le service.
- e2e d'isolation par spec de domaine, en SQL direct sous `app.organization_id` / `app.bypass_rls`
  (patron : `e2e/member-questions.spec.ts:157-165` et test l.558 « depuis Marketing Pro, aucune
  question ni aucun sujet de TechCorp »). `e2e/backup-restore.spec.ts:122-128` découvre
  automatiquement les tables à RLS forcée (`relforcerowsecurity`) et compte leurs lignes par tenant :
  une nouvelle table y entre sans déclaration.

**7. Export s38/s39 — non livrés.**

Aucun code d'export, aucun test de complétude dans le dépôt (`grep s38|s39` ne trouve que des
mentions dans des JSDoc). Il n'y a donc **rien à déclarer aujourd'hui** ; la note de s38 dit que les
données des modules entreront par le harnais de s39 quand il existera. Inventaire de fichiers de la
sauvegarde (`FILE_KEY_COLUMNS`, s12c) : sans objet tant qu'une annonce ne porte pas de fichier.

**8. Messages (`messages/fr.json`).** Namespaces des écrans voisins : `MemberSpacePage.question`
(carte du hub), `MemberQuestionPage` (formulaire membre), `BureauMemberQuestionsPage` (file BO),
`BureauQuestionCategoriesPage` (catégories), `BureauIdentityPage.nav.*` (entrées de la barre),
`BureauPermissionsPage.actions.*` / `.groups.*` (matrice), `BureauActionDenied` (refus s59),
`email.question.notification` (email au bureau). Aucun namespace « annonces » hormis les deux libellés
du module de l'admin.

**9. Design system (`docs/design-system.md`).** Composables existants : `card`, `table` + cartes
empilées sous 640 px (§3.5, 10 par page), `badge` de statut de workflow et historique (§3.10),
`alert` de limite atteinte (§3.10), états vides/erreur/succès (§3.2), formulaires (§3.1), marqueur
de donnée personnelle (§3.4). **Aucune forme** pour : une liste publique groupée par catégorie côté
membre, un écran de modération (comparer / modifier / rejeter avec motif), un email à un membre
annonçant une décision (§5.5 recense huit envois, aucun de ce type). Aucun design `docs/designs/s35*`
ni plan `docs/plans/s35*`.

## Anchor points

| Besoin | Où s'insérer |
| --- | --- |
| Domaine de catégories | `association-category-types.ts:10-24` (`CategoryDomainConst` + `CATEGORY_DOMAINS`) ; `association-category-service.ts:53` et `:64` (deux lignes exhaustives) ; DAO de comptage par catégorie dans le futur repository d'annonces (patron `countMemberQuestionsByCategoryDao`) |
| Écran des catégories BO | nouvelle page sur le patron `bureau/questions/sujets/{page,actions}.ts` ; `CategoryLabelsNamespace` (`report-categories-manager.tsx:88`) ; `showRoutingEmail={false}` ; DAL sur le patron `association-category-dal.ts:43` |
| Seed des catégories | `TEST_TENANT_CATEGORIES` (`tenant-categories-seed.ts:28`) + son test |
| Activation du module | rien à créer : clé `annonces` déjà dans `organizationModuleEnum` ; garde `requireEnabledModuleDal('annonces')` en tête de chaque page **et** Server Action ; seed `enabled_modules` de `techcorp-solutions` (`seed.ts:281`) |
| Points d'entrée membre | carte(s) du hub `MemberSpace` (`member-space.tsx:77`, trois états) — à conditionner au module ; `dashboard/page.tsx` |
| Entrée BO | `NAV_GROUPS` (`bureau-sidebar.tsx:36`) + `BureauIdentityPage.nav.*` ; filtrage par module à ajouter (la barre ne connaît que `allowedActions`) |
| Actions réservées | `ActionIdConst` / `ACTION_REGISTRY` / `ACTION_MATRIX` (avec `module: 'annonces'`) + libellé `BureauPermissionsPage.actions.*` |
| Table(s) métier | `src/db/models/<annonce>-model.ts` + `db.ts` + migration générée + migration RLS custom |
| Couches | repository (`src/db/repositories/`), service + validation + autorisation, façade (`src/services/facades/`), DAL (`src/app/dal/`), Server Actions |
| Email à l'auteur (si retenu) | `email-service.ts` (nouvelle fonction sur le patron l.1429), `TENANT_EMAIL_NATURES` / `EmailSendReferenceType` (`email-send-types.ts:15`, `:43`), gabarit sous `src/lib/emails/` |
| e2e | nouvelle spec `e2e/<annonces>.spec.ts` (isolation SQL sur le patron `member-questions.spec.ts`) |

## Verified APIs / functions

| Nom | Signature | Chemin:ligne |
| --- | --- | --- |
| `requireEnabledModuleDal` | `(moduleKey: string) => Promise<TenantDTO>` — `notFound()` si inactif/inconnu | `src/app/dal/tenant-dal.ts:131` |
| `isModuleEnabled` | `(enabledModules: readonly string[], moduleKey: string) => boolean` | `src/lib/helper/tenant-helper.ts:36` |
| `requireCurrentTenantDal` | `() => Promise<TenantDTO>` (`TenantDTO.enabledModules: OrganizationModule[]`) | `src/app/dal/tenant-dal.ts:93`, type l.18-28 |
| `organizationModuleEnum` | `pgEnum('organization_module', ['vote','voirie','annonces'])` | `src/db/models/auth-model.ts:152` |
| `updateOrganizationModulesAction` | `(organizationId: string, enabledModules: OrganizationModule[]) => Promise<FormState>` (SuperAdmin) | `src/app/[locale]/admin/organizations/actions.ts:268` |
| `listAssociationCategoriesService` | `(organizationId: string, domain: CategoryDomain) => Promise<AssociationCategoryListDTO>` | `src/services/association-category-service.ts:102` |
| `createAssociationCategoryService` / `update…` / `delete…` | `(input: Create…/Update…/DeleteAssociationCategoryInput)` — lèvent `CategoryLimitReachedError`, `DuplicateCategoryNameError`, `NotFoundError`, `AuthorizationError` | `association-category-service.ts:134`, `:161`, `:192` |
| `listActiveCategoriesDao` | `(organizationId: string, domain: string) => Promise<AssociationCategoryModel[]>` (tri par nom) | `src/db/repositories/association-category-repository.ts:52` |
| `getCategoryByIdDao` | `(categoryId: string)` — active **ou supprimée** | `association-category-repository.ts:68` |
| `ReportCategoriesManager` | props `list, createAction, updateAction, deleteAction, labels?, backHref?, intro?, showUsageCount?, showRoutingEmail?` | `src/components/features/incident-report/report-categories-manager.tsx:104-145` |
| `canPerformAction` | `(user: User \| undefined, organizationId: string, actionId: string) => boolean` | `src/services/authorization/action-registry-authorization.ts:22` |
| `isActionAllowedForTenant` | `(registry, matrix, overrides, actionId, role) => boolean` | `src/services/rules/action-permission-rules.ts:75` |
| `buildPermissionMatrix` | `(registry, matrix, overrides, enabledModules) => PermissionMatrixGroup[]` (masque les actions d'un module inactif) | `action-permission-rules.ts:132` |
| `listAllowedActionsService` | `(organizationId: string) => Promise<string[]>` (sans filtre de module) | `src/services/action-permission-service.ts:80` |
| `BureauAccessDenied` | `({namespace?, backHref?})` | `src/components/features/association/bureau-access-denied.tsx:27` |
| `getMyAccessibleProfiles` | `(organizationId: string, userId: string) => Promise<AccessibleProfile[]>` | `src/services/member-profile-access-service.ts:63` |
| `withTenant` / `getDb` / `withRlsBypass` | scope RLS | `src/db/tenant-scope.ts:128` / `:122` / `:146` |
| `sendEmailService` | `(payload: SendEmailPayload, context: EmailSendContext, options?: SendEmailOptions) => Promise<EmailSendResult>` | `src/services/email-service.ts:474` |
| `withAuth` | HOC de page, `redirect` sans session | `src/components/features/auth/with-auth.tsx` |
| `requireActionAuth` | contrôle de session des Server Actions | `src/app/dal/user-dal.ts:47` (utilisé `bureau/questions/sujets/actions.ts:74`) |

## Traps & constraints

- **Rien en dur (ADR 010).** Les cinq catégories de départ sont des valeurs de **seed** de tenant de
  test, jamais des constantes. Le motif de rejet est saisi, pas choisi dans une liste codée.
- **RLS forcée + e2e d'isolation.** Toute table d'annonces : `organization_id` + migration RLS custom
  (jamais de SQL écrit à la main dans `drizzle/migrations/` hors `--custom`, jamais d'édition du
  journal). « Un oubli de scope ne fuite pas : il ne retourne rien » — premier suspect d'une liste
  vide. La RLS n'est pas testable en unitaire (`db.ts` refuse la connexion en test) : la preuve est
  un e2e Playwright entre `techcorp-solutions` et `marketing-pro`.
- **Le module n'est pas un `organization_setting`** : c'est `organization.enabled_modules`, réglé par
  le SuperAdmin. Le bureau ne peut pas l'activer lui-même aujourd'hui.
- **Garde à poser partout** : `requireEnabledModuleDal('annonces')` en tête de chaque page **et** de
  chaque Server Action (membre comme BO) — l'oublier laisse le module atteignable (ADR 010,
  point d'arrêt de revue).
- **`canPerformAction` ignore le module.** Une action déclarée avec `module: 'annonces'` disparaît de
  l'écran des droits quand le module est inactif, mais reste « permise » ; `listAllowedActionsService`
  la renvoie, et la `BureauSidebar` afficherait son entrée. Le filtrage par module de la barre BO et
  des cartes de l'espace membre est **à construire** — première occurrence dans le produit.
- **« Aucun point d'entrée »** (critère 6) : cartes du hub `MemberSpace` dans ses **trois** états,
  entrée de la barre BO, et toute mention ailleurs. Pas de lien grisé ni de carte vide.
- **`notFound()` rend un 200** sous Cache Components (ADR 013, prouvé par
  `tenant-isolation.spec.ts:105-115`) : un e2e « module désactivé » doit asserter l'absence de
  contenu, pas un statut 404.
- **Sonde `/modules/[module]`** : la remplacer ou la garder est à trancher ; `e2e/tenant-isolation.spec.ts`
  et `e2e/legacy-routes.spec.ts` en dépendent (`voirie`, `vote`, `module-fictif`), pas de `annonces`.
  Activer `annonces` dans le seed de `techcorp-solutions` ne casse pas ces specs.
- **Distinct des « Contacts utiles » (s04)** : contenu CMS du bureau ; ne pas en faire un bloc ni une
  page CMS. Les annonces sont du contenu généré par les membres, modèle à champs fixes (ADR 007).
- **Cimetière : pas de messagerie privée.** Aucun formulaire « contacter l'auteur », aucun relais
  d'email par la plateforme : seules les coordonnées saisies par l'auteur s'affichent.
- **Aucune expiration automatique** : pas de `scheduled_job`, pas de date de fin, pas de purge.
- **Identité de l'auteur** : fiche `member_profile` résolue par la session et le domaine (ADR 049,
  patron s23), jamais l'email ni la parcelle ; aucun `memberId` lu du `FormData`.
- **Catégorie supprimée** : suppression logique ; FK `ON DELETE RESTRICT` sur le patron
  `member_question.category_id` ; `getCategoryByIdDao` relit le nom d'une catégorie supprimée.
- **Tables exhaustives qui forcent la main au compilateur** : `MANAGE_ACTION_OF_DOMAIN`,
  `USAGE_COUNTS_OF_DOMAIN`, `ACTION_MATRIX`. Normal — ne pas les contourner par un `Partial`.
- **Email = budget (s52).** Tout email (à l'auteur ou au bureau) décompte le budget quotidien de
  l'association et peut être reporté au lendemain ; un report n'est pas un échec. Aucune nature
  d'envoi « vers un membre, transactionnel » n'existe : en ajouter une touche `email-send-types.ts`
  et la vue des envois en attente (`EmailSendReferenceType`).
- **Routes** : `/annonces` est réservé mais n'est **pas** un segment authentifié ; une route hors
  `/dashboard` impose d'ajouter son segment à `AUTHENTICATED_SEGMENTS` (proxy + robots, testé par
  `src/app/robots.test.ts`). Une route sous `(app)/dashboard/…` hérite de tout.
- **Tests existants susceptibles de casser** :
  - `src/services/types/domain/action-matrix-types.test.ts:94-99` — asserte que **seule**
    `shared.document.read` relève du groupe `memberSpace` (casse si une action membre d'annonce y est
    déclarée) ; l.37 (libellé obligatoire par action).
  - `src/services/types/domain/action-registry-types.test.ts` (un `describe` par action, patron à
    suivre).
  - `src/components/features/association/bureau-sidebar.test.tsx:179-193` — liste **exacte** des
    entrées du groupe « L'association » ; `bureau-sidebar-rights.test.tsx`,
    `bureau-sidebar-permissions.test.tsx`, `(bureau)/layout.test.tsx`, `layout-rights.test.tsx`.
  - `src/components/features/member-space/member-space.test.tsx`, `dashboard/page.test.tsx` (ordre
    et présence des cartes).
  - `src/db/scripts/tenant-categories-seed.test.ts` (règles du seed par domaine),
    `src/services/__tests__/association-category-service.test.ts`.
  - `src/services/types/domain/page-block-types.test.ts:141` (tout segment racine servi doit être
    réservé — `annonces` l'est déjà).
  - `src/app/robots.test.ts` si un segment authentifié est ajouté.
  - `e2e/permissions.spec.ts` (matrice) si une action d'annonce est visible quand le module est actif
    chez `techcorp-solutions`.
- **`pnpm test --run`**, jamais le mode watch. **Montage 9p lent** (`/workspace`) : timeouts de
  workers vitest possibles — valider sur une copie en disque local, ne jamais compter un timeout
  comme vert. e2e en CI (GitHub), pas en local.

## Open questions

1. **Canal de « l'auteur est informé »** (critère 2). Le seul précédent membre (s22) informe **par
   l'espace membre** (statut visible), sans email ; aucun email à un membre pour une décision n'existe.
   Email (nouvelle nature, budget s52, adresses actives de la fiche — s54/ADR 057), état visible dans
   l'espace membre (« Mes annonces » avec statut et motif), ou les deux ? Non tranché par la story
   ni le PRD.
2. **Le bureau est-il averti d'une nouvelle annonce en attente** (email `board_notification` comme
   s23, ou simple file dans le BO) ? Aucun critère ne le demande ; la charge de modération est
   pourtant la raison de l'activation par tenant.
3. **Route de la page des annonces** : `/annonces` (réservé, mais à ajouter aux segments
   authentifiés et hors coquille `(app)` selon le groupe choisi) ou `/dashboard/annonces` (hérite de
   `withAuth` et du proxy) ? Et le formulaire : `/dashboard/annonces/nouvelle` ? À trancher au
   design.
4. **Point d'entrée dans l'espace membre** : une carte du hub (laquelle, dans quels états — compte
   sans fiche, sans parcelle, ancien propriétaire en `grace`) ? Le critère dit « membre
   propriétaire » ; un compte en `grace` (s57) ou sans parcelle peut-il publier, lire ?
5. **Entrée de menu public vers la page des annonces** : si le bureau compose une entrée libre
   `/annonces` (s50) puis que le module est désactivé, c'est un point d'entrée hors espace membre. Le
   critère 6 ne parle que de l'espace membre — accepté tel quel, ou filtrer ?
6. **Actions du registre** : une seule `annonce.manage` (modérer + catégories + supprimer, patron
   `report.manage`) ou deux ? Faut-il une action `memberSpace` (soumettre/lire, ouvrable par
   rôle) — ce qui casse sciemment le test `action-matrix-types.test.ts:94` — ou la lecture/soumission
   suit-elle la possession d'une fiche, comme les factures et documents nominatifs (aucune action) ?
7. **« Modifie puis accepte »** : le texte d'origine de l'auteur est-il conservé (trace), et l'auteur
   voit-il qu'il a été modifié ? **Rejet** : l'annonce rejetée reste-t-elle visible de l'auteur avec
   son motif, et peut-il la corriger et resoumettre ?
8. **Suppression** : physique ou logique ? Une annonce acceptée que l'auteur supprime laisse-t-elle
   une trace au bureau ? (Impact futur sur l'export s38/s40, non livrés.) L'auteur peut-il modifier
   une annonce déjà publiée (retour en modération ?) — non couvert par les critères.
9. **Auteur = fiche ou compte ?** Avec s53/s54, plusieurs comptes (proches) partagent une fiche :
   qui peut supprimer l'annonce, et qui est « informé » ? Le patron s23 relie à la fiche
   (`member_id`) mais garde l'adresse de la personne connectée.
10. **Catégorie supprimée** : une annonce publiée dans une catégorie ensuite supprimée reste-t-elle
    en ligne, et sous quel titre de groupe (« catégorie supprimée », patron s10) ? Le tri « par
    catégorie » : ordre alphabétique (celui de `listActiveCategoriesDao`) ou ordre réglable ?
11. **Seed vs production** : « les cinq catégories de départ sont fournies en seed » — le seed
    (`seed.ts`) ne tourne pas en production et le provisioning d'une association ne crée aucune
    catégorie (aucun précédent). Pour La Fourche, saisie par le bureau, script, ou création à
    l'activation du module ? À confirmer ; le patron s10/s23/s31 s'en tient au seed de test.
12. **Coordonnées de contact** : champ texte libre unique, ou téléphone / email typés ? Validation
    (au moins une coordonnée) ? Pré-remplissage depuis la fiche (téléphone, adresses s54) ou saisie
    volontaire uniquement (le PRD dit « coordonnées volontairement affichées ») ?
13. **Activation par le bureau** : la story dit « se désactive par tenant » ; le mécanisme existant
    est réservé au SuperAdmin. Suffisant, ou la présidence doit-elle pouvoir l'activer elle-même ?
    (Rien ne le demande ; à confirmer pour éviter une story cachée.)
14. **Sonde `/modules/[module]`** : la remplacer pour `annonces` (comme son JSDoc l'annonce) ou la
    laisser vivre jusqu'à s33/s34 ?
15. **Design** : aucune forme au design system pour la liste groupée par catégorie côté membre,
    l'écran de modération et l'email de décision — à traiter en `/ks-design` comme manques, pas à
    improviser.

## Arbitrages (orchestrateur, 04/12/2026)

Tranchés par l'utilisatrice :

- **Q1 — information de l'auteur** : statut (et motif de rejet) visible dans « Mes annonces », dans l'espace membre. Aucun email de décision.
- **Q7 — rejet** : l'annonce rejetée reste visible de son auteur avec le motif ; il peut la corriger et la resoumettre (retour en attente de modération).
- **Q11 — catégories en production** : les cinq catégories de départ sont créées à l'activation du module quand le domaine n'en a aucune ; libellés tirés de `messages/fr.json`, rien en dur.
- **Q12 — coordonnées** : deux champs, téléphone et email, vides par défaut ; au moins un des deux obligatoire, chacun validé.

Tranchés par défaut (orchestrateur, à confirmer à la validation du plan) :

- **Q2** : pas d'email au bureau ; la file de modération du BO suffit.
- **Q3** : routes sous `/dashboard/annonces` (héritent du proxy et de `withAuth`).
- **Q6** : une seule action réservée `annonce.manage` (modérer, supprimer, administrer les catégories), rattachée au module `annonces` ; soumettre/lire suit la possession d'une fiche, sans action de l'espace membre.
- **Q9** : l'annonce est rattachée à la fiche (`member_id`) ; tout compte lié à la fiche peut la gérer.
- **Q13** : activation par le SuperAdmin seul (mécanisme existant).
- **Q5/Q14** : critère 6 limité à l'espace membre et au BO ; la sonde `/modules/[module]` est remplacée pour `annonces` si le plan le juge simple, sinon laissée.

Tranchés par l'utilisatrice le 4 décembre 2026, à la validation du plan :

- **Scission** : s35 devient **s35a-annonces-socle-membre** (modèle, domaine de catégories, action `annonce.manage`, filtrage par module ADR 081, catégories de départ à l'activation, écran des catégories du bureau, parcours membre complet : page, soumission, « Mes annonces », correction, suppression par l'auteur ; critères 1, 4, 5 côté auteur, 6) et **s35b-annonces-moderation** (file du bureau, examen, accepter, modifier puis accepter, rejeter avec motif, suppression par le bureau ; critères 2, 3, 5 côté bureau). s35b dépend de s35a. Livrable sûr : le module n'est activé que par le SuperAdmin ; on ne l'active pas chez La Fourche avant s35b. Le plan de s35a est validé ; les choix par défaut ci-dessus (Q2, Q3, Q6, Q9, Q13, Q5/Q14 — sonde laissée en place) sont confirmés.
- **Historique de modération sans le nom du décideur** : seuls le statut, le dernier motif de rejet (avec sa date et celle du renvoi) et la mention « modifiée par le bureau » sont conservés. La maquette F1, qui écrit « par … », est à corriger en conséquence lors de s35b.
- **Annonces d'une fiche close (s57)** : elles restent publiées jusqu'à suppression par le bureau (aucune expiration automatique) ; l'auteur, qui n'a plus d'espace membre, n'y a plus accès.
