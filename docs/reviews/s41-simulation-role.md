# Revue — s41-simulation-role (simulation de rôle fusionnée dans la session à la place)

Tour 1. Branche `feature/s41-simulation-role`, jugée contre `main` (`git diff main...feature/s41-simulation-role`), un seul commit `a680c0a1`, 29 fichiers. `docs/logs/` n'est pas embarqué.

## Verdict

**Livrable.** Aucun défaut critique ni majeur, seulement trois points mineurs. Ce que le plan et le diff annoncent a été vérifié dans le code : chaque import, chaque signature et chaque appel existent.

## Tests lancés par le reviewer

- **`pnpm test --run src/services src/db` (sur /workspace)** : 236 fichiers et 4708 tests passés, 1 ignoré, 0 échec.
- **Tests voisins, lancés à part** : `pnpm test --run` sur `bureau/reglages`, `src/app/dal/impersonation-dal` et `src/lib/better-auth`.
  - Sur /workspace, un seul échec : `magic-link-integration-imports.test.ts`, en timeout à 5 s (montage 9p). Ce fichier n'est pas touché par la story.
  - Rejoué sur une copie en disque local (tar, `node_modules` en lien symbolique) avec `src/components/features/user` en plus : 17 fichiers et 192 tests passés. Ce timeout ne vient donc pas de la story.
- **`impersonation-readers-sources.test.ts` et le test magic-link en local** : 2 fichiers, 5 tests passés.
- **`NODE_OPTIONS=--max-old-space-size=6144 pnpm exec tsc --noEmit`** : sortie 0, aucune erreur.
- **`pnpm lint`** : 0 erreur, 2 avertissements, tous deux dans des fichiers non suivis par git (`.remember/tmp/last-ndc.ts`, `.scratch/check-migration.mjs`), hors diff.
- **`pnpm check:rules`** : « Règles et documentation alignées sur le code ».
- **e2e** : non lancé (CI seulement). Revue statique plus bas.

## Plan et diff, tâche par tâche

1. **Branche** : faite, `docs/logs/` reste hors index.
2. **Persistance** :
   - `targetRole: organizationRoleEnum('target_role')` est nullable ; l'enum `organization_role` vaut `board | member | owner` (`auth-model.ts:201`).
   - Le fichier SQL `0100` ne contient que `ALTER TABLE "impersonation_event" ADD COLUMN "target_role" "organization_role";`.
   - Le snapshot 0100 a pour `prevId` l'`id` du 0099. Comparé au 0099, il ne diffère que par la colonne `target_role`, plus `id` et `prevId`.
   - Le journal a l'entrée `idx` 100.
   - L'ensemble est cohérent avec une génération par drizzle-kit, sans retouche à la main. La RLS n'est pas touchée.
   - Les tests du DAO couvrent `owner` et `null`.
3. **Service** :
   - `membershipRoleOf` est une fonction pure. Elle est branchée à l'ouverture (`target` lu par `getUserByIdDao`, qui charge bien les appartenances) et à la sortie (`acting.user`, que `customSession` remplit aussi via `getUserByIdDao`).
   - Elle rend `null` si l'appartenance est absente, et la trace est écrite quand même. Les tests couvrent les trois rôles, l'ordre des appartenances et le cas nul.
