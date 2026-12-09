# Revue — Story s38-export-donnees

> Revue faite dans un contexte neuf. Chaque problème est classé critique, majeur ou mineur.
> Diff revu : `git diff main...feature/s38-export-donnees`, soit deux commits et 96 fichiers :
>
> - a4fb7118 : la story ;
> - 5d308bdf : le correctif du tour 1, relu comme du code neuf.
>
> Référentiel :
>
> - plan `docs/plans/s38-export-donnees.md` (validated: yes, tâche 12 ajoutée) ;
> - AGENTS.md ;
> - ADR 084, 085, 086 et les ADR transverses (002/003/005/010/053) ;
> - `docs/design-system.md` et `docs/designs/s38-export-donnees.md`.

Tour 2.

## Rappel du tour 1 et ce qui a été corrigé

Le tour 1 a relevé **1 majeur et 5 mineurs** (Max severity: major, Ship allowed: yes). L'utilisatrice a choisi de corriger le majeur avant de livrer. Les mineurs restent pour le tour final.

- **Constat 1 (majeur) — CORRIGÉ et vérifié.**
  - **Le défaut.** Les dates des `tables/*.csv` sortaient en texte brut de Postgres (`2026-12-09 09:40:44.286151+00`), contrairement à l'ADR 084 §7, au plan D7 et au README de l'archive.
  - **Le correctif (commit 5d308bdf, tâche 12 du plan).**
    - `readTablePageDao` formate en SQL selon le type lu au catalogue (`format_type`) :
      - `timestamp[(p)] with time zone` → `to_char(col at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')` ;
      - `timestamp[(p)] without time zone` → `to_char(col, 'YYYY-MM-DD"T"HH24:MI:SS.US')` ;
      - `date` → `to_char(col, 'YYYY-MM-DD')`.
    - `serializeCsvValue` complète un `Date` jusqu'aux microsecondes (`.mmm000Z`).
    - Le README (`DataExport.readme.valuesConventions`) donne les formats exacts.
    - Le commentaire erroné de `selectedColumnOf` est remplacé.
  - **Vérifications, en lecture seule sur la base de développement**, avec `set timezone='America/Los_Angeles'; set datestyle='SQL, DMY'` :
    - `timestamptz '2026-12-09 09:40:44.286151+00'` → `2026-12-09T09:40:44.286151Z` ;
    - `timestamp(3)` → `…44.286000Z` (six chiffres quelle que soit la précision) ;
    - `date '2026-01-05'` → `2026-01-05` ;
    - `timestamp '2026-12-09 23:59:59.5'` → `2026-12-09T23:59:59.500000` ;
    - `.999999` n'est pas arrondi ;
    - une valeur `NULL` rend `NULL`, donc une cellule vide.
    - **Conclusion** : le résultat ne dépend ni du `TimeZone` ni du `DateStyle` de la session, car `at time zone 'UTC'` produit un `timestamp` en heure UTC et `to_char` ignore `DateStyle`.
  - **Types réellement présents** dans les 47 tables sous RLS forcée, d'après les modèles et les migrations :
    - seulement `timestamp with time zone` et `date` pour les dates ;
    - aucun `time`, `timetz`, `interval`, ni tableau de dates ;
    - aucun `timestamp without time zone` : `post` et les tables Better Auth ne sont pas sous RLS forcée.
    - La branche « sans fuseau » est donc défensive. Les expressions régulières sont ancrées : un éventuel `timestamptz[]` passerait brut, mais aucun n'existe.
  - **Pagination.** Elle n'est pas cassée :
    - le `where (pk…) > (…)` compare toujours les colonnes brutes, puisqu'un `WHERE` ne voit pas les alias de sortie ;
    - aucune clé primaire des tables concernées n'est de type date ou heure (clés `uuid` et `text`, clés composites vérifiées : `action_permission_override`, `organization_setting`, `recipient_group_member`, `campaign_recipient_profile`), donc aucune clé n'est réécrite.
    - Voir quand même le constat latent 8.
  - **Cohérence entre `tables/` et `comptes/`.** `comptes/invitations.csv` passe par une requête drizzle typée et donne des `Date`. Ils sont désormais écrits `…mmm000Z`, ce qui correspond au motif `\.\d{6}Z`. `toISOString().replace(/Z$/, '000Z')` est correct pour les années 0 à 9999.
  - **Seul appelant de `serializeCsvValue`** : `createCsvStream`, utilisé uniquement par l'export. Aucune régression ailleurs.

