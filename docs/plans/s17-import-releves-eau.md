---
validated: yes
---

# Plan — Story s17-import-releves-eau

Branch: `feature/s17-import-releves-eau`

Contexte vérifié : `docs/research/s17-import-releves-eau.md` (arbitrages du 02/12 en fin de fichier).
Écran : `docs/designs/s17-import-releves-eau.md` + `.html`. Décision de structure :
[ADR 079](../decisions/079-releves-d-eau-par-compteur-et-date-proprietaire-lu-a-la-date.md).

## Target story

**En tant que** membre du bureau **je veux** importer le fichier annuel des relevés de compteurs
**afin que** chaque membre retrouve sa consommation sans ressaisie.

1. Un fichier CSV valide enregistre les relevés et affiche un récapitulatif (lignes traitées, membres
   concernés, période).
2. Les lignes erronées sont rejetées une à une, avec leur numéro de ligne : compteur inconnu (la
   « parcelle inconnue » de la story, arbitrage du 02/12), index non numérique, index en régression,
   doublon.
3. Un rapport d'erreurs part **par email** aux comptes Bureau et Présidence de l'association (arbitrage
   du 02/12).
4. Un relevé est rattaché au propriétaire de la parcelle à la date du relevé.
5. Réimporter le même fichier ne crée pas de doublon.

Grammaire du fichier, figée par ce plan à partir du tableur de référence (`docs/inputs/`, hors git) :

- CSV lu par `readCsv` (`;`, `,` ou tabulation ; UTF-8 ou Windows-1252) ;
- colonne `N° compteur` **requise** ;
- au moins une colonne `Index jj/mm/aaaa` **requise** : la date vient de l'en-tête ;
- colonnes `Parcelle` et `Index estimés (H)` facultatives (cette dernière liste des dates `jj/mm/aaaa`
  séparées par `, `) ;
- toute autre colonne est ignorée ;
- une cellule d'index vide = pas de relevé à cette date ;
- 2 000 lignes au plus (`MEMBER_IMPORT_MAX_LINES`), 16 Mo au plus, extension `.csv`.

Choix tranchés par ce plan, que la validation entérine :

- **Grain du rejet** : la ligne entière (critère 2, « détaillées avec leur numéro de ligne ») ;
- **email du rapport à chaque import**, avec ou sans lignes mises de côté : c'est la seule trace durable
  d'un rapport éphémère ;
- marque « H » stockée (`is_estimated`), observations non importées (ADR 079) ;
- un compteur porté par plusieurs parcelles du site rejette la ligne (motif ajouté au design) ;
- pas de refactor de s13 ni de s56. Le motif est réutilisé, pas recopié en mécanisme parallèle :
  - réutilisés : `readCsv`, `normalizeHeader`, les refus de fichier `ImportFileRefusalConst`, les
    limites, les phrases du lecteur `AdminMemberImport.errors.unreadable.*`, `pageOf` et `Pager`, une
    transaction par ligne ;
  - propres à s17 : seuls le mappage, les règles et la cible.

## Tasks (ordered)

1. [x] **Modèle et isolation.**
   - `src/db/models/water-reading-model.ts` (ADR 079) : `UNIQUE (organization_id, meter_number,
read_on)`, index `(parcel_id, read_on)`, `CHECK index_value >= 0`, FK `parcel` en `RESTRICT`.
   - Migration par `pnpm db:generate`, puis RLS forcée par `drizzle-kit generate --custom`, sur le
     modèle de `0030`.
   - Table classée dans `docs/architecture.md` ; ligne « Eau » mise à jour.
   - _Vérifié par_ `src/db/rls-inventory.test.ts` vert.
