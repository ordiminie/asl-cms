# Revue — Story s35a-annonces-socle-membre

> Revue faite dans un contexte neuf. Chaque problème est classé critique, majeur ou mineur.
> Diff relu : `git diff main...feature/s35a-annonces-socle-membre` (un commit, dcc74409, 83 fichiers).
> Référentiel : plan `docs/plans/s35a-annonces-socle-membre.md` (validated: yes), texte de la story sur `docs/scinder-s35`, AGENTS.md, ADR 002, 003, 010, 018, 028, 080 et 081, `docs/design-system.md`, `docs/designs/s35a-annonces-socle-membre.md`.

## Conformité au plan

- [x] Le code fait ce que le plan demande, sans rien de plus qui ne soit justifié.

Les 12 tâches sont présentes, une par une :

1. **Modèle et migrations.** Le modèle respecte D16 : FK `RESTRICT` vers la fiche et vers la catégorie, `CHECK` sur les coordonnées, index `(organization_id, status, published_at desc)`.
   - La migration `0092` est générée. La migration `0093_classified_ad_rls.sql` suit le patron 0053 : `ENABLE`, `FORCE`, policy `tenant_isolation`.
   - Le journal est cohérent (idx 92 et 93).
   - La table est classée dans `docs/architecture.md` : 62 tables, dont 43 scopées. `rls-inventory.test.ts` est vert.
2. **Repository.** Toutes les requêtes passent par `getDb()`.
   - La jointure de catégorie ne filtre pas `deleted_at`.
   - La correction porte la condition `status = 'rejected'` dans l'écriture.
   - Les DAO de s35b ne sont pas anticipés.
3. **Domaine, action et libellés.**
   - `CategoryDomainConst.CLASSIFIED_AD`.
   - `annonce.manage` avec `['owner','board']`.
   - `ACTION_MATRIX` `{group:'members', module:'annonces'}`.
   - Les tables `MANAGE_ACTION_OF_DOMAIN` et `USAGE_COUNTS_OF_DOMAIN`, et le libellé de la matrice.
   - `action-matrix-types.test.ts:94` est intact : le fichier n'a reçu qu'un ajout en fin.
4. **Filtrage par module (ADR 081).**
   - `isActionInEnabledModule` est une règle pure.
   - `buildPermissionMatrix` est réécrit sans changement de comportement.
   - `listAllowedActionsService(organizationId, enabledModules)` ne fait que retirer des actions.
   - `getCurrentBureauRightsDal` passe `tenant.enabledModules`.
   - L'entrée « Petites annonces » de la barre latérale est sans icône et placée après « Questions des membres ».
   - `canPerformAction` n'est pas touchée.
5. **Catégories de départ.**
   - Les noms sont dans `messages/fr.json` et lus par `t.raw('names')`.
   - `createStartingCategoriesIfNoneTxnDao` prend le même verrou que le plafond, grâce au helper `lockAndCountActiveInDomain` extrait de `createCategoryWithinLimitTxnDao` (refactor sans changement de comportement).
   - L'appel se fait après l'écriture des modules, sous `withTenant`, et jamais par `withRlsBypass`.
   - Seed : TechCorp passe à `{voirie,annonces}`. Ses cinq catégories sont lues dans `messages/fr.json`, et Marketing Pro reçoit « Covoiturage ». J'ai vérifié que `tenant-categories-seed.ts` se charge sous `tsx`, qui est le chemin de `pnpm db:seed` : 6 catégories `classified_ad`.
6. **Types, validation et règles pures.** Ils couvrent les transitions D17 et le regroupement avec les catégories supprimées en dernier. Les plafonds sont des constantes de saisie (80, 1000 et 500 caractères).
7. **Service, façade et intercepteur.**
   - L'intercepteur ne journalise aucun détail.
   - Tout passe sous `withTenant`, et la fiche est résolue par `getMyAccessibleProfiles` (hors `closed`).
   - Aucun `memberId` n'est lu de l'entrée.
8. **Hub et page des annonces.**
   - La DAL n'a pas de `'use cache'`.
   - La carte est absente quand le module est inactif ou que le compte n'a pas de fiche.
   - La page appelle `requireEnabledModuleDal('annonces')` avant `withAuth`, puis `notFound()` si le compte n'a pas de fiche.
   - La page affiche « Mes annonces » et les groupes par catégorie.
9. **Formulaire de soumission et de correction.**
   - Formulaire React Hook Form + Zod, avec un `fieldset` pour le groupe « au moins l'un des deux ».
   - Les Server Actions passent d'abord la garde du module, puis la session, puis la validation serveur, puis la redirection vers `?annonce=envoyee`.
10. **Écran des catégories du bureau.** Il réutilise `ReportCategoriesManager`, avec `showRoutingEmail={false}`, `showUsageCount` et `backHref="/bureau"`.
11. **Test statique de la garde et spec e2e.** La spec couvre les critères 1 à 4, la correction après rejet (D2) et l'accès croisé.
12. **Documentation.** ADR 081, `docs/architecture.md` et les trois blocs de `docs/design-system.md` (§2.1, §3.1, §3.10).