- **Constats 2 à 6 (mineurs)** : non traités, comme prévu. Ils sont revérifiés plus bas et tous toujours exacts.

## Conformité au plan

- [x] Le code fait ce que le plan demande, sans rien de plus.
  - Tâches 1 à 11 : constat inchangé depuis le tour 1, puisque le correctif ne touche pas ces chemins.
  - Tâche 12, demande par demande :

    | Demande de la tâche 12                    | Fait par le correctif |
    | ----------------------------------------- | --------------------- |
    | normalisation selon le catalogue          | oui                   |
    | format identique `tables/` et `comptes/`  | oui                   |
    | test du SQL émis par le DAO               | oui                   |
    | test de l'écrivain CSV avec des chaînes   | oui                   |
    | assertion e2e sur un `created_at` de table | oui, `member_profile` |
    | commentaire de `selectedColumnOf` corrigé | oui                   |

  - La tâche est cochée. Rien hors plan dans 5d308bdf : 8 fichiers, tous dans le périmètre de la tâche 12.

## Anti-hallucination

- [x] Aucune API, fonction ou import inventé. Pour le correctif, j'ai vérifié :
  - `sql`, `sql.identifier` et `SQL` de drizzle-orm ;
  - `ExportCatalogColumn` dans `src/services/types/domain/data-export-types.ts` ;
  - le type tel que le catalogue le rend : `format_type(a.atttypid, a.atttypmod)` donne bien `timestamp with time zone`, `timestamp(3) with time zone` et `date` ;
  - `to_char` avec `US` et les littéraux `"T"` et `"Z"`, exécuté sur Postgres ;
  - `BOM`, `parseCsv` et `archive.text` dans la spec e2e.
- [x] Aucune valeur ou logique plausible mais fausse dans le correctif. Formats confrontés à la vraie base (ci-dessus).
- [x] Le code fait ce qu'il annonce : le README de l'archive décrit désormais exactement ce qui est écrit dans `tables/` et `comptes/`.
  - Nuance documentaire : constat 7, pour le JSON et le type annoncé des colonnes d'invitations.

## Conformité aux règles

- [x] Conventions du dépôt respectées (AGENTS.md) :
  - `getDb()` est conservé ;
  - aucun `withRlsBypass` ni `asl_backup` nouveau ;
  - les libellés sont dans `messages/fr.json` ;
  - aucune valeur métier en dur : le format de date est une convention de fichier, pas un paramètre d'association.
- [x] Aucun ADR accepté contredit. L'ADR 084 §7 (« dates en ISO 8601 UTC ») est désormais tenu pour les CSV. Les ADR 085 et 086 ne sont pas touchés par le correctif.
- [x] Design system respecté. Le correctif n'a pas d'impact UI, et le constat du tour 1 reste valable : composants existants seulement, aucun token hors système, intention de l'écran respectée.

## Tests

