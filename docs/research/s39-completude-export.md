# Research — Story s39-completude-export

## Target story

**s39 — Garantir qu'aucune donnée n'échappe à l'export** (`docs/stories.md` l. 3128, complexité 2,
dépendance s38). Seule story transverse du découpage : un garde-fou de non-régression, sans
comportement visible par un utilisateur.

Critères d'acceptation :

1. Un test compare l'inventaire des tables scopées par `organization_id` à l'inventaire des fichiers
   produits par l'export (s38). Il échoue si une table n'est ni exportée ni déclarée exclue.
2. Le registre des exclusions porte le motif de chaque table exclue. Une exclusion sans motif fait
   échouer le test.
3. Ajouter une table scopée sans toucher à l'export fait échouer ce test. On le vérifie en ajoutant une
   table de contrôle.
4. Le rapport d'échec nomme les tables fautives. On doit pouvoir identifier la story qui les a
   introduites sans lire le schéma.

Notes de la story :

- Le test fait partie de la suite exécutée en continu (CI), pas d'un contrôle manuel.
- Limite connue : il compare des **tables**. Les fichiers sur disque (logo et favicon de s01b,
  documents de s31 et s32) relèvent des critères de s38.
- Le motif d'exclusion est obligatoire par conception.

Contexte venu de s38 :

- Critère 9 : l'export est « piloté par l'inventaire des tables scopées, et non par une liste écrite à
  la main ».
- Critère 4 : les modules activables (vote, voirie, petites annonces) entrent par ce mécanisme, et
  « leur présence est vérifiée par le test de complétude de s39 ».
- Stories s40 et s41, critère commun : « Cette trace est soit incluse dans l'export d'association (s38),
  soit déclarée au registre des exclusions avec son motif : le test de complétude de s39 continue de
  passer. »

## Current state of the code

### Ce que s38 a déjà livré (commit `7de4bf77`, PR 103)

s38 a préparé le terrain pour s39 de façon explicite :

- ADR 084, « Consequences » : « s39 compare l'inventaire des sources (`stillForcedTablesIn`) à
  `planExportTables` + `EXPORT_EXCLUDED_TABLES`, sans base ».
- Plan s38, « Impact sur les stories suivantes », l. 414-416.

**Une bonne partie du terrain de s39 est donc déjà couverte. Il faut le dire précisément.**

