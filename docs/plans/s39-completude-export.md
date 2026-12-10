---
validated: yes
---

# Plan — Story s39-completude-export

Branch: `feature/s39-completude-export`, créée depuis `main` à jour (vérifier `origin/main..main` vide
avant de brancher). Ne pas embarquer `docs/logs/`. Le commit unique de story embarque la recherche
(`docs/research/s39-completude-export.md`), ce plan et l'ADR 087. Pas de migration, pas d'UI (pas de
`/ks-design`). La revue arrive au ship.

## Target story

**s39 — Garantir qu'aucune donnée n'échappe à l'export** (complexité 2, dépend de s38). Garde-fou de
non-régression transverse, sans comportement visible.

1. Un test compare l'inventaire des tables scopées par `organization_id` à l'inventaire des fichiers
   produits par l'export (s38), et échoue si une table n'est ni exportée ni déclarée exclue.
2. Le registre des exclusions porte, pour chaque table exclue, son motif ; une exclusion sans motif
   fait échouer le test.
3. Ajouter une table scopée sans toucher à l'export fait échouer ce test — vérifié par une table de
   contrôle.
4. Le rapport d'échec nomme les tables fautives, de sorte que la story qui les a introduites soit
   identifiable sans lecture du schéma.

Le test appartient à la suite continue (`pnpm test --run`, job CI « Lint, règles, tests unitaires »).

## Décisions (tranchées au plan, consignées dans l'ADR 087)

Les quatre questions ouvertes de la recherche sont techniques ; aucune n'appelle d'arbitrage produit.

- **D1 — Inventaire « scopé » = union** des tables portant une colonne `organization_id`
  (`getTableConfig` sur `src/db/models/*-model.ts`) **et** des tables sous RLS forcée
  (`stillForcedTablesIn` sur les migrations). Aujourd'hui 48 tables. C'est la seule lecture qui rende le
  critère 3 non tautologique (l'export suit déjà tout le catalogue forcé) sans perdre `content_block`
  (forcée, scopée par jointure). Complète l'ADR 084 sans le remplacer.
- **D2 — Couverture = trois ensembles, tous tirés du code de l'export, jamais d'une liste propre au
  test** :
  - les fichiers du plan d'export (`planExportTables` appliqué aux tables forcées, nom par
    `exportFileNameOf`) ;
  - `EXPORT_EXCLUDED_TABLES` (avec motif) ;
  - un **nouveau registre pur `EXPORT_EXPLICIT_SOURCES`** (`member` → `comptes/comptes.csv`,
    `invitation` → `comptes/invitations.csv`) dans `data-export-inventory-rules.ts`, **consommé par
    `data-export-build-service.ts`** à la place de ses constantes locales `ACCOUNTS_FILE` /
    `INVITATIONS_FILE`. Aucun changement de comportement de l'export.
- **D3 — Tables enfants sans `organization_id` ni RLS forcée** : hors du texte du critère 1, aucune
  aujourd'hui ; consignées comme **limite connue** dans l'ADR 087 (à côté des fichiers sur disque). Le
  classement de `docs/architecture.md` (`rls-inventory.test.ts`) les oblige déjà à être nommées.
- **D4 — Rapport d'échec** : pour chaque table fautive, le nom de la table, son fichier de modèle
  (`src/db/models/<x>-model.ts`) et la ligne de classement de `docs/architecture.md` qui porte la story
  (« (s34, ADR 082 §1) »). Le message dit quoi faire : exporter (RLS forcée), déclarer une source
  explicite, ou exclure avec motif.

## Tasks (ordered)

1. [x] Brancher `feature/s39-completude-export` depuis `main` à jour (`git log origin/main..main` vide).
2. [x] **TDD — fonction pure de comparaison** dans `src/services/rules/data-export-inventory-rules.ts`
       (en fin de fichier) : `findUncoveredScopedTables({scopedTables, exportedTables, excludedTables,
       explicitSources})` → liste triée des tables fautives. Elle lève (en nommant la table) sur une
       exclusion ou une source explicite à motif/fichier vide, réutilisant `assertReasons`. Tests dans
       `data-export-inventory-rules.test.ts` : table couverte par chaque ensemble ; table non couverte
       renvoyée ; motif vide → lève ; résultat trié et dédoublonné.
3. [x] **TDD — registre `EXPORT_EXPLICIT_SOURCES`** (type `ExportExplicitSource = {table; fileName;
       reason}`) dans le même module ; test qui fige ses deux entrées et leurs fichiers. Puis
       `data-export-build-service.ts` lit `ACCOUNTS_FILE` / `INVITATIONS_FILE` depuis ce registre ; les
       tests existants du moteur (`data-export-build-service.test.ts`) restent verts sans modification
       de leurs attentes.
