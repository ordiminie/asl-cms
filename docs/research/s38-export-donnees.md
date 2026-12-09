# Research — Story s38-export-donnees

> Recherche du 9 décembre 2026, sur `main` à `ac30a3c5` (après s34, s35a, s35b, s59). Le découpage a passé
> `/ks-stories-review` (`docs/reviews/stories.md` : `Stories ready: yes`). Tout ce qui est nommé ci-dessous
> (fichier, fonction, signature, constante) a été ouvert dans le code ; ce qui n'a pas pu l'être est dans
> « Open questions ».

## Target story

**s38-export-donnees — Exporter les données de l'association** (complexité 4, docs/stories.md l. 3045).

**En tant que** présidente **je veux** exporter l'ensemble des données de mon association **afin de** rester
libre de mes données et de répondre à une demande de portabilité.

Critères :

1. La présidente déclenche un export complet et récupère une archive ZIP : un CSV par type de donnée
   tabulaire (membres, parcelles, relevés, factures, campagnes, signalements), un JSON pour les contenus
   structurés, les fichiers d'origine des documents, un `README` décrivant chaque fichier et ses colonnes.
2. CSV en UTF-8 avec BOM, séparateur documenté dans le README, même nombre de colonnes que l'en-tête sur
   chaque ligne ; JSON valide au parsing.
3. **Données membres** : membres, coordonnées, parcelles et périodes de propriété, relevés d'eau, factures,
   notes internes et échanges, état d'invitation et d'adoption, historique des attributions de rôle.
4. **Contenus publiés du tronc commun** : pages, actualités, fiches du bureau, analyses d'eau, bandeau
   d'alerte, entrées de menu et pied de page. Les modules activables (vote, voirie, annonces) **ne sont pas
   énumérés** : ils entrent par le mécanisme du critère 9.
5. **Documents** : partagés, nominatifs, modèles de documents, avec leurs fichiers d'origine.
6. **Communications** : campagnes, statistiques d'ouverture/clic, état de planification, historique des
   relances, groupes de destinataires.
7. **Échanges entrants** : signalements, messages de contact, questions au bureau.
8. **Configuration** : paramètres du tenant, matrice de permissions, logo et favicon (s01b).
9. Un module non livré ou désactivé ne fait pas échouer l'export ; le mécanisme est **piloté par
   l'inventaire des tables scopées**, pas par une liste écrite à la main.
10. Aucune donnée d'une autre association (test d'isolation sur l'archive produite).
11. Tâche de fond : la requête répond tout de suite, une lecture concurrente du site répond pendant la
    génération, la présidente est notifiée quand l'archive est prête.

Notes agentiques qui engagent le plan : l'action « déclencher un export » se **déclare au registre** (s37,
extensible) ; écrire en flux vers le disque, pas en mémoire (VPS 4 Go, documents nominatifs de 400
propriétaires) ; un échec du test d'isolation ici est un défaut de la story fautive, pas de l'export ;
chaque story suivante ajoute sa donnée à l'export (à noter dans son plan) ; s40 réutilisera « formats,
écriture en flux, README » — ce n'est pas un second moteur.

**s39 (juste après)** porte le garde-fou : un test compare l'inventaire des tables scopées par
`organization_id` aux fichiers produits par l'export, avec un **registre des exclusions à motif
obligatoire**. s38 doit donc produire un moteur dont la liste des fichiers produits est **calculable sans
lancer d'export** (ou testable sans base), et poser le registre des exclusions que s39 vérifiera. La
limite connue de s39 : les fichiers sur disque (logo, favicon, documents) y échappent — leur présence dans
l'archive est **portée par les critères de s38**.

Mentions transverses de s38 dans docs/stories.md, à respecter :

