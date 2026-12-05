# Revue — Story s35b-annonces-moderation

> Revue faite dans un contexte neuf. Chaque problème est classé critique, majeur ou mineur.
> Diff relu : `git diff main...feature/s35b-annonces-moderation`. Un commit (6cdd6512), 42 fichiers, +4961 / −98.
> Référentiel :
> - plan `docs/plans/s35b-annonces-moderation.md` (validated: yes) ;
> - `docs/research/s35b-annonces-moderation.md` ;
> - `docs/designs/s35b-annonces-moderation.md`, et les sections E, F et États de `docs/designs/s35a-annonces-socle-membre.md` ;
> - la story s35 dans `docs/stories.md` et les arbitrages de s35a ;
> - AGENTS.md, `.claude/rules/`, ADR 002, 003, 010 et 081.

## Conformité au plan

- [x] Le code fait ce que le plan demande. Je n'ai trouvé aucun ajout non justifié.

Les tâches, une par une :

1. **Repository** (`classified-ad-repository.ts`)
   - `listPendingClassifiedAdsDao` : filtre `organization_id` + `status = 'pending'`, tri `submitted_at asc, id asc`, jointure de la fiche pour son nom.
   - `getPublishedClassifiedAdsPageDao` : renvoie `{rows, total}`, tri `published_at desc, id desc`, `.limit/.offset`, et un `count()` sur le même `where`.
   - `decideClassifiedAdDao` : `UPDATE … WHERE id = $ AND status = 'pending' … RETURNING`. Le DAO n'a aucune colonne pour le décideur. `accept` n'écrit ni `rejection_reason` ni `rejected_at` (choix 8).
   - `getClassifiedAdByIdDao` est refactoré vers `selectAdWithCategoryAndMember()`. Les jointures restent les mêmes, donc le comportement de s35a ne change pas.
   - La suppression réutilise `deleteClassifiedAdDao` tel quel, comme le plan le demande.
   - Tout passe par `getDb()`. Les tests du SQL généré épinglent le tri, la pagination (`[ORG, 'published', 25, 50]` pour la page 3) et la condition `status = 'pending'` des trois décisions.
2. **Service et façade**
   - Les 8 services demandés existent.
   - La garde commune `requireClassifiedAdsManager` lève `AuthorizationError` avant toute lecture. Elle passe par `canPerformAction(user, org, ActionIdConst.CLASSIFIED_AD_MANAGE)`.
   - Toute écriture et toute lecture se font sous `withTenant`.
   - Le schéma Zod du rejet : `trim().min(1).max(500)`.
   - « Modifier puis accepter » réutilise `classifiedAdFieldsShape` et `hasAtLeastOneContact`, plus `requireOfferedCategory` sous le tenant.
   - Les décisions renvoient `decided | already_decided` (choix 6).
   - Les 8 entrées de la façade sont ajoutées. L'intercepteur, cité dans « Files touched », n'est pas modifié, et c'est correct : `createServiceInterceptor(classifiedAdServiceMethods, …)` enveloppe tous les exports du module. Les nouvelles fonctions sont donc journalisées, sans détails (`shouldLogDetails: () => false`).
