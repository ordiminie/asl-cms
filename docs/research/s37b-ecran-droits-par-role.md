# Research — Story s37b-ecran-droits-par-role

> Recherche du 3 décembre 2026, écrite à la scission de s37 en s37a et s37b. **Le contexte de code est
> partagé** : il a été vérifié une seule fois, sur `main` à `73fd81a3`, et vit dans
> `docs/research/s37a-droits-par-role-sans-ecran.md` (état du code, points d'accroche, API vérifiées,
> pièges, et section « Arbitrages » liante). Ce fichier ne le recopie pas ; il dit ce que s37b ajoute
> et sur quoi elle s'appuie. À relire au début de l'exécution : s37b se joue **après la fusion de s37a**,
> dont le code est alors sur `main`.

## Target story

**s37b-ecran-droits-par-role — Ajuster les droits par rôle** (complexité 3). Dépendance : s37a.

**En tant que** présidente **je veux** régler ce que chaque rôle peut faire depuis le back-office
**afin de** réserver ou d'ouvrir une action sans dépendre du prestataire.

Critères (docs/stories.md, `## Story s37b-ecran-droits-par-role`) :

1. Une page de back-office présente la matrice rôle × action et permet d'accorder ou de retirer un droit.
2. Retirer un droit depuis cette page bloque immédiatement l'action pour ses titulaires, en interface
   **et** côté serveur, vérifié de bout en bout (e2e : barre latérale et adresse directe au rechargement).
3. La configuration réglée depuis la page est propre à chaque association : le Bureau d'une autre
   association garde le droit retiré dans la première.
4. La présidente ne peut jamais perdre le droit de modifier la matrice (anti-blocage), y compris par un
   enregistrement forgé côté serveur.

Correspondance avec s37 avant scission : critères 1, 2 (de bout en bout), 7 (vu par l'écran) et 8.

## Current state of the code

Voir `docs/research/s37a-droits-par-role-sans-ecran.md`, sections 1 à 8 — même code vérifié. Points
utiles à l'écran : écran comparable `bureau/reglages` + `association-settings-form.tsx` (page générée
depuis un registre, `Checkbox` pour les booléens) ; structure des rubriques
`src/app/[locale]/(bureau)/bureau/<rubrique>/page.tsx` + `actions.ts`, garde répétée par page,
`<BureauAccessDenied />` ; `NAV_GROUPS` de `bureau-sidebar.tsx` (groupe « L'association ») ; composants
`table`, `checkbox`, `badge`, `card`, `alert`, `alert-dialog`, `skeleton` présents dans
`src/components/ui/`.

## Anchor points

Ce que s37b utilise de s37a (à vérifier sur `main` après sa fusion, noms exacts dans
`docs/plans/s37a-droits-par-role-sans-ecran.md`) :

- **`ACTION_MATRIX`** (`src/services/types/domain/action-matrix-types.ts`) : groupe, module facultatif
  et dépendances écrites (`requires`) de chaque action ; `actionLabelKeyOf(id)` et les libellés
  `BureauPermissionsPage.actions.*` / `groups.*` déjà dans `messages/fr.json`.
- **`buildPermissionMatrix`** et **`overridesFromMatrix`** (`src/services/rules/action-permission-rules.ts`) :
  la matrice calculée (groupes ordonnés, modules filtrés, cellules `{value, defaultValue, editable}`,
  présidence verrouillée, `modified`) et le passage formulaire → écarts. L'écran ne recalcule rien.
- **Repository des surcharges** (`src/db/repositories/action-permission-override-repository.ts`) :
  `listActionOverridesDao`, `replaceActionOverridesTxnDao` ; table `action_permission_override` sous
  RLS forcée, isolation déjà prouvée en e2e par s37a.
- **Action `association.permissions.manage`** (`ActionIdConst.ASSOCIATION_PERMISSIONS_MANAGE`,
  présidence seule par défaut) : garde de l'écran, du service et de l'entrée de barre latérale.
- **Canal de session** (ADR 080) : `customSession` attache `user.actionOverrides` ; `canPerformAction`
  l'applique. Un enregistrement prend donc effet à la requête suivante, sans invalidation.
- **Barre latérale filtrée** (`NavItem.actionId`, `allowedActions`) : il suffit d'y ajouter l'entrée.
- **Service `action-permission-service.ts`** et sa façade : s37b y ajoute la lecture et l'écriture de
  la matrice.

## Verified APIs / functions

Celles de `docs/research/s37a-droits-par-role-sans-ecran.md` (« Verified APIs / functions »). Les
symboles listés ci-dessus sous « Anchor points » n'existent qu'après la fusion de s37a : les relire
dans le code avant de planifier une modification.

## Traps & constraints

- **Anti-blocage côté serveur** : le verrou de la colonne présidence dans l'écran ne suffit pas ; le
  service refuse toute ligne `owner` (la table la refuse aussi par `CHECK`) et toute ligne `member` sur
  une action du back-office.
- **Tenant** : l'association vient du domaine (ADR 003), jamais d'un champ du formulaire.
- **Pas de cache** sur la matrice ni sur la décision (ADR 080) ; `getCurrentUserDal` ne sert jamais de
  garde.
- **Design** : un formulaire avec un seul bouton d'enregistrement, pas de `switch` ; huit manques du
  design system composés avec l'existant, sans rien inventer (design, « Design system gaps »).
- **Confirmation G** : seulement pour un membre du Bureau qui retire à son propre rôle le droit de régler
  la matrice ; le serveur ne la bloque pas.
- e2e en CI GitHub, jamais en local ; `pnpm test --run`.

## Open questions

Aucune : les arbitrages du 3 décembre 2026 (recherche s37a, « Arbitrages ») et les décisions du plan
validé tranchent l'écran.
