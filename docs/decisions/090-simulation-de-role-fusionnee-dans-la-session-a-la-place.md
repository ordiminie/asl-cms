# ADR 090 — La simulation de rôle (s41) est livrée comme un complément de la session à la place d'un compte (s48)

- Status: accepted
- Date: 2026-12-14
- Scope: story s41-simulation-role

## Context

s41 demandait au SuperAdmin de « consulter le site avec le rôle d'un utilisateur d'une association »
pour reproduire un problème signalé par le bureau, sans lui demander ses accès (PRD, `docs/prd.md:52`
et ligne de périmètre `docs/prd.md:102`). Entre-temps, s48 (ADR 041, ADR 042) a livré la session
**à la place d'un compte** : bannière permanente, sortie depuis toute page, matrice s37 appliquée au
compte vu, trace `impersonation_event` exportée, attribution par `effectiveAuthor`. La recherche de
s41 (`docs/research/s41-simulation-role.md`) établit que s48 couvre les critères 2, 3, 5 et 6, et
partiellement les critères 1, 4 et 7 :

- le rôle du compte vu n'est pas copié dans la trace : il ne se déduit que du rôle courant, qui a pu
  changer depuis (critère 4) ;
- pendant la session, `canEditSuperAdminOnlySettingsService` (`association-settings-service.ts:155-163`)
  ouvre encore les réglages `editableBy: 'super_admin'` (ADR 053, décision 7) : le SuperAdmin n'a pas
  « exactement » les droits du compte vu (critère 1) ;
- la dette déclarée par l'ADR 041 §5 reste : plusieurs colonnes d'auteur enregistrent le compte vu
  (critère 7).

Une simulation « sans personne derrière » (option C de la recherche) coûtait 3 à 4 en complexité :
compte simulé substitué dans `getAuthUser`, colonne de session, table de trace, espace membre vide,
écritures de membre au nom du SuperAdmin. Un compte synthétique par rôle faussait le décompte des
comptes capables, recevait les emails du bureau et ne pouvait pas être `owner` (Présidence unique).

L'utilisatrice a arbitré le 14/12/2026 : **option B, fusion légère dans s48**.

## Decision

s41 n'ajoute ni écran, ni table, ni mode de session. Elle complète s48 sur trois points, et la ligne
« Simulation de rôle SuperAdmin » du périmètre est déclarée couverte par s48 ainsi complétée.

1. **Le choix « par rôle » se fait en choisissant un titulaire** de ce rôle dans l'écran SuperAdmin
   des membres (chemin unique de l'ADR 041). Simuler un rôle **sans titulaire** reste hors périmètre,
   et c'est assumé.
2. **La trace porte le rôle.** `impersonation_event` reçoit une colonne nullable `target_role`, du
   type existant `organization_role` (`member | board | owner`), copiée de l'appartenance du compte vu
   à l'association au moment où la ligne est écrite : à l'ouverture (`opened`, valeur de référence)
   et à la sortie (`closed`, le rôle a pu changer pendant la session). Les lignes antérieures restent
   à `NULL` : aucun rattrapage, le rôle d'alors n'est pas connu. Migration générée par
   `pnpm db:generate`. La table n'est pas nouvelle : RLS, classement, export (s38, le moteur lit les
   colonnes au catalogue), complétude (s39) et portée de copie (s40, `attached` par
   `target_user_id`) ne changent pas.
3. **Pendant la session, exactement les droits du compte vu.** `canEditSuperAdminOnlySettingsService`
   ne rend vrai que pour un compte `super_admin` connecté sous son propre compte. La décision 7 de
   l'ADR 053 est remplacée sur ce point : une session à la place d'un compte ne modifie plus les
   réglages réservés. Le SuperAdmin garde un chemin (règle transverse de s48) : revenir à son compte.
   Les autres lecteurs de `impersonator` / `impersonatedBy` ont été relus un à un : ils attribuent
   une trace, refusent une écriture sensible, affichent la barre ou ouvrent la session ; aucun ne
   donne un droit. Un test de sources fige cette liste : un nouveau lecteur est un point d'arrêt de
   revue.