- l. 906 (s08b) : rien à exporter pour le limiteur (empreintes hachées, purgées sous 24 h).
- l. 1643 (s14) : la trace des changements de rôle entre dans l'export.
- l. 2097-2100 (s24) : les notes internes **et** les échanges entrent dans l'export d'association (pas de
  filtrage ici ; le filtrage est l'affaire de s40). « Le noter dans le plan de s38. »
- l. 2238 (s26) : s38 réutilise le planificateur `scheduled_job`, sans en créer un second.
- l. 2969 (s37) : la matrice permet à s38 d'ajouter « déclencher l'export » après coup.
- l. 3344 (s42a) et 3416 (s42b) : le lien d'invitation (secret à usage unique) **n'est ni stocké ni
  exporté**.
- l. 3849 (s48) : `impersonation_event` est exportée ou déclarée exclue avec motif.
- l. 4228, 4304, 4345, 4484 (s53-s56) : colonnes et tables ajoutées « à déclarer à l'export de s38 ».

## Current state of the code

Aucun code d'export n'existe : ni service, ni route, ni écriture CSV, ni bibliothèque ZIP (vérifié :
aucune occurrence de `text/csv` en écriture, de `﻿`, de `toCsv` ; `package.json` ne déclare ni
`archiver`, ni `jszip`, ni `yazl`, ni `papaparse`, ni `csv-stringify`). Tout le reste est à réutiliser.

### 1. Inventaire des tables — ce qui existe déjà

- **`src/db/rls-inventory.test.ts`** : garde d'inventaire RLS. Lit les `pgTable('…')` de
  `src/db/models/*.ts` (regex `tableNamesIn`) et les `ALTER TABLE "x" FORCE ROW LEVEL SECURITY` des
  migrations (`forcedTablesIn`, `stillForcedTablesIn` qui retire les `DROP TABLE`), et compare au
  classement de `docs/architecture.md` (section `### Classement RLS des 64 tables du schéma`, bloc
  `**Scopée par une policy RLS forcée** — 45 tables`). Fonctions exportées : `tableNamesIn`,
  `forcedTablesIn`, `droppedTablesIn`, `stillForcedTablesIn`, `listedTablesIn`, `sliceSection`. **C'est
  l'inventaire existant des tables scopées** — en test, depuis les sources, pas au runtime.
- **`src/lib/files/file-key-inventory.ts`** + **`src/db/file-key-inventory.test.ts`** (s12c, ADR 045) :
  inventaire unique des clés de fichier. `FILE_KEY_COLUMNS` (10 colonnes : `organization.identity_logo_key`,
  `organization.identity_favicon_key`, `page.share_image_key`, `news.image_key`, `board_member.photo_key`,
  `water_analysis.poster_key`, `water_analysis.report_key`, `shared_document.file_key`,
  `member_document.file_key`, `voirie_plan.image_key`), `NOT_FILE_KEY_COLUMNS`
  (`scheduled_job.idempotency_key`), `FILE_KEY_JSON_PATHS` (blocs `content_block.data` de type `image`,
  `pdf` → `fileKey`, `gallery` → `images[].fileKey`), `fileKeysAtPath(data, path)`. Convention : colonne
  `…_key` en base, propriété `…Key` en JSON de bloc ; le test échoue sur toute colonne/propriété non
  déclarée. **C'est la source unique pour énumérer les fichiers d'une association** (critères 5 et 8).
- **Runtime** : aucun registre de tables au runtime. Trois sources possibles, vérifiées :
  - le schéma Drizzle de `src/db/models/db.ts` (objet `schema` passé à `drizzle(pool, {schema})`) +
    `getTableConfig` de `drizzle-orm/pg-core` (déjà utilisé dans `src/db/campaign-model.test.ts`,
    `src/db/billing-sync-state-model.test.ts`) ; ⚠️ `rate-limit-model.ts` **n'est pas importé** dans
    `db.ts` (seul modèle absent) et `db.ts` **lève** en test (`Database connections are not allowed
    during tests.`) — un test ne peut pas l'importer ;
  - les policies : elles ne vivent **que** dans les migrations SQL custom (`drizzle/migrations/00xx_*_rls.sql`,
    ex. `0095_voirie_rls.sql`, `CREATE POLICY "tenant_isolation"`), aucun `pgPolicy`/`enableRLS` dans les
    modèles — Drizzle ne sait pas quelles tables sont sous RLS ;
  - le catalogue Postgres (`pg_class.relforcerowsecurity`) : non utilisé aujourd'hui, lisible par le rôle
    applicatif ; c'est la seule source qui coïncide exactement avec « scopée » au sens du classement.

### 2. Les 45 tables scopées, rattachées aux familles du critère

Source : `docs/architecture.md` l. 473-565 (classement tenu par `rls-inventory.test.ts`).

| Famille (critère)                          | Tables scopées (RLS forcée)                                                                                                                                                         | Hors table / remarques                                                                                                                                                                                         |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Membres, coordonnées (3)                   | `member_profile` (dont `pennylane_import_snapshot` jsonb, ADR 077), `member_profile_email` (ADR 056/076), `member_profile_account` (lien fiche ↔ compte, ADR 054)                  | Le **compte** (`user.email`, `user.name`) vit dans `user`, plan identité, sans `organization_id`                                                                                                                |
| Parcelles, propriété (3)                   | `parcel`, `parcel_ownership` (période `[starts_on, ends_on)`, ADR 029)                                                                                                             | —                                                                                                                                                                                                              |
| Relevés (3)                                | `water_reading` (ADR 079)                                                                                                                                                           | —                                                                                                                                                                                                              |
| Factures (3)                               | `member_invoice` (ADR 059) ; techniques : `invoice_status_alert`, `billing_sync_state`                                                                                              | Miroir lecture seule de Pennylane (ADR 011/062)                                                                                                                                                                |
| Notes et échanges (3)                      | `member_note` (fil unique `kind` note/exchange, ADR 050)                                                                                                                            | Sensible RGPD (s24)                                                                                                                                                                                            |
| Invitation et adoption (3)                 | `member_invitation_state` (`last_invited_at`, `first_signed_in_at`, ADR 071)                                                                                                       | `invitation` (Better Auth) porte `organization_id` mais est **plan identité, exemptée** (ADR 014)                                                                                                              |
| Rôles (3, 8)                               | `member_role_event` (ADR 039), `impersonation_event` (ADR 041, s48)                                                                                                                 | Le **rôle courant** vit dans `member` (Better Auth, plan identité, exemptée, porte `organization_id`)                                                                                                          |
| Pages, blocs, menu (4)                     | `page`, `content_block` (**sans `organization_id`**, policy par jointure sur `page`), `menu_item`                                                                                  | Pied de page = ligne `site.footer_content` de `organization_setting` (`SITE_FOOTER_SETTING_KEY`)                                                                                                               |
| Actualités, bureau, analyses (4)           | `news`, `board_member`, `water_analysis`                                                                                                                                            | —                                                                                                                                                                                                              |
| Bandeau (4)                                | —                                                                                                                                                                                   | Lignes `site.alert_message` / `site.alert_active` de `organization_setting` (`site-alert-types.ts`)                                                                                                            |
| Documents (5)                              | `shared_document`, `member_document`, `document_template`                                                                                                                           | `document_template` est **plate, sans fichier** (nom, objet, corps Markdown) : pas de « fichier d'origine » pour un modèle                                                                                     |
| Campagnes, stats, planif. (6)              | `campaign` (stats `stats_unique_opens/clicks/read_at`, ADR 068), `campaign_recipient`, `campaign_recipient_profile`, `campaign_letter_profile`, `campaign_part`                    | `campaign_recipient.unsubscribe_token` est un **secret** (ADR 051)                                                                                                                                             |
| Relances (6)                               | `unpaid_reminder` (ADR 070)                                                                                                                                                         | —                                                                                                                                                                                                              |
| Groupes (6)                                | `recipient_group`, `recipient_group_member` (ADR 060)                                                                                                                               | —                                                                                                                                                                                                              |
| Échanges entrants (7)                      | `incident_report`, `incident_report_event`, `contact_message`, `member_question` ; `user_submissions` (héritée, écran `/admin/submissions`)                                       | —                                                                                                                                                                                                              |
| Configuration (8)                          | `organization_setting` (absence de ligne = défaut du registre), `action_permission_override` (ADR 080), `association_category` (catégories de tous les domaines)                   | `organization` (le tenant, exempté) porte nom, domaine, `enabled_modules`, clés logo/favicon                                                                                                                   |
| Modules activables (9)                     | `classified_ad` (annonces, s35a/b), `voirie_item`, `voirie_plan` (voirie, s34) ; catégories `association_category` des domaines `classified_ad` et `voirie_status`                 | **vote** : aucune table, aucune route ; `ORGANIZATION_PUBLIC_PATHS_BY_MODULE.vote = []`                                                                                                                         |
| Technique (candidats au registre d'exclusion) | `scheduled_job`, `rate_limit_event` (s08b : « rien à exporter »), `email_send_budget`, `deferred_email` (emails déjà rendus), `billing_sync_state`, `invoice_status_alert`       | Motif obligatoire (s39) ; certaines sont des données d'association discutables (`deferred_email`)                                                                                                             |

Tables **non scopées qui portent des données d'association** : `member` et `invitation` (plan identité,
avec `organization_id`), `organization` (le tenant), `user` (comptes, rattachés par
`member_profile_account` / `member`). `notifications` est rattachée à `user_id` seulement. `subscription`
(Stripe plateforme) est hors produit pour l'association.

### 3. Planificateur (ADR 006, ADR 052, s26)

- Modèle `src/db/models/scheduled-job-model.ts` : `scheduled_job` (`organization_id`, `kind`,
  `idempotency_key`, `run_after`, `payload` jsonb `Record<string,string>` **d'identifiants seulement**,
  `attempts`, `locked_at`, `completed_at`, `failed_at`), unique `(organization_id, kind, idempotency_key)`.
- Repository `src/db/repositories/scheduled-job-repository.ts` :
  `enqueueScheduledJobTxnDao(input: {organizationId, kind, idempotencyKey, runAfter, payload})` →
  `{id} | undefined` (clé connue = rien créé), `claimDueJobsTxnDao`, `completeJobTxnDao`,
  `rescheduleJobTxnDao`, `failJobTxnDao`, `releaseJobTxnDao`, `deferJobTxnDao`.
- Service `src/services/scheduled-job-service.ts` : `runDueScheduledJobsService({handlers, now,
  organizationId?})` — un `withTenant` par association pour la prise, chaque tâche exécutée **hors
  verrou et hors transaction**, issue écrite dans un second `withTenant`. Un gestionnaire qui lève garde
  son verrou → reprenable à péremption.
- Types `src/services/types/domain/scheduled-job-types.ts` : `ScheduledJob` (`resumedAfterStaleLock`),
  `ScheduledJobOutcome` (`completed | retry{runAfter} | failed | released | deferred{runAfter}`),
  `ScheduledJobHandler = (job, now) => Promise<ScheduledJobOutcome>`, constantes de `kind`
  (`campaign.deliver_part`, `email.deliver_deferred`, `billing.sync_pennylane`,
  `billing.unpaid_reminders`), `SCHEDULED_JOB_LOCK_STALE_MS = 15 min`, `SCHEDULED_JOBS_BATCH_SIZE = 20`.
- **Enregistrer un nouveau type** : déclarer la constante de `kind` dans `scheduled-job-types.ts`, exporter
  `xxxScheduledJobHandlers: ScheduledJobHandlers` depuis le service qui le porte (ex.
  `campaignScheduledJobHandlers` l. 1596 de `campaign-service.ts`, `emailScheduledJobHandlers`,
  `pennylaneSyncScheduledJobHandlers`, `unpaidReminderScheduledJobHandlers`), puis l'étaler dans
  `scheduledJobHandlers` de `src/services/facades/scheduled-job-service-facade.ts`.
- **Déclenchement** : `src/db/scripts/run-scheduled-jobs.ts` (`allowServerOnly()`, `initDotEnv()`, import
  dynamique de la façade, code de sortie `scheduledJobsExitCode`), lancé par
  `ops/systemd/asl-cms-planificateur.service` (`Type=oneshot`, `ProtectSystem=strict`,
  `ReadWritePaths=/srv/asl-cms/shared`, `PrivateTmp=true`) toutes les cinq minutes
  (`asl-cms-planificateur.timer`, `OnCalendar=*:0/5`, `Persistent=true`). ⚠️ La mémoire projet signale
  que cette minuterie **n'est pas encore installée sur le VPS** (à faire au prochain déploiement).
- **Passage immédiat** : `runImmediateCampaignPass(organizationId)` (`campaign-service.ts` l. 1044) appelle
  `runDueScheduledJobsService({handlers: campaignScheduledJobHandlers, now, organizationId})` ; l'action
  `sendCampaignAction` (`src/app/[locale]/(bureau)/bureau/campagnes/actions.ts` l. 178) le pose dans
  `after(result.deliver)`. Même patron dans `bureau/invitations/actions.ts`.
- Exemples de gestionnaires : `deliverCampaignPartService` (s26), `deliverDeferredEmailService` (s52), la
  synchronisation Pennylane (s20, se reprogramme d'heure en heure), les relances (s29, jour suivant).
- Tests : `src/services/__tests__/scheduled-job-service.test.ts`, `scheduled-job-facade.test.ts`,
  `src/db/scripts/run-scheduled-jobs.test.ts`, e2e `e2e/support/scheduler.ts`
  (`runSchedulerProcess()` lance le vrai script via `pnpm tsx`, timeout 90 s).

### 4. Fichiers sur disque (ADR 004, ADR 015, ADR 069, ADR 073)

- Factory `src/lib/files/storage/storage-factory.ts` : `createStorage(type: 's3' | 'local', config:
  StorageConfig): StorageOperations` ; `local` → `createLocalStorage(config, env.LOCAL_STORAGE_ROOT)`.
- Contrat `src/lib/files/storage/types.ts` : `upload(file: File, path)`, `download(path): Promise<Blob>`,
  `delete(path)`, `list(path): Promise<StoredFile[]>`. **Aucune lecture en flux** : `download` fait un
  `readFile` complet (`local-storage.ts`). `upload` écrit en flux vers un `.tmp` puis `rename` (écriture
  atomique), mais prend un `File` web.
- `resolveInsideRoot(baseDir, key)` (non exporté, `local-storage.ts`) refuse `..`, chemins absolus, octet
  nul, et toute résolution hors racine.
- Arborescence (tenant d'abord) : `{org}/identity/{logo|favicon}-{uuid}.{png|webp|ico}`
  (`buildAssociationIdentityKey`), `{org}/{portée}/{ownerId}/{slot}-{uuid}.{ext}` (`buildContentFileKey`,
  pages/actualités/bureau/analyses), `{org}/shared-documents/{docId}/file-{uuid}.pdf`
  (`buildSharedDocumentFileKey`), `{org}/member-documents/{profileId}/{docId}-{uuid}.pdf`
  (`buildMemberDocumentFileKey`, dossier `memberDocumentFolderOf`). Toutes les instances `local` des
  services (`getContentFileStorage` basePath `''`, `getIdentityStorage` basePath `''`,
  `getMemberDocumentStorage` basePath = dossier de la fiche) résolvent sous `LOCAL_STORAGE_ROOT` ; les
  fichiers d'une association sont donc tous sous `LOCAL_STORAGE_ROOT/{organizationId}/`.
- Production : `LOCAL_STORAGE_ROOT=/srv/asl-cms/shared/storage`, `BACKUP_DIR=/srv/asl-cms/shared/backups`
  (`ops/env.production.example` l. 53-61). La sauvegarde (`scripts/ops/backup.ts`) archive **tout**
  `LOCAL_STORAGE_ROOT` dans `files.tar.gz`.
- **Téléchargement authentifié** : routes `src/app/api/member-documents/[id]/route.ts`,
  `src/app/api/documents/[id]/route.ts`, `src/app/api/campaigns/[id]/courrier/route.ts`,
  `src/app/api/document-templates/[id]/document/route.ts`. Patron : tenant par `getCurrentTenantDal()`,
  identifiant (jamais un chemin) relu en base par une façade qui contrôle session et action, 401 sans
  session / 404 pour tout le reste, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, nom de
  fichier sans donnée nominative (`src/app/api/campaigns/letter-pdf-response.ts` : `emptyResponse`,
  `pdfAttachment`, `refusalResponseOf`). ⚠️ Toutes **bufferisent** le fichier (`arrayBuffer()` /
  `Uint8Array`) : aucune route ne streame aujourd'hui. `src/proxy.ts` ne garde pas `/api`.

### 5. ZIP et CSV

- **ZIP** : aucune dépendance directe. `fflate@0.8.3` n'est présent que **transitivement** (dépendance de
  `pdfkit` et de `fontkit`/`png-js`/`unicode-trie` dans `pnpm-lock.yaml`) : pnpm ne le rend pas importable
  depuis `src/` sans l'ajouter à `package.json`. Le seul archivage existant est `tar --gzip` lancé par
  `spawn` dans `scripts/ops/backup.ts` (script d'exploitation, pas dans l'application).
- **CSV** : seul un **lecteur** existe, `src/lib/import/csv-reader.ts` (ADR 047 : maison, sans dépendance,
  BOM ignoré, séparateur détecté `;` `,` tabulation, guillemets doublés, CRLF/LF). Aucun écrivain CSV.
  Les fichiers réels de l'association ont été vus en `;` + UTF-8 et `,` + Windows-1252 (ADR 047).

### 6. Notifications

- Table `notifications` (`src/db/models/notification-model.ts`) : `user_id`, `type`, `title`, `message`,
  `metadata`, `read` — **sans `organization_id`**, exemptée (docs/architecture.md : « Une notification
  d'association demandera `organization_id`, donc une policy »). Service `createTypedNotificationService`
  / `createNotificationService` (`src/services/notification-service.ts`), appelés seulement par
  `src/lib/better-auth/auth.ts` et `components/features/user/action.ts`. **Aucun écran ne les affiche**
  (aucune DAL ni composant de liste de notifications).
- Email : point d'envoi unique `sendEmailService(payload, context: EmailSendContext, options?)`
  (`src/services/email-service.ts` l. 474). Contexte tenant obligatoire `{scope: 'tenant', organizationId,
  nature, reference?}` ; natures `TENANT_EMAIL_NATURES` (`login`, `campaign`, `board_notification`,
  `member_email_confirmation`, `invitation`) dans `src/services/types/domain/email-send-types.ts`. Une
  `board_notification` **décompte le budget quotidien** (`email_send_budget`, ADR 053) et **peut être
  reportée au lendemain** (`deferred_email` + tâche `email.deliver_deferred`).
- Modèles de notification au bureau depuis un traitement sans session : `sendInvoiceStatusAlertEmailService`
  (l. 1959, appelé par la synchro Pennylane), `sendWaterReadingsReportEmailService` (l. 2036, un envoi par
  adresse, `recipientType: 'system'`). Gabarits React Email dans `src/lib/emails/` (ex.
  `invoice-status-alert-email.tsx`), textes dans `messages/fr.json` lus par `getTranslations({locale,
  namespace})`, tests `*.real-i18n.test.tsx`.
- Destinataires : `getOrganizationOwnersDao(organizationId)` → `{userId, name}[]` (rôle `owner`, hors
  SuperAdmin) et `getOrganizationBoardEmailsDao(organizationId)` → `string[]` (owner + board), dans
  `src/db/repositories/organization-repository.ts` l. 589 et 609.

### 7. Registre d'actions et matrice (ADR 018, ADR 080, s37a/s37b)

- `src/services/types/domain/action-registry-types.ts` : `ActionIdConst` (objet `as const`) et
  `ACTION_REGISTRY: {id, defaultRoles}[]`. Précédent d'action réservée à la présidence :
  `MEMBER_CONTACT_IMPORT` (`'member.contact.import'`, `defaultRoles: ['owner']`, s56) et
  `ASSOCIATION_PERMISSIONS_MANAGE` (`['owner']`).
- `src/services/types/domain/action-matrix-types.ts` : `ACTION_MATRIX: Readonly<Record<ActionId,
  ActionMatrixEntry>>` **typé exhaustivement** — une action sans entrée ne compile pas. Groupes
  `ACTION_GROUPS` (`site`, `members`, `documents`, `campaigns`, `association`, `memberSpace`) ; champ
  facultatif `module` et `requires`. Libellé : `actionLabelKeyOf(id)` → clé
  `BureauPermissionsPage.actions.<id_avec_soulignés>.label` dans `messages/fr.json`.
- Vérification côté service : `canPerformAction(user, organizationId, actionId): boolean`
  (`src/services/authorization/action-registry-authorization.ts`) — SuperAdmin toujours vrai ;
  surcharge du tenant portée par la session (`user.actionOverrides`). Patron d'un `canXxx` dédié :
  `src/services/authorization/member-contact-import-authorization.ts` (`canImportMemberContacts`).
  `OverridableRole = 'board' | 'member'` : la présidence ne se surcharge jamais.

### 8. Modules activables (ADR 010, ADR 081, ADR 083)

- `isModuleEnabled(enabledModules, moduleKey)` (`src/lib/helper/tenant-helper.ts`) : clé connue **et**
  présente. Clés : `organizationModuleValues` (enum Postgres, `organization-model.ts`) = `vote`,
  `voirie`, `annonces`. `organization.enabled_modules`.
- Côté présentation : `TenantDTO.enabledModules` (`src/app/dal/tenant-dal.ts`),
  `requireEnabledModuleDal(moduleKey)`. Côté traitement sans requête : relire l'organisation
  (`getOrganizationByIdDao`) — pas de DAL.
- Rattachement action → module dans `ACTION_MATRIX` (`module: 'voirie' | 'annonces'`) et règle pure
  `isActionInEnabledModule` (`src/services/rules/action-permission-rules.ts`). **Il n'existe aucun
  rattachement table → module** dans le code.

### 9. Scope de tenant (ADR 002)

`src/db/tenant-scope.ts` :

- `getDb(): ScopedDb` — transaction du scope courant, sinon le client du pool.
- `withTenant<T>(organizationId: string, callback: () => Promise<T>): Promise<T>` — refuse un id non
  UUID ; ouvre **une transaction** et `set_config('app.organization_id', id, true)` ; un scope imbriqué
  réutilise la transaction et restaure le réglage en `finally`.
- `withRlsBypass<T>(callback)` — porte dérobée SuperAdmin, **interdite ici** (point d'arrêt de revue).
- Un job s'exécute dans un tenant en enveloppant chaque accès DAO dans `withTenant(job.organizationId,
  …)`, comme `runOrganizationJobs`. Le rôle `asl_backup` (BYPASSRLS) est réservé à `pnpm ops:backup`
  (ADR 045) : l'export ne peut pas s'en servir.
- Pool : `DATABASE_POOL_MAX` défaut **1** (`src/env-schemas.ts` l. 55), **10** en production
  (`ops/env.production.example` l. 17) ; `docs/database-pool.md`.

### 10. UI — espace bureau

- Layout `src/app/[locale]/(bureau)/layout.tsx` : `BureauShell` derrière `<Suspense>`, accès par rôle
  (`canAccessCurrentBureauDal`), entrées de barre latérale filtrées par `getCurrentBureauRightsDal()` →
  `listAllowedActionsService(tenant.id, tenant.enabledModules)`.
- Barre latérale `src/components/features/association/bureau-sidebar.tsx` : `NAV_GROUPS` (groupes
  `siteGroup` et `group`), chaque `NavItem` porte `href`, `labelKey`, `actionId` ; le second groupe finit
  par `/bureau/identite`, `/bureau/reglages`, `/bureau/droits`. Libellés dans `messages/fr.json`
  (`"permissions": "Droits par rôle"`, l. 2083 et 2416).
- Trois pages proches à imiter :
  - `src/app/[locale]/(bureau)/bureau/droits/page.tsx` + `actions.ts` (s37b) — présidence seule,
    `canManageCurrentPermissionsDal()`, refus `<BureauAccessDenied namespace="…denied" />` (s59), section
    de données derrière `<Suspense>`, fil d'Ariane « Association › … », action avec `requireCurrentTenantDal`
    + `requireActionAuth` + façade.
  - `src/app/[locale]/(bureau)/bureau/reglages/` (s02, paramètres).
  - `src/app/[locale]/(bureau)/bureau/campagnes/actions.ts` (déclenchement + `after()`), et la page
    `bureau/proprietaires/mise-a-jour` (s56, action réservée à la présidence, `MEMBER_CONTACT_IMPORT_PATH`).

### 11. Tests

- Unitaires (Vitest, `pnpm test --run`) : services dans `src/services/__tests__/`, repositories mockés par
  `vi.mock('@/db/repositories/…')`, `withTenant` mocké par un faux qui mémorise le scope
  (`unpaid-reminder-service.test.ts` l. 1-15), `getAuthUser` mocké ; aides `service-test-data.ts`,
  `setup-mocks.ts`. Pas de base en unitaire (`db.ts` lève).
- e2e (Playwright, **en CI seulement** selon la mémoire projet) : `e2e/tenant-isolation.spec.ts` (deux
  domaines `localhost` = TechCorp Solutions, module `voirie` actif ; `127.0.0.1` = Marketing Pro, aucun
  module ; `127.0.0.2` inconnu), `e2e/action-permission-override-rls.spec.ts` (patron court sous rôle
  applicatif). Aides `e2e/support/database.ts` (`withClient`, `tenantIdOf(slug)`, `inTenant(slug, cb)`,
  `asMaintenance(cb)`), `e2e/support/scheduler.ts` (`runSchedulerProcess`), `e2e/support/outbox.ts`
  (`newMessagesTo`, transport `file` en CI). Présidences du seed : `user-owner@gmail.com` (TechCorp),
  `admin-owner@gmail.com` (Marketing Pro), mot de passe `Azerty123` (`src/db/scripts/seed.ts` l. 310-315).

## Anchor points

- **Action** : nouvelle entrée `ActionIdConst` + `ACTION_REGISTRY` (`defaultRoles: ['owner']` selon la
  story) + `ACTION_MATRIX` (groupe `association` vraisemblable) + libellé
  `BureauPermissionsPage.actions.<id>.label`.
- **Tâche de fond** : nouveau `kind` dans `scheduled-job-types.ts`, `xxxScheduledJobHandlers` exporté par
  le service d'export, ajouté à `scheduled-job-service-facade.ts`.
- **Inventaire** : à brancher sur l'existant (`rls-inventory.test.ts` / catalogue Postgres pour les tables,
  `file-key-inventory.ts` pour les fichiers) plutôt qu'une liste nouvelle ; poser le **registre des
  exclusions à motif** dont s39 a besoin.
- **Écran** : nouvelle route sous `src/app/[locale]/(bureau)/bureau/` + `NavItem` dans `NAV_GROUPS`
  gardé par la nouvelle action ; design par `/ks-design` (story à UI).
- **Téléchargement** : nouvelle route `src/app/api/…/route.ts` sur le patron de
  `api/member-documents/[id]`, mais **en flux**.
- **Notification** : nouvelle fonction d'email dans `email-service.ts` sur le patron de
  `sendInvoiceStatusAlertEmailService` (nature `board_notification`) + gabarit `src/lib/emails/`.
- **Façade + intercepteur** : `src/services/facades/<x>-service-facade.ts` +
  `facades/interceptors/<x>-service-logger-interceptor.ts` (détails non journalisés : données personnelles).

## Verified APIs / functions

| Élément                                                                                  | Emplacement                                                      |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `withTenant(organizationId, cb)`, `getDb()`, `withRlsBypass(cb)`                          | `src/db/tenant-scope.ts`                                         |
| `enqueueScheduledJobTxnDao({organizationId, kind, idempotencyKey, runAfter, payload})`    | `src/db/repositories/scheduled-job-repository.ts`                |
| `runDueScheduledJobsService({handlers, now, organizationId?})`                            | `src/services/scheduled-job-service.ts`                          |
| `runDueScheduledJobsService(now, organizationId?)` (façade, registre composé)             | `src/services/facades/scheduled-job-service-facade.ts`           |
| `ScheduledJobHandler`, `ScheduledJobOutcome`, `SCHEDULED_JOB_LOCK_STALE_MS`               | `src/services/types/domain/scheduled-job-types.ts`               |
| `runImmediateCampaignPass(organizationId)`                                                | `src/services/campaign-service.ts` l. 1044                       |
| `createStorage(type, config)`, `StorageOperations`                                        | `src/lib/files/storage/storage-factory.ts`, `types.ts`           |
| `FILE_KEY_COLUMNS`, `FILE_KEY_JSON_PATHS`, `fileKeysAtPath`, `NOT_FILE_KEY_COLUMNS`       | `src/lib/files/file-key-inventory.ts`                            |
| `tableNamesIn`, `stillForcedTablesIn`, `listedTablesIn`, `sliceSection`                   | `src/db/rls-inventory.test.ts` (exportées, fichier de test)      |
| `memberDocumentFolderOf`, `buildMemberDocumentFileKey`, `isMemberDocumentKeyOf`           | `src/services/types/domain/member-document-types.ts`             |
| `canPerformAction(user, organizationId, actionId)`                                        | `src/services/authorization/action-registry-authorization.ts`    |
| `ActionIdConst`, `ACTION_REGISTRY`, `isActionAllowedForRole`                              | `src/services/types/domain/action-registry-types.ts`             |
| `ACTION_MATRIX`, `actionLabelKeyOf`                                                        | `src/services/types/domain/action-matrix-types.ts`               |
| `isModuleEnabled(enabledModules, key)`                                                    | `src/lib/helper/tenant-helper.ts`                                |
| `getCurrentTenantDal()`, `requireCurrentTenantDal()`, `requireEnabledModuleDal(key)`      | `src/app/dal/tenant-dal.ts`                                      |
| `requireActionAuth(options?)`                                                             | `src/app/dal/user-dal.ts` l. 47                                  |
| `sendEmailService(payload, context, options?)`                                            | `src/services/email-service.ts` l. 474                           |
| `getOrganizationOwnersDao`, `getOrganizationBoardEmailsDao`, `getAllOrganizationIdsDao`   | `src/db/repositories/organization-repository.ts`                 |
| `emptyResponse`, `pdfAttachment`, `refusalResponseOf`                                     | `src/app/api/campaigns/letter-pdf-response.ts`                   |
| `listAllowedActionsService(organizationId, enabledModules)`                               | `src/services/action-permission-service.ts` l. 82                |
| `getTableConfig` (Drizzle)                                                                | `drizzle-orm/pg-core`, déjà utilisé dans `src/db/*-model.test.ts` |

## Traps & constraints

1. **« Scopée par `organization_id` » ≠ « sous RLS forcée »**. `content_block` est scopée **sans**
   colonne `organization_id` (policy par jointure) ; `member` et `invitation` portent `organization_id`
   **sans** être scopées (plan identité, ADR 014). Un inventaire fondé sur la seule colonne rate les blocs
   de page et ramasse deux tables lues hors `withTenant`. Le critère de s39 dit « scopées par
   `organization_id` » : la définition retenue doit être écrite (le classement RLS à 45 tables est la
   référence actuelle du dépôt).
2. **`rate-limit-model.ts` est absent du schéma de `db.ts`** : une énumération par l'objet `schema` de
   Drizzle ne le verrait pas (il est un candidat d'exclusion, mais le registre doit le nommer). Et `db.ts`
   **lève en test** : un test d'inventaire ne peut pas l'importer (`rls-inventory.test.ts` lit les sources
   pour cette raison ; tout fichier de test posé dans `src/db/models/` casse drizzle-kit).
3. **Policies invisibles de Drizzle** : elles vivent dans les migrations SQL custom. Une nouvelle table
   (ex. suivi des exports) impose : modèle, `pnpm db:generate`, migration RLS par
   `drizzle-kit generate --custom` (jamais de SQL à la main), ligne au classement de
   `docs/architecture.md` (64 → 65 tables, 45 → 46 scopées, phrases de décompte vérifiées par le test),
   test d'accès croisé e2e. Et cette table est elle-même à exporter ou à exclure avec motif (s39).
4. **Secrets en colonne** : `campaign_recipient.unsubscribe_token`, `member_profile_email.confirmation_token_hash`,
   `deferred_email.confirmation_token_hash` ; `deferred_email` contient des emails déjà rendus (HTML,
   en-têtes — potentiellement `List-Unsubscribe` à jeton). Le lien d'invitation n'est stocké nulle part
   (s42a/b, ADR 072). s39 compare des **tables**, pas des colonnes : l'exclusion de colonnes est entièrement
   à la charge de s38.
5. **Verrou périmé à 15 min** (`SCHEDULED_JOB_LOCK_STALE_MS`) : un export plus long que 15 min est **repris
   par le passage suivant** pendant qu'il tourne encore → deux générations concurrentes. Et
   `asl-cms-planificateur.service` est `Type=oneshot` : tant qu'un passage dure, systemd ne relance pas la
   minuterie — un long export **retarde les parts de campagne, relances et rejeux** de toutes les
   associations. `runOrganizationJobs` traite aussi les tâches d'une association en série.
6. **`PrivateTmp=true` sur les deux services systemd** : un fichier écrit dans `/tmp` par le planificateur
   est invisible du service Next. L'archive doit être écrite sous `/srv/asl-cms/shared` (seul chemin
   inscriptible, `ReadWritePaths`). Sous `LOCAL_STORAGE_ROOT`, elle entre dans `files.tar.gz` de chaque
   sauvegarde (gonflement) ; ailleurs, il faut une nouvelle variable de `@/env` (+ `env.example`,
   `ops/env.production.example`, test `ops/env-production-example.test.ts`).
7. **Inventaire des clés de fichier** : une colonne `…_key` nouvelle (ex. clé de l'archive) **doit** être
   déclarée dans `FILE_KEY_COLUMNS` ou `NOT_FILE_KEY_COLUMNS`, sinon `file-key-inventory.test.ts` échoue ;
   déclarée comme fichier, le test de restauration (`e2e/backup-restore.spec.ts`) exigera le fichier
   présent — incompatible avec une archive purgée dont la ligne reste.
8. **Pas de lecture en flux dans le contrat de stockage** : `download` charge le fichier entier en
   mémoire (`readFile`). Pour 400 dossiers nominatifs, lire via un flux `fs` confiné (même garde que
   `resolveInsideRoot`, non exportée) ou étendre le contrat — décision de plan. Toutes les routes de
   téléchargement existantes bufferisent aussi : la route de l'archive doit streamer (corps
   `ReadableStream`).
9. **Une transaction par `withTenant`** : envelopper tout l'export dans un seul `withTenant` tient une
   connexion et une transaction ouverte pendant toute la génération (pool de 1 en dev, 10 en prod). Lire
   table par table, par pages (pas de `pg-cursor` / `pg-query-stream` installés ; keyset `order by id
   limit n`), chaque page dans son propre scope — au prix d'une vue non instantanée (pas de snapshot
   cohérent entre tables).
10. **Pas de ZIP disponible** : `fflate` n'est que transitif ; toute bibliothèque ZIP est un **ajout de
    dépendance** (à justifier, ADR probable). Les données des 400 propriétaires + PDF : ne pas compresser
    les PDF (déjà compressés) réduit le CPU sur 2 vCore.
11. **Notification email reportable** : une `board_notification` décompte le budget du jour (300/jour par
    compte Brevo, ADR 053) et part **le lendemain** si le budget est épuisé (jour de campagne). Le
    paramètre de l'adresse ne doit pas être codé en dur (ADR 010) ; la table `notifications` n'a ni
    `organization_id` ni écran.
12. **Traitement sans session** : l'autorisation se vérifie au déclenchement (Server Action → façade →
    service : `safeParse` puis `canPerformAction`), le gestionnaire de tâche tourne sans `getAuthUser`.
    Le `payload` ne porte que des identifiants (ex. identifiant du demandeur, jamais son email).
13. **Lien de téléchargement** : un fichier contenant toutes les données personnelles de l'association.
    ADR 004 : rien de statique, la route relit un identifiant en base, contrôle session + action + tenant
    du domaine, 404 pour tout le reste, `no-store`, nom de fichier sans donnée nominative. Un lien
    « magique » sans session dans l'email serait un secret de plus (à éviter : précédent s42a).
14. **Modules** : aucun rattachement table → module n'existe ; `vote` n'a aucune table. Les tables de
    `voirie` et `annonces` portent des données même module désactivé (désactivation = masquage, aucune
    suppression). Coder « si module actif alors table » réintroduit une liste à la main.
15. **Paramètres** : `organization_setting` ne stocke que les valeurs modifiées ; « paramètres du tenant »
    lisibles = valeurs résolues (`getAssociationSettingsService`) ou lignes brutes — à choisir. Bandeau et
    pied de page sont des lignes de cette table, pas des tables.
16. **Rôle courant et comptes hors RLS** : `member` (rôle), `user` (email du compte) sont lus sans
    `withTenant` ; joindre par `member.organization_id` / `member_profile_account`. Un compte membre de
    deux associations (s53) ne doit exporter que son rattachement à celle-ci.
17. **Repo public** (mémoire projet) : aucun nom réel, email ni montant du client dans le code, les
    fixtures ou les tests ; seed fictif uniquement.
18. **Commandes** : `pnpm test --run` (jamais le mode watch) ; e2e en CI seulement ; montage 9p lent →
    valider les unitaires sur une copie en disque local si timeouts de workers ; si `tsc` ne râle que sur
    `.next/`, supprimer `routes.d.ts` et relancer.
19. **Story à UI** : passer par `/ks-design` (écran de la présidente : déclencher, état, télécharger),
    composé depuis `docs/design-system.md`, sans composant inventé.
20. **Ordre de jeu** : s38 dépend de 31 stories toutes livrées sauf vérification au plan (la liste
    l. 4582 inclut s12, s14, s17, s19, s23-s32, s36, s37a/b, s42a/b, s52-s55 — toutes présentes dans le
    code à `ac30a3c5`). s56 et s57, hors de la liste de dépendances, sont mergées aussi : s56 a ajouté
    `member_profile.pennylane_import_snapshot` (donnée personnelle « à déclarer à l'export », ADR 077) ;
    s57 calcule l'accès après la vente à chaque lecture (ADR 075, réglage
    `MEMBER_ACCESS_AFTER_SALE_MONTHS_SETTING_KEY`) — rien de plus à exporter que ce paramètre.

## Open questions

| # | Question | Tranchée ailleurs ? |
| - | -------- | ------------------- |
| 1 | **Source de l'inventaire au runtime** : catalogue Postgres (`pg_class.relforcerowsecurity`), schéma Drizzle + colonne `organization_id` (rate `content_block`, voit `member`/`invitation`), ou registre en code vérifié par test ? | Non. La story impose « piloté par l'inventaire des tables scopées » ; s39 compare à l'inventaire des tables scopées par `organization_id`. À trancher en plan (ADR probable). |
| 2 | **Granularité des fichiers** : un CSV par table (générique, ce que le critère 9 suggère) ou un CSV par « type de donnée » métier (membres = fiche + adresses + comptes joints) ? Quelles tables en JSON (pages + blocs, menu, contenus à jsonb) ? | Partiellement : critère 1 nomme les types CSV et « JSON pour les contenus structurés », sans fixer la correspondance. |
| 3 | **Format exact du JSON** (un fichier par table ou un `contenus.json` agrégé ; pages avec blocs imbriqués ?) | Non. |
| 4 | **Séparateur CSV** : `;` (tableur français, cf. fichiers réels ADR 047) ou `,` ? | Non : le critère 2 exige seulement qu'il soit documenté dans le README. |
| 5 | **Bibliothèque ZIP** (ajout de dépendance) ou ZIP écrit à la main / `zip` système via `spawn` ? | Non. Ajout de dépendance = décision à motiver. |
| 6 | **Lieu d'écriture de l'archive** : sous `LOCAL_STORAGE_ROOT/{org}/…` (entre dans les sauvegardes et l'inventaire de clés) ou nouveau répertoire `shared/exports` (nouvelle variable d'env) ? | Non. ADR 004 impose seulement : hors `public/`, servi par route contrôlée. |
| 7 | **Durée de conservation et purge** de l'archive (paramètre d'association selon ADR 010, ou constante technique ?) ; purge par tâche `scheduled_job` ou par la minuterie de purge quotidienne ? | Non. ADR 010 : une durée métier en dur est un échec de revue. |
| 8 | **Exports concurrents** : un seul export en cours par association (clé d'idempotence, table d'état) ? Que fait un second clic ? | Non. La contrainte unique `(organization_id, kind, idempotency_key)` le permet techniquement. |
| 9 | **Suivi de l'état** (demandé / en cours / prêt / échoué / expiré) : nouvelle table scopée, ou lecture de `scheduled_job` + présence du fichier ? | Non. ADR 052 a écarté de lire l'état visible dans le jsonb de la tâche (« l'état se lit sans jointure sur le jsonb »), précédent pour une table d'état. |
| 10 | **Exécution** : passage immédiat par `after()` dans le process Next (mémoire et CPU partagés avec le site, critère 11) ou attente de la minuterie (≤ 5 min, mais minuterie non installée sur le VPS) ? Et le verrou de 15 min (piège 5) : battement de verrou, découpage en tâches, ou délai de péremption propre au `kind` ? | Non. |
| 11 | **Notification** : email (`board_notification`, reportable) et/ou état visible sur l'écran ? Destinataire = le demandeur seul, ou toutes les présidences ? Le lien de l'email pointe-t-il sur l'écran (session requise) plutôt que sur le fichier ? | Non : critère 11 dit seulement « notifiée ». La table `notifications` n'a ni écran ni `organization_id`. |
| 12 | **Modules désactivés** : leurs données (encore en base) sont-elles exportées quand même, ou seulement si le module est actif ? | Ambigu : critère 9 dit « un module livré et actif entre dans l'archive » et « un module non livré ou désactivé ne fait pas échouer l'export » — il ne dit pas qu'un module désactivé doit en être absent. |
| 13 | **Registre des exclusions** : contenu initial et motifs (`scheduled_job`, `rate_limit_event`, `email_send_budget`, `deferred_email`, `billing_sync_state`, `invoice_status_alert`, `campaign_part` ?) ; et exclusions de **colonnes** secrètes (piège 4). | Partiellement : s08b dit « rien à exporter » pour le limiteur ; s42a/b excluent le lien d'invitation ; ADR 041 laisse `impersonation_event` au choix (exporter ou exclure avec motif). Le reste est ouvert. s39 exige le motif. |
| 14 | **Tables hors RLS à inclure** : rôle courant (`member`), invitations Better Auth (`invitation`), comptes (`user` via `member_profile_account`), identité (`organization` : nom, domaine, modules). | Partiellement : critère 3 exige « l'historique des attributions de rôle » (= `member_role_event`) ; le rôle courant n'est pas nommé. |
| 15 | **Paramètres** : lignes brutes de `organization_setting` ou valeurs résolues du registre (défauts compris) ? | Non. |
| 16 | **Qui peut déclencher** : `defaultRoles: ['owner']` (présidence, ouvrable au Bureau via la matrice) — à confirmer ; le SuperAdmin passe toujours (`canPerformAction`). | Largement : la story dit « présidente » et « action réservée » (s37). |
| 17 | **Test d'isolation sur l'archive (critère 10)** : comment l'e2e lit-il le ZIP (aucun lecteur ZIP en dépendance ; outil `unzip` en CI ?), et quelle donnée témoin de l'autre tenant y chercher ? | Non. |
| 18 | **Modèles de documents** : « avec leurs fichiers d'origine » ne s'applique pas (table sans fichier, ADR 074) — à acter dans le README. | Oui de fait : `document_template` n'a aucun fichier. |

Research ready in docs/research/s38-export-donnees.md. Next step: /ks-design s38-export-donnees (UI story) or /ks-plan s38-export-donnees
