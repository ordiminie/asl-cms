# Research — Story s40-export-membre

> Recherche du 10 décembre 2026, sur `main` à `79dc6ea4` (s39 livrée). Le code n'a pas été modifié.
> Chaque nom, chaque signature et chaque ligne citée a été relu dans le fichier.

## Target story

**s40-export-membre — Obtenir la copie de ses propres données** (complexité 2 ; dépendances s12, s12d,
s22, s23, s24, s38, s39, s53, s54). Un membre propriétaire veut une copie de tout ce que l'association
détient sur lui (RGPD art. 15, droit d'accès).

Critères d'acceptation :

1. Un membre connecté demande sa copie. Il la reçoit dans le même format ouvert que l'export
   d'association : CSV, JSON, fichiers d'origine, README.
2. La copie demandée **en ligne** contient tout ce qui le concerne : coordonnées, factures, relevés,
   documents, questions au bureau (s23), signalements (s22). Elle exclut **tout le fil s24** (notes
   internes **et** échanges) et dit que ce fil s'obtient auprès du bureau.
3. Elle couvre **toutes les fiches dont le compte demandeur est l'adresse titulaire** (s53, s54). Un
   proche, adresse supplémentaire sur la fiche d'un parent, ne reçoit rien de cette fiche.
4. Elle ne contient **aucune** donnée d'un autre membre. C'est vérifié avec plusieurs membres, dont
   un membre multi-parcelles et une fiche à plusieurs adresses.
5. Les données d'une parcelle vendue lui restent acquises pour sa période de propriété, et pas
   au-delà.
6. Le bureau produit une **copie complète**, fil s24 compris, pour un membre qui la demande par
   courrier ou en personne, avec ou sans compte.
7. La demande et sa livraison sont tracées avec leur date, pour prouver le respect du délai légal.
8. Cette trace est soit incluse dans l'export s38, soit déclarée au registre des exclusions avec son
   motif. Le test de complétude de s39 continue de passer.

Notes agentiques qui engagent la conception :

- Ce n'est pas un second moteur : c'est la machinerie de s38 (formats, écriture en flux, README),
  filtrée sur un membre.
- Le piège est l'inverse de s38 : il faut ici la **stricte limitation**. Rien qui concerne un autre
  membre, « pas même dans un fichier partagé ».
- Le test d'isolation s'écrit avant le code.
- La règle du fil s24 en ligne attend l'avis du conseil RGPD. Si cet avis l'assouplit, ce sera une
  nouvelle story.

## Current state of the code

### 1. Le moteur de s38 : ce qui se réutilise, ce qui est câblé « association entière »

Inventaire complet du moteur : `src/services/data-export-service.ts` (430 l.),
`src/services/data-export-build-service.ts` (436 l.), `src/lib/data-export/*` (4 modules et leurs
tests), `src/services/rules/data-export-inventory-rules.ts` et
`data-export-structured-content-rules.ts`.

**Réutilisable tel quel** (fonctions pures ou adaptateurs, sans notion d'association entière) :

| Brique | Où | Rôle pour s40 |
| --- | --- | --- |
| `createCsvStream(header, batches)` | `src/lib/data-export/csv-writer.ts` | Même CSV : BOM, `;`, CRLF, neutralisation des formules (ADR 084 §7) |
| `buildReadme(input)` + `ReadmeTranslator`, `ReadmeFileEntry`, `ReadmeColumn` | `src/lib/data-export/readme-builder.ts:11-73` | Paramétré par `t`. Le commentaire en tête dit « Réutilisé par s40 ». Les textes actuels (`DataExport.readme.title`, `intro`…) parlent de « l'association » et de « tous les propriétaires » : s40 lui passe un **autre namespace** qui porte les mêmes clés |
| `openZipArchiveWriter(path)` → `addEntry`, `close`, `abort` | `src/lib/data-export/zip-archive-writer.ts` | ZIP en flux, fichier `.part` puis renommage (ADR 085 §4) |
| `dataExportArchivePathOf`, `openDataExportArchive`, `deleteDataExportArchive` | `src/lib/data-export/archive-storage.ts:24,45,62` | Chemin déduit `{DATA_EXPORT_ROOT}/{org}/{generationId}.zip`. Un identifiant de génération UUID **propre à chaque copie** suffit ; aucune purge n'efface le répertoire de l'association en entier (`requestDataExportService` n'efface que `previousGenerationId`, l. 357-366) |
| `openLocalStorageReadStream(root, key)` | `src/lib/files/storage/local-storage.ts` | Flux des documents nominatifs (`member_document.file_key`) |
| `readTablePageDao(input)` | `src/db/repositories/data-export-source-repository.ts:125` | Pagination par clé et normalisation ISO des dates. **Aucun prédicat** : `select … from <table> [where (pk) > (…)]`. Il faut lui ajouter un filtre, ou écrire des DAO dédiés |
| `listForcedRlsTablesDao()` | idem `:60` | Le catalogue (colonnes, types, PK) donne les colonnes à exporter et l'entrée du README |
| `planExportTables(catalog, registries)` | `data-export-inventory-rules.ts:154` | Retire les tables exclues et les colonnes secrètes (`EXPORT_EXCLUDED_COLUMNS` l. 81, défaut fermé `SENSITIVE_COLUMN_PATTERN` l. 95) |
| Bail, battement, purge | `data-export-service.ts:118` (`claimGeneration`), `:139` (`leaseHeartbeat`), `:152` (`markReady`), `:271` (purge) | Patron à **reproduire** : ces fonctions sont privées et lisent `data_export` (une ligne par association) |
| Passage immédiat `after()` | `runImmediateDataExportPass` (`:301`), action `bureau/export/actions.ts` | Même mécanisme, passé aux gestionnaires de s40 |
| Composition des gestionnaires | `src/services/facades/scheduled-job-service-facade.ts:18-24` | Une ligne `...memberDataCopyScheduledJobHandlers` à ajouter |
| Route en flux | `src/app/api/data-export/[id]/route.ts` | Patron à dupliquer : 401 sans session, 404 pour tout le reste, `no-store`, `nosniff` |
| Email « prête » | `sendDataExportReadyEmailService` (`email-service.ts:2117`), gabarit `src/lib/emails/data-export-ready-email.tsx` | Patron. Nature actuelle `board_notification`, référence `{type: 'data_export'}` |
| Durée de conservation | `getDataExportRetentionDays(settings)` (`association-settings-types.ts:1464`, clé `export.archive_retention_days`) | Réutilisable (voir question 6) |

**Câblé « association entière »**, à ne pas réutiliser tel quel :

- `tableRowBatches` (`data-export-build-service.ts:163-193`) lit **toute** la table sous `withTenant`.
  La seule garde est `assertSameOrganization` (l. 127) : elle protège l'association, pas le membre.
- `writeTables` (l. 199) itère `plan.tables`, donc **toutes** les tables forcées non exclues.
- `writeIdentitySources` (l. 221-272) écrit **tous** les comptes et **toutes** les invitations de
  l'association (`listAssociationAccountsDao`, `listAssociationInvitationsDao`).
- `writeStructuredContent` (l. 284) écrit l'identité, les pages, le menu, les réglages et la matrice
  de droits. Rien de cela ne concerne un membre.
- `writeOriginalFiles` (l. 325) collecte **toutes** les clés de `FILE_KEY_COLUMNS` : logo, actualités,
  documents partagés, etc.
- `buildDataExportArchiveService` (l. 410) prend `{organizationId, generationId, onProgress}` sans
  rien qui désigne un membre.
- `data_export` porte **une ligne par association** (PK `organization_id`, ADR 086 §1). Une copie de
  membre ne peut pas y vivre : la règle « une à la fois » bloquerait l'association entière.
- `requestDataExportService`, `getDataExportStatusService` et `openDataExportArchiveService` exigent
  l'action `association.data.export` (présidence).

**Conséquence.** Le « même moteur filtré » se réalise ainsi :

- on garde les briques bas niveau (CSV, ZIP, README, stockage, bail, route) ;
- on écrit un **assembleur de copie de membre** qui lit, table par table, les seules lignes rattachées
  aux fiches retenues.

Un filtre générique « `where member_profile_id in (…)` » ne suffit pas, parce que les chemins de
rattachement diffèrent selon la table (§3).

### 2. Identité d'un membre et « adresse titulaire »

- La fiche est `member_profile`, de clé UUID. Ce n'est jamais un compte Better Auth.
- Le lien fiche ↔ compte passe par `member_profile_account` (ADR 054), avec un compte par adresse
  active (ADR 056 §3).
- Les adresses vivent dans `member_profile_email`, avec `role` `holder` / `additional` et `status`
  `active` / `pending` / `disabled_by_import`. Une fiche a au plus une titulaire active (index unique
  partiel).
- **L'espace membre ne distingue pas titulaire et proche.**
  - `getMyAccessibleProfiles(organizationId, userId)` (`src/services/member-profile-access-service.ts:63`)
    rend **toutes** les fiches reliées au compte. Elle passe par `getMemberProfilesByUserIdDao`
    (`member-profile-repository.ts:498`) et `linkedProfileIds` (`:481`), qui lisent
    `member_profile_account` sans regarder le rôle de l'adresse.
  - Elle écarte seulement les fiches `closed` (s57).
  - Un proche voit donc la fiche de son parent dans l'espace, mais **ne doit pas** la recevoir dans la
    copie (critère 3).
- **La résolution « titulaire » existe en SQL**, sans DAO côté membre.
  - `holderUserIdSql(profileId)` (`member-profile-email-repository.ts:82`) rend le compte relié dont
    l'email (sans casse) égale l'adresse titulaire active, `activeHolderEmailSql` (`:61`).
  - Ses usages : `getHolderAccountUserIdDao(memberProfileId)` (`member-profile-repository.ts:161`) et
    la liste du bureau (`:325`).
  - À créer : un DAO « fiches de l'association dont ce compte est titulaire », soit
    `linkedProfileIds` ∩ `holderUserIdSql() = userId`, sous `withTenant`.
- L'état d'accès après la vente se lit par `profileAccessOf(periods, months, today)`
  (`rules/member-profile-access-rules.ts:38`) et vaut `out_of_rule` / `owner` / `grace` / `closed`.
  Pendant le délai, `isBeforeSale(day, access)` (`:58`) masque factures, documents et relevés datés
  du jour de la vente ou après (ADR 075 §5). Ses usages : `member-space-service.ts:408` (factures) et
  `:538` (relevés), `member-document-service.ts:529` (documents).
- Un compte dont toutes les fiches sont `closed` **ne peut plus ouvrir de session**
  (`hasMemberSpaceAccessService`, `:81`, appelée par `canOpenSessionOn`, ADR 075 §3). Un ancien
  propriétaire après le délai ne passe donc que par le bureau.

### 3. Carte des tables : rattachement à un membre

Le classement fait foi : 65 tables, dont 46 sous RLS forcée (`docs/architecture.md`, l. 515 et
suivantes). Colonnes relues dans `src/db/models/*`. « Fiches F » désigne l'ensemble des fiches
retenues pour la copie.

| Table | Chemin de rattachement | Proposition pour la copie |
| --- | --- | --- |
| `member_profile` | `id ∈ F` | Incluse : coordonnées, entreprise, domicile, terrain |
| `member_profile_email` | `member_profile_id ∈ F` | Incluse, adresses des proches comprises (elles sont sur la fiche) ; `confirmation_token_hash` déjà exclue (ADR 084 §4) |
| `member_profile_account` | `member_profile_id ∈ F` | Incluse (liens fiche ↔ compte) |
| `parcel_ownership` | `member_profile_id ∈ F` **seulement** | Incluse. ⚠️ Jamais les périodes de l'acquéreur ou du vendeur de la même parcelle |
| `parcel` | `id` dans les périodes de F | Incluse (numéro). ⚠️ `meter_number` est l'état **actuel** et peut avoir changé après la vente (piège 6) |
| `water_reading` | `parcel_id` + `read_on ∈ [starts_on, ends_on)` d'une période de F | Incluse par `listWaterReadingsForMemberProfileDao(memberProfileId)` (`water-reading-repository.ts:76`), qui applique déjà la période. En ligne, filtre `isBeforeSale` en plus pour une fiche en délai |
| `member_invoice` | `member_profile_id ∈ F` (clé de rattachement, ADR 059) | Incluse. **Donnée locale**, miroir de Pennylane écrit par la synchro (s20). Les PDF Pennylane sont relus **au clic** (`getMyInvoicePdfUrlService`, `member-space-service.ts:478`) : ils ne sont pas locaux et ne sont pas dans l'export s38. En ligne, filtre `isBeforeSale(issuedOn)` |
| `member_document` (+ fichiers) | `member_profile_id ∈ F` ; `file_key` dans `FILE_KEY_COLUMNS` | Incluse avec ses PDF. En ligne, filtre `isBeforeSale(documentDate)` |
| `member_question` | `member_id ∈ F` | Incluse (s23) |
| `incident_report` | `member_id ∈ F` (nullable : un signalement anonyme depuis `/signaler` n'a pas de fiche) | Incluse (s22), `reporter_*` compris |
| `incident_report_event` | `report_id` d'un signalement retenu | Incluse (historique des statuts ; noms d'auteurs du bureau) |
| `member_note` | `member_profile_id ∈ F`, `kind` `note` / `exchange` | **Exclue en ligne** (les deux `kind`), **incluse** dans la copie du bureau (critères 2 et 6) |
| `classified_ad` | `member_id ∈ F` | Incluse (s35a ; module désactivé exporté, comme ADR 084 §9) |
| `campaign_recipient` | `member_profile_id ∈ F` (SET NULL), ou recipient ∈ `campaign_recipient_profile` de F | Incluse, sans `unsubscribe_token` (déjà exclu). ⚠️ piège 4 |
| `campaign_recipient_profile` | `member_profile_id ∈ F` | Incluse : **seulement** les lignes de F |
| `campaign_letter_profile` | `member_profile_id ∈ F` | Incluse (courriers ciblés) |
| `campaign` | `id` des campagnes reçues | Objet et corps de ce qui lui a été envoyé (question 4) |
| `recipient_group_member` (+ `recipient_group.name`) | `member_profile_id ∈ F` | Incluse (groupes dont il fait partie) |
| `member_role_event` | `member_profile_id ∈ F` ou `target_user_id` = compte | Incluse (trace de rôle, s14) |
| `impersonation_event` | `target_user_id` = compte du membre | Incluse (s48 : ouvertures « à sa place ») |
| `member_invitation_state` | `user_id` = compte | Incluse (invité le, connecté le) |
| `user_submissions` | `user_id` = compte | Incluse si non vide |
| Comptes (`user`, `member`) | compte demandeur (en ligne) ; compte titulaire de la fiche (bureau) | Identité du compte : nom, email, rôle ; patron de `comptes/comptes.csv` |
| `contact_message` | **aucun** rattachement (visiteur anonyme, nom et email libres) | Exclue avec motif : l'email n'est jamais une identité |
| `deferred_email`, `scheduled_job`, `email_send_budget`, `rate_limit_event`, `billing_sync_state`, `invoice_status_alert`, `data_export` | techniques | Exclues, mêmes motifs que s38 |
| `campaign_part`, `unpaid_reminder`, `page`, `content_block`, `menu_item`, `news`, `board_member`, `water_analysis`, `association_category`, `shared_document`, `document_template`, `voirie_*`, `organization_setting`, `action_permission_override` | données de l'association, pas d'un membre | Exclues de la copie (« ne concerne pas un membre ») |

Recommandation de structure : un **registre pur de portée** (`MEMBER_COPY_TABLE_SCOPES`, dans
`src/services/rules/`) attribue à chaque table forcée l'une de ces valeurs :

- rattachée, avec son chemin ;
- en ligne exclue (`member_note`) ;
- « ne concerne pas un membre », avec son motif.

Un test unitaire sur les sources, en miroir de `data-export-completeness.test.ts`, échoue si une table
scopée n'y est pas classée. Une table future ne fuit donc jamais en silence (défaut fermé) et ne
manque pas non plus en silence. Les prédicats SQL restent dans des DAO écrits à la main.

### 4. Points d'entrée UI existants

- **Espace membre** : `src/app/[locale]/(app)/dashboard/page.tsx`, composant `MemberSpace`
  (`src/components/features/member-space/member-space.tsx`). Les promesses de DAL sont passées
  derrière `<Suspense>`. Pas de route `/espace` : l'espace est `/dashboard`. La nouvelle carte « Ma
  copie de données » (demande, état, téléchargement, mention du fil s24) s'y branche, avec un DAL
  dans `member-space-dal.ts` (patron `getMyLandsDal`, l. 39).
- **Fiche membre du bureau** : `src/app/[locale]/(bureau)/bureau/proprietaires/[id]/page.tsx`, qui a
  déjà ses sous-routes `documents`, `factures`, `vente` et ses `actions.ts`. On y ajoute la carte
  « Copie complète des données » et son action.
- **Patron « demander puis télécharger »** :
  - `src/app/[locale]/(bureau)/bureau/export/{page,actions}.ts(x)` ;
  - `src/components/features/data-export/{data-export-status-card,data-export-contents-card,data-export-status-skeleton}.tsx` ;
  - `src/app/dal/data-export-dal.ts` (`getCurrentDataExportStatusDal`) ;
  - `requestDataExportAction` : `requireActionAuth()`, puis le service, puis `after(result.run)`,
    puis `revalidatePath`.
- Story à UI : `/ks-design` s'applique. Les composants de s38 sont au design system.

### 5. Matrice des droits

- Une action se déclare à trois endroits :
  - `ActionIdConst` et `ACTION_REGISTRY` (`src/services/types/domain/action-registry-types.ts:43`,
    `DATA_EXPORT` l. 216 et 332) ;
  - `ACTION_MATRIX` (`action-matrix-types.ts`, typée exhaustivement : sans entrée, rien ne compile ;
    groupe `members` ; `requires` possible, l. 74-77) ;
  - le libellé `BureauPermissionsPage.actions.<id_souligné>.label` dans `messages/fr.json`
    (`actionLabelKeyOf`).
- Les droits se vérifient par `canPerformAction(authUser, orgId, actionId)`
  (`services/authorization/action-registry-authorization`).
- `MEMBER_NOTE_MANAGE` (`member.note.manage`, owner + board) garde le fil s24.

### 6. s39 : comment déclarer la table de trace

La table de trace de s40 sera scopée. Pour garder la suite verte (ADR 087, Consequences), elle doit :

- soit passer **sous RLS forcée**. Elle entre alors seule dans `tables/` de l'export s38 et réclame :
  - sa description `DataExport.readme.tables.<table>`
    (`data-export-inventory-sources.test.ts:92`) ;
  - la déclaration de toute colonne au nom sensible (`:76`) ;
  - sa ligne au classement de `docs/architecture.md` (`rls-inventory.test.ts`, décomptes 65 → 66
    et 46 → 47) ;
- soit entrer dans `EXPORT_EXCLUDED_TABLES` avec motif. Le test `:59` exige qu'une table exclue soit
  forcée.

Recommandation : **l'exporter** (c'est la preuve du délai, une donnée de l'association). Le critère 8
est ainsi tenu sans exclusion.

## Anchor points

- **Nouvelle table de trace** (nom à fixer au plan, par exemple `member_data_copy`) :
  - colonnes : `id`, qui sert d'identifiant de génération de l'archive ; `organization_id` ; `channel`
    (`online` / `bureau`) ; `requested_by_user_id` (SET NULL) ; les fiches couvertes ; `requested_at`
    (pour le bureau, date de réception de la demande) ; `status` ; `heartbeat_at` ; `ready_at` ;
    `failed_at` ; `expires_at` ; `byte_size` ; `delivered_at` (première livraison) ;
  - migration générée, puis migration RLS `drizzle-kit generate --custom` ;
  - classement dans `architecture.md` ;
  - test d'accès croisé e2e.
- Modèle `src/db/models/<…>-model.ts` + `db.ts` ; repository dédié (patron `data-export-repository.ts` :
  `lock…TxnDao`, `claim…TxnDao`, `heartbeat…TxnDao`, `markReady/Failed/Expired…TxnDao`).
- DAO de lecture par membre : la plupart existent déjà par fiche.
  - Existants : `listInvoicesByProfileIdsDao` (`member-invoice-repository.ts:58`),
    `listMemberDocumentsByProfilesDao` (`member-document-repository.ts:89`),
    `getMyIncidentReportsDao(memberIds)` (`incident-report-repository.ts:234`, mais colonnes
    réduites), `listOwnershipPeriodsByProfilesDao` (`parcel-ownership-repository.ts:314`),
    `listWaterReadingsForMemberProfileDao`, `getMemberProfileEmailsDao(ids)`
    (`member-profile-email-repository.ts:94`), `getMemberNotesPageDao` (paginé),
    `listClassifiedAdsOfProfilesDao` (`classified-ad-repository.ts:93`).
  - Ces DAO rendent des **vues partielles**, pas des lignes complètes. Pour un CSV « toutes les
    colonnes moins les secrètes », comme s38, il vaut mieux un DAO générique « page de lignes filtrée
    par un prédicat de portée ». C'est une extension de `readTablePageDao` avec une clause `where`
    construite par le registre de portée, valeurs liées et jamais interpolées.
- Services :
  - nouveau `member-data-copy-service.ts` (demande en ligne, demande du bureau, état, ouverture de
    l'archive, gestionnaires `…build` / `…purge`) ;
  - assembleur `member-data-copy-build-service.ts` ;
  - façade + intercepteur ;
  - ajout aux gestionnaires dans `scheduled-job-service-facade.ts` ;
  - nouvelles constantes `*_JOB_KIND` dans `scheduled-job-types.ts` (`kind` est un `text`, sans enum
    à migrer).
- Autorisation : nouvelle action du bureau (question 5) ; côté membre, la possession d'une fiche
  titulaire.
- Présentation :
  - carte de l'espace membre + action (`dashboard/actions.ts` ou fichier dédié) ;
  - carte de la fiche du bureau + action ;
  - route `GET /api/member-data-copy/[id]`, patron de `api/data-export/[id]` ;
  - DAL.
- Email « copie prête » : nouveau service et nouveau gabarit dans `email-service.ts` et
  `src/lib/emails/`, avec une nouvelle référence `EmailSendReferenceType` (`email-send-types.ts:43`).
- Textes : `messages/fr.json` (README de la copie, écrans, email, libellé d'action, description README
  de la table de trace).
- ADR nouveaux : portée par membre (registre + titulaire), table de trace et cycle de vie de la copie.

## Verified APIs / functions

| Symbole | Signature (relue) | Lieu |
| --- | --- | --- |
| `buildDataExportArchiveService` | `({organizationId, generationId, onProgress}) => Promise<{byteSize}>` | `src/services/data-export-build-service.ts:410` |
| `requestDataExportService` | `(organizationId) => Promise<{status:'requested'; run} \| {status:'already_running'}>` | `src/services/data-export-service.ts:321` |
| `openDataExportArchiveService` | `(organizationId, generationId) => Promise<{stream, byteSize, fileName}>` ; `UnauthenticatedError` / `AuthorizationError` / `NotFoundError` | `data-export-service.ts:400` |
| `dataExportScheduledJobHandlers` | `ScheduledJobHandlers` (`data_export.build`, `data_export.purge`) | `data-export-service.ts:292` |
| `readTablePageDao` | `({table, columns, primaryKey, after, limit}) => Promise<ExportRow[]>` | `src/db/repositories/data-export-source-repository.ts:125` |
| `listForcedRlsTablesDao` | `() => Promise<ExportCatalogTable[]>` | `data-export-source-repository.ts:60` |
| `planExportTables` | `(catalogTables, registries?) => ExportPlan` | `src/services/rules/data-export-inventory-rules.ts:154` |
| `EXPORT_EXCLUDED_TABLES` / `EXPORT_EXCLUDED_COLUMNS` / `EXPORT_EXPLICIT_SOURCES` | registres `{table, (column), reason}` | `data-export-inventory-rules.ts:45,81,248` |
| `findUncoveredScopedTables` | `({scopedTables, exportedTables, excludedTables, explicitSources}) => string[]` | `data-export-inventory-rules.ts:228` |
| `createCsvStream` | `(header: string[], batches: AsyncIterable<unknown[][]>) => Readable` | `src/lib/data-export/csv-writer.ts` |
| `buildReadme` | `(ReadmeInput) => string` (BOM + CRLF) | `src/lib/data-export/readme-builder.ts:73` |
| `dataExportArchivePathOf` | `(organizationId, generationId, root?) => string` (UUID validés, confinés) | `src/lib/data-export/archive-storage.ts:24` |
| `getMyAccessibleProfiles` | `(organizationId, userId) => Promise<AccessibleProfile[]>` (sans `closed`, triées) | `src/services/member-profile-access-service.ts:63` |
| `readProfileAccess` | `(organizationId, memberProfileId, now) => Promise<ProfileAccess>` | `member-profile-access-service.ts:101` |
| `profileAccessOf` / `isBeforeSale` | `(periods, months, today) => ProfileAccess` / `(day, access) => boolean` | `src/services/rules/member-profile-access-rules.ts:38,58` |
| `getMemberProfilesByUserIdDao` | `(organizationId, userId) => Promise<MyMemberProfileRow[]>` (toutes les fiches liées, titulaire ou non) | `src/db/repositories/member-profile-repository.ts:498` |
| `getHolderAccountUserIdDao` | `(memberProfileId) => Promise<string \| null>` | `member-profile-repository.ts:161` |
| `holderUserIdSql` / `activeHolderEmailSql` | `(profileId?: SQL) => SQL<string \| null>` | `src/db/repositories/member-profile-email-repository.ts:82,61` |
| `listWaterReadingsForMemberProfileDao` | `(memberProfileId) => Promise<MemberWaterReadingRow[]>` (période demi-ouverte) | `src/db/repositories/water-reading-repository.ts:76` |
| `listOwnershipPeriodsByProfilesDao` | `(profileIds) => …` | `src/db/repositories/parcel-ownership-repository.ts:314` |
| `getMyIncidentReportsDao` | `(memberIds: string[]) => Promise<MyIncidentReportRow[]>` | `src/db/repositories/incident-report-repository.ts:234` |
| `canPerformAction` | `(authUser, organizationId, actionId) => boolean` | `src/services/authorization/action-registry-authorization.ts` |
| `ActionIdConst.DATA_EXPORT` / `MEMBER_NOTE_MANAGE` | `'association.data.export'` (owner) / `'member.note.manage'` (owner, board) | `action-registry-types.ts:216,128` |
| `getDataExportRetentionDays` | `(settings) => number` (`export.archive_retention_days`, défaut 7, de 1 à 30) | `src/services/types/domain/association-settings-types.ts:1464` |
| `sendDataExportReadyEmailService` | `({organizationId, generationId, to, locale, association, exportUrl, expiresAt}) => Promise<EmailSendResult>` ; nature `board_notification`, référence `data_export` | `src/services/email-service.ts:2117` |
| `TENANT_EMAIL_NATURES` | `login`, `campaign`, `board_notification`, `member_email_confirmation`, `invitation` | `src/services/types/domain/email-send-types.ts:15` |

## Traps & constraints

1. **Titulaire ≠ fiche liée.** Toute la lecture de l'espace membre passe par
   `getMyAccessibleProfiles`, qui inclut les fiches où le compte n'est qu'adresse supplémentaire. La
   réutiliser telle quelle donnerait au proche les données du parent, ce qui viole le critère 3. Il
   faut filtrer par `holderUserIdSql() = userId`. Ce filtre compare l'email du compte sans casse :
   une titulaire en `pending` ou désactivée par l'import n'est pas titulaire.
2. **Questions et signalements attribués à la « première fiche » du compte** (ADR 054 §7 ;
   `member-question-service.ts:223`, `[profile] = await getMyAccessibleProfiles(…)`). La question
   d'un proche sans fiche propre est rangée sur la fiche du parent, sans colonne d'auteur. Avec la
   règle par fiche, le parent reçoit cette question et le proche ne la reçoit pas. C'est conforme à
   la lettre du critère 3 ; voir la question 2.
3. **Fil s24, les deux `kind`.** `member_note.kind ∈ {note, exchange}` : la copie en ligne exclut la
   table entière, pas seulement `note`. Le README et l'écran disent que ce fil s'obtient auprès du
   bureau (critère 2). La copie du bureau inclut `author_name` et `on_behalf_of_name` : ce sont des
   membres du bureau, pas des membres « autres ».
4. **Lignes « partagées » qui citent un autre membre.**
   - `campaign_recipient` porte **une ligne par adresse et par campagne** et peut représenter
     plusieurs fiches (`campaign_recipient_profile`). Par exemple, l'adresse d'un proche est
     supplémentaire sur la fiche du parent et titulaire de sa propre fiche. N'écrire que les lignes
     `campaign_recipient_profile` de F, jamais toutes celles du destinataire.
   - `parcel_ownership` : seulement les périodes de F, jamais celles du successeur sur la même
     parcelle.
   - `incident_report_event` : seulement les événements des signalements de F.
5. **Période de propriété (critère 5).**
   - Relevés : `listWaterReadingsForMemberProfileDao` applique la période demi-ouverte
     (`starts_on <= read_on < ends_on`).
   - Factures et documents : la clé est la fiche (une vente ne les déplace pas, ADR 059 §3).
   - Pour la copie **en ligne** d'une fiche en délai, appliquer en plus `isBeforeSale`, comme l'espace
     (ADR 075 §5). Sinon la copie montrerait ce que l'espace masque.
6. **`parcel.meter_number` est l'état courant.** Une parcelle vendue dont le compteur a changé
   ensuite exposerait le compteur de l'acquéreur. Le relevé recopie son `meter_number` (ADR 079) :
   préférer le compteur du relevé, et pour la parcelle n'exporter que le numéro, ou le compteur
   seulement tant qu'elle est détenue.
7. **Fiches `closed` (s57).** Un compte dont toutes les fiches sont fermées n'a plus de session : il
   passe par le bureau. Un compte qui garde une fiche ouverte et a une fiche fermée : voir la
   question 3.
8. **Défense en profondeur.** s38 lève sur une ligne d'une autre association
   (`assertSameOrganization`). s40 a besoin de l'équivalent **par membre** : toute ligne écrite dont
   la clé de rattachement n'est pas dans F fait échouer la génération. Le test d'isolation s'écrit
   d'abord (notes agentiques).
9. **RLS et scope.** Toute lecture passe par `getDb()` sous `withTenant(organizationId, …)`, avec
   une page par `withTenant` et aucune transaction longue (ADR 086 §4). Pas de `withRlsBypass`. La
   RLS n'est pas testable en unitaire : l'isolation entre tenants **et entre membres** se prouve en
   e2e (`e2e/data-export.spec.ts` sert de patron : `inTenant`, `asMaintenance`, `unzipSync` de
   `fflate`, `runSchedulerProcess`, outbox ; deux domaines `localhost` et `127.0.0.1`). Le seed
   porte des fiches multi-adresses (`seedMemberProfileEmails`, `src/db/scripts/seed.ts:877`) et des
   périodes de propriété (`TEST_PARCEL_OWNERSHIPS`, l. 690). Une fiche **vendue** avec relevés après
   la vente et une fiche multi-parcelles se créent dans la spec, comme `e2e/member-accounts.spec.ts`
   le fait pour le proche (l. 1218 et 1738).
10. **Rien en dur (ADR 010).**
    - La durée de conservation est un paramètre.
    - Les textes du README, de l'écran et de l'email vont dans `messages/fr.json`.
    - Le README de s38 est rédigé pour l'association (« toutes les données de l'association… tous les
      propriétaires »). Il faut un namespace propre (par exemple `DataExport.memberCopy.readme`) qui
      fournit les clés attendues par `buildReadme` : `title`, `intro`, `notAtomic`, `conventions*`,
      `filesTitle`, `originalFiles*`, `documentTemplatesNoFile`, `missingFiles*`, `excluded*`,
      `none`, `columnsTitle`, `columnLine`, `required`, `optional`, `undeclaredColumnReason`.
    - `documentTemplatesNoFile` n'a pas de sens ici : prévoir un texte neutre ou rendre la section
      facultative, ce qui toucherait légèrement `buildReadme` et son test.
11. **Budget d'envoi.** Tout email sortant est décompté du budget quotidien (s52, ADR 053). L'email
    « copie prête » doit passer par `sendEmailService` avec `scope: 'tenant'`, une nature et une
    référence. Il est reportable au lendemain, et un échec n'annule pas la copie (patron
    `notifyRequester`, `data-export-service.ts:183`). Aucune nature existante ne vise « un membre,
    hors campagne » : voir la question 7.
12. **Lien de l'email.** Il pointe vers l'écran sur le domaine de l'association
    (`associationOriginOf`), jamais vers le fichier (ADR 085). Pour le membre, c'est `/dashboard`.
13. **Imports `server-only`.** Le moteur importe `server-only`, `@/env` et `withTenant` : les tests
    unitaires de complétude ou de portée lisent un **module de règles pur**, jamais le moteur
    (ADR 087).
14. **Tests.**
    - Toujours `pnpm test --run` (le mode watch ne rend pas la main).
    - Montage 9p lent : un timeout de worker Vitest n'est jamais un vert ; valider sur une copie en
      disque local.
    - Si `tsc` ne signale que `.next/`, supprimer `routes.d.ts` et relancer.
    - L'e2e tourne **en CI seulement**, pas de `pnpm build` local.
    - Hook pre-push instable sur 9p (règle `--no-verify` de la mémoire).
15. **Migration.** `pnpm db:generate` pour la table, puis `drizzle-kit generate --custom` pour la RLS.
    Jamais de SQL ni de journal écrits à la main.
16. **Next 16 / Cache Components.**
    - L'état de la copie est une donnée par utilisateur : pas de `'use cache'`, un `<Suspense>`.
    - La demande pose `after()`.
    - Pas de `logger` dans un scope `'use cache'`.
17. **Concurrence avec s38.** Les deux écrivent sous `{DATA_EXPORT_ROOT}/{org}/`. Aucune purge
    n'efface le répertoire entier (vérifié), mais un sous-répertoire dédié (par exemple
    `{org}/member-copies/`) rendrait la séparation structurelle. `dataExportArchivePathOf` impose
    aujourd'hui `{org}/{gen}.zip` : soit on accepte le même format, soit on étend la fonction avec
    son test.

## Open questions

1. **Qu'est-ce que « livrée » ?** *(produit)*
   - En ligne : la copie mise à disposition (email parti, état « prête ») ou le premier
     téléchargement ?
   - Bureau : le téléchargement par le bureau, ou une remise que le bureau déclare (« remise le
     <date> », par courrier ou en main propre) ?
   - **Recommandation** : tracer `ready_at` **et** `delivered_at`. En ligne, `delivered_at` est le
     premier téléchargement réussi. Au bureau, un bouton « Marquer comme remise » avec une date (par
     défaut aujourd'hui) : le délai légal court jusqu'à la remise au membre, pas jusqu'au clic du
     bureau.
2. **Date de la demande pour le bureau.** *(produit)* Le délai d'un mois court à réception de la
   demande (lettre, visite). **Recommandation** : le bureau saisit la date de réception (par défaut
   aujourd'hui, jamais dans le futur). En ligne, la date est celle du clic.
3. **Fiche `closed` d'un compte encore actif, et fiche en délai.** *(produit)* La copie en ligne
   inclut-elle une fiche fermée par s57, que l'espace ne sert plus ? **Recommandation** : suivre
   l'espace (`getMyAccessibleProfiles` ∩ titulaire, avec `isBeforeSale` en délai), par cohérence avec
   ADR 075. La copie complète d'une fiche fermée passe par le bureau, qui voit tout.
4. **Périmètre au-delà de la liste du critère 2.** *(produit)* Le critère cite coordonnées,
   factures, relevés, documents, questions, signalements. Le droit d'accès couvre aussi :
   - les campagnes reçues (destinataire, statut, objet et corps) ;
   - les groupes de destinataires ;
   - les traces de rôle (s14) ;
   - les ouvertures « à sa place » (s48) ;
   - l'état d'invitation (s42a) ;
   - les petites annonces (s35a).

   **Recommandation** : tout inclure, par le registre de portée du §3. Seul le fil s24 est retiré en
   ligne.
5. **Droit du bureau.** Quelle action, et avec quels rôles ? **Recommandation** : une nouvelle action
   `member.data.copy` (owner + board), groupe `members`, avec
   `requires: [MEMBER_PROFILE_MANAGE, MEMBER_NOTE_MANAGE]`, puisque la copie complète contient le
   fil s24. Côté membre, **aucune action dans la matrice** : un droit RGPD ne se désactive pas par
   réglage. La possession d'une fiche titulaire suffit, comme la lecture des annonces.
6. **Conservation et nombre de copies.** *(produit)* **Recommandation** :
   - même paramètre `export.archive_retention_days` que s38 (une seule valeur à expliquer) ;
   - une copie en préparation à la fois par demandeur et par canal ;
   - une nouvelle demande remplace l'archive précédente du même demandeur, mais la **trace** de
     chaque demande est conservée (une ligne par demande), puisque c'est la preuve du délai.
7. **Nature de l'email « copie prête ».** `board_notification` désigne les emails au bureau ; aucune
   nature ne vise un membre hors campagne. **Recommandation** : ajouter une nature `member_notification`,
   reportable et visible dans « Envois en attente », plutôt que détourner `board_notification`. Pour
   une copie du bureau, l'email part au demandeur du bureau.
8. **Portée de la copie du bureau.** *(produit)* Pour un membre qui porte plusieurs fiches (un compte
   titulaire de plusieurs terrains), la copie du bureau couvre-t-elle la fiche ouverte, ou toutes les
   fiches dont le même compte est titulaire ? **Recommandation** : par symétrie avec le critère 3,
   la fiche ouverte **plus** les fiches dont son compte titulaire est titulaire, la carte « Ce compte
   réunit aussi » l'annonçant avant le clic. Sans compte, la fiche seule.
9. **Données de compte d'un proche.** *(produit)* Un proche, titulaire de rien, qui demande sa copie
   reçoit-il les données de **son compte** (nom, email, invitation, ouvertures « à sa place ») ?
   **Recommandation** : oui, ses données de compte seulement, jamais une ligne de la fiche du parent,
   ni sa propre adresse supplémentaire sur cette fiche. Le README dit que les données d'une fiche
   s'obtiennent par son titulaire ou auprès du bureau.
10. **PDF des factures Pennylane.** Ils ne sont pas stockés localement (relus au clic, ADR 062 §6) et
    ne sont pas dans l'export s38. **Recommandation** : ne pas les télécharger pendant la génération
    (dépendance externe, lien expirant, échec partiel). Le CSV des factures et une phrase du README
    renvoient à « Mes factures » de l'espace.

## Arbitrages rendus (10/12/2026, orchestrateur)

- **Livraison** = premier téléchargement de l'archive (copie en ligne) ; pour la copie produite par le
  bureau, bouton « Marquer comme remise » avec sa date. La date « archive prête » est tracée aussi.
- **Date de demande au bureau** = saisie par le bureau (réception du courrier ou de la visite ; défaut
  aujourd'hui, jamais dans le futur) ; la date d'enregistrement est conservée à côté.
- **Fiche vendue** = comme l'espace membre : en période de grâce, copie en ligne limitée à ce qui précède
  la vente ; fiche close (plus d'accès à l'espace) → demande au bureau, qui produit la copie complète.