4. **L'attribution est soldée (ADR 041 §5), par colonne :**

   | Colonne                                                   | Écrivain(s)                                                           | Traitement                                                                                                                                                            |
   | --------------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | `organization_setting.updated_by`                         | réglages, page d'accueil, bandeau d'alerte, pied de page (navigation) | **auteur effectif** (`effectiveAuthor(...).authorUserId`), sans colonne « pour le compte de »                                                                         |
   | `action_permission_override.updated_by`                   | matrice des droits (s37b, postérieure à l'ADR 041, même nature)       | auteur effectif, sans colonne                                                                                                                                         |
   | `data_export.requested_by_user_id`                        | demande d'export (s38)                                                | auteur effectif, sans colonne ; l'email « export prêt » part donc au SuperAdmin, et la carte affiche son nom                                                          |
   | `member_data_copy.requester_user_id`, canal du bureau     | copie produite par le bureau (s40)                                    | auteur effectif, sans colonne ; même conséquence pour l'email                                                                                                         |
   | `member_data_copy.delivered_by_user_id`, remise du bureau | « Marquer comme remise » (s40)                                        | auteur effectif, sans colonne                                                                                                                                         |
   | `member_data_copy.requester_user_id`, canal `online`      | demande en ligne du membre                                            | **inchangé** : c'est la clé de la personne concernée (portée des fiches, seul compte qui télécharge), pas un auteur. Qui a agi : `impersonation_event`                |
   | `member_data_copy.delivered_*`, livraison `download`      | premier téléchargement en ligne                                       | **non écrit pendant une session à la place** : la livraison prouve que le membre a reçu sa copie (délai légal) ; un téléchargement par le SuperAdmin ne la prouve pas |
   | `member_profile_email.added_by_user_id`                   | « mes adresses » du membre                                            | **inchangé** : clé fonctionnelle de l'activation d'une attente (ADR 056 §5, l'auteur doit rester relié à la fiche) ; un SuperAdmin ne l'est jamais                    |
   | `posts.authorid`                                          | blog hérité (`post-service.ts:127`)                                   | **inchangé** : hors produit, aucun écran ni appelant (`docs/architecture.md`, classement) ; la colonne porte la propriété CASL, pas une trace                         |
   | actualités (`news`)                                       | `news-service.ts`                                                     | **rien à solder** : la table n'a aucune colonne d'auteur (ADR 023). « `authorId` des actualités » (ADR 041 §5) désignait en réalité `posts`                           |

   **Pas de colonnes `on_behalf_of_*` sur ces tables.** Les colonnes soldées sont des colonnes d'état
   (« dernier à avoir écrit »), écrasées à l'écriture suivante, jamais un historique ; elles ne sont
   lues par aucun écran sauf le nom du demandeur d'un export ou d'une copie. Le « pour le compte de »
   reste lisible dans `impersonation_event` : un SuperAdmin n'a qu'une session à la place à la fois
   (pas d'enchaînement, ADR 041), bornée par sa ligne `opened` et sa durée (ADR 042), avec désormais
   le rôle vu. Les tables d'historique (`member_role_event`, `incident_report_event`, `member_note`,
   `campaign`) gardent leurs colonnes de s48.

5. **Aucun nouvel usage de `withRlsBypass()`.** La session à la place passe par `withTenant` du
   domaine, comme s48. Les ADR 002 (l. 19 et 43) et 014 (l. 82-85), qui réservaient la porte dérobée
   « au provisioning et à la simulation de rôle s41 », ne la réservent plus qu'au provisioning et aux
   usages déjà listés : s41 n'en a pas eu besoin. De même, l'ADR 080 (l. 111 : « s41 simulera un rôle
   avec la même règle pure ») est satisfaite par le compte vu de s48, et les ADR 087 (l. 70) et 088
   (l. 92), qui attendaient une table de trace de s41, sont sans objet : la trace est
   `impersonation_event`, déjà exportée et classée.

## Considered options

- **A — Retirer s41, couverte par s48** — rejeté : le rôle ne serait pas tracé, les réglages réservés
  resteraient ouverts pendant la session, et la dette d'attribution resterait déclarée.
- **C — Simulation de rôle distincte, sans personne derrière** — rejeté : complexité 3-4 pour un gain
  limité aux rôles sans titulaire ; espace membre vide pour `member` ; écritures de membre créant des
  lignes au nom du SuperAdmin ; substitution du compte dans `getAuthUser` transverse (65 appels de
  `canPerformAction`), où un oubli rendrait les pleins pouvoirs en pleine simulation.
- **Compte synthétique par rôle** — rejeté : il compterait comme compte capable (ADR 039), recevrait
  les emails du bureau et consommerait le budget Brevo, exigerait une adresse, ne pourrait pas être
  `owner` (Présidence unique), et apparaîtrait dans les listes, l'export et les décomptes.
- **Colonnes `on_behalf_of_*` sur chaque colonne soldée** — rejeté : quatre tables d'état touchées
  (dont `organization_setting`, lue partout), une migration et un DAO de plus par table, pour un
  « pour le compte de » que l'écriture suivante efface et que `impersonation_event` donne déjà.
- **Remplacer aussi la clé du demandeur en ligne et l'auteur d'une adresse** — rejeté : ce sont des
  clés fonctionnelles ; y mettre le SuperAdmin casserait la copie (portée, téléchargement) et
  l'activation des adresses.
- **Garder les réglages réservés ouverts pendant la session** (ADR 053 §7) — rejeté par l'arbitrage :
  « exactement les droits du rôle vu ».

## Consequences

- Plus facile : la trace dit qui, pour qui, dans quel rôle ; toute écriture faite pendant une session
  à la place est attribuée au SuperAdmin ou n'est pas écrite (livraison en ligne) ; la liste des
  lecteurs de l'imitateur est figée par un test.
- Plus difficile : un SuperAdmin qui veut régler la limite d'envoi pendant une session doit d'abord
  revenir à son compte. L'email « export prêt » ou « copie prête » d'une demande faite à la place
  d'un membre du bureau part au SuperAdmin, pas au compte vu.
- À surveiller : un nouvel écrivain d'une colonne d'auteur doit passer par `effectiveAuthor`, en
  lisant `getActingContext()` **avant** `withTenant` (la session passe par le pool que le scope
  retient). Un nouveau lecteur de `impersonator` fait échouer le test de sources tant qu'il n'est pas
  classé.
- Limite assumée, inchangée : un rôle sans titulaire ne se simule pas ; un compte dont toutes les
  fiches sont closes reste ouvrable à sa place (`canOpenSessionOn`, option `impersonated`) : c'est
  l'ouverture de s48 (« une action qu'il ne peut plus faire »), pas un droit dans la session, et son
  espace membre y est vide.
- La ligne du PRD (`docs/prd.md:102`) n'est pas modifiée : le besoin qu'elle décrit reste vrai et
  est couvert. `docs/stories.md` (s41) consigne la fusion et les critères reformulés.
