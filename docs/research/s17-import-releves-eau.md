# Research — Story s17-import-releves-eau

> Établie le 2 décembre 2026. Dépôt public : aucune donnée nominative, aucun numéro réel de parcelle ou
> de compteur n'est recopié ici. Les exemples de format sont fictifs (`AE 123`, `21VA000001`).

## Target story

**En tant que** membre du bureau **je veux** importer le fichier annuel des relevés de compteurs
**afin que** chaque membre retrouve sa consommation sans ressaisie. Complexité 3, dépend de s02, s12, s13.

Critères d'acceptation (docs/stories.md, l. 1687) :

1. Importer un fichier Excel/CSV valide enregistre les relevés et affiche un récapitulatif (lignes
   traitées, membres concernés, période).
2. Les lignes erronées (parcelle inconnue, valeur non numérique, index en régression, doublon) sont
   rejetées individuellement et détaillées avec leur numéro de ligne.
3. Un rapport d'erreurs est **envoyé par email** aux adresses paramétrées du tenant — une ou plusieurs —,
   pas seulement affiché ni journalisé.
4. Un relevé est rattaché au propriétaire de la parcelle à la date du relevé, pas au propriétaire actuel.
5. Réimporter le même fichier ne crée pas de doublon de relevés.

Notes de la story retenues : fichier déjà nettoyé par le bureau, le site valide et rapporte sans
corriger ; n'importe quel membre du bureau importe, le rapport part à tout le bureau ; réutiliser le
motif de s13 (« un second mécanisme d'import serait une divergence ») ; écrire d'abord le test « relevé
importé pour une parcelle vendue en cours d'année » ; livraison avant la première remise, janvier 2027.

## Le fichier source — enfin arrivé, mais en PDF

Le bloquant de la story (« ne pas coder le parseur avant réception d'un fichier exemple ») est levé,
avec une nuance qui change la donne : le fichier réel n'est **ni** un tableur **ni** un modèle
Pennylane. C'est un **PDF de 81 pages** édité par le prestataire de relevés (ista), « Relevé des
compteurs — état des consommations », daté du 12/03/2026. Il est hors git (`docs/inputs/`, ignoré).

Le PDF porte du vrai texte (pas un scan). Il a été converti en tableur pendant la recherche :
`docs/inputs/releves-eau-2026-ista.csv` (ignoré par git, données personnelles). **Décision de
l'utilisatrice, 02/12/2026** : la conversion PDF → tableur reste **hors du produit** pour l'instant ; ista
ne fournira très probablement que le PDF. s17 part de ce tableur comme fichier de référence.

### Forme du tableur de référence (CSV `;`, UTF-8 avec BOM, 386 lignes de données)

| Colonne                                 | Forme                                                      |
| --------------------------------------- | ---------------------------------------------------------- |
| `Rue`                                   | libellé de voie (regroupement du PDF)                      |
| `Parcelle`                              | `AE 123`, numéro sur **3 chiffres avec zéros** (`AH 012`)  |
| `Propriétaire`, `Occupant`              | nom seul ; différents sur 3 lignes                         |
| `Type compteur`                         | `GPA` (384), `EXT` (2)                                     |
| `N° compteur`                           | `21VA000001` — **unique sur les 386 lignes**               |
| `Index 10/01/2024` … `Index 03/02/2026` | 5 colonnes d'index entiers, la date est **dans l'en-tête** |
| `Index estimés (H)`                     | dates des index marqués « H » par ista, séparées par `, `  |
| `Consommation`                          | entier = dernier index − index précédent                   |
| `Observation`                           | texte libre d'ista, vide sur 300 lignes                    |

Contrôles faits sur le fichier réel :

- **Cohérence parfaite** : `Consommation = Index(I) − Index(I-1)` sur les 385 lignes complètes ; aucun
  index en régression.
- **Une ligne incomplète** : un compteur n'a que l'index le plus ancien (les quatre suivants vides).
- **Marque « H »** sur 238 index, dont 84 index courants ; 26 des 28 « Lecture impossible » la portent :
  très probablement un **index estimé**. Sens exact non confirmé.
- **Quatre observations récurrentes** : « Point d'eau utilisé? » (31), « Lecture impossible » (28),
  « Forte consommation » (16), « CTR peu utilise » (11).
- **Deux relevés par an** (janvier et juillet/août), pas un : la story dit « annuel ».
- **Une référence double** dans le PDF (`AI 001/002`, forme fictive).

### Rapprochement avec le fichier Pennylane (`docs/inputs/Base-adherents-utf8.csv`, celui de s13)

- **Par n° de compteur** : 375 compteurs sur 386 se retrouvent dans la `Référence Client`
  (`parcelle - compteur`) ; **11 absents** du fichier Pennylane (dont les 2 `EXT`).
- **Par numéro de parcelle** : 83 lignes n'écrivent pas la parcelle comme Pennylane pour le **même
  compteur** :
  - zéros en tête : `AH 012` (ista) contre `AH 12` (Pennylane) ;
  - parcelles jumelées : `AE 123` (ista) contre `AE 123-124` (Pennylane) ;
  - ordre inversé : `AE 124` contre `AE 125-124` ;
  - au moins une **parcelle différente** pour un même compteur (du type `AE 123` contre `AE 132`) :
    erreur de l'un des deux fichiers.
- Côté Pennylane, un compteur est porté par deux clients sur la même parcelle, et un autre par deux
  parcelles différentes (cas « deux parcelles partagent un compteur » de la mémoire de projet).

Conclusion vérifiable : **le n° de compteur est la clé de rapprochement fiable**, la parcelle ne l'est
pas sans normalisation (et même avec, l'écart `219/129` resterait).

## Current state of the code

**Aucune table de relevés n'existe.** `docs/architecture.md` (l. 367) annonce « `water_reading`
(relevé annuel importé), rattaché à la parcelle et daté » ; aucun modèle, aucune migration ne la
porte (dernière migration : `0087_chilly_black_tarantula.sql`). `water_analysis` est l'analyse de
qualité de l'eau, sans rapport.

**Il n'existe ni table `terrain` ni table `meter`.** Un terrain = une fiche `member_profile` (un client
Pennylane, s53) ; le compteur est la colonne `parcel.meter_number`.

### Le motif d'import de s13 et sa copie par s56

- **s13** (super admin, `src/app/[locale]/admin/membres-import/`) : page `withAuthAdmin`, action
  `importMembersAction`, service `importMembersService`, composants
  `src/components/features/admin/member-import/`.
- **s56** (bureau, `src/app/[locale]/(bureau)/bureau/proprietaires/mise-a-jour/`) : **le modèle à imiter
  pour s17** — tenant tiré du domaine, autorisation par le registre d'actions, page refusée par
  `BureauAccessDenied`.
- **Pas de module d'import générique** : seuls `csv-reader.ts`, `member-import-types.ts` (refus de
  fichier, limites), `member-import-rejection.ts` et le mappeur sont partagés. s56 a **recopié**
  `planImport` → `planAnnualImport`, la classe d'erreur privée de rollback, et dans l'action
  `quoteColumns`, `refusalDetail`, `failure`, `isCsvName`. Chaque story a son type de rapport, son état
  de formulaire et ses composants.
- **Aucun des deux imports n'envoie d'email.** Le rapport est éphémère (ADR 047) : rendu avec le
  résultat de l'action, jamais stocké, le journal ne reçoit que des comptages.
- **CSV seulement** : aucune bibliothèque tableur dans `package.json` (ni xlsx, ni exceljs, ni
  papaparse). ADR 047 : « À rouvrir si s17 révèle un besoin que le lecteur ne couvre pas. »
- `pdfjs-dist` (6.5.438) et `pdfkit` sont présents (pdfkit pour la génération, ADR 066) — utile si un
  jour l'import lit le PDF ; hors périmètre par décision du 02/12.

## Anchor points

- **Route** : `src/app/[locale]/(bureau)/bureau/` — un dossier par écran ; s56 sous
  `proprietaires/mise-a-jour/` (`page.tsx`, `actions.ts`, `actions.test.ts`, `page.test.tsx`,
  `error.tsx`, `loading.tsx`). Layout bureau : `src/app/[locale]/(bureau)/layout.tsx`.
- **Lecteur** : `src/lib/import/csv-reader.ts` ; le mappage de colonnes vit à côté
  (`src/lib/import/pennylane-clients-mapper.ts` est le gabarit, son en-tête annonce « s17 réutilisera
  le lecteur avec son propre mappage »).
- **Lecture datée du propriétaire** : `getParcelOwnerAtService` / `getParcelOwnerAtDao` (ci-dessous).
- **Registre d'actions** : `src/services/types/domain/action-registry-types.ts` (`ActionIdConst` l. 43,
  `ACTION_REGISTRY` l. 189).
