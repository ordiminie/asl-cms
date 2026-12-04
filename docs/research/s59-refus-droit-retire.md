# Research — Story s59-refus-droit-retire

> Recherche du 4 décembre 2026, sur `main` à `2f081659`. Tout ce qui suit a été lu dans le code,
> pas dans la documentation. `docs/reviews/stories.md` dit `Stories ready: yes`.

## Target story

**s59-refus-droit-retire** — Dire au Bureau qu'un droit lui est retiré, et à qui le demander
(`docs/stories.md:4424`, complexité 2, dépend de s37a et s37b).

Un membre du Bureau privé d'une action du registre lit aujourd'hui, à l'adresse directe de la page,
« Cette page est réservée au bureau de l'association » puis « adressez-vous à un membre du bureau ».
C'est faux : il est au Bureau, et seule la présidence peut lui rendre le droit. Origine : mineur 1 de
`docs/reviews/s37b-ecran-droits-par-role.md:63`, déjà noté au design de s37b (`docs/designs/s37b-ecran-droits-par-role.md:226-227`).

Critères d'acceptation :

1. Sur toute page du back-office gardée par une action du registre (s03b, s37a), un membre du Bureau à
   qui l'action est retirée voit un refus qui dit que le droit n'est pas ouvert à son rôle et qu'il peut
   s'adresser à la présidence. Il ne lit plus « réservée au bureau » ni « adressez-vous à un membre du
   bureau ».
2. Le refus de rôle du layout reste inchangé : une personne hors du Bureau garde le refus actuel
   (`BureauAccessDenied` par défaut, `MemberSpaceAccessDenied` pour un simple membre), testé.
3. Le refus garde la barre latérale et propose un retour vers une page accessible au rôle ; l'écran des
   droits (s37b) garde son texte dédié.
4. Textes dans `messages/fr.json` ; un seul texte « droit retiré » pour toutes les pages gardées par une
   action, aucun texte par page.
5. e2e : la présidente retire un droit au Bureau depuis `/bureau/droits` ; le compte Bureau, à
   l'adresse directe de la page, lit le nouveau refus.

Notes de la story : aucun composant nouveau ; le libellé se tranche au design, sur le modèle de
`BureauPermissionsPage.denied` ; ne pas toucher à la décision d'autorisation (`canPerformAction`,
gardes des pages) ; « les tests d'autorisation existants restent verts sans modification » (voir
pièges : plusieurs tests **de rendu** assertent l'ancien texte).

## Current state of the code

### Le composant de refus — `src/components/features/association/bureau-access-denied.tsx`

Composant serveur-compatible (pas de `'use client'`), `useTranslations(namespace)`.

```ts
type BureauAccessDeniedProps = {
  namespace?:
    | 'BureauIdentityPage.denied'
    | 'BureauMemberAnnualImport.denied'
    | 'BureauWaterReadingImport.denied'
    | 'BureauPermissionsPage.denied'
  backHref?: string
}
export function BureauAccessDenied({
  namespace = 'BureauIdentityPage.denied',
  backHref = '/',
}: BureauAccessDeniedProps = {})
```

Rendu : `<div>` centré → `<h1>` `t('title')` (serif 34 px) → `<p>` `t('description')` →
`Button asChild variant="outline"` + `next/link` `href={backHref}` libellé `t('back')`. Trois clés lues
par namespace : `title`, `description`, `back`. Aucune barre latérale dans le composant lui-même : elle
vient du layout quand le refus est rendu par une page. Le JSDoc dit encore « Sans barre laterale
d'administration » (vrai pour le layout seulement).

### `src/components/features/association/member-space-access-denied.tsx`

`MemberSpaceAccessDenied()` — aucune prop. Namespace fixe `MemberSpacePage.denied` (`title`,
`description`, `back`), bouton `default` avec `ArrowLeft`, lien en dur vers `/dashboard`.

### Textes actuels (`messages/fr.json`)