4. [x] **TDD — formatage du rapport** : fonction pure `formatUncoveredTablesReport(uncovered, lookup)`
       (même module) qui produit, par table, `table — fichier de modèle — ligne de classement`, plus la
       consigne de correction. Test sur une entrée connue et sur une table absente du classement (le
       rapport le dit au lieu de planter).
5. [x] **Test de complétude** `src/db/data-export-completeness.test.ts` (projet vitest `client`, hors
       `src/db/models/`) :
       - inventaire réel : `import.meta.glob('./models/*-model.ts', {eager: true})` + `is(PgTable)` +
         `getTableConfig` (colonne `organization_id`, fichier de modèle), union `stillForcedTablesIn`
         sur `drizzle/migrations/*.sql` ;
       - couverture réelle : tables forcées passées par `planExportTables` (catalogue construit depuis
         `getTableConfig`) + `EXPORT_EXCLUDED_TABLES` + `EXPORT_EXPLICIT_SOURCES` ;
       - lookup de classement : lignes de `docs/architecture.md` (`listedTablesIn` / lecture texte) ;
       - assertion : `findUncoveredScopedTables(...)` vide, avec `formatUncoveredTablesReport` comme
         message d'échec (critère 1, 4).
6. [x] **Table de contrôle (critère 3)** dans le même fichier : un vrai
       `pgTable('controle_s39', {id: uuid('id').primaryKey(), organizationId: uuid('organization_id')})`
       passé par le **même** extracteur que les modèles réels ; la comparaison renvoie `controle_s39`
       et le rapport la nomme. Rien n'est ajouté au vrai schéma.
7. [x] **Critère 2 côté test de complétude** : registre d'exclusions injecté avec un motif vide → la
       comparaison lève en nommant la table.
8. [x] **ADR 087** `docs/decisions/087-completude-export-inventaire-union-et-sources-explicites.md`
       (MADR, `templates/adr.md`) : D1–D4, options rejetées (inventaire forcé seul : tautologique ;
       colonne seule : perd `content_block` ; liste propre au test pour `comptes/` : énumération
       détachée du moteur ; détection par clés étrangères : hors critère), limites connues.
9. [x] Docs : une ligne dans `docs/architecture.md` (section export/inventaire RLS) pointant le test de
       complétude et l'ADR 087 ; consigne pour les stories suivantes (s40, s41 : exporter ou exclure
       avec motif). Pas de nouvelle clé `messages/fr.json`.
10. [x] Vérifications : `pnpm test --run` sur les fichiers touchés (copie en disque local si timeout
        9p — un timeout n'est jamais vert), `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm knip` (aucun
        export inutilisé). Cocher les tâches, commit unique Conventional Commit `test(s39): …`.

## Files touched

- `src/services/rules/data-export-inventory-rules.ts` (+ `findUncoveredScopedTables`,
  `EXPORT_EXPLICIT_SOURCES`, `formatUncoveredTablesReport`, type `ExportExplicitSource`)
- `src/services/rules/data-export-inventory-rules.test.ts`
- `src/services/data-export-build-service.ts` (noms de fichier `comptes/` lus du registre, seule
  retouche du moteur)
- `src/db/data-export-completeness.test.ts` (nouveau)
- `docs/decisions/087-completude-export-inventaire-union-et-sources-explicites.md` (nouveau)
- `docs/architecture.md` (renvoi)
- `docs/research/s39-completude-export.md`, `docs/plans/s39-completude-export.md`

Non touchés : schéma, migrations, `messages/fr.json`, e2e.

## Test strategy

Unitaire uniquement (Vitest), sans base : sources = modèles Drizzle + migrations SQL + classement
`docs/architecture.md`. Fonctions pures testées avec des inventaires injectés (projet `server`) ; test
de complétude sur l'inventaire réel + table de contrôle (projet `client`, comme les autres
`src/db/*.test.ts`). Le catalogue Postgres réel reste couvert par l'e2e de s38 (inchangé). Pas de test
d'isolation tenant nouveau : la story ne touche aucune donnée ni aucun chemin serveur.

## Definition of Done

- Les 4 critères vérifiés par des tests nommés (complétude réelle verte, table de contrôle rouge et
  nommée, motif vide rejeté, rapport avec fichier de modèle et story).
- Export inchangé en comportement (tests du moteur verts sans retouche d'attentes).
- Test exécuté par `pnpm test --run` donc par la CI sur chaque PR.
- ADR 087 rédigé ; lint, types, knip propres ; une PR, un commit ; revue `/ks-review` passée.