- **Registre des réglages** : `src/services/types/domain/association-settings-types.ts`
  (`ASSOCIATION_SETTINGS_REGISTRY` l. 433) ; seed `src/db/scripts/tenant-settings-seed.ts`.
- **Email** : `sendEmailService` (point d'envoi unique) et un gabarit dans `src/lib/emails/`, sur le
  modèle de l'alerte de statut de facture (s19).
- **i18n** : namespace `BureauMemberAnnualImport` (`messages/fr.json:5915`) comme modèle ;
  `AdminMemberImport` (l. 1636) porte les phrases de refus du lecteur, que s56 relit en `tReader`.

## Verified APIs / functions

Lecture (toutes ouvertes, signatures recopiées) :

- `src/lib/import/csv-reader.ts`
  - `:15 CsvRecord = {line: number; values: string[]; wellFormed: boolean}` — en-tête = ligne 1, données
    à partir de 2.
  - `:22 CsvTable = {encoding; headers: string[]; records: CsvRecord[]}`
  - `:29 CsvReadFailure = 'empty' | 'binary' | 'no_headers' | 'unclosed_quote'`
  - `:43 normalizeHeader = (header: string): string`
  - `:156 readCsv = (bytes: Uint8Array): CsvReadResult` — UTF-8 strict, repli Windows-1252, BOM ignoré,
    séparateur `;` `,` tabulation détecté sur l'en-tête.
- `src/lib/import/pennylane-clients-mapper.ts:351 mapPennylaneClients(table: CsvTable, {mode}: PennylaneMappingOptions = {}): PennylaneMappingResult`
  — validation **écrite à la main** (`rejectionOf` l. 218, `parseLine` l. 235), pas en Zod ;
  `splitReference` (l. 117) coupe la `Référence Client` sur le dernier `-`.
- `src/services/types/domain/member-import-types.ts` : `ImportFileRefusalConst` (l. 25),
  `ImportRejectionConst` (l. 38), `ImportRejectionDTO = {line; client; reason}` (l. 76),
  `MEMBER_IMPORT_MAX_LINES = 2000` (l. 22), `MEMBER_IMPORT_MAX_FILE_BYTES = 16 Mo` (l. 170),
  `MEMBER_IMPORT_FILE_EXTENSION = '.csv'` (l. 171).
- `src/services/member-import-rejection.ts:19 rejectionOfValidation(error: ValidationParsedZodError): ImportRejection`
- `src/services/member-import-service.ts:421 importMembersService(input: ImportMembersInput): Promise<ImportMembersResult>`
  — `planImport` (l. 387) refuse le fichier entier avant toute écriture ; puis **une
  `withTenant` par fiche**, rollback par une erreur privée lancée dans le scope.
- `src/services/member-annual-import-service.ts` : `:102 canImportMemberContactsService(organizationId)`,
  `:574 importAnnualMemberContactsService(input)`, `planAnnualImport` (l. 540).
- `src/app/[locale]/(bureau)/bureau/proprietaires/mise-a-jour/actions.ts:59 importAnnualMemberContactsAction(_prevState?, formData?): Promise<MemberAnnualImportFormState>`
  — `requireActionAuth()`, `requireCurrentTenantDal()`, `organizationId: tenant.id` (jamais du formulaire).
- `src/app/dal/member-annual-import-dal.ts:13 canImportCurrentMemberContactsDal = cache(async (): Promise<boolean> => …)`

Parcelles et propriété datée :

- `src/db/models/parcel-model.ts` : `parcel` (l. 27) — `number text NOT NULL`, `meter_number text`
  nullable (migration `0039`), `UNIQUE (organization_id, number)`, **aucun index sur `meter_number`** ;
  `parcel_ownership` (l. 63) — `starts_on`, `ends_on` en `date` chaîne, période **demi-ouverte**.
- `src/db/repositories/parcel-ownership-repository.ts`
  - `:79 findOrCreateParcelTxnDao(organizationId, number, meterNumber = null)` — le compteur n'est écrit
    **qu'à la création** de la parcelle.
  - `:243 getParcelOwnerAtDao(parcelId: string, date: string)` —
    `starts_on <= date AND (ends_on IS NULL OR ends_on > date)`.
  - `:314 listOwnershipPeriodsByProfilesDao(memberProfileIds)` → `{memberProfileId, number, meterNumber, startsOn, endsOn}`.
  - **Aucune fonction ne cherche une parcelle par n° de compteur.**
- `src/services/parcel-ownership-service.ts:247 getParcelOwnerAtService(organizationId: string, parcelId: string, date: string): Promise<MemberProfileFieldsDTO | undefined>`
  — Zod, puis `requireMemberProfileManager` (action `MEMBER_PROFILE_MANAGE`), puis `withTenant`.
  Un appel **par ligne** = une vérification d'autorisation et une transaction par ligne.
- `src/services/rules/parcel-ownership-rules.ts:31 ownerAt(periods: OwnershipPeriod[], date: string): string | undefined`
  — règle pure, permet de résoudre le propriétaire de 386 lignes à partir d'une seule lecture des périodes.
- `src/services/rules/pennylane-invoice-mapping.ts` : `normalizeParcel` (l. 192) et `expandParcels`
  (l. 200) **privés** ; comparaison des compteurs en `trim().toUpperCase()` (l. 248).
- `src/services/validation/parcel-ownership-validation.ts` : `parcelNumberSchema` (l. 26, trim +
  majuscules, espaces internes conservés), `meterNumberSchema` (l. 37, trim, vide → `null`, pas de
  majuscules).

Autorisation, tenant, réglages, email :

- `src/services/authorization/action-registry-authorization.ts:18 canPerformAction(user, organizationId, actionId): boolean`
  — super admin passe toujours, sinon rôle de l'association dans `defaultRoles`.
- `ActionIdConst.MEMBER_PROFILE_MANAGE = 'member.profile.manage'` (l. 107) ;
  `MEMBER_CONTACT_IMPORT = 'member.contact.import'` (l. 186, `defaultRoles: ['owner']` l. 279) —
  précédent d'action d'import, mais **réservé à la présidence** ; s17 veut tout le bureau.
- `src/services/authorization/member-contact-import-authorization.ts canImportMemberContacts(organizationId): Promise<boolean>`
- `src/db/tenant-scope.ts` : `:122 getDb()`, `:128 withTenant<T>(organizationId, callback)`,
  `:146 withRlsBypass` (interdit ici).
- `src/app/dal/tenant-dal.ts:93 requireCurrentTenantDal(): Promise<TenantDTO>`
- Réglages : types `'email' | 'number' | 'boolean' | 'choice' | 'text'` (l. 81-130) — **pas de type
  liste d'adresses** ; `'email'` = une seule adresse (`parseEmail` l. 893). Clés existantes :
  `contact.email` (l. 194), `forage.responsable.email` (l. 195, lue nulle part hors registre),
  `billing.alert_email` (l. 341, lue par `member-invoice-service.ts:358`). **Aucune clé pour le rapport
  d'import.** Lecture : `getAssociationSettingsService(organizationId)`
  (`src/services/association-settings-service.ts:52`).
- Email : `src/services/email-service.ts:465 sendEmailService(payload, context, options?): Promise<EmailSendResult>` ;
  précédent `:1950 sendInvoiceStatusAlertEmailService({organizationId, alertId, to, locale, association, …})`
  en `nature: 'board_notification'`, `reference: {type: 'invoice_status', id}`.
  `EmailSendReferenceType = 'contact_message' | 'incident_report' | 'member_question' | 'invoice_status'`
  (`src/services/types/domain/email-send-types.ts`) — s17 devra probablement en ajouter un.
  `EmailSendResult = {status: 'sent'} | {status: 'deferred'; until} | {status: 'skipped'}` : le budget
  quotidien (s52, ADR 053, table `email_send_budget`) s'applique de lui-même, avec report au lendemain.

## Traps & constraints

- **RLS** : toute nouvelle table porte `organization_id` + policy `tenant_isolation` **forcée**, sur le
  modèle de `0030_member_profile_parcel_rls.sql` ; `src/db/rls-inventory.test.ts` échoue si la table
  n'est pas classée dans `docs/architecture.md` ni forcée dans une migration. Migration générée par
  `pnpm db:generate`, SQL RLS par `drizzle-kit generate --custom`.
- **Test d'isolation e2e** obligatoire : gabarit `e2e/water-analysis.spec.ts` (l. 563, test applicatif +
  test RLS direct) et `e2e/member-annual-import.spec.ts` (accès croisé l. 568, fixtures
  `e2e/fixtures/*.csv`). Hôtes : `localhost` = TechCorp, `127.0.0.1` = Marketing Pro. Emails vérifiés par
  `e2e/support/outbox.ts` (`newMessagesTo`). Parcelle vendue du seed : la 47 de TechCorp (Dubois → Roy)
  — **le support naturel du test « vendue en cours d'année »**.
