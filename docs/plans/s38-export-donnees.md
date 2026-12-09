---
validated: yes
---

# Plan — Story s38-export-donnees

Branch: `feature/s38-export-donnees`, créée depuis `main` à jour (vérifier `origin/main..main` vide avant
de brancher). Ne pas embarquer `docs/logs/`. Le commit de story embarque la recherche
(`docs/research/s38-export-donnees.md`), le design (`docs/designs/s38-export-donnees.md` + `.html`), ce
plan et les ADR 084, 085 et 086. La migration peut faire l'objet d'un second commit (revert isolé) ; la
revue arrive au ship.

Sources : `docs/research/s38-export-donnees.md` (« Traps & constraints » et « Open questions »),
`docs/designs/s38-export-donnees.md` (+ `.html`, référence visuelle seulement ; planches A à F),
`docs/design-system.md` (§2.1, §3.2, §3.13), ADR 002/003 (RLS, tenant du domaine), ADR 004 (fichiers),
ADR 006/052 (planificateur), ADR 010/016 (paramètres), ADR 014 (plan identité), ADR 018/080 (registre
d'actions), ADR 045 (inventaire des clés de fichier), ADR 047 (lecteur CSV maison), ADR 053 (budget
d'envoi), ADR 074 (modèles sans fichier), **ADR 084** (nouveau : inventaire, registres d'exclusion,
formats), **ADR 085** (nouveau : archive ZIP en flux, lieu, téléchargement), **ADR 086** (nouveau : état,
tâche de fond à bail, purge).

Gabarits de code : `bureau/droits` (s37b) pour la page présidence et son refus ; `campagnes/actions.ts` +
`runImmediateCampaignPass` (s26) pour `after()` et le passage immédiat ; `sendInvoiceStatusAlertEmailService`
(s19) pour l'email au bureau sans session ; `api/member-documents/[id]` (s32) pour la route de
téléchargement ; `voirie_plan` (s34) pour une table à une ligne par association ;
`lockCampaignScheduleTxnDao` pour le verrou consultatif.

## Target story

**En tant que** présidente **je veux** exporter l'ensemble des données de mon association **afin de**
rester libre de mes données et de répondre à une demande de portabilité. Complexité annoncée : 4.

1. La présidente déclenche un export complet et récupère une archive ZIP : un CSV par type de donnée
   tabulaire, un JSON pour les contenus structurés, les fichiers d'origine des documents, un `README`
   décrivant chaque fichier et ses colonnes.
2. CSV en UTF-8 avec BOM, séparateur documenté dans le README, même nombre de colonnes que l'en-tête sur
   chaque ligne ; JSON valide au parsing.
3. Données membres : membres, coordonnées, parcelles et périodes de propriété, relevés, factures, notes
   internes **et** échanges (s24), état d'invitation et d'adoption, historique des attributions de rôle.
4. Contenus publiés du tronc commun : pages, actualités, fiches du bureau, analyses d'eau, bandeau,
   menu et pied de page. Modules activables **non énumérés** (critère 9).
5. Documents partagés, nominatifs, modèles de documents, avec leurs fichiers d'origine.
6. Communications : campagnes, statistiques, planification, relances, groupes.
7. Échanges entrants : signalements, messages de contact, questions au bureau.
8. Configuration : paramètres, matrice de permissions, logo et favicon.
9. Un module non livré ou désactivé ne fait pas échouer l'export ; mécanisme piloté par l'inventaire des
   tables scopées, pas par une liste écrite à la main.
10. Aucune donnée d'une autre association (test d'isolation sur l'archive produite).
11. Tâche de fond : réponse immédiate, lecture concurrente servie pendant la génération, présidente
    notifiée quand l'archive est prête.

## Décisions

### Arbitrages de l'utilisatrice (9 décembre 2026) — inscrits tels quels

- **A1 — Conservation** : durée en paramètre d'association (`organization_setting`, ADR 010), défaut
  **7 jours** ; purge automatique à échéance ; **une seule archive à la fois**, un nouvel export
  remplace la précédente.
- **A2 — Notification** : **email au demandeur seul** (nature `board_notification`, compte dans le
  budget quotidien, peut être reporté) **+ état visible à l'écran** ; le lien de l'email pointe vers
  l'écran d'export (session requise), **jamais vers le fichier**.
- **A3 — Modules désactivés** : leurs données sont **toujours exportées** — l'export suit l'inventaire
  des tables scopées sans regarder l'activation ; une table vide donne un CSV avec son seul en-tête.
- **A4 — CSV** : séparateur **point-virgule `;`**, UTF-8 avec BOM, documenté dans le README.

### Choix structurels (ADR 084, 085, 086)

- **D1 — Inventaire d'exécution = catalogue Postgres** (ADR 084 §1) : tables du schéma `public` à
  `relforcerowsecurity`, colonnes par `pg_attribute`, clé primaire par `pg_index`. « Scopée » = « sous
  RLS forcée », la définition du classement de `docs/architecture.md`. `content_block` y est (policy par
  jointure), `member` et `invitation` n'y sont pas. (Q1.)