2. [x] **Mappage du fichier (pur)** — `src/lib/import/water-readings-mapper.ts`.
   - `mapWaterReadings(table: CsvTable)` : colonnes requises manquantes → refus du fichier
     (`missing_columns`), sinon un plan de lignes `{line, meterNumber, parcelNumber, readings: {readOn,
indexValue, isEstimated}[]}`.
   - Rejets de ligne : ligne mal formée · compteur absent · index illisible (avec la colonne) · aucun
     index · index qui recule **dans la ligne** · compteur en double dans le fichier (les lignes
     suivantes, avec renvoi à la première).
   - Compteur comparé en `trim().toUpperCase()`. Dates `jj/mm/aaaa` → `aaaa-mm-jj` validées
     (31/02 refusé).
   - _Tests_ `water-readings-mapper.test.ts`, sur des tables fictives à la forme du tableur de
     référence.
3. [x] **Règles d'import (pures)** — `src/services/rules/water-reading-import-rules.ts`. Le test
       « relevé importé pour une parcelle vendue en cours d'année » s'écrit **en premier** (note de la story).
   - Entrées : lignes mappées, parcelles du tenant par compteur, relevés existants de ces compteurs,
     périodes de propriété.
   - Décision par ligne :
     - rejets : compteur inconnu · compteur porté par plusieurs parcelles · index différent d'un relevé
       déjà enregistré (valeurs citées) · index qui recule **par rapport à la base** (fusion triée par
       date) ;
     - remarque : parcelle du fichier ≠ parcelle du compteur, comparée après suppression des zéros en
       tête et découpage des parcelles jumelées ;
     - partage des relevés en « à écrire » et « déjà présents » ;
     - propriétaire de chaque relevé par `ownerAt` (`parcel-ownership-rules.ts`), relevés sans
       propriétaire à leur date.
   - Bilan : lignes lues / importées / mises de côté, membres concernés (fiches distinctes propriétaires
     à la date d'un relevé de la ligne), relevés enregistrés / déjà présents, période (min → max des
     dates), index estimés.
   - _Tests_ : chaque rejet, chaque remarque, la vente en cours d'année (relevé avant la vente → vendeur,
     relevé du jour de la vente et après → acquéreur, période demi-ouverte), et la deuxième passe qui ne
     produit que du « déjà présent ».
4. [x] **Persistance.**
   - `src/db/repositories/water-reading-repository.ts` :
     - `listWaterReadingsByMetersDao(meterNumbers)` ;
     - `insertWaterReadingsTxnDao(rows)` en `onConflictDoNothing` sur la clé unique, qui rend le nombre
       écrit ;
     - `listWaterReadingsForMemberProfileDao(memberProfileId)`, jointure `parcel_ownership` à `read_on`
       (`starts_on <= read_on < ends_on`) : la lecture datée du critère 4, que s18 réutilisera.
   - `parcel-ownership-repository.ts` : `listParcelsWithMeterDao()` et
     `listOwnershipPeriodsByParcelsDao(parcelIds)`.
   - `organization-repository.ts` : `getOrganizationBoardEmailsDao(organizationId)`, emails des comptes
     `owner` et `board`, hors SuperAdmin, dédoublonnés.
   - Tout passe par `getDb()`, sous `withTenant`.
   - _Vérifié par_ les tests de service (DAO mockés) et l'e2e (tâche 9) ; `tsc` vert.
5. [x] **Autorisation.**
   - `ActionIdConst.WATER_READING_IMPORT = 'water.reading.import'`, `defaultRoles: ['owner', 'board']`.
   - `src/services/authorization/water-reading-import-authorization.ts`
     `canImportWaterReadings(organizationId)`, sur `canPerformAction`.
   - _Tests_ : Bureau oui · Présidence oui · Membre non · SuperAdmin oui · Bureau d'une autre association
     non ; `action-registry-authorization.test.ts` toujours vert.