- **Compteur non indexé et écrit seulement à la création** : un compteur changé chez ista n'atteint pas
  `parcel.meter_number` ; les 11 compteurs absents du fichier Pennylane n'existent pas en base. Une
  recherche par compteur demande un index (et sans doute une unicité à confirmer, vu le compteur porté par
  deux parcelles côté Pennylane).
- **Écarts de parcelle** : « parcelle inconnue » (critère 2) ne peut pas reposer sur une égalité de chaînes
  avec le format ista (zéros en tête, jumelées, inversées). `normalizeParcel` / `expandParcels` sont privés
  à s20 et ne gèrent pas `/`.
- **Rattachement daté** (critère 4) : la date de chaque index est **celle de la colonne**, commune à
  toutes les lignes. Le relevé est rattaché à la parcelle et daté (architecture) ; la visibilité par
  propriétaire se lit à la date (s18). Stocker le propriétaire sur le relevé ou le relire par date est un
  choix de plan (ADR 029 : « aucune colonne propriétaire actuel », ce qui n'interdit pas un propriétaire
  figé à la date des faits).
- **Idempotence** (critère 5) : les 5 colonnes se chevauchent d'une année sur l'autre (le fichier 2027
  reprendra des dates de 2025-2026). Une clé `(organization_id, compteur ou parcelle, date)` absorbe les
  réimports **et** le recouvrement entre fichiers ; un index réimporté avec une valeur différente est un
  conflit à traiter (rejet, ou correction).
