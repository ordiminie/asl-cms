# Revue — Story s34-module-voirie (tour 2)

> Revue faite avec un regard neuf. Chaque problème est classé : critical / major / minor.
> Diff relu : `git diff main...feature/s34-module-voirie`, soit 2 commits et 93 fichiers :
> - 985294a9 : le commit de la story ;
> - 19fcdbd2 : le correctif de revue M1, que j'ai relu comme du code neuf.

## Historique

**Tour 1** : `Max severity: major`, `Ship allowed: yes`.
- **Un major, M1.** Une course entre la suppression d'un statut `voirie_status` et la création ou la modification d'un élément contournait l'arbitrage A2 (« un statut encore porté ne se supprime pas »).
  - Côté suppression : le compteur d'usage était lu sans verrou.
  - Côté écriture : le statut était vérifié dans une transaction et l'élément écrit dans une autre.
- **Trois mineurs : m1, m2 et m3.**

**Décision de l'utilisatrice** (tâche 12 du plan, « Correctif de revue ») : corriger M1 avant de livrer. Les mineurs m1 à m3 restent ouverts pour le tour final des mineurs.

**Ce qui a été corrigé (19fcdbd2) :**
- **Écriture d'un élément.** `createVoirieItemAtEndTxnDao` et `updateVoirieItemTxnDao` relisent le statut sous `FOR SHARE`, en tête de leur transaction, avec ces filtres : id, `organization_id`, domaine `voirie_status`, `deleted_at IS NULL`. Si la relecture ne rend rien, ils renvoient `inactive_status`, n'écrivent rien, et le service lève `ValidationError`.
  - `requireActiveStatus` (la lecture séparée) est supprimée.
  - Le nom du statut renvoyé vient désormais de la relecture verrouillée.
- **Suppression d'un statut.** `deleteAssociationCategoryService`, pour le seul domaine `voirie_status`, appelle le nouveau `lockActiveCategoryForUpdateDao` (`FOR UPDATE`), puis compte les usages, puis fait la suppression logique, le tout dans un seul `withTenant`.
- **ADR 082.** Un ajout daté du 7 décembre 2026 décrit la course et son correctif.

**Résultat : M1 est clos.** Détail de la vérification ci-dessous.

## Conformité au plan

- [x] Le code fait ce que le plan demande, rien de plus.

Les tâches 1 à 11 sont inchangées depuis le tour 1 : toutes présentes et cochées.

La tâche 12 est faite à la lettre et cochée :
- verrou `FOR SHARE` dans la transaction d'écriture ;
- côté suppression : `FOR UPDATE`, puis comptage, puis suppression, dans une seule transaction ;
- tests du SQL émis et de l'ordre ;
- test de service « statut supprimé entre-temps → refus, aucune écriture » ;
- ajout daté dans l'ADR 082.

Le correctif ne contient rien que le plan ne demande pas. Il ne touche aucun écran. `docs/logs/` n'est pas commité.

## Anti-hallucination

- [x] Aucune API, fonction ni import inventé : j'ai ouvert et vérifié chacun.
  - **`withTenant` est bien une seule transaction.** `src/db/tenant-scope.ts` : `runInTenantScope` ouvre `db.transaction(...)` et publie `transaction` dans l'`AsyncLocalStorage`. `getDb()` rend cette transaction à l'intérieur du scope.
  - **La transaction imbriquée partage bien la transaction du tenant.** `getDb().transaction(...)` y appelle `NodePgTransaction.transaction`, qui émet `savepoint spN` sur la même session. Vérifié dans `drizzle-orm@0.45.2/node-postgres/session.js:205-222`.
  - **Les verrous survivent jusqu'au commit du tenant.** Postgres garde jusqu'au commit de la transaction principale les verrous de ligne pris dans un savepoint libéré. Le verrou `FOR SHARE` tient donc bien jusqu'à la fin du `withTenant`.
  - **`.for('update' | 'share')` existe.** `pg-core/query-builders/select.js:722`.
  - Les tests `pg-proxy` capturent le SQL réellement généré par Drizzle : `for share` et `for update` sont bien émis.
  - **Imports vérifiés :** `isNull` (drizzle-orm), `CategoryDomainConst` dans le repository (précédent : `campaign-repository`, `post-repository`, `user-repository`…), `activeInDomain` (`association-category-repository.ts:45`).
  - `lockActiveCategoryForUpdateDao` n'a qu'un appelant, le service. `createVoirieItemAtEndTxnDao` et `updateVoirieItemTxnDao` n'ont pour appelant que `voirie-service.ts`, adapté aux nouveaux types de retour.
  - `tsc --noEmit` passe sur une copie en disque local, avec un tas de 6 Go et `routes.d.ts` supprimé : 0 erreur hors `.next/`.
