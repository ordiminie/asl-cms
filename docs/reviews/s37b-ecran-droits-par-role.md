# Revue — s37b-ecran-droits-par-role (tour 2)

Diff jugé : `git diff main...feature/s37b-ecran-droits-par-role`. La branche compte trois commits : 34150c98 (la story), ee2b1ebe (la revue du tour 1), 76d8d7db (le correctif e2e). Revue en lecture seule, sur la branche `feature/s37b-ecran-droits-par-role` ; aucun fichier de l'arbre modifié.

## Tour précédent

**Verdict du tour 1 : `Max severity: minor`, `Ship allowed: yes`.** Six mineurs : effacement d'écarts sur un module inactif, test de la barre latérale modifié, liste des rôles dupliquée, `joinLabels` dupliqué, types d'écran rangés dans `rules/`, écarts déclarés acceptables. Le tour 1 avait jugé `e2e/permissions.spec.ts` « plausible » à la lecture.

**Échec en CI (PR #96).** Le premier test (« critères 1 et 4 ») a échoué en mode strict : `getByRole('link', {name: 'Droits par rôle', exact: true})` trouvait le lien de la barre latérale **et** le fil d'Ariane (`BreadcrumbPage` rend `<span role="link" data-slot="breadcrumb-page">`, `src/components/ui/breadcrumb.tsx:55-56`). 1 échec, 4 non lancés (série), 396 réussis. Faux négatif du tour 1.

**Ce que corrige 76d8d7db** (seul fichier : `e2e/permissions.spec.ts`) :

- `sidebarLink` cherche dans `[data-sidebar="sidebar"]` (unique sur grand écran, `src/components/ui/sidebar.tsx:238`, sans fil d'Ariane) — patron de `legacy-routes.spec.ts` et `account-legacy-routes.spec.ts`.
- Test 3 : bon titre de refus, `BUREAU_DENIED_TITLE`. `bureau/actualites/page.tsx:56` rend `<BureauAccessDenied />` sans namespace, donc `BureauIdentityPage.denied.title` ; texte identique à `messages/fr.json`, apostrophe droite comprise.
- Tests 2 et 3 : « Pages » visible avant de constater l'absence de l'entrée retirée.
- Test 5 (membre) : barre entière absente et aucun lien vers `/bureau/droits`.

Relu comme du code neuf, le correctif est juste.

## Résultats des contrôles (lancés par le relecteur)

- **`pnpm exec tsc --noEmit`** : code de sortie 0, aucune erreur.
- **`pnpm lint`** : code de sortie 0, aucune erreur (deux avertissements hors du dépôt applicatif : `.remember/tmp/last-ndc.ts`, `.scratch/check-migration.mjs`).
- **Tests unitaires de la story** (droits, DAL, `permissions`, `bureau-sidebar*`, `action-permission*`) : 9 fichiers, 93 tests, tous verts.
- **Suite complète, build et e2e** : non lancés. Suite complète du tour 1 conservée (verte sur disque local : 553 fichiers, 7447 tests passés, 4 ignorés) ; le correctif ne touche aucun fichier unitaire.

## Spec e2e relue à froid, contre le rendu réel

Priorité aux quatre tests jamais lancés.

- **Comptes et associations** (`src/db/scripts/seed.ts:281-308`) : `localhost` = TechCorp, `127.0.0.1` = Marketing Pro ; `admin@gmail.com` `member` de TechCorp et `board` de Marketing Pro ; `user@gmail.com` `member` de TechCorp ; `user-owner@gmail.com` `owner` de TechCorp ; tous avec mot de passe ; `afterAll` rend à `admin@gmail.com` son rôle `member`.
- **Effet dès la requête suivante** : `customSession` relit la surcharge à chaque `getSession` (`auth.ts:317-323`, `withActionOverrides`) ; les DAL concernées n'utilisent que `cache()` de React.
- **Droits par défaut** (`action-registry-types.ts:212-304`) : `news.manage` Bureau + présidence ; `association.permissions.manage` présidence seule ; `shared_document.read` membres, Bureau, présidence. Aucune ne dépend d'un module.
- **Libellés des cases** (« {role} — {action} ») : les quatre visés sont uniques ; la case présidence est un Radix `checked disabled`.
- **Texte d'aide « La présidence garde toujours ce droit »** : unique.
- **Message de succès** : `Alert role="status"` (`alert.tsx:28-31`), titre « Droits enregistrés. », seul `status` portant ce texte.
- **Bouton d'enregistrement** : désactivé quand `pendingCount === 0` ; le test 1 suit `clearOverrides`.
- **Pages de refus** : Bureau sans le droit sur `/bureau/droits` → « Cette page ne vous est pas accessible », barre conservée ; membre → `MemberSpaceAccessDenied`, un seul `h1`, sans barre (`layout.tsx:47-53`).
- **Titre de la page Actualités** : `h1` unique (`news-list.tsx:88`).
- **Carte « Documents de l'association »** : le squelette porte la même région, donc l'absence attend la fin du chargement ; sans le droit, `getMySharedDocumentsDal` renvoie `undefined`.
- **Ordre en série** : test 2 ouvre le droit au Bureau, test 3 retire les actualités, test 4 retire la lecture des documents aux membres ; formulaire relu en base à chaque ouverture ; nettoyage symétrique, y compris aux relances CI.
- **`.check()` / `.uncheck()` sur case Radix** : déjà fait dans `unpaid-reminders.spec.ts:600-607`.
- **Fenêtre** : 1280 px, barre latérale du grand écran rendue dès le serveur.

Aucune autre ambiguïté de sélecteur trouvée. La spec n'a jamais tourné en entier : seule la CI peut le confirmer.

## Régressions sur le diff global

- `git show --stat 76d8d7db` : un seul fichier, la spec ; le reste est identique au tour 1.
- La nouvelle entrée de barre latérale n'apparaît qu'avec `association.permissions.manage` ; les 396 e2e passés en CI incluent `legacy-routes` et `account-legacy-routes`, sans régression.

## Constats

### Critique

Aucun.

### Majeur

Aucun.

### Mineur

1. **Refus faux pour un membre du Bureau privé d'un droit.** `src/app/[locale]/(bureau)/bureau/actualites/page.tsx:56` et toutes les pages qui rendent `<BureauAccessDenied />` sans namespace (environ 50 sous `(bureau)`). Un membre du Bureau privé d'un droit lit « Cette page est réservée au bureau de l'association » puis « adressez-vous à un membre du bureau » — faux : c'est la présidence qui rend le droit. Le critère 2 est rempli (l'adresse directe rend bien un refus, prouvé par la spec) ; le texte vient de la garde posée par s37a, que s37b rend atteignable depuis l'écran. Déjà relevé comme « design system gap » (`docs/designs/s37b-ecran-droits-par-role.md:226-227`). Ni fuite ni défaut de blocage. Correctif attendu : une story de suivi avant la mise en production — un texte de refus « droit retiré » propre aux pages gardées par une action (namespace dédié, ex. « Ce droit n'est pas ouvert à votre rôle. Adressez-vous à la présidence. »), `BureauAccessDenied` sans namespace réservé au refus de rôle du layout.
2. **(Tour 1, ouvert) Écarts existants effacés.** `src/services/action-permission-service.ts:241-254` (le tour 1 citait à tort 987-999). `replaceActionOverridesTxnDao` remplace toutes les lignes du tenant par les seuls écarts reçus : l'écart d'une action d'un module désactivé est perdu. Latent. Correctif attendu : reporter dans `after` les lignes de `before` dont l'action n'est pas visible, ou consigner la règle dans l'ADR 080 ou le plan.
3. **(Tour 1, ouvert) Test existant modifié.** `src/components/features/association/bureau-sidebar.test.tsx:193`. Conséquence mécanique de la tâche 3. Aucun correctif ; mentionné dans la PR.
4. **(Tour 1, ouvert) Liste des rôles dupliquée.** `src/app/[locale]/(bureau)/bureau/droits/actions.ts:30`. Correctif attendu : dériver d'une constante de domaine ou du `z.enum` du schéma.
5. **(Tour 1, ouvert) `joinLabels` dupliqué.** `src/components/features/permissions/permission-matrix-form.tsx:499` et `src/app/[locale]/(bureau)/bureau/droits/actions.ts:59`. Correctif attendu : helper isomorphe unique dans `src/lib/helper/`.
6. **(Tour 1, ouvert) Types d'écran dans la couche des règles.** `PermissionMatrixGroup` / `PermissionMatrixRow` dans `src/services/rules/action-permission-rules.ts`, importés par la présentation (`permission-matrix-form.tsx:32-35`) ; `src/services/types/domain/action-matrix-types.ts:1` importe en retour depuis `rules/`. Correctif attendu : déplacer vers `src/services/types/domain/`.
7. **(Tour 1) Écarts déclarés jugés acceptables** : `'BureauPermissionsPage.denied'` dans `BureauAccessDenied` ; `viewerRole` renvoyé par la lecture ; un badge « Modifié » par ligne ; cartes mobiles en CSS seul ; succès en une phrase par rôle et par sens. Aucun correctif ; mentionnés dans la PR.
8. **Vérification de la spec e2e.** `e2e/permissions.spec.ts:143-251` : les tests 2 à 5 n'ont jamais tourné ; jugés corrects à la lecture, comme au tour 1 à tort. Correctif attendu : ne pas merger la PR #96 avant que le job « Tests e2e (build de production) » soit vert sur 76d8d7db ou plus récent ; si la CI échoue de nouveau, refaire cette revue.

Max severity: minor
Ship allowed: yes
