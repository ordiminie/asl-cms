---
validated: yes
---

# Plan — Story s34-module-voirie

Branch: `feature/s34-module-voirie`, créée depuis `main` à jour (vérifier `origin/main..main` vide avant
de brancher). Ne pas embarquer `docs/logs/`. Le commit de story embarque la recherche
(`docs/research/s34-module-voirie.md`), le design (`docs/designs/s34-module-voirie.md` + `.html`), ce plan
et les ADR 082 et 083. Les migrations peuvent faire l'objet d'un second commit (revert isolé) ; la revue
arrive au ship.

Sources : `docs/research/s34-module-voirie.md` (section « Arbitrages » qui fait foi),
`docs/designs/s34-module-voirie.md` (+ `.html`, référence visuelle seulement ; écrans A à F), ADR 002/003
(RLS), ADR 004/023 (fichiers de contenu), ADR 007 (modèles à champs fixes), ADR 010 (rien en dur,
modules), ADR 018 et 080 (registre d'actions), ADR 024 (redimensionnement), ADR 028 (catégories
génériques), ADR 045 (inventaire des clés de fichier), ADR 078 (menu libre), ADR 081 (module activable),
**ADR 082** (nouveau : modèle de la voirie et stockage du plan), **ADR 083** (nouveau : menu et sitemap
filtrés par module, hors du cache).

Gabarits de code : `water_analysis` (s09) pour la chaîne modèle → service → DAL → page publique cachée et
le fichier de contenu ; `board_member` (s06) pour le rang et `<SortableList />` ; s35a pour la garde de
module, son test statique, les données de départ à l'activation et l'e2e « module désactivé ».

## Target story

**En tant que** visiteur ou membre **je veux** consulter l'état des chemins et des portails **afin de**
savoir ce qui est en travaux ou à remplacer. Complexité annoncée : 2.

1. Le bureau crée et modifie des chemins et des portails, chacun avec un statut et un message libre.
2. La page publique du module affiche la liste avec statut et message, plus le plan des voiries
   téléversé par le bureau.
3. Le plan est une image statique téléversée en back-office ; le remplacer met à jour la page.
4. Le module se désactive par tenant : désactivé, la page n'existe pas et aucune navigation n'y
   renvoie.

## Décisions

### Arbitrages de l'utilisatrice (recherche, 7 décembre 2026)

- **D1 — Statuts administrés par l'association** (ADR 010), mêmes statuts pour chemins et portails ;
  statuts de départ créés à l'activation, dans cet ordre de saisie : « Bon état », « À réparer »,
  « Travaux en cours », « À remplacer », « Fait ». Badge **neutre** unique, aucune couleur par statut.
- **D2 — Ordre manuel** par le bureau (`rank` + `<SortableList />`), deux sections : chemins puis
  portails. Pas de pagination.
- **D3 — Données de La Fourche saisies par le bureau** en production ; seed de test à noms **fictifs** ;
  aucun script d'import, aucune donnée client dans le dépôt.
- **D4 — Critère 4 étendu au site public** : l'entrée libre du menu vers `/voirie` et l'entrée du
  sitemap disparaissent quand le module est désactivé.
- **D5 — Pas de carte dans l'espace membre** : la page publique sert visiteurs et membres.

### Choix structurels (ADR 082, ADR 083)

- **D6 — Une table `voirie_item`** à discriminant `kind` (`pgEnum` `voirie_item_kind` : `path`,
  `gate`) : `id`, `organization_id` (NOT NULL, cascade), `kind`, `name`, `status_id` (NOT NULL → 
  `association_category`, `RESTRICT`), `message` (nullable), `rank`, `created_at`, `updated_at`. Index
  `(organization_id, kind, rank)`, sans unicité du rang (précédent `board_member`). Aucun lien portail →
  chemin. (Q2.)
- **D7 — Statuts = domaine de catégories** `CategoryDomainConst.VOIRIE_STATUS = 'voirie_status'`
  (ADR 028, sans migration ; plafond 10, `ReportCategoriesManager` réutilisé).
- **D8 — Plan dans une table `voirie_plan`**, une ligne par association : `organization_id` (clé
  primaire, cascade), `image_key`, `byte_size`, `uploaded_at`. Pas de ligne = pas de plan. Portée de
  fichier `voirie` (`ContentFileScopeConst.VOIRIE`), clé `buildContentFileKey(orgId, 'voirie', orgId,
  'plan', format)`. Colonne déclarée dans `FILE_KEY_COLUMNS` et posée par le `seedFixture` de
  `e2e/backup-restore.spec.ts` pour les deux associations. (Q4.)
