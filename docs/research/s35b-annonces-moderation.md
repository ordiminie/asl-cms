# Research — Story s35b-annonces-moderation

Recherche faite le 5 décembre 2026 sur `main` à `6fdb535c` (s35a fusionnée, PR #100). Elle complète
`docs/research/s35a-annonces-socle-membre.md`, dont la section « Arbitrages » fait toujours foi, et
vérifie les hypothèses du plan de s35b, écrit avant la fusion.

## Target story

**En tant que** membre du bureau **je veux** accepter, modifier ou rejeter les annonces soumises
**afin de** ne publier entre voisins que des annonces conformes. Complexité 2, dépend de s35a.

1. Le bureau accepte telle quelle, modifie puis accepte, ou rejette avec un motif ; l'auteur est
   informé de la décision.
2. L'acceptation publie l'annonce : elle apparaît sur la page des annonces, triée par catégorie puis
   par date, visible des seuls membres connectés.
3. Le bureau supprime une annonce publiée ou en attente ; avec la suppression par son auteur, c'est la
   seule façon dont une annonce quitte la page — aucune expiration automatique.

## Current state of the code

- **Repository** `src/db/repositories/classified-ad-repository.ts` : `createClassifiedAdDao`,
  `listPublishedClassifiedAdsDao(organizationId)` (toutes, `publishedAt desc`, sans pagination),
  `listClassifiedAdsOfProfilesDao(profileIds)`, `getClassifiedAdByIdDao(id)` →
  `ClassifiedAdWithMemberRow | undefined` (avec `memberName`), `countClassifiedAdsByCategoryDao`,
  `resubmitClassifiedAdDao(input)`, `deleteClassifiedAdDao(id): boolean` (suppression physique, tout
  statut, sans condition d'auteur). Tous par `getDb()` ; `withTenant` est posé dans le service.
- **Service** `src/services/classified-ad-service.ts` : lectures et écritures du membre,
  `canManageClassifiedAdsService(organizationId): Promise<boolean>`. Le droit se lit par
  `canPerformAction(user, organizationId, ActionIdConst.CLASSIFIED_AD_MANAGE)` (synchrone, booléen,
  `./authorization/action-registry-authorization`). Façade et intercepteur sous
  `src/services/facades/` (`createServiceInterceptor`, `shouldLogDetails: () => false`).
- **Types** `src/services/types/domain/classified-ad-types.ts` : statuts `pending | published |
  rejected` ; transitions `accept | accept_edited | reject{reason} | resubmit` avec la règle pure
  `nextClassifiedAdStatus` (`rules/classified-ad-rules.ts`) ;
  `CLASSIFIED_AD_REJECTION_REASON_MAX_LENGTH = 500`. Colonnes `rejectionReason`, `rejectedAt`,
  `resubmittedAt`, `editedByBoard`, `publishedAt` ; **aucune colonne de décideur**. Aucun DTO bureau.
- **Validation** `classified-ad-validation.ts` : schémas du membre ; aucun schéma de motif de rejet.
- **DAL** `src/app/dal/classified-ad-dal.ts` : lectures du membre et
  `canManageCurrentClassifiedAdsDal()` **déjà présente**.
- **Bureau** : seul `(bureau)/bureau/annonces/categories/{page,actions}.ts(x)` existe ;
  `BACK_HREF = '/bureau'` avec un commentaire qui annonce `/bureau/annonces` en s35b. Barre :
  `bureau-sidebar.tsx:104`, `href: '/bureau/annonces/categories'`.
- **Composants** `src/components/features/classified-ad/` : `ClassifiedAdForm({categories, action,
  mode = 'submit', initialValues})`, `ClassifiedAdFormMode = 'submit' | 'resubmit'`, libellés
  `ClassifiedAdFormPage.${mode}` ; `PublishedClassifiedAd({ad})` (`classified-ad-groups.tsx:64`) rend
  une annonce de la page B mais **n'est pas exporté** ; `MyClassifiedAds` n'affiche le motif que si
  `status === 'rejected'`.
- **e2e** `e2e/classified-ads.spec.ts` : publication simulée par `publishAdOfTenantA(adId)` (critères 1
  et 3), rejet simulé par `insertAdOfTenantA({status: 'rejected', …})` (D2) ; critère 4 sur Marketing
  Pro (module inactif, `BOARD_B`) ; isolation prouvée en SQL sous le scope B. Bureau TechCorp :
  `OWNER_A`.

## Anchor points

- Repository : trois DAO à ajouter (file, page des publiées, décision conditionnelle) ; suppression
  réutilisée telle quelle.
- Service : garde qui lève `AuthorizationError` sur `annonce.manage`, sur le patron
  `requireQuestionsManager` (`member-question-service.ts:79`).
- Pages bureau sous `(bureau)/bureau/annonces/` : `page.tsx`, `[id]/page.tsx`,
  `[id]/modifier/page.tsx`, `actions.ts`.
- Pagination : patron `bureau/questions/page.tsx` (`searchParams.page` ramené à 1 au moins,
  `<Suspense key={current}>`, `MEMBER_QUESTIONS_BUREAU_PAGE_SIZE = 25`, DAO `{rows, total}` en
  `.limit/.offset`, service qui ramène la page à `totalPages`). Le composant `Pagination` est local à
  `member-question-list.tsx:241`, pas partagé.
- Refus sans le droit : `Promise.all([requireCurrentTenantDal(), canManage…Dal()])` puis
  `<BureauAccessDenied namespace="BureauActionDenied" />` (s59).
- Actions : patron `annonces/categories/actions.ts` — `requireEnabledModuleDal('annonces')`,
  `getTranslations`, `requireActionAuth()`, façade, `revalidatePath`, `AuthorizationError` →
  `errors.forbidden`. Aucun `updateTag` dans `(bureau)`.
- Décision déjà prise : aucun `already_decided` n'existe ; précédent le plus proche, le résultat
  `{status: 'changed'} | {status: 'stale'}` des signalements (`incident-report-types.ts:118`,
  `bureau/signalements/actions.ts`).

## Verified APIs / functions

Voir « Current state » : noms et signatures relevés dans le code de `main` à `6fdb535c`.

## Traps & constraints

- **Design system** : §3.18 est pris (s31, documents partagés) ; les sections vont jusqu'à §3.20.
  L'écran de modération va en **§3.21**.
- **Catégories en mode bureau** : `getMyClassifiedAdCategoriesDal` et
  `listMyClassifiedAdCategoriesService` renvoient `undefined` pour un compte sans fiche (une
  présidence ou un SuperAdmin peut n'en avoir aucune). Le formulaire du bureau lit les catégories
  actives par une lecture bureau sous `annonce.manage`, et a son propre sous-namespace de libellés.
- **Accès croisé en e2e** : le module est inactif sur Marketing Pro ; au navigateur, la garde du
  module répond avant toute RLS. L'isolation des nouvelles lectures se prouve en SQL sous le scope B
  (comme le test d'isolation de s35a) ; le navigateur vérifie l'absence de contenu (`notFound()` rend
  un 200).
- **Test de barre** : changer la cible de l'entrée casse aussi le test s31 « Documents »
  (`bureau-sidebar.test.tsx:358`, `indexOf('/bureau/annonces/categories')`), en plus des lignes 482,
  497, 504.
- **Test statique de garde** (`src/app/[locale]/classified-ad-module-guard.test.ts`) : parcours
  récursif de `(bureau)/bureau/annonces` ; les nouveaux `page.tsx` et `actions.ts` sont couverts sans
  modification.
- **Historique de rejet** : le renvoi ne remet pas à zéro `rejectionReason` ni `rejectedAt` ; F1 lit
  l'historique dans la ligne. À l'acceptation, ces champs peuvent rester : « Mes annonces » ne montre
  le motif que d'une annonce `rejected`.

## Open questions

Aucune question produit ouverte : les arbitrages du 4 décembre 2026 et les critères tranchent. Les
choix techniques ci-dessus sont portés au plan.