- **D2 — Un CSV générique par table** `tables/<table>.csv` ; nom déduit par `exportFileNameOf(table)`,
  pur : s39 calcule les fichiers produits sans base. (Q2.)
- **D3 — Registre des tables exclues à motif** : `scheduled_job`, `rate_limit_event`,
  `email_send_budget`, `deferred_email`, `billing_sync_state`, `invoice_status_alert`, `data_export`.
  **Exportées** : `impersonation_event`, `user_submissions`, `campaign_part` (« état de planification »,
  critère 6), et toutes les autres. (Q13.)
- **D4 — Registre des colonnes exclues à motif** : `campaign_recipient.unsubscribe_token`,
  `member_profile_email.confirmation_token_hash`. Défaut fermé à l'exécution sur un nom de colonne
  évoquant un secret (`token|secret|hash|password`) non déclaré ; test sur les sources des modèles.
  (Piège 4.)
- **D5 — Sources du plan identité, explicites** (hors critère 9) : `comptes/comptes.csv` (comptes ayant
  une ligne `member` dans l'association ∪ comptes liés par `member_profile_account` : id, nom, email,
  rôle courant ou vide), `comptes/invitations.csv` (Better Auth, sans `id`), identité de `organization`
  dans le JSON (nom, slug, domaine, description, modules actifs, création, chemins du logo et du
  favicon dans l'archive ; ni `limit_overrides` ni `metadata` ni `logo`). Un compte membre de deux
  associations n'apporte que son rattachement à celle-ci. (Q14, piège 16.)
- **D6 — Un seul JSON** `contenus-structures.json` : identité, pages et blocs **ordonnés et imbriqués**
  (rang de `content_block`), menu ordonné (rang de `menu_item`), pied de page (`SITE_FOOTER_SETTING_KEY`),
  bandeau (`site-alert-types.ts`), paramètres **résolus** (`getAssociationSettingsService`), droits
  **effectifs** par rôle et par action (`isActionAllowedForTenant` sur `listActionOverridesDao`). Les CSV
  bruts de `organization_setting` et `action_permission_override` restent aussi. (Q3, Q15.)
- **D7 — Écrivain CSV maison** (miroir de l'ADR 047) : BOM, `;`, CRLF, guillemets doublés ; dates ISO
  8601 UTC, booléens `true`/`false`, vide = absent, `jsonb`/tableaux en JSON compact ; neutralisation
  des formules par apostrophe en tête (`=`, `@`, tabulation, CR ; `+`/`-` sauf nombre ou téléphone :
  `+33 6 12 34 56 78` intact). (Q4.)
- **D8 — README généré** `README.txt` (UTF-8 avec BOM) : conventions, chaque fichier (description dans
  `messages/fr.json` `DataExport.readme.tables.<table>`, repli générique à l'exécution) et chaque colonne
  (nom, type Postgres, obligatoire ou non), exclusions avec motifs, modèles de documents sans fichier
  (ADR 074, Q18), fichiers introuvables, archive non atomique (dates de début et de fin).
- **D9 — ZIP par `yazl`** (dépendance de production, ADR 085), adaptateur fonctionnel ; PDF et images
  stockés sans compression ; ZIP64 automatique. `fflate` en dépendance de développement pour relire
  l'archive en test. (Q5, Q17.)
- **D10 — `DATA_EXPORT_ROOT`** (nouvelle variable obligatoire, prod `/srv/asl-cms/shared/exports`),
  hors `LOCAL_STORAGE_ROOT` et `BACKUP_DIR` ; chemin **déduit** `{root}/{org}/{generationId}.zip`,
  jamais stocké ; écriture en `.zip.part` puis renommage. (Q6, pièges 6 et 7.)
- **D11 — Fichiers d'origine en flux** : fonction exportée de `local-storage.ts` ouvrant un `ReadStream`
  derrière la garde de `resolveInsideRoot` ; clés relevées pendant la lecture des tables par
  `FILE_KEY_COLUMNS` et `FILE_KEY_JSON_PATHS` + `fileKeysAtPath` (identité : colonnes
  `organization.identity_logo_key` / `identity_favicon_key`) ; rangés sous `fichiers/<clé sans le
  préfixe {org}/>`. Une clé qui ne commence pas par `{organizationId}/` est écartée et journalisée ; un
  fichier absent du disque est listé au README, l'export continue. (Piège 8.)
- **D12 — Table d'état `data_export`** (ADR 086 §1), une ligne par association, RLS forcée, exclue de
  l'export. (Q9.)
- **D13 — Tâches `data_export.build` et `data_export.purge`** au planificateur existant ; passage
  immédiat par `after()` ; **bail** de 2 min renouvelé toutes les 30 s (`heartbeat_at`) contre le verrou
  de 15 min ; chaque page de 500 lignes dans son propre `withTenant`. (Q10, pièges 5 et 9.)
- **D14 — Action `association.data.export`** (`ActionIdConst.DATA_EXPORT`, `defaultRoles: ['owner']`),
  `ACTION_MATRIX` `{group: 'association'}` après `ASSOCIATION_PERMISSIONS_MANAGE`, libellé
  `BureauPermissionsPage.actions.association_data_export.label` « Exporter les données de
  l'association ». Ouvrable au Bureau par la matrice ; le SuperAdmin passe. Garde `canExportAssociationData`
  sur le patron `canImportMemberContacts`. (Q16.)

## Choix tranchés au plan

1. **Un export à la fois** : pendant `requested`/`running`, le bouton est désactivé avec « Un export est
   déjà en préparation. » (maquette B) ; le service refuse aussi (résultat, pas erreur). (Design point 3.)
2. **Remplacement** : « Lancer un nouvel export » porte la phrase « L'archive actuelle sera supprimée au
   lancement. » ; pas d'`alert-dialog` (rien de perdu : les données sont en base). L'ancienne archive
   est effacée après la validation de la demande. (A1, design point 3.)
3. **État « Archive expirée »** : badge `outline` « Expirée », « L'archive du jj/mm/aaaa a été
   supprimée. » + « Lancer un export » ; dérivé à la lecture dès que `expires_at` est passé. (Design
   point 1.)
4. **Paire « Disponible jusqu'au »** affichée (A1). Phrase de l'état B : « nous vous enverrons un email
   quand l'archive sera prête » (A2) ; un report de l'email n'est pas affiché à l'écran : l'état « Prête »
   suffit.
5. **Pas de rafraîchissement automatique** de la carte d'état en V1 : l'email prévient ; un rechargement
   relit l'état. (Design « States ».)
6. **`skeleton`** pour la carte d'état derrière `<Suspense>` (maquette E), consigné comme manque comblé
   au design system. (Design manque 2.)
7. **Route `/bureau/export`**, entrée de barre « Export des données » après « Droits par rôle »
   (`BureauIdentityPage.nav.dataExport`), nom de fichier `export-donnees-AAAA-MM-JJ.zip` (jour de Paris
   de `ready_at`). (Design point 7.)
8. **Paramètre `export.archive_retention_days`** : type `number`, défaut `'7'`, `min: 1`, `max: 30`,
   entier, unité jours, nouvelle section `data_export` de la page « Réglages » (modifiable par le bureau
   sous `ASSOCIATION_SETTINGS_UPDATE`) ; l'échéance est figée sur la ligne à `ready_at`.
9. **Pas d'email en cas d'échec** : l'écran affiche l'état D. (A2 ne vise que l'archive prête.)
10. **Défense en profondeur sur l'isolation** : toute ligne lue qui porte `organization_id` différent
    de l'association exportée fait **échouer** l'export (jamais d'écriture de la ligne) ; même règle pour
    les sources du plan identité.
11. **Écran du Réglages** : la carte `data_export` réutilise le rendu générique des sections (aucun
    composant nouveau).

## Tasks (ordered)

1. [x] **Table d'état, paramètre et variable d'environnement.** `src/db/models/data-export-model.ts`
       (D12 : `pgEnum` `data_export_status`, colonnes de l'ADR 086 §1, `timestamp` avec fuseau,
       `byte_size` `bigint` en mode nombre) enregistré dans `src/db/models/db.ts` ; `pnpm db:generate`,
       puis `pnpm exec drizzle-kit generate --custom --name=data_export_rls` (ENABLE + FORCE + policy
       `tenant_isolation`, texte calqué sur `0095_voirie_rls.sql`) — jamais de SQL hors `--custom`,
       jamais d'édition du journal. Classement de `docs/architecture.md` : ligne `data_export`, décomptes
       « 65 tables » / « 46 tables » et phrase d'historique. Paramètre (choix 8) dans
       `association-settings-types.ts` (+ `AssociationSettingSection` `'data_export'`, libellés
       `AssociationSettings`, carte de section) et accesseur `getDataExportRetentionDays(settings)`.
       `DATA_EXPORT_ROOT` (D10) dans `src/env-schemas.ts`, `.env.test`, `env.example`,
       `.github/workflows/ci.yml` (`/tmp/asl-cms-exports`), `ops/env.production.example`.
       **Vérif** : `src/db/data-export-model.test.ts` (colonnes, PK, FK `CASCADE` et `SET NULL`,
       énuméré) ; `rls-inventory.test.ts` rouge tant que la table n'est ni forcée ni classée, vert
       ensuite ; `file-key-inventory.test.ts` vert **sans** changement (aucune colonne `_key`) ;
       tests du registre de paramètres (défaut 7, bornes 1 et 30, section) ;
       `ops/env-production-example.test.ts` (variable présente, hors `LOCAL_STORAGE_ROOT` et
       `BACKUP_DIR`).

2. [x] **Inventaire et registres d'exclusion.** `src/services/types/domain/data-export-types.ts`
       (statuts, kinds `DATA_EXPORT_BUILD_JOB_KIND` / `DATA_EXPORT_PURGE_JOB_KIND`, bail 2 min,
       battement 30 s, taille de page 500, DTO d'état) ; `src/services/rules/data-export-inventory-rules.ts`
       (`EXPORT_EXCLUDED_TABLES`, `EXPORT_EXCLUDED_COLUMNS`, `SENSITIVE_COLUMN_PATTERN`,
       `exportFileNameOf`, `planExportTables(catalogTables)` → tables exportées avec colonnes retenues
       + exclusions avec motifs). Lecteurs de sources (`tableNamesIn`, `forcedTablesIn`,
       `droppedTablesIn`, `stillForcedTablesIn`, `listedTablesIn`, `sliceSection`) **déplacés** de
       `src/db/rls-inventory.test.ts` vers `src/db/schema-inventory-sources.ts` (pur, hors du glob de
       drizzle-kit), le test d'origine les importe. Repository
       `src/db/repositories/data-export-source-repository.ts` (`getDb()` seulement) :
       `listForcedRlsTablesDao()` (catalogue : tables, colonnes ordonnées, types, nullabilité, clé
       primaire), `readTablePageDao({table, columns, primaryKey, after, limit})` (`sql.identifier`,
       pagination par clé primaire en comparaison de tuple), `listAssociationAccountsDao(organizationId)`
       et `listAssociationInvitationsDao(organizationId)` (plan identité, filtrés par
       `organization_id`). **Vérif** : règles (motif vide refusé, table exclue retirée, colonne exclue
       retirée, colonne au nom sensible non déclarée retirée, table sans clé primaire → erreur qui la
       nomme, `content_block` gardée) ; test sur les sources : chaque table exclue est une table forcée
       des migrations, chaque colonne exclue existe dans les modèles, **toute colonne au nom sensible
       d'une table forcée est déclarée**, **toute table forcée non exclue a sa description**
       `DataExport.readme.tables.<table>` ; SQL émis par les DAO (identifiants cités, `relforcerowsecurity`,
       schéma `public`, tuple de clé, `limit`, filtre `organization_id` des sources identité).

3. [x] **Formats : CSV, JSON, README.** `src/lib/data-export/csv-writer.ts` (D7 : `csvHeaderLine`,
       `csvRowLine`, `serializeCsvValue`, BOM en tête de flux), `src/lib/data-export/readme-builder.ts`
       (D8), `src/services/rules/data-export-structured-content-rules.ts` (D6 : pages + blocs triés,
       menu trié, droits effectifs par rôle, identité sans colonnes plateforme). Textes du README dans
       `messages/fr.json` (`DataExport.readme`). **Vérif** : chaque ligne a le nombre de colonnes de
       l'en-tête pour des valeurs à `;`, `"`, CR, LF, vide, `null`, `Date`, objet `jsonb`, tableau,
       nombre en chaîne ; BOM présent une seule fois ; relecture par `readCsv` de
       `src/lib/import/csv-reader.ts` (aller-retour, séparateur `;` détecté) ; neutralisation (`=1+1`, `@x`, `-2+3+cmd|x`
       neutralisés ; `+33 6 12 34 56 78`, `-12,5`, texte ordinaire intacts) ; `JSON.parse` du JSON ;
       blocs dans l'ordre des rangs ; droit `owner` toujours vrai, surcharge `board` appliquée ; README :
       séparateur `;` écrit, chaque fichier et chaque colonne listés, exclusions avec motifs, mention des
       modèles sans fichier, fichiers introuvables.

4. [x] **Archive et fichiers en flux.** `pnpm add yazl` (+ `pnpm add -D @types/yazl` si le paquet
       n'embarque pas ses types) et `pnpm add -D fflate@0.8.3` (ADR 085).
       `src/lib/data-export/zip-archive-writer.ts` (adaptateur fonctionnel : ouvrir sur un chemin
       `.part`, ajouter une entrée depuis un flux, une entrée à la fois, compression selon l'extension,
       fermer → renommer ; échec → effacer la partie) ; `src/lib/data-export/archive-storage.ts`
       (`dataExportArchivePathOf(organizationId, generationId)` sous `env.DATA_EXPORT_ROOT`, UUID
       validés, confinement ; ouverture en lecture avec taille ; effacement idempotent) ; fonction
       exportée de `src/lib/files/storage/local-storage.ts` qui ouvre un `ReadStream` sous
       `LOCAL_STORAGE_ROOT` après `resolveInsideRoot`. **Vérif** (projet `node`, répertoire temporaire) :
       aller-retour par `unzipSync` de `fflate` (noms, contenus, PDF en méthode 0 « stockée », CSV
       compressé) ; partie effacée et aucune archive finale si une source échoue ; chemin hors racine,
       identifiant non UUID, `..` refusés ; lecture en flux d'un fichier stocké, refus d'une clé forgée.

5. [x] **Moteur de génération.** `src/services/data-export-build-service.ts` (`import 'server-only'`),
       fonction `buildDataExportArchiveService({organizationId, generationId, onProgress})` découpée
       top-down : planifier (catalogue → `planExportTables`), écrire chaque table (pages de 500, **un
       `withTenant` par page**, contrôle `organization_id` du choix 10, relevé des clés de fichier D11,
       entrée CSV tirée à la demande), écrire les sources identité (D5), écrire le JSON (D6), écrire les
       fichiers (D11), écrire le README en dernier (D8), appeler `onProgress` entre les pages et les
       fichiers (battement du bail, au plus toutes les 30 s), rendre la taille. Aucun `withRlsBypass`,
       aucune lecture de `enabled_modules` pour choisir les tables (A3). **Vérif** (DAO, stockage et
       adaptateur ZIP mockés, ou ZIP réel en répertoire temporaire) : une table vide → CSV d'en-tête
       seul ; table d'un module désactivé exportée ; colonnes exclues absentes ; tables exclues absentes ;
       `withTenant` appelé une fois par page, jamais autour de toute la génération ; une ligne d'une autre
       association → échec ; clé d'une autre association écartée et absente de l'archive ; fichier
       manquant → listé au README ; logo et favicon présents ; clés des blocs `image`/`pdf`/`gallery`
       relevées ; `onProgress` appelé.

6. [x] **Action, demande et lecture de l'état.** D14 : `ActionIdConst.DATA_EXPORT`, `ACTION_REGISTRY`,
       `ACTION_MATRIX`, libellé ; `src/services/authorization/data-export-authorization.ts`
       (`canExportAssociationData`). Repository `src/db/repositories/data-export-repository.ts`
       (`getDb()`) : `lockDataExportTxnDao` (verrou consultatif), `getDataExportDao`,
       `requestDataExportTxnDao` (upsert de la ligne, nouvelle génération), `claimDataExportTxnDao`
       (mise à jour conditionnelle du bail, ADR 086 §3), `heartbeatDataExportTxnDao`,
       `markDataExportReadyTxnDao`, `markDataExportFailedTxnDao`, `markDataExportExpiredTxnDao`.
       Service `src/services/data-export-service.ts` + façade `facades/data-export-service-facade.ts`
       + intercepteur (`shouldLogDetails: () => false`) : `requestDataExportService(organizationId)`
       (`safeParse` → droit → un `withTenant` : verrou, refus `already_running`, nouvelle génération,
       `enqueueScheduledJobTxnDao` avec la génération pour clé et `payload` → effacement de l'ancienne
       archive après validation → rend `{status, run}`), `getDataExportStatusService(organizationId)`
       (DTO, expiration dérivée, nom du demandeur par `getUserByIdDao`),
       `openDataExportArchiveService(organizationId, generationId)` (session → `UnauthenticatedError`,
       droit → `AuthorizationError`, ligne prête, même génération, non expirée → `NotFoundError` sinon ;
       rend flux, taille, nom de fichier). **Vérif** par rôle (invité, membre, bureau refusé par
       défaut, bureau autorisé par surcharge, présidence, SuperAdmin) : demande en tâche enfilée dans la
       même transaction ; seconde demande pendant `requested`/`running` refusée sans écriture ; demande
       après `ready` → nouvelle génération + ancienne archive effacée après la transaction (échec
       d'effacement journalisé, demande réussie) ; état dérivé `expired` ; ouverture refusée pour une
       autre génération, une archive expirée ou pas prête ; `action-registry-types.test.ts` et
       `action-matrix-types.test.ts` (libellé obligatoire).

7. [x] **Tâches de fond et notification.** Gestionnaires `data_export.build` et `data_export.purge`
       exportés par `dataExportScheduledJobHandlers` (service), constantes de `kind` dans
       `scheduled-job-types.ts`, ajout à `scheduledJobHandlers` de
       `src/services/facades/scheduled-job-service-facade.ts` ; `runImmediateDataExportPass(organizationId)`
       (patron `runImmediateCampaignPass`, gestionnaires de l'export seuls). Build : génération périmée
       ou terminée → `completed` ; prise du bail échouée → `released` ; succès → `ready`, échéance =
       `ready_at` + paramètre, purge enfilée à l'échéance, email ; exception → partie effacée, `failed`,
       issue `failed`. Purge : même génération + échéance passée → effacement + `expired`, sinon rien.
       Email : `sendDataExportReadyEmailService` dans `src/services/email-service.ts` (patron
       `sendInvoiceStatusAlertEmailService` : `board_notification`, `recipientType: 'system'`,
       référence `{type: 'data_export', id: generationId}`), gabarit
       `src/lib/emails/data-export-ready-email.tsx`, textes `email.dataExport.ready`, destinataire = email
       du compte demandeur seul, lien `${associationOriginOf(domain)}/bureau/export`, **aucune URL
       `/api/data-export`**. Type de référence `'data_export'` ajouté à `EmailSendReferenceType`,
       `src/services/rules/email-budget-rules.ts`, `email-sending-overview.tsx` et ses libellés
       `messages/fr.json`. **Vérif** : gestionnaires (bail actif d'un autre → `released` sans écriture ;
       bail périmé → reprise ; `resumedAfterStaleLock` sans effet sur la règle ; échec → `failed` et
       partie effacée ; email en échec → archive quand même `ready`) ; purge (génération remplacée → rien ;
       échéance future → rien) ; facade du planificateur (le registre contient les deux `kind`) ; email
       (destinataire unique, nature, référence, lien vers l'écran, pas de lien vers le fichier) ;
       gabarit `*.real-i18n.test.tsx`.

8. [x] **Écran `/bureau/export`.** DAL `src/app/dal/data-export-dal.ts` (`canExportCurrentAssociationDataDal`,
       `getCurrentDataExportStatusDal` sans cache — donnée par utilisateur, derrière `<Suspense>`).
       Page `src/app/[locale]/(bureau)/bureau/export/page.tsx` (gabarit `bureau/droits` : refus s59
       `<BureauAccessDenied namespace="BureauActionDenied" />` sans le droit, fil d'Ariane « Association ›
       Export des données », `max-w-[1040px]`) et `actions.ts` (`requestDataExportAction` :
       `requireCurrentTenantDal`, `requireActionAuth`, façade, `after(result.run)` si demandé,
       `revalidatePath`, messages `getTranslations('BureauDataExportPage.errors')`, refus rendus comme
       résultats). Composants `src/components/features/data-export/` : carte « Votre export » (états A, B,
       C, D, expirée ; `badge` `secondary`/`outline`/`destructive`, `dl` de paires, `alert` succès et
       échec), bouton de lancement client (« Lancement… », désactivé, largeur conservée ; désactivé +
       phrase pendant la préparation ; phrase de remplacement, choix 2), carte « Ce que contient
       l'archive » statique (formulation générique des modules), squelette (E). Lien « Télécharger
       l'archive » vers `/api/data-export/<generationId>`. Entrée `NAV_GROUPS` après `/bureau/droits`
       (`labelKey: 'dataExport'`, `actionId: DATA_EXPORT`). Libellés `BureauDataExportPage`,
       `BureauIdentityPage.nav.dataExport`. **Vérif** : tests de page (A à F + expirée, aucune donnée
       d'état dans le refus, tailles en Mo, dates `jj/mm/aaaa à hh:mm`) ; tests d'action (succès →
       `after` appelé, déjà en préparation → message sans `after`, refus) ; `bureau-sidebar.test.tsx`
       mis à jour sciemment (entrée présente avec le droit, absente sans).

9. [x] **Route de téléchargement en flux.** `src/app/api/data-export/[id]/route.ts` (ADR 085 §6) : tenant
       par `getCurrentTenantDal()`, façade `openDataExportArchiveService`, corps
       `Readable.toWeb(stream)`, en-têtes `application/zip`, `Content-Length`, `Content-Disposition`
       attachment `export-donnees-AAAA-MM-JJ.zip`, `no-store`, `nosniff` (réutiliser `emptyResponse` de
       `letter-pdf-response.ts` pour les refus). **Vérif** : sans tenant 404, sans session 401, droit
       refusé / non UUID / autre génération / expirée / pas prête → 404, succès → flux non bufferisé
       (le corps est un `ReadableStream`) et en-têtes exacts.

10. [x] **e2e** `e2e/data-export.spec.ts` (CI seulement), aides de `e2e/support/` :
        - présidence TechCorp (`user-owner@gmail.com`, `localhost`) : lance l'export → la réponse
          revient et l'écran montre « En préparation » (critère 11), une page publique répond 200 pendant
          la génération ; attente de « Prête » par rechargements bornés ; email reçu par la seule
          présidence demandeuse (`newMessagesTo`), lien vers `/bureau/export`, aucun lien vers le
          fichier (A2) ;
        - téléchargement : ZIP lu par `unzipSync` ; `README.txt`, `contenus-structures.json` (parse),
          un CSV par table forcée non exclue (liste lue **dans le catalogue** de la base de test, pas
          écrite dans le test), BOM, `;`, colonnes constantes par ligne, présence des familles des
          critères 3 à 8 par leurs fichiers (`member_profile`, `parcel_ownership`, `water_reading`,
          `member_invoice`, `member_note`, `member_invitation_state`, `member_role_event`, `page`,
          `content_block`, `menu_item`, `news`, `board_member`, `water_analysis`, `shared_document`,
          `member_document`, `document_template`, `campaign`, `campaign_part`, `unpaid_reminder`,
          `recipient_group`, `incident_report`, `contact_message`, `member_question`,
          `organization_setting`, `action_permission_override`) — assertions du test, pas du code ;
          `voirie_item` présent ; logo du seed présent s'il existe ; aucune colonne `unsubscribe_token` ;
        - **isolation sur l'archive** (critère 10) : aucune entrée ne contient l'identifiant de Marketing
          Pro, ni le nom d'une de ses fiches (lus sous son tenant), ni un chemin `fichiers/` de son
          préfixe ; réciproquement, l'export de Marketing Pro (`127.0.0.1`, aucun module actif) réussit
          (critère 9), contient `voirie_item.csv` réduit à ses lignes ou à son en-tête (A3), et aucune
          donnée de TechCorp ;
        - accès croisé : la présidence de Marketing Pro reçoit 404 sur l'URL de l'archive de TechCorp ;
          un membre de TechCorp reçoit 404 ; sous le scope de Marketing Pro (`inTenant`), la ligne
          `data_export` de TechCorp est invisible et non modifiable ; sans scope, zéro ligne ;
        - purge : échéance et `run_after` avancés en base (`asMaintenance`), `runSchedulerProcess()` →
          état « Expirée », URL 404, fichier absent du disque.
        Nettoyage : lignes `data_export`, tâches, archives. Si `e2e/permissions.spec.ts` compte les
        actions du groupe « L'association », ajuster sciemment.

11. [x] **Documentation et contrôles.** `docs/architecture.md` (section export : inventaire, registres,
        tâche, répertoire, ADR 084 à 086) ; `docs/design-system.md` (trois manques du design : état d'une
        tâche de fond, `skeleton` sur une carte d'état, entrée « Export des données ») ;
        `docs/exploitation/README.md` (créer `shared/exports` au déploiement, variable
        `DATA_EXPORT_ROOT`, minuterie du planificateur requise pour la purge). `pnpm lint`,
        `pnpm exec tsc --noEmit`, `pnpm check:rules`, `pnpm test --run` verts (copie sur disque local si
        le montage 9p fait expirer des workers ; un timeout n'est jamais vert ; si `tsc` ne signale que
        `.next/`, supprimer `routes.d.ts` et relancer). Pas de `pnpm build` local ; e2e en CI.

## Files touched

- Modèle / migrations : `src/db/models/data-export-model.ts`, `src/db/models/db.ts`,
  `drizzle/migrations/0096_*.sql` (généré) + `0097_data_export_rls.sql` (`--custom`), journal et
  snapshot générés ; `src/db/data-export-model.test.ts`.
- Inventaire : `src/db/schema-inventory-sources.ts` (extrait), `src/db/rls-inventory.test.ts` (import).
- Persistance : `src/db/repositories/data-export-repository.ts`,
  `src/db/repositories/data-export-source-repository.ts` (+ tests).
- Bibliothèques : `src/lib/data-export/{csv-writer,readme-builder,zip-archive-writer,archive-storage}.ts`
  (+ tests), `src/lib/files/storage/local-storage.ts` (+ test), `src/lib/emails/data-export-ready-email.tsx`.
- Services : `data-export-service.ts`, `data-export-build-service.ts`,
  `facades/data-export-service-facade.ts`, `facades/interceptors/data-export-service-logger-interceptor.ts`,
  `facades/scheduled-job-service-facade.ts`, `authorization/data-export-authorization.ts`,
  `rules/data-export-inventory-rules.ts`, `rules/data-export-structured-content-rules.ts`,
  `rules/email-budget-rules.ts`, `email-service.ts`, `types/domain/data-export-types.ts`,
  `types/domain/scheduled-job-types.ts`, `types/domain/email-send-types.ts`,
  `types/domain/action-registry-types.ts`, `types/domain/action-matrix-types.ts`,
  `types/domain/association-settings-types.ts` (+ tests).
- Présentation : `src/app/dal/data-export-dal.ts`, `src/app/[locale]/(bureau)/bureau/export/{page,actions}.tsx`,
  `src/app/api/data-export/[id]/route.ts`, `src/components/features/data-export/*`,
  `src/components/features/association/bureau-sidebar.tsx`,
  `src/components/features/email-sending/email-sending-overview.tsx` (+ tests).
- Configuration : `package.json`, `pnpm-lock.yaml`, `src/env-schemas.ts`, `.env.test`, `env.example`,
  `.github/workflows/ci.yml`, `ops/env.production.example`, `ops/env-production-example.test.ts`.
- Données et docs : `messages/fr.json`, `docs/architecture.md`, `docs/design-system.md`,
  `docs/exploitation/README.md`, `docs/decisions/084-…md`, `085-…md`, `086-…md`, `e2e/data-export.spec.ts`.

Tests existants modifiés sciemment : `rls-inventory.test.ts` (import des lecteurs, décomptes),
`bureau-sidebar.test.tsx`, tests du registre d'actions et de la matrice, tests du registre de
paramètres, tests du budget d'envoi et de l'écran des envois (nouvelle référence),
`ops/env-production-example.test.ts`. Inchangés et verts : `file-key-inventory.test.ts`,
`e2e/backup-restore.spec.ts`, `scheduled-job-service.test.ts`, `canPerformAction`, `/api/files`.

## Test strategy

- **Unitaires (Vitest, toujours `pnpm test --run`)** : modèle et inventaire RLS ; registres d'exclusion
  contre les sources (tables forcées, colonnes sensibles, descriptions) ; SQL émis par les DAO du
  catalogue et des pages ; écrivain CSV (colonnes constantes, BOM, aller-retour par le lecteur de
  l'ADR 047, neutralisation) ; JSON et README ; adaptateur ZIP et stockage en répertoire temporaire,
  relus par `fflate` ; moteur avec DAO mockés (un `withTenant` par page, isolation défensive, module
  désactivé exporté) ; services par rôle ; gestionnaires (bail, reprise, échec, purge) ; email et
  gabarit ; page, action, barre latérale ; route (statuts, en-têtes, flux). Base mockée partout : la RLS
  n'est pas testable en unitaire.
- **e2e (Playwright, CI GitHub seulement)** : parcours complet, contenu de l'archive lu dans le ZIP,
  **isolation entre deux tenants sur l'archive produite**, accès croisé à la route et à la table,
  notification par l'outbox, purge par le vrai planificateur.

## Definition of Done

- Une PR, un commit de story (+ un commit de migration au besoin), branche `feature/s38-export-donnees` ;
  le commit embarque recherche, design, ce plan et les ADR 084, 085, 086.
- Les onze critères couverts par au moins un test ; le critère 10 par l'e2e sur l'archive ; le critère 9
  par le moteur (aucune liste de tables écrite dans le code d'export) et par l'export de Marketing Pro
  sans module.
- `data_export` sous RLS forcée, classée dans `docs/architecture.md` (65/46), exclue de l'export avec
  motif ; `getDb()` + `withTenant` partout ; aucun `withRlsBypass` nouveau, aucun usage de `asl_backup`.
- Rien en dur (ADR 010) : durée de conservation en paramètre (défaut 7) ; textes dans `messages/fr.json`.
- Aucune transaction tenue pendant la génération ; archive écrite en flux sous `DATA_EXPORT_ROOT`,
  servie en flux ; email au demandeur seul, sans lien vers le fichier.
- Nouvelle dépendance `yazl` justifiée (ADR 085) ; `fflate` en développement seulement.
- Aucune régression : planificateur, campagnes, budget d'envoi, barre latérale, sauvegarde/restauration.
- Revue passée (`Ship allowed: yes`), CI verte. Au déploiement : créer `shared/exports`, renseigner
  `DATA_EXPORT_ROOT`, installer la minuterie du planificateur (purge) — à reporter sur la liste
  « Mise en PROD ».

## Impact sur les stories suivantes

- **s39** : le harnais compare `stillForcedTablesIn` (désormais dans `src/db/schema-inventory-sources.ts`)
  à `planExportTables` + `EXPORT_EXCLUDED_TABLES`, sans base ni export ; le motif obligatoire est déjà
  vérifié par s38 ; le rapport nomme les tables fautives. s39 peut aussi asserter la table de contrôle.
- **s40** : réutilise `csv-writer`, `readme-builder`, `zip-archive-writer`, `archive-storage` et la route
  en flux, avec un filtre par membre (pas un second moteur) ; sa table de traçabilité est exportée par
  défaut (catalogue) ou déclarée exclue avec motif ; elle doit ajouter sa description au README.
- **Toute story qui ajoute une table scopée** : la table entre seule dans l'archive ; la story ajoute sa
  description `DataExport.readme.tables.<table>` (test rouge sinon), déclare ses colonnes secrètes
  (test rouge sinon) et ses colonnes de fichier dans `FILE_KEY_COLUMNS` (règle existante), ce qui les
  fait entrer dans l'archive. À noter dans son plan.

## Taille

Onze tâches pour une complexité 4 : à la limite haute. Pas de scission recommandée — chaque tâche est
vérifiable seule et le moteur (2 à 5) n'a de valeur livrable qu'avec l'écran et la tâche de fond (6 à
9). Scission possible si la revue du plan l'exige : **s38a** « moteur et archive » (tâches 1 à 5 + une
commande d'exploitation qui produit l'archive pour une association) et **s38b** « export en
libre-service » (tâches 6 à 10), au prix d'une s38a sans surface pour la présidente.

## Correctifs de revue — tour 1 (arbitrage du 2026-12-09)

La revue du tour 1 (`docs/reviews/s38-export-donnees.md`) autorise la livraison avec un constat
majeur. Arbitrage de l'utilisatrice : **corriger avant de livrer**. Les mineurs 2 à 6 restent dans
le rapport pour le tour final des mineurs ; ils ne sont pas traités ici.

12. [x] Constat majeur 1 — dates des CSV `tables/*.csv` en ISO 8601 UTC (ADR 084 §7, D7, README).
    `getDb().execute(sql…)` rend `timestamptz`, `timestamp` et `date` en texte brut Postgres
    (`2026-12-09 09:40:44.286151+00`). Normaliser selon le type de colonne lu au catalogue :
    `timestamp with time zone` → `YYYY-MM-DDTHH:MM:SS.ffffffZ` en UTC, quel que soit le `TimeZone`
    de la session ; `timestamp without time zone` et `date` → format ISO documenté au README (sans
    décalage inventé). Le format doit être identique entre `tables/*.csv` et `comptes/*.csv`.
    Tests d'abord : un test qui fixe la normalisation (SQL émis par le DAO ou moteur alimenté avec
    des valeurs au format texte de Postgres), un test de l'écrivain CSV avec des chaînes, une
    assertion e2e sur une colonne `created_at` d'un CSV de table. Corriger le commentaire erroné de
    `selectedColumnOf`.
