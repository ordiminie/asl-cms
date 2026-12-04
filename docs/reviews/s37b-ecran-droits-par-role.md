# Revue — s37b-ecran-droits-par-role

Diff jugé : `git diff main...feature/s37b-ecran-droits-par-role`, un seul commit (34150c98), 25 fichiers. Revue faite en lecture seule ; le relecteur est resté sur la branche `feature/s37b-ecran-droits-par-role` et n'a modifié aucun fichier de l'arbre.

## Résultats des contrôles (lancés par le relecteur)

- **`pnpm test --run` sur le montage 9p** : un worker a expiré (`magic-link-integration-imports.test.ts`, 8,4 s). Run non compté comme vert, arrêté.
- **`pnpm test --run` sur une copie en disque local** (`git archive` de la branche, puis `pnpm install --offline`) : 552 fichiers passent, 1 échoue ; 7446 tests passent, 1 échoue, 4 sont ignorés.
  - L'échec : `association-settings-form.test.tsx` > « erreur de saisie… », qui dépasse 5000 ms sous charge. Ce fichier n'est pas touché par le diff.
  - Relancé seul, il passe : 48 tests sur 48. Expiration due à la charge, pas une régression de la story.
- **Fichiers de test de la story, lancés à part** (droits, DAL, barre latérale, permissions, service) : 9 fichiers, 93 tests, tous verts.
- **`pnpm exec tsc --noEmit`** : aucune erreur.
- **`pnpm lint`** : aucune erreur.
- **`pnpm check:rules`** : « Règles et documentation alignées sur le code. »
- **e2e** : non lancés (ils tournent en CI), jugés à la lecture.

## Vérification des références (fonctions et APIs inventées)

Chaque fonction ou valeur appelée par le diff existe, avec la signature utilisée :

- **Règles posées par s37a** : `buildPermissionMatrix(registry, matrix, overrides, enabledModules)`, `overridesFromMatrix(registry, matrix, cells)`, `isActionAllowedForTenant(registry, matrix, overrides, actionId, role)`, et les types `PermissionMatrixCellChoice`, `PermissionMatrixGroup`, `PermissionMatrixRow` (`src/services/rules/action-permission-rules.ts`).
- **Types et constantes** : `ACTION_MATRIX`, `ActionMatrix`, `ActionMatrixEntry`, `MEMBER_SPACE_GROUP`, `OverridableRole`, `actionLabelKeyOf` (`action-matrix-types.ts`).
- **Accès aux données** : `listActionOverridesDao(orgId)` et `replaceActionOverridesTxnDao(orgId, overrides, updatedBy)`, qui passent par `getDb()`.
- **Autres fonctions** : `isModuleEnabled` (`tenant-helper.ts`), `getOrganizationByIdService` (sa garde CASL READ ORGANIZATION est accordée à tout utilisateur), `requireActionAuth`, `requireCurrentTenantDal`, `getCurrentBureauRightsDal`.
- **Façade** : l'intercepteur enveloppe tout le module avec `import *`, donc les deux nouvelles exportations de façade sont bien réelles.
- **next-intl** : `t.has` existe en version 4.13.5 et le typecheck le confirme.
- **Composants** : `Badge variant="secondary"`, `Button variant="link"` et la classe `text-link` existent déjà.
- **Messages** : toutes les clés `BureauPermissionsPage.*` lues par le code sont présentes dans `messages/fr.json`.

## Points vérifiés