6. [x] **Service, validation, façade.**
   - `src/services/water-reading-import-service.ts` `importWaterReadingsService({organizationId, content})`,
     schéma Zod dans `src/services/validation/water-reading-import-validation.ts`.
   - Façade `water-reading-import-service-facade.ts`, intercepteur `WATER-READING-IMPORT-SERVICE` avec
     `shouldLogDetails: () => false`, et `canImportWaterReadingsService` pour la page.
   - Déroulé :
     1. Zod, puis autorisation (`AuthorizationError`) ;
     2. `readCsv`, plafond de lignes, mappage : refus du fichier **avant toute écriture** ;
     3. lecture du contexte (parcelles, relevés, périodes) dans **une** `withTenant` ;
     4. règles ;
     5. écriture **ligne par ligne**, une `withTenant` chacune (ADR 047), une ligne en échec n'arrête
        pas les suivantes ;
     6. rapport ;
     7. envoi de l'email (tâche 7), **hors** des transactions : son échec ne défait pas l'import ;
     8. journal en comptages seuls.
   - Résultat `{status: 'imported', report, email: 'sent' | 'deferred' (+ date) | 'failed' |
'no_recipient'} | {status: 'file_refused', …}`.
   - _Tests_ `src/services/__tests__/water-reading-import-service.test.ts` : refus de fichier sans
     écriture, garde, réimport idempotent, échec d'une ligne isolé, échec d'email sans effet sur le
     rapport, aucun nom dans le journal.
7. [x] **Email du rapport.**
   - Gabarit `src/lib/emails/water-readings-report-email.tsx` sur le modèle de
     `invoice-status-alert-email.tsx`, inscrit au registre des gabarits. Il utilise les jumelles sombres
     existantes de `theme.ts`.
   - Texte et objet en `email.waterReadings.report`. Pied de nature `board_notification`.
   - `sendWaterReadingsReportEmailService` dans `email-service.ts` : un envoi par adresse, budget
     quotidien appliqué par `sendEmailService`.
   - Contenu : comptages et lignes mises de côté (ligne, compteur, motif), **sans nom ni parcelle** ;
     bouton doublé de l'URL en clair.
   - _Tests_ : rendu HTML et texte sans nom ni parcelle, objet avec et sans lignes mises de côté,
     `deferred` rendu tel quel.
8. [x] **Écran du bureau.**
   - Route `src/app/[locale]/(bureau)/bureau/proprietaires/releves-eau/` : `page.tsx`, `actions.ts`,
     `error.tsx`, `loading.tsx`. Le tenant vient de `requireCurrentTenantDal` et la garde de
     `canImportCurrentWaterReadingsDal` ; en cas de refus, accès refusé avec barre latérale (planche 1f).
   - Action `importWaterReadingsAction(_prevState?, formData?)` : mêmes contrôles de fichier que s56.
   - Composants `src/components/features/water-readings/import/` : écran, formulaire, rapport (planches
     1a–2f), avec `pageOf` / `Pager` repris de s13.
   - Bouton d'entrée « Importer les relevés d'eau » sur `/bureau/proprietaires`, rendu selon
     l'autorisation (0a). Libellés en `BureauWaterReadingImport` (`messages/fr.json`).
   - _Tests_ `actions.test.ts`, `page.test.tsx` et tests des composants : états vide, prêt, chargement,
     refus, rapport, réimport, email reporté, accès refusé.
9. [x] **Seed et e2e.**
   - Seed : n° de compteur fictifs sur des parcelles TechCorp, dont la 47 (vendue de Dubois à Roy). Le
     cas « deux parcelles, un compteur » est couvert par l'unitaire seulement.
   - Fixtures `e2e/fixtures/releves-eau*.csv`, fictives.
   - `e2e/water-readings-import.spec.ts` :
     - import par un compte Bureau, rapport affiché (bilan, période, lignes mises de côté) ;
     - relevés lus en base ;
     - réimport : 0 nouveau relevé ;
     - email reçu par chaque compte Bureau et Présidence (`newMessagesTo`), sans nom ;
     - parcelle 47 : relevés avant la vente chez Dubois, après chez Roy, par la lecture datée ;
     - un Membre n'accède pas à la page ;
     - **accès croisé** : le même fichier sur `127.0.0.1` (Marketing Pro) ne touche aucun relevé de
       TechCorp, et le test RLS direct sur `water_reading` (gabarit `water-analysis.spec.ts`) passe.
   - _Vérifié_ en CI (mémoire : e2e sur GitHub, pas en local).

