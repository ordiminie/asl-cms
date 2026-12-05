---
validated: yes
---

# Plan — Story s35a-annonces-socle-membre

Branch: `feature/s35a-annonces-socle-membre`, créée depuis `main` à jour (vérifier `origin/main..main`
vide avant de brancher). Ne pas embarquer `docs/logs/`. Le commit de story embarque la recherche
(`docs/research/s35a-annonces-socle-membre.md`), le design (`docs/designs/s35a-annonces-socle-membre.md`
+ `.html`), ce plan et l'ADR 081 ; la recherche et le design servent aussi à s35b, qui les réutilise
sans les recopier. La migration peut faire l'objet d'un second commit (revert isolé) ; la revue arrive
au ship.

Sources : `docs/research/s35a-annonces-socle-membre.md` (section « Arbitrages » qui fait foi),
`docs/designs/s35a-annonces-socle-membre.md` (+ `.html`, référence visuelle seulement ; écrans A à D
et G pour cette story), ADR 002/003 (RLS), ADR 007 (modèles à champs fixes), ADR 008 (locale `fr`),
ADR 010 (rien en dur, modules), ADR 018 et 080 (registre d'actions), ADR 028 (catégories génériques),
ADR 049 (fiche résolue par la session), **ADR 081** (nouveau : points d'entrée filtrés par module,
données de départ à l'activation).

Scindée de s35 le 4 décembre 2026 (plan d'origine : 14 tâches, complexité 4 de fait). Cette story
porte les tâches marquées [a] du plan d'origine ; la modération par le bureau est dans
`docs/plans/s35b-annonces-moderation.md`. Livrable sûr : le module n'est activé que par le SuperAdmin,
et on ne l'active pas chez La Fourche avant s35b (une annonce soumise resterait en attente).

## Target story

**En tant que** membre propriétaire **je veux** soumettre une annonce destinée aux autres membres
**afin de** vendre, prêter ou proposer un service entre voisins. Complexité annoncée : 3.

1. Un membre soumet une annonce (catégorie, titre, texte, coordonnées de contact) ; elle est
   enregistrée en attente de modération et n'est visible de personne d'autre : absente de la page des
   annonces pour les autres membres, présente « en attente » dans les annonces de son auteur.
2. Les catégories sont administrables par le bureau, dans la limite de 10 ; les cinq catégories de
   départ sont fournies en seed.
3. Une annonce n'a aucune expiration automatique : seule une suppression manuelle la retire, et son
   auteur peut supprimer la sienne, quel que soit son statut.
4. Le module se désactive par tenant : désactivé, ni la page ni le formulaire de soumission
   n'existent, et aucun point d'entrée n'y renvoie dans l'espace membre — pas un lien grisé, pas une
   entrée vide.

(Critères 1, 4, 5 côté auteur et 6 de s35 entière, dans cet ordre.)

## Décisions

### Arbitrages de l'utilisatrice (4 décembre 2026)

- **D1 — Auteur informé sans email** : statut et motif de rejet visibles dans « Mes annonces » ; alerte
  sur la carte du hub quand une annonce est rejetée (design A). Aucun envoi, aucune nature d'envoi
  nouvelle, `email-send-types.ts` intact.
- **D2 — Rejet corrigeable** : une annonce rejetée reste visible de son auteur avec le motif ; il la
  corrige et la renvoie, elle repasse « en attente ». (Le rejet lui-même arrive avec s35b ; la
  correction est livrée ici.)
- **D3 — Catégories de départ à l'activation** : quand le SuperAdmin active `annonces` et que le
  domaine n'a aucune catégorie active, les cinq catégories sont créées ; noms lus dans
  `messages/fr.json` (ADR 081). Le seed de test les crée aussi pour `techcorp-solutions`.
- **D4 — Coordonnées** : deux champs, téléphone et email, vides par défaut, jamais pré-remplis ; au
  moins un obligatoire ; chacun validé (téléphone : règle de la fiche, `MEMBER_PROFILE_PHONE_PATTERN`
  et `MEMBER_PROFILE_PHONE_MAX_LENGTH` ; email : `z.string().email()`). Contrainte `CHECK` en base en
  plus de Zod.
- **D5 — Scission** : s35 devient s35a (cette story) et s35b-annonces-moderation, qui dépend de s35a.
  Le module n'est pas activé chez La Fourche avant s35b.
- **D6 — Historique de modération sans le nom du décideur** : la ligne ne garde que le statut, le
  dernier rejet (`rejected_at`, `rejection_reason`), `resubmitted_at` et `edited_by_board` ; aucune
  colonne vers `user`, aucun journal d'événements. La maquette F1 (« par … ») est corrigée en s35b.
- **D7 — Annonces d'une fiche close (s57)** : elles restent publiées jusqu'à suppression par le
  bureau ; aucune expiration, aucun traitement à la clôture de la fiche. L'auteur n'y a plus accès
  puisqu'il n'a plus d'espace membre (les services lisent les fiches accessibles, hors `closed`).

### Choix par défaut confirmés à la validation du plan (4 décembre 2026)

- **D8 — Pas d'email au bureau** : la file de modération du back-office (s35b) suffit.
- **D9 — Routes** sous `/dashboard/annonces` (proxy, `withAuth`, segment authentifié déjà déclaré :
  `robots.test.ts` et `AUTHENTICATED_SEGMENTS` intacts) ; bureau sous `/bureau/annonces` (ici, seule
  `/bureau/annonces/categories`).
- **D10 — Une seule action réservée** `annonce.manage` (`ActionIdConst.CLASSIFIED_AD_MANAGE`,
  `defaultRoles: ['owner', 'board']`, `ACTION_MATRIX` : `{group: 'members', module: 'annonces'}`) :
  modérer, supprimer, administrer les catégories. Lire et soumettre suivent la **possession d'une fiche
  accessible** (`getMyAccessibleProfiles`, hors `closed`), sans action de l'espace membre :
  `action-matrix-types.test.ts:94` (seule `shared.document.read` en `memberSpace`) reste vrai et
  **inchangé**.
- **D11 — Annonce rattachée à la fiche** (`member_id`, ADR 049) : soumise au nom de la première fiche
  accessible (patron s22/s23) ; « Mes annonces » liste celles de **toutes** les fiches accessibles du
  compte ; tout compte relié à la fiche peut corriger ou supprimer. Aucun `memberId` lu du `FormData`.
- **D12 — Activation par le SuperAdmin seul** (mécanisme existant, `/admin/organizations/[id]/edit`).
- **D13 — Sonde `/modules/[module]` laissée en place** : elle ne sert que des e2e d'isolation
  (`voirie`, `vote`, `module-fictif`), ne renvoie à rien, n'est liée nulle part ; la retirer touche deux
  specs sans servir s35. À retirer avec le dernier module (s33 ou s34). Le critère 4 vise l'espace
  membre et le back-office ; une entrée de menu public libre (s50) n'est pas filtrée.

### Choix structurels (ADR 081)

- **D14 — Filtrage par module des points d'entrée**, pas de la décision : `canPerformAction` reste
  inchangée ; règle pure `isActionInEnabledModule` appliquée par `buildPermissionMatrix` (refactor sans
  changement de comportement) et par `listAllowedActionsService` (barre latérale). Le hub reçoit une
  promesse `undefined` quand le module est inactif. Garde serveur : `requireEnabledModuleDal('annonces')`
  en tête de chaque page et Server Action du module, vérifiée par un test statique.
- **D15 — Données de départ idempotentes à l'activation** : DAO sous verrou consultatif, insertion
  seulement si le domaine n'a aucune catégorie active.

### Modèle

- **D16 — Table `classified_ad`**, un seul enregistrement par annonce, workflow porté par la ligne :
  `id`, `organization_id` (NOT NULL, cascade), `member_id` → `member_profile` (NOT NULL, `RESTRICT`),
  `category_id` → `association_category` (NOT NULL, `RESTRICT`), `title`, `body`, `contact_phone`
  (nullable), `contact_email` (nullable), `status` (`pgEnum` `classified_ad_status` : `pending`,
  `published`, `rejected`), `rejection_reason` (nullable), `rejected_at` (nullable), `resubmitted_at`
  (nullable), `edited_by_board` (bool, défaut faux), `submitted_at`, `published_at` (nullable),
  `updated_at`. `CHECK (contact_phone IS NOT NULL OR contact_email IS NOT NULL)`. Index
  `(organization_id, status, published_at desc)`. RLS forcée, policy `tenant_isolation` (patron 0053).
  Le modèle complet est posé ici, colonnes de modération comprises, pour que s35b n'ait pas de
  migration.
- **D17 — Transitions** (fonction pure, testée ici en entier, utilisée par s35b pour les décisions) :
  `pending → published` (accepter, ou modifier puis accepter : `edited_by_board = true`) ;
  `pending → rejected` (motif obligatoire) ; `rejected → pending` (correction par l'auteur,
  `resubmitted_at`) ; suppression **physique** depuis tout statut — par l'auteur (`pending`,
  `published`, `rejected`) ou par le bureau (s35b).
- **D18 — Domaine de catégorie** `CategoryDomainConst.CLASSIFIED_AD = 'classified_ad'` (sans migration,
  ADR 028).

## Choix tranchés au plan

1. **Nom de l'auteur sur la page des annonces : non affiché.** Seules les coordonnées choisies par
   l'auteur (PRD : « coordonnées volontairement affichées »).
2. **« Publiée après modification par le bureau » : affichée** à l'auteur dans « Mes annonces »
   (colonne `edited_by_board`, mise à vrai par s35b). Le texte d'origine **n'est pas conservé**.
3. **Plafonds** : titre 80, texte 1 000, motif 500 caractères ; téléphone 30 (règle de la fiche).
   Constantes de limite de saisie dans `classified-ad-types.ts` (comme `REPORT_DESCRIPTION_MAX_LENGTH`),
   pas des seuils métier.
4. **Catégorie supprimée** : ses annonces publiées restent en ligne, groupées en **dernier** sous
   « {nom} — catégorie supprimée » (forme s10/s23). Suppression bloquée par aucune annonce
   (`RESTRICT` ne joue pas : suppression logique). Le formulaire de correction d'une annonce rejetée
   dont la catégorie est supprimée oblige à en choisir une active.
5. **Ordre** : catégories par nom (`listActiveCategoriesDao`), annonces de la plus récente à la plus
   ancienne (`published_at desc`). Pas d'ordre réglable.
6. **Pagination** : aucune sur la page des membres.
7. **Compte sans fiche** (bureau sans fiche, s46) : pas de carte dans le hub ; `/dashboard/annonces` →
   `notFound()` (patron s23).
8. **Aucune catégorie active** : le formulaire n'est pas rendu, état D5 du design.
9. **Design system** : cinq des six manques du design (liste groupée par catégorie, statuts de
   modération, motif affiché, groupe « au moins l'un des deux », entrée de barre et filtrage par
   module) sont composés comme le design les décrit et inscrits dans `docs/design-system.md` (§2.1,
   §3.1, §3.10) dans le commit de story ; l'écran de modération (§3.18) revient à s35b.
10. **Entrée de barre en s35a** : « Petites annonces » pointe sur `/bureau/annonces/categories`, seul
    écran du bureau livré ici ; le lien de retour de l'écran des catégories vise `/bureau`. s35b les
    fait pointer sur `/bureau/annonces`.

## Tasks (ordered)

1. [x] **Modèle `classified_ad` et migrations.** `src/db/models/classified-ad-model.ts` (D16),
       enregistré dans `src/db/models/db.ts`. `pnpm db:generate` (table, énuméré, `CHECK`, index), puis
       `pnpm exec drizzle-kit generate --custom --name=classified_ad_rls` pour `ENABLE` + `FORCE ROW LEVEL
       SECURITY` + policy `tenant_isolation` (texte calqué sur `0053_member_question_rls.sql`). Jamais de
       SQL hors `--custom`, jamais d'édition du journal. Table classée dans `docs/architecture.md` (compte
       des tables et tableau, s38 devra la déclarer). **Vérif** : `classified-ad-model.test.ts` (patron
       `member-question-model.test.ts` : colonnes, FK `RESTRICT`, `CHECK`, index) ;
       `src/db/rls-inventory.test.ts` échoue tant que la table n'est pas forcée **et** classée, passe
       ensuite.

2. [x] **Repository.** `src/db/repositories/classified-ad-repository.ts`, tout via `getDb()` :
       `createClassifiedAdDao`, `listPublishedClassifiedAdsDao(organizationId)` (jointure catégorie
       **sans** filtre `deleted_at`, nom + `deleted_at`), `listClassifiedAdsOfProfilesDao(profileIds)`,
       `getClassifiedAdByIdDao(id)` (jointures catégorie et fiche : nom),
       `countClassifiedAdsByCategoryDao(organizationId)`, `resubmitClassifiedAdDao` (`WHERE status =
       'rejected'`), `deleteClassifiedAdDao`. Les lectures et l'écriture conditionnelle propres au
       bureau (`listPendingClassifiedAdsDao`, `getPublishedClassifiedAdsPageDao`,
       `decideClassifiedAdDao`) arrivent avec s35b, qui s'en sert. **Vérif** : tests du SQL généré
       (précédent `member-question-repository.test.ts`) — tri, jointure sans filtre de suppression,
       condition de statut de la correction.

3. [x] **Domaine de catégories, action et libellés.** `CategoryDomainConst.CLASSIFIED_AD` +
       `CATEGORY_DOMAINS` (+ en-tête du fichier corrigé) ; `ActionIdConst.CLASSIFIED_AD_MANAGE =
       'annonce.manage'` dans `ACTION_REGISTRY` (`owner`, `board`) ; entrée `ACTION_MATRIX`
       `{group: 'members', module: 'annonces'}` ; lignes de `MANAGE_ACTION_OF_DOMAIN` et
       `USAGE_COUNTS_OF_DOMAIN` (`countClassifiedAdsByCategoryDao`), JSDoc « s35 ajoutera » retirée ;
       libellé `BureauPermissionsPage.actions.annonce_manage.label`. **Vérif** :
       `action-registry-types.test.ts` (nouveau `describe`) ; `action-matrix-types.test.ts` (libellé
       obligatoire l.37 vert ; module `annonces` asserté ; l.94 **inchangé et vert**) ;
       `association-category-service.test.ts` : bureau gère le domaine `classified_ad`, membre refusé,
       plafond de 10 par domaine, cloisonnement entre domaines.

4. [x] **Filtrage par module des actions offertes (ADR 081).** Règle pure
       `isActionInEnabledModule(matrix, actionId, enabledModules)` dans `action-permission-rules.ts` ;
       `buildPermissionMatrix` la réutilise (comportement inchangé) ; `listAllowedActionsService
       (organizationId, enabledModules)` filtre par elle (ne peut que retirer) ;
       `getCurrentBureauRightsDal` passe `tenant.enabledModules`. Entrée « Petites annonces » dans
       `NAV_GROUPS` (groupe « L'association », après « Questions des membres »,
       `/bureau/annonces/categories` — choix 10 —, `matchesSubroutes`, sans icône, `actionId:
       CLASSIFIED_AD_MANAGE`) + `BureauIdentityPage.nav.*`. **Vérif** : `action-permission-rules.test.ts`
       (action sans module offerte ; action de module inactif retirée, active offerte) ;
       `action-permission-service.test.ts` et `association-identity-dal-rights.test.ts` (signature,
       `annonce.manage` absent module inactif, présent actif, y compris SuperAdmin) ;
       `bureau-sidebar.test.tsx:179` : liste exacte mise à jour sciemment (entrée présente quand
       `allowedActions` la contient) ; nouveau cas « absente sans l'action ».

5. [x] **Catégories de départ à l'activation et seed.** `messages/fr.json` :
       `ClassifiedAdStartingCategories.names` = tableau des cinq noms (« Entretien d'espaces verts »,
       « Prêt de matériel », « Recherche de matériel », « Services », « Divers »). DAO
       `createStartingCategoriesIfNoneTxnDao(organizationId, domain, names)` dans
       `association-category-repository.ts` (même verrou que `createCategoryWithinLimitTxnDao`, compte
       des actives, insertion seulement si zéro). `updateOrganizationModulesService` : après l'écriture,
       si `annonces` est actif, lit les noms (`getTranslations({locale: PRODUCT_LOCALE, namespace})` +
       `t.raw('names')`) et appelle la DAO sous `withTenant(organizationId)`. Seed : `techcorp-solutions`
       passe à `'{voirie,annonces}'` (`seed.ts:281`) ; `TEST_TENANT_CATEGORIES` reçoit les cinq
       catégories `classified_ad` de TechCorp **lues depuis `messages/fr.json`** (même source) ;
       `marketing-pro` (module inactif) en reçoit une à son nom propre, pour l'isolation. **Vérif** :
       `organization-service` test (activation `annonces` → DAO appelée avec les cinq noms ; autre
       module seul → non appelée ; non-SuperAdmin → refus avant toute écriture) ; test du SQL de la DAO
       (verrou, condition « aucune active ») ; test des messages (≤ `MAX_CATEGORIES_PER_DOMAIN`, chaque
       nom ≤ `CATEGORY_NAME_MAX_LENGTH`, sans doublon) ; `tenant-categories-seed.test.ts` étendu
       (domaine `classified_ad`, pas de recouvrement entre tenants).

6. [x] **Types, validation et règles.** `src/services/types/domain/classified-ad-types.ts`
       (statuts, plafonds, DTO : annonce publique sans identité ; « mienne » avec statut, motif,
       `editedByBoard` ; groupes par catégorie),
       `src/services/validation/classified-ad-validation.ts` (soumission/correction : catégorie uuid,
       titre et texte non blancs et plafonnés, coordonnées via `optionalContact`, `refine` « au moins
       une » portée par le groupe ; aucun `memberId`), règles pures
       `src/services/rules/classified-ad-rules.ts` (transitions D17, regroupement par catégorie avec
       catégories supprimées en dernier). **Vérif** : tests de validation (aucune coordonnée, téléphone
       à lettres, email invalide, espaces seuls = absent, champ `memberId` glissé retiré) ; tests des
       règles (transitions permises et refusées, ordre des groupes et des annonces).

7. [x] **Service membre et façade.** `src/services/classified-ad-service.ts` + façade
       `facades/classified-ad-service-facade.ts` + intercepteur de journalisation (patron
       `member-question`) :
       - `listPublishedClassifiedAdsService(organizationId)` — compte avec au moins une fiche
         accessible ; sinon `AuthorizationError` ;
       - `listMyClassifiedAdsService(organizationId)` — annonces des fiches accessibles ;
       - `submitMyClassifiedAdService(input)` — première fiche accessible, catégorie **active** du
         domaine lue sous le tenant (sinon `ValidationError`), statut `pending` ;
       - `resubmitMyClassifiedAdService(input)` — annonce `rejected` d'une fiche accessible, sinon
         `NotFoundError` ;
       - `deleteMyClassifiedAdService(organizationId, id)` — annonce d'une fiche accessible.
       Tout sous `withTenant`. **Vérif** (tests par rôle, DAO mockés) : invité refusé ; compte sans
       fiche refusé ; une annonce soumise est `pending` et absente de la liste publique (critère 1) ;
       la liste publique ne rend que `published`, triée ; catégorie supprimée ou d'un autre tenant
       refusée ; correction d'une annonce d'une autre fiche → `NotFoundError` ; correction d'une
       `pending` refusée ; suppression par l'auteur quel que soit le statut (critère 3) ; identité
       jamais lue de l'entrée.

8. [x] **Espace membre : carte du hub et page des annonces.** DAL
       `src/app/dal/classified-ad-dal.ts` (sans `'use cache'` : données par utilisateur ; `cache()`
       React) : `getMyClassifiedAdsSummaryDal()` → `undefined` si `annonces` est inactif (lecture de
       `tenant.enabledModules`) ou sans fiche, sinon `{hasRejected}` ; `getClassifiedAdsPageDal()`.
       Carte `MyClassifiedAdsCard` dans `MemberSpace` (états « avec parcelles » et « sans parcelle »,
       après « Une question pour le bureau ? » ; jamais dans l'état sans fiche ; alerte si rejet) et
       `dashboard/page.tsx` (nouvelle promesse). Page `src/app/[locale]/(app)/dashboard/annonces/page.tsx`
       : `requireEnabledModuleDal('annonces')` d'abord, `withAuth`, `notFound()` sans fiche ; écran B
       (une `card` par catégorie non vide) et C (« Mes annonces » : badges, motif, « publiée après
       modification », action unique par ligne ; suppression par `alert-dialog`) ; retour
       `?annonce=envoyee`. Server Action `deleteMyClassifiedAdAction` dans `dashboard/annonces/actions.ts`
       (garde de module, `requireActionAuth`, messages traduits, `revalidatePath`). Libellés
       `MemberSpacePage.classifiedAds`, `ClassifiedAdsPage` dans `messages/fr.json`. **Vérif** :
       `member-space.test.tsx` mis à jour sciemment (carte présente dans deux états, absente sans fiche,
       **absente quand la promesse rend `undefined`** dans les trois états, alerte de rejet) ;
       `dashboard/page.test.tsx` (ordre des cartes) ; tests de page (vide B2, groupes, liens `tel:`
       `mailto:`, aucune identité de l'auteur, catégorie supprimée en dernier) ; test d'action (module
       inactif → `notFound` avant tout appel de service).

9. [x] **Formulaire de soumission et de correction.** `dashboard/annonces/nouvelle/page.tsx` et
       `dashboard/annonces/[id]/corriger/page.tsx` (garde de module en tête ; correction : annonce
       `rejected` de la fiche, sinon `notFound()`) ; composant client `ClassifiedAdForm` (RHF + Zod,
       schéma client traduit `classified-ad-form-validation.ts`, compteurs, `fieldset` « Vos coordonnées
       dans l'annonce », erreur de groupe), conçu pour être réutilisé en mode bureau par s35b ; Server
       Actions `submitMyClassifiedAdAction`, `resubmitMyClassifiedAdAction` (garde de module,
       `requireActionAuth`, validation serveur, messages `getTranslations`). États D1 à D5. **Vérif** :
       tests de composant (erreurs D2, aucune catégorie D5, valeurs conservées après échec D3,
       pré-remplissage et motif en correction D4) ; tests d'action (succès → redirection
       `?annonce=envoyee`, erreur de validation, module inactif).

10. [x] **Bureau : catégories des annonces.** `bureau/annonces/categories/{page,actions}.tsx` sur le
        patron `bureau/questions/sujets/` : `ReportCategoriesManager` avec
        `labels="BureauClassifiedAdCategoriesPage"` (union `CategoryLabelsNamespace` étendue),
        `showRoutingEmail={false}`, `showUsageCount`, `backHref="/bureau"` (choix 10) ; DAL
        `getClassifiedAdCategoriesForBureauDal` ; actions avec domaine `CLASSIFIED_AD` et garde de
        module. **Vérif** : 11ᵉ catégorie refusée (critère 2), pas de colonne d'adresse, compteur
        d'usage ; tests existants des écrans de catégories (signalements, sujets, documents) verts sans
        changement.

11. [x] **Garde de module et e2e.** Test statique (Vitest, `node`) : tout `page.tsx` et `actions.ts`
        sous `(app)/dashboard/annonces/` et `(bureau)/bureau/annonces/` appelle
        `requireEnabledModuleDal('annonces')` ; échoue si on retire l'appel d'un fichier (les fichiers
        de s35b y tomberont d'eux-mêmes). Spec `e2e/classified-ads.spec.ts` (CI seulement) :
        - parcours membre : un membre de TechCorp soumet une annonce → elle est absente de la page pour
          un autre membre et présente « en attente » dans ses annonces (critère 1) → publication simulée
          en SQL sous `app.organization_id` → elle apparaît dans sa catégorie pour l'autre membre, avec
          les seules coordonnées saisies → l'auteur la supprime (critère 3) ; rejet simulé en SQL sur
          une seconde annonce → l'auteur lit le motif, corrige, renvoie → elle repasse « en attente » ;
        - catégories : cinq catégories de départ présentes pour TechCorp ; écran des catégories du
          bureau (critère 2) ;
        - module désactivé : sur Marketing Pro (`127.0.0.1`), pas de carte « Petites annonces » au hub,
          pas d'entrée dans la barre du bureau, `/dashboard/annonces`, `/dashboard/annonces/nouvelle` et
          `/bureau/annonces/categories` sans contenu du module (`notFound()` rend un 200 : asserter
          l'absence de contenu) (critère 4) ;
        - **accès croisé** : sous le tenant de Marketing Pro (`inTenantScope`, patron
          `member-questions.spec.ts`), aucune annonce ni catégorie `classified_ad` de TechCorp lisible ni
          modifiable.
        Nettoyage de ce que la spec crée. `e2e/backup-restore.spec.ts` prend la table sans déclaration
        (vérifier). Si la matrice (`e2e/permissions.spec.ts`) affiche désormais « annonce.manage » chez
        TechCorp, ajuster sciemment les assertions de comptage s'il y en a.

12. [x] **Documentation et contrôles.** `docs/design-system.md` (choix tranché 9) ;
        `docs/architecture.md` (table, ADR 081, premier module activable) ; ADR 081 relu. `pnpm lint`,
        `pnpm exec tsc --noEmit`, `pnpm check:rules`, `pnpm test --run` verts (copie sur disque local si
        le montage 9p fait expirer des workers ; un timeout n'est jamais vert). Pas de `pnpm build`
        local ; e2e en CI.

## Files touched

- Modèle / migrations : `src/db/models/classified-ad-model.ts` (+ test), `src/db/models/db.ts`,
  `drizzle/migrations/0092_*.sql` (généré) + `0093_classified_ad_rls.sql` (`--custom`), journal et
  snapshot générés.
- Persistance : `src/db/repositories/classified-ad-repository.ts` (+ test),
  `association-category-repository.ts` (DAO de départ, + test).
- Services : `classified-ad-service.ts`, `facades/classified-ad-service-facade.ts`,
  `facades/interceptors/classified-ad-service-logger-interceptor.ts`,
  `validation/classified-ad-validation.ts`, `rules/classified-ad-rules.ts`,
  `types/domain/classified-ad-types.ts`, `association-category-service.ts`,
  `types/domain/association-category-types.ts`, `types/domain/action-registry-types.ts`,
  `types/domain/action-matrix-types.ts`, `rules/action-permission-rules.ts`,
  `action-permission-service.ts`, `organization-service.ts` (+ tests correspondants).
- DAL : `src/app/dal/classified-ad-dal.ts`, `association-category-dal.ts`,
  `association-identity-dal.ts`.
- Présentation membre : `(app)/dashboard/page.tsx`, `(app)/dashboard/annonces/{page,actions}.tsx`,
  `annonces/nouvelle/page.tsx`, `annonces/[id]/corriger/page.tsx`,
  `components/features/member-space/{member-space,my-classified-ads-card}.tsx`,
  `components/features/classified-ad/*` (liste groupée, « Mes annonces », formulaire, schéma client).
- Présentation bureau : `(bureau)/bureau/annonces/categories/{page,actions}.tsx`,
  `components/features/association/bureau-sidebar.tsx`,
  `components/features/incident-report/report-categories-manager.tsx` (union de libellés).
- Données et docs : `messages/fr.json`, `src/db/scripts/seed.ts`,
  `src/db/scripts/tenant-categories-seed.ts` (+ test), `docs/architecture.md`,
  `docs/design-system.md`, `docs/decisions/081-…md`, `e2e/classified-ads.spec.ts`.

Tests existants modifiés sciemment : `bureau-sidebar.test.tsx:179`, `member-space.test.tsx`,
`dashboard/page.test.tsx`, `tenant-categories-seed.test.ts`, `action-permission-service.test.ts`,
`association-identity-dal-rights.test.ts`, `association-category-service.test.ts`. Inchangés et verts :
`action-matrix-types.test.ts:94`, `robots.test.ts`, `page-block-types.test.ts`,
`tenant-isolation.spec.ts`, `legacy-routes.spec.ts`. Non touchés : `canPerformAction`,
`email-service.ts`, `email-send-types.ts`, `/modules/[module]`.

## Test strategy

- **Unitaires (Vitest, `pnpm test --run`)** : modèle (colonnes, `CHECK`, FK) ; SQL généré des DAO
  (condition de statut de la correction, verrou de la DAO de départ) ; règles pures (transitions,
  regroupement, filtre par module) ; validation (au moins une coordonnée) ; services par rôle avec DAO
  mockés (membre, invité, compte sans fiche ; bureau, présidence et SuperAdmin sur les catégories) ;
  activation du module ; composants (hub dans ses trois états module actif / inactif, page,
  formulaire) ; Server Actions (garde de module d'abord) ; test statique de la garde ; inventaire RLS.
- **e2e (Playwright, CI GitHub seulement)** : soumission → en attente invisible des autres →
  publication simulée → suppression par l'auteur ; rejet simulé → correction → en attente ; module
  désactivé sans aucun point d'entrée ; **accès croisé TechCorp / Marketing Pro** (la RLS n'est pas
  testable en unitaire).

## Definition of Done

- Une PR, un commit de story (+ un commit de migration au besoin), branche
  `feature/s35a-annonces-socle-membre` ; le commit embarque recherche, design, ce plan et l'ADR 081.
- Les quatre critères couverts par au moins un test ; l'isolation par l'e2e croisé ; le critère 4 par
  le hub (trois états), la barre du bureau et les routes.
- Nouvelle table sous RLS forcée, classée dans `docs/architecture.md` ; `getDb()` + `withTenant`
  partout ; aucun `withRlsBypass` nouveau.
- Rien en dur (ADR 010) : catégories de départ et textes dans `messages/fr.json` ; aucune messagerie,
  aucun relais d'email, aucune expiration, aucun email envoyé.
- `annonce.manage` déclarée au registre avec `module: 'annonces'` et son libellé ; garde
  `requireEnabledModuleDal('annonces')` présente partout (test statique).
- Aucune régression : écrans des catégories existants, barre latérale, hub, matrice des droits.
- Revue passée (`Ship allowed: yes`), CI verte ; déploiement avec le prochain passage en production,
  **module non activé chez La Fourche avant la livraison de s35b**.