- **D9 — Menu et sitemap filtrés hors du cache** : `MODULE_PUBLIC_PATHS` (`voirie: ['/voirie']`) + règle
  pure `isPublicPathInEnabledModules`, appliquées dans `getCurrentPublicSiteNavigationDal` (après la
  lecture cachée, avec `tenant.enabledModules`) et dans `src/app/sitemap.ts`. Le cache de navigation
  n'est pas touché. (Q6, Q7.)

## Choix tranchés au plan

1. **Une seule action** `voirie.manage` (`ActionIdConst.VOIRIE_MANAGE`, `defaultRoles: ['owner',
   'board']`), `ACTION_MATRIX` : `{group: 'site', module: 'voirie'}`, rangée après
   `WATER_ANALYSIS_MANAGE` ; elle garde éléments, ordre, plan et statuts. Libellé
   `BureauPermissionsPage.actions.voirie_manage.label`. (Q13.)
2. **Description du plan déduite** : `alt` « Plan des voiries de {association} », rien à saisir (forme
   s06, design décision 6). (Q5.)
3. **Plan stocké tel quel**, sans redimensionnement (ADR 082 §3 ; précédent de l'affiche d'eau) ; PNG,
   JPEG ou WebP validés par signature binaire. (Q11.)
4. **Plafond du plan : 5 Mo** (`PAGE_FILE_MAX_BYTES.image`, constante existante) ; la consigne affichée
   lit la constante. Pas de PDF ni de SVG. L'enveloppe des Server Actions (10 Mo) le couvre déjà. (Design
   décision 7, trap 15.)
5. **Fichier du plan après désactivation** : reste servi par `/api/files` à qui connaît sa clé (non
   devinable, aucun lien) ; route inchangée (ADR 082, Conséquences). (Q8.)
6. **Plafonds de saisie** : nom 1 à 80 caractères, message 0 à 500, retours à la ligne conservés
   (rendus `whitespace-pre-line`) ; constantes de limite de saisie dans `voirie-types.ts`, comme
   `REPORT_DESCRIPTION_MAX_LENGTH`. (Q9.)
7. **Aucune date publique** sur un élément (design décision 5) ; le bureau voit « Déposé le … » pour le
   plan seulement.
8. **Retirer le plan sans le remplacer : non livré** (hors critères ; le bureau le remplace). Ajout
   trivial plus tard si le besoin apparaît (design décision 4).
9. **Ordre des statuts dans le `select`** : ordre des noms, celui de `listActiveCategoriesDao` et de
   l'écran des statuts (les statuts de départ sont insérés dans une transaction, `created_at` identique :
   l'ordre de saisie ne se relit pas). (Design décision 2.)
10. **Rangs** (ADR 082, Conséquences) : création en fin de sa liste ; changement de `kind` = fin de
    l'autre liste + renumérotation de la liste quittée, dans une transaction ; suppression +
    renumérotation sans trou, dans une transaction ; réordonnancement d'**une** liste, refusé si l'ordre
    reçu n'est pas exactement l'ensemble des éléments de ce `kind` de l'association.
11. **Statut d'un autre domaine ou d'une autre association** refusé par le service (`ValidationError`),
    lu sous le tenant parmi les catégories **actives** du domaine `voirie_status`.
12. **Cache public** : tag `voirieTag(orgId) = 'voirie:<orgId>'`, lecture publique en `'use cache'`
    (`cacheLife('hours')`), sans contrôle d'autorisation (délibéré, patron
    `getPublicWaterAnalysesPageService`) ; `updateTag(voirieTag)` après **chaque** mutation réussie :
    élément, ordre, plan **et statuts** (renommer ou supprimer un statut change la page).
13. **`generateMetadata` gardée** : `requireEnabledModuleDal('voirie')` aussi dans `generateMetadata` de
    `/voirie` (trap 2) ; aucun titre « Voirie » pour un module désactivé.
14. **Sonde `/modules/[module]` conservée** : `tenant-isolation.spec.ts` et `legacy-routes.spec.ts` s'en
    servent encore (`vote`, `module-fictif`) ; elle part avec s33, dernier module. Aucun e2e existant
    modifié pour elle. (Q12.)