| Namespace | Ligne | `title` | `description` | `back` |
| --- | --- | --- | --- | --- |
| `BureauIdentityPage.denied` | 2102 | « Cette page est réservée au bureau de l'association » | « Si vous pensez devoir y accéder, adressez-vous à un membre du bureau. » | « Revenir à l'accueil » |
| `BureauPermissionsPage.denied` | 2468 | « Cette page ne vous est pas accessible » | « Le réglage des droits par rôle ne vous est pas ouvert. Pour qu’un droit vous soit ouvert, adressez-vous à la présidence de l’association. » | « Revenir aux pages » |
| `MemberSpacePage.denied` | 4483 | « Cette page ne vous est pas accessible » | « Elle est réservée au bureau de l’association. » | « Revenir à mon espace » |
| `BureauMemberAnnualImport.denied` | 6145 | « Cette page ne vous est pas accessible » | « La mise à jour des coordonnées depuis le fichier de l’année est réservée à la présidence de l’association. Pour corriger une fiche, ouvrez-la depuis la liste des propriétaires. » | « Revenir aux propriétaires » |
| `BureauWaterReadingImport.denied` | 6287 | « Cette page ne vous est pas accessible » | « L’import des relevés d’eau est réservé aux rôles choisis par l’association. Pour consulter une fiche, ouvrez-la depuis la liste des propriétaires. » | « Revenir aux propriétaires » |

Ce sont les cinq seuls `"denied"` du fichier. `BureauIdentityPage.denied` est le seul en apostrophes
**droites** ; les quatre autres sont en apostrophes typographiques (’).

### Le layout — `src/app/[locale]/(bureau)/layout.tsx`

`BureauShell` lit en parallèle `requireCurrentTenantDal()`, `canAccessCurrentBureauDal()`,
`isPlainMemberOfCurrentAssociationDal()`. Si `!allowed` : `<main>` **sans** `SidebarProvider` ni barre,
`plainMember ? <MemberSpaceAccessDenied /> : <BureauAccessDenied />` (ligne 52).

- `canAccessCurrentBureauDal` → `canAccessBureauService` (`association-identity-service.ts:241`) →
  `canManageAssociation(authUser, orgId)` (`authorization/association-authorization.ts:22`) : **rôle**,
  pas action. SuperAdmin → `true` ; sinon adhésion à l'organisation avec un rôle de `BOARD_ROLES`
  (présidence ou Bureau).
- Reçoit donc le défaut `BureauAccessDenied` : un compte connecté sans adhésion Bureau/présidence à
  l'association du domaine **et** qui n'est pas simple membre de celle-ci (ex. compte d'une autre
  association, compte sans association). Un SuperAdmin ne le reçoit jamais (`allowed` vrai).
- Si `allowed` : `getCurrentBureauRightsDal()` → `BureauSidebar allowedActions=…`, puis
  `SidebarInset` > `<main>{children}</main>`. **Toute page rendue sous ce layout garde donc la barre
  latérale**, refus compris.

### Qui peut atteindre un refus de page

Le layout n'admet que présidence, Bureau et SuperAdmin. Dans `canPerformAction`, le SuperAdmin passe
toujours ; dans `isActionAllowedForTenant`, `owner` passe toujours sur une action déclarée. **Un refus
d'action rendu par une page n'est donc atteignable que par le rôle `board`** (seule exception
théorique : surcharge chargée pour une autre organisation que celle demandée, voir pièges). Aucune
page n'ajoute une condition de module, de SuperAdmin ou d'existence avant `<BureauAccessDenied />` : les
ressources absentes passent par `notFound()` (18 appels sous `bureau/`), **après** la garde.

### Inventaire des 53 occurrences de `<BureauAccessDenied` sous `src/`

Toutes sous `src/app/[locale]/(bureau)/` (aucune ailleurs hors tests). Chemins relatifs à
`src/app/[locale]/(bureau)/`. Toutes les DAL `canManageCurrent…Dal` / `canImportCurrent…Dal` lisent le
tenant puis appellent un service qui fait `canPerformAction(authUser, orgId, ActionIdConst.X)` (vérifié
un par un, voir « Verified APIs »). Cause « action » = refus d'action du registre.

