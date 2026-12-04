# Revue — s59-refus-droit-retire

Diff jugé : `git diff main...feature/s59-refus-droit-retire`, un commit (349624c3), 83 fichiers. Revue en lecture seule, sur la branche `feature/s59-refus-droit-retire` ; arbre propre (seul `docs/logs/` non suivi).

Aucun constat critique ni majeur ; 3 mineurs.

## Résultats des contrôles (lancés par le relecteur)

| Contrôle | Résultat |
| --- | --- |
| `pnpm exec tsc --noEmit` | code de sortie 0 |
| `pnpm lint` | code de sortie 0 ; 2 avertissements sur des fichiers non suivis hors diff (`.remember/tmp/last-ndc.ts`, `.scratch/check-migration.mjs`) |
| `pnpm check:rules` | « Règles et documentation alignées sur le code » |
| Tests du diff (24 fichiers modifiés ou créés + `layout.test.tsx`) | 25 fichiers, 99 tests passés |
| Suite complète (copie disque local : `git archive`, `.env.test`, `pnpm install --offline --frozen-lockfile`, `--maxWorkers=4`) | 554 fichiers, 7449 tests passés, 4 ignorés, code de sortie 0, aucun délai dépassé |

Ni build ni e2e lancés (e2e en CI).

## Vérifications

### Exhaustivité, recomptée par grep

- 52 pages sous `(bureau)/bureau/` rendent `<BureauAccessDenied`, une fois chacune : 51 passent `namespace="BureauActionDenied"`, 1 garde son texte dédié (`droits/page.tsx:55`, `BureauPermissionsPage.denied`).
- Avec `layout.tsx:52` (défaut conservé), on retrouve les 53 occurrences de l'inventaire (1 refus de rôle, 52 refus d'action).
- `layout.tsx`, `layout.test.tsx`, `member-space-access-denied.tsx`, `noindex-layouts.test.ts` : absents du diff.

### Pages : le diff se limite à la prop

- 49 fois `<BureauAccessDenied />` → `<BureauAccessDenied namespace="BureauActionDenied" />` ;
- 3 blocs multi-lignes réduits à une ligne (`mise-a-jour`, `releves-eau`, `droits`) ;
- imports et constantes devenus inutiles retirés (`MEMBER_PROFILES_PATH` ×2, `DENIED_BACK_HREF`).

Aucune garde, aucun ordre de garde, aucun `notFound()` modifié.

### Références

- `next/link` produit `href="/"` (`localePrefix: 'never'`, `src/i18n/routing.ts:10`) ; `backHref` par défaut déjà `'/'`.
- Union du composant à 3 valeurs (décision 3), `tsc` vert.

### Textes de `messages/fr.json`

- `BureauActionDenied` (`messages/fr.json:2403-2407`) identique caractère pour caractère à la décision 1, apostrophes typographiques comprises.
- `BureauPermissionsPage.denied.back` (`messages/fr.json:2476`) = « Revenir à l’accueil du site » (décision 5).
- `BureauMemberAnnualImport.denied` et `BureauWaterReadingImport.denied` ne sont plus lues dans `src/` ni `e2e/` ; clés sœurs intactes.

### Les 22 tests de rendu

- 21 : l'assertion sur le titre devient une assertion sur la description exacte ; `droits/page.test.tsx` : seule l'assertion du lien de retour change. Trois tests vérifient aussi le lien `/` « Revenir à l’accueil du site ».
- Aucune assertion d'autorisation retirée ni affaiblie (`not.toHaveBeenCalled`, `queryByRole(...)).toBeNull()`, absence de tableau conservés). La description n'appartient qu'à `BureauActionDenied`.

### Test statique anti-rechute

- `/<BureauAccessDenied\b[^>]*\/>/g` couvre une balise auto-fermante multi-ligne.
- Seuil `≥ 52` = compte actuel : pas vert à vide.

### `e2e/permissions.spec.ts:186-191`, relu contre le rendu réel

- Constante de description identique au fr.json ; `getByText` ne trouve que le `<p>` du composant.
- « Revenir à l’accueil du site » est le seul lien de ce nom sur `/bureau/actualites` (le libellé proche « Voir l’accueil du site » n'est pas une sous-chaîne).
- Le titre partagé n'est plus utilisé comme sélecteur : pas de risque de mode strict.
- Les specs qui attendent « Elle est réservée au bureau de l’association. » visent le refus de l'espace membre, inchangé.

### Écarts déclarés

- Test anti-rechute en jsdom au lieu de node : sans effet (`node:fs`, `import.meta.dirname` fonctionnent ; pas de projet node pour `src/app`).
- 22 tests de rendu au lieu de 19 : les 3 en plus découlent des décisions 4 et 5. Acceptable.

### Plan

Tâches 1 à 5 présentes et cochées ; rien hors plan dans le diff.

## Constats

### Critique

Aucun.

### Majeur

Aucun.

### Mineur

1. **Le test anti-rechute ne voit que la présence d'un namespace, sous une seule forme d'écriture** — `src/app/[locale]/(bureau)/bureau-access-denied-namespace.test.ts:21-24`, `:40-42`. Passent sans échec : `namespace="BureauIdentityPage.denied"` (texte de rôle remis sur une page d'action), `<BureauAccessDenied></BureauAccessDenied>`, import renommé (`as Denied`), attribut contenant `>`. Le seuil protège les pages existantes, pas une nouvelle page. Correctif attendu : exiger une valeur dans `{BureauActionDenied, BureauPermissionsPage.denied}` ; compter les imports de `bureau-access-denied` par page et exiger autant d'éléments reconnus.
2. **Exemple périmé dans le design system** — `docs/design-system.md:1501` (§9) cite encore « Revenir aux propriétaires ». Hors périmètre déclaré (décision 7 ; gap n° 1 du design). Correctif attendu : à la mise à jour du §9 (refus de rôle, refus d'action, retour `/`).
3. **Annotation d'environnement absente** — `src/app/[locale]/(bureau)/bureau-access-denied-namespace.test.ts:1` : le test lit le disque mais tourne en jsdom (écart déclaré, sans effet ; l'implémenteur a constaté que `@vitest-environment node` faisait planter le setup du projet client). Correctif facultatif.

### Remarque hors constats

Les messages `errors.forbidden` des Server Actions (« Cette action est réservée au bureau… ») ont le même défaut ; hors périmètre (décision 7), à signaler dans la PR comme suite possible.

Max severity: minor
Ship allowed: yes
