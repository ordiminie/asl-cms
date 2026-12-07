# Research — Story s34-module-voirie

> Recherche du 7 décembre 2026, sur `main` à `ef21f40a` (s35b mergée). Tout ce qui suit a été lu dans
> le code ; là où la documentation et le code divergent, c'est dit. Aucun code écrit, aucun plan.

## Target story

**s34-module-voirie** — Suivre l'état des chemins et portails (lot F, complexité 2, dépend de s01,
s04, s04b). `docs/stories.md:2720-2760`. Réf. `V5 §9`, `CDCT §9` (documents client hors git).

**En tant que** visiteur ou membre **je veux** consulter l'état des chemins et des portails **afin de**
savoir ce qui est en travaux ou à remplacer.

Critères d'acceptation (recopiés) :

1. Le bureau crée et modifie des chemins et des portails, chacun avec un statut et un message libre.
2. La page publique du module affiche la liste avec statut et message, plus le plan des voiries
   téléversé par le bureau.
3. Le plan est une image statique téléversée en back-office ; le remplacer met à jour la page.
4. Le module se désactive par tenant : désactivé, la page n'existe pas et aucune navigation n'y
   renvoie.

Notes agentiques (résumé) : module **produit**, activable par tenant comme les autres. Décision
actée, à ne pas rouvrir : Voirie **n'est pas fusionnée** avec Eau (Eau = individuel et facturable,
Voirie = collectif et non facturable ; PRD l.112 et l.139). Cimetière : pas de carte interactive ni de
plan cliquable (PRD l.129). Seed : liste des chemins et portails dans
`docs/Admin-MEL/ASL_LA_FOURCHE_Presentation.pdf`. Sauvegarde : déclarer la colonne de clé de fichier
du plan dans l'inventaire lu par le test de restauration de s12c.

Le CDCT V5 §9 (lu localement, hors git) ajoute seulement : « un plan des voiries (image statique mise
en ligne par le bureau) » et « une liste des chemins et des portails, avec un statut et un message
personnalisé pour chacun (ex : « portail à remplacer », « rénovation prévue le [date] »…) ». Les deux
exemples cités sont des **messages**, pas des statuts : la liste des statuts n'est fixée nulle part.
PRD l.197 : « Les modules Vote et Voirie se désactivent par tenant sans effet de bord sur le reste. »

**Document de seed — vérifié.** Le fichier existe en local (27 pages) et est **hors git**
(`.git/info/exclude:9` : `docs/Admin-MEL/`). Page 17 : une liste d'une quarantaine de chemins (allées,
chemins, impasses, passages). Page 18 : « liste des 17 portails », en 14 lignes — certaines lignes
comptent **deux** portails, plusieurs désignent un chemin **et un côté**, une désigne une **zone** et
non un chemin, et l'intitulé d'un chemin n'y reprend pas toujours celui de la page 17 (type de voie
différent pour un même nom). Aucun statut n'y figure, hormis des mentions de travaux (« chemin refait
cette année »). Aucun nom n'est recopié ici (dépôt public).

## Current state of the code

### 1. Activation de module par tenant (s01, ADR 010, ADR 081) — mécanisme livré, clé `voirie` déjà là

- Énuméré `organization_module` = `['vote', 'voirie', 'annonces']`
  (`src/db/models/auth-model.ts:152-156`) ; colonne `organization.enabled_modules` (tableau d'énuméré,
  défaut `'{}'`, `auth-model.ts:186-189`). **La clé `voirie` existe : aucune migration pour l'activer.**
  Type domaine `OrganizationModule` + `ORGANIZATION_MODULES`
  (`src/services/types/domain/organization-types.ts:92-95`).
- Garde unique : `requireEnabledModuleDal(moduleKey: string): Promise<TenantDTO>`
  (`src/app/dal/tenant-dal.ts:131-142`) → `requireCurrentTenantDal()` puis `notFound()` si
  `!isModuleEnabled(tenant.enabledModules, moduleKey)` (`src/lib/helper/tenant-helper.ts:36-42` :
  clé inconnue = inactive). ADR 010 : en tête de **toute** page et **toute** Server Action du module ;
  oubli = point d'arrêt de revue.
