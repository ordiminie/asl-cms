---
validated: yes
---

# Plan — Story s40-export-membre

Branch: `feature/s40-export-membre`, créée depuis `main` à jour (vérifier `git log origin/main..main` vide
avant de brancher). Ne pas embarquer `docs/logs/`. Le commit de story embarque la recherche
(`docs/research/s40-export-membre.md`), le design (`docs/designs/s40-export-membre.md` + `.html`), ce plan
et les ADR 088 et 089. La migration peut faire l'objet d'un second commit (revert isolé) ; la revue arrive
au ship. Commiter chemin par chemin, jamais `git add -A` (arbre partagé).

Sources : `docs/research/s40-export-membre.md` (§1 à §6, « Traps & constraints », « Open questions »,
« Arbitrages rendus »), `docs/designs/s40-export-membre.md` (+ `.html`, référence visuelle seulement ;
planches M1 à M6, B1 à B8, E1, E2), `docs/design-system.md` (§2.1, §3.2, §3.5, §3.9, §3.11, §3.13, §3.23,
§5.1 à §5.4), ADR 002/003 (RLS, tenant du domaine), ADR 010 (rien en dur), ADR 050 (fil s24), ADR 053
(budget d'envoi), ADR 054/056 (fiche ↔ compte, une adresse active par compte), ADR 059 (factures par
fiche), ADR 075 §3 et §5 (accès après la vente, `isBeforeSale`), ADR 079 (relevés), ADR 080 (matrice),
**ADR 084 à 087** (moteur d'export s38, complétude s39), **ADR 088** et **ADR 089** (nouveaux, ci-dessous).

### Gabarits de code relus (au moins trois par couche)

| Couche | Exemples à suivre |
| --- | --- |
| Modèle + RLS `--custom` | `src/db/models/data-export-model.ts` + `0097_data_export_rls.sql` (s38) ; `voirie-plan-model.ts` + `0095_voirie_rls.sql` (s34) ; `member-note-model.ts` (énumérés, `CHECK`) |
| Repository / transactions | `data-export-repository.ts` (`lock…TxnDao`, `claim…`, `heartbeat…`, `mark…`) ; `data-export-source-repository.ts` (`readTablePageDao`, identifiants cités) ; `member-profile-repository.ts` (`linkedProfileIds` l. 481, `getHolderAccountUserIdDao` l. 161) ; `water-reading-repository.ts:76` (période demi-ouverte) |
| Règles pures | `rules/data-export-inventory-rules.ts` (registres à motif, `planExportTables`, `findUncoveredScopedTables`) ; `rules/member-profile-access-rules.ts` (`profileAccessOf`, `isBeforeSale`) ; `rules/data-export-structured-content-rules.ts` |
| Services / façades | `data-export-service.ts` (demande, bail, purge, `after()`) ; `data-export-build-service.ts` (assembleur top-down) ; `member-document-service.ts:529` et `member-space-service.ts:408,538` (filtre `isBeforeSale`) ; `facades/data-export-service-facade.ts` + intercepteur |
| Autorisation | `authorization/data-export-authorization.ts` (`canExportAssociationData`) ; `action-registry-authorization.ts` (`canPerformAction`) ; garde `member.note.manage` de `proprietaires/[id]/page.tsx:142` |
| DAL | `data-export-dal.ts` (`getCurrentDataExportStatusDal`, sans cache) ; `member-space-dal.ts` (`getMyLandsDal` l. 39) ; `member-note-dal.ts` / `member-note-guard-dal.ts` |
| Server Actions | `bureau/export/actions.ts` (`after(result.run)`) ; `proprietaires/[id]/actions.ts` ; `dashboard/actions.ts` (`updateMyContactAction`) |
| Formulaires | `member-note-form.tsx` (`DateField`, jour de Paris, canal) ; `sale-form.tsx` + `sale-form-validation.ts` (`isOwnershipDateInFuture`) ; `member-profile-form.tsx` |
| Composants | `data-export/{data-export-status-card,data-export-status-skeleton}.tsx` ; `member-profile/member-notes-card.tsx` ; `member-space/my-invoices-card.tsx` |
| Route en flux | `src/app/api/data-export/[id]/route.ts` ; `src/app/api/member-documents/[id]` ; `letter-pdf-response.ts` (`emptyResponse`) |
| Email | `lib/emails/data-export-ready-email.tsx` + `sendDataExportReadyEmailService` (`email-service.ts:2117`) ; `invoice-status-alert-email.tsx` ; `member-question-email.tsx` |
| e2e | `e2e/data-export.spec.ts` (`inTenant`, `asMaintenance`, `unzipSync`, `runSchedulerProcess`, outbox) ; `e2e/member-accounts.spec.ts` (proche, l. 1218 et 1738) ; `e2e/member-notes.spec.ts` |

Règles lues (`.claude/rules/RULES-INDEX.md`) : `rule-architecture`, `rule-presentation`, `rules-ux-pagelayout`,
`rule-safe-route`, `rule-form-front-and-back`, `rule-zod-client-server-internationalization`,
`rule-safe-server-action`, `rule-server-actions-imports`, `rule-server-actions-internationalization`,
`rule-service`, `rule-authorization-service`, `rule-persistence`, `rule-transaction-dao`, `rule-api-routes`,
`rule-email-service`, `rule-service-emails-internationalization`, `rule-translation`,
`rule-react-cache-next-cache`, `rule-table-ui-ux-pagination`, `rule-logger`, `top-down-design`.

## Target story

**s40-export-membre — Obtenir la copie de ses propres données.** **En tant que** membre propriétaire **je
veux** obtenir une copie de toutes les données que l'association détient sur moi **afin d'**exercer mon
droit d'accès (RGPD art. 15). Complexité annoncée : 2 (voir « Taille »).

1. Un membre connecté demande sa copie et la reçoit dans le même format ouvert que l'export d'association
   (CSV, JSON, fichiers d'origine, README).
2. La copie demandée en ligne contient toutes les données le concernant — coordonnées, factures, relevés,
   documents, questions au bureau (s23), signalements (s22) — **sauf le fil privé du bureau de s24** (notes
   internes **et** échanges) ; elle indique que ce fil s'obtient auprès du bureau.
3. Elle couvre **toutes les fiches dont le compte demandeur est l'adresse titulaire** (s53, s54) ; un
   proche, supplémentaire sur la fiche d'un parent, n'y reçoit pas les données de ce parent.
4. Elle ne contient **aucune** donnée d'un autre membre — vérifié avec plusieurs membres, dont un membre
   multi-parcelles et une fiche à plusieurs adresses.
5. Les données d'une parcelle vendue lui restent acquises pour sa période de propriété, et pas au-delà.
6. Le bureau produit, pour un membre qui la demande par courrier ou en personne, avec ou sans compte, une
   **copie complète**, fil s24 compris.
7. La demande et sa livraison sont tracées avec leur date (preuve du délai légal).
8. Cette trace est incluse dans l'export s38 ou déclarée exclue avec motif : le test de complétude de s39
   continue de passer.

## Décisions

### Arbitrages de l'utilisatrice (10 décembre 2026) — inscrits tels quels

- **A1 — Livraison** : en ligne, la livraison est le **premier téléchargement** de l'archive ; pour la copie
  du bureau, un bouton **« Marquer comme remise »** avec sa date. La date « archive prête » est tracée aussi.
- **A2 — Date de la demande au bureau** : saisie par le bureau (réception du courrier ou de la visite ;
  défaut aujourd'hui, **jamais dans le futur**) ; la date d'enregistrement est conservée à côté.
- **A3 — Fiche vendue** : comme l'espace membre. En délai de grâce, la copie en ligne est limitée à ce qui
  précède la vente (`isBeforeSale`, ADR 075 §5) ; fiche close (plus d'accès à l'espace) → demande au
  bureau, qui produit la copie complète.

### Décisions de l'orchestrateur (tirées des critères — « toutes les données le concernant »)

- **D1 — Périmètre** = la carte de rattachement de la recherche (§3), y compris campagnes reçues, groupes,
  traces de rôle, ouvertures « à sa place », état d'invitation, petites annonces. `contact_message` est
  **exclue** (aucun lien à une fiche ; l'email n'est jamais une identité).
- **D2 — Fil s24** : la copie en ligne exclut **toute** la table `member_note` (les deux `kind`) ; la copie
  du bureau l'inclut (auteurs et « au nom de » compris : ce sont des membres du bureau).
- **D3 — Fiches couvertes, en ligne** : les fiches de l'association dont le compte demandeur est l'adresse
  **titulaire** (`holderUserIdSql() = userId`), **pas** `getMyAccessibleProfiles` ; parmi elles, celles que
  l'espace sert encore (fiches `closed` exclues, A3). Un proche (adresse supplémentaire seulement) reçoit
  **uniquement les données de son compte**, jamais une ligne de la fiche du parent (ni sa propre adresse
  supplémentaire sur cette fiche). Le README le dit et renvoie au titulaire ou au bureau.
- **D4 — Fiches couvertes, bureau** : la fiche ouverte + les autres fiches dont le **même compte titulaire**
  est titulaire (fiches `closed` comprises : le bureau voit tout) ; fiche sans compte titulaire → cette
  fiche seule. Annoncé avant le clic (carte « Copie des données », planche B1).
- **D5 — Droit du bureau** : nouvelle action réservée `member.data.copy` (`ActionIdConst.MEMBER_DATA_COPY`),
  `defaultRoles: ['owner', 'board']`, groupe `members`, `requires: [MEMBER_PROFILE_MANAGE,
  MEMBER_NOTE_MANAGE]` (la copie complète contient le fil s24), libellé « Produire la copie des données
  d'un membre ». **Aucune action côté membre** : un droit RGPD ne se désactive pas par réglage ; il suffit
  d'avoir accès à l'espace membre (au moins une fiche servie par l'espace).
- **D6 — Conservation** : réutilise `export.archive_retention_days` (`getDataExportRetentionDays`) ;
  **une copie en préparation à la fois par demandeur** ; la **trace de chaque demande est conservée** (une
  ligne par demande, jamais purgée avec l'archive).
- **D7 — Email « copie prête »** : décompté du budget quotidien Brevo, reportable. Nouvelle nature
  `member_notification` pour la copie en ligne (au membre) ; `board_notification` pour la copie du bureau
  (au membre du bureau qui l'a produite). Nouvelle référence `{type: 'member_data_copy', id}`. Un échec
  d'email n'annule pas la copie.
- **D8 — PDF Pennylane** : non téléchargés à la génération ; les factures sont exportées en lignes
  (`member_invoice`) ; le README renvoie à « Mes factures » de l'espace.
- **D9 — Canal et mode de remise** : colonnes `channel` (`online` / `mail` / `in_person`, vocabulaire de
  `member_note_channel`) et `delivery_mode` (`download` / `mail` / `in_person`), comme le design.
- **D10 — Trace sous RLS forcée**, exportée automatiquement par le moteur s38 (catalogue), avec sa
  description `DataExport.readme.tables.member_data_copy` et son classement dans `docs/architecture.md`
  (66 tables, 47 forcées) : s39 reste vert **sans exclusion**.
- **D11 — Registre pur de portée** `MEMBER_COPY_TABLE_SCOPES` classant **chaque** table forcée, + un test
  en miroir de s39 : une table future ne fuit pas et ne manque pas en silence (défaut fermé).
- **D12 — Même machinerie que s38** : CSV, `buildReadme` paramétré par un namespace, écrivain ZIP, stockage,
  patron bail/purge, passage immédiat `after()`, route en flux, email. Pas de second moteur ; lecture par
  un **DAO de page filtrée** (extension de `readTablePageDao`).
- **D13 — Isolation d'abord (TDD)** : tests unitaires des règles de portée + spec e2e (inter-tenant **et**
  inter-membres : multi-parcelles, fiche à plusieurs adresses / proche, parcelle vendue) écrits **avant**
  le code. E2e en CI seulement.
- **D14 — Migration** par `pnpm db:generate` (+ `drizzle-kit generate --custom` pour la RLS), second commit
  possible.

### Choix tranchés au plan (consignés dans les ADR 088 et 089)

1. **Table de trace `member_data_copy`** (ADR 089), une ligne par demande ; `id` UUID = identifiant de
   génération de l'archive. Colonnes : `organization_id` (FK `CASCADE`), `channel` (énuméré
   `member_data_copy_channel`), `subject_member_profile_id` (fiche ouverte au bureau ; `null` en ligne ; FK
   `SET NULL`), `member_profile_ids uuid[]` (instantané des fiches couvertes, **pas** de FK : la trace survit
   à la fiche ; vide pour un proche), `requester_user_id` (FK `SET NULL`), `received_on date` (saisie au
   bureau ; jour de Paris de la demande en ligne), `requested_at` (enregistrement), `status` (énuméré
   `requested` / `running` / `ready` / `failed` / `expired`), `heartbeat_at`, `ready_at`, `failed_at`,
   `expires_at`, `byte_size bigint`, `delivered_on date`, `delivery_mode` (énuméré
   `member_data_copy_delivery_mode`), `delivered_recorded_at`, `delivered_by_user_id` (FK `SET NULL`).
   `CHECK` : `delivery_mode` renseigné ssi `delivered_on` ; `delivered_on >= received_on` ; en ligne ⇔
   `delivery_mode in (null, 'download')` ; `subject_member_profile_id` renseigné ssi `channel <> 'online'`.
   Index sur `(organization_id, requester_user_id)` et GIN ou btree utile sur `member_profile_ids` (choix
   laissé à l'exécution, justifié par la requête d'historique). « Remise » n'est pas un statut : c'est
   `delivered_on` (une copie remise peut ensuite expirer).
2. **« Une à la fois »** : en ligne, une copie `requested`/`running` par **compte demandeur** ; au bureau,
   une par **fiche ouverte** (le demandeur au sens RGPD est le membre ; le formulaire disparaît pendant la
   préparation, design B3). Verrou consultatif par transaction (`lockMemberDataCopyTxnDao`, patron
   `lockDataExportTxnDao`) ; refus rendu comme résultat `already_running`, pas comme erreur.
3. **Remplacement** : une nouvelle demande efface l'archive `ready` précédente du même demandeur (en
   ligne) ou de la même fiche (bureau) après validation, et passe cette ligne à `expired` ; la trace reste.
4. **Relance d'un échec** (M5 « Demander de nouveau », B7 « Relancer la copie ») : la **même ligne** repasse
   à `requested` (même `id`, même `received_on`, même `requested_at`), nouvelle tâche enfilée. Une seule
   mécanique pour les deux canaux.
5. **Livraison en ligne** : `delivered_on` (jour de Paris), `delivery_mode = 'download'` et
   `delivered_recorded_at` posés **à l'ouverture réussie du flux** par le demandeur, une seule fois (mise à
   jour conditionnelle `delivered_on is null`) ; les téléchargements suivants ne changent rien.
6. **Remise au bureau** : une seule fois (refus si déjà remise : la trace est une preuve) ; autorisée sur
   une copie `ready` ou `expired` du canal bureau ; date ≤ aujourd'hui (Paris) et ≥ `received_on` ; mode
   `mail` / `in_person`. Validation Zod client + serveur, messages traduits.
7. **Téléchargement** : copie en ligne → **le seul compte demandeur** ; copie du bureau → tout compte ayant
   `member.data.copy` dans l'association. Toute autre situation → 404 (401 sans session).
8. **Archives** sous un sous-répertoire dédié `{DATA_EXPORT_ROOT}/{org}/member-copies/{id}.zip` : nouvelle
   fonction `memberDataCopyArchivePathOf` dans `archive-storage.ts` (mêmes gardes UUID et confinement) ;
   séparation structurelle d'avec l'archive d'association (piège 17).
9. **Colonnes propres à la copie** : registre `MEMBER_COPY_EXCLUDED_COLUMNS` à motif —
   `parcel.meter_number` (état **actuel**, peut être celui de l'acquéreur ; le compteur à la date du relevé
   est dans `water_reading`, piège 6). S'ajoute aux exclusions de s38 (`planExportTables`).
10. **Contenu de l'archive** : `tables/<table>.csv` (mêmes noms que s38, `exportFileNameOf`) pour les seules
    tables rattachées, réduites aux lignes de la portée ; `compte/compte.csv` (compte demandeur en ligne ;
    compte(s) titulaire(s) des fiches au bureau : id, nom, email, rôle dans l'association) ;
    `fichiers/…` (fichiers de `member_document` retenus) ; `README.txt`. Pas de `contenus-structures.json`
    (identité, pages, réglages, droits : rien ne concerne un membre) — le format reste celui de s38
    (critère 1 : CSV + fichiers d'origine + README ; le JSON n'a pas de contenu membre).
11. **README** : namespace `MemberDataCopy.readme` portant les clés attendues par `buildReadme` ;
    `buildReadme` reçoit deux entrées **facultatives** `introNotes` (fiches couvertes, fil s24 en ligne,
    cas du proche, période avant la vente) et `originalFilesNotes` (renvoi à « Mes factures » pour les PDF
    Pennylane) ; sans elles, le README de s38 est inchangé (`documentTemplatesNoFile` par défaut).
12. **Trace dans la copie elle-même** : `member_data_copy` est classée « hors copie » avec motif (« la
    trace des demandes est l'historique tenu par le bureau ; elle figure dans l'export d'association ») —
    voir question ouverte 1.
13. **Défense en profondeur** : chaque ligne écrite est contrôlée (`assertRowInMemberScope`) contre les
    ensembles de clés résolus ; une ligne hors portée **fait échouer** la génération (jamais écrite), en plus
    du contrôle `organization_id` de s38.
14. **Pas de rafraîchissement automatique** des cartes (§3.23) ; l'email prévient ; nom de fichier
    `copie-donnees-AAAA-MM-JJ.zip` (jour de Paris de `ready_at`), aucune donnée nominative.
15. **Historique du bureau** : lignes dont `member_profile_ids` contient la fiche ouverte (copies du bureau
    **et** copies en ligne qui la couvrent), plus récentes d'abord, 25 par page, paramètre de recherche
    `copies` (page) sur la fiche.

## Tasks (ordered)

1. [x] **Tests d'isolation écrits d'abord (rouges).**
       - `e2e/member-data-copy.spec.ts` (CI seulement, patron `e2e/data-export.spec.ts`). Mise en place
         dans la spec (`asMaintenance` / `inTenant`, patron `member-accounts.spec.ts`) sur TechCorp
         (`localhost`) : compte **A** titulaire de **deux fiches** (fiche 1 détenue ; fiche 2 **vendue
         il y a moins que le délai** à une fiche **C**, avec un relevé, une facture et un document datés
         après la vente, et un successeur sur la parcelle) ; compte **P** (proche) adresse supplémentaire
         active sur la fiche 1 ; fiche **B** d'un autre membre ; notes **et** échanges s24 sur la fiche 1 ;
         une question et un signalement de A ; une campagne reçue par A et B.
         Scénarios : (a) A demande sa copie, `runSchedulerProcess()`, rechargements bornés jusqu'à « Prête »,
         téléchargement, `unzipSync` : les deux fiches présentes ; **aucun** identifiant, nom ni email de B
         ou C dans aucune entrée ; `member_note.csv` absent ; README mentionne le fil s24 ; fiche 2 : aucune
         ligne de relevé, facture ou document datée du jour de la vente ou après ; `parcel_ownership.csv`
         sans la période du successeur ; `parcel.csv` sans colonne `meter_number` ; `campaign_recipient_profile.csv`
         réduit aux lignes de A ; délivrance tracée au premier téléchargement (lu sous `inTenant`) ;
         (b) P demande sa copie : `compte/compte.csv` = P seul, **aucune** ligne de la fiche 1
         (`member_profile`, `member_profile_email`, `member_profile_account`, factures…) ; (c) bureau
         TechCorp, fiche 1 : date future refusée (message serveur), date du jour + « Courrier » → copie
         complète couvrant fiches 1 **et** 2, `member_note.csv` avec les deux `kind`, aucune donnée de B ;
         « Marquer comme remise » → historique « Remise le … par courrier » ; fiche B sans compte → couvre
         B seule ; (d) accès croisé : A reçoit 404 sur l'URL de la copie de P et sur celle du bureau ; la
         présidence de Marketing Pro (`127.0.0.1`) reçoit 404 sur l'URL de la copie de A ; sous
         `inTenant(Marketing Pro)` les lignes `member_data_copy` de TechCorp sont invisibles et non
         modifiables ; sans scope, zéro ligne ; (e) purge : échéance et `run_after` avancés, scheduler →
         « Expirée », URL 404, fichier absent du disque, **ligne de trace toujours là** ; (f) email reçu par
         A seul (outbox), lien `/dashboard`, aucune URL `/api/member-data-copy`. Nettoyage : lignes, tâches,
         archives, fiches créées.
       - `src/services/rules/member-data-copy-scope-rules.test.ts` (rouge, module absent) : fiches
         couvertes en ligne (titulaire ∩ servie par l'espace ; proche → aucune fiche ; compte mixte →
         seulement ses fiches titulaires ; fiche `grace` → date de coupure = jour de la vente ; fiche
         `closed` exclue) ; fiches couvertes au bureau (fiche + fiches du même titulaire, `closed`
         comprises ; sans compte → la fiche seule) ; `assertRowInMemberScope` (ligne d'une autre fiche,
         d'un autre compte, d'une autre parcelle, d'un autre signalement → lève en nommant table et clé) ;
         plan de copie (fil s24 absent en ligne, présent au bureau ; `contact_message` et tables « de
         l'association » absentes ; `parcel.meter_number` retirée).
       **Vérif** : la spec est rouge (non exécutable avant les tâches suivantes, CI seulement) ; le test
       unitaire est rouge (`pnpm test --run src/services/rules/member-data-copy-scope-rules.test.ts`).

2. [x] **Registre pur de portée et règles de portée (vert).** `src/services/types/domain/member-data-copy-types.ts`
       (canaux, modes, statuts, kinds `MEMBER_DATA_COPY_BUILD_JOB_KIND` / `MEMBER_DATA_COPY_PURGE_JOB_KIND`,
       bail et battement repris de s38, taille de page 500, DTO d'état, d'historique et de couverture) ;
       `src/services/rules/member-data-copy-scope-rules.ts` (pur, sans `server-only`) :
       `MEMBER_COPY_TABLE_SCOPES` — chaque table forcée classée `attached` (une ou plusieurs clés
       `{column, keySet}` en OU, `keySet` ∈ `profiles` / `accounts` / `parcels` / `waterReadings` /
       `invoices` / `documents` / `incidentReports` / `campaigns` / `campaignRecipients` / `recipientGroups`),
       `boardThread` (`member_note`), ou `outOfCopy` avec motif non vide (`contact_message`, tables
       techniques, tables de l'association, `member_data_copy`) ; `MEMBER_COPY_EXCLUDED_COLUMNS` ;
       `onlineCopyProfilesOf`, `bureauCopyProfilesOf`, `planMemberCopyTables(exportPlan, {includeBoardThread})`,
       `assertRowInMemberScope`. Test sur les sources `src/db/member-data-copy-scope-sources.test.ts`
       (miroir de `data-export-completeness.test.ts`, lit `stillForcedTablesIn` de
       `src/db/schema-inventory-sources.ts`) : toute table forcée est classée, toute table classée est forcée,
       motifs non vides, toute colonne de clé existe dans le modèle de sa table, table de contrôle déclarée
       qui fait échouer la comparaison (rapport nommant la table, patron `formatUncoveredTablesReport`).
       **Vérif** : tests de la tâche 1 (unitaires) + test des sources verts.

3. [x] **Table de trace, migration, classement (D10).** `src/db/models/member-data-copy-model.ts` (choix 1)
       enregistré dans `src/db/models/db.ts` ; `pnpm db:generate`, puis
       `pnpm exec drizzle-kit generate --custom --name=member_data_copy_rls` (ENABLE + FORCE + policy
       `tenant_isolation`, texte calqué sur `0097_data_export_rls.sql`) — jamais de SQL hors `--custom`,
       jamais d'édition du journal ni des snapshots. `docs/architecture.md` : ligne `member_data_copy`
       (« s40, ADR 089 §1 »), décomptes 65 → 66 et 46 → 47, phrase d'historique. `messages/fr.json` :
       `DataExport.readme.tables.member_data_copy`. Classement de la table dans le registre de la tâche 2.
       **Vérif** : `src/db/member-data-copy-model.test.ts` (colonnes, PK, FK `CASCADE`/`SET NULL`, énumérés,
       `CHECK`) ; `rls-inventory.test.ts` rouge avant la policy et le classement, vert ensuite ;
       `data-export-inventory-sources.test.ts` (description présente, aucune colonne au nom sensible) et
       `data-export-completeness.test.ts` verts **sans** toucher `EXPORT_EXCLUDED_TABLES` ;
       `file-key-inventory.test.ts` vert sans changement.

4. [x] **Résolution de la portée (persistance + service).** Repository
       `src/db/repositories/member-data-copy-source-repository.ts` (`getDb()` seulement, à appeler sous
       `withTenant`) : `listHolderProfilesOfAccountDao(organizationId, userId)` (`linkedProfileIds` ∩
       `holderUserIdSql() = userId`, statut et accès de chaque fiche) ; DAO d'ensembles de clés
       (`parcels` des périodes de F ; ids de relevés de F dans leurs périodes, via la règle de
       `listWaterReadingsForMemberProfileDao` ; ids de factures et de documents de F ; signalements par
       `member_id` ; campagnes et destinataires par `campaign_recipient_profile` / `campaign_letter_profile`
       de F ; groupes par `recipient_group_member` de F) ; `readScopedTablePageDao({table, columns,
       primaryKey, after, limit, keys: {column, values}[]})` — extension de `readTablePageDao` (même
       normalisation des dates) avec `where (<col> = any($values::uuid[]) or …)`, identifiants cités par
       `sql.identifier`, **valeurs liées, jamais interpolées** ; ensemble vide → aucune ligne sans requête.
       Service `resolveMemberCopyScope` dans `src/services/member-data-copy-build-service.ts` (privé) :
       F + coupures (A3) → ensembles de clés, coupure `isBeforeSale` appliquée aux relevés, factures
       (`issued_on`) et documents (`document_date`) d'une fiche en délai, en ligne seulement.
       **Vérif** : SQL émis (identifiants cités, `= any`, paramètres liés, aucune valeur dans le texte,
       pagination par tuple) ; ensemble vide sans requête ; résolution avec DAO mockés : proche → ensembles
       vides sauf `accounts` ; fiche en délai → relevé/facture/document du jour de la vente écartés ;
       bureau → aucune coupure ; `withTenant` autour de chaque lecture, jamais `withRlsBypass`.

5. [x] **README et stockage de la copie.** `src/lib/data-export/readme-builder.ts` : entrées facultatives
       `introNotes` et `originalFilesNotes` (choix 11) ; `src/lib/data-export/archive-storage.ts` :
       `memberDataCopyArchivePathOf`, ouverture et effacement idempotent (choix 8). Textes
       `MemberDataCopy.readme` dans `messages/fr.json` (titre, intro « vos données », fiches couvertes,
       fil s24 en ligne, proche, période avant la vente, renvoi « Mes factures », exclusions).
       **Vérif** : `readme-builder.test.ts` — README de s38 **identique** sans les nouvelles entrées
       (instantané ou assertions existantes inchangées), notes rendues quand fournies ;
       `archive-storage.test.ts` — chemin sous `{org}/member-copies/`, UUID invalide et `..` refusés,
       l'archive d'association n'est jamais visée.

6. [x] **Assembleur de la copie.** `buildMemberDataCopyArchiveService({organizationId, copyId, scope,
       onProgress})` dans `src/services/member-data-copy-build-service.ts` (`import 'server-only'`),
       top-down : résoudre la portée (tâche 4) → planifier (`listForcedRlsTablesDao` →
       `planExportTables` → `planMemberCopyTables`) → écrire chaque table (pages de 500, **un `withTenant`
       par page**, contrôle `organization_id` de s38 **et** `assertRowInMemberScope`, CSV par
       `createCsvStream`, clés `member_document.file_key` relevées) → `compte/compte.csv` → fichiers
       d'origine (`openLocalStorageReadStream`, clé hors préfixe `{org}/` écartée et journalisée, fichier
       absent listé au README) → README en dernier → taille. Écriture par `openZipArchiveWriter` vers
       `memberDataCopyArchivePathOf`. **Vérif** (DAO mockés, ZIP réel en répertoire temporaire relu par
       `fflate`) : en ligne, aucun `member_note.csv` ; bureau, `member_note.csv` présent ; une ligne hors
       portée renvoyée par un DAO → échec, partie effacée, aucune archive ; proche → seul `compte/compte.csv`
       + README (aucune table de fiche) ; `parcel.csv` sans `meter_number` ; `campaign_recipient_profile`
       réduit à F ; `withTenant` une fois par page ; fichiers d'un document retenu présents, ceux d'un
       document écarté absents ; `onProgress` appelé.

7. [x] **Droit, trace et services de demande.** D5 : `ActionIdConst.MEMBER_DATA_COPY`, `ACTION_REGISTRY`,
       `ACTION_MATRIX` (`members`, `requires`), libellé `BureauPermissionsPage.actions.member_data_copy.label` ;
       `src/services/authorization/member-data-copy-authorization.ts` (`canProduceMemberDataCopy`, patron
       `canExportAssociationData`). Repository `src/db/repositories/member-data-copy-repository.ts`
       (`getDb()`) : `lockMemberDataCopyTxnDao`, `findRunningMemberDataCopyTxnDao`,
       `insertMemberDataCopyTxnDao`, `retryMemberDataCopyTxnDao`, `claim…`, `heartbeat…`, `markReady…`,
       `markFailed…`, `markExpired…`, `markDownloadedMemberDataCopyDao` (conditionnelle),
       `recordMemberDataCopyDeliveryDao` (conditionnelle), `getLatestOnlineCopyOfRequesterDao`,
       `getLatestBureauCopyOfProfileDao`, `listMemberDataCopiesOfProfileDao` (paginé). Service
       `src/services/member-data-copy-service.ts` + façade `facades/member-data-copy-service-facade.ts` +
       intercepteur (`shouldLogDetails: () => false`) : `requestMyDataCopyService`,
       `getMyDataCopyStatusService` (+ couverture pour M1/M2), `requestMemberDataCopyService(profileId,
       {receivedOn, channel})`, `getMemberDataCopyPanelService(profileId, page)` (état, couverture D4,
       historique), `retryMemberDataCopyService(copyId)`, `recordMemberDataCopyDeliveryService(copyId,
       {deliveredOn, mode})`, `openMemberDataCopyArchiveService(copyId)` (choix 7 ; marque la livraison en
       ligne, choix 5). Validation Zod serveur (`src/services/validation/member-data-copy-validation.ts`,
       messages traduits : date invalide, future, remise avant réception). **Vérif** par rôle (invité,
       compte sans fiche, membre titulaire, proche, bureau sans surcharge / avec surcharge retirée,
       présidence, SuperAdmin) : demande + tâche enfilée dans la même transaction ; seconde demande pendant
       une préparation → `already_running` sans écriture (par compte en ligne, par fiche au bureau) ;
       remplacement (choix 3) ; relance garde `id` et `received_on` ; date future / remise avant réception /
       seconde remise refusées ; ouverture : autre compte, copie du bureau par un membre, expirée, pas
       prête → `NotFoundError` ; premier téléchargement pose `delivered_on` une fois ;
       `action-registry-types.test.ts` et `action-matrix-types.test.ts` (libellé, `requires`).

8. [x] **Tâches de fond et emails.** Gestionnaires `member_data_copy.build` / `member_data_copy.purge`
       (`memberDataCopyScheduledJobHandlers`), kinds dans `scheduled-job-types.ts`, ajout à
       `scheduledJobHandlers` de `facades/scheduled-job-service-facade.ts`, `runImmediateMemberDataCopyPass`
       (patron `runImmediateDataExportPass`). Build : bail (patron ADR 086 §3), succès → `ready`, échéance =
       `ready_at` + `getDataExportRetentionDays`, purge enfilée, email ; exception → partie effacée,
       `failed`. Purge : même copie + échéance passée → effacement + `expired`, ligne gardée. Emails :
       nature `member_notification` dans `TENANT_EMAIL_NATURES` (reportable : ni `isNeverDeferred` ni
       `isDeferredByCaller`), référence `'member_data_copy'` dans `EmailSendReferenceType`,
       `email-budget-rules.ts`, `email-sending-overview.tsx` et libellés `natures.member_notification` /
       référence ; `sendMemberDataCopyReadyEmailService` (membre : lien `${associationOriginOf}/dashboard` ;
       bureau : `board_notification`, lien `/bureau/proprietaires/<id>`) ; gabarit
       `src/lib/emails/member-data-copy-ready-email.tsx` (gabarit s38 + bouton en table et URL en clair,
       §5.1 ; jumelles sombres §5.2 ; pied transactionnel §5.4), textes `email.memberDataCopy.ready.{member,bureau}`.
       **Vérif** : bail actif d'un autre → `released` ; échec → `failed` et partie effacée ; email en échec →
       copie quand même `ready` ; purge d'une copie remplacée ou non échue → rien ; registre du planificateur
       contient les deux kinds ; email : destinataire unique, nature, référence, lien vers l'écran, aucun
       lien `/api/member-data-copy` ; `member-data-copy-ready-email.real-i18n.test.tsx` ; budget : la nouvelle
       nature est décomptée et reportée (tests `email-budget-rules`, écran des envois).

9. [x] **Route de téléchargement en flux.** `src/app/api/member-data-copy/[id]/route.ts` (patron
       `api/data-export/[id]`) : tenant par `getCurrentTenantDal()`, façade `openMemberDataCopyArchiveService`,
       `Readable.toWeb`, `application/zip`, `Content-Length`, `Content-Disposition` attachment
       `copie-donnees-AAAA-MM-JJ.zip`, `no-store`, `nosniff`, refus par `emptyResponse`. **Vérif** : sans
       tenant 404 ; sans session 401 ; non UUID / autre compte / copie du bureau par un membre / expirée /
       pas prête → 404 ; succès → corps `ReadableStream` et en-têtes exacts.

10. [x] **Espace membre — carte « Copie de mes données ».** DAL `src/app/dal/member-data-copy-dal.ts`
        (`getMyDataCopyDal`, sans cache, derrière son propre `<Suspense>`) ; action
        `src/app/[locale]/(app)/dashboard/data-copy-actions.ts` (`requestMyDataCopyAction`, `retryMyDataCopyAction` :
        `requireCurrentTenantDal`, `requireActionAuth`, façade, `after(result.run)`, `revalidatePath`,
        `getTranslations('MemberDataCopyCard.errors')`) ; composants
        `src/components/features/member-data-copy/` : `my-data-copy-card.tsx` (M1 couverture + mention s24,
        M2 proche / compte mixte, M3, M4 avec « Téléchargée le », M5, expirée), bouton client
        (« Demande en cours… », désactivé, largeur conservée), `my-data-copy-skeleton.tsx` (M6). Placée
        dans `member-space.tsx` juste avant la carte de sécurité, états « complet » et « sans parcelle »
        seulement. Composants du design system uniquement (`card`, `badge`, `dl`, `alert` succès/destructive/
        muted + `Info`, `button` `outline`, `skeleton`) ; lien « écrire au bureau » vers la page Contact.
        Libellés `MemberDataCopyCard`. **Vérif** : tests de composant (M1 à M6 + expirée, dates
        `jj/mm/aaaa à hh:mm`, taille en Mo, fiche en délai « vendue le … : seulement les données d'avant la
        vente », aucune liste de fiches pour un proche) ; tests d'action (succès → `after`, déjà en
        préparation → message sans `after`, refus) ; `member-space.test.tsx` mis à jour sciemment (carte
        présente dans les deux états, absente sans fiche).

11. [x] **Bureau — carte « Copie des données » de la fiche.** DAL `getMemberDataCopyPanelDal(profileId,
        page)` + garde `canProduceMemberDataCopyDal` ; actions dans
        `src/app/[locale]/(bureau)/bureau/proprietaires/[id]/data-copy-actions.ts`
        (`requestMemberDataCopyAction`, `retryMemberDataCopyAction`, `recordMemberDataCopyDeliveryAction`) ;
        composants `member-data-copy-card.tsx` (B1 à B4, B6, B7, expirée ; couverture D4 ; « Vérifiez
        l'identité… »), `member-data-copy-request-form.tsx` (RHF + Zod client `member-data-copy-validation.ts`
        traduit : `DateField` « Demande reçue le » pré-rempli au jour de Paris par `calendarDayOf`,
        `radio-group` « Courrier » / « En personne », résumé d'erreurs ancré, erreurs serveur rendues — B2),
        `member-data-copy-delivery-dialog.tsx` (B5 : date + mode, `dialog` ancré en bas sous 640 px),
        `member-data-copy-history.tsx` (table + cartes empilées sous 640 px, 25 par page, « Précédent /
        Suivant », vide écrit), skeleton (B8). Carte placée après « Notes et échanges » dans
        `member-profile-detail.tsx`, **non lue ni rendue** sans `member.data.copy` (patron de la garde
        `member.note.manage`). Libellés `MemberDataCopyPanel`. **Vérif** : tests de composant (états, carte
        absente sans le droit, aucune donnée lue dans ce cas, couverture multi-fiches et sans compte,
        historique avec une copie en ligne « téléchargée ») ; tests de validation (date future, invalide,
        remise avant réception) ; tests d'action (succès → `after`, refus, erreurs de saisie) ;
        `member-profile-detail.test.tsx` et `proprietaires/[id]/page.test.tsx` mis à jour sciemment.

12. [x] **ADR, documentation et contrôles.** `docs/decisions/088-copie-membre-portee-par-titulaire-et-registre-de-portee.md`
        (D1 à D4, D8, D11, choix 9, 10, 12, 13 : titulaire et non fiche liée, registre défaut fermé,
        ensembles de clés liés, coupure de vente, fil s24, options rejetées : `getMyAccessibleProfiles`,
        filtre générique `member_profile_id in (…)`, second moteur, DAO à vues partielles) et
        `docs/decisions/089-copie-membre-trace-par-demande-cycle-de-vie-et-livraison.md` (D5 à D7, D9,
        choix 1 à 8 : une ligne par demande et non une ligne par membre, instantané `uuid[]` sans FK,
        livraison, remplacement, relance, sous-répertoire, nature `member_notification`). Format MADR
        (`templates/adr.md`). `docs/architecture.md` (section export : copie de membre, ADR 088/089) ;
        `docs/design-system.md` (manques 1 à 6 du design : état « Remise », statut saisi avec sa date,
        nature `member_notification` au §5.4, bouton dans le gabarit de notification §5.5, ordre des cartes
        de l'espace). `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm check:rules`, `pnpm test --run` verts.
        **Vérif** : contrôles verts (voir « Test strategy » pour le montage 9p) ; e2e de la tâche 1 vert en CI.

## Files touched

- Modèle / migrations : `src/db/models/member-data-copy-model.ts`, `src/db/models/db.ts`,
  `drizzle/migrations/0098_*.sql` (généré) + `0099_member_data_copy_rls.sql` (`--custom`), journal et
  snapshots générés ; `src/db/member-data-copy-model.test.ts`, `src/db/member-data-copy-scope-sources.test.ts`.
- Persistance : `src/db/repositories/member-data-copy-repository.ts`,
  `src/db/repositories/member-data-copy-source-repository.ts` (+ tests).
- Bibliothèques : `src/lib/data-export/readme-builder.ts`, `src/lib/data-export/archive-storage.ts` (+ tests),
  `src/lib/emails/member-data-copy-ready-email.tsx` (+ test `real-i18n`).
- Services : `member-data-copy-service.ts`, `member-data-copy-build-service.ts`,
  `facades/member-data-copy-service-facade.ts`, `facades/interceptors/member-data-copy-service-logger-interceptor.ts`,
  `facades/scheduled-job-service-facade.ts`, `authorization/member-data-copy-authorization.ts`,
  `rules/member-data-copy-scope-rules.ts`, `rules/email-budget-rules.ts`, `validation/member-data-copy-validation.ts`,
  `email-service.ts`, `types/domain/member-data-copy-types.ts`, `types/domain/scheduled-job-types.ts`,
  `types/domain/email-send-types.ts`, `types/domain/action-registry-types.ts`,
  `types/domain/action-matrix-types.ts` (+ tests).
- Présentation : `src/app/dal/member-data-copy-dal.ts`, `src/app/[locale]/(app)/dashboard/data-copy-actions.ts`,
  `src/app/[locale]/(bureau)/bureau/proprietaires/[id]/{page.tsx,data-copy-actions.ts}`,
  `src/app/api/member-data-copy/[id]/route.ts`, `src/components/features/member-data-copy/*`,
  `src/components/features/member-space/member-space.tsx`,
  `src/components/features/member-profile/member-profile-detail.tsx`,
  `src/components/features/email-sending/email-sending-overview.tsx` (+ tests).
- Données et docs : `messages/fr.json`, `docs/architecture.md`, `docs/design-system.md`,
  `docs/decisions/088-…md`, `docs/decisions/089-…md`, `e2e/member-data-copy.spec.ts`.

Tests existants modifiés sciemment : `rls-inventory.test.ts` (décomptes via `docs/architecture.md`),
`readme-builder.test.ts`, `archive-storage.test.ts`, tests du registre d'actions et de la matrice, tests du
budget d'envoi et de l'écran des envois (nature + référence), `scheduled-job-service-facade` (kinds),
`member-space.test.tsx`, `member-profile-detail.test.tsx`, `proprietaires/[id]/page.test.tsx` ; si
`e2e/permissions.spec.ts` compte les actions du groupe « members », l'ajuster sciemment. Inchangés et
verts : `data-export-completeness.test.ts`, `data-export-inventory-sources.test.ts` (hors la description
ajoutée), `file-key-inventory.test.ts`, `e2e/data-export.spec.ts`, `e2e/backup-restore.spec.ts`.

## Test strategy

- **Isolation d'abord** (D13) : la spec e2e et les tests des règles de portée sont écrits à la tâche 1,
  avant tout code de production ; chaque tâche suivante part d'un test rouge.
- **Unitaires (Vitest, toujours `pnpm test --run`, jamais le mode watch)** : registre de portée contre les
  sources (chaque table forcée classée, défaut fermé, table de contrôle) ; règles de couverture (titulaire,
  proche, compte mixte, délai de grâce, fiche close, bureau) ; SQL des DAO filtrés (valeurs liées) ;
  assembleur avec DAO mockés et ZIP réel relu par `fflate` (fil s24 selon le canal, ligne hors portée →
  échec, proche → compte seul) ; README (s38 inchangé) ; services par rôle ; gestionnaires (bail, échec,
  purge qui garde la trace) ; emails et gabarit ; composants, validation, actions ; route (statuts, en-têtes,
  flux). Base mockée partout : la RLS n'est pas testable en unitaire.
- **e2e (Playwright, CI GitHub seulement — jamais en local, pas de `pnpm build` local)** : isolation sur
  l'archive produite **entre membres** (multi-parcelles, fiche à plusieurs adresses / proche, parcelle
  vendue en délai) **et entre tenants** ; accès croisé à la route et à la table ; copie complète du bureau ;
  livraison et remise tracées ; purge par le vrai planificateur ; email par l'outbox.
- **Montage 9p** : si des workers Vitest expirent sur `/workspace`, valider sur une copie en disque local
  (scratchpad) avec `node_modules` en **lien symbolique** vers `/workspace/node_modules` ; un timeout
  n'est jamais un vert. Si `tsc` ne signale que `.next/`, supprimer `routes.d.ts` et relancer. Hook
  pre-push instable : `--no-verify` seulement selon la règle de la mémoire, mention dans la PR.

## Definition of Done

- Une PR, un commit de story (+ un commit de migration au besoin), branche `feature/s40-export-membre` ;
  le commit embarque recherche, design, ce plan et les ADR 088 et 089.
- Les huit critères couverts par au moins un test ; les critères 3, 4 et 5 par l'e2e sur l'archive
  produite **et** par les règles unitaires ; le critère 8 par `data-export-completeness.test.ts` vert
  sans exclusion nouvelle.
- `member_data_copy` sous RLS forcée, classée dans `docs/architecture.md` (66/47), exportée par s38 avec sa
  description ; `getDb()` + `withTenant` partout ; aucun `withRlsBypass` nouveau, aucun usage de `asl_backup`.
- Chaque table forcée classée dans `MEMBER_COPY_TABLE_SCOPES` ; aucune ligne écrite hors portée (contrôle
  défensif qui fait échouer la génération).
- Rien en dur (ADR 010) : durée de conservation par `export.archive_retention_days` ; textes (écrans,
  README, emails, libellé d'action, natures) dans `messages/fr.json`.
- Aucune transaction tenue pendant la génération ; archive en flux sous `{DATA_EXPORT_ROOT}/{org}/member-copies/`,
  servie en flux ; emails décomptés du budget, sans lien vers le fichier.
- Aucun composant ni token inventé : manques du design consignés au design system.
- Aucune régression : export s38, s39, planificateur, budget d'envoi, espace membre, fiche du bureau,
  matrice des droits.
- Revue passée (`Ship allowed: yes`), CI verte (e2e compris). Au déploiement : rien de nouveau côté
  serveur (même `DATA_EXPORT_ROOT`, minuterie du planificateur requise pour la purge — déjà sur la liste
  « Mise en PROD »).

## Impact sur les stories suivantes

- **Toute story qui ajoute une table scopée** doit, en plus des obligations de s38/s39, la classer dans
  `MEMBER_COPY_TABLE_SCOPES` (rattachée avec sa clé, fil du bureau, ou hors copie avec motif) : le test des
  sources est rouge sinon. À noter dans son plan.
- **s41** (simulation de rôle) : sa trace devra être classée dans ce registre (probablement `accounts` par
  le compte simulé, ou hors copie avec motif).
- **Avis du conseil RGPD** sur le fil s24 en ligne : s'il l'autorise, nouvelle story (notes agentiques) —
  le registre rend le changement local (`boardThread` → `attached`).

## Taille

Douze tâches pour une complexité annoncée de 2 : **la complexité est sous-estimée** (même ordre que s38,
complexité 4) — table de trace, deux canaux, deux surfaces, registre de portée, emails. Au-delà de la
dizaine de tâches, une scission est possible :

- **s40a « copie en ligne »** : tâches 1 (scénarios a, b, d, e, f), 2 à 10, 12 — demande en ligne, trace,
  livraison au téléchargement ;
- **s40b « copie du bureau »** : tâche 11 + parties bureau des tâches 7 et 8 (droit `member.data.copy`,
  canal `mail`/`in_person`, remise, historique) + scénario e2e (c).

Recommandation : **ne pas scinder**. La table de trace, ses énumérés et ses `CHECK` portent les deux canaux
dès la migration (une seule migration), le moteur est commun, et le critère 6 est la raison d'être de la
story pour un quart des membres sans compte. Scission à faire seulement si la validation du plan l'exige.

## Correctifs de revue — tour 1 (arbitrage du 10/12/2026 : corriger avant de livrer)

Source : `docs/reviews/s40-export-membre.md` (tour 1, Max severity: major).

13. [x] **M1** — La copie complète du bureau exige `member.data.copy` **et** `member.profile.manage` **et**
        `member.note.manage`, appliqués à l'exécution dans `canProduceMemberDataCopy`, `mayOpen` (service) et
        `canProduceMemberDataCopyDal` (carte). Corriger le commentaire qui prétend que la matrice l'impose.
        Tests d'abord : Bureau avec surcharge `member.note.manage` retirée → refus de production, 404 au
        téléchargement, carte absente.
14. [x] **M2** — Aucun identifiant d'une fiche hors de l'ensemble couvert dans la copie :
        `campaign_recipient.member_profile_id` exclue de la copie (la relation reste dans
        `campaign_recipient_profile`, filtrée) ; `member_role_event.member_profile_id` vidée (ou retirée) quand
        elle est hors de l'ensemble des fiches couvertes. Tests d'abord : unitaire sur les règles + scénario e2e
        « adresse de campagne partagée par A et B » et « trace de rôle du proche sur la fiche du parent ».
15. [x] **m1** — Relance d'une copie du bureau dont la fiche a été supprimée (`subject_member_profile_id`
        NULL) : refus explicite (message traduit), plus d'`eq(uuid, '')`. Test d'abord.
16. [x] **m2** — Consigner dans l'ADR 088 que les lignes rattachées à la fiche du titulaire (questions, trace
        de rôle d'un proche) entrent dans sa copie (D3), et pourquoi.

## Correctif CI — e2e (run 131949990905, 11/12/2026)

Source : job « Tests e2e (build de production) » de la PR 105 ; `docs/logs/` n'est pas embarqué.

17. [x] **Fixture `member_document`** (`e2e/member-data-copy.spec.ts:248-256`) : Postgres refuse
        l'insertion (« inconsistent types deduced for parameter $1 ») parce que `$1` et `$2` remplissent des
        colonnes uuid **et** sont castés `$1::text` / `$2::text` dans le `file_key`. Écrire
        `$1::uuid::text` et `$2::uuid::text` (un seul type déduit par paramètre), sans autre changement de
        la fixture ni des assertions. Les 4 tests suivants du `describe` sériel n'avaient pas tourné : la
        CI est la seule vérification (e2e jamais en local). Vérifier `pnpm lint` et `tsc` sur le fichier.