3. **Pages, DAL et actions**
   - Pages présentes : `bureau/annonces/page.tsx` (E), `[id]/page.tsx` (F1), `[id]/modifier/page.tsx` (F3).
   - Chaque page appelle `requireEnabledModuleDal('annonces')` d'abord, puis le refus de s59 `<BureauAccessDenied namespace="BureauActionDenied" />` sans le droit. Les sections sont derrière `<Suspense>`.
   - Les 4 Server Actions appellent la garde de module en premier, puis `requireActionAuth`. Le service revérifie `annonce.manage`. `revalidatePath` porte sur les pages membre et bureau.
   - Choix 4 : l'entrée de la barre latérale et le retour des catégories visent maintenant `/bureau/annonces`.
   - Les 4 lectures DAL sont ajoutées, sans `'use cache'` (données d'administration).
   - Le test statique de garde de s35a couvre les nouveaux fichiers sans modification. Il est vert.
4. **e2e**
   - Le parcours simulé en SQL est remplacé par le vrai : soumission → rejet avec motif → l'auteur lit le motif, corrige et renvoie → le bureau modifie puis accepte → l'annonce est publiée dans sa catégorie, sans identité → l'auteur lit « Publiée après modification par le bureau » sans l'ancien motif → le bureau la supprime.
   - Module inactif sur Marketing Pro : vérifié.
   - Isolation SQL sous le scope de Marketing Pro, pour la file, l'examen, la page des publiées, accepter, rejeter et supprimer. Au navigateur, l'adresse directe de F1 et de F3 ne rend rien.
   - Nettoyage par `afterAll(cleanUpRun)` : tous les titres créés portent le marqueur `RUN`.
5. **Documentation**
   - `docs/design-system.md` gagne la §3.21, et `docs/architecture.md` est complété.
   - `pnpm check:rules` est vert.
   - Le commit embarque bien le plan, la recherche et le design, sans `docs/logs/`.

### Écarts déclarés par l'implémenteur

1. **`PublishedClassifiedAd` accepte `publishedAt: null`** — **accepté**. C'est la seule façon de réutiliser tel quel le composant de la page B (choix 9) pour une annonce en attente. Les appelants de s35a passent toujours une date, et `tsc` est vert.
2. **Props `namespace` et `authorName` de `DeleteMyClassifiedAdButton`** — **accepté**. Elles sont optionnelles, et le défaut `ClassifiedAdsPage.mine` conserve le comportement de s35a. Le paramètre `{name}` passé au texte de l'auteur est ignoré par l'ICU, donc sans effet.
3. **La suppression d'une annonce en attente se fait sur F1, sous un filet ; la file garde l'action unique « Examiner »** — **accepté**. C'est conforme au design E (une seule action) et à la §3.21. Le critère 3 (suppression d'une annonce en attente) reste atteignable et il est testé en unitaire. L'e2e ne couvre que la suppression d'une annonce publiée.
4. **F1/F3 sur une annonce déjà décidée → file avec E3 ; annonce absente → `notFound()`** — **accepté**. C'est le choix 6 à la lettre. Le `redirect()` dans un sous-arbre streamé est une simple commodité, pas un contrôle d'accès.
5. **Succès E3 via `?decision=acceptee|rejetee&annonce=<id>`, titre et catégorie relus sous le tenant** — **accepté**. Le chemin est sûr :
   - l'`adId` n'entre dans l'adresse que si le service l'a validé comme UUID et a écrit la décision ;
   - la page relit l'annonce via `getClassifiedAdForReviewDal` (sous `annonce.manage` et `withTenant`) ;
   - un identifiant malformé ou un tableau donne `undefined` ;
   - un statut qui ne correspond pas n'affiche rien ;
   - le titre est rendu par React, donc échappé.

   Une adresse forgée peut au pire afficher « Annonce acceptée » pour une annonce publiée **de son propre tenant**, au bureau qui la tape. Rien ne fuit d'un tenant à l'autre.
6. **Fil d'Ariane des catégories « Petites annonces » → `/bureau/annonces`** — **accepté**. C'est la conséquence directe du choix 4.
7. **25 par page partout ; « 10 cartes par page sous 640 px » non fait** — **accepté comme écart mineur** (voir Constats). La taille de page est décidée côté serveur, où la largeur d'écran n'est pas connue.
8. **File triée par date de première soumission ; une annonce renvoyée garde sa place** — **accepté**. Le design dit « plus ancienne d'abord (une file) ». `resubmitClassifiedAdDao` ne touche pas `submitted_at`, c'est donc cohérent, et la mention « Renvoyée après correction » signale le cas.
9. **e2e : la suppression par l'auteur (critère 3 de s35a) se fait sur une vraie annonce en attente** — **accepté**. La suppression par l'auteur « quel que soit le statut » reste couverte en unitaire (`classified-ad-service.test.ts`, `it.each(['pending', 'published', 'rejected'])`). Une assertion a été retirée : la lecture du motif sur la page de correction (`moreau.getByText(reason)`). Elle est remplacée par `myAdLine(moreau, title).toContainText(reason)`, ce qui évite le doublon de la route précédente masquée dans le DOM.

