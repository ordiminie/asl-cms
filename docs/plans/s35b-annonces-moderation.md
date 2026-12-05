---
validated: yes
---

# Plan — Story s35b-annonces-moderation

Branch: `feature/s35b-annonces-moderation`, créée depuis `main` à jour **après la fusion de s35a**
(vérifier `origin/main..main` vide avant de brancher). Ne pas embarquer `docs/logs/`. Le commit de
story embarque ce plan, `docs/research/s35b-annonces-moderation.md` (état de `main` après s35a, 5 décembre
2026) et `docs/designs/s35b-annonces-moderation.md` (renvoi aux écrans E et F de s35a) ; le design de s35a
et l'ADR 081 sont déjà sur `main` et ne sont pas recopiés. Aucune migration attendue (le modèle complet est posé par s35a). La revue arrive au ship.

Sources : `docs/research/s35b-annonces-moderation.md` (noms et signatures vérifiés sur `main`, pièges),
`docs/research/s35a-annonces-socle-membre.md` (section « Arbitrages » qui fait foi, y compris
ceux du 4 décembre 2026), `docs/designs/s35a-annonces-socle-membre.md` (+ `.html`, référence visuelle
seulement ; écrans E et F), `docs/plans/s35a-annonces-socle-membre.md` (décisions D1 à D18 et choix
tranchés, qui s'appliquent ici), ADR 002/003 (RLS), ADR 018 et 080 (registre d'actions), ADR 081.

Scindée de s35 le 4 décembre 2026. Cette story porte les tâches marquées [b] du plan d'origine :
file du bureau, examen, accepter, modifier puis accepter, rejeter avec motif, suppression par le
bureau. Elle **dépend de s35a mergée** : modèle `classified_ad` et transitions (D16, D17), action
`annonce.manage`, filtrage par module, `ClassifiedAdForm`, page des annonces et « Mes annonces ».

## Target story

**En tant que** membre du bureau **je veux** accepter, modifier ou rejeter les annonces soumises
**afin de** ne publier entre voisins que des annonces conformes. Complexité annoncée : 2.

1. Le bureau accepte telle quelle, modifie puis accepte, ou rejette avec un motif ; l'auteur est
   informé de la décision.
2. L'acceptation publie l'annonce : elle apparaît sur la page des annonces, triée par catégorie puis
   par date, visible des seuls membres connectés.
3. Le bureau supprime une annonce publiée ou en attente ; avec la suppression par son auteur (s35a),
   c'est la seule façon dont une annonce quitte la page — aucune expiration automatique.

(Critères 2, 3 et 5 côté bureau de s35 entière, dans cet ordre.)

## Décisions

Reprises du plan de s35a (arbitrages et choix confirmés le 4 décembre 2026) ; celles qui touchent
cette story :

- **Auteur informé sans email** (s35a D1) : la décision se lit dans « Mes annonces » (statut, motif,
  « publiée après modification par le bureau ») et l'alerte de la carte du hub ; aucun envoi.
- **Pas d'email au bureau** (s35a D8) : la file « À modérer » suffit.
- **`annonce.manage`** (s35a D10) garde toutes les opérations du bureau ; un Bureau à qui la matrice
  retire ce droit reçoit le refus de s59.