- [x] Aucune valeur ni logique plausible mais fausse. J'ai vérifié la sémantique des verrous :
  - **Filtres.**
    - Côté écriture, le verrou porte sur la ligne de statut visée, avec un filtre explicite sur l'association en plus de la RLS.
    - Côté suppression, le verrou porte sur la catégorie active du domaine, scopée par la RLS (`tenant_isolation`, FOR ALL, `0027_incident_report_rls.sql`). C'est le même filtre que `softDeleteCategoryDao`.
  - **Ordre « suppression d'abord ».** L'écriture attend sur `FOR SHARE`. Une fois la suppression commitée, Postgres réévalue la clause WHERE sur la nouvelle version de la ligne (READ COMMITTED, EvalPlanQual). `deleted_at IS NULL` est alors faux : aucune ligne, rien n'est écrit.
  - **Ordre « écriture d'abord ».** La suppression attend sur `FOR UPDATE`. Après le commit de l'écriture, la ligne est toujours active, donc le verrou est pris. Le comptage est une nouvelle instruction, avec un nouvel instantané : il voit l'élément et lève `CategoryInUseError`.
  - **Interblocage.** La suppression ne tient aucun verrou au moment d'attendre et ne verrouille aucun élément. L'écriture prend le statut avant la ligne de l'élément. Le contrôle de la FK (`FOR KEY SHARE`) est compatible avec le `FOR SHARE` déjà tenu. Aucun cycle n'est possible.
  - **Autres chemins.** Il n'existe aucun autre chemin de suppression logique de catégorie : `softDeleteCategoryDao` est le seul `set deletedAt`.
- [x] Le code fait ce qu'il annonce.

## Conformité aux règles

- [x] Les conventions du dépôt sont respectées (AGENTS.md).
  - `getDb()` partout.
  - Aucun `withRlsBypass` ajouté.
  - Rien en dur.
  - Le correctif ne touche ni la migration ni le schéma.
- [x] Aucun ADR accepté n'est contredit.
  - **L'ajout à l'ADR 082 est exact** : description de la course, filtres, ordre des verrous, raisonnement READ COMMITTED, absence d'interblocage.
  - L'ADR 082 est un ADR de story qui n'est pas encore sur `main`. Le compléter sur la branche, comme le prévoit la tâche 12, ne viole pas l'immuabilité des ADR acceptés.
- [x] Le design system est respecté. Le correctif ne touche aucune interface. La conformité de la story a été établie au tour 1 et n'a pas changé.

## Tests

- [x] J'ai lancé la suite moi-même, sur une copie en disque local de `HEAD` = 19fcdbd2 (`pnpm test --run`).
  - Résultat : 597 fichiers passent sur 598 ; 7981 tests passés, 4 ignorés.
  - Les 4 échecs sont des dépassements de délai de 5 s dans `association-settings-form.test.tsx`, un fichier que le diff ne touche pas. Relancé seul, il passe : 48 tests sur 48.
  - Les quatre fichiers touchés par le correctif passent : 161 tests sur 161.
  - ESLint passe sur les fichiers `.ts` du correctif.
  - Ni le build ni les e2e n'ont été lancés : c'est le rôle de la CI.