## Anti-hallucination

Chaque référence ci-dessous a été ouverte dans le dépôt.

- **Exports existants :**
  - `canPerformAction(user, organizationId, actionId): boolean` (`action-registry-authorization.ts:22`) ;
  - `ActionIdConst.CLASSIFIED_AD_MANAGE = 'annonce.manage'` ;
  - `withTenant(orgId, cb)` (`src/db/tenant-scope.ts:128`) ;
  - `requireEnabledModuleDal(moduleKey): Promise<TenantDTO>`, qui fait `notFound()` si le module est inactif ;
  - `requireActionAuth` (`user-dal.ts:47`), qui lève `AuthorizationError` sans session ;
  - `ValidationParsedZodError` et `NotFoundError` ;
  - `classifiedAdFieldsShape`, `hasAtLeastOneContact`, `atLeastOneContact` et `CLASSIFIED_AD_REJECTION_REASON_MAX_LENGTH = 500` ;
  - `requireOfferedCategory` et `parseOrganizationId` (service de s35a) ;
  - `listActiveCategoriesDao(org, CategoryDomainConst.CLASSIFIED_AD)` ;
  - `memberProfilePathOf` ;
  - `receivedAtPartsOf(date, locale)`, qui renvoie `shortDate`, `hour` et `minute` ;
  - `ClassifiedAdDate` ;
  - `BureauAccessDenied`, avec sa prop `namespace` ;
  - `ClassifiedAdFormPage.${mode}`, qui lit bien `ClassifiedAdFormPage.board.idle/pending` ;
  - `asc` de drizzle-orm.
- **Clés i18n :** toutes celles utilisées (`BureauClassifiedAdsPage.*`, `ClassifiedAdFormPage.board.*`) sont présentes dans `messages/fr.json`. Le seul texte en dur côté serveur est le message de `AuthorizationError` du service. Il n'est jamais affiché : l'action le traduit en `errors.forbidden`, sur le patron de `AD_NOT_FOUND` de s35a.
- **`ValidationParsedZodError` n'hérite pas de `ValidationError`.** Un `adId` malformé dans « modifier puis accepter » tombe donc dans `failed`, et non dans l'erreur de catégorie. C'est le comportement voulu.
- **Comportement Next 16 vérifié dans `node_modules`.** `server-action-reducer.js:241-259` : quand une Server Action redirige, la promesse côté client est **rejetée** avec une erreur de redirection, puis le reducer navigue malgré tout. C'est la source du premier constat mineur.

## Respect des règles

- **Multi-tenant**
  - Aucune nouvelle table et aucune migration.
  - Tout DAO passe par `getDb()`, et tout chemin du service passe sous `withTenant`.
  - Aucun `withRlsBypass` dans le diff (grep vide).
  - La décision et la suppression filtrent par `id` sous la RLS forcée, comme `resubmitClassifiedAdDao` en s35a. L'e2e prouve qu'elles ne touchent aucune ligne depuis l'autre tenant.
  - `getClassifiedAdForReviewService` revérifie aussi `row.organizationId`.
- **Autorisation**
  - Les 8 services ont la garde `annonce.manage`, testée par rôle : invité, membre et Bureau privé du droit par surcharge sont refusés **sans appel DAO** ; Bureau, Présidence et SuperAdmin passent.
  - Les pages affichent le refus de s59.