- Qui active : le **SuperAdmin seul** (`/admin/organizations/[id]/edit`, `OrganizationModulesCard`) →
  `updateOrganizationModulesAction` (`src/app/[locale]/admin/organizations/actions.ts:268-292`,
  `requireActionAuth({roles: [SUPER_ADMIN]})`, puis `updateTag(TENANT_CACHE_TAG)` **seulement**) →
  `updateOrganizationModulesService` (`src/services/organization-service.ts:753`), qui crée les
  données de départ des modules qui en déclarent (ADR 081 §2 ; aujourd'hui seules les catégories
  d'annonces).
- Libellés d'administration déjà présents : `messages/fr.json:1672` (« Voirie ») et `:1677`
  (« Signalements et suivi de la voirie du lotissement. ») — ⚠️ la description parle de
  **signalements**, qui sont s10 (hors module) ; à corriger au passage si le plan le juge utile.
- Seed : `techcorp-solutions` (domaine `localhost`) a `'{voirie,annonces}'`, `marketing-pro`
  (`127.0.0.1`) `'{}'` (`src/db/scripts/seed.ts:281-283`). Le module est donc **actif chez A, inactif
  chez B** — exactement la paire de test voulue.
- **Sonde** `src/app/[locale]/(public)/modules/[module]/page.tsx` (texte nu `data-testid="module-actif"`),
  dont le JSDoc annonce « Les stories s33 à s35 remplacent cette route par les vrais écrans ». s35a l'a
  **laissée en place** (plan s35a, D13 : « à retirer avec le dernier module (s33 ou s34) »). s33 n'est
  pas livrée.
- Premier module réel : **s35a/s35b (annonces)**, commits `6fdb535c` et `ef21f40a`. Mais c'est un
  module **de l'espace membre** (`/dashboard/annonces`, authentifié) : il n'existe **aucune page
  publique de module**. s34 est la première.

### 2. Modèles « à champs fixes » gérés par le bureau avec liste publique (ADR 007)

| Modèle | Table | Fichier(s) | Ordre | Statut | Page publique |
| --- | --- | --- | --- | --- | --- |
| Analyses d'eau (s09, ADR 026) | `water_analysis` | `poster_key`, `report_key` (obligatoires) | `sampled_on` desc | **aucun** | `/analyses-eau` |
| Fiches du bureau (s06) | `board_member` | `photo_key` (facultatif, redimensionné) | `rank` (ordre manuel, `SortableList`) | aucun | `/le-bureau` |
| Actualités (s05, ADR 023) | `news` | `image_key` | date | `news_status` pgEnum (brouillon/publié) | `/actualites` |
| Petites annonces (s35a/b) | `classified_ad` | aucun | catégorie puis date | `classified_ad_status` pgEnum (workflow) | membres seuls |

**Meilleur gabarit pour s34 : `water_analysis` (s09)**, de bout en bout — modèle à champs fixes, CRUD
du bureau, liste publique cachée par tag, fichier image sur la chaîne des fichiers de contenu,
remplacement de fichier « nouvelle clé → ligne → ancien fichier effacé ». Pour la **garde de
module**, les filtres de points d'entrée et l'e2e « module désactivé », le gabarit est **s35a**.
Pour une **image unique par association** remplaçable, le précédent est le **logo d'identité**
(`association-identity-service.ts`, colonne sur `organization`).

Chaîne `water_analysis`, fichier par fichier (tout ouvert) :

- Modèle `src/db/models/water-analysis-model.ts` : `id` uuid `uuid_generate_v4()`, `organization_id`
  NOT NULL FK `organization` cascade, champs fixes, `created_at`/`updated_at` `timestamptz`, index
  `(organization_id, sampled_on)`. Pas de colonne `status` (« une colonne que rien ne fait changer
  serait un état fantôme »).
- Repository `src/db/repositories/water-analysis-repository.ts` : `getDb()` partout ; `createWaterAnalysisDao`
  (id fourni par le service, car il entre dans les clés de fichier), `getWaterAnalysisByIdDao`,
  `updateWaterAnalysisDao` (pose `updatedAt: new Date()`), `deleteWaterAnalysisDao` (rend les clés via
  `returning`), `countWaterAnalysesDao`, `getWaterAnalysisPageByOrganizationDao`, ordre stable avec
  départage par `id`.
- Service `src/services/water-analysis-service.ts` : `import 'server-only'` ; ordre `safeParse` →
  `requireWaterAnalysisManager` (`canPerformAction(authUser, orgId, ActionIdConst.WATER_ANALYSIS_MANAGE)`
  sinon `AuthorizationError`) → contrôles de fichier par **signature binaire**
  (`validateContentFile(kind, bytes)`) cumulés **avant toute écriture** → écriture fichiers → DAO sous
  `withTenant` → nettoyage (`deleteFilesQuietly`, un échec d'effacement laisse un orphelin journalisé,
  jamais une opération en échec). Lecture publique **sans contrôle d'autorisation, délibérément**
  (`getPublicWaterAnalysesPageService`). `canManageWaterAnalysisService(orgId)` sert l'interface.
- Façade `src/services/facades/water-analysis-service-facade.ts` + intercepteur
  `interceptors/water-analysis-service-logger-interceptor.ts` (`createServiceInterceptor(…,
  {shouldLogDetails: () => false})` — les fichiers ne vont pas dans les journaux).
- DAL `src/app/dal/water-analysis-dal.ts` : `waterAnalysisListTag(orgId) = 'water-analysis:<id>'` ;
  lectures publiques **internes** `cache(async (orgId, …) => {'use cache'; cacheLife('hours');
  cacheTag(…); return facade(…)})` ; lectures bureau **non cachées** ;
  `canManageCurrentWaterAnalysisDal()` ; `waterAnalysisFileUrl(key) = contentFileUrl(key)`.
- Page publique `src/app/[locale]/(public)/analyses-eau/page.tsx` : `generateMetadata` via
  `publicPageMetadata` + `resolveFixedPageSeo({path, title}, association)` ; `requireCurrentTenantDal()` ;
  image en `<img>` brut (ratio d'origine inconnu, `max-h-[520px]`, `object-contain`, `loading="lazy"`,
  commentaire `eslint-disable-next-line @next/next/no-img-element` justifié).
- Pages bureau `src/app/[locale]/(bureau)/bureau/analyses-eau/{page,nouvelle/page,[id]/page}.tsx` ;
  refus s59 : `<BureauAccessDenied namespace="BureauActionDenied" />` après
  `canManageCurrentWaterAnalysisDal()` (`analyses-eau/page.tsx:74-79`).
- Server Actions `bureau/analyses-eau/actions.ts` : `requireCurrentTenantDal()` puis
  `requireActionAuth()` puis façade ; `updateTag(waterAnalysisListTag(tenant.id))` **après** succès ;
  `redirect()` **hors du `try`** (il lève `NEXT_REDIRECT`) ; refus rendu comme résultat, jamais levé ;
  messages via `getTranslations('BureauWaterAnalysisPage.errors')`. La date du jour est lue par
  l'action, passée au service.
- Formulaire `src/components/features/water-analysis/water-analysis-form.tsx` : `FileUpload`
  (`@/components/ui/file-upload`, l.37, l.378) + `<input type="file" accept=…>`.
- e2e `e2e/water-analysis.spec.ts` : publication, correction avec remplacement de fichier, membre
  simple refusé, absence chez l'autre association, RLS (l.564, l.596).

### 3. Fichiers sur le disque du VPS (ADR 004, ADR 015, ADR 023)

- Deux adaptateurs `local` via `createStorage('local', {...})`
  (`src/lib/files/storage/storage-factory`) :
  - **contenu** : `getContentFileStorage()` (`src/services/content-file-service.ts`, bucket `pages`,
    formats `png`/`webp`/`jpeg`/`pdf`, plafonds `PAGE_FILE_MAX_BYTES` = image 5 Mo, document 10 Mo,
    `src/services/types/domain/page-block-types.ts:223-226`) ;
  - **identité** : `getIdentityStorage()` (`association-identity-service.ts:50`, bucket `identity`).
- Clé de contenu : `buildContentFileKey(organizationId, scope, ownerId, slotId, format)`
  (`src/services/types/domain/content-file-types.ts`) →
  `{organizationId}/{portée}/{ownerId}/{slot}-{uuid}.{ext}` ; `ownerId` **doit être un UUID**, `slot`
  un nom fixe choisi par le code. Portées enregistrées : `ContentFileScopeConst` = `pages`, `news`,
  `board`, `water-analysis` + tableau `CONTENT_FILE_SCOPES` ; une portée inconnue lève.
- Lecture publique : `GET /api/files/[...key]` (`src/app/api/files/[...key]/route.ts` →
  `createContentFileGET()` dans `src/app/api/files/content-file-route.ts`) : tenant par domaine, clé
  validée par `isContentFileKeyAllowed(tenant.id, key, scopes)`, `Cache-Control: public,
  max-age=31536000, immutable` (un remplacement change la clé, donc l'URL). **La route ne connaît pas
  les modules.**
- Remplacement d'une image unique par association — précédent `replaceAssociationIdentityFileService(
  organizationId, kind, file)` (`association-identity-service.ts:118`) : `safeParse` → `canPerformAction`
  → validation → **nouvelle clé** → `upload` → mise à jour de la référence (si échec : effacer le
  nouveau fichier) → effacement de l'ancien (échec = orphelin journalisé). Colonne portée par
  `organization` (`identity_logo_key`).
- Redimensionnement (ADR 024) : `src/lib/files/resize-image.ts` (`resizeToSquareWebp`,
  `resizeToFitWebp`), utilisé par `board-member-service.ts` et `page-service.ts` ; **pas** par les
  affiches d'analyse d'eau (stockées telles quelles).

### 4. Inventaire des clés de fichier (s12c, ADR 045)

- Fichier : `src/lib/files/file-key-inventory.ts`. Format :
  `FILE_KEY_COLUMNS: readonly {table: string; column: string}[]` (neuf entrées aujourd'hui, dont
  `{table: 'water_analysis', column: 'poster_key'}`) ; `NOT_FILE_KEY_COLUMNS` (exclusions justifiées) ;
  `FILE_KEY_JSON_PATHS` (blocs de page). Convention : colonne suffixée `_key`
  (`FILE_KEY_COLUMN_SUFFIX`), « une clé par ligne au plus ». En-tête : « Toute story qui stocke un
  fichier complète ce module dans le même commit. »
- Garde unitaire `src/db/file-key-inventory.test.ts` : lit les `pgTable` de `src/db/models/` et
  **échoue** sur toute colonne `…_key` non déclarée (dans un sens comme dans l'autre).
- Test de restauration `e2e/backup-restore.spec.ts` : `referencedKeys()` (l.195) lit chaque
  `{table, column}` de l'inventaire sous bypass ; `seedFixture()` (l.254) **insère une ligne portant un
  fichier pour chaque famille et chacune des deux associations**, et le test (l.517-533) **exige** au
  moins une clé par famille et par association. ⇒ une nouvelle famille impose d'étendre
  `seedFixture` (insertion + nettoyage), sinon l'e2e échoue « aucune clé … pour … ».
- `docs/architecture.md:266-276` énumère les familles : à compléter.

### 5. Statuts — précédents et règle « rien en dur » (ADR 010)

- Statuts de **workflow produit** codés : `classified_ad_status` (pgEnum, `classified-ad-model.ts:17`),
  `news_status` (pgEnum), `incident_report.status` (**`text` fermé par le code** : `reported`,
  `in_progress`, `resolved`, `incident-report-model.ts:24`). Libellés dans `messages/fr.json`, badge
  composé selon `docs/design-system.md` §3.10 (ex. `ClassifiedAdStatusBadge`,
  `src/components/features/classified-ad/classified-ad-status-badge.tsx`).
- Valeurs **propres à une association** : jamais en dur (ADR 010 §1, AGENTS.md « Rien en dur ») —
  `organization_setting` (clé/valeur, registre en code, ADR 016) ou, pour une liste administrable,
  `association_category` (ADR 028 : `domain` en **`text`**, « ajouter une valeur sans migration »,
  plafond `MAX_CATEGORIES_PER_DOMAIN = 10`, écran BO réutilisable `ReportCategoriesManager`), avec
  données de départ créées à l'activation du module (ADR 081 §2, patron
  `createStartingCategoriesIfNoneTxnDao`, libellés lus par `t.raw(...)` dans `messages/fr.json`).
- Aucun précédent de « statut d'état » (non workflow) d'un objet du lotissement. s33 n'existe pas.

### 6. Droits du bureau (s03b, s37a, s37b, s59, ADR 018, ADR 080, ADR 081)

- Registre : `ActionIdConst` + `ACTION_REGISTRY` (`src/services/types/domain/action-registry-types.ts`,
  p. ex. `WATER_ANALYSIS_MANAGE: 'water.analysis.manage'` l.90, entrée l.244 `defaultRoles: ['owner',
  'board']` ; `CLASSIFIED_AD_MANAGE: 'annonce.manage'` l.204/l.312).
- Métadonnées exhaustives `ACTION_MATRIX: Readonly<Record<ActionId, ActionMatrixEntry>>`
  (`action-matrix-types.ts:60`) : `{group, module?, requires?}` ; l'action d'un module porte
  `module` (`[CLASSIFIED_AD_MANAGE]: {group: 'members', module: 'annonces'}`, l.83). Libellé obligatoire
  `BureauPermissionsPage.actions.<id_à_soulignés>.label` (`actionLabelKeyOf`, l.56 ; p. ex.
  `messages/fr.json:2494`).
- Décision : `canPerformAction(user, organizationId, actionId)`
  (`src/services/authorization/action-registry-authorization.ts:22`), synchrone, **ignore le module**.
  Filtrage des points d'entrée : `isActionInEnabledModule(matrix, actionId, enabledModules)`
  (`src/services/rules/action-permission-rules.ts:179`), appliquée par `buildPermissionMatrix` (l.140)
  et `listAllowedActionsService` (`src/services/action-permission-service.ts`, ~l.84-92).
- Le bureau peut perdre un droit par surcharge (s37a) → écran de refus s59 `<BureauAccessDenied
  namespace="BureauActionDenied" />` (`src/components/features/association/bureau-access-denied.tsx:27`).
- Pas de CASL pour ces domaines : le patron est le registre d'actions.

### 7. Navigation

- **Back-office** : `NAV_GROUPS` (non exportée, `src/components/features/association/bureau-sidebar.tsx:36`),
  groupe `siteGroup` (analyses d'eau l.55-58) ou `group` (annonces l.103-108) ; chaque entrée porte un
  `actionId` ; la barre reçoit `allowedActions` du layout `(bureau)` — déjà filtrées par module (ADR 081).
  Libellés `BureauIdentityPage.nav.*` (`messages/fr.json:2055-2073`).
- **Site public** : aucune entrée fixe dans l'en-tête ni le pied ; le menu est **entièrement composé
  par le bureau** (`menu_item`, ADR 021/078) : entrée de page ou **entrée libre** (chemin interne ou
  `https://`, `classifyLinkAddress`, `src/lib/helper/link-address.ts`). Le rendu public passe par
  `getPublicSiteNavigationService` → `toPublicMenuEntry` (`src/services/site-navigation-service.ts:92-118`),
  qui **ignore les modules** ; lecture cachée sous `siteNavigationTag(orgId)`
  (`src/app/dal/site-navigation-dal.ts`), tag **non invalidé** par l'activation d'un module.
- **Sitemap** `src/app/sitemap.ts` : `FIXED_PUBLIC_PATHS` (l.12-18), commentaire « Aucune n'est
  rattachée à un module activable » ; le gestionnaire lit déjà `getCurrentTenantDal()` (donc
  `enabledModules`).
- Slug `voirie` déjà réservé (`RESERVED_PAGE_SLUGS`, `page-block-types.ts:127`) : aucune page CMS ne
  peut prendre `/voirie` ; aucune route `/voirie` n'existe.
- Espace membre : hub `MemberSpace` (cartes ; patron promesse `undefined` quand le module est inactif,
  ADR 081). Aucune carte voirie aujourd'hui.

### 8. RLS, migrations, ADR

- Patron : migration de table **générée** (`pnpm db:generate`), puis migration **custom**
  (`drizzle-kit generate --custom`) `ENABLE` + `FORCE ROW LEVEL SECURITY` + policy `tenant_isolation`
  sur `organization_id` (gabarit exact : `drizzle/migrations/0093_classified_ad_rls.sql`). Dernières
  migrations : `0092_complex_nightmare.sql` (table) et `0093_classified_ad_rls.sql`. Modèle à
  enregistrer dans `src/db/models/db.ts`.
- `src/db/rls-inventory.test.ts` : toute table doit être classée dans `docs/architecture.md`
  (« Classement RLS des 62 tables », l.450-), décomptes compris (« Scopée par une policy RLS forcée —
  43 tables »).
- `e2e/backup-restore.spec.ts:122-128` découvre seul les tables à RLS forcée.
- Dernier ADR : **081** (`docs/decisions/081-module-activable-points-d-entree-filtres-et-donnees-de-depart.md`).
  Aucune branche ouverte n'en porte d'autre. Le suivant sera **082**.

### 9. e2e de référence

- Module désactivé : `e2e/classified-ads.spec.ts:648` (Marketing Pro) — absence de carte, de lien
  `a[href*=…]`, d'entrée de barre ; pour chaque route, **absence du contenu** (statut 200 sous Cache
  Components, ADR 013).