## Files touched

- Nouveaux :
  - `src/db/models/water-reading-model.ts` et migration(s) `drizzle/migrations/00xx_*`
  - `src/lib/import/water-readings-mapper.ts` (+ test)
  - `src/services/rules/water-reading-import-rules.ts` (+ test)
  - `src/db/repositories/water-reading-repository.ts`
  - `src/services/authorization/water-reading-import-authorization.ts` (+ test)
  - `src/services/validation/water-reading-import-validation.ts`
  - `src/services/types/domain/water-reading-import-types.ts`
  - `src/services/water-reading-import-service.ts` (+ test)
  - façade et intercepteur
  - `src/lib/emails/water-readings-report-email.tsx` (+ test)
  - `src/app/dal/water-reading-import-dal.ts`
  - `src/app/[locale]/(bureau)/bureau/proprietaires/releves-eau/*`
  - `src/components/features/water-readings/import/*`
  - `e2e/water-readings-import.spec.ts` et ses fixtures
- Modifiés :
  - `src/db/models/index` (s'il existe)
  - `src/db/repositories/parcel-ownership-repository.ts`, `organization-repository.ts`
  - `src/services/types/domain/action-registry-types.ts`
  - `src/services/email-service.ts`, `src/lib/emails/email-registry.ts`
  - la page `bureau/proprietaires` (bouton d'entrée), `messages/fr.json`, seed
  - `docs/architecture.md`
  - `docs/designs/s17-import-releves-eau.md` (motif « compteur porté par plusieurs parcelles »)
- Docs de la story : research, design, plan, ADR 079.

## Test strategy

- **Unitaire (Vitest, `pnpm test --run`)** : le cœur se joue dans le mappeur et les règles, des
  fonctions pures sans base, où tous les critères 2, 4 et 5 sont prouvés ligne à ligne. Ensuite, le
  service avec DAO, transport et façades mockés (garde, refus avant écriture, isolement d'une ligne,
  email), l'action (fichier, tenant tiré du domaine), les composants (états de la maquette) et le
  gabarit d'email. Validation sur une copie en disque local si le montage 9p fait expirer les workers
  (mémoire de projet).
- **E2E (Playwright, en CI)** : parcours réel contre la base seedée, c'est-à-dire le critère 1, la
  persistance, le critère 3 par la boîte d'envoi, le critère 4 sur la parcelle vendue du seed, le
  critère 5 par un réimport. Isolation entre associations, au niveau applicatif et RLS direct.
- Aucune donnée réelle dans un test ni une fixture : formes du tableur de référence, valeurs fictives.

## Definition of Done

- Une seule PR depuis `feature/s17-import-releves-eau`, un commit de story. Un second commit est
  possible pour la migration si elle doit pouvoir s'annuler seule.
- Les cinq critères prouvés : 2, 4 et 5 en unitaire, 1, 3, 4 et 5 en e2e, plus l'isolation entre deux
  associations.
- `pnpm lint`, `tsc` et `pnpm test --run` verts ; e2e verts en CI ; aucune régression des imports s13 et
  s56.
- `water_reading` sous RLS forcée et classée dans `docs/architecture.md`. Aucun `withRlsBypass`, aucune
  valeur en dur (destinataires lus par rôle, libellés dans `fr.json`).
- Revue `/ks-review` passée (`Ship allowed: yes`).
- Ce qui reste hors périmètre, à rappeler dans la PR : conversion PDF → CSV hors du produit (décision du
  02/12) ; affichage aux membres en s18.