4. **Droits exacts** :
   - Nouvelle règle : `acting.user.role === SUPER_ADMIN && !acting.impersonator`.
   - Le refus survient avant toute écriture (`saveOrganizationSettingsTxnDao` n'est pas appelé), et un lot sans réglage réservé passe toujours.
   - Le registre des lecteurs liste exactement les 22 fichiers que renvoie `grep -rln "impersonator\|impersonatedBy" src` hors tests.
5. et 6. **Attribution** :
   - Les sept écrivains passent par `effectiveAuthor(authUser, (await getActingContext())?.impersonator).authorUserId` (l'export via `requireEffectiveAuthorId`, la copie via le même helper).
   - Chaque test prouve que `getActingContext` est lu hors scope : le mock pousse `scope.current` et attend `[undefined]`. C'est une vraie garde.
   - Une copie en ligne garde comme demandeur le compte vu.
   - Un téléchargement pendant la session ne pose pas la livraison. Le test va par paire avec le même `copyRow()` : l'un attend « non appelé », l'autre « appelé ». Ce n'est donc pas une tautologie.
   - Les emails « prêt » partent au demandeur (`notifyRequester` dans les deux services), donc au SuperAdmin pour l'export et la copie du bureau, comme validé au plan.
7. **Export, complétude et copie** :
   - Le texte du README dans `messages/fr.json` est mis à jour.
   - `data-export-completeness`, `inventory-sources`, `member-data-copy-scope-sources`, `rls-inventory` et les tests de build sont verts sans modification.
   - `MEMBER_COPY_TABLE_SCOPES` est inchangé.
8. **e2e** : fait (détail plus bas).
9. **Documentation** : faite. ADR 090 acceptée ; ADR 053, 002 et 014 non éditées, conformément à leur immuabilité ; `docs/architecture.md` et `docs/stories.md` sont à jour ; le PRD n'est pas modifié (décision D7).
10. **Vérifications finales** : aucune occurrence nouvelle de `withRlsBypass(` dans `src`.

Aucun écart dans un sens ou dans l'autre. Le registre compte 22 fichiers au lieu des « 16 » prévus : c'est attendu, car les six écrivains ajoutés lisent maintenant l'imitateur.

## Droits exacts pendant la session

- `canPerformAction` ne donne tout qu'à `user.role === SUPER_ADMIN` (`action-registry-authorization.ts:28`). Or `getAuthUser()` rend `session.user`, c'est-à-dire le compte vu, et `checkTarget` interdit de viser un SuperAdmin. Même raisonnement pour CASL, `withAuthAdmin`, le layout `/admin`, `requireActionAuth` et `isUserAdmin` : ils jugent tous le compte vu, donc refusent.
- Les réglages réservés étaient le seul lecteur de l'imitateur qui ouvrait un droit ; c'est corrigé.
- `canOpenSessionOn(..., {impersonated})` reste l'exception d'ouverture prévue par s48, documentée dans l'ADR 090.
- `recordFirstSignInOnRequestDomain` ignore déjà les sessions imitées (s48).

## Revue statique de l'e2e (`e2e/impersonation.spec.ts`)

**SQL.** Chaque paramètre a un seul type :

- `$1::uuid`, `$2::timestamptz`, `$2::text[]` ;
- dans la restauration, `$1::uuid … $5::timestamptz` ;
- dans le `delete`, `$1::uuid`, `$2::text` ;
- `'board'::organization_role` en littéral.

**Contraintes.** `organization_setting` a pour clé primaire `(organization_id, key)`, donc le `on conflict (organization_id, key)` est valide. `value` est NOT NULL et vient bien de l'instantané. `updated_by` est un uuid nullable avec FK vers `user`. Les clés `site.alert_message` et `site.alert_active` correspondent aux constantes. Les requêtes déjà présentes qui gardent un `$1` nu n'ont qu'un seul usage par requête.

**Nettoyage.** L'instantané est pris avant la session puis restauré dans `afterAll` sous `asMaintenance` : `upsert` si la ligne existait, `delete` sinon. Les traces et les sessions sont supprimées.

**Sélecteurs**, tous retrouvés dans `messages/fr.json` ou dans `site-alert.spec.ts` / `authorization.spec.ts` :

- `superAdminOnly` (`fr.json:2185`), utilisé par défaut par la limite d'envoi et par la réserve ;
- « Afficher le bandeau sur le site », « Bandeau affiché sur tout le site », « Retirer le bandeau », « Bandeau retiré du site », « Message de l’alerte », « Alerte de l'association » ;
- la barre n'a que des `aria-live` sans `role="status"`, donc pas d'ambiguïté avec `getByRole('status')`.

**Seed.** OWNER_A est `owner` et MEMBER_A est `member` chez TechCorp, ce qui colle aux attentes `target_role`.

## Constats

### CRITICAL

Aucun.

### MAJOR

Aucun.

### MINOR

- **m1 — `src/services/__tests__/impersonation-readers-sources.test.ts` : la garde est réelle, mais étroite.**
  - Elle fait échouer tout nouveau fichier qui lit l'imitateur et tout fichier disparu, et le message nomme le fichier : ce n'est pas une tautologie.
  - En revanche, elle ne voit pas un nouveau droit ajouté dans un fichier déjà classé. Exemple : on rajoute `|| acting.impersonator` dans `association-settings-service.ts`. Le test de sources reste vert ; seul le test unitaire de `canEditSuperAdminOnlySettingsService` attrape ce cas précis.
  - Elle ne voit pas non plus les lecteurs du drapeau `impersonated`, comme `association-membership.ts:19,90`.
  - Le champ `kind` n'est jamais contrôlé.
  - Correction suggérée : écrire cette limite dans l'en-tête du test, ou élargir le motif à `\bimpersonated\b`.
- **m2 — Inventaire de l'ADR 090 (décision 4) et critère 7 coché « Toute écriture ».**
  - L'inventaire ne parcourt que les colonnes d'auteur. Pendant une session, d'autres écritures restent au nom du compte vu, sans être déclarées :
    - les écritures « de membre » rattachées par `member_id`, par exemple `classified_ad.member_id` (`classified-ad-model.ts:46`) et `member_question.member_id` (`member-question-model.ts:36`) ;
    - les états de lecture (`notification.read`).
  - Scénario : le SuperAdmin pose une question au bureau à la place d'un membre. La question est enregistrée, et envoyée, comme venant du membre. Seule `impersonation_event` permet de reconstituer ce qui s'est passé.
  - Ce n'est pas une régression : c'est le comportement voulu par s48. Mais la formulation absolue du critère 7 et de la section « Consequences » va plus loin que ce que l'inventaire couvre.
  - Correction suggérée : classer ces écritures en « clés fonctionnelles » dans une note de suivi, ou nuancer le critère. Pas de code à changer.
- **m3 — `e2e/impersonation.spec.ts`, test « critère 7 » : effet de bord possible sur le cache.**
  - Si le test échoue entre « Afficher » et « Retirer », `restoreAlertSnapshot` remet bien la base en état. Mais il n'invalide pas le cache `'use cache'` du bandeau public, qui peut rester affiché pour les specs suivantes de la même CI.
  - Sans gravité tant que le test passe.
  - Au passage, l'assertion `invocationCallOrder[0] < withTenant…at(-1)` des tests unitaires est faible, mais redondante avec `actingScopes` qui, lui, est probant.

Les mineurs restent consignés ici pour le tour final des mineurs.

Max severity: minor
Ship allowed: yes
