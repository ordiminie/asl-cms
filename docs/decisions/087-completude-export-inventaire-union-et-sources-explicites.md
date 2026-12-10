# ADR 087 — Complétude de l'export : inventaire scopé par union, sources explicites au registre, rapport rattaché à la story

- Status: accepted
- Date: 2026-12-10
- Scope: story s39-completude-export

## Context

s39 ajoute un garde-fou continu : un test compare l'inventaire des tables scopées par
`organization_id` à ce que l'export de s38 produit, et échoue si une table n'est ni exportée ni
exclue avec motif. Le rapport d'échec doit nommer les tables fautives de façon à retrouver la story
qui les a introduites sans lire le schéma.

L'ADR 084 a fixé l'inventaire **d'exécution** : le catalogue Postgres des tables sous RLS forcée,
transformé en plan par `planExportTables`. Trois difficultés restent (recherche s39) :

- l'export étant générique sur le catalogue forcé, un test fondé sur le seul inventaire forcé est
  **tautologique** : toute table forcée non exclue entre déjà dans `tables/` ;
- les deux ensembles diffèrent : `member` et `invitation` portent `organization_id` sans RLS forcée
  (plan identité, ADR 014) et sont exportées par `comptes/` ; `content_block` est forcée sans
  `organization_id` (policy par jointure sur `page`) ;
- les fichiers `comptes/comptes.csv` et `comptes/invitations.csv` étaient des constantes locales du
  moteur (`data-export-build-service.ts`, qui importe `server-only`) : rien ne les rattachait à leurs
  tables, et un test unitaire ne peut pas importer le moteur.

L'ADR 084 reste en vigueur ; celui-ci le complète pour la vérification.

## Decision

1. **Inventaire « scopé » = union** des tables dont le modèle Drizzle porte une colonne
   `organization_id` (`getTableConfig` sur `src/db/models/*-model.ts`) et des tables sous RLS forcée
   des migrations (`stillForcedTablesIn`). Aujourd'hui 48 tables.
2. **Couverture = trois ensembles, tous tirés du code de l'export**, jamais d'une liste propre au
   test :
   - le plan d'export : les tables forcées, en catalogue construit depuis `getTableConfig`, passées par
     `planExportTables` (fichier `exportFileNameOf`) ;
   - `EXPORT_EXCLUDED_TABLES`, motif obligatoire ;
   - un nouveau registre pur **`EXPORT_EXPLICIT_SOURCES`** (`{table, fileName, reason}` : `member` →
     `comptes/comptes.csv`, `invitation` → `comptes/invitations.csv`) dans
     `src/services/rules/data-export-inventory-rules.ts`, **consommé par le moteur** à la place de ses
     constantes locales. Le comportement de l'export ne change pas.
3. **Comparaison pure** `findUncoveredScopedTables` : rend les tables fautives, triées et
   dédoublonnées ; lève en nommant la table sur une exclusion à motif vide (même refus que
   `planExportTables`) ou une source explicite sans motif ou sans fichier.
4. **Rapport d'échec** `formatUncoveredTablesReport` : par table fautive, son nom, son fichier de
   modèle et sa ligne du classement de `docs/architecture.md` (qui porte la story, par exemple
   « (s34, ADR 082 §1) ») ; une table absente du classement est dite telle. Le message dit quoi faire :
   la passer sous RLS forcée, la déclarer source explicite, ou l'exclure avec motif.
5. **Table de contrôle** : le test de complétude (`src/db/data-export-completeness.test.ts`) déclare
   un vrai `pgTable('controle_s39', …)` à colonne `organization_id`, passé par le même extracteur que
   les modèles réels ; la comparaison doit la rendre et le rapport la nommer. Rien n'est ajouté au
   schéma.

## Considered options

- Inventaire sous RLS forcée seul — rejeté : tautologique, l'export suit déjà tout le catalogue forcé ;
  une table à `organization_id` sans policy forcée passerait inaperçue, c'est exactement le trou visé.
- Inventaire par colonne `organization_id` seule — rejeté : perd `content_block`, scopée par jointure.
- Liste propre au test pour `member` et `invitation` — rejetée : énumération manuelle détachée du
  moteur, qui pourrait renommer ou cesser d'écrire `comptes/` sans que le test le voie.
- Les ranger dans `EXPORT_EXCLUDED_TABLES` — rejeté : elles sont exportées, et
  `data-export-inventory-sources.test.ts` exige que toute table exclue soit forcée.
- Détection des tables enfants par clés étrangères vers une table scopée — rejetée : hors du texte du
  critère 1, aucune table n'est dans ce cas aujourd'hui.
- Importer le moteur dans le test — rejeté : `import 'server-only'`, `@/env`, `withTenant` ; le test
  ne lit que le module de règles pur.

## Consequences

- Une story qui ajoute une table scopée (s40, s41 : tables de trace) doit, pour garder la suite verte,
  la passer sous RLS forcée (elle entre dans `tables/` et réclame sa description au README), la
  déclarer dans `EXPORT_EXPLICIT_SOURCES` si le moteur l'écrit ailleurs, ou l'ajouter à
  `EXPORT_EXCLUDED_TABLES` avec son motif.
- Le test tourne dans `pnpm test --run`, donc dans le job CI « Lint, règles, tests unitaires ».
- Limites connues :
  - le test compare des **tables** : les fichiers sur disque (logo et favicon de s01b, documents de s31
    et s32) relèvent des critères de s38 ;
  - une table enfant sans `organization_id` **et** sans RLS forcée échappe aux deux inventaires ; seul
    le classement de `docs/architecture.md` (`rls-inventory.test.ts`) l'oblige à être nommée ;
  - l'unitaire lit les sources (modèles, migrations), pas le catalogue : un écart entre les deux reste
    couvert par l'e2e de s38.