### Écarts déclarés par l'implémenteur

1. **`listMyClassifiedAdCategoriesService`, `canManageClassifiedAdsService` et `canManageCurrentClassifiedAdsDal`** : accepté.
   - Le formulaire a besoin des catégories offertes au membre, sans passer par `annonce.manage`.
   - La paire `canManage…` reprend exactement le patron s59 (`bureau/questions/sujets/page.tsx` → `canManageCurrentMemberQuestionsDal` → `BureauAccessDenied`).
2. **Trois tests existants modifiés hors de la liste du plan** : accepté. Ce sont des conséquences mécaniques, assumées, de l'ajout de l'entrée :
   - `bureau-sidebar-rights` : 21 → 22 liens ;
   - « Documents » se place désormais après « Petites annonces » ;
   - le test de la matrice de production passe tous les modules, sinon `annonce.manage` y est masquée.
3. **Test statique dans le projet `jsdom`** : accepté. Le projet `node` ne couvre que `src/services/**`, et des tests de parcours de fichiers déjà présents (`fonts.test.ts`) tournent aussi en `jsdom`.
4. **Pas de commit de migration séparé** : conforme. Le plan dit « peut ».
5. **Spec e2e qui lit `messages/fr.json` par `fs`** : accepté. Une spec Playwright tourne hors de l'application, et c'est la même source que l'activation.

## Anti-hallucination

- [x] Aucune API, fonction ou import inventé. J'ai ouvert chacun :
  - `getDb` et `withTenant` (`src/db/tenant-scope.ts:122` et `:128`) ;
  - `requireEnabledModuleDal` (`tenant-dal.ts:131`) ;
  - `isModuleEnabled` (`tenant-helper.ts:36`) ;
  - `PRODUCT_LOCALE` (`locale-helper.ts:12`) ;
  - `getMyAccessibleProfiles` (`member-profile-access-service.ts:63`) ;
  - `createServiceInterceptor` et `shouldLogDetails` ;
  - `canPerformAction` ;
  - `MEMBER_PROFILE_PHONE_PATTERN` et `MEMBER_PROFILE_PHONE_MAX_LENGTH` ;
  - `receivedAtPartsOf` ;
  - `PublicCategoryDTO` et `listAssociationCategoriesService` ;
  - `BureauAccessDenied` ;
  - le jeton `destructive-text` (`globals.css:66` et `:226`) ;
  - l'option `when` de `refine`, qui existe en zod `^4.4.3`.
- [x] Aucune valeur ou logique plausible mais fausse n'a été trouvée.
  - La redirection d'une Server Action appelée depuis un `try/catch` client suit le précédent livré `my-question-form.tsx`.
  - `telHrefOf` retire les séparateurs : `06 00 00 00 02` devient `tel:0600000002`, ce que l'e2e asserte.
- [x] Le code fait ce qu'il annonce. Une annonce « en attente » ne sort que pour son auteur : la DAO publique filtre `status = 'published'` (asserté sur le SQL) et la RLS isole les tenants.

## Respect des règles

- [x] Les conventions du dépôt sont suivies :
  - présentation → DAL → façade → service → repository ;
  - aucun `process.env` dans `src` ;
  - aucun nouveau `withRlsBypass` ;
  - aucune valeur métier en dur : noms de départ et textes dans `messages/fr.json`, plafonds de saisie explicitement documentés comme non métier ;
  - migrations générées, l'une `--custom`.
- [x] Aucun ADR accepté n'est contredit :
  - ADR 002/003 : RLS forcée, tenant résolu par le domaine, test d'accès croisé e2e ;
  - ADR 010 : garde de module en tête de chaque page et de chaque action, vérifiée par un test statique ;
  - ADR 018/080 : `canPerformAction` reste synchrone et inchangée ;
  - ADR 028 : générique de catégories, plafond 10, sans migration ;
  - ADR 049 : fiche résolue par la session ;
  - ADR 081 : appliqué tel qu'écrit.
- [x] Le design system est respecté :
  - composants du socle (`card`, `badge`, `alert`, `alert-dialog`, `select`, `textarea`, `button`) ;
  - statuts de modération sans couleur nouvelle (« Rejetée » en `outline` avec un point `primary`, jamais rouge) ;
  - motif affiché à filet gauche 2 px ;
  - `fieldset` avec erreur de groupe en bordure `destructive` 2 px ;
  - aucune identité de l'auteur sur la page des annonces ;
  - carte du hub placée après « Une question pour le bureau ? » et avant la sécurité.

  Les tailles arbitraires (`text-[34px]`, `text-[17px]`) ont des précédents (`dashboard/question/page.tsx`, composants s12). Les manques du design sont inscrits dans `docs/design-system.md`, comme le demande le choix tranché 9.

## Tests

