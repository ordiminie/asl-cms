# Revue — s39-completude-export (garantir qu'aucune donnée n'échappe à l'export)

Premier tour. Branche `feature/s39-completude-export`, commit `4b1a2808 test(s39): …`. Diff jugé :
`git diff main...feature/s39-completude-export`, 8 fichiers, +996 / −2. `docs/logs/` n'est pas embarqué.

## Verdict

Aucun défaut critique ni majeur. Les quatre critères sont couverts par des tests qui échoueraient si on
les violait. L'export garde le même comportement. Toutes les API utilisées existent. Trois points
mineurs.

## Tests exécutés par le reviewer

- `pnpm test --run src/db/data-export-completeness.test.ts src/services/rules/data-export-inventory-rules.test.ts src/services/__tests__/data-export-build-service.test.ts src/services/__tests__/data-export-service.test.ts src/services/__tests__/data-export-jobs.test.ts src/db/`
  → **Test Files 68 passed (68), Tests 670 passed (670)**, 42,6 s, sans timeout de worker.
- `pnpm exec tsc --noEmit` : aucune erreur.
- `pnpm lint` : 0 erreur ; 2 avertissements sur des fichiers non versionnés hors application
  (`.remember/tmp/last-ndc.ts`, `.scratch/check-migration.mjs`).
- `pnpm knip` : code 1 sur la branche **et** sur `main` (reconstitué par `git archive`), compteurs
  identiques (unused files 20, deps 18, devDeps 1, exports 176, exported types 55, duplicate exports 2,
  configuration hints 16). Aucun symbole de s39 dans la liste. Échec préexistant, rien d'ajouté.

## Vérification des références (anti-hallucination)

- drizzle : `is` (`drizzle-orm`), `getTableConfig`, `PgTable`, `pgTable`, `uuid` (`drizzle-orm/pg-core`),
  déjà utilisés à l'identique dans `src/db/data-export-inventory-sources.test.ts` et
  `no-payment-method-schema.test.ts`. `column.primary`, `column.notNull`, `column.getSQLType()`,
  `config.primaryKeys[].columns` passent `tsc` et sont réellement exercés (`planExportTables` lèverait
  sur une table sans clé primaire).
- `import.meta.glob('./models/*-model.ts', {eager: true})` : déjà utilisé par deux tests de `src/db/`.
- `stillForcedTablesIn`, `listedTablesIn`, `sliceSection` : exportés par
  `src/db/schema-inventory-sources.ts`, signatures conformes. Les bornes `### Classement RLS` (l. 503)
  et `## Integration points` (l. 596) existent dans `docs/architecture.md`.
- `planExportTables`, `assertReasons` (privée, réutilisée dans le même module), `ExportExcludedTable`,
  `ExportCatalogTable` : conformes à leur usage.

## Plan contre diff

| Tâche                                      | État                                                                                              |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| 1 Branche                                  | ok                                                                                                |
| 2 `findUncoveredScopedTables` + tests      | ok (trié, dédoublonné, lève sur motif ou fichier vide)                                            |
| 3 `EXPORT_EXPLICIT_SOURCES` + moteur       | ok ; attentes `'comptes/comptes.csv'` de `data-export-build-service.test.ts` inchangées et vertes |
| 4 `formatUncoveredTablesReport`            | ok                                                                                                |
| 5 Test de complétude sur l'inventaire réel | ok                                                                                                |
| 6 Table de contrôle `controle_s39`         | ok (vrai `pgTable`, même extracteur, rien dans le schéma)                                         |
| 7 Critère 2 côté complétude                | ok                                                                                                |
| 8 ADR 087                                  | ok (MADR, options rejetées, limites connues)                                                      |
| 9 `docs/architecture.md`                   | ok                                                                                                |
| 10 Vérifications                           | ok (voir m3)                                                                                      |

Rien hors plan : modèles, migrations, `messages/fr.json` et e2e non touchés. La seule retouche du moteur
remplace deux constantes littérales par une lecture dans le registre (levée explicite au chargement si
l'entrée manque) ; valeurs identiques, comportement identique.

## Les tests valident-ils les critères ? (mutations mentales)

- **Critère 1** : si `exportedTablesOf` rendait une liste vide, ou si les sources explicites étaient
  ignorées, `member`, `invitation` et les tables forcées ressortiraient. Le test « lit l'union » fixe
  `content_block` (forcée, sans `organization_id`) et `member` / `invitation` (colonne, non forcées).
- **Critère 2** : sans `assertReasons` dans `findUncoveredScopedTables`, le test réel à motif vide ne
  lèverait plus. Non tautologique.
- **Critère 3** : avec un inventaire fondé sur la seule RLS forcée, `controle_s39` ne serait pas rendue
  et `toEqual(['controle_s39'])` échouerait.
- **Critère 4** : l'unitaire fixe le format `table — fichier de modèle — ligne de classement` avec une
  story (s34) ; le test réel fixe le fichier de modèle de la table de contrôle.

## Constats

### m1 — mineur : la correspondance réelle table → ligne de classement n'est pas testée sur un cas positif

- Où : `src/db/data-export-completeness.test.ts:117-137` (`classificationLines`, `lookupOf`).
- Scénario : une régression de `listedTablesIn` ou de la clé de la `Map` ferait dire « absente du
  classement » à toute table fautive réelle, sans test rouge (atténué : `rls-inventory.test.ts` exerce
  `listedTablesIn`).
- Correctif : `expect(lookupOf(modelTables)('voirie_item').classificationLine).toContain('s34')` ; et
  calculer `classificationLines()` une seule fois.

### m2 — mineur : `EXPORT_EXPLICIT_SOURCES` n'oblige pas le moteur à écrire ce qu'on y déclare

- Où : `src/services/data-export-build-service.ts:77-87`,
  `src/services/rules/data-export-inventory-rules.ts:244-260`.
- Scénario : une story future ajoute `{table: 'x', fileName: 'comptes/x.csv', reason: '…'}` sans écrire
  le fichier ; le test de complétude passe. Seul le test « et elles seules » casse, et il suffit d'en
  mettre à jour l'attente.
- Correctif : mentionner la limite dans l'ADR 087, ou faire vérifier par le test du moteur que chaque
  `fileName` du registre est présent dans l'archive produite.

### m3 — mineur (documentation) : le DoD dit « knip propres » alors que `pnpm knip` sort en 1

- Où : `docs/plans/s39-completude-export.md`, tâche 10 et DoD.
- Échec préexistant sur `main`, compteurs identiques : pas un défaut de code, formulation inexacte.
- Correctif : « knip : aucun export inutilisé ajouté (échec préexistant de `main`) ».

## Règles et ADR

- Nouveau code en fin de fichier, JSDoc, aucun emoji ; fonctions pures hors du moteur `server-only`.
- L'ADR 087 complète l'ADR 084 sans le contredire ; l'inventaire d'exécution reste le catalogue forcé.
- Multi-tenant : aucun `withRlsBypass`, aucun accès `db`, aucune table métier ajoutée.
- Rien de codé en dur côté paramètres d'association. Commit unique en Conventional Commit.

Les mineurs restent consignés ici pour le tour final des mineurs.

Max severity: minor
Ship allowed: yes