- **« Index en régression »** (critère 2) se juge dans la ligne et contre le dernier relevé en base.
- **Rapport par email et données personnelles** : ADR 047 interdit de stocker ou journaliser le rapport.
  L'email aux adresses du bureau en transporterait le contenu (parcelles, noms) : à cadrer en plan
  (contenu complet, ou comptages + renvoi à l'écran).
- **Plusieurs destinataires** (critère 3) : le registre n'a qu'un type `email` à adresse unique.
  « Rien en dur » (ADR 010) interdit de coder la liste.
- **Autorisation** : « n'importe quel membre du bureau » = `defaultRoles: ['owner', 'board']`, une
  nouvelle entrée du registre d'actions (pas `MEMBER_CONTACT_IMPORT`, réservé à la présidence).
  `getParcelOwnerAtService` exige `MEMBER_PROFILE_MANAGE` : le bureau l'a, mais l'appeler 386 fois
  multiplie contrôles et transactions.
- **Le logger** est interdit dans un scope `'use cache'` ; l'intercepteur de façade est en
  `shouldLogDetails: () => false` pour les imports (données personnelles).
- **Tests unitaires sur le montage 9p** : timeouts de workers vitest possibles, valider sur une copie en
  disque local (mémoire de projet). `pnpm test --run`, jamais le mode watch.
- **Duplication s13/s56** : la story interdit un « second mécanisme ». Ajouter une troisième copie de
  `planImport` et des helpers d'action serait une divergence de plus ; les extraire est un refactor
  transverse à borner.
- **Dépôt public** : aucun fichier de test ne reprend un vrai numéro de compteur, une vraie parcelle ni un
  nom du fichier réel ; les fixtures sont fictives, à la **forme** du tableur de référence.

## Open questions

1. **Format accepté par l'import** : CSV seul (lecteur maison, ADR 047), ou aussi `.xlsx` (dépendance
   tierce, réouverture de l'ADR 047) ? La story dit « Excel/CSV » ; le tableur de référence est un CSV.
2. **Grammaire du fichier** : s17 lit-il exactement les colonnes du tableur de référence (dates portées
   par les en-têtes `Index jj/mm/aaaa`) ? C'est la conversion hors produit qui fixe ce format : à figer
   comme contrat.
3. **Clé de rapprochement** : n° de compteur (fiable sur le fichier réel) ou numéro de parcelle (ce que
   dit le critère 2, « parcelle inconnue ») ? Si compteur : que faire des 11 compteurs inconnus en base,
   et d'une parcelle du fichier qui ne correspond pas à celle du compteur en base ?
4. **Quels index importer** : les cinq colonnes (historique de deux ans, deux relevés par an) ou le seul
   index courant ? Impact sur s18 (« consommation de la période »).
5. **Index estimés « H » et observations d'ista** : conservés sur le relevé, ou ignorés ? Sens exact de
   « H » à confirmer auprès de La Fourche.
6. **Index réimporté avec une valeur différente** : rejet (« doublon ») ou correction du relevé existant ?
7. **Destinataires du rapport** : nouveau type de réglage « liste d'adresses », ou plusieurs clés `email`
   (et lesquelles par défaut : `contact.email`, `forage.responsable.email`) ? Rapport envoyé à chaque
   import, ou seulement s'il y a des rejets ?
8. **Contenu de l'email** : détail complet des lignes rejetées (données personnelles hors du site) ou
   comptages et renvoi vers l'écran ?
9. **Factorisation du motif d'import** : extraire maintenant le socle commun s13/s56 (planification,
   helpers d'action) ou rester sur une troisième spécialisation ?
10. **Ligne sans index courant** et **compteurs `EXT`** : rejet, remarque, ou import partiel ?

## Arbitrages du 2 décembre 2026 (utilisatrice, avant le design)

- **Q3 — Clé** : le **n° de compteur**. Compteur inconnu en base → ligne rejetée (c'est la « parcelle
  inconnue » du critère 2). Parcelle du fichier différente de celle du compteur → ligne importée, écart
  signalé au rapport.
- **Q4 — Index** : les **cinq colonnes** sont importées, chacune un relevé daté ; une date déjà en base
  est reconnue sans doublon.
- **Q7 — Destinataires** : **tout le bureau automatiquement**, c'est-à-dire les comptes de rôle Bureau et
  Présidence de l'association (pas de nouveau réglage). Le critère 3 (« adresses paramétrées du tenant »)
  se lit alors par les rôles de l'association, qui sont eux-mêmes paramétrés.
- **Q1 — Format** : **CSV seul**, lecteur de s13 (ADR 047 inchangé).
- Non posée, tranchée par la story : **Q6** — un index réimporté avec une autre valeur est **rejeté**
  (« fichier déjà nettoyé : le site n'a pas à corriger les données, seulement valider et rapporter »).