15. **Libellé d'administration corrigé** : `messages/fr.json` l.1677 « Signalements et suivi… » devient
    « État des chemins et des portails, et plan des voiries. » (les signalements sont s10).
16. **Design system** : les cinq manques du design (statut administrable à forme unique §3.10, plan au-delà
    de 520 px selon l'arbitrage A1, liste publique en sections ordonnées §3, deux `<SortableList />` sur
    une page §2.4, entrée de barre filtrée par module et entrée libre du menu public filtrée §2.1) sont
    composés comme le design les décrit et inscrits dans `docs/design-system.md` dans le commit de story.

## Arbitrages

**Tranchés par l'utilisatrice le 7 décembre 2026, à la validation du plan : option (a) retenue pour A1, A2 et A3.**

- **A1 — « Ouvrir le plan en taille réelle »** (design, manque 2). Options : (a) lien texte sous l'image,
  poids écrit (« Ouvrir le plan en taille réelle (PNG, 1,8 Mo) »), vers le fichier lui-même, même onglet ;
  (b) `dialog` d'agrandissement — composant « visionneuse » absent du design system (§9), donc manque à
  combler, refusé hors design ; (c) rien, plan plafonné à 520 px. **Recommandé : (a)** — le plan est
  stocké tel quel (choix 3), un plan détaillé est illisible à 520 px, et un lien vers une image n'est ni
  une carte interactive ni un plan cliquable.
- **A2 — Supprimer un statut encore porté par des éléments** (design, décision 3). Options : (a) **refus
  tant qu'il sert** : l'`alert-dialog` dit combien d'éléments le portent et invite à les changer d'abord ;
  le service générique refuse la suppression pour le domaine `voirie_status` quand le compteur d'usage
  n'est pas nul (`CategoryInUseError`, rendue comme résultat par l'action) ; (b) suppression logique
  permise (ADR 028) : les éléments gardent le nom du statut supprimé, publiquement, et le formulaire
  impose d'en choisir un actif à la modification (patron s35a choix 4). **Recommandé : (a)** — sur une
  page publique d'état, un statut que le bureau a supprimé ne doit pas rester affiché.
- **A3 — Message facultatif** (design, décision 1). Le critère dit « un statut et un message libre ».
  Options : (a) facultatif — un « Bon état » n'a rien à dire, l'élément s'arrête au badge ; (b)
  obligatoire. **Recommandé : (a)**.

## Tasks (ordered)

1. [x] **Modèles, migrations et inventaires.** `src/db/models/voirie-item-model.ts` et
       `voirie-plan-model.ts` (D6, D8), enregistrés dans `src/db/models/db.ts`. `pnpm db:generate`
       (tables, énuméré, FK, index), puis `pnpm exec drizzle-kit generate --custom --name=voirie_rls`
       pour `ENABLE` + `FORCE ROW LEVEL SECURITY` + policy `tenant_isolation` sur les deux tables (texte
       calqué sur `0093_classified_ad_rls.sql`). Jamais de SQL hors `--custom`, jamais d'édition du
       journal. Tables classées dans `docs/architecture.md` (64 tables, 45 scopées). Inventaire de
       fichiers : `{table: 'voirie_plan', column: 'image_key'}` dans `FILE_KEY_COLUMNS` ; portée
       `ContentFileScopeConst.VOIRIE = 'voirie'` + `CONTENT_FILE_SCOPES` ; liste des familles de
       `docs/architecture.md` (l.266-276) complétée. **Vérif** : `voirie-item-model.test.ts` et
       `voirie-plan-model.test.ts` (colonnes, FK `RESTRICT` du statut, cascade, clé primaire du plan,
       index) ; `src/db/rls-inventory.test.ts` rouge tant que les tables ne sont pas forcées **et**
       classées, vert ensuite ; `src/db/file-key-inventory.test.ts` rouge sans la déclaration, vert
       ensuite ; test de `buildContentFileKey` / `isContentFileKeyAllowed` sur la portée `voirie`.