- **Ligne `owner` forgée** : refusée par `invalidCellReason` (`ValidationError`) avant toute écriture ; testé par appel direct au service (critère 4). Conforme.
- **Colonne Membre bornée à l'espace membre côté serveur** : `entry.group !== MEMBER_SPACE_GROUP` → refus ; testé avec `member` sur `news.manage`. Conforme.
- **Tenant venant du domaine** : l'action lit `requireCurrentTenantDal().id` ; `cellsFromFormData` ignore toute clé sans `:` ; le service écrase l'identifiant (`{...input, organizationId}`) ; écriture sous `withTenant(tenantId)`. Trois tests le prouvent. Conforme.
- **Ordre safeParse → autorisation → registre** : respecté ; le test « entrée mal formée » vérifie que `getAuthUser` n'est pas appelé. Conforme.
- **Pas de cache** : DAL en `cache()` React seul, ni `'use cache'` ni `updateTag` ; cohérent avec l'ADR 080.
- **Valeurs en dur (ADR 010) et textes** : rien de propre à l'association codé en dur ; textes affichés dans `messages/fr.json`.
- **Design system** : composants existants seulement (card, table, checkbox, badge, alert, alert-dialog, skeleton, breadcrumb) ; valeurs arbitraires reprises de `reglages/page.tsx` et `association-settings-form.tsx` ; aucun token nouveau.
- **Rien de s37a réimplémenté** : `buildPermissionMatrix`, `overridesFromMatrix`, `replaceActionOverridesTxnDao`, `canPerformAction`, `isActionAllowedForTenant`.
- **Plan** : tâches 1 à 5 faites ; `docs/architecture.md` mis à jour.

## e2e (`e2e/permissions.spec.ts`), jugés à la lecture

Plausibles au regard du seed et des specs existantes :

- Comptes : `user-owner@gmail.com` présidente de TechCorp ; `admin@gmail.com` `member` de TechCorp (promu Bureau en `beforeAll`, rétrogradé en `afterAll`) et `board` de Marketing Pro ; `user@gmail.com` `member` de TechCorp.
- Domaines : `localhost` = TechCorp, `127.0.0.1` = Marketing Pro, comme `tenant-isolation.spec.ts`.
- Libellés accessibles conformes aux messages et à `shared-documents.spec.ts`.
- CI en `workers: 1`, spec en série, nettoyage `asMaintenance` symétrique.
- Couverture : critère 2 (barre et adresse directe), critère 3 (Marketing Pro garde « Actualités »), critère 4 (ligne présidence verrouillée à l'écran + ligne forgée refusée en unitaire).

## Constats

### Critique

Aucun.

### Majeur

Aucun.

### Mineur

1. **Enregistrement partiel ou module inactif : des écarts existants sont effacés** — `src/services/action-permission-service.ts:987-999`. `replaceActionOverridesTxnDao` supprime toutes les lignes du tenant puis réinsère les seuls écarts des cases reçues ; l'écart d'une action d'un module désactivé (masquée de la matrice, refusée si envoyée) est donc perdu à la réactivation. Latent : aucune action n'appartient aujourd'hui à un module. Correctif attendu : conserver dans `after` les lignes de `before` dont l'action n'est pas visible, ou écrire cette sémantique dans l'ADR 080 ou le plan.
2. **Écart au plan : un test existant est modifié** — `src/components/features/association/bureau-sidebar.test.tsx:193`. Ajout de `'Droits par rôle'` à la liste exacte des entrées : conséquence mécanique de la tâche 3. Rien à corriger ; noter l'écart dans la PR.
3. **Liste des rôles dupliquée** — `src/app/[locale]/(bureau)/bureau/droits/actions.ts:36`. `ORGANIZATION_ROLES = ['owner', 'board', 'member']` recopie le type `OrganizationRole`. Correctif attendu : dériver d'une constante de domaine ou du `z.enum` du schéma.
4. **`joinLabels` dupliqué** dans `permission-matrix-form.tsx` et `actions.ts:65`. Correctif attendu : un helper isomorphe unique (`src/lib/helper/`).
5. **Types d'écran rangés dans la couche règles** — `PermissionMatrixGroup` / `PermissionMatrixRow` vivent dans `src/services/rules/action-permission-rules.ts`, importés par la présentation ; `action-matrix-types.ts:1` importe en retour de `rules/` (dépendance circulaire de types). Correctif attendu : déplacer ces types de vue dans `src/services/types/domain/`.
6. **Écarts déclarés par l'implémenteur, jugés acceptables** : `'BureauPermissionsPage.denied'` ajouté à `BureauAccessDenied` ; `viewerRole` renvoyé par la lecture ; badge « Modifié » unique par ligne ; cartes mobiles en CSS seul ; résumé de succès en une phrase par rôle et par sens. Aucun correctif ; à mentionner dans la PR.

Max severity: minor
Ship allowed: yes