- Isolation : `e2e/classified-ads.spec.ts:708` (SQL direct sous `inTenantScope(ids.b, …)` : select,
  update, delete à 0 ligne ; puis `withAppRoleClient` sans scope à 0 ligne) ; `e2e/water-analysis.spec.ts:564`
  et `:596` (absence côté site, RLS).
- Résolution par domaine : `e2e/tenant-isolation.spec.ts:93-148` utilise la **sonde**
  `/modules/voirie` (200 + `module-actif` chez A, absent chez B), `/modules/vote`,
  `/modules/module-fictif` ; `e2e/legacy-routes.spec.ts:162-165`.
- Les aides e2e (`withAppRoleClient`, `inTenantScope`, `newBoardSession`) sont **recopiées dans chaque
  spec**, pas partagées (`e2e/association-settings.spec.ts:93`, `classified-ads.spec.ts:119-149`, …).

### 10. Design system (`docs/design-system.md`)

Composables : `badge` = statut, jamais une action (§2.1) et forme des statuts sans couleur nouvelle
(§3.10) ; `file-upload` (§2.1 : zone de dépôt + bouton, types et poids annoncés avant l'échec, pas de
zone au tactile) ; `progress` indéterminé pour un téléversement par Server Action ; **Image de
contenu** (§3.9 : largeur de colonne 68 ch, ratio d'origine, hauteur plafonnée à 520 px, contenue sur
bandeau `muted`, jamais rognée) ; `table` + cartes empilées sous 640 px (§3.5) ; états vide/erreur
(§3.2) ; « une entrée n'apparaît qu'avec son module » (§2.1, s35a) ; `<SortableList />` (§2.4) si
ordre manuel. **Manques probables** : un statut d'**état** (non workflow — « à remplacer » n'est ni
une étape ni une erreur) ; un plan de 520 px de haut peut être illisible (zoom / ouverture en grand
interdits ? une carte interactive l'est) ; liste publique en deux sections (chemins, portails). Aucun
design `docs/designs/s34*`.

## Anchor points

| Besoin | Où s'insérer |
| --- | --- |
| Modèle(s) | nouveau `src/db/models/<voirie>-model.ts` (patron `water-analysis-model.ts`) + `db.ts` ; migration générée + migration RLS custom (patron `0093`) ; classement dans `docs/architecture.md` |
| Plan (image) | colonne `…_key` (table dédiée ou autre, cf. questions) ; nouvelle portée dans `ContentFileScopeConst` / `CONTENT_FILE_SCOPES` (`content-file-types.ts`) ; `getContentFileStorage()` ; servie par `/api/files` via `contentFileUrl` |
| Inventaire sauvegarde | `FILE_KEY_COLUMNS` (`src/lib/files/file-key-inventory.ts`) + `seedFixture` de `e2e/backup-restore.spec.ts` + `docs/architecture.md:266-276` |
| Couches | repository `src/db/repositories/` (`getDb()`), service + validation `src/services/validation/` + types `src/services/types/domain/`, façade + intercepteur `src/services/facades/`, DAL `src/app/dal/` (tag `voirie:<orgId>` à la manière de `waterAnalysisListTag`) |
| Action réservée | `ActionIdConst` / `ACTION_REGISTRY` (défaut `['owner','board']`) / `ACTION_MATRIX` avec `module: 'voirie'` / libellé `BureauPermissionsPage.actions.<id>.label` |
| Garde de module | `requireEnabledModuleDal('voirie')` en tête de chaque `page.tsx` et `actions.ts` (public et bureau) + test statique sur le patron `src/app/[locale]/classified-ad-module-guard.test.ts` |
| Page publique | `src/app/[locale]/(public)/voirie/page.tsx` (slug déjà réservé ; patron `analyses-eau/page.tsx`) |
| Back-office | `src/app/[locale]/(bureau)/bureau/voirie/…` ; entrée `NAV_GROUPS` (`bureau-sidebar.tsx:36`) + `BureauIdentityPage.nav.*` — filtrée par module sans code (ADR 081) |
| Navigation publique | `toPublicMenuEntry` (`site-navigation-service.ts:92`) et/ou `FIXED_PUBLIC_PATHS` (`src/app/sitemap.ts:12`) — cf. questions |
| Messages | `messages/fr.json` : namespaces publics/bureau nouveaux ; libellé module l.1672-1677 |
| Seed de test | `enabled_modules` déjà prêt (`seed.ts:281`) ; données voirie : SQL dans le spec ou seed de test |

## Verified APIs / functions

- `requireEnabledModuleDal(moduleKey: string): Promise<TenantDTO>` — `src/app/dal/tenant-dal.ts:131`.
- `requireCurrentTenantDal()`, `getCurrentTenantDal()` — `src/app/dal/tenant-dal.ts`.
- `isModuleEnabled(enabledModules: readonly string[], moduleKey: string): boolean` — `src/lib/helper/tenant-helper.ts:36`.
- `isActionInEnabledModule(matrix: ActionMatrix, actionId: string, enabledModules: readonly string[]): boolean` — `src/services/rules/action-permission-rules.ts:179`.
- `canPerformAction(user, organizationId, actionId)` — `src/services/authorization/action-registry-authorization.ts:22`.
- `withTenant(organizationId, callback)`, `getDb()` — `src/db/tenant-scope.ts`.
- `buildContentFileKey(organizationId: string, scope: ContentFileScope, ownerId: string, slotId: string, format: PageFileFormat): string` — `content-file-types.ts`.
- `isContentFileKeyAllowed(organizationId, key, scopes?)`, `contentFileUrl(key)`, `CONTENT_FILE_ROUTE = '/api/files'` — idem.
- `validateContentFile(kind: 'image' | 'document', content: Uint8Array)` (réexport de `validatePageBlockFile`) → `{valid: true, format} | {valid: false, reason: 'size' | 'format', …}`.
- `getContentFileStorage(): StorageOperations` (`upload(file, key)`, `delete(key)`, `download(key)`) — `src/services/content-file-service.ts`.
- `createContentFileGET(scopes?)` — `src/app/api/files/content-file-route.ts:41`.
- `replaceAssociationIdentityFileService(organizationId, kind, file)` — `src/services/association-identity-service.ts:118` (précédent du remplacement d'une image unique).
- `resizeToFitWebp`, `resizeToSquareWebp` — `src/lib/files/resize-image.ts`.
- `createServiceInterceptor(methods, label, {shouldLogDetails})` — `src/services/facades/interceptors/create-service-interceptor.ts`.
- `publicPageMetadata`, `resolveFixedPageSeo({path, title}, association)` — `src/lib/seo/…` (utilisés par `analyses-eau/page.tsx`).
- `BureauAccessDenied({namespace})` — `src/components/features/association/bureau-access-denied.tsx:27`.
- `FileUpload` — `src/components/ui/file-upload` ; `Badge` — `src/components/ui/badge`.
- `FILE_KEY_COLUMNS`, `NOT_FILE_KEY_COLUMNS`, `FILE_KEY_JSON_PATHS` — `src/lib/files/file-key-inventory.ts`.
- `siteNavigationTag(orgId)`, `getPublicSiteNavigationDal(orgId)` — `src/app/dal/site-navigation-dal.ts`.
- `classifyLinkAddress(raw)` — `src/lib/helper/link-address.ts`.
- `updateOrganizationModulesService(organizationId, enabledModules)` — `src/services/organization-service.ts:753` ; `updateOrganizationModulesAction` — `src/app/[locale]/admin/organizations/actions.ts:268`.

## Traps & constraints

1. **« La page n'existe pas » rend un 200, pas un 404.** Sous Cache Components, `notFound()` part
   après le début de la réponse (ADR 013, prouvé par `tenant-isolation.spec.ts`). L'e2e prouve
   l'**absence du contenu**, jamais le statut (patron `classified-ads.spec.ts:662-675`). Ne pas écrire
   `expect(status).toBe(404)`.
2. **`generateMetadata` n'est pas gardée** dans les pages de module existantes
   (`bureau/annonces/page.tsx:28-38`) : sur une page publique désactivée, le titre « Voirie » pourrait
   sortir dans `<title>` si la garde n'y est pas aussi. À trancher au plan.
3. **`/api/files` ignore les modules** : après désactivation, le plan reste téléchargeable par son URL
   (clé non devinable, `immutable`). Ni la page ni un lien n'y mènent ; à accepter ou à traiter.
4. **Menu public : le piège annoncé par l'ADR 078.** Le seul moyen pour un visiteur d'atteindre
   `/voirie` est une **entrée libre** du menu créée par le bureau. Désactiver le module la laisse
   affichée (ADR 078, « À surveiller » : un filtre « vit hors du cache de navigation ou ajoute
   `siteNavigationTag` aux invalidations de l'activation d'un module »). `updateOrganizationModulesAction`
   n'invalide que `TENANT_CACHE_TAG`. Un lien vers `/voirie` dans le **pied de page** (Markdown libre)
   ou un **bloc de page** n'est filtrable par rien.
5. **Sitemap** : `/voirie` ne peut pas entrer dans `FIXED_PUBLIC_PATHS` tel quel (servie à toutes) ;
   le commentaire l.9-11 dit « aucune n'est rattachée à un module ».
6. **Inventaire s12c — deux tests cassent** sans déclaration : `file-key-inventory.test.ts` (unitaire)
   dès qu'une colonne `…_key` apparaît, et `backup-restore.spec.ts` (e2e) si `seedFixture` ne pose pas
   un fichier de la nouvelle famille **chez les deux associations** (y compris Marketing Pro, module
   inactif — la RLS est contournée par le fixture). Une clé logée dans `organization_setting.value` ne
   serait **vue par aucun des deux** (pas de suffixe `_key`) : à éviter ou à déclarer autrement.
7. **Nouvelle portée de fichier** : `buildContentFileKey` lève sur une portée absente de
   `CONTENT_FILE_SCOPES`, et `ownerId` doit être un UUID (l'id d'une ligne ou celui de l'association,
   pas un nom).
8. **Remplacement du plan** : ordre imposé par les précédents — nouvelle clé écrite → référence mise à
   jour → ancien fichier effacé ; si la mise à jour échoue, effacer le nouveau. Une nouvelle clé change
   l'URL, donc le cache `immutable` ne sert jamais l'ancienne image ; la liste publique doit, elle,
   être invalidée (`updateTag`) après succès.
9. **Logger et `'use cache'`** : aucun appel direct à `logger` dans la fonction cachée du DAL (les
   intercepteurs de façade y passent déjà, patron accepté de `water-analysis-dal.ts`) ; pas de
   `new Date()` dans le scope caché (le DAO de mise à jour la pose, hors cache). Si une erreur de
   prerender pointe une page sans rapport, vérifier le logger d'abord.
10. **Façade obligatoire**, service sans import de façade ; présentation sans type de `src/db/` (DTO
    dans `src/services/types/domain/`).
11. **Garde de module partout** : page publique, pages bureau **et** chaque `actions.ts` ;
    `canPerformAction` ne protège pas un module désactivé. Test statique à écrire (patron
    `classified-ad-module-guard.test.ts`, qui ne couvre que `annonces`).
12. **Sonde `/modules/[module]`** : `tenant-isolation.spec.ts:93-104` prouve la résolution par `Host`
    **avec** `/modules/voirie`. La retirer (ou la retirer pour `voirie`) casse ce test et
    `legacy-routes.spec.ts:162` ; s33 n'est pas livrée (D13 de s35a : retrait avec le dernier module).
13. **Ne pas fusionner avec Eau** : aucune réutilisation de `water_analysis` ni de ses types ; réutiliser
    la **chaîne** de fichiers de contenu est permis (elle sert déjà quatre domaines).
14. **Données client** : le PDF est hors git et le dépôt est public. Recopier les noms de chemins dans
    `seed.ts` (versionné) les publierait ; et `seed.ts` **refuse la production** (`NODE_ENV ===
    'production'`, l.34) — le seed ne mettra rien chez La Fourche.
15. **Plafond d'image** 5 Mo (`PAGE_FILE_MAX_BYTES.image`) ; un plan scanné peut le dépasser. Formats
    `png`/`webp`/`jpeg` seulement (pas de PDF ni de SVG). Limite du serveur web devant l'appli (s12b)
    à vérifier en même temps (`docs/architecture.md:262-265`).
16. **Décomptes de `docs/architecture.md`** (62 tables, 43 scopées) tenus par `rls-inventory.test.ts`.
17. Le JSDoc de l'ADR 069 (l.71-72) attribue à « s34 » la publication du PV de vote : c'est s33 ;
    sans effet sur s34.
18. **Tests** : `pnpm test --run` (jamais le watch) ; montage 9p lent (timeouts de workers vitest
    possibles — valider sur copie locale, un timeout n'est pas un vert) ; e2e en CI GitHub seulement.
    Migrations : jamais de SQL à la main hors `--custom`, jamais d'édition du journal.

## Open questions

1. **Liste des statuts** : fermée par le code (pgEnum ou `text` fermé, libellés dans
   `messages/fr.json`, comme les workflows) ou administrée par l'association (« rien en dur », ADR 010 —
   p. ex. domaine de `association_category` avec statuts de départ créés à l'activation, ADR 081 §2) ?
   Et quels statuts (ni la story, ni le PRD, ni le CDCT ne les nomment ; les exemples du CDCT sont des
   messages) ? Mêmes statuts pour chemins et portails ?
2. **Une table avec discriminant (`kind` chemin/portail) ou deux tables ?** Un portail est-il rattaché
   à un chemin (FK) ? Le document source compte parfois deux portails par ligne, désigne un côté de
   chemin ou une zone, et ses intitulés ne recoupent pas exactement la liste des chemins — une FK
   semble fragile, un libellé libre suffit peut-être.
3. **Ordre d'affichage** : alphabétique, ordre manuel (`rank` + `<SortableList />`, patron
   `board_member`), ou par statut ? Pagination (une quarantaine de chemins) ?
4. **Où vit la clé du plan** : colonne sur `organization` (précédent du logo, mais une colonne de module
   sur la table des associations), table dédiée à une ligne par association sous RLS, ou
   `organization_setting` (invisible de l'inventaire s12c) ? Un seul plan par association, ou un plan
   facultatif (page sans plan tant que le bureau n'en a pas déposé) ? Suppression du plan sans
   remplacement ?
5. **Texte alternatif du plan** : saisi par le bureau (obligatoire comme le bloc image, §4) ou dérivé
   (« Plan des voiries de {association} ») ?
6. **Lien libre du menu public vers `/voirie` quand le module est désactivé** (ADR 078 « À
   surveiller ») : le filtrer (et alors sous quel cache : passer `enabledModules` dans la clé, ou
   ajouter `siteNavigationTag` aux invalidations de l'activation) ou l'accepter comme s35a l'a fait pour
   l'espace membre ? Le critère 4 dit « aucune navigation n'y renvoie », et le menu est le **seul**
   chemin public vers la page.
7. **Sitemap** : y ajouter `/voirie` seulement quand le module est actif ?
8. **Plan accessible par `/api/files` après désactivation** : acceptable (URL non devinable, aucun
   lien) ou à refuser (la route devrait connaître la portée du module) ?
9. **Message libre** : longueur maximale ? Retours à la ligne conservés ? Date de dernière mise à jour
   affichée au public ?
10. **Seed / données de La Fourche** : seed de test avec des noms **fictifs** (dépôt public), et saisie
    par le bureau en production — ou un script d'exploitation lisant un fichier hors git ? Données de
    départ à l'activation (ADR 081 §2) pertinentes ici ?
11. **Redimensionnement du plan** à l'écriture (ADR 024, strip EXIF) ou fichier servi tel quel (patron
    affiche d'eau) ? Un plan détaillé réduit peut devenir illisible ; ouverture du plan en taille
    réelle (lien vers le fichier) permise, sachant que la carte interactive est exclue ?
12. **Sonde `/modules/[module]`** : la conserver (s33 n'est pas livrée) ou la retirer pour `voirie`
    avec adaptation de `tenant-isolation.spec.ts` ?
13. **Une action `voirie.manage`** (chemins, portails et plan) rattachée à `module: 'voirie'`, groupe
    `site` — ou deux actions (plan distinct) ? Défaut `['owner', 'board']` comme les autres ?
14. **Carte dans l'espace membre** : la story dit « visiteur ou membre » ; la page publique suffit-elle,
    ou faut-il une carte du hub (patron promesse `undefined`) ?
15. **Design** : forme d'un statut d'**état** (non workflow) et d'un plan plus haut que 520 px — manques
    à porter en `/ks-design`, pas à improviser. Libellé d'administration l.1677 (« Signalements et
    suivi… ») à corriger ?

## Arbitrages (orchestrateur, 7 décembre 2026)

Tranchés par l'utilisatrice :

- **Q1 — Statuts** : liste **administrée par l'association** (ADR 010, précédent des catégories
  d'annonces, ADR 081 §2), mêmes statuts pour chemins et portails. Statuts de départ créés à
  l'activation, dans cet ordre : **Bon état, À réparer, Travaux en cours, À remplacer, Fait**. Badge
  neutre, sans couleur par statut (pas de sémantique codée sur un libellé administrable).
- **Q3 — Ordre** : **ordre manuel** par le bureau (`rank` + `<SortableList />`, patron
  `board_member`), en deux sections : chemins d'abord, puis portails. Pas de pagination.
- **Q10 — Données de La Fourche** : **saisie par le bureau** en production ; seed de test à noms
  **fictifs**. Aucun script d'import, aucune donnée client dans le dépôt.

Tranchés par les critères de la story (pas d'arbitrage nécessaire) :

- **Q6, Q7** — critère 4 « aucune navigation n'y renvoie » : le lien du menu public et l'entrée du
  sitemap sont **filtrés** quand le module est désactivé.
- **Q14** — la story vise « visiteur ou membre » via la page publique : pas de carte dans l'espace
  membre.

Les autres questions (Q2, Q4, Q5, Q8, Q9, Q11, Q12, Q13, Q15) sont techniques : le plan les tranche,
avec un ADR si le choix est structurel.