| Fichier:ligne | Garde | Action du registre | Cause | Namespace actuel |
| --- | --- | --- | --- | --- |
| `layout.tsx:52` | `canAccessCurrentBureauDal` | — (rôle) | **Rôle** | défaut (`BureauIdentityPage.denied`) |
| `bureau/actualites/page.tsx:56` | `canManageCurrentNewsDal` | `news.manage` | action | défaut |
| `bureau/actualites/[id]/page.tsx:57` | `canManageCurrentNewsDal` | `news.manage` | action | défaut |
| `bureau/alerte/page.tsx:55` | `canManageCurrentSiteAlertDal` | `site.alert.manage` | action | défaut |
| `bureau/analyses-eau/page.tsx:79` | `canManageCurrentWaterAnalysisDal` | `water.analysis.manage` | action | défaut |
| `bureau/analyses-eau/nouvelle/page.tsx:47` | idem | `water.analysis.manage` | action | défaut |
| `bureau/analyses-eau/[id]/page.tsx:66` | idem | `water.analysis.manage` | action | défaut |
| `bureau/campagnes/page.tsx:61` | `canManageCurrentCampaignsDal` | `campaign.manage` | action | défaut |
| `bureau/campagnes/nouvelle/page.tsx:76` | idem | `campaign.manage` | action | défaut |
| `bureau/campagnes/[id]/page.tsx:99` | idem | `campaign.manage` | action | défaut |
| `bureau/envois/page.tsx:61` | idem | `campaign.manage` | action | défaut |
| `bureau/invitations/page.tsx:68` | idem | `campaign.manage` | action | défaut |
| `bureau/relances/page.tsx:60` | idem | `campaign.manage` | action | défaut |
| `bureau/documents/page.tsx:82` | `canManageCurrentSharedDocumentsDal` | `shared.document.manage` | action | défaut |
| `bureau/documents/categories/page.tsx:62` | idem | `shared.document.manage` | action | défaut |
| `bureau/documents/nouveau/page.tsx:53` | idem | `shared.document.manage` | action | défaut |
| `bureau/documents-nominatifs/page.tsx:85` | `canManageCurrentMemberDocumentsDal` | `member.document.manage` | action | défaut |
| `bureau/documents-nominatifs/categories/page.tsx:62` | idem | `member.document.manage` | action | défaut |
| `bureau/documents-nominatifs/lot/page.tsx:53` | idem | `member.document.manage` | action | défaut |
| `bureau/droits/page.tsx:58` | `canManageCurrentPermissionsDal` | `association.permissions.manage` | action (texte dédié s37b) | `BureauPermissionsPage.denied`, `backHref='/bureau/pages'` |
| `bureau/groupes/page.tsx:63` | `canManageCurrentRecipientGroupsDal` | `campaign.group.manage` | action | défaut |
| `bureau/groupes/[id]/page.tsx:61` | idem | `campaign.group.manage` | action | défaut |
| `bureau/identite/page.tsx:60` | `canManageCurrentAssociationIdentityDal` | `association.identity.update` | action | défaut |
| `bureau/le-bureau/page.tsx:57` | `canManageCurrentBoardMembersDal` | `board.member.manage` | action | défaut |
| `bureau/le-bureau/nouveau/page.tsx:43` | idem | `board.member.manage` | action | défaut |
| `bureau/le-bureau/[id]/page.tsx:62` | idem | `board.member.manage` | action | défaut |
| `bureau/messages/page.tsx:63` | `canManageCurrentContactMessagesDal` | `contact.message.read` | action | défaut |
| `bureau/messages/[id]/page.tsx:61` | idem | `contact.message.read` | action | défaut |
| `bureau/modeles-documents/page.tsx:80` | `canManageCurrentDocumentTemplatesDal` | `document.template.manage` | action | défaut |
| `bureau/modeles-documents/nouveau/page.tsx:46` | idem | `document.template.manage` | action | défaut |
| `bureau/modeles-documents/[id]/page.tsx:75` | idem | `document.template.manage` | action | défaut |
| `bureau/modeles-documents/lot/page.tsx:74` | `…DocumentTemplatesDal` **et** `…MemberDocumentsDal` | `document.template.manage` + `member.document.manage` | action (garde conjointe) | défaut |
| `bureau/navigation/page.tsx:64` | `canManageCurrentSiteNavigationDal` | `site.navigation.manage` | action | défaut |
| `bureau/page-accueil/page.tsx:56` | `canManageCurrentHomePageDal` | `site.home.manage` | action | défaut |
| `bureau/pages/page.tsx:54` | `canManageCurrentPagesDal` | `page.manage` | action | défaut |
| `bureau/pages/[id]/page.tsx:57` | idem | `page.manage` | action | défaut |
| `bureau/proprietaires/page.tsx:102` | `canManageCurrentMemberProfilesDal` (les 3 autres DAL lues en parallèle ne gardent pas) | `member.profile.manage` | action | défaut |
| `bureau/proprietaires/nouveau/page.tsx:61` | `canManageCurrentMemberProfilesDal` | `member.profile.manage` | action | défaut |
| `bureau/proprietaires/[id]/page.tsx:132` | idem | `member.profile.manage` | action | défaut |
| `bureau/proprietaires/[id]/vente/[parcelId]/page.tsx:81` | idem | `member.profile.manage` | action | défaut |
| `bureau/proprietaires/[id]/documents/generer/page.tsx:76` | `…DocumentTemplatesDal` **et** `…MemberProfilesDal` | `document.template.manage` + `member.profile.manage` | action (conjointe) | défaut |
| `bureau/proprietaires/[id]/documents/nouveau/page.tsx:68` | `…MemberDocumentsDal` **et** `…MemberProfilesDal` | `member.document.manage` + `member.profile.manage` | action (conjointe) | défaut |
| `bureau/proprietaires/[id]/factures/nouvelle/page.tsx:70` | `…MemberInvoicesDal` **et** `…MemberProfilesDal` | `member.invoice.manage` + `member.profile.manage` | action (conjointe) | défaut |
| `bureau/proprietaires/[id]/factures/[invoiceId]/page.tsx:78` | idem | `member.invoice.manage` + `member.profile.manage` | action (conjointe) | défaut |
| `bureau/proprietaires/mise-a-jour/page.tsx:59` | `canImportCurrentMemberContactsDal` | `member.contact.import` | action (texte dédié s56) | `BureauMemberAnnualImport.denied`, `backHref=MEMBER_PROFILES_PATH` |
| `bureau/proprietaires/releves-eau/page.tsx:58` | `canImportCurrentWaterReadingsDal` | `water.reading.import` | action (texte dédié s17) | `BureauWaterReadingImport.denied`, `backHref=MEMBER_PROFILES_PATH` |
| `bureau/questions/page.tsx:63` | `canManageCurrentMemberQuestionsDal` | `question.manage` | action | défaut |
| `bureau/questions/sujets/page.tsx:63` | idem | `question.manage` | action | défaut |
| `bureau/questions/[id]/page.tsx:51` | idem | `question.manage` | action | défaut |
| `bureau/reglages/page.tsx:65` | `canManageCurrentAssociationSettingsDal` | `association.settings.update` | action | défaut |
| `bureau/signalements/page.tsx:60` | `canManageCurrentReportsDal` | `report.manage` | action | défaut |
| `bureau/signalements/categories/page.tsx:57` | idem | `report.manage` | action | défaut |
| `bureau/signalements/[id]/page.tsx:54` | idem | `report.manage` | action | défaut |