- [x] J'ai lancé la suite moi-même avec `pnpm exec vitest run` : **568 fichiers et 7635 tests passent**, 1 test est ignoré. Deux fichiers ont échoué **par dépassement de délai** sur le montage 9p :
  - `src/app/[locale]/fonts.test.ts` (15 s) ;
  - `src/lib/better-auth/magic-link-integration-imports.test.ts` (5 s).

  Ce sont deux parcours de fichiers, hors du diff. Relancés seuls, **ils passent : 2 fichiers, 7 tests**. Je compte ces timeouts comme non conclusifs, puis verts à la relance.
- [x] `pnpm exec tsc --noEmit` passe (code 0), spec e2e comprise : `tsconfig` inclut `**/*.ts`.
- [x] ESLint passe sur les 70 fichiers ajoutés ou modifiés (code 0).
- [x] `pnpm check:rules` passe : « Règles et documentation alignées sur le code ».
- [ ] e2e non exécuté en local, conformément à la consigne (CI seulement).
- [x] Les assertions épinglent les critères :
  - **Critère 1** : SQL de la DAO publique (`params = [ORG_ID, 'published']`), service sans `status` écrit, e2e en trois temps (en attente → invisible pour Lefèvre → publiée → visible dans sa catégorie).
  - **Critère 2** : la 11ᵉ catégorie lève `CategoryLimitReachedError` avec le domaine `classified_ad`, et l'e2e vérifie l'écran et les cinq catégories.
  - **Critère 3** : suppression par l'auteur dans les trois statuts (`it.each`), refus pour une autre fiche, e2e.
  - **Critère 4** : hub dans ses trois états, barre latérale avec et sans l'action, service filtré même pour le SuperAdmin, action `notFound` avant tout service, test statique, e2e sur Marketing Pro.
  - **Isolation** : e2e croisé en lecture, mise à jour et suppression, plus le cas sans scope.

## Régressions

- [x] Aucun impact constaté sur les chemins existants :
  - `buildPermissionMatrix` a le même comportement ;
  - `createCategoryWithinLimitTxnDao` a le même SQL (helper extrait) ;
  - les écrans de catégories existants ne sont pas modifiés, seule l'union de libellés s'élargit ;
  - `listAllowedActionsService` n'a qu'un appelant, mis à jour ;
  - `updateOrganizationModulesService` garde son ordre (validation → autorisation SuperAdmin → écriture), l'ajout se fait après ;
  - aucun e2e existant ne dépend de `enabled_modules = {voirie}` chez TechCorp, ni d'un décompte de la matrice (`permissions.spec.ts`).

## Constats

- **mineur** — `src/services/__tests__/classified-ad-service.test.ts:229`. « soumise, elle est en attente et absente de la liste publique » est en partie tautologique : la DAO publique est mockée à `[]`, donc `groups` vaut `[]` quoi qu'il arrive. La vraie preuve est ailleurs, dans le test SQL du repository (`status = 'published'`) et dans l'e2e. Seule l'assertion « aucun `status` écrit » porte.
- **mineur** — `src/components/features/member-space/member-space.test.tsx` (cas « module inactif (promesse vide) »). Pendant le `Suspense`, le repli est `null`. L'assertion d'absence, faite juste après le `h1`, passerait aussi si la promesse n'était pas encore résolue. Le test de la DAL (`getMyClassifiedAdsSummaryDal` → `undefined`) et l'e2e couvrent le cas.
- **mineur** — `src/components/features/member-space/my-classified-ads-card.tsx:12`. `CLASSIFIED_ADS_PATH` redouble `CLASSIFIED_ADS_PAGE_PATH` de `classified-ad/classified-ad-paths.ts` : deux sources pour la même route.
- **mineur** — `messages/fr.json`. `ClassifiedAdsPage.metadata.title` est déclaré mais lu nulle part : aucune page `dashboard/annonces` n'a de `generateMetadata`, comme `dashboard/question`.
- **mineur** — `messages/fr.json`, `ClassifiedAdStartingCategories.names`. « Entretien d'espaces verts » porte une apostrophe droite, alors que les textes du fichier emploient l'apostrophe typographique ’. Ce nom sera écrit en base à l'activation et lu par les membres.
- **mineur** — `src/app/dal/classified-ad-dal.ts:27`. La carte du hub lit toutes les annonces du membre (lignes complètes) pour calculer un booléen. C'est sans effet au volume d'une association, mais une lecture dédiée suffirait.
- **mineur** — observation hors du diff, à garder en tête pour la suite. `savePermissionMatrixService` (s37b) remplace toutes les surcharges par celles des cases reçues, et l'écran ne présente pas les actions d'un module inactif. Si le module `annonces` est désactivé puis la matrice enregistrée, une surcharge `annonce.manage` posée auparavant disparaît. s35a ne fait que rendre ce cas atteignable : c'est le premier module réel. Il n'y a aucune perte de sécurité, on revient au défaut du registre.

## Verdict

Je n'ai trouvé aucun constat critique ni majeur. Tous les points ci-dessus sont mineurs et restent pour le tour final des mineurs.

Max severity: minor
Ship allowed: yes