- [x] Les assertions fixent bien les critères, et l'ordre du correctif.
  - **Repository, création.** Le test vérifie l'ordre exact `begin`, relecture `FOR SHARE` (`sent[1]` : id, organisation, domaine, `deleted_at is null`, paramètres), `count`, puis `insert`, puis `commit`, en 5 instructions. Si le statut est inactif : aucun `count` et aucun `insert`.
  - **Repository, modification.** `FOR SHARE` vient en `sent[1]`, avant le `FOR UPDATE` de l'élément en `sent[2]`. Si le statut est inactif, aucune requête ne touche `voirie_item`.
  - **Repository, suppression.** `lockActiveCategoryForUpdateDao` émet `for update` avec id, domaine et `deleted_at is null`, et rend `false` s'il n'y a pas de ligne.
  - **Service, suppression.** L'ordre `lock`, puis `count`, puis `delete` est fixé, chaque étape sous `scope = ORG_ID`, avec un seul `withTenant`. Si le verrou échoue : `NotFoundError`, sans comptage ni écriture. Les autres domaines ne prennent pas le verrou.
  - **Service, voirie.** `inactive_status` donne `ValidationError` en création comme en modification. La vérification se fait dans le scope d'écriture, et `listActiveCategoriesDao` n'est plus appelé.
  - **Limite, inhérente au projet :** les tests unitaires ne peuvent pas prouver la concurrence réelle, puisque la base est refusée en unitaire. Ce qui est vérifiable est vérifié (SQL émis, ordre, même scope), et le raisonnement Postgres a été contrôlé ci-dessus.

## Régressions

- [x] Aucun impact sur les chemins de code existants.
  - Les autres domaines de catégories (`report`, `question`, `document`, `member_document`, `classified_ad`) ne prennent pas le verrou, et un test le fixe. La suppression logique d'une catégorie portée y reste permise, comme avant (test A2 vert).
  - Un statut déjà inactif donne toujours `NotFoundError`, comme avant le correctif.
  - Les DTO de la voirie sont inchangés. Le nom du statut vient maintenant de la relecture verrouillée, ce qui garantit qu'il correspond à l'identifiant écrit.

## Constats

Le correctif n'apporte aucun nouveau constat. M1 est clos. Les mineurs du tour 1 restent ouverts, comme décidé, pour le tour final des mineurs :

- **minor (m1)** — `src/app/[locale]/(bureau)/bureau/voirie/{page,nouveau/page,[id]/page,statuts/page}.tsx`. Leurs `generateMetadata` ne sont pas gardées par `requireEnabledModuleDal('voirie')`. Le précédent des annonces fait pareil, et le plan (choix 13) n'exigeait la garde que sur `/voirie`. Mais un `<title>` « Voirie … » sort sur les pages du bureau quand le module est désactivé. Les tests ne vérifient le titre que pour la page publique.
- **minor (m2)** — `src/services/voirie-service.ts` (`reorderVoirieItemsService`) et `src/db/repositories/voirie-repository.ts` (`createVoirieItemAtEndTxnDao`).
  - Le contrôle « ordre exact » et l'écriture de l'ordre se font dans deux scopes distincts.
  - La création calcule son rang par `count()` sans verrou de liste. Le correctif ne verrouille que le statut, pas la liste.
  - Deux opérations simultanées peuvent donc donner des rangs en double. C'est sans corruption : le départage se fait par `id`, et il n'y a pas d'unicité, comme pour `board_member`. Le cas n'est pas documenté.
- **minor (m3)** — `e2e/voirie.spec.ts` (test « critère 3 »). La remise en état de la ligne `voirie_plan` et du fichier de l'essai est dans le `try`, pas dans le `finally`. Si une assertion échoue, le plan de l'essai reste en base chez TechCorp pour les specs suivantes.

## Verdict

Max severity: minor
Ship allowed: yes