2. [x] **Repository.** `src/db/repositories/voirie-repository.ts`, tout via `getDb()` :
       `listVoirieItemsDao(organizationId)` (jointure statut : nom, **sans** filtre `deleted_at` ; ordre
       `kind`, `rank`, départage `id`), `getVoirieItemByIdDao(id)`, `createVoirieItemAtEndTxnDao` (rang =
       nombre d'éléments du `kind`), `updateVoirieItemTxnDao` (changement de `kind` : fin de l'autre liste
       et renumérotation de la liste quittée ; pose `updatedAt`), `deleteVoirieItemAndRenumberTxnDao`,
       `reorderVoirieItemsTxnDao(organizationId, kind, orderedIds)`, `countVoirieItemsByStatusDao
       (organizationId)`, `getVoiriePlanDao(organizationId)`, `replaceVoiriePlanTxnDao` (verrou de la
       ligne, upsert, rend l'ancienne clé). **Vérif** : tests du SQL généré (précédent
       `board-member-repository` et `classified-ad-repository.test.ts`) — tri, renumérotation, filtre
       `kind` + organisation de l'ordre, upsert du plan qui rend l'ancienne clé.

3. [x] **Action, domaine de statuts, statuts de départ et seed.** `ActionIdConst.VOIRIE_MANAGE =
       'voirie.manage'` dans `ACTION_REGISTRY` (`owner`, `board`) ; `ACTION_MATRIX` (choix 1) ; libellé
       `BureauPermissionsPage.actions.voirie_manage.label`. `CategoryDomainConst.VOIRIE_STATUS` +
       `CATEGORY_DOMAINS` ; lignes de `MANAGE_ACTION_OF_DOMAIN` et `USAGE_COUNTS_OF_DOMAIN`
       (`countVoirieItemsByStatusDao`). **A2 (défaut a)** : `deleteAssociationCategoryService` refuse,
       pour `voirie_status` seulement, un statut dont le compteur d'usage n'est pas nul
       (`CategoryInUseError` dans `category-errors.ts`) ; les autres domaines inchangés. Statuts de départ :
       `messages/fr.json` `VoirieStartingStatuses.names` (les cinq, D1) ; `createModuleStartingDataIfNone`
       (`organization-service.ts`) généralisé à une table module → `{domain, namespace}` (`annonces` et
       `voirie`), même DAO idempotente `createStartingCategoriesIfNoneTxnDao`. Seed : `techcorp-solutions`
       (module actif) reçoit les cinq statuts lus depuis `messages/fr.json` et des éléments **fictifs**
       (au moins deux chemins et un portail, statuts variés, un sans message) ; `marketing-pro` (module
       inactif) un statut et un élément à son nom propre, pour l'isolation ; aucun plan au seed (pas de
       fichier). **Vérif** : `action-registry-types.test.ts`, `action-matrix-types.test.ts` (libellé
       obligatoire, module `voirie` asserté ; l.94 inchangé) ; `association-category-service.test.ts`
       (bureau gère `voirie_status`, membre refusé, plafond, suppression d'un statut porté refusée pour
       `voirie_status` et permise ailleurs) ; test de l'activation (`voirie` → DAO avec les cinq noms et le
       domaine `voirie_status` ; `annonces` inchangé ; aucun module → rien) ; test des messages (≤ 10,
       chaque nom ≤ `CATEGORY_NAME_MAX_LENGTH`, sans doublon) ; `tenant-categories-seed.test.ts` étendu.

4. [x] **Types, validation et règles.** `src/services/types/domain/voirie-types.ts` (`kind`, plafonds,
       DTO : élément public `{id, name, statusName, message}`, page publique `{plan: {url, format,
       byteSize} | null, paths, gates}`, élément du bureau avec `statusId` et `rank`, plan du bureau avec
       `uploadedAt`) ; `src/services/validation/voirie-validation.ts` (élément : `kind` dans l'énuméré,
       nom non blanc ≤ 80, statut uuid, message ≤ 500, espaces seuls = absent ; ordre : `kind` + ids uuid
       sans doublon) ; règles pures `src/services/rules/voirie-rules.ts` (regroupement en chemins puis
       portails, ordre reçu = exactement l'ensemble du `kind`). **Vérif** : tests de validation (nom vide,
       message de 501 caractères, `kind` inconnu, champ `organizationId` glissé ignoré) et des règles
       (sections, ordre incomplet ou mêlé refusé).

