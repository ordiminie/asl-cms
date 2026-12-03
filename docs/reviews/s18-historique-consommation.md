# Revue — s18-historique-consommation

- Date : 2026-12-03
- Diff relu : `git diff main...feature/s18-historique-consommation` (commit `570c17a8`, 20 fichiers)
- Relecteur : subagent `reviewer`, contexte neuf, lecture seule
- Tour : 1

Je n'ai trouvé ni critique ni majeur. Il reste trois points mineurs.

## Constats

### Mineurs

1. **Un rachat de la même parcelle par la même fiche fait passer la consommation à travers la période
   d'un autre propriétaire.**
   - Où : `src/services/rules/water-consumption-rules.ts`, `withConsumption` (vers la ligne 125).
   - Mécanique : la consommation est la différence avec le relevé précédent visible du même compteur,
     dans la fiche. La règle ne vérifie pas que les deux relevés tombent dans une même période de
     propriété continue.
   - Scénario : une fiche possède la parcelle 9 jusqu'en 2020, un autre membre la possède de 2020 à
     2024, puis la même fiche la rachète. Le membre voit alors « 244 m³ depuis le 10/07/2019 », un
     chiffre qui contient la consommation de l'autre propriétaire.
   - Le cas est très rare, d'où la sévérité mineure.
   - Correctif suggéré : couper la série à chaque nouvelle période de propriété, à partir des périodes
     de la fiche (`listOwnershipPeriodsByProfilesDao`). Le premier relevé de chaque période passe à
     `consumption: null`, avec son test.

2. **La donnée de test e2e n'a pas la forme réelle, et le critère 2 est vérifié de façon lâche.**
   - Où : `e2e/water-consumption.spec.ts`, test « critères 1 et 2 ».
   - Mécanique : le seed met les compteurs `00TC000012` et `00TC000013` sur les parcelles 12 et 13. La
     spec y insère des relevés `00TS…`.
   - Conséquence : pendant la spec, Meunier voit quatre sections, deux `00TS` avec relevés et deux
     `00TC` vides, et la phrase d'introduction dit « vos 4 terrains ». Le test ne compte pas les
     sections, il ne prouve donc pas « une section par compteur ».
   - Hors e2e, ce n'est pas un bug : l'import de s17 recopie le compteur de la parcelle.
   - Correctif suggéré : aligner `parcel.meter_number` sur `00TS…` pendant la spec et le restaurer en
     `finally`, ou compter les sections qui ont un tableau.

3. **`landCount` compte aussi les sections vendues et les sections sans compteur.**
   - Où : `src/services/member-space-service.ts`, `getMyWaterConsumptionService` (vers la ligne 442).
   - Effet : chez une vendeuse comme Moreau (parcelle 9 vendue, parcelle 21 gardée), la phrase dit
     « vos 2 terrains » alors qu'elle n'en possède plus qu'un. « Mes factures » compte les fiches.
   - Correctif possible : compter les sections sans `soldOn`, avec un minimum de 1. Sinon, accepter et
     documenter.

### Choix déclarés par l'implémenteur

- **(1)** `landCount` : voir le constat 3.
- **(2) à (10)** : acceptables.
  - L'ordre des sections.
  - La section « sans compteur » qui tombe quand la parcelle a des relevés.
  - `soldOn` seulement si aucune parcelle de la section n'est actuelle.
  - Aucune section pour une parcelle vendue sans relevé.
  - La normalisation `trim`/`upper`.
  - `since` nul quand l'index recule.
  - Le pied de carte.
  - La carte sans `'use client'`.
  - Le format du titre.
- **Effet de bord** : avec le seed seul, Meunier, Moreau et Lefèvre ne voient que le message
  d'attente. Les sections `00TC` vides n'apparaissent que si le membre a au moins un relevé. C'est le
  comportement voulu par le design (1b, « compteur sans relevé »).

## Ce que j'ai vérifié

**Tests**

- `pnpm test --run` : 7220 passés, 1 échec, 1 ignoré.
- L'échec est un « Test timed out » du montage 9p, dans `magic-link-integration-imports.test.ts`, un
  fichier que la story ne touche pas. Relancé seul avec les fichiers de la story : `Tests 188 passed`.
- ESLint et `tsc --noEmit` : aucune erreur.
- Ni build ni e2e lancés en local.

**Références**

- Toutes ont été ouvertes :
  - `listWaterReadingsForMemberProfileDao`, dont la jointure est bien demi-ouverte ;
  - `getCurrentParcelsByMemberDao`, `getMemberFormerParcelsDao` ;
  - `isBeforeSale`, `getMyAccessibleProfiles` ;
  - `isoToFrenchDate`, les tokens `warning*`, la route `/contact`.

**Plan**

- Les six tâches sont faites et cochées. Les fichiers touchés sont ceux du plan.
- Aucune migration, aucun modèle, aucun réglage, seed inchangé.

**Critère 3**

- Le service ne prend aucun identifiant. Il lit les fiches accessibles du compte sous `withTenant`, et
  le DAO n'est appelé qu'avec leurs identifiants (test).
- Aucun identifiant n'apparaît dans le DTO ni dans le DOM.
- L'e2e couvre l'autre association, le `?memberProfileId` forgé et la RLS lue sous le tenant B.

**Critère 4**

- Jointure datée, puis `isBeforeSale` pour une fiche en délai.
- La consommation n'est calculée qu'entre relevés visibles, et le premier relevé de l'acquéreur est
  sans chiffre (test écrit en premier).
- L'e2e vérifie les deux côtés de la vente.

**Critères 1, 2 et 5**

- Années et relevés décroissants.
- Aucun calcul entre deux compteurs.
- Un index en recul s'affiche « — ».
- Aucun total.
- Le message d'attente seul quand le membre n'a aucun relevé.

**DAL et journaux**

- `cache()` de React, sans `'use cache'` (ADR 038).
- `AuthorizationError` relancée, toute autre erreur donne `unavailable` avec `error.name` seul au
  journal.
- L'intercepteur ne journalise rien du détail.

**Écran**

- La carte est placée après « Mes terrains » et avant « Mes factures », derrière son propre
  `<Suspense>`.
- Uniquement des composants du design system, unités m³, formats français.

**e2e**

- Les relevés `00TS%` sont insérés et effacés, sans toucher aux `00TC%` de s17 (`workers: 1`).
- Le lien `member_profile_account` est retiré en `finally`.
- Aucune régression vue sur les specs existantes de `/dashboard`.

**Dépôt public**

- Données fictives uniquement.
- Rien de `docs/inputs/`, et `docs/logs/` n'est pas commité.

Max severity: minor
Ship allowed: yes