- [x] J'ai lancé la suite moi-même, avec `pnpm test --run` sur `/workspace`.
  - Une copie en disque local a été écartée : jest-dom n'y s'enregistrait pas (« Invalid Chai property: toBeInTheDocument » sur 188 fichiers, alors que les mêmes fichiers sont verts sur `/workspace`).
  - **Suite complète : 617 fichiers, 614 verts, 3 en échec, tous par « Test timed out »** sur le montage 9p :
    - `magic-link-integration-imports.test.ts` (5 s) : vert avec `--testTimeout=180000` ;
    - `noindex-layouts.test.ts` (5 s) : vert à la relance ;
    - `fonts.test.ts` : son délai de 15 s est écrit dans le test, donc l'option ne l'écrase pas, et il a encore expiré à chaque relance (seul ou non). Je ne le compte pas comme vert. J'ai refait son assertion à la main : `grep -rl next/font/google src` ne trouve qu'un `README.md`, aucun `.ts`/`.tsx`, donc l'assertion tient. Le correctif ne touche aucun fichier qu'il parcourt de façon significative.
  - **Total : 8191 verts, 1 ignoré, 3 délais dépassés sans échec réel.**
  - Tests ciblés du correctif (`data-export-source-repository`, `src/lib/data-export`, `src/services/data-export*`) : 5 fichiers, 44 tests verts.
  - `tsc --noEmit` : aucune erreur.
  - `eslint` sur les 6 fichiers de code du correctif : rien à signaler.
  - Je n'ai lancé ni `pnpm build` ni les e2e, comme demandé : les nouvelles assertions e2e n'ont été que lues et seront jugées en CI.
- [~] Les assertions fixent les critères, avec des limites.
  - **Solide** :
    - les tests du DAO fixent le SQL exact émis pour `timestamptz`, `timestamp(3) with time zone`, `timestamp without time zone` et `date`, ainsi que le passage brut des autres colonnes. Comme j'ai validé ces chaînes sur la vraie base, un SQL faux serait vu ;
    - l'écrivain est testé avec des chaînes déjà normalisées et avec un `Date` (`.123Z` → `.123000Z`) ;
    - l'e2e exige au moins une valeur `created_at` au format `\.\d{6}Z` dans `tables/member_profile.csv`. Il aurait échoué avant le correctif.
  - **Limites** : voir le constat 9.

### Critères d'acceptation, un par un

| #   | Critère                                                           | Statut  | Preuve                                                                                   |
| --- | ----------------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------- |
| 1   | ZIP avec CSV par table, JSON, fichiers d'origine, README          | couvert | moteur + e2e                                                                             |
| 2   | UTF-8 BOM, séparateur documenté, colonnes constantes, JSON valide | couvert | csv-writer, e2e `expectConstantColumns`, dates ISO 8601 UTC désormais tenues (DAO + e2e) |
| 3   | Données membres                                                   | couvert | e2e : tables membres + `comptes/*`                                                       |
| 4   | Contenus du tronc commun, modules non énumérés                    | couvert | e2e + JSON structuré                                                                     |
| 5   | Documents avec fichiers                                           | couvert | `FILE_KEY_COLUMNS` / `FILE_KEY_JSON_PATHS`                                               |
| 6   | Communications                                                    | couvert | `campaign`, `campaign_part`, `unpaid_reminder`, `recipient_group`                        |
| 7   | Échanges entrants                                                 | couvert | `incident_report`, `contact_message`, `member_question`                                  |
| 8   | Configuration, logo et favicon                                    | couvert | CSV bruts + paramètres résolus + droits effectifs + fichiers d'identité                  |
| 9   | Piloté par l'inventaire, module désactivé sans échec              | couvert | `listForcedRlsTablesDao`, tests du moteur, e2e                                           |
| 10  | Aucune donnée d'une autre association                             | couvert | défense en profondeur + e2e croisé                                                       |
| 11  | Tâche de fond, lecture concurrente, notification                  | couvert | `after()` + planificateur + bail, page publique à 200, outbox                            |

## Régressions

- [x] Aucun impact sur les chemins existants.
  - `serializeCsvValue` et `createCsvStream` ne servent qu'à l'export.
  - `readTablePageDao` ne sert qu'au moteur d'export.
  - Le changement du README ne touche qu'une clé `DataExport.readme.valuesConventions`.
  - Le refactor `parseCsv` / `expectConstantColumns` de la spec e2e garde la même logique.