- **Historique sans le nom du décideur** (s35a D6, arbitrage du 4 décembre 2026) : F1 affiche
  « Rejetée le … : « motif », puis renvoyée après correction », **sans « par … »** ; la maquette F1,
  qui l'écrit, est corrigée à l'exécution (le HTML de référence n'est pas retouché).
- **Fiche close (s57)** (s35a D7) : ses annonces publiées restent dans « Publiées » jusqu'à suppression
  par le bureau ; aucun traitement particulier.
- **Décision unique** (s35a D17) : toute décision s'écrit `UPDATE … WHERE status = 'pending'` ; une
  annonce déjà traitée ou supprimée rend `already_decided` (erreur E3 du design).

## Choix tranchés au plan

1. **Le bureau voit le nom de la fiche** dans la file et à l'examen (lien vers la fiche) ; l'aperçu
   « Ce que les membres liront » reste sans identité, identique à la page B.
2. **Pagination** : file « À modérer » sans pagination (plus ancienne d'abord) ; « Publiées » du bureau
   25 par page (« Précédent / Suivant », patron `bureau/questions/page.tsx`).
3. **Motif de rejet** : 1 à 500 caractères (plafond posé par s35a dans `classified-ad-types.ts`).
4. **Points d'entrée** : l'entrée « Petites annonces » de la barre et le lien de retour de l'écran des
   catégories passent de `/bureau/annonces/categories` et `/bureau` (s35a) à `/bureau/annonces`.
5. **Design system** : l'écran de modération (dernier des six manques du design) est inscrit dans
   `docs/design-system.md` en **§3.21** (§3.18 est pris par s31) dans le commit de story.
6. **Décision déjà prise** : les services de décision renvoient `{status: 'decided'} |
   {status: 'already_decided'}` (patron `changed | stale` des signalements, `incident-report-types.ts`) ;
   l'action rend l'erreur E3 sur la file. Une annonce introuvable (supprimée, autre tenant) donne le même
   `already_decided` à la décision et `notFound()` à l'examen.
7. **Catégories du formulaire du bureau** : lecture bureau des catégories actives sous `annonce.manage`
   (`listClassifiedAdCategoriesForBoardService`) ; `listMyClassifiedAdCategoriesService` renvoie
   `undefined` pour un compte sans fiche et ne sert pas ici. Mode `board` de `ClassifiedAdForm`, libellés
   `ClassifiedAdFormPage.board`.
8. **Historique conservé à l'acceptation** : accepter ne remet pas à zéro `rejection_reason` ni
   `rejected_at` (F1 lit l'historique dans la ligne) ; « Mes annonces » n'affiche le motif que d'une
   annonce `rejected`, un test le verrouille pour une annonce publiée après un rejet.
9. **Aperçu identique à la page B** : `PublishedClassifiedAd` (`classified-ad-groups.tsx`) est exporté
   et réutilisé tel quel.
10. **Pagination des « Publiées »** : pas de composant partagé ; « Précédent / Suivant » local à la
    liste du bureau, sur le patron de `member-question-list.tsx`.

## Tasks (ordered)

1. [x] **Repository : lectures et décision du bureau.** Dans `classified-ad-repository.ts` :
       `listPendingClassifiedAdsDao(organizationId)` (plus ancienne d'abord, nom de la fiche),
       `getPublishedClassifiedAdsPageDao(organizationId, page, pageSize)` (`{rows, total}`,
       `.limit/.offset`, plus récente d'abord), `decideClassifiedAdDao` (`WHERE status = 'pending'`,
       `.returning()`, renvoie la ligne ou rien, patron `resubmitClassifiedAdDao`). La suppression par le
       bureau réutilise `deleteClassifiedAdDao` tel quel. **Vérif** : tests du SQL généré — tri,
       pagination, condition de statut de l'écriture conditionnelle.

2. [x] **Service bureau et façade.** Dans `classified-ad-service.ts`, sous `annonce.manage`
       (`canPerformAction`) : `listPendingClassifiedAdsService`, `getPublishedClassifiedAdsPageService
       (organizationId, page)`, `getClassifiedAdForReviewService(organizationId, id)`,
       `listClassifiedAdCategoriesForBoardService(organizationId)` (choix 7),
       `acceptClassifiedAdService`, `editAndAcceptClassifiedAdService` (mêmes règles de saisie que le
       membre, catégorie active, `edited_by_board`), `rejectClassifiedAdService` (motif obligatoire),
       `deleteClassifiedAdService` ; garde commune qui lève `AuthorizationError` (patron
       `requireQuestionsManager`, `member-question-service.ts`). `canManageClassifiedAdsService` existe
       déjà (s35a), réutilisé. Validation du motif de rejet dans
       `classified-ad-validation.ts`. **Vérif** (par rôle : membre refusé, bureau, présidence,
       SuperAdmin ; bureau privé du droit par surcharge refusé) : accepter → `published` +
       `published_at` (critères 1, 2) ; modifier puis accepter → contenu modifié et `edited_by_board` ;
       rejeter sans motif refusé ; décision sur une annonce non `pending` ou introuvable → `already_decided` (choix 6) ; acceptation
       qui conserve `rejection_reason` (choix 8) ;
       suppression par le bureau (critère 3) ; aucune expiration (aucun `scheduled_job`, aucune date de
       fin) ; aucun identifiant du décideur écrit.

3. [x] **Bureau : file, examen et décisions.** DAL : `canManageCurrentClassifiedAdsDal` existe déjà (s35a), réutilisée ; lectures du bureau
       ajoutées. Pages `src/app/[locale]/(bureau)/bureau/annonces/page.tsx` (E : « À modérer » +
       « Publiées » paginée, « Gérer les catégories »), `[id]/page.tsx` (F1 : détail, historique **sans
       « par … »**, aperçu identique à la page B, trois décisions, `dialog` de rejet F2),
       `[id]/modifier/page.tsx` (F3, `ClassifiedAdForm` en mode bureau) ; Server Actions
       `bureau/annonces/actions.ts` (accepter, modifier puis accepter, rejeter, supprimer) — chacune
       `requireEnabledModuleDal('annonces')` d'abord, puis `requireActionAuth`, `revalidatePath` des
       pages membre et bureau ; refus `<BureauAccessDenied namespace="BureauActionDenied" />` sans le
       droit (s59). Entrée de barre et lien de retour des catégories vers `/bureau/annonces` (choix 4).
       Libellés `BureauClassifiedAdsPage`. États E1 à E3, F1 à F4. **Vérif** : tests de page (file vide
       E2, « Renvoyée après correction », historique sans nom de décideur, refus d'accès, aperçu sans
       identité) ; tests d'action (succès, motif vide, `already_decided` → erreur E3, module inactif) ;
       `bureau-sidebar.test.tsx` mis à jour sciemment (cible de l'entrée, y compris le test s31
       « Documents » qui cherche `/bureau/annonces/categories`) ; `my-classified-ads` : motif absent d'une
       annonce publiée après rejet (choix 8) ; le test statique de garde de
       s35a couvre les nouveaux fichiers sans modification.

4. [x] **e2e de la modération.** Dans `e2e/classified-ads.spec.ts` (CI seulement), remplacer la
       publication et le rejet simulés en SQL de s35a par le vrai parcours : un membre de TechCorp
       soumet → le bureau la rejette avec motif → l'auteur lit le motif, corrige, renvoie → le bureau la
       modifie puis l'accepte → elle apparaît dans sa catégorie pour un autre membre, avec les seules
       coordonnées saisies, et l'auteur lit « publiée après modification » (critères 1, 2) → le bureau
       supprime une annonce publiée (critère 3). Module désactivé : `/bureau/annonces` sans contenu du
       module sur Marketing Pro. **Accès croisé** : le module étant inactif sur Marketing Pro, la garde du module y répond
       avant la RLS ; l'isolation des nouvelles lectures (file, examen par id, page des publiées) se
       prouve donc **en SQL sous le scope de Marketing Pro**, comme le test d'isolation de s35a, et le
       navigateur vérifie l'absence de tout contenu de l'annonce à son adresse directe (`notFound()` rend
       un 200). Nettoyage de ce que la spec crée.

5. [x] **Documentation et contrôles.** `docs/design-system.md` (choix tranché 5) ;
       `docs/architecture.md` si la description du module change. `pnpm lint`,
       `pnpm exec tsc --noEmit`, `pnpm check:rules`, `pnpm test --run` verts (copie sur disque local si
       le montage 9p fait expirer des workers ; un timeout n'est jamais vert). Pas de `pnpm build`
       local ; e2e en CI.

## Files touched

- Persistance : `src/db/repositories/classified-ad-repository.ts` (+ test).
- Services : `classified-ad-service.ts`, `facades/classified-ad-service-facade.ts`,
  `facades/interceptors/classified-ad-service-logger-interceptor.ts`,
  `validation/classified-ad-validation.ts` (+ tests).
- DAL : `src/app/dal/classified-ad-dal.ts`.
- Présentation bureau : `(bureau)/bureau/annonces/{page,actions}.tsx`, `[id]/page.tsx`,
  `[id]/modifier/page.tsx`, `categories/page.tsx` (lien de retour),
  `components/features/association/bureau-sidebar.tsx`, `components/features/classified-ad/*`
  (file, examen, dialogue de rejet, mode bureau du formulaire).
- Données et docs : `messages/fr.json`, `docs/design-system.md`, `e2e/classified-ads.spec.ts`,
  `docs/research/s35b-annonces-moderation.md`, `docs/designs/s35b-annonces-moderation.md`.
- `classified-ad-groups.tsx` (export de `PublishedClassifiedAd`), `classified-ad-form.tsx` (mode
  `board`), `my-classified-ads.tsx` (test seulement, choix 8).

Tests existants modifiés sciemment : `bureau-sidebar.test.tsx` (cible de l'entrée),
`e2e/classified-ads.spec.ts` (parcours simulé remplacé). Non touchés : modèle et migrations,
`canPerformAction`, `email-service.ts`, `email-send-types.ts`, filtrage par module, hub.

## Test strategy

- **Unitaires (Vitest, `pnpm test --run`)** : SQL généré des DAO du bureau (écriture conditionnelle au
  statut, pagination) ; services par rôle avec DAO mockés (membre, bureau, présidence, SuperAdmin,
  droit retiré par surcharge) ; composants (file, examen, historique, dialogue de rejet, formulaire en
  mode bureau) ; Server Actions (garde de module d'abord, `already_decided`).
- **e2e (Playwright, CI GitHub seulement)** : soumission → rejet → correction → modification et
  acceptation → publication → suppression par le bureau ; **accès croisé TechCorp / Marketing Pro**
  sur la file et l'examen.

## Definition of Done

- Une PR, un commit de story, branche `feature/s35b-annonces-moderation`, ouverte après la fusion de
  s35a.
- Les trois critères couverts par au moins un test ; l'isolation par l'e2e croisé.
- `getDb()` + `withTenant` partout ; aucun `withRlsBypass` nouveau ; garde
  `requireEnabledModuleDal('annonces')` sur chaque nouvelle page et action (test statique de s35a vert).
- Aucun email envoyé, aucune expiration, aucun nom de décideur stocké ni affiché.
- Aucune régression : parcours membre de s35a, écran des catégories, barre latérale, matrice des droits.
- Revue passée (`Ship allowed: yes`), CI verte ; déploiement avec le prochain passage en production ;
  activation du module chez La Fourche décidée à part, une fois cette story livrée.

## Correctif après la CI (5 décembre 2026)

L'e2e `s35b critères 1 à 3` (PR #101) échoue à `e2e/classified-ads.spec.ts:531` : le résumé « Un point
à corriger. » n'apparaît pas après un premier clic sur « Rejeter l'annonce » avec un motif vide. Cause :
le `textarea`, focalisé à l'ouverture du `dialog`, perd le focus au `mousedown` du bouton ; la validation
au _blur_ (design system §2.1) affiche le message sous le champ, le bouton descend, le `mouseup` tombe
hors du bouton et le clic est perdu — rien n'est soumis.

**Arbitrage de l'utilisatrice : corriger le composant.**

6. [x] **Le bouton de soumission ne fait pas perdre le focus au champ.** Dans
       `reject-classified-ad-dialog.tsx`, empêcher le `mousedown` du bouton « Rejeter l'annonce » de
       retirer le focus au `textarea` (`onMouseDown={(event) => event.preventDefault()}`) : pas de
       validation au _blur_ ni de décalage avant le clic, le premier clic soumet et affiche le résumé.
       Le clavier et la validation au _blur_ en quittant le champ autrement sont inchangés. **Vérif** :
       test de composant qui épingle que le `mousedown` du bouton est empêché (`fireEvent.mouseDown`
       renvoie `false`) et que le premier envoi d'un motif vide affiche le résumé ; e2e inchangée.