5. [x] **Service et façade.** `src/services/voirie-service.ts` (`import 'server-only'`) + façade
       `facades/voirie-service-facade.ts` + intercepteur (`shouldLogDetails: () => false`, les fichiers ne
       vont pas dans les journaux) :
       - `getPublicVoirieService(organizationId)` — **sans contrôle d'autorisation**, délibéré ;
       - sous `voirie.manage` (garde commune qui lève `AuthorizationError`) :
         `getVoirieForBureauService`, `getVoirieItemForBureauService`, `createVoirieItemService`,
         `updateVoirieItemService`, `deleteVoirieItemService`, `reorderVoirieItemsService`,
         `replaceVoiriePlanService(organizationId, file)` (ordre : `safeParse` → droit →
         `validateContentFile('image', bytes)` → nouvelle clé → `upload` → `replaceVoiriePlanTxnDao` ;
         échec de la ligne → effacer le nouveau fichier ; succès → effacer l'ancien, échec = orphelin
         journalisé), `listVoirieStatusesService` (statuts actifs pour le formulaire),
         `canManageVoirieService`.
       Tout sous `withTenant`. **Vérif** (DAO et stockage mockés, par rôle : invité, membre, bureau,
       présidence, SuperAdmin, bureau privé du droit par surcharge) : création en fin de liste (critère
       1) ; modification de statut et de message (critère 1) ; statut d'un autre domaine ou supprimé
       refusé (choix 11) ; ordre étranger refusé ; plan refusé (format, 5 Mo) **avant** toute écriture ;
       remplacement : nouvelle clé écrite, ancienne effacée après la ligne, nouvelle effacée si la ligne
       échoue (critère 3) ; lecture publique sans session, chemins puis portails dans l'ordre du bureau
       (critère 2).

6. [x] **Page publique `/voirie`.** DAL `src/app/dal/voirie-dal.ts` : `voirieTag(orgId)`, lecture
       publique interne `cache(async (orgId) => {'use cache'; cacheLife('hours'); cacheTag(…); …})` (aucun
       `logger`, aucune horloge dans le scope), lectures du bureau non cachées,
       `canManageCurrentVoirieDal()`, `voiriePlanUrl(key) = contentFileUrl(key)`. Page
       `src/app/[locale]/(public)/voirie/page.tsx` : `requireEnabledModuleDal('voirie')` en tête du
       composant **et** de `generateMetadata` (choix 13), SEO via `publicPageMetadata` +
       `resolveFixedPageSeo({path: '/voirie', title}, association)` ; écran B : `h1`, phrase, section
       « Plan des voiries » (image de contenu §3.9, `<img>` brut justifié comme `analyses-eau`, `alt`
       déduit, `loading="lazy"`) + **A1 (défaut a)** lien « Ouvrir le plan en taille réelle » avec format
       et poids ; sections « Chemins » puis « Portails » (nom, badge neutre, message `whitespace-pre-line`
       — absent sans message) ; une section vide est omise, la page sans rien affiche l'état vide B2.
       Composants `src/components/features/voirie/` (liste publique, badge de statut neutre). Libellés
       `VoiriePage`. **Vérif** : tests de page/composants (B1 complet, sans plan, sans portail, vide,
       message multiligne, élément sans message, `alt`, lien du plan avec poids, aucune action ni date) ;
       `generateMetadata` et page avec module inactif → `notFound` avant toute lecture.

7. [x] **Menu public et sitemap filtrés par module (ADR 083).** `MODULE_PUBLIC_PATHS` dans
       `organization-types.ts` ; règle pure `isPublicPathInEnabledModules(href, enabledModules)` dans
       `src/services/rules/` ; appliquée dans `getCurrentPublicSiteNavigationDal` (après la lecture
       cachée) et dans `src/app/sitemap.ts` (adresses des modules actifs ajoutées aux chemins fixes ;
       commentaire de `FIXED_PUBLIC_PATHS` mis à jour). **Vérif** : tests de la règle (`/voirie`,
       `/voirie/x`, `/voirie?a#b` retirés module inactif, gardés actif ; `/voirie-ancienne`, `/`,
       `https://…`, `/actualites` toujours offerts) ; test de la DAL (entrée libre `/voirie` filtrée selon
       `enabledModules`, les autres intactes) ; test du sitemap (présence de `/voirie` selon le module,
       chemins fixes inchangés).