| Élément                                                                    | Où                                                                      | État                                                                                                                                                                                                                                                                                                                           |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Inventaire d'exécution = catalogue Postgres (`relforcerowsecurity`)        | `listForcedRlsTablesDao`, `src/db/repositories/data-export-source-repository.ts` l. 60-80 | Existe (lit la base, donc inutilisable en unitaire)                                                                                                                                                                                                                                                                          |
| Plan d'export pur (catalogue → fichiers, exclusions)                       | `planExportTables`, `src/services/rules/data-export-inventory-rules.ts` l. 154-191        | Existe. **Générique** : toute table du catalogue non exclue devient `tables/<table>.csv`                                                                                                                                                                                                                                   |
| Nom de fichier déduit sans base                                            | `exportFileNameOf`, même fichier l. 98                                  | Existe : `tables/${table}.csv`                                                                                                                                                                                                                                                                                                 |
| Registre des tables exclues, avec motif                                    | `EXPORT_EXCLUDED_TABLES`, même fichier l. 45-78                         | Existe. 7 entrées : `scheduled_job`, `rate_limit_event`, `email_send_budget`, `deferred_email`, `billing_sync_state`, `invoice_status_alert`, `data_export`                                                                                                                                                                    |
| Registre des colonnes exclues, avec motif                                  | `EXPORT_EXCLUDED_COLUMNS`, même fichier l. 81-92                        | Existe (hors périmètre s39, qui compare des tables)                                                                                                                                                                                                                                                                           |
| Refus d'un motif vide                                                      | `assertReasons`, même fichier l. 105-118, appelé par `planExportTables` | Existe : lève `Motif d'exclusion vide pour la table <t>`. Testé dans `data-export-inventory-rules.test.ts` l. 160-174 (registre injecté), et l. 36-43 (« portent tous un motif non vide »)                                                                                                                                     |
| Lecteurs des sources de schéma, purs                                       | `src/db/schema-inventory-sources.ts`                                    | Existe : `tableNamesIn`, `forcedTablesIn`, `droppedTablesIn`, `stillForcedTablesIn`, `listedTablesIn`, `sliceSection`                                                                                                                                                                                                          |
| Registres confrontés aux sources                                           | `src/db/data-export-inventory-sources.test.ts`                          | Existe. Vérifie : chaque table exclue est forcée ; chaque colonne exclue existe ; aucune colonne sensible non déclarée ; **toute table exportée a sa description au README** (`DataExport.readme.tables.<t>`) ; chaque table forcée a un modèle chargé                                                                       |
| Garde du classement RLS                                                    | `src/db/rls-inventory.test.ts`                                          | Existe. Toute table `pgTable` est classée dans `docs/architecture.md`, et les décomptes sont justes                                                                                                                                                                                                                           |
| Fichiers réellement produits, contre le catalogue                          | `e2e/data-export.spec.ts` l. 154-161 et l. 283-292                      | Existe en **e2e** : chaque table forcée non exclue a son `tables/<t>.csv`, aucune table exclue n'en a                                                                                                                                                                                                                        |

### Ce qui manque à s39

Aucun test **unitaire** ne compare aujourd'hui « tables portant `organization_id` » et « fichiers
produits ou exclusions ». Concrètement :

- **Le critère 1 n'est pas couvert tel qu'il est écrit.** Le critère de s39 dit « scopées par
  `organization_id` », mais l'export et tous les tests de s38 partent de « sous RLS forcée ». Les deux
  ensembles diffèrent aujourd'hui. Mesure faite sur les modèles réels (`getTableConfig` sur les
  65 tables, `stillForcedTablesIn` sur les migrations) :
  - 46 tables sous RLS forcée et 47 tables qui portent une colonne `organization_id` ;
  - **portent `organization_id` sans être forcées** : `member` et `invitation`. Ce sont les tables du
    plan identité (ADR 014). Elles sont exportées par des sources explicites, `comptes/comptes.csv` et
    `comptes/invitations.csv` (ADR 084 §5) ;
  - **forcée sans `organization_id`** : `content_block`, avec les colonnes `id`, `page_id`, `type`,
    `rank` et `data` (policy par jointure sur `page`) ;
  - **forcée sans modèle** : aucune.
- **Le critère 3 n'est pas couvert, et il est même impossible à violer avec le seul inventaire forcé.**
  L'export est générique sur le catalogue. Une nouvelle table sous RLS forcée « entre seule » dans
  l'archive (ADR 084, Consequences). Elle fait tout au plus échouer le test de description du README.
  En revanche, une table qui porte `organization_id` **sans** policy forcée et sans être déclarée nulle
  part n'est ni exportée ni exclue. **Aucun test actuel ne l'attrape** :
  - `rls-inventory.test.ts` se contente qu'elle soit classée dans `docs/architecture.md`, y compris
    comme exemptée avec une justification, comme `member` ;
  - l'e2e ne compare que des tables forcées à des fichiers.

  C'est ce trou que s39 comble.
- **Les fichiers `comptes/*.csv` ne sont pas rattachés à leurs tables.** `ACCOUNTS_FILE`,
  `INVITATIONS_FILE`, `ACCOUNT_COLUMNS` et `INVITATION_COLUMNS` sont des constantes **non exportées**
  de `src/services/data-export-build-service.ts` (l. 75-101). Ce fichier commence par
  `import 'server-only'` (l. 1). Aucun registre ne dit « `member` → `comptes/comptes.csv`,
  `invitation` → `comptes/invitations.csv` ».
- **Le critère 2 est déjà couvert par le code**, puisque `planExportTables` lève sur un motif vide. Le
  test de complétude de s39 doit quand même passer par ce refus, ou le reproduire, sur un registre
  injecté.
- **Le critère 4 n'est pas couvert.** Les tests actuels rendent `expect(liste).toEqual([])`, donc le
  nom de la table apparaît dans le diff vitest, mais rien ne relie une table à son modèle ou à sa story.

### Modules activables

| Module            | Story          | Tables                       | Dans l'export aujourd'hui                                                                                 |
| ----------------- | -------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------- |
| Vote              | s33            | aucune, module non livré     | rien à faire. Il entrera par le catalogue s'il est forcé, et le test s39 l'attrapera s'il ne l'est pas    |
| Voirie            | s34            | `voirie_item`, `voirie_plan` | exportées : forcées (`0095`) et décrites au README. `voirie_plan` a `organization_id` pour clé primaire   |
| Petites annonces  | s35a et s35b   | `classified_ad`              | exportée : forcée et décrite au README                                                                    |

L'export ne lit pas `enabled_modules` pour choisir ses tables (ADR 084 §9). Les trois modules sont donc
traités comme le tronc commun, sans cas particulier.

### Tables scopées indirectement

`content_block` est la seule table forcée sans `organization_id` :

- elle est exportée, car l'export suit le catalogue forcé ;
- `planExportTables` a un test dédié (« garde content_block, scopée par jointure sans organization_id »,
  `data-export-inventory-rules.test.ts` l. 102-108) ;
- un inventaire fondé sur la seule colonne `organization_id` la raterait. Il faut donc **l'union** des
  deux sources, et non la seule colonne.

Une future table enfant sans `organization_id` **et** sans policy forcée échapperait aux deux
inventaires. Seul le classement de `docs/architecture.md` (`rls-inventory.test.ts`) l'obligerait à
être nommée. Voir la question ouverte 3.

## Anchor points

### `src/services/rules/data-export-inventory-rules.ts`

C'est le module pur des registres : il n'importe ni base ni `server-only`. Les ajouts de s39 s'y
placent naturellement :

- **un registre des tables exportées par une source explicite**, par exemple
  `{table: 'member', fileName: 'comptes/comptes.csv'}` et
  `{table: 'invitation', fileName: 'comptes/invitations.csv'}`. `data-export-build-service.ts`
  importerait ses noms de fichier depuis ce registre, au lieu de ses constantes locales. C'est la
  seule retouche du moteur, et elle ne change aucun comportement ;
- **une fonction pure de comparaison**, paramétrée. Par exemple :
  `findUncoveredScopedTables({scopedTables, producedFiles, excludedTables, explicitSources})` →
  liste nommée des fautives, et refus d'un motif vide. Sur le modèle de `undeclaredColumns` de
  `file-key-inventory.test.ts`, qui rend la table de contrôle injectable.

### `src/db/schema-inventory-sources.ts`

C'est le module des lecteurs de sources : il vit hors de `src/db/models/`, comme l'exige drizzle-kit.
Il peut accueillir un lecteur « tables à colonne `organization_id` » si l'on choisit la voie par texte.

### Nouveau fichier de test `src/db/data-export-completeness.test.ts`

Nom à arrêter au plan. Il se place à côté de `data-export-inventory-sources.test.ts` et suit le même
patron, qui fonctionne déjà :

- `import.meta.glob('./models/*-model.ts', {eager: true})` ;
- puis `is(value, PgTable)` et `getTableConfig(table)`, pour les colonnes `organization_id` ;
- `stillForcedTablesIn(...)` sur `drizzle/migrations/*.sql`, pour la RLS forcée.

Il tourne dans le projet vitest `client` (jsdom), qui inclut `src/**/*.test.{ts,tsx}` hors
`src/services/**`. C'est le cas des tests `src/db/*.test.ts` existants.

### Rapport d'échec (critère 4)

Les clés du glob (`./models/voirie-item-model.ts`) donnent le **fichier de modèle** de chaque table. Le
classement de `docs/architecture.md` (l. 509 et suivantes) porte la story à chaque ligne, sous la
forme « (s34, ADR 082 §1) ». Le message peut ainsi nommer `table — src/db/models/<fichier>`, et
éventuellement la ligne du classement.

## Verified APIs / functions

Toutes les fonctions ci-dessous ont été ouvertes et lues.

### `src/services/rules/data-export-inventory-rules.ts`

- `exportFileNameOf(table: string): string` (l. 98). Rend `tables/${table}.csv`.
- `planExportTables(catalogTables: readonly ExportCatalogTable[], registries: ExportExclusionRegistries = DEFAULT_REGISTRIES): ExportPlan` (l. 154-191).
  - Lève si un motif est vide.
  - Lève si une table exportée n'a pas de clé primaire, en la nommant.
  - Pour l'utiliser en unitaire, il faut des `ExportCatalogTable`, donc la clé primaire. Une
    comparaison **par noms** n'en a pas besoin. On peut aussi construire les entrées depuis
    `getTableConfig` : colonnes via `config.columns`, clé simple via `column.primary`, clé composite
    via `config.primaryKeys[].columns`.
- `EXPORT_EXCLUDED_TABLES: readonly ExportExcludedTable[]` (l. 45). Type `{table: string; reason: string}` (l. 14).
- `ExportExclusionRegistries = {excludedTables; excludedColumns}` (l. 23-26).
- `SENSITIVE_COLUMN_PATTERN = /token|secret|hash|password/i` (l. 95).

### `src/db/schema-inventory-sources.ts`

- `stillForcedTablesIn(sqls: string[]): string[]` (l. 48-55). Rend les tables forcées non retirées par
  un `DROP TABLE`, triées et dédoublonnées.
- `tableNamesIn(source: string): string[]` (l. 20).

### Types et accès au catalogue

- `ExportCatalogTable = {table: string; columns: ExportCatalogColumn[]; primaryKey: string[]}` et
  `ExportCatalogColumn = {name; type; notNull}`, dans
  `src/services/types/domain/data-export-types.ts` l. 68-81.
- `listForcedRlsTablesDao(): Promise<ExportCatalogTable[]>`, dans
  `src/db/repositories/data-export-source-repository.ts` l. 60. Requête sur `pg_class`, `pg_attribute`
  et `pg_index`. Elle a besoin de la base, donc elle ne sert pas en unitaire.

### `src/services/data-export-build-service.ts`

- Ordre de `runBuild` (l. 361-393) : `planExport` → `writeTables` → `writeIdentitySources` →
  `writeStructuredContent` → `writeOriginalFiles` → README.
- Fichiers à nom fixe, non exportés :
  - `STRUCTURED_FILE = 'contenus-structures.json'` ;
  - `README_FILE = 'README.txt'` ;
  - `ACCOUNTS_FILE = 'comptes/comptes.csv'` ;
  - `INVITATIONS_FILE = 'comptes/invitations.csv'` ;
  - `FILES_DIRECTORY = 'fichiers/'`.

### Drizzle et vitest

- `getTableConfig` et `PgTable` viennent de `drizzle-orm/pg-core`, `is` de `drizzle-orm`. Ils sont déjà
  utilisés ensemble dans `src/db/data-export-inventory-sources.test.ts` (l. 4-5 et 39-49) et dans
  `src/db/no-payment-method-schema.test.ts` (l. 17-24).
- Le glob `./models/*-model.ts` charge aussi `rate-limit-model.ts`, absent du `schema` de `db.ts`
  (piège 2 de la recherche s38). Les modèles n'importent pas `db.ts`, donc rien ne lève à l'import.
  C'est vérifié : les 65 tables se chargent hors base.

### Messages, CI et commande de test

- `messages/fr.json` contient :
  - `DataExport.readme.tables`, avec 39 entrées, soit 46 forcées moins 7 exclues ;
  - `DataExport.readme.files` : `accounts`, `invitations`, `structuredContent`, `originalFiles`.
- `.github/workflows/ci.yml` l. 62-76 : le job « Lint, règles, tests unitaires » lance
  `pnpm check:rules` puis `pnpm test --run`. Un test placé sous `src/db/` tourne donc en continu sur
  chaque PR vers `main`, ce qui satisfait la note « suite exécutée en continu ».
- `package.json` : `"test": "vitest --pool=forks"`.

## Traps & constraints

1. **Définition de « scopée ».** Il y a trois candidats :
   - « porte `organization_id` » (47 tables), qui est le texte du critère ;
   - « sous RLS forcée » (46 tables), qui est la définition de l'ADR 084 et de `docs/architecture.md` ;
   - l'union des deux (48 tables).

   Seule l'union rend le critère 3 vérifiable sans perdre `content_block`. Prendre le seul inventaire
   forcé rend le test tautologique, puisque `planExportTables` exporte par construction tout ce qui
   est forcé et non exclu.

2. **`member` et `invitation` ne peuvent pas aller dans `EXPORT_EXCLUDED_TABLES`.**
   - Elles sont exportées, par `comptes/`.
   - `data-export-inventory-sources.test.ts` l. 59-66 exige que chaque table exclue soit forcée.
   - `planExportTables` ne les voit jamais, car le catalogue ne rend que des tables forcées.

   Il faut un troisième ensemble « couvert par une source explicite », lié au code qui écrit ces
   fichiers. Sinon on crée une nouvelle liste écrite à la main, déconnectée du moteur.

3. **`import 'server-only'` dans `data-export-build-service.ts`.**
   - Le projet `client` (jsdom) ne mocke pas `server-only` : seul
     `src/services/__tests__/setup-mocks.ts` l. 25-26 le fait, pour le projet `server`.
   - Le moteur importe aussi `getTranslations`, `@/env` et `withTenant`.

   Le test ne doit pas importer le moteur : tout ce qu'il lit doit venir du module de règles pur.

4. **Aucun fichier de test dans `src/db/models/`.** Le glob de drizzle-kit (`./src/db/models/*`) casse
   tous les scripts drizzle. C'est vérifié par `rls-inventory.test.ts` l. 78-86.

5. **Pas de base en unitaire.** `db.ts` refuse la connexion en test. L'inventaire « catalogue » réel ne
   se lit qu'en e2e, donc l'unitaire travaille sur les sources : modèles et migrations. Un écart entre
   catalogue et migrations reste couvert par l'e2e de s38 (l. 283-292).

6. **Table de contrôle (critère 3).** Il ne faut **ajouter aucune table au vrai schéma**. Cela
   imposerait une migration et casserait les décomptes de `docs/architecture.md`. Le précédent est
   `file-key-inventory.test.ts` l. 239-253 : la fonction de comparaison est pure, et le test lui passe
   l'inventaire réel augmenté d'une entrée de contrôle. La variante la plus fidèle déclare un vrai
   `pgTable('controle_s39', {id: uuid('id').primaryKey(), organizationId: uuid('organization_id')})`
   dans le test et le fait passer par le **même** extracteur (`getTableConfig`). Il faut alors
   asserter que le rapport nomme `controle_s39`.

7. **Message d'échec.** `expect(x).toEqual([])` affiche un diff, pas une phrase. Pour le critère 4,
   construire un message explicite qui nomme la table et son fichier de modèle :
   - soit `expect(uncovered, message).toEqual([])` ;
   - soit un `throw` dans la fonction pure, testé avec `toThrow('controle_s39')`.

8. **Tests qui figent les listes et doublons.**
   - `data-export-inventory-rules.test.ts` l. 45-57 fige la liste exacte des 7 tables exclues. Ajouter
     une exclusion impose de mettre ce test à jour.
   - Il ne faut pas dupliquer ce que `data-export-inventory-sources.test.ts` vérifie déjà (README,
     colonnes sensibles). s39 compare des tables, rien d'autre.

9. **Montage 9p.** `/workspace` est un partage Windows. Les workers vitest peuvent expirer : valider sur
   une copie en disque local, et ne jamais compter un timeout comme vert. Toujours lancer
   `pnpm test --run`, jamais `pnpm test`, qui part en mode watch.

10. **`knip`** (`knip.json`) signale les exports inutilisés. Un registre exporté pour le seul test doit
    aussi être consommé par le moteur, ce qui est de toute façon souhaitable pour `comptes/`.

11. **Règle de code** : nouvelles fonctions en fin de fichier, fichiers en kebab-case, JSDoc sans emoji.
    Story sans UI, donc pas de `/ks-design`.

12. **Obligation des stories suivantes.** s40 et s41 ajoutent une table de trace : elles doivent passer
    ce test, soit exportée, soit exclue avec motif. Le message d'échec doit leur dire quoi faire :
    déclarer au registre avec un motif, ou poser la RLS forcée.

## Open questions

1. **Définition de l'inventaire « scopé »** : union de « colonne `organization_id` » et de « RLS forcée »
   (recommandé), ou seulement l'une des deux ?
   - Le texte du critère dit `organization_id`. L'ADR 084 dit « RLS forcée ».
   - L'union est la seule lecture qui rend le critère 3 non tautologique et qui garde `content_block`.
   - La décision mérite une ligne dans le plan, voire un court ADR qui complète l'ADR 084 sans le
     remplacer.

2. **Rattachement de `member` et `invitation`.** Deux options :
   - **(a)** un registre pur des « sources explicites » (`table → fichier`), consommé par le moteur à
     la place de ses constantes locales. C'est l'option recommandée : elle reste liée au code qui
     écrit les fichiers ;
   - **(b)** une liste propre au test, avec motif. Elle est plus simple, mais c'est une énumération
     manuelle détachée du moteur.

3. **Tables enfants sans `organization_id` et sans RLS** (cas `content_block`, mais sans policy) :
   faut-il étendre la détection aux tables qui portent une clé étrangère vers une table scopée ?
   - `getTableConfig(...).foreignKeys` est disponible.
   - Ce serait hors du texte du critère 1. Aujourd'hui, aucune table n'est dans ce cas : toutes les
     tables non scopées sont classées comme exemptées dans `docs/architecture.md`.
   - Sinon, l'inscrire comme limite connue, à côté de celle des fichiers sur disque.

4. **Forme du rapport (critère 4)** : nommer la table et son fichier de modèle suffit-il, ou faut-il
   aussi citer la ligne du classement de `docs/architecture.md`, qui porte la story ?