- **Décision unique :** `WHERE status = 'pending'`. Une annonce déjà traitée ou supprimée renvoie `already_decided` → E3. C'est testé au DAO, au service, à l'action et à la page.
- **Décideur, email, expiration :** aucun décideur stocké ni affiché (DTO sans le champ ; l'historique s'écrit « Rejetée le … : « … », puis renvoyée après correction »). Aucun email, aucune `scheduled_job`, aucune date de fin (test « n'écrit ni le décideur, ni une date de fin, ni une tâche planifiée »).
- **Rien en dur (ADR 010) :** la taille de page de 25 est une constante d'interface (§2.1), pas un paramètre d'association. Les catégories sont lues en base.
- **Architecture en couches :**
  - présentation → DAL/façade → service → repository ;
  - aucun import de `src/db/models` côté présentation, les types viennent de `services/types/domain` ;
  - l'action « modifier puis accepter » lit les catégories par la DAL, sur le même patron que l'action membre de s35a.
- **Cache Components :**
  - aucun `'use cache'` ;
  - aucune session attendue au niveau d'un layout ;
  - les pages n'attendent que `params`/`searchParams` et la garde de module (le layout `[locale]` est déjà `instant = false`) ;
  - les lectures dépendant de la session sont derrière `<Suspense>`.
- **Un commit par story :** respecté.

## Tests

- `pnpm test --run` (suite complète) :
  - `Test Files  2 failed | 576 passed (578)`
  - `Tests  2 failed | 7744 passed | 1 skipped (7747)`
- Les 2 échecs sont des **timeouts du montage 9p** (`Test timed out in 15000ms` / `in 5000ms`), dans des fichiers étrangers à la story : `src/app/[locale]/fonts.test.ts` et `src/lib/better-auth/magic-link-integration-imports.test.ts`. Relancés seuls, ils passent tous les deux :
  - `magic-link-integration-imports.test.ts` : `Test Files  1 passed (1)`, `Tests  2 passed (2)`
  - `fonts.test.ts` : `Test Files  1 passed (1)`, `Tests  5 passed (5)`
- Aucun échec réel.
- `pnpm lint` : `✖ 2 problems (0 errors, 2 warnings)`. Les deux avertissements portent sur `.remember/tmp/last-ndc.ts` et `.scratch/check-migration.mjs`, hors du dépôt suivi et hors de la story. Code de sortie 0.
- `pnpm exec tsc --noEmit` : aucune sortie, code de sortie 0.
- `pnpm check:rules` : `✅ Règles et documentation alignées sur le code.`
- e2e : non exécuté en local (CI seulement). Relu statiquement :
  - les locators sont scopés par rôle (`region`, `row`, `status`, `dialog`, `alertdialog`, `definition`), qui ignorent la route précédente masquée ;
  - les `getByText` non scopés ne servent qu'à des `toHaveCount(0)`, où un doublon masqué ne change rien ;
  - l'ouverture de la file passe par `goto` ;
  - nettoyage par marqueur ;
  - l'accès croisé est prouvé en SQL sous le rôle applicatif et au navigateur.
- Les assertions épinglent bien les critères :
  - le SQL conditionnel au statut ;
  - `already_decided` à chaque couche ;
  - le motif conservé à l'acceptation, mais absent de « Mes annonces » pour une annonce publiée (`my-classified-ads.test.tsx`) ;
  - l'aperçu sans identité ;
  - le refus avant toute lecture.

## Régressions

- **`getClassifiedAdByIdDao`** : refactor sans changement de requête. Il est utilisé par la correction et la suppression côté membre (s35a), dont les tests restent verts.
- **`ClassifiedAdForm`** : le mode `board` est additif. `cancelHref` vaut par défaut `CLASSIFIED_ADS_PAGE_PATH`, et les modes `submit`/`resubmit` sont inchangés (tests verts).
- **`DeleteMyClassifiedAdButton`** : les nouvelles props sont optionnelles et le namespace par défaut est inchangé.
- **`PublishedClassifiedAd`** : seule la ligne « Publiée le » devient conditionnelle. Une annonce publiée a toujours `published_at`.
- **Barre latérale et écran des catégories** : tests mis à jour sciemment (cible de l'entrée, test s31 « Documents », fil d'Ariane). `matchesSubroutes` couvre `/bureau/annonces/categories`.
- **Hors du diff :** matrice des droits, `email-service` et modèle sont non touchés, comme le plan le prévoit.

## Constats

- **mineur** — `src/components/features/classified-ad/accept-classified-ad-button.tsx:32` et `src/components/features/classified-ad/reject-classified-ad-dialog.tsx:116`. **Le `catch` avale l'erreur de redirection de Next.**
  - Mécanisme : sous Next 16, une Server Action qui fait `redirect()` rejette sa promesse côté client (`server-action-reducer.js:241-259`), puis navigue quand même.
  - Conséquence sur le chemin du **succès** : `setError(t('errors.failed'))` ou `setFailure(tErrors('failed'))` affiche « La décision n'a pas été enregistrée… » dans F1.
  - La navigation vers la file a bien lieu. En revanche, la route F1 reste montée et masquée (comportement de Next 16) : un « Précédent » du navigateur peut réafficher l'examen avec cette fausse erreur, ou avec le `dialog` de rejet encore ouvert, alors que la décision est prise.
  - Le même patron existe déjà dans `ClassifiedAdForm` (s35a), réutilisé ici pour F3.
  - Correctif : `unstable_rethrow(error)` dans le `catch`, sur le modèle de `src/app/[locale]/(auth)/action.ts`, ou ignorer l'erreur quand `isRedirectError`.
- **mineur** — `src/app/[locale]/(bureau)/bureau/annonces/page.tsx:55` et `src/db/repositories/classified-ad-repository.ts:211`.
  - `?page=100000000000000000000` passe le `parseInt` et le schéma (`z.number().int().min(1)`).
  - L'offset calculé, `2.5e21`, est envoyé à Postgres sous la forme `"2.5e+21"`. Postgres le refuse, et la page tombe en erreur au lieu d'être ramenée à la dernière page.
  - Le cas ne touche que le bureau et suppose une adresse forgée. Correctif : borner `page` (par exemple `.max(Number.MAX_SAFE_INTEGER / pageSize)`) ou le ramener avant la requête.
- **mineur** — `src/app/[locale]/(bureau)/bureau/annonces/actions.ts:113`.
  - `rejectClassifiedAdAction` valide le motif **avant** `requireActionAuth()` (ligne 120). Le plan prescrit l'ordre garde du module → `requireActionAuth`.
  - Une requête sans session reçoit donc « Écrivez le motif… » au lieu d'un refus. Rien ne fuit et rien n'est écrit.
- **mineur** — `src/app/[locale]/(bureau)/bureau/annonces/actions.ts:189`.
  - Dans `editAndAcceptClassifiedAdAction`, une `AuthorizationError` (Bureau privé du droit entre l'affichage et l'envoi) tombe dans `{status: 'failed'}`. Le formulaire affiche alors l'échec générique, et non le refus `errors.forbidden` que donnent les trois autres actions.
- **mineur** — écart 7, `src/components/features/classified-ad/bureau-classified-ads.tsx`. Le design E prévoit « 10 cartes par page » sous 640 px. La liste reste à 25 cartes par page sur mobile. L'écart est déclaré, sans impact fonctionnel.
- **mineur** — `src/services/__tests__/classified-ad-moderation-service.test.ts:221`. `await expect(operation()).resolves.not.toThrow()` est une assertion faible : elle ne prouve que l'absence de rejet. Les effets sont épinglés dans les tests dédiés plus bas, donc la couverture réelle n'en souffre pas.
- **mineur** — couverture e2e. Deux chemins ne sont prouvés qu'en unitaire :
  - la suppression **d'une annonce en attente** par le bureau (depuis F1) ;
  - l'affichage E3 « déjà traitée ».

  L'e2e couvre la suppression d'une annonce publiée et les décisions réussies.

## Verdict

Je n'ai trouvé aucun constat critique ni majeur.
- Les trois critères de la story sont couverts : accepter, modifier puis accepter, rejeter avec motif ; publication lue dans sa catégorie ; suppression par le bureau sans expiration.
- L'isolation est prouvée par l'e2e croisé.
- La garde de module, l'autorisation `annonce.manage`, le scope tenant et la décision conditionnelle sont en place à chaque couche.
- Les écarts déclarés sont acceptés.

Les constats sont mineurs et restent pour le tour final des mineurs. Le premier (redirection avalée côté client) mérite d'être traité en même temps que le même patron hérité de s35a dans `ClassifiedAdForm`.

Max severity: minor
Ship allowed: yes