8. [x] **Bureau : liste, ordre et plan.** Page `src/app/[locale]/(bureau)/bureau/voirie/page.tsx`
       (garde de module d'abord ; refus s59 `<BureauAccessDenied namespace="BureauActionDenied" />` sans le
       droit) : écran C — barre d'outils (« Gérer les statuts », « Ajouter un chemin ou un portail »),
       carte « Plan des voiries » (aperçu, `meta` « Déposé le … · PNG · 1,8 Mo », `file-upload` +
       `progress` indéterminée, états D : sans plan, envoi, échec dans la carte, succès), cartes
       « Chemins (n) » et « Portails (n) » = deux `<SortableList />` indépendantes (annulation et
       `aria-live` propres à chaque liste), ligne avec badge neutre et « Modifier » ; `alert` de succès au
       retour du formulaire (paramètre de requête, patron s09). Server Actions
       `bureau/voirie/actions.ts` : `reorderVoirieItemsAction`, `replaceVoiriePlanAction` —
       `requireEnabledModuleDal('voirie')` d'abord, `requireActionAuth`, façade, `updateTag(voirieTag)`
       après succès, refus rendus comme résultats, messages `getTranslations('BureauVoiriePage.errors')`.
       Entrée « Voirie » dans `NAV_GROUPS` (groupe « Le site », après « Analyses d'eau », sans icône,
       `matchesSubroutes`, `actionId: VOIRIE_MANAGE`) + `BureauIdentityPage.nav.voirie`. Libellés
       `BureauVoiriePage`. **Vérif** : tests de page (C1, C2 vide, refus d'accès, consigne « 5 Mo » lue de
       la constante) ; tests d'action (succès + `updateTag`, plan trop lourd, ordre refusé, module inactif
       → `notFound` avant tout service) ; `bureau-sidebar.test.tsx` mis à jour sciemment (entrée présente
       avec l'action, absente sans).

9. [x] **Bureau : formulaire, suppression et statuts.** Pages `bureau/voirie/nouveau/page.tsx` et
       `bureau/voirie/[id]/page.tsx` (garde de module ; élément introuvable → retour à la liste avec
       `alert` `destructive`) ; composant client `VoirieItemForm` (RHF + Zod, schéma client traduit
       `voirie-form-validation.ts` ; `radio-group` type, `input` + compteur 80, `select` statut, `textarea`
       + compteur 500, **A3 (défaut a)** message facultatif ; états E1 à E4) ; suppression E3 par
       `alert-dialog`. Actions dans `bureau/voirie/actions.ts` : `createVoirieItemAction`,
       `updateVoirieItemAction` (redirection **hors du `try`**), `deleteVoirieItemAction`. Statuts :
       `bureau/voirie/statuts/{page,actions}.tsx` sur le patron `bureau/annonces/categories/` —
       `ReportCategoriesManager` avec `labels="BureauVoirieStatusesPage"` (union `CategoryLabelsNamespace`
       étendue), `showRoutingEmail={false}`, `showUsageCount`, `backHref="/bureau/voirie"` ; actions avec
       domaine `VOIRIE_STATUS`, garde de module, `updateTag(voirieTag)` en plus des `revalidatePath`,
       `CategoryInUseError` rendue comme résultat (A2). Libellés `BureauVoirieFormPage`,
       `BureauVoirieStatusesPage`. **Vérif** : tests de composant (erreurs E2, aucun statut E4, valeurs
       conservées après échec, pré-remplissage en modification, aide « fin de la liste » au changement de
       type) ; tests d'action (création → redirection avec message, validation, module inactif) ; écran des
       statuts : 11ᵉ refusé, compteur d'usage, suppression d'un statut porté refusée avec message ; tests
       existants des écrans de catégories verts sans changement.

10. [x] **Garde de module, e2e et sauvegarde.** Test statique `src/app/[locale]/voirie-module-guard.test.ts`
        (patron `classified-ad-module-guard.test.ts`) : tout `page.tsx` et `actions.ts` sous
        `(public)/voirie/` et `(bureau)/bureau/voirie/` appelle `requireEnabledModuleDal('voirie')` ; échoue
        si l'appel est retiré. Spec `e2e/voirie.spec.ts` (CI seulement), aides recopiées comme les autres
        specs :
        - parcours bureau (TechCorp) : crée un chemin et un portail avec statut et message, modifie le
          statut d'un chemin, réordonne les chemins (critère 1) → `/voirie` les montre dans l'ordre, avec
          badge et message (critère 2) ;
        - plan : dépôt d'une image → visible sur `/voirie` ; remplacement → l'URL de l'image change et
          l'ancienne clé n'est plus en base (critère 3) ; plan trop lourd refusé, l'ancien reste ;
        - module désactivé (Marketing Pro, `127.0.0.1`) : `/voirie` et `/bureau/voirie…` sans contenu du
          module (200 sous Cache Components : asserter l'absence, jamais le statut), pas d'entrée de barre ;
          une entrée libre `/voirie` ajoutée au menu de Marketing Pro **n'est pas rendue**, et `/voirie`
          absent de `/sitemap.xml` ; présents chez TechCorp (critère 4) ;
        - **accès croisé** : sous le scope de Marketing Pro (`inTenantScope`), aucun `voirie_item` ni
          `voirie_plan` de TechCorp lisible, modifiable ni supprimable ; sans scope (`withAppRoleClient`),
          zéro ligne.
        Nettoyage de ce que la spec crée (éléments, plan, entrée de menu, fichiers). `e2e/backup-restore.spec.ts`
        : `seedFixture` dépose un plan (`voirie_plan`, upsert) pour chacune des deux associations en gardant
        la ligne d'origine éventuelle, nettoyage qui la remet. Si `e2e/permissions.spec.ts` compte les actions
        du groupe « Le site », ajuster sciemment.

11. [x] **Documentation et contrôles.** `docs/design-system.md` (choix tranché 16) ;
        `docs/architecture.md` (tables, inventaire, module voirie, ADR 082 et 083) ; libellé
        d'administration corrigé (choix 15). `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm check:rules`,
        `pnpm test --run` verts (copie sur disque local si le montage 9p fait expirer des workers ; un
        timeout n'est jamais vert). Pas de `pnpm build` local ; e2e en CI.

## Files touched

- Modèle / migrations : `src/db/models/voirie-item-model.ts`, `voirie-plan-model.ts` (+ tests),
  `src/db/models/db.ts`, `drizzle/migrations/0094_*.sql` (généré) + `0095_voirie_rls.sql` (`--custom`),
  journal et snapshot générés.
- Persistance : `src/db/repositories/voirie-repository.ts` (+ test).
- Fichiers : `src/lib/files/file-key-inventory.ts`, `src/services/types/domain/content-file-types.ts`
  (+ tests).
- Services : `voirie-service.ts`, `facades/voirie-service-facade.ts`,
  `facades/interceptors/voirie-service-logger-interceptor.ts`, `validation/voirie-validation.ts`,
  `rules/voirie-rules.ts`, `rules/` (règle des adresses de module), `types/domain/voirie-types.ts`,
  `types/domain/organization-types.ts`, `types/domain/association-category-types.ts`,
  `types/domain/action-registry-types.ts`, `types/domain/action-matrix-types.ts`,
  `association-category-service.ts`, `errors/category-errors.ts`, `organization-service.ts` (+ tests).
- DAL : `src/app/dal/voirie-dal.ts`, `site-navigation-dal.ts`, `association-category-dal.ts` (lecture
  des statuts du bureau).
- Présentation publique : `src/app/[locale]/(public)/voirie/page.tsx`, `src/app/sitemap.ts`,
  `src/components/features/voirie/*`.
- Présentation bureau : `(bureau)/bureau/voirie/{page,actions}.tsx`, `nouveau/page.tsx`, `[id]/page.tsx`,
  `statuts/{page,actions}.tsx`, `components/features/voirie/*` (listes, carte du plan, formulaire,
  schéma client), `components/features/association/bureau-sidebar.tsx`,
  `components/features/incident-report/report-categories-manager.tsx` (union de libellés).
- Données et docs : `messages/fr.json`, `src/db/scripts/seed.ts`, `src/db/scripts/tenant-categories-seed.ts`
  (+ test), `docs/architecture.md`, `docs/design-system.md`, `docs/decisions/082-…md`,
  `docs/decisions/083-…md`, `e2e/voirie.spec.ts`, `e2e/backup-restore.spec.ts`,
  `src/app/[locale]/voirie-module-guard.test.ts`.

Tests existants modifiés sciemment : `bureau-sidebar.test.tsx`, `association-category-service.test.ts`,
`tenant-categories-seed.test.ts`, tests de l'activation des modules, du sitemap et de la DAL de
navigation, `e2e/backup-restore.spec.ts`. Inchangés et verts : `action-matrix-types.test.ts:94`,
`classified-ad-module-guard.test.ts`, `tenant-isolation.spec.ts`, `legacy-routes.spec.ts`,
`robots.test.ts`. Non touchés : `canPerformAction`, `/api/files`, cache de navigation
(`readPublicSiteNavigationCached`), `/modules/[module]`, module Eau.

## Test strategy

- **Unitaires (Vitest, `pnpm test --run`)** : modèles et inventaires (RLS, clés de fichier, portée) ; SQL
  généré des DAO (rangs, renumérotation, upsert du plan) ; règles pures (sections, ordre complet, adresses
  de module) ; validation (plafonds, message facultatif) ; services par rôle avec DAO et stockage mockés
  (remplacement du plan dans l'ordre, refus avant écriture) ; activation (statuts de départ) ; composants
  et pages (public B1/B2, bureau C/D/E, statuts) ; Server Actions (garde de module d'abord, `updateTag`) ;
  test statique de la garde ; DAL de navigation et sitemap selon `enabledModules`.
- **e2e (Playwright, CI GitHub seulement)** : saisie et ordre par le bureau → page publique ; dépôt et
  remplacement du plan ; module désactivé sans page, sans entrée de barre, sans entrée de menu ni de
  sitemap ; **accès croisé TechCorp / Marketing Pro** en SQL (la RLS n'est pas testable en unitaire) ;
  restauration s12c avec la nouvelle famille de fichiers.

## Definition of Done

- Une PR, un commit de story (+ un commit de migration au besoin), branche `feature/s34-module-voirie` ;
  le commit embarque recherche, design, ce plan et les ADR 082 et 083.
- Les quatre critères couverts par au moins un test ; l'isolation par l'e2e croisé ; le critère 4 par la
  page publique, le bureau, la barre, le menu public et le sitemap.
- Deux tables sous RLS forcée, classées dans `docs/architecture.md` ; `getDb()` + `withTenant` partout ;
  aucun `withRlsBypass` nouveau.
- `voirie_plan.image_key` dans `FILE_KEY_COLUMNS`, posée par le `seedFixture` de restauration pour les
  deux associations.
- Rien en dur (ADR 010) : statuts administrés, statuts de départ et textes dans `messages/fr.json` ;
  aucune donnée de La Fourche dans le dépôt ; aucune carte interactive ni plan cliquable ; aucun email.
- `voirie.manage` déclarée au registre avec `module: 'voirie'` et son libellé ; garde
  `requireEnabledModuleDal('voirie')` présente partout (test statique), y compris `generateMetadata`.
- Aucune régression : module annonces, écrans de catégories, barre latérale, menu public, sitemap,
  sonde `/modules/[module]`, restauration s12c.
- Revue passée (`Ship allowed: yes`), CI verte ; déploiement avec le prochain passage en production ;
  activation chez La Fourche par le SuperAdmin, puis saisie des chemins, portails et du plan par le bureau.

## Correctif de revue (arbitrage du 7 décembre 2026)

La revue du 7 décembre (`docs/reviews/s34-module-voirie.md`) autorise la livraison mais relève un
**major M1** : une course entre la suppression d'un statut et l'écriture d'un élément contourne
l'arbitrage A2. Décision de l'utilisatrice : **corriger avant de livrer**. Les mineurs m1 à m3 restent
consignés dans la revue pour le tour final des mineurs, sans correctif dans cette story.

12. [x] **M1 — Statut verrouillé dans la transaction d'écriture.** Création et modification d'un
    élément : la vérification « statut actif du domaine `voirie_status` » se fait **dans la même
    transaction** que l'écriture de l'élément, avec une relecture `FOR SHARE` du statut
    (`deleted_at IS NULL`). Suppression d'un statut `voirie_status` : verrouillage `FOR UPDATE` de la
    ligne de catégorie, puis comptage d'usage, puis suppression logique, dans une seule transaction.
    **Vérif** : tests du repository (SQL émis : `FOR SHARE` / `FOR UPDATE`, ordre verrou → comptage →
    écriture dans un même scope) et du service (statut supprimé entre-temps → refus, aucune écriture).
    Le cas est documenté dans l'ADR 082 par un ajout daté — l'ADR n'étant pas encore accepté sur
    `main`, il voyage avec la story.