Décompte : **53** = 1 refus de **rôle** (layout) + **52** refus d'**action**, dont 3 avec texte dédié
(`droits`, `proprietaires/mise-a-jour`, `proprietaires/releves-eau`) et **49 sans namespace** (44 à
action unique, 5 à garde conjointe de deux actions). Aucun `<BureauAccessDenied />` de page ne couvre une
autre cause que l'action (ni module, ni ressource absente, ni SuperAdmin). Les seules pages où un même
refus couvre **plusieurs causes** sont les 5 gardes conjointes : le refus ne dit pas laquelle des deux
actions manque — sans importance pour un texte générique « droit pas ouvert à votre rôle ».

Le namespace par défaut `BureauIdentityPage.denied` sert donc aujourd'hui à deux causes distinctes : le
refus de rôle du layout (critère 2 : à garder) et 49 refus d'action (critère 1 : à remplacer). Son nom
vient de s01b, où `/bureau/identite` était gardée par le rôle.

### Retour et barre latérale

- Barre latérale : conservée de fait sur tout refus de page (le layout l'a déjà rendue). L'e2e
  `permissions.spec.ts:186-187` le prouve pour `/bureau/actualites` (lien « Pages » visible, lien
  « Actualités » absent).
- `BureauSidebar` (`src/components/features/association/bureau-sidebar.tsx`) filtre ses entrées par
  `allowedActions.includes(item.actionId)` (`visibleNavGroups`, l.184-190) ; la table `NAV_GROUPS`
  (l.36) associe chaque `href` à son `actionId` mais **n'est pas exportée**.
- Retour actuel : défaut `backHref='/'` (accueil public, « Revenir à l'accueil ») ; s37b utilise une
  constante locale `DENIED_BACK_HREF = '/bureau/pages'` (`bureau/droits/page.tsx:23`) ; s56/s17 utilisent
  `MEMBER_PROFILES_PATH = '/bureau/proprietaires'`
  (`src/components/features/member-profile/member-profile-paths.ts:7`). `next.config.ts:22` redirige
  `/bureau` → `/bureau/pages` (pas de page `/bureau`).

## Anchor points

- `src/components/features/association/bureau-access-denied.tsx` — union `namespace` (où s56, s17 et
  s37b ont chacun ajouté leur namespace) et défauts `namespace`/`backHref`.
- `messages/fr.json` — namespaces `*.denied` (l.2102, 2468, 4483, 6145, 6287). Un nouveau namespace
  « droit retiré » s'y ajoute ; `BureauIdentityPage.denied` reste celui du layout.
- Les 49 pages listées ci-dessus (`return <BureauAccessDenied />` sans prop) — chacune ligne indiquée.
- `src/app/[locale]/(bureau)/layout.tsx:52` — seul appel qui doit garder le défaut actuel.
- `src/app/[locale]/(bureau)/bureau/droits/page.tsx:56-62` — modèle de refus d'action dédié (garde,
  namespace, `backHref`).
- `src/app/dal/association-identity-dal.ts:41` `getCurrentBureauRightsDal` — liste des actions permises
  du compte, déjà lue par le layout (React `cache()` : un second appel dans la même requête est
  dédupliqué) si le retour doit viser une page réellement accessible.
- `e2e/permissions.spec.ts:166-198` — test « critères 2 et 3 » de s37b : retire `Publier les actualités`
  au Bureau puis recharge `/bureau/actualites` ; base naturelle du critère 5.

## Verified APIs / functions

- `canPerformAction(user: User | undefined, organizationId: string, actionId: string): boolean` —
  `src/services/authorization/action-registry-authorization.ts:22`. Ordre : pas d'utilisateur → `false` ;
  `SUPER_ADMIN` → `true` ; pas d'adhésion à l'org → `false` ; `user.actionOverrides` chargée pour une
  autre org → `false` ; sinon `isActionAllowedForTenant(ACTION_REGISTRY, ACTION_MATRIX, overrides,
  actionId, membership.role)`.
- `isActionAllowedForTenant(registry, matrix, overrides, actionId, role): boolean` —
  `src/services/rules/action-permission-rules.ts:75`. Action non déclarée → `false` ; `owner` → `true` ;
  sinon surcharge si la case est réglable (`board` toujours ; `member` seulement pour le groupe
  `memberSpace`), sinon défaut du registre.
- `ActionIdConst`, `ActionId`, `ACTION_REGISTRY`, `isActionAllowedForRole` —
  `src/services/types/domain/action-registry-types.ts` (l.43, 199, 201, 26). 25 actions ; `board` est
  dans les `defaultRoles` de toutes sauf `member.contact.import` et `association.permissions.manage`
  (présidence seule par défaut).
- `ACTION_MATRIX`, `ActionMatrixEntry {group, module?, requires?}`, `actionLabelKeyOf` —
  `src/services/types/domain/action-matrix-types.ts`. Aucune entrée n'a de `module` aujourd'hui.
- `getCurrentBureauRightsDal(): Promise<string[]>` — `src/app/dal/association-identity-dal.ts:41`
  (`cache()`, → `listAllowedActionsService(tenant.id)`).
- `canAccessCurrentBureauDal(): Promise<boolean>` — `association-identity-dal.ts:29` →
  `canAccessBureauService` (`src/services/association-identity-service.ts:241`) → `canManageAssociation`
  (`src/services/authorization/association-authorization.ts:22`).
- `canManageCurrentPermissionsDal()` — `src/app/dal/action-permission-dal.ts:16` : seule garde de page
  qui lit `getCurrentBureauRightsDal().includes(ASSOCIATION_PERMISSIONS_MANAGE)` au lieu d'un service.
- DAL de garde → service → action (tous vérifiés, tous `canPerformAction` après `safeParse` de l'id
  d'organisation, `false` si invalide) :
  - `canManageCurrentNewsDal` (`news-dal.ts:151`) → `canManageNewsService` (`news-service.ts:470`) → `NEWS_MANAGE`
  - `canManageCurrentSiteAlertDal` (`site-alert-dal.ts:67`) → `site-alert-service.ts:127` → `SITE_ALERT_MANAGE`
  - `canManageCurrentWaterAnalysisDal` (`water-analysis-dal.ts:115`) → `water-analysis-service.ts:535` → `WATER_ANALYSIS_MANAGE`
  - `canManageCurrentCampaignsDal` (`campaign-dal.ts:69`) → `campaign-service.ts:1029` → `CAMPAIGN_MANAGE`
  - `canManageCurrentMemberDocumentsDal` (`member-document-dal.ts:34`) → `member-document-service.ts:488` → `MEMBER_DOCUMENT_MANAGE`
  - `canManageCurrentSharedDocumentsDal` (`shared-document-dal.ts:35`) → `shared-document-service.ts:336` → `SHARED_DOCUMENT_MANAGE`
  - `canManageCurrentRecipientGroupsDal` (`recipient-group-dal.ts:50`) → `recipient-group-service.ts:76` → `canManageRecipientGroups` (`authorization/recipient-group-authorization.ts:10`) → `CAMPAIGN_GROUP_MANAGE`
  - `canManageCurrentAssociationIdentityDal` (`association-identity-dal.ts:17`) → `association-identity-service.ts:216` → `ASSOCIATION_IDENTITY_UPDATE`
  - `canManageCurrentBoardMembersDal` (`board-member-dal.ts:64`) → `board-member-service.ts:369` → `BOARD_MEMBER_MANAGE`
  - `canManageCurrentContactMessagesDal` (`contact-message-dal.ts:59`) → `contact-message-service.ts:276` → `CONTACT_MESSAGE_READ`
  - `canManageCurrentDocumentTemplatesDal` (`document-template-dal.ts:60`) → `document-template-service.ts:192` → `DOCUMENT_TEMPLATE_MANAGE`
  - `canManageCurrentSiteNavigationDal` (`site-navigation-dal.ts:93`) → `site-navigation-service.ts:376` → `SITE_NAVIGATION_MANAGE`
  - `canManageCurrentHomePageDal` (`home-page-dal.ts:87`) → `home-page-service.ts:158` → `HOME_PAGE_MANAGE`
  - `canManageCurrentPagesDal` (`page-dal.ts:112`) → `page-service.ts:421` → `PAGE_MANAGE`
  - `canManageCurrentMemberProfilesDal` (`member-profile-dal.ts:47`) → `member-profile-service.ts:277` → `MEMBER_PROFILE_MANAGE`
  - `canManageCurrentMemberInvoicesDal` (`member-invoice-dal.ts:27`) → `member-invoice-service.ts:438` → `INVOICE_MANAGE`
  - `canImportCurrentMemberContactsDal` (`member-annual-import-dal.ts:13`) → `member-annual-import-service.ts:102` → `canImportMemberContacts` (`authorization/member-contact-import-authorization.ts:11`) → `MEMBER_CONTACT_IMPORT`
  - `canImportCurrentWaterReadingsDal` (`water-reading-import-dal.ts:13`) → `water-reading-import-service.ts:70` → `canImportWaterReadings` (`authorization/water-reading-import-authorization.ts:11`) → `WATER_READING_IMPORT`
  - `canManageCurrentMemberQuestionsDal` (`member-question-dal.ts:79`) → `member-question-service.ts:361` → `QUESTION_MANAGE`
  - `canManageCurrentAssociationSettingsDal` (`association-settings-dal.ts:66`) → `association-settings-service.ts:224` → `ASSOCIATION_SETTINGS_UPDATE`
  - `canManageCurrentReportsDal` (`incident-report-dal.ts:60`) → `incident-report-service.ts:453` → `REPORT_MANAGE`
- `withActionOverrides` — `src/lib/better-auth/session-action-overrides.ts:17` : la surcharge est
  chargée pour l'association **du domaine appelé** à chaque `getSession`.
- Rendu de test : `src/__tests__/customRender.tsx:8` charge le vrai `messages/fr.json` dans
  `NextIntlClientProvider` — les tests de rendu assertent donc les textes réels.

## Traps & constraints

1. **Tests unitaires qui assertent l'ancien titre sur un refus d'action** (tous via le défaut
   `BureauIdentityPage.denied`, `name: "Cette page est réservée au bureau de l'association"`, après un
   `mockResolvedValue(false)` de la DAL de garde) — ils casseront si les pages changent de namespace,
   bien que la décision d'autorisation ne change pas. 19 fichiers, chemins relatifs à
   `src/app/[locale]/(bureau)/bureau/` :
   `alerte/page.test.tsx:75`, `messages/page.test.tsx:73`, `messages/[id]/page.test.tsx:109`,
   `navigation/page.test.tsx:99`, `page-accueil/page.test.tsx:108`, `proprietaires/page.test.tsx:120`,
   `proprietaires/nouveau/page.test.tsx:62`, `proprietaires/[id]/page.test.tsx:261`,
   `proprietaires/[id]/documents/generer/page-profile-guard.test.tsx:78`,
   `proprietaires/[id]/documents/nouveau/page-profile-guard.test.tsx:73`,
   `proprietaires/[id]/factures/nouvelle/page-profile-guard.test.tsx:77`,
   `proprietaires/[id]/factures/[invoiceId]/page-profile-guard.test.tsx:82`,
   `proprietaires/[id]/vente/[parcelId]/page.test.tsx:164`, `questions/page.test.tsx:80`,
   `questions/sujets/page.test.tsx:95`, `questions/[id]/page.test.tsx:89`,
   `signalements/page.test.tsx:73`, `signalements/categories/page.test.tsx:72`,
   `signalements/[id]/page.test.tsx:89`.
   Leurs intitulés disent souvent « refuse un membre
   hors du bureau » (ex. `alerte/page.test.tsx:69`) alors qu'ils testent une garde d'action.
2. **Tests qui doivent rester tels quels** (critère 2) : `src/app/[locale]/(bureau)/layout.test.tsx:74`
   (C4, `MemberSpacePage.denied`) et `:93` (défaut `BureauIdentityPage.denied`) ;
   `src/components/features/association/bureau-access-denied.test.tsx:12-31` (rend
   `<BureauAccessDenied />` sans prop, attend le titre de rôle, `href="/"`, bouton non `bg-primary`,
   aucune `navigation`) et `:34-58` (namespace s56). `layout-rights.test.tsx` ne touche pas au refus.
   `src/app/[locale]/noindex-layouts.test.ts:39` mocke le module `bureau-access-denied` (nom
   `BureauAccessDenied`) : renommer/déplacer le composant le casserait.
   Note : `layout.test.tsx` mocke `canAccessCurrentBureauDal` en le faisant déléguer à
   `canManageCurrentAssociationIdentityDal` (l.18-25) ; les tests règlent ce dernier.
3. **e2e qui changera forcément** : `e2e/permissions.spec.ts:42` `BUREAU_DENIED_TITLE = "Cette page est
   réservée au bureau de l'association"`, attendu l.185 (test 3, Bureau privé de « Publier les
   actualités », `/bureau/actualites`). C'est précisément le cas que la story corrige ; ce test est le
   seul e2e qui attend le titre de rôle. Les autres `DENIED_TITLE` des specs (`news`, `page-cms`,
   `site-alert`, `board-members`, `home-page`, `water-analysis`, `site-navigation`, `member-notes`,
   `association-identity`, `association-settings`, `campaigns`, `member-roles`, `unpaid-reminders`…)
   visent « Cette page ne vous est pas accessible » + `Elle est réservée au bureau de l’association.` =
   refus C4 d'un simple membre par le layout : non concernés, mais **même titre** que le refus dédié de
   s37b — un nouveau texte au même titre se distingue par la description.
   La spec est en `mode: 'serial'`, avec `clearOverrides()` et promotion de `admin@gmail.com` au Bureau de
   TechCorp en `beforeAll`/`afterAll`. Les e2e ne tournent qu'en CI (build de production), pas en local.
4. **Contradiction apparente dans la story** : « les tests d'autorisation existants restent verts sans
   modification » vs critère 5 et les 19 assertions de texte ci-dessus. La décision d'autorisation ne
   change pas (les gardes, `canPerformAction` et leurs tests de service restent intacts), mais les tests
   de **rendu** de refus et `permissions.spec.ts:185` doivent changer de texte attendu.
5. **Apostrophes** : `BureauIdentityPage.denied` est en apostrophes droites (`'`) et tous les tests qui
   l'assertent aussi ; les autres `*.denied` sont en `’`. Le nouveau texte suivra le modèle
   (`BureauPermissionsPage.denied`, en `’`) : chaque assertion doit reprendre le caractère exact.
6. **Retour vers une page accessible** : aucune page du back-office n'est garantie au Bureau — toutes
   les actions `board` sont réglables, y compris `page.manage`. `/bureau/pages` (retour de s37b) peut
   lui-même être refusé ; `/` (défaut) est toujours accessible mais sort du back-office. `NAV_GROUPS`
   (`bureau-sidebar.tsx:36`) n'est pas exporté. Un retour calculé lirait `getCurrentBureauRightsDal()`
   (dédupliqué par `cache()`), mais ce choix relève du plan/design.
7. **Barre latérale** : déjà conservée pour tout refus de page ; rien à ajouter. Le JSDoc de
   `BureauAccessDenied` (« Sans barre laterale d'administration ») est périmé pour les refus de page.
8. **Pas de nouveau composant** (story, AGENTS.md § Design) : la forme existe (design system l.1501,
   « Refus d'une page du back-office, barre latérale conservée », s56) — titre + texte + lien de retour
   `outline`. Seuls un namespace et sa valeur dans l'union de props sont nouveaux.
9. **Textes « forbidden » des Server Actions** hors périmètre : `BureauIdentityPage.errors.forbidden`,
   `BureauSettingsPage.errors.forbidden`, `BureauHomePage.errors.forbidden` (« Cette action est réservée
   au bureau de l'association. ») ont le même défaut pour un Bureau privé du droit, mais la story ne
   parle que des pages ; `member-profile-detail.test.tsx:1252-1259` en asserte une variante.
10. **`pnpm check:rules`** (`scripts/check-rules.ts`) ne cite ni `BureauAccessDenied` ni les textes de
    refus ; aucune règle `.claude/rules` ne cite ces composants. `docs/architecture.md` ne les mentionne
    pas.
11. **Vitest** : `pnpm test --run` (le mode watch ne rend pas la main) ; sur le montage 9p, valider sur
    une copie en disque local si des workers expirent.
12. **Cas théorique** : `canPerformAction` refuse aussi (même présidence) si `user.actionOverrides`
    porte une autre organisation que celle demandée ; `withActionOverrides` charge toujours celle du
    domaine appelé, donc inatteignable en pratique. Un id d'organisation invalide (`safeParse`) renvoie
    aussi `false` ; le tenant vient de `requireCurrentTenantDal`, donc inatteignable aussi.

## Open questions

1. **Libellé exact** du refus « droit retiré » (titre, description, retour) : relève du design ; le
   modèle est `BureauPermissionsPage.denied`. Le titre « Cette page ne vous est pas accessible » est
   déjà partagé par 4 namespaces — le reprendre ou non ?
2. **Lien de retour** « vers une page accessible au rôle » (critère 3) : cible fixe (`/bureau/pages`,
   comme s37b, au risque d'un refus en boucle si `page.manage` est retiré ; ou `/`, qui sort du
   back-office) ou cible calculée sur les droits du compte (première entrée permise de la barre) ? Un
   libellé fixe (« Revenir aux pages ») ne convient pas à une cible calculée.
3. **Pages à texte dédié s56 et s17** (`proprietaires/mise-a-jour`, `proprietaires/releves-eau`) : la
   story n'exempte explicitement que s37b. `BureauMemberAnnualImport.denied` dit « réservée à la
   présidence » — faux si la présidence a ouvert puis refermé le droit au Bureau ? Et elle ne dit pas
   « adressez-vous à la présidence ». Les garder (texte propre, retour vers les propriétaires) ou les
   basculer sur le texte unique (critère 4 : « aucun texte propre à une page ») ?
4. **Mécanique** : nouvelle valeur passée explicitement par les 49 pages (`namespace="…"`), ou
   changement du défaut du composant avec le layout qui passe explicitement le namespace de rôle ? La
   seconde option touche 1 fichier au lieu de 49, mais change le comportement de `<BureauAccessDenied />`
   sans prop testé par `bureau-access-denied.test.tsx:12-31` (critère 2 dit « par défaut »). À trancher
   au plan.
5. **Tests de rendu à mettre à jour** (19 assertions + `permissions.spec.ts:185`) : accepté comme
   conséquence mécanique, au sens de la note « tests d'autorisation inchangés » ? À confirmer pour ne
   pas lever un mineur de revue « test existant modifié » (comme le mineur 3 de s37b).
6. **Actions jamais ouvertes au Bureau par défaut** (`member.contact.import`,
   `association.permissions.manage`) : « droit retiré » n'est pas exact pour un Bureau qui ne l'a jamais
   eu ; le texte doit rester juste dans les deux cas (« n'est pas ouvert à votre rôle » l'est).
7. **Server Actions** (« Cette action est réservée au bureau de l'association. ») : hors périmètre ici ;
   faut-il une story de suivi ?