- Effet de bord positif : les lignes `page`, `content_block` et `menu_item` de `contenus-structures.json` passent par le même DAO. Leurs dates sont donc désormais au format ISO UTC, alors qu'elles étaient en texte brut Postgres au tour 1 (voir constat 7).
- Déploiement : inchangé depuis le tour 1. `DATA_EXPORT_ROOT` est obligatoire, à reporter sur la liste « Mise en PROD ».

## Constats

### Toujours ouverts (tour 1), revérifiés sur 5d308bdf

2. **mineur** — Le bail n'a pas de jeton de propriété. Fichiers `src/services/data-export-service.ts` (`leaseHeartbeat`) et `src/db/repositories/data-export-repository.ts`.
   - `heartbeatDataExportTxnDao` ne vérifie que la génération et le statut `running`, et son résultat est ignoré.
   - `markDataExportReadyTxnDao` accepte n'importe quel détenteur.
   - Deux générations écriraient dans le même `.part`. La garantie de l'ADR 086 §3 dépend donc d'un battement au moins toutes les 2 minutes.
   - **Toujours exact** : fichiers non modifiés par le correctif.
   - **Correction** : un jeton de bail (ou `started_at` comparé) dans les mises à jour, et l'arrêt de la génération quand le battement n'écrit plus rien.

3. **mineur** — La prise et le premier battement utilisent le `now` du passage. Fichier `src/services/data-export-service.ts`.
   - `claimGeneration(ref, now)` (l. 118-131) et `leaseHeartbeat(ref, now)` (l. 255) utilisent l'heure du passage de la minuterie, pas l'heure réelle.
   - `heartbeat_at` peut donc être écrit déjà périmé si d'autres tâches précèdent dans le même passage. Ce n'est pas exploitable aujourd'hui, grâce au verrou `scheduled_job`.
   - **Toujours exact.**
   - **Correction** : `new Date()` à la prise.

4. **mineur** — Copie quadratique dans le moteur. Fichier `src/services/data-export-build-service.ts`, l. 173-174.
   - `structuredRows.set(table, [...kept, ...rows])` recopie la liste à chaque page.
   - **Toujours exact.**
   - **Correction** : `push`.

5. **mineur** — Une clé `..` fait échouer tout l'export. Fichier `src/services/data-export-build-service.ts` (`writeOriginalFiles`, l. 330).
   - Une clé qui porte le bon préfixe mais un segment `..` fait lever `INVALID_PATH` par `openLocalStorageReadStream`, et tout l'export échoue.
   - Le plan (D11) prévoit pourtant qu'une telle clé soit « écartée et journalisée ». L'échec reste fermé, donc sûr.
   - **Toujours exact.**

6. **mineur** — Une colonne de clé primaire exclue arrête la pagination sans le dire. Fichiers `src/services/rules/data-export-inventory-rules.ts` (l. 174, qui ne refuse qu'une clé primaire vide) et `src/services/data-export-build-service.ts`.
   - Si une colonne de clé primaire était retirée, `after` contiendrait `undefined` et la pagination s'arrêterait en silence après la première page. Aucune table actuelle n'est concernée.
   - **Toujours exact.**
   - **Correction** : refuser ce cas dans `planExportTables`.

### Nouveaux (tour 2)

7. **mineur** — Formats de dates dans `contenus-structures.json` et type annoncé des invitations.

   **Le JSON mélange deux formats.**
   - `association.createdAt` est écrit par `identity.createdAt?.toISOString()` (`src/services/rules/data-export-structured-content-rules.ts`, l. 121) : `…T….mmmZ`, en millisecondes.
   - Les lignes `pages`, `blocks` et `menu` viennent de `readTablePageDao` : `….ffffffZ`, en microsecondes.
   - Les deux sont de l'ISO 8601 UTC valide. Le README ne promet un format exact que sous « Conventions des fichiers CSV », donc aucune promesse n'est violée. Mais le même fichier porte deux précisions.

   **Le README est ambigu sur les invitations.**
   - Il liste les colonnes `created_at` et `expires_at` de `comptes/invitations.csv` avec le type `timestamp without time zone` (`INVALID_COLUMNS` → `INVITATION_COLUMNS`, `data-export-build-service.ts` l. 98-99).
   - Or ces valeurs sont écrites avec `Z`.
   - La phrase des conventions limite bien la règle « sans décalage » à `tables/`, ce qui rend l'ensemble cohérent, mais un lecteur peut s'y tromper.
   - Les valeurs sont bien en UTC : Better Auth écrit par drizzle (`toISOString`), et drizzle relit en `+0000`.

   **Correction possible** : normaliser `association.createdAt` au format microsecondes (même fonction que l'écrivain CSV), et/ou dire au README que `comptes/` écrit ses horodatages en UTC avec `Z`.

8. **mineur (latent)** — `ORDER BY` résolu sur l'alias normalisé. Fichier `src/db/repositories/data-export-source-repository.ts` (`readTablePageDao`).

   **Le mécanisme.**
   - La liste de sélection réécrit une colonne date ou heure en `to_char(…) as "<même nom>"`.
   - Or un `ORDER BY "<nom>"` simple se résout **d'abord sur la colonne de sortie**. Vérifié sur Postgres : `select to_char(d,'DD/MM/YYYY') as d … order by d` trie le texte, pas la date.
   - Si une colonne de clé primaire était un jour de type `date` ou `timestamptz` :
     - le tri porterait sur le texte formaté ;
     - le `WHERE` du jeu de clés porterait sur la valeur brute ;
     - la valeur `after` serait le texte relu, puis reconverti.
   - Avec le format ISO à largeur fixe, l'ordre textuel égale l'ordre chronologique, d'où aucun bug réel. La correction de la pagination dépend pourtant implicitement du format.

   **Le même chemin rend aussi `infinity` en `NULL`** (vérifié), donc en cellule vide, indiscernable d'une absence.

   **Portée.** Aucune clé primaire date ou heure, aucune valeur `infinity` aujourd'hui.

   **Correction possible** : qualifier les clés dans l'`ORDER BY` (`"table"."pk"`), ou ne jamais normaliser une colonne de clé primaire.

9. **mineur** — Couverture des nouveaux tests.
   - `expectIsoUtcColumn(archive.text('comptes/invitations.csv'), 'created_at')` (`e2e/data-export.spec.ts`) n'exige aucune valeur. Ni le seed ni la spec ne créent d'invitation, donc l'assertion est probablement vide, et elle passerait sur un format faux. Le format de `comptes/` n'est fixé que par le test unitaire de l'écrivain.
   - Aucune assertion e2e ne porte sur une colonne `date` (par exemple `parcel_ownership.starts_on`). Le format `AAAA-MM-JJ` n'est fixé que par la chaîne SQL du DAO.
   - Dans `readme-builder.test.ts`, `toContain('AAAA-MM-JJTHH:MM:SS.ffffff')` et `toContain('AAAA-MM-JJ')` sont déjà impliqués par la première assertion (`…ffffffZ`). Elles ne prouvent pas que les formats « sans fuseau » et « date seule » sont documentés.

   **Correction possible** : exiger `.length > 0` après avoir créé une invitation dans la spec, ajouter une assertion sur `starts_on`, et rendre les assertions du README discriminantes (par exemple la phrase entière).

## Verdict

Le majeur du tour 1 est corrigé, et la correction est confirmée contre une vraie base Postgres. Il reste 5 mineurs du tour 1 (2 à 6) et 3 nouveaux mineurs (7 à 9), sans défaut fonctionnel actuel. Aucun critique ni majeur.

Max severity: minor
Ship allowed: yes
