# User Stories — ASL-CMS (Lp)

> Une story = une tranche livrable de bout en bout, écrite pour être exécutée par un agent.
> Format d'id : `s<numéro>-<slug-court>` — repris tel quel dans `docs/research/<id>.md`,
> `docs/designs/<id>.md`, `docs/plans/<id>.md`, `docs/reviews/<id>.md` et la branche `feature/<id>`.

## Spécification de référence

Le PRD assume le greenfield : **aucun SaaS cible à répliquer**. Là où killer-saas pointerait
normalement l'écran équivalent chez la cible, les notes agentiques pointent la section du
cahier des charges contractuel :

- `docs/Admin-MEL/cahier-des-charges-fonctionnel_V5.md` (**contractuel**, prévaut en cas de divergence) — cité `V5 §x`
- `docs/bases/cahier-des-charges-technique.md` (traduction technique interne) — cité `CDCT §x`
- `docs/prd.md` (périmètre, angle, cimetière) et `docs/decisions/001-base-technique-cms.md`

## Ordre des stories

L'ordre des ids suit les **dépendances techniques**, pas le calendrier du devis. Là où les deux
divergent, la dépendance l'emporte (arbitrage client du 6 septembre 2026) : les mois annoncés au
devis sont des jalons de livraison, et le chiffrage calendaire a été établi avant le passage au
développement agentique. Seul écart à ce jour : la GED passe avant le vote — détaillé en fin de
document.

**Exception de numérotation** : s44, s45, s46 et s47, ajoutées en fin de numérotation le 7 octobre
2026, et s46b, scindée de s46 le 13 octobre, se jouent dans cet ordre (s44 → s45 → s46 → s46b → s47),
s44 à s46b **avant s12b et avant s12d**, s47 avant s12b. Elles nettoient ce qui reste du boilerplate
avant la mise en ligne ; s46 fixe l'adresse de l'espace membre que s12d remplit, et s46b la
destination après connexion. s48, ajoutée le 28 octobre 2026, peut se jouer dès la fusion de s14.
**s52**, scindée de s26 le 11 novembre 2026, se joue **juste après s26 et avant s29 et s42**, qui en dépendent.
**s42a et s42b**, scindées de s42 le 24 novembre 2026, se jouent dans cet ordre ; ailleurs dans ce document, « s42 » désigne les deux.
**s37a et s37b**, scindées de s37 le 3 décembre 2026, se jouent dans cet ordre ; ailleurs dans ce document, « s37 » désigne les deux.
**s35a et s35b**, scindées de s35 le 4 décembre 2026, se jouent dans cet ordre ; ailleurs dans ce document, « s35 » désigne les deux.
**s53 à s57**, ajoutées le 15 novembre 2026 après les réponses de La Fourche, se jouent ainsi : s53
**après s25** et **avant s18, s19 et s33**, qui lisent « mes terrains » — s25 se joue donc avant s18 et s19 ;
s54 **après s26** (elle étend le calcul de la cible) et **avant s27, s29 et s42** ; s55 **avant s28** ; s56 après s20, s53, s54 et s55 ; s57 après s19, s32, s53 et s54.
**s58**, ajoutée le 16 novembre 2026, se joue après s33, s54 et s56.
Pour toutes les autres stories, l'ordre des ids reste l'ordre d'exécution.

## Règles transverses à toutes les stories

Ces contraintes valent pour chaque story et ne sont pas répétées à chaque fois :

- **Socle habillé** : l'application du design system au boilerplate — tokens, polices — est un **préalable au découpage, conduit hors du pipeline killer-saas** (voir
  `docs/adaptation-socle-design-system.md`). Toute story porteuse d'écran compose avec ce socle déjà
  habillé : elle ne reprend ni les tokens, ni les polices, ni les conventions d'usage des composants
  de `src/components/ui/`. Un écran qui redéfinit une couleur, une taille de cible ou un rayon est un
  échec de review. Ce n'est pas une dépendance de story, donc rien n'apparaît dans la colonne
  « Dépend de » — c'est l'état du dépôt au moment où s01 démarre, et c'est le `/ks-research` de s01
  qui le vérifie (voir ses notes). **Thème** : le produit s'affiche en clair seul, forcé par s45
  (ADR qui remplace l'ADR 012) ; les classes `dark:` et le bloc `.dark` restent dans le code mais
  sont inertes — ne pas en ajouter dans une nouvelle story d'écran.
- **Multi-tenant** : toute table métier créée après s01 porte `organization_id`, est couverte par une
  policy RLS, et sa story prouve l'isolation par un test d'accès croisé entre deux tenants.
- **Rien de propre à La Fourche en dur** : adresses de notification, catégories, seuils, activation
  de modules → paramètres de tenant (s02). Une valeur codée en dur est un échec de review.
- **Architecture en couches** : Présentation → Façade → Service (validation + autorisation) → DAL →
  Repository. La présentation n'importe jamais `src/db/models`. Voir `.claude/rules/RULES-INDEX.md`.
- **Cache Components (Next 16)** : lectures publiques en `'use cache'` dans le DAL, données par
  utilisateur derrière `<Suspense>`, jamais de `logger` ni d'horloge dans un scope `'use cache'`.
- **Tests** : `pnpm test --run` (jamais `pnpm test`, qui reste en watch). Migrations via
  `pnpm db:generate`, jamais de SQL écrit à la main.
- **Identité d'un membre = clé primaire arbitraire**, jamais l'email ni le numéro de parcelle. Ces
  deux valeurs sont des **attributs** : l'email peut être absent (100 membres sur 400), changer, ou
  être partagé dans un foyer ; le numéro de parcelle n'est pas unique par personne et se transmet à
  la vente. Toute clé de rattachement — stockage nominatif, rapprochement Pennylane, dédoublonnage
  d'import, export — s'indexe sur cette clé primaire. Voir `V5 §5.1`.
  **Exception assumée, une seule (s53)** : le **compte de connexion** suit l'adresse email — une même
  adresse sur plusieurs fiches les relie à un seul compte, chaque regroupement étant signalé au bureau.
  La fiche, elle, garde sa clé primaire : l'email relie des fiches à un compte, il n'identifie jamais une fiche.
- **Désinscription : elle ne couvre que les communications facultatives.** Un membre qui se
  désinscrit cesse de recevoir les envois facultatifs, dont les campagnes libres ; il continue de
  recevoir les communications statutaires et contractuelles — convocation à l'AG, mise à disposition
  d'une facture, relance d'impayé — auxquelles son appartenance à l'association l'engage. Le pied de
  page de ces envois-là le dit explicitement.
  ⚠️ **Ce qui est acquis et ce qui ne l'est pas** : le _mécanisme_ est certain et se code (une nature
  par modèle, un filtre au calcul de la cible en s27b). La _classification_ de chaque modèle est une
  doctrine posée par défaut, **à faire confirmer par le conseil RGPD** en même temps que la règle de
  rétention (s12) — elle est donc une donnée de configuration, pas une constante : si l'arbitrage la
  contredit, on change une valeur, pas du code. C'est la même prudence que s12, qui livre le modèle
  daté sans coder la purge.
- **Registre d'actions** : toute story qui introduit une action soumise à autorisation la **déclare
  au registre** créé par s03b, avec les rôles qui l'exécutent par défaut. C'est ce registre que s37
  transforme en matrice configurable ; sans cette discipline story par story, s37 devrait
  instrumenter rétroactivement l'autorisation de tout le produit — ce qui la ferait passer de 4 à
  bien davantage. Une action non déclarée est un défaut de review de la story qui l'introduit, pas de
  s37.
- **Périmètre** : rien du cimetière du PRD ne devient une story. En particulier, aucun plan B de
  connexion pour les membres sans email — le publipostage PDF (s28) est la réponse produite.

## Dépendances externes bloquantes

Six points en attente d'un retour extérieur conditionnent des stories précises (`PRD` Constraints,
`V5` Annexe A). **Ne pas démarrer la story tant que le point n'est pas levé** ; les stories qui les
contournent sont ordonnées avant. La dernière colonne donne l'état au **16 novembre 2026** (ligne Pennylane : **19 novembre 2026**), après les
réponses de La Fourche (`docs/Admin-MEL/questions-*.md` et `demande-fichier-releves-eau-la-fourche.md`).

| Réserve                                                                                           | Bloque                                                                                        | Contournement prévu                                                                                                                                                                                      | État au 16 novembre 2026                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Accès API Pennylane + clé de rapprochement                                                        | s20 seule                                                                                     | s19 livre l'interface et la saisie manuelle ; s27 et s29 s'appuient dessus et ne sont pas bloquées                                                                                                       | **Levée.** Clé de rapprochement = identifiant client Pennylane (ADR 048). **Jeton valide depuis le 18/11** (`GET /me`, `/customers`, `/customer_invoices` → 200 ; statuts relevés, voir s20). **Reste avant la production** : obtenir du cabinet une clé **en lecture seule** limitée à `customers:readonly` et `customer_invoices:readonly` (le jeton actuel a 30 droits, presque tous en écriture : ne jamais le déployer), et son autorisation d'usage en production. |
| Contenu détaillé des 4 modèles d'email et de leurs variables                                      | la rédaction des modèles de s25, pas son code                                                 | livrer les modèles câblés avec un contenu provisoire marqué comme tel                                                                                                                                    | Inchangé : non abordé dans les réponses.                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Fichier exemple des relevés d'eau (format imposé par Pennylane)                                   | le parseur de s17, et par ricochet s18 (historique de consommation) — donc l'angle n°1 du PRD | aucun — s17 attend le fichier réel                                                                                                                                                                       | **Toujours en attente** : La Fourche refait le fichier, puis le transmettra. Relevé en janvier, remise au bureau entre janvier et mars : s17 doit être prête avant.                                                                                                                                                                                                                                                                                                      |
| Accès ASL Community + validation statutaire du vote électronique                                  | s33 en entier, et s58 qui en dépend                                                           | aucun, mais le module n'est pas en doute : seul son fournisseur l'est (voir s33)                                                                                                                         | Inchangé, et deux points s'ajoutent : faire valider l'**adresse votante** désignée par terrain (s58), qui peut être celle d'un proche, et **vérifier avec ASL Community comment ils gèrent le multi-vote** (une cotisation = un droit de vote, plusieurs terrains = plusieurs droits).                                                                                                                                                                                   |
| Arbitrage RGPD sur la rétention des données d'un ex-propriétaire                                  | la coupure d'accès de s12                                                                     | s12 livre le modèle daté sans purge                                                                                                                                                                      | **Règle fonctionnelle reçue** : l'ancien propriétaire garde son accès six mois, puis il est fermé ; l'espace reste consultable par le bureau. Codée par s57 avec un délai paramétrable. La confirmation du conseil RGPD sur la durée reste attendue.                                                                                                                                                                                                                     |
| Avis RGPD sur l'accès d'un tiers (proche connecté avec sa propre adresse) aux données d'un membre | le fil privé du bureau (notes et échanges de s24) dans la copie en ligne (s40)                | s40 exclut tout le fil de s24 de la copie en ligne, la copie complète passe par le bureau. La connexion de toutes les adresses (s54) n'attend pas l'avis : l'association l'a décidée le 16 novembre 2026 | **Ouvert le 15 novembre 2026** (PRD, _Constraints_). Ni s54 ni s40 n'attendent l'avis. L'avis demandé couvre l'accès d'un tiers connecté avec une adresse supplémentaire, les **envois** à ces adresses (relances, factures) et l'adresse d'un proche désignée titulaire par l'import (s56) ; un avis restrictif donnera une nouvelle story.                                                                                                                             |

---

# Bloc A — Fondations et site public (sept-oct 2026)

## Story s01-provisionner-association — Provisionner une association

**En tant que** SuperAdmin Zourite Studio **je veux** créer une association et activer ses modules
**afin qu'**elle dispose d'un site isolé sans écrire une ligne de code.

### Complexity

4

### Acceptance criteria

- [ ] Créer une association depuis le back-office SuperAdmin (nom, slug, domaine, modules activés) produit un tenant sur lequel on peut immédiatement écrire puis relire une donnée scopée.
- [ ] Une requête entrante est rattachée à son association d'après le domaine appelé ; deux domaines servent deux tenants distincts, et un domaine inconnu répond 404.
- [ ] Chaque association porte un jeu de drapeaux d'activation de modules, persisté et modifiable depuis le back-office SuperAdmin ; deux associations peuvent avoir des drapeaux différents.
- [ ] Une route rattachée à un module inactif, ou à une clé de module inconnue, répond 404 — pas un lien masqué, pas une page vide (vérifié sur une route de test rattachée à un module fictif).
- [ ] Le provisioning désigne l'**administrateur initial** de l'association par son adresse email : le compte existe, il est rattaché à ce tenant et à lui seul, et il porte les droits d'administration — vérifié en le chargeant et en exerçant une action réservée.
- [ ] Une requête authentifiée dans le tenant A ne retourne aucune donnée du tenant B, y compris en forgeant l'identifiant de la ressource (test d'accès croisé).
- [ ] La policy RLS refuse la lecture inter-tenant même lorsque la couche applicative est court-circuitée (test au niveau repository).
- [ ] Les cinq sous-systèmes écartés par l'ADR 009 — chat IA, crédits, affiliation, projets/tâches, newsletter Mailchimp — ont disparu de l'arbre de travail : leurs tables ne sont plus dans le schéma Drizzle, la suite de tests passe sans elles, et `pnpm knip` ne signale pas d'orphelin issu du retrait.
- [ ] Aucune table métier restante n'est dépourvue de policy RLS : toute table portant `organization_id` en a une, et les tables exemptées sont exactement celles listées dans `docs/architecture.md`.
- [ ] `rule-react-query.md` et `rule-seed-usersroles-and-organization.md` ne renvoient plus à `projects`, retiré : elles pointent vers un domaine ASL-CMS réellement présent, et `pnpm check:rules` passe.

### Dependencies

Aucune. Première story du projet.

### Agentic notes

Réf. `CDCT §1`, `PRD` (Multi-tenant, complexité 4) et `docs/decisions/001-base-technique-cms.md`.
Le boilerplate fournit déjà `src/db/models/organization-model.ts` et `src/services/organization-service.ts` :
**partir de l'existant, ne pas créer un second modèle de tenant**. Analyser d'abord avec la skill
`codebase-analysis`.

**Première story du découpage, elle vérifie l'état d'entrée du socle.** Le `/ks-research` de s01
commence par là, avant toute autre chose : `grep -rl 'dark:' src/` et `grep -rl 'next-themes' src/` ne
doivent rien retourner. Le travail de socle est conduit hors pipeline
(`docs/adaptation-socle-design-system.md`) et un socle habillé à moitié est pire que pas habillé du
tout — 125 classes `dark:` par-dessus des tokens clairs. Rien d'autre dans le découpage ne
l'attraperait : la règle transverse « Socle habillé » sanctionne une story qui redéclare des tokens,
pas un socle jamais fait.

Risque (complexité 4) : le scoping n'est pas rétroactif. Cette story pose la convention (colonne
`organization_id` + policy RLS + helper de scoping) que **chaque story suivante applique** ; une
convention mal posée ici se paie sur 42 stories. Faire trancher la forme exacte en `/ks-architect`
avant `/ks-plan`.

**Le score reste à 4 après l'ajout du retrait ADR 009, et c'est un choix, pas un oubli** (C-06) :
s02 et s04 ont été re-chiffrées en grossissant, pas s01. La raison est que le retrait ajoute du
**volume mécanique et outillé** — `pnpm knip` nomme les orphelins, `pnpm check:rules` nomme les
règles cassées, la suite de tests nomme ce qui reste accroché — là où les re-chiffrages de s02 et s04
sanctionnaient du **risque conceptuel** (identité par tenant, modèle en blocs typés). Un 4 mesure ici
le risque de la convention de scoping, qui n'a pas bougé. Si `/ks-architect` conclut autrement, le
retrait se sort en story propre plutôt que de porter s01 à 5 — le découpage n'a aucune 5.

Cette story est la plus large du découpage — création du tenant, routage par domaine, drapeaux de
modules — et c'est assumé : les trois sont la même valeur vue de trois côtés (« une association a son
site »), et les séparer produirait deux stories non livrables seules. La simulation de rôle, elle, en
est bien sortie (s41) parce qu'elle répond au besoin d'un autre utilisateur.

Le **routage par domaine** est livré ici et nulle part ailleurs : c'est lui qui rend testable
« deux associations, deux sites », et le dernier critère de s11 (sitemap par domaine) s'appuie
dessus. Trancher en `/ks-architect` la forme retenue (domaine complet, sous-domaine, ou les deux) —
le VPS LWS et le certificat TLS en dépendent.

**Rôles : cette story s'appuie sur ceux du boilerplate, elle n'en crée aucun.** `admin` et
`super_admin` existent déjà (`src/services/types/domain/auth-types.ts`), ainsi que les rôles
d'organisation — c'est ce qui rend testables ici « le back-office SuperAdmin » et « une requête
authentifiée ». Les rôles **propres à l'association** (Membre, Bureau, Président(e)) arrivent en s03b
et le magic link en s03. Ne pas anticiper s03 ni s03b ici, et ne pas redéfinir un système de rôles concurrent.

Pièges : le boilerplate porte des notions Stripe/abonnement qui relèvent de la facturation
**plateforme** (Zourite Studio ↔ association) — à ne jamais confondre avec la facturation membres
(s19). RLS Postgres exige que la connexion applicative ne soit pas `SUPERUSER` ni `BYPASSRLS` :
vérifier le rôle utilisé par le pool (`docs/database-pool.md`).

L'administrateur initial est ce qui rend le critère de succès « une deuxième association est
provisionnée sans écrire une ligne de code » réellement vrai : sans lui, l'association serait livrée
sans personne pour l'administrer. La désignation des autres membres du bureau vient ensuite (s14).
**Livré** : l'administrateur initial est créé avec le rôle d'association `owner`, soit Président(e)
dans la correspondance des rôles de s03b — ce qui lui ouvre les réglages de s01b et s02 dès le
provisioning.

**Cette story crée le compte, elle ne le contacte pas.** L'envoi du lien de connexion appartient à
s03, première story à envoyer un email et seule à connaître l'adaptateur d'envoi. Faire partir un
email ici obligerait à un second chemin d'envoi que s03 devrait remplacer — référence en avant
relevée en revue du découpage. Entre s01 et s03, l'administrateur initial se connecte par le
mécanisme du boilerplate ; c'est assumé et temporaire.

La simulation de rôle du SuperAdmin (`PRD`, Target users) est volontairement **hors de cette
story** : c'est le besoin d'un autre utilisateur, livrable séparément (s41).

**Cette story livre le mécanisme d'activation, pas les modules.** `vote`, `voirie` et `annonces`
arrivent en s33, s34 et s35 — un critère qui les nommerait ici serait intestable au moment de la
livraison et ferait doublon avec le critère « Le module se désactive par tenant » que chacune de ces
trois stories porte déjà. La preuve se fait donc ici sur une route de test rattachée à un module
fictif, et par module chez chacune des trois. Défaut relevé en revue du découpage.

**Le retrait des sous-systèmes du boilerplate appartient à cette story**, et l'ADR 009 le dit
nommément : « Le retrait est exécuté dans s01 ». La raison n'est pas le ménage — c'est que s01 doit
donner une policy RLS à chaque table métier, et que le moyen le moins cher d'en donner une à
`credit_ledger` est de ne pas avoir `credit_ledger`. Sans ce retrait, s01 livre une dizaine de tables
dormantes à équiper ou à exempter, et 42 stories les traverseront en revue.

Le coût réel n'est pas dans les fichiers supprimés mais dans ceux qui restent : **44 fichiers
conservés référencent ces sous-systèmes**, dont `src/services/authorization/casl-abilities.ts`
(`Project`, `Task`, `Credit`, `Affiliate` y sont des sujets CASL, utilisés dans une quinzaine de
règles) et `src/lib/better-auth/auth.ts` (le hook Stripe `onSubscriptionComplete` appelle un service
de crédits). `src/db/scripts/seed.ts` est du SQL brut à réécrire en partie. La table des chemins de
l'ADR 009 est **incomplète** : elle omet `src/app/dal/task-dal.ts` et `src/components/features/tasks/`.

⚠️ `rule-react-query.md` et `rule-seed-usersroles-and-organization.md` citent `projects` comme
implémentation de référence. **Les mettre à jour dans le commit du retrait**, sinon elles pointent
vers des fichiers absents — l'ADR 009 en fait une tâche explicite de s01, pas un détail de nettoyage.
`docs/architecture.md` demande par ailleurs à s01 de désigner le remplaçant de `createProjectService`
comme modèle canonique de la couche service.

Cimetière : pas une base par tenant, base partagée + RLS.

---

## Story s01b-logo-association — Afficher le logo de son association

**En tant que** membre du bureau d'une association **je veux** téléverser son logo et son favicon
**afin que** le site public, le back-office et l'onglet du navigateur portent son identité, sans
intervention du prestataire.

### Complexity

3

### Acceptance criteria

- [ ] Depuis la page de réglages de son association, un membre du bureau téléverse un logo ; il s'affiche sur le site public et dans le back-office, et le remplacer met à jour les deux sans redéploiement.
- [ ] Un fichier refusé (type non autorisé ou taille dépassée) affiche une erreur explicite et laisse en place, inchangé, le fichier qu'il devait remplacer.
- [ ] Le fichier est écrit sur le disque du serveur, sous un répertoire propre à l'association : deux associations qui téléversent un fichier de même nom obtiennent deux emplacements distincts, chacun sous le préfixe de son association.
- [ ] Le logo et le favicon sont servis par une route de l'application, jamais depuis un dossier statique public : cette route ne sert que les fichiers d'identité de l'association du domaine appelé, et une demande portant sur le fichier d'une autre association ou sur un chemin forgé (remontée `../`, chemin absolu) ne rend aucun fichier.
- [ ] Deux associations servent deux logos distincts — vérifié sur les deux domaines.
- [ ] Le **favicon est un fichier distinct du logo**, téléversé séparément depuis la même page : le favicon servi est celui de l'association du domaine appelé, jamais un fichier unique du dépôt ni une dérivation du logo, et une association qui n'en a pas téléversé reçoit un favicon par défaut. Deux associations servent deux favicons distincts — vérifié sur les deux domaines.
- [ ] Une association sans logo reste lisible : le monogramme de l'association — ses initiales — remplace le logo, son nom restant écrit à côté, sur le site public comme dans le back-office. Aucun écran cassé faute de logo.
- [ ] Seuls les membres du bureau de l'association du domaine appelé — Bureau et Président(e) — et le SuperAdmin accèdent à la page de réglages et téléversent un logo ou un favicon : tout autre utilisateur authentifié — simple membre, bureau ou présidente d'une autre association, administrateur global de la plateforme — reçoit un refus, côté interface et côté serveur.

### Dependencies

s01

### Agentic notes

Réf. ADR 004 (stockage sur le disque du serveur), ADR 003 (tenant par domaine), `docs/design-system.md`
§1.2 (le logo est l'un des deux seuls éléments d'identité d'une association, avec la teinte portée par
s02), et `docs/research/s02-parametres-association.md` pour l'état du code vérifié le 17 septembre 2026.
Le PRD précise que « le logo et le favicon sont deux fichiers fournis par l'association » : le favicon
n'est pas dérivé du logo (arbitrage du 17 septembre 2026, revue du découpage I-03).

**Pourquoi cette story existe** : ajoutée le 17 septembre 2026 lors de la recherche de s02. Le
stockage de fichiers décidé par l'ADR 004 n'était porté par **aucune** story, alors que s04, s09, s31
et s32 le supposent. Il est posé ici sur la **première valeur qui en a besoin**, le logo, plutôt
qu'en story technique (précédent de `s00`, sortie du découpage). La ligne « identité visuelle » du
périmètre est désormais portée par **s01b** (logo, favicon) et **s02** (teinte).

**État d'entrée vérifié** : l'adaptateur `local` n'existe pas (`StorageType = 'supabase' | 's3'` dans
`src/lib/files/storage/storage-factory.ts`, `STORAGE_TYPE` à `supabase` par défaut) ; aucune route ne
sert de fichier ; `src/services/file-service.ts` construit des chemins **sans préfixe
d'organisation** et fabrique des URL publiques Supabase ; `files-repository.ts` dépend du type
`FileObject` de `@supabase/storage-js`.

**Ce que la story pose et que les suivantes réutilisent** : l'implémentation `local` derrière
`createStorage` (contrat `StorageOperations` inchangé, `list` découplé du type Supabase),
l'arborescence `{organizationId}/…` de l'ADR 004, et la route de lecture. La règle d'accès posée ici
est **publique mais bornée** : le logo et le favicon du tenant du domaine appelé, rien d'autre. s31 et s32 y
ajouteront la lecture authentifiée des documents, sans changer l'adaptateur.

**Emplacement du stockage** : le répertoire racine vient de la configuration validée par `@/env`,
jamais d'un chemin codé en dur. Il est hors de `public/` et ignoré par git ; en développement, un
dossier de la machine de développement. Sa sauvegarde n'est pas l'objet de cette story : elle revient à
s12c-sauvegarde, livrée avant s13.

**Accès** : le bureau édite, conformément au PRD (« le bureau doit pouvoir tout éditer sans
intervention du prestataire » ; arbitrage du 17 septembre 2026, revue du découpage I-02). Avant s03b,
les rôles fonctionnels s'appuient sur les rôles d'association du boilerplate : Bureau = `admin`
(renommé `board` en s03b), Président(e) = `owner`, SuperAdmin = `super_admin` (rôle **global**).

Piège vérifié : ni `withAuthAdmin` ni `requireActionAuth`, qui ne connaissent que les rôles
**globaux**. `canUpdateOrganization` (CASL) accepte bien `admin` et `owner` d'association, **mais aussi
l'`admin` global**, que la règle exclut : il faut un contrôle portant sur le rôle dans l'association
**du domaine appelé**, ou `super_admin`. La page **ne vit pas sous `/admin`**, qui est le back-office de
la plateforme. Comptes du seed, vérifiés en base le 17 septembre 2026 :

- sur `127.0.0.1` (Marketing Pro) : `user-admin@gmail.com` (Bureau, global `user`) **accepté** ;
- sur `localhost` (TechCorp) : `user-owner@gmail.com` (Présidente, global `user`) **accepté**,
  `user@gmail.com` (Membre) **refusé**, `admin@gmail.com` (`admin` global, Membre) **refusé** ;
- `superadmin@gmail.com` **accepté** sur les deux domaines.

Éviter `admin@gmail.com` et `admin-owner@gmail.com` comme cas « accepté » : tous deux sont aussi
`admin` global, ce qui brouille ce que le test prouve. **Le seed n'a aucun compte Bureau chez
TechCorp** : à ajouter au plan si le test en a besoin.

Les actions posées ici (téléverser le logo, téléverser le favicon) précèdent le registre des
permissions de s03b : **s03b les y déclare** (revue du découpage I-01, scission de s03 du 19 septembre 2026),
sans changer cette page.

**Favicon** : la documentation embarquée de Next.js 16
(`node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/01-metadata/app-icons.md`)
indique qu'un `favicon.ico` ne vit qu'à la racine de `/app` et **ne peut pas être généré par code**.
Le favicon par association passe donc par les métadonnées `icons` ou une icône dynamique, et le
fichier racine `src/app/favicon.ico` ne doit plus s'imposer à tous les domaines.

`organization.logo` existe déjà (`text`, nullable) et contient aujourd'hui des URL externes (seed,
formulaire d'organisation du boilerplate) : trancher au plan ce que la colonne porte désormais, et où
vit la référence du favicon. La page de réglages naît ici avec sa section identité (logo, favicon) ; s02
y ajoute les paramètres et la teinte. Son emplacement
se décide en `/ks-design`.

---

## Story s02-parametres-association — Paramétrer son association

**En tant que** membre du bureau d'une association **je veux** modifier ses réglages
**afin de** ne dépendre du prestataire pour aucune adresse ni aucun seuil.

### Complexity

3

### Acceptance criteria

- [ ] Le bureau modifie les paramètres déclarés au registre depuis le back-office de l'association, chaque valeur étant validée selon le type déclaré au registre. En s02, le registre déclare l'adresse de contact et l'adresse du responsable forage (définies par `CDCT §4.6`, lues par s08 et s10), modifiées dans la page de réglages de l'association, et la teinte d'accent, choisie dans la page « Identité » avec le logo et le favicon (arbitrage du 19 septembre 2026).
- [ ] La validation du registre est prouvée pour chaque type qu'il sait porter — adresse email, nombre, booléen, choix dans une liste fermée — : une valeur conforme est acceptée, une valeur non conforme est refusée avec un message explicite. Déclarer une clé d'un type existant ne demande aucune modification de la page — vérifié par une clé de test déclarée au registre de test.
- [ ] Modifier un paramètre puis le relire renvoie la nouvelle valeur, sans redéploiement ni redémarrage.
- [ ] Un paramètre jamais renseigné se lit à sa valeur par défaut déclarée au registre ; le renseigner puis le vider le ramène à cette même valeur par défaut. L'adresse du responsable forage a pour valeur par défaut **l'adresse de contact de l'association** (arbitrage du 19 septembre 2026).
- [ ] L'adresse de contact est **obligatoire** : elle est saisie à la création de l'association (formulaire de provisioning de s01, qui refuse une création sans elle) et ne peut pas être vidée — une tentative est refusée avec un message explicite, l'adresse précédente restant en vigueur.
- [ ] Le seed d'un tenant charge les valeurs déclarées dans son jeu de paramètres : après exécution, chaque clé déclarée se lit à sa valeur déclarée — vérifié sur un tenant de test, sans dépendre des données d'un client.
- [ ] Seuls les membres du bureau de l'association du domaine appelé — Bureau et Président(e) — et le SuperAdmin modifient les paramètres : tout autre utilisateur authentifié reçoit un refus, côté interface et côté serveur.
- [ ] Le bureau choisit la **teinte d'accent** de son association **dans la liste des six teintes validées**, jamais au sélecteur libre ; la couleur retenue s'applique au site public après rechargement.
- [ ] Deux associations aux teintes différentes servent bien deux teintes distinctes — vérifié sur les deux domaines (test d'isolation visuelle).
- [ ] Une association qui n'a pas choisi de teinte reçoit la teinte par défaut. Aucun écran cassé faute de personnalisation.

### Dependencies

s01, s01b

### Agentic notes

Réf. `V5 §4.6`, `CDCT §4.6`. Les valeurs de départ de La Fourche (`contact@asl-exemple.test` pour `contact.email`,
`responsable-forage@asl-exemple.test` pour `forage.responsable.email`) sont des **données de seed de ce tenant**,
pas des valeurs attendues par la suite de tests : lier les tests d'une story du tronc commun aux
adresses d'un client donné les ferait échouer chez le suivant.

C'est le socle du critère de succès « aucune donnée propre à La Fourche
codée en dur » : les stories s08, s10, s17, s22 et s29 lisent leurs adresses et seuils **ici**.

**Le registre grandit avec les besoins** (décision du 17 septembre 2026) : il déclare les clés que le
cadrage définit déjà — les deux adresses de `CDCT §4.6`, qui sont la raison d'être de cette story et que
s08 et s10 lisent — et la teinte ; les clés propres à une story arrivent avec elle (plafond quotidien des campagnes en s26, budget d'envoi en s52,
activation des relances en s29…). Aucune clé n'est déclarée pour démontrer un type : nombre et booléen
se prouvent sur le registre et sa clé de test, pas par des réglages sans usage affichés en back-office.
Les types viendront aussi avec leurs stories : texte libre (s42), URL (s33 ; plus s21 depuis son amendement du 19/11/2026), liste de statuts (s19).

**Accès** : la page de réglages et son contrôle d'accès sont posés par s01b — le bureau (Bureau et
Président(e)) de l'association du domaine appelé, et le SuperAdmin, conformément au PRD. s02 applique la
même règle à la modification des paramètres. L'action « modifier les paramètres » précède le registre
des permissions : **s03b l'y déclare** (revue du découpage I-01, scission de s03 du 19 septembre 2026).

**À vérifier en review, pas en test** : aucune de ces valeurs ne doit subsister en constante dans le
code applicatif. C'est une propriété du diff, pas un comportement observable — la placer en critère
d'acceptation produirait un test invérifiable. Le critère testable est celui du défaut au registre.

Le boilerplate a `src/db/models/app-settings-model.ts`, **global** (clé primaire `key` seule, vérifié) :
l'ADR 010 prescrit une table `organization_setting` scopée tenant. Prévoir un registre typé des clés
(nom, type, défaut, description) plutôt qu'un `Record<string, string>` libre : c'est ce registre qui
rend la page de BO générique et la review vérifiable.

**L'identité visuelle d'une association tient en deux variables, et pas une de plus** : un logo (s01b)
et une teinte. Le design system est catégorique (§1.2) : `--accent-hue` est la **seule** variable de
tenant, lightness et chroma restent figés, et le bureau choisit **dans une liste de six teintes
validées** (195 eau, 150 pins, 255 lac, 40 tuile, 300 bruyère, 95 genêt) — jamais au sélecteur libre,
pour qu'aucun bureau ne puisse produire un site illisible. Ne pas ouvrir un `<input type="color">`.
La teinte, elle, est bien un paramètre de `organization_setting`.

⚠️ **L'injection de la teinte est un point ouvert du design system** (§1.2). La livraison propose
`attr()` typé en CSS, dont le support est inégal — **à vérifier avant de s'en remettre à elle**. Le
repli sûr est un style en ligne posé par le serveur sur `<html>` à partir du tenant résolu (ADR 003) :
`style={{'--accent-hue': hue}}`. Les tokens sont en place dans `src/app/globals.css` (vérifié le
17 septembre 2026).

---

## Story s03-connexion-lien-magique — Se connecter sans mot de passe

**En tant que** membre propriétaire **je veux** recevoir un lien de connexion par email
**afin de** consulter mon espace sans avoir de mot de passe à retenir.

### Complexity

3

### Acceptance criteria

- [ ] Saisir une adresse email connue envoie un lien de connexion à usage unique et affiche un écran d'attente explicite.
- [ ] Le lien ouvre une session valide ; réutilisé une seconde fois, il est refusé avec un message compréhensible et un bouton pour en redemander un.
- [ ] Un lien de plus de 20 minutes est refusé avec le même message et le même bouton.
- [ ] Une adresse email inconnue ne révèle pas si le compte existe (même écran, aucun email envoyé, aucun compte créé).
- [ ] L'email de connexion part par l'adaptateur d'envoi de l'ADR 005 (transport Brevo derrière un contrat maison), jamais par un appel direct à un fournisseur — vérifié par un transport de test qui reçoit l'email à la place de Brevo.
- [ ] L'email de connexion porte en en-tête le logo de l'association du domaine appelé (s01b), ou son nom quand elle n'a pas de logo.

### Dependencies

s01, s01b, s02

### Agentic notes

Réf. `V5 §2, §3.2, §3.3`, `CDCT §2, §3.3`. Recherche : `docs/research/s03-connexion-lien-magique.md`.

**Scindée le 19 septembre 2026**, avant le plan, au seuil prévu par cette note : la recherche a
compté cinq sujets à risque — le lien magique, l'adaptateur d'envoi (absent du code), le renommage du
rôle `admin` en `board`, le registre d'actions et la session sur plusieurs domaines. Cette story garde
le lien magique et l'adaptateur ; **s03b** prend les rôles et le registre d'actions, **s03c** la
session multi-domaine. Complexité ramenée de 4 à 3.

**Durée du lien : 20 minutes** (arbitrage du 19 septembre 2026), et non plus 4 heures. Le cahier des
charges technique et le brief produit disent encore 4 h : documents de base, non modifiés, à mettre à
jour avec le client si ce point y est engagé. C'est un paramètre de configuration, pas la valeur par
défaut de la lib (5 minutes).

Better Auth est déjà branché (`src/lib/better-auth/auth.ts`) et gère nativement le magic link :
**configurer, ne pas réécrire**. Aujourd'hui, une adresse inconnue reçoit un lien et le clic crée le
compte (`disableSignUp` absent) : c'est une inscription libre, à fermer ici.

**Mot de passe conservé** (arbitrage du 19 septembre 2026) : la connexion par mot de passe existe
déjà et reste disponible, au moins pour le SuperAdmin. Le lien magique est le chemin mis en avant
pour les membres ; masquer le mot de passe pour les autres rôles est souhaitable **si c'est simple**,
sans complexifier l'écran — à trancher en `/ks-design`. Les tests de bout en bout existants se
connectent par mot de passe et n'ont pas à changer.

Public âgé et peu à l'aise : les messages d'erreur doivent être en français simple et proposer
l'action de sortie (redemander un lien), jamais un code d'erreur. À traiter en `/ks-design`, sur la
base du design system §7.

**Adaptateur d'envoi** : le boilerplate envoie via **Resend**, le produit part sur **Brevo** (contrainte
PRD, ADR 005). C'est la première story qui envoie un email à un membre : elle pose le contrat
`EmailTransport` et son implémentation Brevo, avec un transport de développement et de test qui
n'envoie rien. Les emails transactionnels (lien magique) et les campagnes (s25) peuvent avoir deux
chemins distincts, mais un seul adaptateur. Le **budget quotidien** par association appartient à s52 :
ne pas l'anticiper.

**Domaine du lien** : cette story construit le lien comme aujourd'hui ; le rendre propre au domaine de
chaque association est l'objet de s03c. Ne pas figer d'hypothèse contraire (pas d'URL absolue codée
en dur dans le gabarit, en dehors du logo).

Cimetière : aucun plan B pour les membres sans email — pas de compte partagé, pas de code postal.

---

## Story s03b-roles-registre-actions — Rôles de l'association et registre d'actions

**En tant que** présidente d'une association **je veux** que chacun n'accède qu'à ce que son rôle
permet **afin que** le back-office reste réservé au bureau sans réglage de ma part.

### Complexity

3

### Acceptance criteria

- [ ] Les quatre rôles Membre, Bureau, Président(e) et SuperAdmin existent et sont attribuables à un utilisateur.
- [ ] Un Membre reçoit un refus sur toute page de back-office, un Bureau y accède, et le refus vaut aussi bien en interface que sur l'appel serveur direct.
- [ ] Une action déclarée au registre avec ses rôles par défaut est refusée à tout rôle absent de cette liste, et autorisée aux autres — vérifié sur une action de test.
- [ ] Les actions posées avant cette story — téléverser le logo et le favicon (s01b), modifier les paramètres de l'association (s02) — sont déclarées au registre avec pour rôles par défaut Bureau et Président(e) : un Membre y reçoit un refus et un Bureau y est autorisé, en interface comme sur l'appel serveur direct.

### Dependencies

s01, s01b, s02

### Agentic notes

Réf. `V5 §2, §3.2`, `CDCT §2`. Scindée de s03 le 19 septembre 2026 (voir ses notes). Recherche :
`docs/research/s03-connexion-lien-magique.md` (section « Rôles » et « Autorisation »).

**Correspondance des rôles** (décisions du 17 septembre 2026) : Membre, Bureau et Président(e) sont
des rôles **d'association** (`member.role`), SuperAdmin un rôle **global** (`user.role`,
`super_admin`). Le boilerplate nomme le Bureau `admin`, homonyme du rôle global `admin` de la
plateforme, source de confusion avérée : cette story le **renomme `board`** (`member` et `owner`
conservés pour Membre et Président(e)). Piège : le plugin `organization` de Better Auth
(`src/lib/better-auth/auth.ts`) est configuré sans rôles personnalisés et suppose `owner`, `admin`,
`member` ; le renommage impose d'y déclarer les rôles (`ac`, `roles`, et le client), en plus de la
migration de l'énuméré `organization_role` (migration custom) et des usages de
`UserOrganizationRoleConst` / `OrganizationRoleConst`. **Le rôle global `admin` ne change pas** : un
rechercher-remplacer aveugle casserait la plateforme.

**Cette story crée le registre d'actions**, mécanisme minimal par lequel chaque story ultérieure
déclare ce qu'elle rend autorisable (voir les règles transverses). Le registre est ici une simple
déclaration avec rôles par défaut, sans écran ; s37 le transforme en matrice configurable par
tenant. Le poser dès maintenant est ce qui évite à s37 d'avoir à instrumenter les stories
intermédiaires après coup — défaut relevé en revue du découpage. Les quatre rôles sont ici **fixes** ;
les rendre configurables en back-office est la story s37.

**Reprise des actions antérieures** : s01b et s02 passent avant le registre et contrôlent l'accès
directement (`canManageAssociation` : bureau du domaine appelé ou SuperAdmin). Cette story les déclare
au registre sans changer leur comportement, pour que s37 les trouve dans la matrice sans
instrumentation rétroactive.

**À vérifier en review, pas en test** : que les pages n'écrivent pas de contrôle d'autorisation à la
main en doublon du registre. C'est une propriété du diff, pas un comportement observable.

Les tests se connectent par mot de passe (conservé, voir s03) : cette story ne dépend pas du lien
magique.

---

## Story s03c-session-multi-domaine — Se connecter sur le domaine de son association

**En tant que** membre propriétaire **je veux** que le lien de connexion me ramène sur le site de mon
association **afin d'**ouvrir mon espace là où je l'ai demandé, quelle que soit l'association.

### Complexity

3

### Acceptance criteria

- [ ] Le lien de connexion pointe vers le domaine de l'association à laquelle il donne accès, jamais vers une adresse de configuration unique : demandé sur le domaine de l'association A, il mène au domaine de A et y ouvre la session ; demandé sur celui de B, il mène à B — vérifié sur deux domaines.
- [ ] La session est scopée à l'association du membre : elle ne donne accès à aucune donnée d'un autre tenant.

### Dependencies

s03

### Agentic notes

Réf. ADR 003. Scindée de s03 le 19 septembre 2026 (voir ses notes). Recherche :
`docs/research/s03-connexion-lien-magique.md` (sections « Multi-domaine » et « Pièges »).

**Piège multi-domaine** : `BETTER_AUTH_URL` et `NEXT_PUBLIC_APP_URL` ne portent qu'une valeur,
alors que chaque association a son domaine (ADR 003). Un lien construit sur cette valeur renvoie
toutes les associations vers un seul domaine : la session s'ouvre sur le mauvais site, et le défaut
ne se voit qu'en production, sur la deuxième association. Le domaine du lien se déduit de
l'association, **lu en base**, et non de l'en-tête de la requête : s42 génère aussi ces
liens, et les les envoie depuis une tâche différée, hors de toute requête. Les origines de confiance
et le cookie de session de Better Auth doivent accepter chaque domaine d'association, sans
redéploiement pour une nouvelle association. Défaut relevé en revue du découpage (M6) ; s12b vérifie
ensuite que le déploiement ne le défait pas.

Better Auth 1.7 accepte un `baseURL` dynamique (`allowedHosts`, liste statique) et des
`trustedOrigins` calculées par une fonction ; le client (`auth-client.ts`) est aujourd'hui construit
sur `NEXT_PUBLIC_APP_URL`. Le choix du mécanisme mérite un ADR. Preuve sur deux domaines locaux
(`localhost` / `127.0.0.1`), en e2e.

---

## Story s04-pages-cms — Publier une page du site

**En tant que** membre du bureau **je veux** créer, modifier, publier et dépublier une page composée
de blocs **afin de** faire vivre le site sans intervention du prestataire.

### Complexity

4

### Acceptance criteria

- [ ] Le bureau crée une page (titre, slug, contenu riche, images) et la voit rendue à l'URL publique une fois publiée.
- [ ] Une page en brouillon n'est pas accessible publiquement (404 pour un visiteur) mais reste prévisualisable par le bureau.
- [ ] Dépublier une page la retire du site public sans la supprimer ; la republier la restaure à l'identique.
- [ ] L'insertion d'une image dans une page l'enregistre dans le stockage de fichiers et l'affiche dans le rendu public.
- [ ] Un slug déjà utilisé dans la même association est refusé avec un message de champ ; deux associations peuvent avoir le même slug.
- [ ] Un membre non-bureau ne peut ni créer ni modifier de page.
- [ ] Une page est une **liste ordonnée de blocs typés**, pas un champ de texte unique : le bureau insère un bloc à un rang précis, en change l'ordre, et le rendu public respecte cet ordre après rechargement.
- [ ] Le réordonnancement est atteignable **sans glisser-déposer** — au clavier seul, l'ordre obtenu est le même qu'à la souris.
- [ ] Un type de bloc inconnu dans une page enregistrée ne casse pas le rendu : la page s'affiche, le bloc est ignoré et signalé au bureau.

### Dependencies

s01, s02, s03b

### Agentic notes

Réf. `V5 §3.1, §4.1`, `CDCT §3.1, §4.1`. Système de pages **générique** : les pages listées par le
bureau (Accueil, Présentation de l'association, « je viens d'acquérir un terrain », « Contacts
utiles ») sont du **contenu**, pas des gabarits à développer un par un. Ne pas créer une story ni un
modèle par page.

Le boilerplate a `src/db/models/post-model.ts` et un rendu MDX partagé
(`.claude/rules/01-presentation/rule-mdx-rendering.md`) — l'analyser avant de décider entre réemploi
et modèle dédié ; les pages CMS et les actualités (s05) doivent rester deux modèles clairs, pas un
`type` fourre-tout.

Éditeur de texte riche : brique tierce assumée (`CDCT §1.1`), pas de développement maison.
Référence d'ergonomie visée : éditeur de pages type WordPress — c'est l'exigence qui a
justifié d'écarter WordPress, elle se paie en `/ks-design`.

**Une page est une liste ordonnée de blocs typés, pas un champ markdown** (ADR 007) : Milkdown pour
le texte riche, @dnd-kit pour l'ordre, tous deux déjà dans les dépendances. Le rendu public des cinq
blocs est décrit au §4 du design system. C'est cette story qui livre `<SortableList />` et
`<BlockPicker />` (design system §2.2, §2.4, §2.5) ; `<PreviewBar />` sert le critère d'aperçu du
brouillon. Ne pas laisser proliférer les types de blocs : un besoin non couvert est un « design
system gap » à remonter, jamais à combler en freestyle.

⚠️ **Le glisser-déposer n'est pas le chemin obligatoire** (§2.4). Le public visé est âgé et peu à
l'aise avec l'informatique, et un réordonnancement uniquement à la souris exclut le clavier comme
l'écran tactile imprécis. Prévoir des commandes « monter / descendre » explicites, le glisser-déposer
venant en plus.

Piège stockage : le boilerplate uploade vers **Supabase**, le VPS LWS impose un stockage local
(contrainte PRD). Passer par l'adaptateur de stockage `local` posé par **s01b** (ADR 004) ; ne pas
coder contre `src/services/file-service.ts` tel quel sans avoir vérifié ce point.

Piège cache : le rendu public est caché (`'use cache'` + `cacheTag`), la publication doit invalider
avec `updateTag` — le bureau doit voir son changement immédiatement, pas au bout d'un délai de
revalidation. La publication et la dépublication d'une page devront **aussi** invalider le `cacheTag`
du menu, mais celui-ci n'existe qu'en s04b : cette story pose l'invalidation de la page, s04b y
raccroche la sienne.

**La navigation du site public n'est pas ici : elle est en s04b.** Cette story livre une page
atteignable par son URL — ce que le PRD reconnaît explicitement comme un état valide (« une page
publiée hors menu reste atteignable par son URL »). La composer dans un menu est l'incrément suivant,
livrable seul. Les deux étaient empilées ici ; la revue du découpage l'a relevé (C-01), après que la
correction de F-06 eut rangé le travail orphelin de la navigation dans la story la plus proche au
lieu de lui donner la sienne.

Risque (complexité 4) : c'est le back-office éditorial, risque produit n°1 de l'ADR 001, et la story
tient au-dessus du 3 chiffré par le PRD pour une raison précise — le modèle en blocs typés de
l'ADR 007. Deux briques neuves s'y rencontrent (Milkdown, @dnd-kit), sur l'adaptateur de stockage posé par s01b, et
trois composants du design system §2.2 y naissent (`<PreviewBar />`, `<SortableList />`,
`<BlockPicker />`). Les deux pièges qui coûtent le plus cher sont ci-dessus : le glisser-déposer
non obligatoire et le stockage local. L'adaptateur de stockage est tranché (ADR 004) et livré par
s01b : vérifier en `/ks-research` qu'il couvre les images de blocs avant `/ks-plan`.

---

## Story s04b-navigation-publique — Composer la navigation du site public

⚠️ **Identifiant intercalé, dérogation assumée à `AGENTS.md`.** La navigation appartient au tronc
commun et se livre juste après s04 ; lui donner l'id `s43` l'aurait placée en dernier et aurait rendu
fausse la règle « l'ordre des ids suit les dépendances ». Renuméroter s05–s42 décalait 38 stories.
La règle d'`AGENTS.md` a été amendée en conséquence : un suffixe lettre est autorisé pour intercaler.
Conséquence pratique : `/ks-plan s04` ne résout pas (deux correspondances de préfixe), il faut taper
`s04b` ou le slug — l'agent liste et s'arrête, il ne se trompe pas de story.

**En tant que** membre du bureau **je veux** décider où mes pages apparaissent dans le menu et ce que
dit le pied de page **afin que** le visiteur trouve le site sans connaître les URL.

### Complexity

2

### Acceptance criteria

- [ ] Le bureau compose le **menu du site public** : ajouter une entrée pointant vers une page, la retirer, en changer l'ordre. Le menu rendu au visiteur reflète cet ordre.
- [ ] Une page publiée mais absente du menu reste atteignable par son URL ; une entrée de menu pointant vers une page dépubliée ou supprimée **ne s'affiche pas** au visiteur, sans casser le rendu du menu.
- [ ] Le bureau modifie le contenu du **pied de page** ; la modification est visible sur toutes les pages publiques.
- [ ] Le menu et le pied de page sont **scopés au tenant** : deux associations servent deux navigations distinctes sur leurs domaines respectifs.
- [ ] Publier ou dépublier une page depuis s04 met le menu à jour **sans délai de revalidation** : le visiteur suivant ne voit jamais une entrée pointant vers une page disparue.
- [ ] Une entrée de menu porte sa **propre visibilité**, réglable indépendamment de l'état de publication de sa page cible — l'entrée restant masquée si sa page cesse d'être publiée (critère 2) : le bureau masque une entrée sans dépublier la page ni retirer l'entrée, et la réaffiche telle quelle. Une page publiée dont l'entrée est masquée reste atteignable par son URL.
- [ ] Un membre non-bureau ne peut modifier ni le menu ni le pied de page.

### Dependencies

s04

### Agentic notes

Réf. `V5 §3.1`, `CDCT §3.1`, `PRD` (« Navigation du site public », complexité 2). Cette ligne du
périmètre était orpheline au dixième passage de revue, puis absorbée par s04 au onzième ; elle a
enfin sa story (C-01).

Périmètre à ne pas élargir : **une seule profondeur de menu**, pas de sous-menus déroulants — le
public visé est âgé et peu à l'aise avec l'informatique, et un menu à plusieurs niveaux est
précisément ce qu'il ne faut pas lui demander de manipuler.

**L'en-tête, précisément.** Le PRD nomme deux choses éditables — « menu et pied de page » — et ce
sont les critères ci-dessus. Il l'a nommé trois un temps, en incluant l'en-tête ; la ligne a été
corrigée (D-04) parce qu'aucune story ne le livrait et qu'aucun document ne définissait ce qu'un
en-tête éditable serait au-delà du logo et de la teinte. **Il n'y a donc plus d'écart à déclarer.**
Ce que l'en-tête porte d'association — logo (s01b) et teinte (s02) — ne se recode pas ici : cette
story compose la navigation dans un en-tête déjà habillé. Le rendre éditable davantage serait un
élargissement de périmètre, donc une décision de `/ks-prd`.

Les trois attributs d'entrée que le PRD nomme — « ordre des entrées, page cible, visibilité » — sont
en revanche tous les trois servis : les deux premiers par le critère 1, le troisième par le critère 6,
ajouté pour cela.

Piège cache, et c'est le seul vrai risque de la story : **le menu est rendu sur _toutes_ les pages
publiques**, donc caché lui aussi (`'use cache'` + `cacheTag`). Son tag doit être invalidé par
`updateTag` à deux endroits — au changement de menu, et à la publication ou dépublication d'une page
en s04. C'est une **invalidation croisée entre deux `cacheTag`** : l'oublier côté s04 est le défaut
qui produit une entrée de menu vers une page 404, et il ne se voit pas en développement, où le cache
est froid.

s34 s'appuie sur cette story : « désactivé, la page n'existe pas et aucune navigation n'y renvoie ».
Un module désactivé ne doit pas laisser d'entrée de menu morte.

Cimetière : pas de menu par rôle ni de navigation conditionnelle au membre connecté — le menu public
est le même pour tous. La navigation du back-office n'est pas du contenu : elle appartient au socle.

---

## Story s05-actualites — Publier une actualité

**En tant que** membre du bureau **je veux** publier des actualités datées
**afin d'**informer les membres et les visiteurs de la vie de l'association.

### Complexity

2

### Acceptance criteria

- [ ] Le bureau crée une actualité (titre, date, image, contenu) et la voit apparaître en tête de la liste publique une fois publiée.
- [ ] La liste publique est triée par date décroissante et paginée ; chaque actualité a sa page dédiée avec une URL stable.
- [ ] Une actualité en brouillon n'apparaît ni dans la liste ni à son URL pour un visiteur.
- [ ] Les actualités d'une association ne sont jamais visibles sur le site d'une autre.

### Dependencies

s04

### Agentic notes

Réf. `V5 §4.1` (mini-blog), `CDCT §4.1`. Réf. `PRD`, ligne « Actualités de l'association (mini-blog daté) », complexité 2 — ajoutée au
périmètre en revue du découpage. Elle sert aussi le critère de succès « le bureau crée, modifie et publie une page, une actualité et une analyse d'eau
sans aucune intervention du prestataire », qui nomme explicitement l'actualité.

Mêmes briques que s04 (éditeur, stockage, cache) :
réemployer les composants créés par s04 au lieu d'en dériver une variante.

Modèle de contenu répétable — le troisième du produit avec les analyses d'eau (s09) et les fiches de
bureau (s06). Si un motif commun se dégage à la conception, le factoriser **maintenant**, avant que
s09 ne fige une troisième implémentation divergente.

---

## Story s06-presentation-bureau — Présenter les membres du bureau

**En tant que** membre du bureau **je veux** tenir à jour l'organigramme et les fiches du bureau
**afin que** la page de présentation reste juste après chaque renouvellement.

### Complexity

2

### Acceptance criteria

- [ ] Le bureau crée, modifie, réordonne et supprime des fiches (nom, rôle, photo, biographie courte) depuis le back-office.
- [ ] La page publique affiche les fiches dans l'ordre défini par le bureau, avec la photo redimensionnée et un texte alternatif.
- [ ] Retirer une fiche la fait disparaître de la page publique ; les fiches restantes se renumérotent sans trou dans l'ordre d'affichage.
- [ ] Une fiche sans photo affiche un visuel de repli, pas une image cassée.

### Dependencies

s04

### Agentic notes

Réf. `V5 §4.1` (« organigramme et présentation de chaque membre, mis à jour dynamiquement »),
`CDCT §4.1` — explicitement **pas une simple page statique** : sous-modèle listable et éditable.
Réf. `PRD`, ligne « Présentation du bureau (fiches listables et éditables) », complexité 2 — ajoutée
au périmètre en revue du découpage, en appui du « Why kill it » n°2 (« une vitrine publique éditable
et référencée ») et du critère « le bureau doit pouvoir tout éditer sans intervention du
prestataire ».

À ne pas confondre avec la fiche membre propriétaire (s12) ni avec la page « Contacts utiles », qui
est du contenu CMS ordinaire (s04). Trois choses distinctes.

Le nombre de membres affiché sur la page de présentation de l'association (calculé depuis la base ou
saisi à la main) est une question ouverte de `CDCT §4.1` : la trancher en `/ks-design`, la saisie
manuelle étant le choix de repli si la base membres n'existe pas encore à ce stade.

---

## Story s07-bandeau-alerte — Afficher une alerte sur tout le site

**En tant que** membre du bureau **je veux** activer un bandeau d'alerte sur l'ensemble du site
**afin de** prévenir immédiatement d'une coupure d'eau ou de travaux.

### Complexity

1

### Acceptance criteria

- [ ] Activer le bandeau avec un message l'affiche sur toutes les pages du site existantes, publiques comme authentifiées.
- [ ] Modifier le message met à jour le bandeau immédiatement, sans redéploiement.
- [ ] Désactiver le bandeau le retire de toutes les pages.
- [ ] N'importe quel membre du bureau peut l'activer, le modifier et le retirer, sans restriction supplémentaire.

### Dependencies

s01, s03b

### Agentic notes

Réf. `V5 §4.2`, `CDCT §4.2`. Volontairement sans workflow : pas de validation, pas de programmation
horaire.

✅ **Niveaux de gravité : arbitrage rendu le 23/09/2026 — un seul niveau, non refermable.** Le bureau
ne veut qu'un bandeau. La décision est inscrite dans `docs/prd.md` et dans `docs/design-system.md`
§2.3, qui décrit désormais le niveau unique et relègue les trois niveaux en extension documentée,
hors périmètre V1. Les critères ci-dessous sont inchangés : ils n'exerçaient déjà qu'un seul niveau.
Le raisonnement qui a mené là est conservé ci-dessous, parce qu'il reste valable si le bureau veut y
revenir à l'usage.

⚠️ **Historique de l'arbitrage — propriétaire unique, `/ks-prd`.** Le CDC n'en demande
pas et le PRD porte cette ligne en complexité 1, d'où le parti pris d'origine — un seul niveau. Mais
le design system §2.3 en spécifie trois, dont un **non refermable**, avec un argument qui n'est pas
décoratif pour une ASL dont l'objet est l'eau : « une eau impropre à la consommation n'est pas une
préférence d'affichage ». Les critères ci-dessus n'exercent qu'un seul niveau.

Passer à trois est un **élargissement de périmètre**, donc une décision de `/ks-prd` — et de lui
seul. Une version antérieure de cette note l'attribuait simultanément à `/ks-design` et à `docs/prd.md` ;
`/ks-design` ne peut pas à la fois décider et ne pas décider (C-10). `/ks-design` reçoit l'arbitrage
déjà tranché et le met en forme. Ne pas choisir en silence à l'implémentation. Relevé en revue du
découpage (F-10, puis C-10).

Le bandeau se pose dans le **gabarit commun**, pas page par page : c'est ce qui le fait apparaître
sur les pages ajoutées par les stories ultérieures sans y revenir. Propriété de conception à vérifier
en review — le critère, lui, ne porte que sur les pages existant à la livraison.

Piège cache : le bandeau apparaît dans le layout de pages prerendues. Le rendre dynamique casserait
le prerender de tout le site ; le mettre en `'use cache'` avec un `cacheTag` invalidé par
`updateTag` à l'activation est le seul chemin qui tienne les deux exigences (immédiateté + pages
statiques). Voir `.claude/rules/01-presentation/rule-react-cache-next-cache.md`.

---

## Story s08-formulaire-contact — Écrire au bureau depuis le site public

**En tant que** visiteur **je veux** envoyer un message au bureau depuis le site
**afin de** poser une question sans avoir de compte.

### Complexity

2

### Acceptance criteria

- [ ] Un envoi valide enregistre le message, affiche une confirmation et notifie par email l'adresse paramétrée du tenant.
- [ ] Un envoi invalide (email mal formé, message vide) affiche les erreurs par champ, n'enregistre rien et n'envoie aucun email.
- [ ] Le bureau consulte en back-office la liste des messages reçus, triée par date, avec le détail de chaque message.
- [ ] Changer l'adresse de notification dans les paramètres (s02) redirige le message suivant vers la nouvelle adresse.

### Dependencies

s02, s04

### Agentic notes

Réf. `V5 §4.1, §4.6`, `CDCT §4.1`. Exigence explicite : **l'email ne suffit pas**, le message doit
être persisté et consultable en BO. Un agent qui n'implémente que la notification rate la story.

Adresse par défaut = celle de la présidente, lue dans les paramètres du tenant (s02), jamais en dur.

Distinct du formulaire « Questions au bureau » de l'espace membre (s22), qui est identifié et routé
par catégorie. Ne pas fusionner les deux modèles.

**Scindée le 24/09/2026, au moment du plan.** La limitation de débit des formulaires publics est
partie dans **s08b**, qui suit immédiatement. Motif : le plan atteignait neuf tâches pour une story
cotée 2, et la moitié « limitation » est exactement la ligne PRD « Limitation de débit des formulaires
publics », celle que s10 réemploie. L'ordre compte : s08 puis s08b est livrable, l'inverse ne l'est
pas — un limiteur sans formulaire ne protège rien.

Le boilerplate a `src/db/models/user-submission-model.ts` — vérifier s'il convient avant d'en créer
un nouveau. Server Action : suivre `rule-safe-server-action` et `rule-form-front-and-back`
(validation Zod partagée client/serveur, messages traduits).

---

## Story s08b-limitation-debit-formulaires — Protéger les formulaires publics du spam

**En tant que** membre du bureau **je veux** que les formulaires publics soient protégés du spam
**afin de** ne pas passer mon temps bénévole à trier des messages automatiques.

### Complexity

1

### Acceptance criteria

- [ ] Au-delà d'un nombre d'envois par heure et par visiteur fixé en paramètre de tenant, une soumission supplémentaire est refusée avec un message explicite ; en deçà du seuil, elle passe.
- [ ] Le compteur repose sur une empreinte d'adresse IP hachée : aucune adresse IP en clair n'est écrite en base.
- [ ] Une opération de purge supprime toute empreinte de plus de 24 h et n'en touche aucune autre ; elle s'exécute à chaque soumission et peut être appelée seule, hors de toute soumission — vérifié par un test sur des empreintes de part et d'autre des 24 h.

### Dependencies

s08

### Agentic notes

**Issue de la scission de s08**, décidée le 24/09/2026 au moment du plan : les trois critères
ci-dessus viennent de s08, mot pour mot. Le plan complet est déjà écrit — voir
`docs/plans/s08b-limitation-debit-formulaires.md`, tiré de celui de s08.

Réf. `PRD`, ligne « Limitation de débit des formulaires publics » (complexité 1), ajoutée au périmètre
en revue du découpage : un formulaire public sans protection est une porte ouverte au spam, qui
coûterait au bureau bénévole exactement le temps que le produit prétend lui rendre. Deux garde-fous
imposés par le PRD : compteur sur empreinte hachée et purge sous 24 h, pour ne pas faire entrer un
journal d'adresses IP — donnée personnelle sans règle de rétention — dans le produit. Rien à exporter
en s38 de ce fait.

**Un seul limiteur pour tout le produit.** s03 a déjà `rate_limit_event`, compté par jour calendaire.
Cette story le généralise — fenêtre horodatée, empreinte par usage, seuil en paramètre d'association —
au lieu d'en créer un second : **s10 doit réemployer celui-ci**, et deux tables rendraient le
troisième critère ambigu (« n'en touche aucune autre »). s03 garde son comportement.

**Qui déclenche la purge.** Une purge déclenchée seulement par une nouvelle soumission ne suffit pas :
sans trafic, les empreintes restent. Aucun déclencheur périodique n'existe encore — le cron système
arrive en s12b, le planificateur de l'ADR 006 en s26. Mécanisme retenu, par étapes : cette story
livre l'**opération de purge**, appelable seule (critère ci-dessus) et exécutée à chaque soumission ;
**s12b** en planifie l'appel quotidien sur le serveur, avant toute mise en ligne publique ; s26 peut
la reprendre dans `scheduled_job` sans changer l'opération. En développement, l'absence d'appel
périodique est sans conséquence : aucune adresse réelle n'y passe.

⚠️ **La RLS est forcée** : la purge s'exécute hors requête, donc sans association active, et une
suppression sans scope ne supprime rien **sans lever d'erreur**. Elle boucle sur les associations
sous `withTenant` ; `withRlsBypass()` est un point d'arrêt de revue.

---

## Story s09-analyses-eau — Publier un résultat d'analyse d'eau

**En tant que** membre du bureau **je veux** publier rapidement un résultat d'analyse d'eau
**afin que** tout visiteur puisse le consulter sans compte.

### Complexity

2

### Acceptance criteria

- [ ] Publier une analyse (date, affiche, texte facultatif, PDF) la fait apparaître en tête de la page publique des analyses.
- [ ] Le PDF se télécharge depuis la page publique sans authentification.
- [ ] Le texte est facultatif : une publication sans texte affiche la date, l'affiche et le lien du PDF, sans bloc vide ni libellé orphelin.
- [ ] Le formulaire de saisie ne demande que les quatre champs (date, affiche, texte facultatif, PDF) et publie en une seule soumission, sans étape intermédiaire.
- [ ] Les analyses sont listées par date décroissante et une analyse ne fuit pas vers une autre association.

### Dependencies

s04

### Agentic notes

Réf. `V5 §4.4`, `CDCT §4.4`. Publication **au moins mensuelle** par des bénévoles : l'exigence
dominante est la rapidité de saisie, pas la richesse du formulaire. C'est un critère de recette
(« le bureau publie une analyse d'eau sans intervention du prestataire »), donc un critère de design
autant que de code — à éprouver en `/ks-design`.

C'est un pilier de l'angle n°3 du PRD (contenu consultable **sans compte**) : la page ne doit jamais
passer derrière l'authentification, même par héritage de layout.

Stockage PDF : même adaptateur que s04, posé par s01b (pas Supabase, ADR 004). Servir le PDF sans
exposer un chemin devinable vers d'autres fichiers du tenant.

---

## Story s10-signalements-publics — Signaler une fuite ou un incident

**En tant que** visiteur **je veux** signaler une fuite ou un incident sans compte
**afin que** le bureau intervienne vite.

### Complexity

3

### Acceptance criteria

- [ ] Un signalement valide (catégorie, localisation, description, coordonnées facultatives) est enregistré, confirmé à l'écran et notifié par email aux adresses paramétrées du tenant.
- [ ] Le signalement apparaît dans une file de suivi en back-office avec le statut initial `signalé`.
- [ ] Le bureau fait passer un signalement de `signalé` à `en cours` puis à `résolu` ; chaque changement est horodaté et attribué à son auteur.
- [ ] Les catégories de signalement (fuite, voirie, éclairage, nuisance…) sont administrables par le bureau, pas figées dans le code, dans la limite de 10 ; la 11e est refusée avec un message explicite.
- [ ] Supprimer une catégorie ne supprime pas les signalements déjà reçus dans cette catégorie.
- [ ] Une catégorie peut porter une adresse de routage optionnelle : renseignée puis relue, elle revient inchangée ; laissée vide, elle se lit comme absente et non comme une chaîne vide.
- [ ] Modifier les adresses de notification dans les paramètres (s02) change les destinataires du signalement suivant.
- [ ] Un signalement public est enregistré sans lien vers un membre, même lorsque les coordonnées saisies correspondent exactement à celles d'un membre existant (aucun rapprochement automatique).
- [ ] Le formulaire public est soumis à la même limitation de débit que le formulaire de contact (s08b) : au-delà du seuil du tenant, une soumission supplémentaire est refusée avec un message explicite ; en deçà, elle passe.

### Dependencies

s02, s04, s08b

### Agentic notes

Réf. `V5 §4.3, §4.6`, `CDCT §4.3, §4.6`.

La ligne « Limitation de débit des formulaires publics » du PRD est **au pluriel** : elle couvre
autant ce formulaire que celui de s08. Réutiliser le limiteur livré par s08 (empreinte d'IP hachée,
purge sous 24 h), ne pas en écrire un second. C'est le seul autre formulaire ouvert sans compte du
produit — le laisser sans protection rouvrirait le vecteur de spam que la ligne ferme. Le PRD **généralise** au-delà de la fuite d'eau (voirie,
éclairage, nuisance) : le modèle est un signalement catégorisé, pas une table `fuites`. La V5 parle
déjà de « fuite ou d'incident » au §5.6.

Deux destinataires par défaut chez La Fourche (contact général + responsable forage), tous deux
**paramétrables** (s02) car « susceptibles de changer au fil des années ».

**Cette story possède le modèle de catégories du produit.** C'est la première à en avoir besoin, donc
c'est ici qu'il se conçoit générique — `{nom, email_destination?}`, plafond 10, administrable en BO,
avec un discriminant de domaine. s23 (questions au bureau) et s35 (petites annonces) le **réutilisent**
avec leur propre domaine ; aucune des deux ne le réimplémente. La propriété était en recouvrement
entre s10 et s23 en revue du découpage : elle est tranchée ici, au premier arrivé.

Le champ `email_destination` n'est pas utilisé par les signalements, dont les destinataires viennent
des paramètres du tenant (s02) : il est prévu pour s23. Le porter dès maintenant évite une migration, et
le critère d'aller-retour ci-dessus le prouve **ici** : une story ne doit pas livrer un champ qu'elle
ne teste pas, même quand son usage métier arrive plus tard. s23 en prouvera l'usage (le routage),
cette story en prouve la persistance.

Cette story livre la version **publique anonyme**. La version membre identifiée avec suivi de statut
est s22 et réutilise ce modèle et ce workflow — concevoir le lien vers un membre comme nullable dès
maintenant pour éviter une migration en s22.

---

## Story s11-seo — Rendre le site référençable

**En tant que** visiteur **je veux** trouver le site de l'association dans un moteur de recherche
**afin d'**accéder à ses informations sans en connaître l'adresse.

### Complexity

2

### Acceptance criteria

- [ ] Le sitemap liste toutes les pages publiées du tenant et aucune page en brouillon ; publier une page l'y ajoute.
- [ ] Chaque page publique expose un titre, une description et des métadonnées de partage renseignés par le bureau, avec un repli sur les valeurs du tenant si le champ est vide.
- [ ] `robots.txt` autorise l'indexation des pages publiques et exclut toute route authentifiée, back-office compris, par un préfixe qui couvre aussi les routes ajoutées ensuite.
- [ ] Le code de vérification Search Console est un paramètre de tenant, saisissable en back-office.
- [ ] Chaque association sert son propre sitemap et ses propres métadonnées sur son propre domaine.

### Dependencies

s02, s04, s05, s09

### Agentic notes

Réf. `V5 §4.5`, `CDCT §4.5`. Le boilerplate a déjà `src/app/sitemap.ts` et `src/app/robots.ts` : les
rendre conscients du tenant et du cycle de publication, ne pas repartir de zéro.

Aucune logique propre — c'est du réglage par tenant, d'où la complexité 2. Placée après les stories
de contenu parce qu'un sitemap sans contenu à indexer n'est pas testable.

---

# Bloc B — Espace membres (nov 2026)

## Story s12-membres-parcelles — Rattacher un membre à ses parcelles

⚠️ **Scindée le 30 septembre 2026, au plan** (arbitrage de l'utilisatrice) : dix critères, un modèle
daté, sept écrans et une capacité d'ouverture de compte que s03 n'a pas livrée. s12 garde les fiches,
les parcelles, les ventes et les coordonnées ; **s12d-comptes-membres** prend l'ouverture et la
fermeture du compte d'un membre (ex-critère 9) et « Mes parcelles » dans l'espace membre
(ex-critère 10). La frontière avec s03 décrite plus bas est désormais celle de s12d.

**En tant que** membre du bureau **je veux** gérer les propriétaires et leurs parcelles avec les
périodes de propriété **afin que** l'historique reste attaché au bon propriétaire après une vente.

### Complexity

4

### Acceptance criteria

- [ ] Le bureau crée un membre (identifiant autogénéré, indépendant du numéro de parcelle **et** de l'email) et lui rattache une ou plusieurs parcelles avec une date de début de propriété.
- [ ] Enregistrer une vente clôture la période de propriété du vendeur et ouvre celle de l'acquéreur, sans supprimer ni modifier la période close.
- [ ] Le propriétaire d'une parcelle se lit à une date donnée : pour une parcelle vendue, une date antérieure à la vente renvoie l'ancien propriétaire et une date postérieure le nouveau — vérifié par un test sur une parcelle vendue. Le rattachement des relevés (s18) et des documents (s32) s'appuie sur cette lecture datée et se vérifie dans ces stories, qui en portent le critère ; celui des factures se vérifie en s19, qui en porte le critère.
- [ ] Une parcelle ne peut pas avoir deux propriétaires sur des périodes qui se chevauchent ; la tentative est refusée avec un message explicite.
- [ ] Un membre possédant plusieurs parcelles est un seul compte, avec la liste de ses parcelles.
- [ ] Le bureau saisit et met à jour les coordonnées d'un membre depuis sa fiche : adresse postale, téléphone, adresse email — y compris pour un membre qui n'a pas de compte.
- [ ] Le bureau crée une fiche membre **sans adresse email** : la fiche existe, aucun compte de connexion n'est créé, et elle est marquée « joignable par courrier uniquement ».
- [ ] Une fiche marquée « joignable par courrier uniquement » et dépourvue d'adresse postale est signalée comme incomplète dans la liste des membres : elle ne serait joignable par aucun canal.

### Dependencies

s01, s03, s03b

### Agentic notes

Réf. `V5 §5.1`, `CDCT §5.1`. **Cœur du modèle de données du produit** — tout le bloc B en dépend.

Risque (complexité 4) : ce n'est pas une clé étrangère `parcelle → membre_actuel`, mais une relation
**datée** (période de propriété). Le piège classique de l'agent est de coder la FK simple, qui passe
tous les tests naïfs et casse silencieusement le jour de la première vente. Le test de la parcelle
vendue est le test qui compte — l'écrire en premier (`tdd-skill`).

Résolution du propriétaire « au moment des faits » : prévoir dès maintenant la fonction qui, pour une
parcelle et une date, retourne le propriétaire d'alors. s18, s19, s28 et s32 l'appellent toutes.

**L'adresse postale est produite ici, et nulle part ailleurs.** s16 ne couvre que le self-service
d'un membre **connecté** — or les ~100 membres joignables par courrier n'ont, par construction, aucun
compte. Sans saisie côté bureau, le publipostage de s28 n'aurait aucune adresse à imprimer : c'est le
défaut relevé en revue du découpage, qui rendait inexécutable l'angle n°2 du PRD. Le critère de fiche
incomplète est ce qui rend la lacune visible en s12 plutôt qu'en s28, quinze stories plus loin.

**Frontière avec s16** : le bureau saisit et corrige les coordonnées de n'importe quel membre (ici) ;
un membre connecté corrige les siennes (s16). Même modèle, deux points d'entrée — pas deux modèles.

**Frontière avec s03** : s03 possède le cycle de vie du compte de connexion (ouverture, fermeture,
lien magique) ; s12 possède la fiche membre, ses coordonnées et son attribut « a une adresse email ». Le critère
d'ouverture/fermeture ci-dessus **appelle** la capacité de s03, il ne la réimplémente pas. Une
seconde implémentation de l'ouverture de compte dans s12 serait un défaut de review.

Le marquage « joignable par courrier uniquement » est un **attribut du modèle membre, porté ici** et
non par l'import (s13) : le bureau crée des fiches à la main tout au long de la vie de l'association
— une parcelle vendue à un acquéreur sans email est le cas nominal, pas l'exception. C'est ce champ
que s28 (publipostage) et s25 (cibles de campagne) consomment ; sans lui en s12, un membre créé
manuellement disparaîtrait des deux canaux de communication. Défaut relevé en revue du découpage.

Ne pas déduire l'absence d'email d'une chaîne vide, et ne pas la contourner par une adresse fictive :
une adresse inventée casse à la fois le ciblage des campagnes et la complétude du publipostage
(email ∪ courrier = toute la cible).

L'identité du membre est une **clé primaire arbitraire** (`V5 §5.1`), et c'est elle que référencent
toutes les autres tables. Ni l'email ni le numéro de parcelle ne sont une identité : le premier est
absent chez 100 membres sur 400 et peut changer, le second se transmet à la vente — l'utiliser comme
clé ferait justement transférer l'historique que le modèle daté sert à retenir. C'est le même
raisonnement que pour la parcelle, appliqué à l'email.

**Bloquant conformité** : la règle « accès coupé une fois la cotisation soldée, données conservées »
(`V5 §5.1`) attend un arbitrage RGPD. Cette story livre **le modèle daté et la conservation** ; elle
ne code **ni purge, ni coupure automatique d'accès**. Le noter dans le plan pour que la review ne
le compte pas comme un manque.

Ne pas agréger les factures ici : c'est Pennylane qui produit la facture consolidée du membre
multi-parcelles (s19/s20), le site n'agrège rien.

**Amendé le 15 novembre 2026** (réponses de La Fourche, `docs/Admin-MEL/questions-factures-la-fourche.md`
12 et 13, `questions-import-membres-la-fourche.md` 2, 8 et 10). Le modèle livré ici n'est pas modifié et
ses critères restent vrais ; ce qu'il porte se précise :

- **L'unité du service est le terrain**, pas le propriétaire : un terrain = un compteur d'eau = une
  cotisation = une facture par an = un droit de vote, même quand il regroupe plusieurs parcelles
  cadastrales jumelées (`AE 215-352`, compteur partagé). Les parcelles sans eau ne cotisent pas. La
  phrase ci-dessus sur la facture consolidée est donc caduque : il n'y a pas de facture commune à
  plusieurs terrains.
- **Une même personne peut posséder plusieurs terrains** et doit s'y retrouver avec un seul accès : c'est
  s53. Aujourd'hui une fiche désigne un seul compte (ADR 037) et une adresse ne peut figurer que sur une
  seule fiche de l'association.
- **La règle de coupure est arrêtée** par La Fourche : accès du vendeur conservé six mois, puis fermé ;
  l'espace reste consultable par le bureau. Elle est codée par s57. Le conseil RGPD reste à consulter sur
  la durée de conservation : le délai est un paramètre de tenant, la purge reste exclue.

---

## Story s12a-retrait-supabase — Se passer de Supabase

⚠️ **Story hors du tableau de périmètre du PRD**, comme s12b et s12c. Elle ne porte aucune ligne du
tableau, mais elle solde la seconde moitié d'une **contrainte explicite du PRD** : « le stockage de
fichiers du boilerplate (Supabase) et l'email (Resend) devront être remplacés ». s03 a fermé le volet
email (contrat `EmailTransport`), s01b a posé l'adaptateur `local` — mais rien ne **retirait**
Supabase. Décidée le 2026-09-20, après la livraison de s03, en dressant la liste des paramétrages du
premier déploiement.

⚠️ **Identifiant intercalé, dérogation assumée** : `s12a` partage son préfixe avec s12, s12b et s12c
sans dépendre de s12. L'id porte l'ordre d'exécution, pas une parenté. Conséquence connue
(`AGENTS.md`) : un nom approximatif comme `s12` ne se résout plus tout seul — taper l'identifiant
complet ou le slug.

**En tant que** prestataire (SuperAdmin) **je veux** que l'application démarre et serve les fichiers
sans compte Supabase **afin que** la mise en ligne ne dépende pas d'un service que le produit
n'utilise plus.

### Complexity

2

### Acceptance criteria

- [ ] Le build de production démarre et sert le site d'une association **sans aucune variable Supabase définie** — vérifié en lançant le serveur avec ces variables absentes de l'environnement.
- [ ] Les deux écrans d'envoi d'image hérités du boilerplate — logo d'organisation (`src/components/features/organization/`) et avatar d'utilisateur (`src/components/features/user/`) — sont **retirés** avec leurs actions et leurs tests : plus aucune route de l'application n'offre d'envoyer une image vers Supabase, et les parcours e2e existants passent toujours.
- [ ] Aucun module de `src/` n'importe `@supabase/*` — vérifié par un test de garde, sur le modèle de `provider-imports.test.ts` pour les fournisseurs d'email.
- [ ] Les paquets `@supabase/*` ne figurent plus ni dans `package.json` ni dans le lockfile, et `pnpm install --frozen-lockfile` passe.
- [ ] Les variables `SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_BUCKET` ont disparu de `src/env-schemas.ts`, `src/env.ts`, `env.example`, `scripts/init-env.ts` et `.github/workflows/ci.yml` ; un environnement qui les définit encore démarre sans erreur (elles sont simplement ignorées).
- [ ] Un `STORAGE_TYPE` absent donne l'adaptateur `local`, jamais `supabase`.
- [ ] Aucune règle ni page de documentation ne décrit plus un flux de fichiers vers Supabase : `.claude/rules/01-presentation/rule-upload-file.md` et ses copies `.cursor` ne citent que l'adaptateur `local`, les notes de s16 ne renvoient plus à l'écran de coordonnées supprimé, et `pnpm check:rules` passe.

### Dependencies

s01b

### Agentic notes

**À livrer avant s12b** : la mise en ligne n'a pas à porter les variables d'un service que le produit
n'utilise plus, et la checklist de déploiement s'en trouve raccourcie d'autant.

Réf. `ADR 004` (fichiers sur le disque du VPS, en remplacement de Supabase Storage), `ADR 015`
(fichiers d'identité), `.claude/rules/01-presentation/rule-upload-file.md`.

**État d'entrée vérifié le 2026-09-20.** L'adaptateur `local` existe depuis s01b et sert le logo et
le favicon des associations. Mais Supabase est toujours câblé, à trois endroits :

- `src/env-schemas.ts` **exige** `SUPABASE_ANON_KEY` côté serveur, `NEXT_PUBLIC_SUPABASE_URL` et
  `NEXT_PUBLIC_SUPABASE_BUCKET` côté client : sans elles, l'application refuse de démarrer, alors
  qu'elle ne s'en sert plus pour son propre besoin ;
- `src/lib/files/storage/env.ts` déclare `STORAGE_TYPE: z.enum(['supabase', 's3']).default('supabase')`,
  et `src/db/repositories/files-repository.ts` construit son stockage à partir de cette valeur **au
  chargement du module** ;
- deux formulaires hérités appellent encore `uploadImageForEntityService` :
  `src/components/features/organization/action.ts` (logo d'organisation) et
  `src/components/features/user/action.ts` (avatar). Ce sont eux qui écriraient vers Supabase.

**Le piège : rendre les variables facultatives ne suffit pas.** Sans les deux formulaires traités,
l'échec se déplacerait simplement du démarrage vers l'envoi de fichier, où il se verrait plus tard et
plus mal.

**Arbitrage rendu le 2026-09-20 : les deux écrans partent.** Le logo d'organisation du boilerplate
fait doublon avec l'identité d'association de s01b, réglée par le bureau ; l'avatar d'utilisateur
n'apparaît dans aucune story du découpage. Les retirer supprime la dernière voie d'écriture vers
Supabase au lieu de la déplacer. Conséquence à traiter dans la même story : les notes de **s16**
citent `src/components/features/user/edit-user-profile.tsx` comme référence de l'écran de
coordonnées — cette référence doit être remplacée, sans quoi s16 pointera vers un fichier absent
quinze stories plus loin.

**Ne pas déborder sur les stories de contenu.** s04 (pages du CMS) et s31 (documents partagés) posent
leurs propres flux de fichiers sur l'adaptateur `local` : cette story ne les anticipe pas, elle
retire seulement ce qui reste de Supabase.

**Documentation du boilerplate.** Les pages MDX de `src/app/[locale]/docs/` décrivent encore la
configuration Supabase. Elles appartiennent au socle hérité : les corriger ou les retirer est un
choix à porter au plan, pas un oubli à constater en revue.

**Vérification finale** : `pnpm lint`, `pnpm check:rules`, `pnpm test --run`, `pnpm build`, et la
suite e2e, qui couvre déjà l'envoi du logo d'association par l'adaptateur `local`.

---

## Story s12b-mise-en-ligne — Mettre le site en ligne

⚠️ **Story hors du tableau de périmètre du PRD**, comme s12c qui la suit. Elle ne porte aucune ligne
du tableau, mais le critère de succès « mise en production effective sur le VPS avant fin mai 2027 »
(`PRD`, Success criteria) la rend obligatoire. Décidée le 17 septembre 2026, écrite pour lever le
majeur M4 de la revue du découpage, puis séparée de la sauvegarde (s12c) par la revue suivante (M5).

**En tant que** prestataire (SuperAdmin) **je veux** déployer l'application sur un VPS **afin que**
chaque association soit servie en HTTPS sur son propre domaine.

### Complexity

3

### Acceptance criteria

- [ ] Sur le serveur déployé, le domaine d'une association provisionnée répond en HTTPS avec un certificat valide et sert le site de cette association ; un domaine inconnu répond 404 — vérifié par un test de fumée lancé contre l'URL déployée, sur deux domaines d'associations distinctes.
- [ ] Une requête HTTP (non chiffrée) vers le domaine d'une association est redirigée vers HTTPS.
- [ ] Déployer une nouvelle version applique les migrations en attente avant que la nouvelle version ne serve des requêtes ; une migration en échec interrompt le déploiement et laisse la version précédente en service.
- [ ] Un redéploiement conserve les fichiers déjà téléversés : un logo envoyé avant le redéploiement est toujours servi après.
- [ ] Après l'ajout du domaine d'une nouvelle association dans la configuration du serveur, ce domaine répond en HTTPS avec un certificat valide et sert cette association — vérifié par le même test de fumée.
- [ ] Sur le serveur déployé, la purge des empreintes des formulaires publics (s08b) est appelée au moins une fois par jour sans intervention humaine : une empreinte de plus de 24 h ne survit pas à l'appel planifié suivant.

### Dependencies

s01, s01b, s03, s03c, s08b, s12a, s44, s45, s46, s46b, s47

### Agentic notes

Réf. `PRD` (Constraints : hébergement ; Success criteria : mise en production), `ADR 001` (VPS
unique infogéré par le prestataire), `ADR 003` (tenant par domaine), `ADR 004` (fichiers sur le
disque).

**Écrite pour « un VPS », sans dépendre du fournisseur.** Le premier déploiement se fait sur le VPS
personnel du prestataire, en environnement temporaire ; la production cible est le VPS LWS du
contrat. L'infogérance est celle du prestataire dans les deux cas, ce que dit déjà l'ADR 001 : pas
d'ADR nouveau pour l'hébergement. En revanche les choix techniques propres à cette story (mode de
déploiement, reverse proxy et certificats) sont des décisions structurelles : un ADR de déploiement,
tranché en `/ks-research`.

**Pas encore de domaine client** (réserve du CDCT, non bloquante). Le test de fumée tourne sur des
sous-domaines d'un domaine du prestataire, ce que l'ADR 003 prévoit explicitement pour la recette :
c'est un domaine comme un autre dans la table `organization`.

Risque (complexité 3) : quatre pièges d'exploitation, dont aucun ne se voit en développement.

**Piège n°1 — le reverse proxy et l'en-tête `Host`.** Le tenant est résolu d'après le domaine appelé
(ADR 003). Un proxy qui réécrit `Host` vers `localhost:3000` rend **toutes** les associations en 404,
sans aucune erreur ailleurs. C'est pourquoi le test de fumée porte sur deux domaines.

**Piège n°2 — le retour arrière d'une migration.** « Laisser la version précédente en service »
suppose que la migration est appliquée **avant** la bascule et qu'un échec arrête tout avant elle.
Une migration appliquée à moitié n'a pas de retour automatique : Drizzle n'écrit pas de migration
descendante. Le déploiement s'arrête donc sur l'échec, avant la bascule, et la sauvegarde de s12c
couvre le reste — ne pas promettre davantage.

**Piège n°3 — les certificats sur plusieurs domaines.** Un domaine par association, et six
associations à terme : le certificat de chaque domaine doit s'obtenir et se renouveler sans
intervention manuelle. Un certificat unique listant tous les domaines oblige à le réémettre à chaque
nouvelle association et casse tous les sites si un seul domaine échoue à la validation.

**Piège n°4 — le build.** `production.yml` et `preview.yml`, restes du boilerplate qui ne déployaient
rien, ont été **retirés du dépôt le 2026-09-20** (Quick Fix) : cette story n'a plus à les nettoyer,
mais la revue vérifiera qu'aucun workflow restant ne prétend déployer ce qu'il ne déploie pas.
`production.yml` échouait faute de secrets : sous Cache
Components, le prerender traverse les façades. Où se fait le build (sur le serveur ou en CI), avec
quelles variables, et comment le résultat arrive sur le serveur : à trancher en `/ks-research`, sans
jamais committer un `.env`. Le `Dockerfile` et le `docker-compose.yml` du dépôt servent
l'environnement de développement, pas la production (`docs/architecture.md`) : ne pas les réutiliser
tels quels.

**`BETTER_AUTH_URL` et `NEXT_PUBLIC_APP_URL` sont mono-valeur**, alors que le produit sert plusieurs
domaines. Le lien de connexion propre au domaine de chaque association est un critère de s03c, livrée
avant cette story : le déploiement ne doit pas le défaire. Ne pas figer ces variables sur le domaine
du premier tenant comme si c'était le seul, et vérifier que le mécanisme retenu en s03c (origines de
confiance, cookies) fonctionne sur le serveur réel pour les deux domaines du test de fumée.

**`LOCAL_STORAGE_ROOT` vit hors du répertoire de l'application déployée**, sur un chemin qui survit
aux redéploiements ; sinon chaque déploiement efface les fichiers, ce que le critère du logo
détecte.

**Le cron système des tâches planifiées.** Cette story y installe la purge quotidienne des empreintes
de s08b, s12c y ajoute les sauvegardes et s26 le déclencheur du planificateur de l'ADR 006. Cette story choisit **où** vivent ces planifications sur le serveur et
le documente, pour que les deux suivantes n'aient pas à le chercher.

**À vérifier en review, pas en test** : qu'ajouter un domaine ne demande aucune modification du code
de l'application (c'est une propriété du diff), et que la procédure d'ajout d'un domaine et de
déploiement est écrite dans la documentation d'exploitation (c'est une propriété de la
documentation). Le critère testable est celui du nouveau domaine servi en HTTPS. De même, qu'aucun
workflow restant ne prétende déployer ce qu'il ne déploie pas : c'est une propriété du diff.

**Hors de cette story** : la sauvegarde (s12c), la supervision applicative (Sentry reste tel quel),
la montée de version du système du VPS.

---

## Story s12c-sauvegarde — Sauvegarder et restaurer les données

⚠️ **Story hors du tableau de périmètre du PRD**, pour la même raison que s12b. s13 l'attend : on
n'importe pas les données réelles de quatre cents propriétaires sur un serveur qui ne sait pas les
restaurer.

**En tant que** prestataire (SuperAdmin) **je veux** sauvegarder la base et les fichiers de toutes
les associations **afin qu'**aucune perte du serveur ne fasse disparaître leurs données.

### Complexity

3

### Acceptance criteria

- [ ] Une sauvegarde produit, pour un même horodatage, une copie de la base **et** une copie du répertoire de fichiers (`LOCAL_STORAGE_ROOT`).
- [ ] La sauvegarde contient les lignes de **tous** les tenants : après restauration, le nombre de lignes de chaque table métier est identique à celui de la base d'origine, pour chacune des associations — vérifié par un test automatisé sur deux tenants.
- [ ] Restaurer une sauvegarde sur une base vide et un répertoire vide rend une application dans laquelle **toute clé de fichier référencée en base** désigne un fichier présent — vérifié par le même test, sur l'inventaire des colonnes de clé de fichier décrit dans les notes.
- [ ] Ajouter une colonne de clé de fichier qui suit la convention de nommage, sans la déclarer à l'inventaire, fait échouer ce test — vérifié en ajoutant une colonne de contrôle.
- [ ] La sauvegarde s'exécute sans intervention humaine, à une fréquence planifiée, et ne demande aucune confirmation interactive.
- [ ] Chaque sauvegarde est écrite dans un répertoire de sauvegarde distinct de la racine des fichiers et du répertoire déployé ; sa destination vient de la configuration, pas du code.
- [ ] Les sauvegardes plus anciennes que la durée de conservation configurée sont supprimées, sur le serveur comme à destination ; la durée vient de la configuration.
- [ ] Une sauvegarde en échec (base, fichiers ou copie distante) sort en erreur et ne produit jamais une archive partielle présentée comme réussie.
- [ ] L'absence de sauvegarde réussie dans la fenêtre attendue déclenche une alerte reçue par le prestataire hors du serveur, par un canal qui ne dépend ni de l'application ni de son adaptateur d'envoi d'emails — que la sauvegarde ait échoué ou qu'elle ne se soit pas lancée du tout.

⚠️ **Critère 6 amendé le 5 novembre 2026** (arbitrage de l'utilisatrice : un seul serveur, un seul client).
Il exigeait une copie **hors du serveur**. Les sauvegardes restent désormais sur le serveur qui les produit :
la perte du disque emporte les données **et** leurs sauvegardes. Risque accepté (ADR 045), seul filet connu
hors disque : la sauvegarde infogérée du VPS chez LWS, à vérifier. La copie hors du serveur et le chiffrement
sont reportés à la signature d'un deuxième client. Autres arbitrages : sauvegarde tous les deux jours, rétention
de 15 jours, alerte par email via un signal de vie externe.

### Dependencies

s01b, s04, s05, s06, s09, s12b

### Agentic notes

Réf. `ADR 002` (rôles et RLS), `ADR 004` (conséquences et points à vérifier : « une restauration
rendrait une base cohérente pointant vers des documents disparus »), `ADR 015`.

Les choix techniques propres à cette story (rôle de sauvegarde, outil de copie distante, canal
d'alerte) sont des décisions structurelles : un ADR, tranché en `/ks-research`.

Risque (complexité 3) : **une sauvegarde qui ne restaure pas ne se voit que le jour où on en a
besoin.** C'est pourquoi les critères portent sur la restauration et non sur la production d'un
fichier. Le test de restauration est celui qui compte — l'écrire en premier (`tdd-skill`). Il se
joue en CI sur le Postgres éphémère (`rule-ci-cd-devops`), pas sur la base de preview : seed, deux
tenants, des fichiers par tenant, sauvegarde, restauration dans une base et un répertoire vides,
comparaison.

**Piège n°1 — la RLS forcée et `pg_dump`.** `db_backup.sh` se connecte avec `DATABASE_URL`, donc
avec `asl_app`, qui ne voit rien hors d'un scope de tenant (ADR 002). Et `FORCE ROW LEVEL SECURITY`
s'applique **aussi au propriétaire des tables** : passer à `DATABASE_MIGRATION_URL` ne suffit pas
forcément. Selon le rôle et les options, `pg_dump` échoue (`row_security` désactivé face à une policy
qui s'applique) ou, pire, sort une sauvegarde **vide de toute ligne métier** — le « zéro résultat
inexpliqué » d'AGENTS.md, version catastrophe. La même question se pose à la restauration : les
insertions passent sous la policy. Trancher en `/ks-research` quel rôle sauvegarde et restaure
(rôle dédié `BYPASSRLS`, ou porte `app.bypass_rls` posée pour la session), et le prouver par le
critère de comptage sur deux tenants. Tout nouveau contournement de la RLS est un point d'arrêt de
revue : le justifier dans l'ADR.

**Piège n°2 — la base et les fichiers ne sont pas pris au même instant.** Un logo remplacé entre le
dump et la copie du répertoire laisse une clé orpheline. Ordre à retenir : base d'abord, fichiers
ensuite — un fichier en trop est inoffensif, une clé sans fichier ne l'est pas. Le critère de
restauration le vérifie.

**Inventaire des clés de fichier — pas une liste écrite dans le test.** À la livraison de cette
story, cinq familles de fichiers existent : l'identité (`identity_logo_key`, `identity_favicon_key`,
s01b), les images de blocs de page (s04), l'image d'une actualité (s05), la photo d'une fiche du
bureau (s06) et les PDF d'analyses d'eau (s09). Vérifier en `/ks-research` lesquelles ont leur propre
colonne et lesquelles réutilisent celle de s04. Le test lit la liste des colonnes de clé de fichier à
**un seul endroit** du code, que chaque story qui stocke des fichiers complète ensuite (s31, s32,
s34, s36) ; il échoue si une colonne listée n'existe pas. **Détection inverse** : adopter une
convention qui rend une colonne de clé de fichier reconnaissable dans le schéma (nommage ou
type), à trancher en `/ks-research`, et faire échouer le test sur toute colonne qui suit la
convention sans figurer à l'inventaire (critère dédié) — c'est ce qui transforme l'oubli en test
rouge, comme s39 pour l'export. Une énumération recopiée
dans le test finit par oublier une famille — c'est le défaut que s38 et s39 traitent pour l'export.

**Piège n°3 — une alerte qui passe par ce qu'elle surveille.** L'application envoie ses emails par
Brevo, derrière l'adaptateur de s03 et le budget quotidien par association de s52 (à venir : s12c s'exécute avant et n'en dépend pas). L'alerte n'y
passe pas : elle ne concerne aucune association, elle ne doit pas consommer leur budget, et elle doit
partir même si l'application est tombée. Le critère vise une **absence de succès**, pas seulement un
échec signalé, parce qu'un cron qui ne tourne plus ne produit aucune erreur — c'est le « silence »
que l'ADR 006 redoute pour ses propres tâches. Un signal de vie envoyé à chaque succès vers un
service externe, qui alerte quand il cesse d'arriver, couvre les deux cas ; le choix revient à
`/ks-research`.

**Ce qui existe et s'étend, sans dupliquer** : `db_backup.sh` et `db_restore.sh` ne couvrent que
Postgres (ADR 004, conséquences). Le premier demande une confirmation au clavier et lit
`.env.production` : inutilisable par un cron en l'état. Le second porte un garde-fou
(`DATABASE_URL="dangerous"`) contre la restauration accidentelle de la production : le conserver
sous une forme équivalente, la restauration sur la production doit rester un acte délibéré.

Les sauvegardes locales, avant copie, vivent comme `LOCAL_STORAGE_ROOT` hors du répertoire de
l'application déployée (voir s12b). La planification s'installe à l'endroit choisi et documenté par
s12b.

**Configuration d'exploitation, pas paramètre d'association.** Fréquence, destination distante,
durée de conservation et fenêtre d'alerte sont des réglages du serveur (`@/env` ou configuration du
planificateur système), pas des lignes d'`organization_setting` : la règle « rien en dur » d'ADR 010
vise les valeurs propres à une association, et une sauvegarde couvre toutes les associations à la
fois. Les identifiants de la destination distante sont des secrets.

**À vérifier en review, pas en test** : qu'un exercice de restauration a été mené au moins une fois
**sur le serveur réel** avant l'import de s13, et que la documentation d'exploitation en consigne la
date et la durée. C'est une propriété de l'exploitation ; le critère testable est la restauration
automatisée en CI.

---

## Story s12d-comptes-membres — Ouvrir et fermer le compte d'un membre

⚠️ **Scindée de s12 le 30 septembre 2026, au plan** (arbitrage de l'utilisatrice). Porte les
ex-critères 9 et 10 de s12. Id intercalé parce que l'ordre compte : s13 (import), s14 (rôles) et s42
(invitation) supposent qu'une fiche avec email a un compte, et toute story où un membre propriétaire
se connecte en dépend, directement ou par elles.

**En tant que** membre du bureau **je veux** qu'une fiche membre dotée d'une adresse email ait un
compte connectable, et qu'il se referme quand l'adresse est retirée, **afin que** chaque propriétaire
joignable par email puisse accéder à son espace, et à lui seul.

### Complexity

3

### Acceptance criteria

- [ ] Renseigner une adresse email sur une fiche « courrier uniquement » lui ouvre un compte connectable sur cette association ; la retirer referme l'accès sans supprimer la fiche ni son historique.
- [ ] Une fiche créée avec une adresse email a un compte connectable dès sa création, y compris les fiches qui avaient déjà une adresse avant cette story.
- [ ] Une adresse déjà connue du produit (même personne dans une autre association) réutilise son compte au lieu d'en créer un second ; fermer l'accès ici ne touche pas à son accès ailleurs.
- [ ] Un membre ne voit que ses propres parcelles, actuelles et passées, dans son espace ; l'accès à la fiche d'un autre membre est refusé.
- [ ] Après sa connexion, un membre propriétaire arrive sur « Mes parcelles », à l'adresse de l'espace membre fixée par s46 (`/dashboard`), par la destination de s46b.
- [ ] Retirer l'adresse d'une fiche dont le compte a une session ouverte coupe l'accès à la requête suivante, sans attendre l'expiration de la session.

### Dependencies

s03, s03c, s12, s46, s46b

### Agentic notes

Réf. `V5 §5.1`. Design : `docs/designs/s12-membres-parcelles.md`, écran 6 (« Mes parcelles ») et les
états de compte des écrans 2 et 3 (`2f`, `3f`, `3g`, `3h`).

**Après s46 et s46b** : `/dashboard` est l'espace membre, vidé du tableau de bord du boilerplate
(s46), et la destination après connexion d'un membre propriétaire y pointe déjà (s46b). Cette story
remplace la page minimale de s46 par « Mes parcelles » ; elle ne retouche pas la destination. Créer
le compte directement (`createUserDao`, voir la recherche), puisque s46b ferme l'inscription
publique.

**Frontière avec s03** : s03 a livré le lien magique et « un lien ne crée jamais de compte », **pas**
de capacité « ouvrir / fermer un compte de membre » (recherche de s12). Elle se crée **ici, une seule
fois**, en service réutilisable : s13 et s42 l'appellent, aucune ne la réimplémente.

`user.email` est **unique sur toute la plateforme** : ouvrir un compte réutilise le `user` existant
(précédent `provisionOrganizationService`). Fermer l'accès retire la ligne `member` de **cette**
association, jamais le `user`, et **jamais une ligne dont le rôle n'est pas `member`** : retirer
l'adresse de la fiche d'un membre du bureau ne doit pas lui retirer le bureau.

Ouvrir un compte **n'envoie rien** : l'invitation et le lancement sont s42.

**Aucune coupure automatique** liée à la cotisation (arbitrage RGPD en attente, note de s12).
**Amendé le 15 novembre 2026** : La Fourche a fourni la règle (accès du vendeur six mois, puis coupure),
codée par s57 ; s53 et s54 élargissent le lien fiche ↔ compte posé ici (ADR 037).

---

## Story s13-import-initial-membres — Charger la liste des membres existants

**En tant que** SuperAdmin **je veux** importer la liste des propriétaires fournie par l'association
**afin d'**ouvrir le service sans saisie manuelle de plusieurs centaines de fiches.

### Complexity

3

### Acceptance criteria

- [ ] L'import se fait depuis le back-office, par téléversement du fichier : le parcours complet (choisir l'association, déposer le fichier, lire le rapport) s'accomplit à l'écran, sans ligne de commande ni accès direct à la base.
- [ ] Importer un fichier (nom, adresse postale, email, parcelle) crée les membres, leurs coordonnées et leurs rattachements de parcelle dans le tenant visé.
- [ ] Une ligne sans adresse postale ni email est rejetée et signalée dans le rapport : le membre ne serait joignable par aucun canal.
- [ ] Plusieurs lignes portant le même propriétaire produisent **un seul** compte avec plusieurs parcelles, pas plusieurs comptes.
- [ ] Une ligne sans email crée le membre et sa parcelle, sans compte de connexion, et le marque comme joignable par courrier uniquement.
- [ ] Les lignes invalides sont rejetées ligne à ligne, listées dans un rapport, et n'empêchent pas l'import des lignes valides.
- [ ] Relancer le même import ne duplique aucun membre ni aucune parcelle.

### Dependencies

s12, s12d, s12c

### Agentic notes

Réf. `PRD` (« Import initial des membres d'une association », complexité 3), `V5 §2`, `CDCT §2`.
Import réalisé par le prestataire au démarrage, puis création unitaire par le bureau (couverte par
s12).

**Prérequis d'exploitation, hors de cette story** : avant d'importer les données réelles d'une
association, la sauvegarde de la base **et** des fichiers du disque (s01b, ADR 004) doit être
opérationnelle sur le serveur. Elle revient à s12c-sauvegarde, d'où la dépendance (revue du
découpage I-12, puis M4).

Risque (complexité 3, alignée avec le PRD) : la **clé de dédoublonnage n'est pas tranchée**, et son mode de défaillance est grave — fusionner deux propriétaires distincts leur
donnerait accès aux documents et aux factures l'un de l'autre. Ce n'est pas un import anodin : c'est
un import qui crée des identités. En cas d'ambiguïté, remonter au rapport pour arbitrage humain,
jamais fusionner d'office.

**À vérifier en review, pas en test** : qu'aucune étape du provisioning ne demande d'écrire du code.
C'est une propriété du processus, pas un comportement observable — le critère testable est celui du
parcours à l'écran.

**Pourquoi un écran et non un script** : le critère de succès du PRD exige qu'une deuxième
association soit provisionnée « sans écrire une ligne de code : uniquement configuration, activation
de modules et chargement de sa liste de membres ». Un script maintenu par le prestataire et relancé à
la main pour chaque client échouerait à ce critère — et il y a six associations à charger, pas une.
C'est ce qui justifie de chiffrer cette story au périmètre plutôt que de la traiter en opération
d'installation.

Cette story pose le **motif d'import du produit** (téléversement, validation ligne à ligne, rapport
d'erreurs, idempotence) que s17 réutilise pour les relevés d'eau. Le concevoir réutilisable ici
évite deux implémentations divergentes ; c'est aussi pourquoi s13 est ordonnée avant s17.

**Comptage tranché par le client le 6 septembre 2026** — la divergence entre `V5 §2` (300) et
`V5 §3.3` (« 100 des 400 ») est levée : **400 propriétaires au total**, dont **300 avec une adresse
email** (fiche membre + compte connectable) et **100 sans** (fiche membre, aucun compte, joignables
par courrier uniquement). L'import crée donc 400 fiches et 300 comptes.

Les deux chiffres du CDC n'étaient pas contradictoires, ils comptaient deux choses différentes :
les comptes d'un côté, les propriétaires de l'autre. C'est le total de 400 qui dimensionne la
volumétrie (s32) et la cible du publipostage (s28), pas le 300.

Ce comptage ne dispense pas du regroupement : un propriétaire de plusieurs parcelles reste **une**
fiche membre. Le critère de dédoublonnage porte sur les lignes du fichier, pas sur le total attendu.

> **Remplacé le 15 novembre 2026 par le modèle de s53** : une fiche par client Pennylane, donc par
> terrain, et **un seul compte** par personne, relié à toutes ses fiches. Le paragraphe ci-dessus
> décrit l'hypothèse de l'époque. L'import livré rejette une ligne dont l'adresse est déjà portée par
> une autre fiche, alors que le critère 4 promettait un seul compte : c'est s53 qui corrige ce
> comportement.

Piège du dédoublonnage : **l'email ne peut pas être la clé de regroupement**, puisque 100 lignes n'en
ont pas et qu'un foyer peut en partager un. La clé de rapprochement des lignes du fichier est à
trancher en `/ks-research` sur le fichier réel (nom + adresse ? identifiant fourni par le bureau ?),
et elle reste une clé **d'import** : la fiche créée, elle, porte sa propre clé primaire arbitraire.
Les cas ambigus doivent remonter au rapport pour arbitrage humain plutôt que d'être fusionnés
d'office — fusionner deux propriétaires distincts leur donnerait accès aux documents l'un de l'autre.

Le marquage « joignable par courrier uniquement » est **défini en s12**, pas ici : l'import le
renseigne pour les 100 lignes sans email, il ne l'invente pas. C'est ce champ qui réintègre le quart
de membres aujourd'hui hors système (angle n°2 du PRD).

**L'adresse postale fait partie du fichier d'import**, au même titre que le nom et la parcelle : sans
elle, les 100 membres sans email entrent dans le produit sans aucun canal de contact, et le
publipostage de s28 n'a rien à imprimer. Si le fichier réel transmis par le bureau ne la porte pas,
c'est un point bloquant à remonter en `/ks-research`, pas une colonne à rendre facultative.

Ne pas confondre avec l'import des relevés d'eau (s17), qui est annuel et d'un autre format.

**Réponses de La Fourche du 15 novembre 2026** (`docs/Admin-MEL/questions-import-membres-la-fourche.md`) :
l'import livré se confirme, sauf un point.

- **Confirmés, rien à changer** : les 28 lignes sans référence sont d'anciens clients, à ne pas importer
  (le rejet au rapport est le comportement voulu) ; les 19 lignes sans adresse ni email ne s'importent pas ;
  la `Référence Client` se lit « parcelle - compteur » ; les parcelles jumelées (`AE 215-352 - …`) sont
  **un seul terrain**, ce qui lève le risque noté en ADR 048 (aucune migration de séparation) ; 1 compteur =
  1 facture = 1 terrain.
- **À corriger, par s53** : les 25 lignes qui partagent 10 adresses sont **une même personne** propriétaire
  de plusieurs terrains. Or l'import rejette aujourd'hui une ligne dont l'adresse est déjà portée par une
  autre fiche (« email déjà utilisé ») : une quinzaine de lignes du fichier réel seraient écartées. L'identifiant
  Pennylane reste la clé d'import ; c'est le lien fiche ↔ compte qui change.
- **Nouveau périmètre, hors de cette story** : toutes les adresses d'une cellule multiple (s54) ; deux
  types d'adresse et le libellé d'entreprise (s55) ; la mise à jour annuelle des coordonnées par la
  présidente (s56).

---

## Story s14-attribuer-roles — Désigner les membres du bureau

**En tant que** membre du bureau d'une association **je veux** attribuer et retirer les rôles sur la
fiche d'un membre **afin que** le bureau nouvellement élu puisse administrer le site sans moi.

### Complexity

2

### Acceptance criteria

- [ ] Depuis la fiche d'un membre, un membre du bureau (Bureau ou Président(e)) lui attribue le rôle Bureau ou Président(e), ou le lui retire ; le changement prend effet à la connexion suivante du membre concerné.
- [ ] Un membre promu Bureau accède au back-office ; le même membre, rôle retiré, y reçoit un refus — vérifié en interface et sur l'appel serveur direct.
- [ ] Une association a toujours au moins un compte capable d'attribuer les rôles : retirer le dernier est refusé avec un message explicite.
- [ ] Chaque attribution et chaque retrait est tracé avec son auteur, sa date, le membre visé et le rôle.
- [ ] Un membre du bureau ne peut attribuer de rôle qu'aux membres de sa propre association.
- [ ] Le rôle SuperAdmin n'est jamais attribuable depuis cet écran : il est interne à Zourite Studio.

### Dependencies

s03b, s12, s12d

### Agentic notes

Réf. `V5 §2, §3.2`, `CDCT §2`, et le critère de succès « une deuxième association est provisionnée
sans écrire une ligne de code ».

Story créée en revue du découpage : les rôles existaient (s03b) et la matrice rôle × action était
prévue (s37), mais **rien ne permettait d'attribuer un rôle à quelqu'un**. Après l'import des 400
membres, aucune story ne désignait la présidente ni les 3 à 8 bénévoles du bureau — l'association
restait administrable par le seul compte initial créé au provisioning (s01).

Le verrou du dernier compte capable d'attribuer les rôles est le pendant de celui de s37 sur la matrice : un bureau
bénévole qui se retire ses propres droits n'a aucun moyen de revenir en arrière sans le prestataire.
Ces deux verrous protègent le même scénario, à deux endroits différents.

La traçabilité n'est pas décorative : le bureau change tous les quelques années, et savoir qui a
promu qui est ce qui permet de reconstituer une situation d'accès après coup. Elle entre dans
l'export de s38 comme le reste.

Ne pas confondre avec s41 (simulation de rôle) : ici on **change** durablement les droits de
quelqu'un, là on emprunte temporairement une vue pour déboguer.

---

## Story s16-coordonnees-membre — Mettre à jour ses coordonnées

**En tant que** membre propriétaire **je veux** corriger mes informations de contact
**afin que** le bureau puisse me joindre correctement.

### Complexity

1

### Acceptance criteria

- [ ] Un membre connecté modifie ses coordonnées (adresse postale, téléphone) et voit la valeur enregistrée après rechargement. Son adresse email est affichée, pas modifiable : pour la changer, il écrit au bureau (arbitrage du 23/10/2026, [ADR 040](decisions/040-adresse-email-de-la-fiche-modifiee-par-le-bureau-seul.md)).
- [ ] Une saisie invalide affiche les erreurs par champ et n'enregistre rien.
- [ ] Un membre ne peut modifier que ses propres coordonnées. Aucun identifiant de fiche n'est visible ni transmis par l'écran. Un identifiant glissé dans la requête est ignoré, et les autres associations de la personne ne sont pas touchées (ADR 040).
- [ ] Le bureau voit les coordonnées à jour dans la fiche du membre.

### Dependencies

s12, s12d

### Agentic notes

Réf. `V5 §5.4`, `CDCT §5.4`. CRUD simple sur ses propres données — la seule subtilité est
l'autorisation, à écrire en test d'abord (tentative sur l'id d'un autre membre).

Le dépôt a le formulaire du même modèle, saisi par le bureau en s12
(`src/components/features/member-profile/member-profile-form.tsx`, champs de coordonnées dans
`member-contact-fields.tsx`) : s'en inspirer plutôt que réinventer, en suivant
`rule-form-front-and-back` et `rule-zod-client-server-internationalization`.

Cette story ne couvre que le **self-service d'un membre connecté**. La saisie par le bureau — seule
voie possible pour les membres sans compte — appartient à s12. Ne pas réimplémenter le formulaire :
c'est le même modèle de coordonnées, vu depuis l'espace membre.

Attention : changer l'email de contact ne doit pas changer silencieusement l'identifiant de
connexion (s03) — trancher explicitement en `/ks-design` et écrire le test correspondant.

---

## Story s17-import-releves-eau — Importer les relevés d'eau annuels

**En tant que** membre du bureau **je veux** importer le fichier annuel des relevés de compteurs
**afin que** chaque membre retrouve sa consommation sans ressaisie.

### Complexity

3

### Acceptance criteria

- [ ] Importer un fichier Excel/CSV valide enregistre les relevés et affiche un récapitulatif (lignes traitées, membres concernés, période).
- [ ] Les lignes erronées (parcelle inconnue, valeur non numérique, index en régression, doublon) sont rejetées individuellement et détaillées avec leur numéro de ligne.
- [ ] Un rapport d'erreurs est **envoyé par email** aux adresses paramétrées du tenant — une ou plusieurs ; pour La Fourche, tout le bureau (responsable forage, présidente, trésorier, assistance) —, pas seulement affiché ni journalisé côté serveur.
- [ ] Un relevé est rattaché au propriétaire de la parcelle à la date du relevé, pas au propriétaire actuel.
- [ ] Réimporter le même fichier ne crée pas de doublon de relevés.

### Dependencies

s02, s12, s13

### Agentic notes

Réf. `V5 §5.5`, `CDCT §5.5`. Fréquence annuelle, fichier déjà nettoyé par le bureau en amont : le
site n'a pas à corriger les données, seulement à valider et rapporter.

**Bloquant** : le format exact dépend du modèle imposé par Pennylane. `CDCT §5.5` est explicite —
**ne pas coder le parseur avant réception d'un fichier exemple**. `/ks-research` commence par
vérifier que le fichier est arrivé ; sinon, la story attend. Le reste (rattachement daté, rapport
d'erreurs, idempotence) est indépendant du format et peut être conçu dès maintenant derrière une
frontière de parsing isolée.

**État au 15 novembre 2026** : le fichier reste attendu. La Fourche le refait et le transmettra ensuite.
Le calendrier compte : le relevé se fait en janvier, le fichier arrive au bureau entre janvier et mars, et
c'est lui qui déclenche l'envoi des factures (s19). **Cette story doit donc être livrée avant la première
remise, en janvier 2027**, sans quoi le bureau saisit les relevés à la main. N'importe quel membre du
bureau peut importer ; le rapport d'erreurs part à tout le bureau.

Parseur de fichiers tabulaires : brique tierce assumée (`CDCT §1.1`), pas de développement maison.

Réutiliser le motif d'import posé par s13 (téléversement en back-office, validation ligne à ligne,
rapport d'erreurs, idempotence) : seules la grammaire du fichier et la cible changent. Un second
mécanisme d'import serait une divergence, pas une spécialisation.

Le rattachement daté est le point où le modèle de s12 se prouve : écrire le test « relevé importé
pour une parcelle vendue en cours d'année » avant le code.

---

## Story s18-historique-consommation — Consulter sa consommation d'eau

**En tant que** membre propriétaire **je veux** voir l'historique de ma consommation d'eau
**afin de** suivre mes relevés et repérer une dérive.

### Complexity

2

### Acceptance criteria

- [ ] Un membre connecté voit un tableau de ses relevés par année, avec la consommation de la période.
- [ ] Un propriétaire de plusieurs terrains (s53) voit, depuis son accès unique, la consommation de chaque terrain (un terrain = un compteur). Les consommations sont regroupées dans un seul accès, pas additionnées : le cumul chiffré n'est pas exigé (ligne « Historique de consommation » du PRD, précisée le 15 novembre 2026, qui remplace « agrégée si multi-parcelles »). Voir les notes.
- [ ] Un membre ne voit aucun relevé d'un autre membre, y compris en forgeant l'identifiant dans l'URL ou l'appel serveur (test d'autorisation croisée).
- [ ] Après la vente d'une parcelle, l'ancien propriétaire conserve les relevés antérieurs à la vente et ne voit pas les suivants ; le nouveau voit l'inverse.
- [ ] Un membre sans relevé importé voit un message d'attente explicite, pas un tableau vide sans explication.

### Dependencies

s17, s53

### Agentic notes

Réf. `V5 §5.5`, `CDCT §5.5`. C'est **l'angle n°1 du PRD** (la ressource individuelle mesurée) qui
devient visible pour la première fois : le soin porté à la lisibilité du tableau compte autant que
l'exactitude du calcul.

Le critère d'autorisation croisée est un critère de succès explicite du PRD (« et à rien qui
appartienne à un autre membre »). Il est vérifié ressource par ressource : ici, en s18, s20, s22,
s24 et s32.

Piège cache : donnée par utilisateur — **jamais** de `'use cache'`. Lecture derrière `<Suspense>`
avec le motif `'use cache: private'` du DAL décrit dans
`.claude/rules/01-presentation/rule-react-cache-next-cache.md`. Ne jamais exporter une fonction
cachée prenant un `memberId` en argument : un appelant pourrait demander les données d'un autre.

**Amendé le 15 novembre 2026** : un terrain = un compteur, et une personne qui en possède plusieurs (s53)
retrouve la consommation de chacun depuis son accès unique. Le cumul n'a plus de sens comptable (une
facture par terrain) : à trancher en `/ks-design` s'il reste affiché.

---

## Story s19-factures-liste — Consulter ses factures

**En tant que** membre propriétaire **je veux** voir la liste de mes factures et leur statut
**afin de** savoir ce que je dois et récupérer mes justificatifs.

### Complexity

3

### Acceptance criteria

- [ ] Un membre connecté voit ses factures (date, objet, montant, statut) triées par date décroissante ; un propriétaire de plusieurs terrains (s53) retrouve celles de tous ses terrains au même endroit, chacune indiquant son terrain (parcelle et compteur).
- [ ] Le statut est affiché tel qu'il est fourni par la source, y compris les statuts intermédiaires — jamais réduit à payé/impayé.
- [ ] Une facture porte une **date d'échéance**, distincte de sa date d'émission ; c'est elle qui datera les relances (s29). Chez La Fourche elle est la même pour tous les membres.
- [ ] L'**objet** affiché est un texte standard composé par le site (nature et année), jamais le libellé brut de la source ; le texte est un paramètre de tenant, avec une valeur de seed à valider avec le bureau.
- [ ] La configuration du tenant désigne lesquels des statuts de la source valent « impayé » ; le prédicat « impayé » qui en découle est lisible et testable depuis cette story.
- [ ] Un statut jamais vu (nouvelle valeur côté source) n'est **pas** considéré comme réglé par défaut : il est signalé **par email au destinataire désigné en paramètre du tenant** (la présidente, pour La Fourche), et la facture reste hors de la cible des relances tant qu'il n'est pas classé. Pas d'écran de classement en V1 : classer un statut, c'est le ranger dans la configuration du tenant parmi les statuts « impayé » ou « non impayé ».
- [ ] Un membre ne voit aucune facture d'un autre membre, y compris en forgeant l'identifiant (test d'autorisation croisée).
- [ ] Une facture est rattachée au membre facturé (sa clé primaire), jamais à la parcelle : sur une parcelle vendue, les factures émises avant la vente restent visibles du vendeur et invisibles de l'acquéreur, et celles émises après la vente visibles de l'acquéreur seul — vérifié par un test sur une parcelle vendue.
- [ ] Le bureau (rôles Bureau et Président(e), action déclarée au registre) saisit et met à jour manuellement une facture pour un membre, et le membre la voit apparaître. Une facture porte sa **source** (saisie sur le site ou Pennylane) : celle qui vient de Pennylane est en lecture seule sur le site — modification refusée en interface et sur l'appel serveur direct — et ne se corrige que dans Pennylane. Aucun historique des corrections en V1.
- [ ] Le service de facturation est appelé derrière une interface : changer d'implémentation ne demande aucune modification de la présentation (prouvé par un test doublant l'implémentation).

### Dependencies

s02, s12, s12d, s53

### Agentic notes

Réf. `V5 §5.2`, `CDCT §5.2`, `PRD` (« derrière une interface interchangeable, car toute ASL a besoin
de la fonction mais pas forcément de Pennylane »).

Cette story livre **l'interface et l'implémentation manuelle** — délibérément indépendante de la
réserve Pennylane, pour que le bloc B ne soit pas bloqué par une condition suspensive du devis.
L'implémentation Pennylane est s20 et ne doit rien changer ici.

Piège de conception : ne pas modéliser le statut en booléen ni en énumération fermée déduite des
seuls statuts connus aujourd'hui — Pennylane en remonte davantage, et ils doivent passer tels quels.

**Deux notions à ne pas confondre, et c'est cette story qui les tient** : le _statut_ est opaque et
affiché tel quel ; le _prédicat « impayé »_ est une dérivation, déclarée en configuration de tenant.
s21 (bouton de paiement), s27 (cible « impayés ») et s29 (relances) consomment ce prédicat et ne
doivent jamais réinterpréter un statut eux-mêmes — sinon trois lectures divergentes du même fait, et
une valeur codée en dur que la règle transverse interdit. Défaut relevé en revue du découpage, où le
prédicat n'appartenait à personne.

Le comportement sur statut inconnu est délibérément prudent : relancer à tort un membre à jour est
pire que rater une relance, sur une population âgée et bénévole.

**L'échéance est portée ici** parce que c'est la seule story qui possède le modèle de facture. Sans
elle, le calendrier « 3, 2 puis 1 semaine » de s29 n'a aucune ancre — défaut relevé en même temps.
Si la source ne fournit pas d'échéance, la saisie manuelle doit la permettre : c'est une donnée du
produit, pas un reflet de Pennylane.

**Amendé le 15 novembre 2026** (réponses de La Fourche, `docs/Admin-MEL/questions-factures-la-fourche.md`) :

- **Statuts** : La Fourche n'a pas la liste et renvoie à Pennylane. Elle se relève sur l'API en lecture
  seule, au `/ks-research` de s20, pas auprès du bureau. D'après la documentation publique de Pennylane,
  `draft` et `credit_note` s'ajoutent aux statuts d'une facture client (un avoir lié à une facture créditée
  passe `cancelled`) ; la liste réelle reste à relever. Aucune valeur n'est écrite dans le code ni dans la
  configuration livrée.
- **Libellés affichés** : « tels quels ou en mots simples » dépend de cette liste (réponse 4). Mécanisme
  prévu, à confirmer quand la liste est connue : table de libellés par statut dans la configuration du
  tenant, avec repli sur le statut brut.
- **Unité** : une facture par terrain et par an, cotisation et eau regroupées, reçue en général en mars. La
  réponse 5 des factures (« une seule facture qui récapitule tout ») et la réponse 2 de l'import
  (« 1 compteur = 1 facture ») se lisent ensemble ; à confirmer sur le premier export Pennylane.
- **Saisie manuelle** : Pennylane sera prêt avant la mise en service (réponse 9). L'implémentation manuelle
  reste livrée, car l'interface est interchangeable et d'autres ASL n'ont pas Pennylane, mais elle devient un
  secours. À trancher en `/ks-design` : une fois Pennylane actif, la saisie manuelle reste-t-elle proposée
  pour de nouvelles factures ? (s20 critère 1 dit qu'elle est remplacée.)
- **Ventes** (réponses 12 et 13) : le notaire gère le prorata et les dettes ; l'acquéreur reçoit sa facture
  à la nouvelle échéance ; le vendeur garde son accès six mois (s57). Le critère de la parcelle vendue ne
  change pas.

Ne jamais confondre avec la facturation **plateforme** (Stripe, Zourite Studio ↔ association) portée
par le boilerplate : deux systèmes distincts, deux modèles distincts.

Cimetière : aucun traitement de paiement, aucune donnée bancaire, aucun appel de fonds, aucun
tantième.

---

## Story s20-factures-pennylane — Remonter les factures depuis Pennylane

**En tant que** membre propriétaire **je veux** que mes factures Pennylane apparaissent automatiquement
**afin de** ne pas dépendre d'une saisie manuelle du bureau.

### Complexity

3

### Acceptance criteria

- [ ] L'implémentation Pennylane s'active par configuration de tenant et remplace la saisie manuelle sans modification de l'interface membre.
- [ ] Les factures du membre sont remontées avec leur statut Pennylane d'origine, y compris les statuts intermédiaires.
- [ ] Un compte non rapproché est signalé au bureau plutôt que silencieusement vide.
- [ ] Le rapprochement se fait par l'identifiant client Pennylane porté par la fiche (ADR 048) ; le bureau peut renseigner cet identifiant sur une fiche créée à la main.
- [ ] Les brouillons ne sont jamais remontés au membre ; les avoirs sont traités explicitement (affichés comme tels ou écartés, choix consigné en recherche) et jamais présentés comme une facture à payer.
- [ ] Une facture remontée de Pennylane est en lecture seule sur le site (s19).
- [ ] Quand l'API fournit un PDF, un bouton de téléchargement le sert au membre.
- [ ] Quand l'API n'en fournit pas, la ligne de facture indique explicitement que le PDF n'est pas disponible et n'affiche aucun bouton — jamais un lien mort.
- [ ] Une indisponibilité de l'API Pennylane affiche les dernières données connues avec la date de dernière synchronisation, sans page en erreur.
- [ ] Le schéma de facture et les appels sortants ne comportent aucun champ de moyen de paiement (numéro de carte, IBAN, mandat) — vérifié par un test sur la forme des données échangées.

### Dependencies

s02, s19

### Agentic notes

Réf. `V5 §5.2`, `CDCT §5.2`, `Annexe A`. **Levée le 15 novembre 2026** (elle était bloquée par une
condition suspensive du devis : accès API Pennylane **et** clé de rapprochement non tranchés). Le cabinet
comptable du client a remis une clé d'API, et La Fourche confirme que « Pennylane sera prêt ». La clé de
rapprochement est tranchée : c'est l'`Identifiant Client` Pennylane, déjà stocké sur la fiche à l'import
(ADR 048). À confirmer **avec le cabinet** avant la production : le type de la clé (société ou cabinet), ses
droits (la lecture suffit à cette story) et l'autorisation de s'en servir en production — la documentation
Pennylane réserve OAuth 2.0 aux intégrations de sa place de marché et présente le jeton de société comme
celui du bac à sable. La clé est un secret serveur (`@/env`), jamais dans le dépôt ni côté navigateur. Quelle que soit la clé retenue, elle est stockée comme **attribut** de la fiche membre, à
côté de sa clé primaire — jamais à la place. Le rapprochement avec un système externe ne redéfinit
pas l'identité interne, sinon un changement d'outil de facturation devient une migration d'identités. `/ks-research` vérifie d'abord que l'accès est fourni ; sinon la story attend et le bloc B
continue sans elle grâce à s19.

**Prérequis de `/ks-research`** : la clé de rapprochement entre un compte du site et une fiche client
Pennylane (email ? n° de parcelle ? id client ?) doit être arbitrée avant que les critères de cette
story ne soient écrits comme des tests. Tant qu'elle ne l'est pas, la story n'entre pas en `/ks-plan`
— c'est un prérequis, pas une case à cocher. **Prérequis rempli le 15 novembre 2026** : voir ci-dessus.

**À lire en `/ks-research`** : le guide « 2026 API changes » de Pennylane (en-tête `X-Use-2026-API-Changes`,
ancien comportement retiré depuis le 1er juillet 2026), puis relever sur l'API, par un appel de lecture réel
(sans coller de donnée personnelle dans la recherche), la **liste des statuts**, le champ qui fait foi pour
« impayé » et celui de l'échéance (s19, s29). La liste des factures clients renvoie aussi les brouillons et
les avoirs.

**Relevé sur l'API v2 les 18 et 19 novembre 2026** (lecture seule, jeton du cabinet, aucune donnée
personnelle consignée) :

- **858 factures**, pagination par `next_cursor`. **7 statuts** : `paid` 733, `archived` 27,
  `partially_paid` 28, `late` 26, `incomplete` 22, `cancelled` 21, `credit_note` 1. Aucun n'est écrit dans
  le code : le bureau les classe dans les réglages de s19.
- **Le booléen `paid` ne suit pas `status`** : 34 factures `paid` ont `paid=false`, 19 `cancelled` ont
  `paid=true`. On transporte `status` tel quel et on ne déduit jamais rien de `paid` (ADR 011).
  `remaining_amount_with_tax` est positif sur 75 factures `paid` : il ne fait pas foi non plus.
- **Échéance** : `deadline` (absente sur 2 factures, comme `date`). Autres champs utiles : `date`,
  `invoice_number`, `draft` (vrai sur 3 factures, dont l'unique `credit_note`), `customer` (absent sur 16),
  `credited_invoice` (12), `remaining_amount_with_tax`.
- **PDF** : `public_file_url` est renseigné sur les 858, de forme `app.pennylane.com/public/invoice/pdf`. Il
  **expire au bout de 30 minutes** : il se relit au moment du clic, il ne se stocke jamais.
- **Aucun lien de paiement**, ni dans les champs de l'API, ni dans les PDF (6 relus : `late`,
  `partially_paid`, `paid`, aucun lien à l'intérieur). Voir s21.
- **Droits du jeton** : 30, presque tous en écriture. L'application n'a besoin que de `customers:readonly` et
  `customer_invoices:readonly`. Une clé limitée à ces droits est à obtenir du cabinet avant la production
  (dépendances externes, ligne Pennylane).
- La clé vit dans `PENNYLANE_API_KEY` (`.env.local`, hors git) ; s20 la déclare dans `@/env`.

Implémentation d'une interface existante (s19), pas une refonte : si cette story touche à la
présentation, le découpage a échoué.

Adaptateur fonctionnel autour du SDK/HTTP (convention du dépôt : pas d'objet à état pour une
intégration), secrets par `@/env`, jamais `process.env` en direct.

---

## Story s21-redirection-paiement — Payer sa facture

**En tant que** membre propriétaire **je veux** être redirigé vers la page de paiement de ma facture
**afin de** la régler sans quitter mon parcours.

> **Amendée le 19 novembre 2026** (lancement de s21) : le lien de paiement n'est pas une URL de
> l'association. Pennylane le porte **sur chaque facture**, quand l'association a activé le paiement en
> ligne de son côté ; sinon le règlement reste un **virement**, comme aujourd'hui. Les critères d'origine
> (« URL de redirection = paramètre de tenant ») sont remplacés, et la story passe après s20.

### Complexity

2

### Acceptance criteria

- [ ] Une facture impayée dont le fournisseur de factures donne un lien de paiement affiche un bouton de paiement qui ouvre ce lien.
- [ ] Le lien vient du fournisseur, facture par facture (contrat `MemberBillingProvider`), jamais d'une constante du code ni d'un réglage saisi à la main ; le fournisseur manuel (s19) n'en donne aucun.
- [ ] Une facture impayée sans lien de paiement n'affiche aucun bouton : une phrase dit que le règlement se fait par virement, et renvoie au bureau pour toute question.
- [ ] Le parcours de paiement se réduit à un lien sortant : aucun formulaire de paiement n'est rendu par le site et aucun champ de moyen de paiement n'existe dans son schéma de données (test sur le formulaire et sur le schéma).
- [ ] Une facture qui n'est pas « impayée » au sens du prédicat de s19 n'affiche ni bouton de paiement ni phrase de virement.
- [ ] Un lien qui n'est pas une adresse `https` n'est jamais rendu : la facture se comporte comme sans lien.

### Dependencies

s02, s19, s20

### Agentic notes

Réf. `V5 §5.3`, `CDCT §5.3`. Toujours un simple lien sortant : tout le paiement est chez Pennylane.

**À vérifier d'abord par `/ks-research`** : comment Pennylane expose ce lien. Au 19 novembre 2026, la
référence de l'API v2 (`GET customer_invoices/{id}`) ne décrit **aucun champ** de lien de paiement ;
seul `public_file_url` existe (le PDF, qui expire au bout de 30 minutes et peut être nul). D'après une
réponse du forum Pennylane, ce PDF porte un bouton « Payer » vers `/public/view_invoice?encrypted_id=…`.
À confirmer avec la clé de La Fourche (lecture seule) ou le cabinet. Si l'API ne livre aucun lien
exploitable, la story se réduit à la phrase de virement, et le bouton « Télécharger le PDF » de s20
reste le seul chemin vers le « Payer » de Pennylane.
**Relevé le 19 novembre 2026** sur le jeton de La Fourche : aucun champ de lien de paiement sur les 858
factures, et aucun lien dans les PDF relus (6, dont 2 `late`). Chez La Fourche aujourd'hui, la story se
réduit donc à la phrase de virement, tant que l'association n'active pas le paiement en ligne chez
Pennylane **et** que l'API ne l'expose pas. Ne jamais construire soi-même une URL
Pennylane à partir d'un identifiant.

Enjeu réglementaire, pas technique : cette frontière est ce qui maintient le projet hors DSP2/PCI
(angle n°4 du PRD). Toute tentative d'« améliorer » en capturant un moyen de paiement sort du
périmètre et doit être refusée en review.

---

## Story s22-signalement-membre — Suivre son signalement depuis son espace

**En tant que** membre propriétaire **je veux** déclarer une fuite depuis mon espace et suivre son statut
**afin de** savoir où en est mon incident sans relancer le bureau.

### Complexity

2

### Acceptance criteria

- [ ] Un membre connecté déclare un incident sans ressaisir son identité ; le bureau voit le déclarant dans la file de suivi.
- [ ] Le membre voit la liste de ses propres déclarations avec leur statut à jour.
- [ ] Un membre ne voit aucune déclaration d'un autre membre (test d'autorisation croisée).
- [ ] Le changement de statut par le bureau est visible par le membre déclarant.
- [ ] La notification email part vers les mêmes adresses paramétrées que le signalement public.

### Dependencies

s10, s12, s12d

### Agentic notes

Réf. `V5 §5.6`, `CDCT §5.6`. Même modèle et même workflow que s10 : le signalement porte un lien
nullable vers un membre (anonyme si public, identifié si connecté). Si s10 a bien été conçue, cette
story n'ajoute pas de table.

Piège : la file de suivi du back-office existe déjà (s10) — l'étendre, ne pas en créer une seconde
pour les déclarations membres.

---

## Story s23-questions-bureau — Poser une question au bureau

**En tant que** membre propriétaire **je veux** poser une question identifiée dans une catégorie
**afin qu'**elle arrive directement à la bonne personne du bureau.

### Complexity

2

### Acceptance criteria

- [ ] Un membre connecté choisit une catégorie dans une liste et envoie sa question ; elle est enregistrée et notifiée par email.
- [ ] La question part vers l'adresse de routage de la catégorie choisie ; si la catégorie n'en a pas, vers l'adresse de contact générale du tenant.
- [ ] Le bureau administre les catégories (libellé + email de routage facultatif) en back-office, avec un maximum de 10 catégories, la 11e étant refusée avec un message explicite.
- [ ] Le bureau consulte les questions reçues avec l'identité du membre et sa catégorie.
- [ ] Supprimer une catégorie ne supprime pas les questions déjà reçues dans cette catégorie.

### Dependencies

s02, s10, s12, s12d

### Agentic notes

Réf. `V5 §5.7`, `CDCT §5.7`. Formulaire **distinct** du contact public (s08) : identifié, catégorisé,
routé.

**Le modèle de catégories est livré par s10**, qui en a besoin la première pour les signalements :
cette story le **réutilise** avec son propre domaine et exploite son champ `email_destination`, porté
par s10 mais qu'aucun de ses critères n'exerce — c'est donc **ici** que ce champ est prouvé, par le
critère de routage. Si s10 l'a mal modélisé, c'est cette story qui le révèle. Ne pas en écrire un second — `CDCT §5.8` demande explicitement un modèle commun plutôt que
deux implémentations. s35 (petites annonces) fera de même.

---

## Story s24-notes-internes-membre — Tenir les notes internes sur un membre

**En tant que** membre du bureau **je veux** consigner des notes et l'historique des échanges sur un membre
**afin que** le suivi survive au renouvellement du bureau.

### Complexity

2

### Acceptance criteria

- [ ] Le bureau ajoute une note datée et signée sur la fiche d'un membre, et la retrouve à la consultation suivante.
- [ ] Le bureau consigne un échange avec un membre : date, canal (téléphone, courrier, en personne, email), et résumé libre.
- [ ] La fiche membre affiche notes et échanges dans un fil chronologique unique, chaque entrée portant son auteur, sa date et son type.
- [ ] Un membre n'a **aucun** accès à ses notes internes ni à celles d'un autre, ni par une page ni par un appel serveur côté membre (test d'autorisation explicite). Leur présence dans sa copie de données relève de s40.
- [ ] Une note peut être modifiée ou supprimée par le bureau, l'auteur et la date de dernière modification restant visibles.

### Dependencies

s12

### Agentic notes

Réf. `PRD` (« Notes internes et historique par membre », inspiré de Lotisoft), `V5 §2` (continuité du
bureau).

**Un « échange » est une saisie manuelle du bureau**, pas une agrégation automatique : un bénévole
note qu'il a appelé M. X le 12 mars et ce qui s'est dit. C'est ce que demande la ligne du périmètre —
« assure la continuité quand le bureau change » — et c'est la seule lecture livrable ici, la story
étant ordonnée avant les campagnes (s25) et n'ayant que s12 en dépendance.

Alimenter ce fil automatiquement depuis les signalements, les questions ou les campagnes serait une
extension : ni le PRD ni le CDC ne la demandent, et elle imposerait une convention transverse à une
dizaine de stories. Si le besoin apparaît à l'usage, il fera l'objet d'une story propre — ne pas
l'improviser ici.

**Sensible RGPD** : ce sont des notes sur des personnes physiques, écrites par des bénévoles. Deux
conséquences pour l'implémentation : l'étanchéité côté membre est un test, pas une intention ; et
ces notes doivent être **incluses dans l'export de données** : au titre de la portabilité dans l'export
d'association (s38), et au titre du droit d'accès dans la copie que **le bureau** produit pour le membre (s40).
La copie demandée en ligne exclut tout le fil — notes **et** échanges —, car un proche peut ouvrir le même
espace avec sa propre adresse (s54).
Le noter dans le plan de s38.

Ne pas exposer ces notes dans une réponse d'API partagée avec la présentation membre — le risque
n'est pas la page, c'est le DTO trop large réutilisé.

---

# Bloc C — Communication (nov-déc 2026)

## Story s25-campagnes-email — Envoyer une campagne email aux membres

**En tant que** membre du bureau **je veux** envoyer une campagne email aux membres
**afin de** les informer sans passer par ma messagerie personnelle.

### Complexity

3

### Acceptance criteria

- [ ] N'importe quel membre du bureau compose une campagne, choisit un des 4 modèles ou le mode libre, et l'envoie aux membres disposant d'une adresse email.
- [ ] Le nombre de destinataires est affiché avant l'envoi, en distinguant ceux qui ont un email de ceux qui n'en ont pas.
- [ ] Tout envoi, modèle ou campagne libre, porte le même habillage : en-tête au logo de l'association et pied de page avec mentions et lien de désinscription.
- [ ] Les variables dynamiques (nom, parcelle, date) sont remplacées par les valeurs du destinataire ; une variable inconnue est signalée avant l'envoi, pas laissée telle quelle dans l'email reçu.
- [ ] Un aperçu montre le rendu final avec les données d'un destinataire réel avant l'envoi définitif.
- [ ] Suivre le lien de désinscription du pied de page enregistre le refus du membre, le lui confirme à l'écran, et se voit sur sa fiche côté bureau.
- [ ] Un membre désinscrit est exclu de la cible de l'envoi suivant et de son décompte : le lien produit son effet dès cette story, sans attendre la classification de s27b.
- [ ] La campagne envoyée est archivée avec son contenu, sa cible et sa date, et consultable en back-office.
- [ ] Une campagne d'une association ne peut pas cibler les membres d'une autre.

### Dependencies

s02, s03, s12

### Agentic notes

Réf. `V5 §8.1`, `CDCT §8.1`. Les 4 modèles : relance manuelle, facture disponible, convocation AG,
publication de documents post-AG. **Leur contenu détaillé reste à rédiger avec le bureau**
(`Annexe A`) — `/ks-research` vérifie s'il est disponible ; à défaut, livrer les modèles avec un
contenu provisoire clairement marqué et les variables déjà câblées, la rédaction n'étant pas du code.

**Cette story envoie à tous les membres, et à eux seuls.** Le ciblage — cible « impayés » et groupes
composés par le bureau — est livré par s27. La scission a été décidée en revue du découpage, la story
groupant auparavant neuf critères. Conséquence pour le plan : le modèle « relance manuelle » existe
ici, mais il n'atteint le sous-groupe impayés qu'une fois s27 livrée.

Piège explicite du `CDCT §8.1` : **la campagne libre n'est pas un cas à part sans habillage**. Le
gabarit commun (header/footer) enveloppe aussi bien les 4 modèles que le mode libre. Un agent qui
traite la campagne libre comme un envoi brut rate la story.

L'envoi de facture double celui de Pennylane (problème de délivrabilité connu), il ne le remplace
pas.

**Le lien de désinscription produit son effet ici, pas plus tard.** Afficher un lien dont le filtrage
n'arriverait qu'en s27b livrerait une promesse non tenue sur un sujet à charge réglementaire — défaut
relevé en revue du découpage. Cette story applique donc l'exclusion **totale** : un désinscrit ne
reçoit plus rien. s27b introduit ensuite la distinction facultative / statutaire, qui le **réintègre**
dans les envois auxquels son appartenance à l'association l'engage. Sur-exclure temporairement est le
sens sûr de l'erreur ; l'inverse ne l'est pas. Pour la même raison, l'écran de confirmation ne
promet ici rien sur ce que le membre continuera de recevoir : cette phrase n'a de sens qu'une fois
s27b livrée.

Le gabarit commun (logo, mentions légales, adresse de désinscription) est alimenté par les
paramètres du tenant (s02), pas par des constantes.

Transport Brevo (voir s03) : plafond de 300 emails/jour. Cette story envoie **sans** gestion du
dépassement — s26 étale les campagnes, s52 tient le budget de tous les envois. Concevoir le déclenchement d'envoi de façon à pouvoir
l'intercepter, sinon s26 imposera de tout reprendre.

---

## Story s26-envoi-echelonne — Étaler une campagne en envois quotidiens plafonnés

⚠️ **Scindée le 11 novembre 2026, avant son plan**, au seuil que prévoyaient ses notes (dix tâches) :
la recherche (`docs/research/s26-envoi-echelonne.md`) a compté le planificateur, la scission en parts,
l'idempotence par destinataire, la reprise, un budget transverse dans l'adaptateur et sa file de report.
Cette story garde le **planificateur de l'ADR 006**, l'**étalement d'une campagne** et le **suivi par
destinataire**. Le **budget quotidien de tout email sortant** et le report des envois isolés passent à
**s52-budget-envoi-adaptateur**, qui en dépend.

**En tant que** membre du bureau **je veux** que les grosses campagnes s'étalent toutes seules sur
plusieurs jours, et voir qui a reçu la campagne **afin de** ne pas dépasser le quota d'envoi ni
générer de surcoût, et de savoir à qui elle est parvenue.

### Complexity

4

### Acceptance criteria

- [ ] Une campagne dont le nombre de destinataires dépasse le **plafond quotidien des campagnes** du tenant (100 par défaut) part en parts quotidiennes : la première le jour même, les suivantes les jours suivants, sans aucune action du bureau.
- [ ] Une campagne dont le nombre de destinataires est inférieur ou égal au plafond part en un seul envoi.
- [ ] Une campagne de 250 destinataires part en trois parts (100, 100, 50) ; le nombre de parts n'est jamais codé en dur : il découle du nombre de destinataires et du plafond.
- [ ] Le plafond est un **paramètre de tenant** : le porter à 500 fait partir en un seul envoi une campagne de 400 destinataires, sans redéploiement.
- [ ] Le plafond est un plafond **par jour et par association pour l'ensemble des campagnes** : deux campagnes lancées le même jour se partagent les 100 envois du jour, la seconde commençant là où la première s'arrête ou le lendemain.
- [ ] **Indicateur par destinataire.** Le bureau voit, pour chaque destinataire d'une campagne, s'il l'a reçue : _reçue_ (avec la date d'envoi), _programmée pour le <jour>_, _à vérifier_ ou _en échec_. Il voit aussi, pour la campagne, le nombre de destinataires de chaque part et l'état de chacune (envoyée, programmée pour telle date).
- [ ] La liste des destinataires d'une campagne est paginée et ne laisse apparaître que les destinataires de cette campagne et de cette association ; elle n'affiche pas les jetons de désinscription.
- [ ] Un redémarrage du serveur entre deux parts, ou pendant une part, ne perd aucune part et n'en duplique aucune : à la reprise, les destinataires déjà reçus ne sont pas réécrits.
- [ ] Un destinataire ne reçoit **jamais deux fois** la même campagne, même si le traitement est relancé ou déclenché deux fois en parallèle. Le cas d'un arrêt survenu entre l'envoi et son enregistrement est rendu visible (_à vérifier_), jamais rejoué en silence.
- [ ] Une campagne en cours d'étalement n'est pas présentée comme interrompue : une part programmée pour demain est _programmée_, pas _bloquée_.
- [ ] Un échec d'envoi arrête la part en cours sans perdre les suivantes : les destinataires non traités restent _programmés_, et une nouvelle tentative a lieu au passage suivant du planificateur, dans une limite de tentatives (paramètre du tenant, valeur par défaut à fixer au `/ks-plan`) après laquelle le bureau voit la campagne _en échec_.
- [ ] La table du planificateur et celle des parts sont isolées par tenant : une association ne voit, ne déclenche ni ne reprend jamais le travail d'une autre — prouvé par un test d'accès croisé entre deux tenants.
- [ ] Le planificateur est déclenché sur le serveur par une minuterie systemd installée et documentée comme les autres (`docs/exploitation/`) ; un passage ne traite que ce qui est dû, et deux passages simultanés ne traitent jamais deux fois la même part.

### Dependencies

s02, s12b, s25

### Agentic notes

Réf. `V5 §8.2`, `CDCT §8.2`, critère de succès du PRD (« scindée en envois quotidiens de 100 au plus,
sans action du bureau », amendé le 11 novembre 2026), `docs/research/s26-envoi-echelonne.md`, ADR 006, ADR 036 §5, ADR 051.

**Arbitrages du 11 novembre 2026 (utilisatrice) :** les campagnes s'étalent à **100 destinataires par
jour** (et non 300) : le reste du quota Brevo (300/jour par compte) est ainsi **laissé aux emails de
connexion** et aux autres envois, sans qu'une campagne puisse l'épuiser. Le bureau doit pouvoir **voir qui
a reçu la campagne et qui ne l'a pas reçue**. Le budget transverse de 300 décompté par tous les envois
est la story s52.

Le `V5 §8.2` ne décrit que le cas à deux jours parce que La Fourche compte 300 membres avec email. La
règle générale — découper en parts quotidiennes toutes sous le plafond — couvre ce cas sans le
contredire. Avec un plafond de 100, la campagne « tous les membres » de La Fourche (**exactement 300
membres avec email**, s13) part en **trois jours**, non plus en un envoi : le **critère de succès du
PRD, qui disait « deux jours », a été amendé** par cette décision (PRD mis à jour le 11 novembre 2026).
L'ADR 006 écrit encore « sur deux jours (J puis J+1) » pour s26 : c'est antérieur à l'arbitrage, et
c'est la présente story qui fait foi. Il en va de même du `CDCT §8.2` (« au-delà de 300 destinataires actifs … en 2 envois ») : antérieur à l'arbitrage, il ne prime pas sur cette story. Le jeu de tests couvre 100, 101, 200, 201 et 300, pas seulement
un cas large.

Piège explicite : c'est une **logique de déclenchement**, pas une limite affichée à l'utilisateur. Un
message « vous avez trop de destinataires » est un échec de la story. Un `setTimeout` en mémoire ne
satisfait ni la reprise après redémarrage ni l'idempotence.

**Cette story pose le planificateur de l'ADR 006** : la table `scheduled_job` (`organization_id`,
`kind`, `run_after`, `payload`, `attempts`, `locked_at`, `completed_at`, clé d'idempotence unique
`(organization_id, kind, idempotency_key)`, RLS forcée), son worker (lot de tâches dues, verrou
`FOR UPDATE SKIP LOCKED`, un `withTenant` par association, jamais `withRlsBypass`) et son déclenchement
par minuterie systemd (ADR 036 §5). Le choix **route interne à secret partagé** (ADR 006) ou **script
lancé par la minuterie** (modèle de la purge de s08b, ADR 036) est à trancher en `/ks-plan` ; la
cadence doit être **inférieure à la journée** pour que reprise et report aient un sens. s29, s38 et
s52 réutilisent ce planificateur, sans en créer un second.

**Garantie de non-doublon : décision recommandée, à confirmer au plan.** Poser l'état « en cours
d'envoi » **avant** l'envoi, par destinataire. Un arrêt entre l'envoi et son enregistrement laisse alors
la ligne _à vérifier_ — visible du bureau, jamais renvoyée — plutôt que de risquer un second email. C'est
ce que l'indicateur par destinataire rend exploitable. Aujourd'hui (`deliverCampaignService`), l'envoi
précède le marquage dans une autre transaction : le critère « jamais deux fois » n'y est pas tenu.

À faire évoluer : `effectiveCampaignStatus` classe `sending` sans progrès depuis 10 minutes en
`interrupted` ; une part programmée pour demain doit en sortir. `finishCampaignTxnDao` ne doit clore la
campagne qu'à la **dernière** part. La date `{date}` des emails d'une part ultérieure (date de création
de la campagne ou date réelle d'envoi) est à trancher en `/ks-plan`, ainsi que le sort d'un membre qui se
désinscrit entre deux parts.

Le plafond de 100 est le **quota Brevo (300/jour) moins la part laissée aux autres envois** : paramètre
de tenant (s02), clé déclarée dans le registre de s02 avec cette story, pas une constante — un autre
client pourra avoir un autre plan. Le plafond partagé entre campagnes du jour se calcule sur les
envois de la journée de `Europe/Paris` (`calendarDayOf`) ; pas de table de budget ici (c'est s52).

⚠️ **À vérifier en `/ks-architect`** (hérité) : si plusieurs associations partagent un même compte Brevo,
le quota est partagé et le budget doit être arbitré entre tenants. Aujourd'hui, un client, une clé.

**Écran : un changement d'écran (état par destinataire) à passer par `/ks-design`** ; aucun composant du
design system ne couvre aujourd'hui l'état « programmée / à vérifier » — un manque éventuel est un
« design system gap » à remonter, pas à combler.

Seuil de dix tâches : si le plan le dépasse encore, séparer la **reprise automatique** d'une campagne
interrompue (échec d'un envoi réel) du reste, dans `docs/stories.md` avant `/ks-plan`.

---

## Story s27-groupes-destinataires — Choisir la cible d'une campagne

**En tant que** membre du bureau **je veux** choisir qui reçoit une campagne
**afin de** relancer les seuls impayés, ou de m'adresser à un groupe que j'ai composé.

### Complexity

3

### Acceptance criteria

- [ ] La cible « membres en impayé » est proposée à l'envoi d'une campagne, à côté de « tous les membres » (s25) ; elle est calculée au moment de l'envoi à partir du prédicat « impayé » de s19, jamais saisie à la main ni redérivée d'un statut.
- [ ] La cible « impayés » fonctionne avec la saisie manuelle des factures comme avec une implémentation externe : changer d'implémentation ne change pas la cible.
- [ ] Le bureau crée un groupe nommé et y ajoute ou retire des membres depuis la liste des membres.
- [ ] Un groupe est sélectionnable comme cible d'une campagne, à la place de « tous les membres » ou des impayés.
- [ ] Le nombre de destinataires du groupe est affiché avant l'envoi, **compté en fiches** : celles qui ont au moins une adresse active, celles qui n'en ont pas ; le nombre d'adresses destinataires (s54) est affiché à part.
- [ ] Supprimer un groupe n'affecte ni les membres qu'il contenait ni les campagnes déjà envoyées.
- [ ] Un membre désinscrit (s25) est exclu des deux nouvelles cibles comme de « tous les membres » : l'exclusion se fait au calcul de la cible, quel qu'en soit le type.
- [ ] Un groupe est propre à son association et n'est jamais visible d'une autre.

### Dependencies

s19, s25, s54

### Agentic notes

Réf. `PRD` (« Groupes de destinataires personnalisés », inspiré de Lotisoft), `V5 §8.3` pour les deux
cibles existantes.

**Cette story possède le ciblage des campagnes**, sorti de s25 en revue du découpage : s25 envoyait à
tous, et groupait neuf critères. `V5 §8.3` oppose les campagnes manuelles (tous les membres) aux
relances (sous-groupe impayés) — le modèle « relance manuelle » de s25 a besoin de cette cible pour
exister, et s29 réutilise le même calcul pour les relances automatiques.

Le statut d'impayé vient du système de facturation, donc de **l'interface de s19** — jamais d'un appel
direct à Pennylane. Passer par l'implémentation Pennylane (s20) rendrait la relance manuelle otage de
la condition suspensive du devis, alors qu'elle doit fonctionner dès la saisie manuelle.

La complexité 3 (contre 2 au PRD, qui ne chiffre que les groupes) tient à la cible « impayés » ajoutée
aux groupes. La classification facultatif / statutaire, troisième sujet que la story portait
auparavant, en a été sortie vers s27b en revue du découpage (m3) : elle est à elle seule une ligne du
PRD notée 2.

**Le calcul de la cible est le point de passage unique** des trois cibles (tous, impayés, groupe).
C'est là que s25 a posé l'exclusion des désinscrits, là que cette story l'étend aux deux nouvelles
cibles, et là que s27b ajoutera la réintégration des désinscrits dans les envois statutaires. Un
filtre posé ailleurs — à l'envoi, dans le gabarit — serait oublié par l'une des trois cibles.

La distinction avec/sans email dans le décompte prépare s28 : un groupe est aussi la cible d'un
publipostage papier, pas seulement d'un envoi email.

Groupes composés à la main par le bureau, **en plus** des deux cibles standard (tous les membres,
membres en impayé). C'est exactement le « au-delà des deux cibles actuelles » du PRD.

Pas de segmentation dynamique par critère au-delà de ces deux cibles : ni le CDC ni le PRD ne la
demandent, et elle ouvrirait un chantier de règles à maintenir.

---

## Story s27b-nature-envois — Distinguer les envois facultatifs des envois statutaires

**En tant que** membre désinscrit des campagnes **je veux** continuer à recevoir les convocations,
factures et relances **afin de** ne pas manquer ce que mon appartenance à l'association m'impose de
savoir, sans subir les envois facultatifs que j'ai refusés.

### Complexity

2

### Acceptance criteria

- [ ] Chaque type d'envoi existant porte une nature, `facultative` ou `statutaire`, lue dans la configuration du tenant : les quatre modèles de s25 et la campagne libre. La campagne libre n'a pas de nature propre à chaque envoi : le bureau ne la choisit pas en rédigeant.
- [ ] Un type d'envoi sans nature configurée se traite comme `facultative`.
- [ ] Un membre désinscrit, exclu de tout envoi depuis s25, est **réintégré** dans les cibles d'une campagne `statutaire` et reste exclu des `facultative` — vérifié sur les trois cibles (tous, impayés, groupe) et sur les deux natures.
- [ ] Le pied de page d'un envoi `statutaire` indique que le membre le reçoit malgré sa désinscription, parce que son appartenance à l'association l'y engage.
- [ ] L'écran de confirmation de désinscription précise désormais ce que le membre continuera de recevoir, d'après la classification.
- [ ] Reclasser un modèle change le comportement au prochain envoi, sans redéploiement.

### Dependencies

s25, s27

### Agentic notes

Réf. `PRD` (« Désinscription et classification des communications », complexité 2), règle
transverse « Désinscription » en tête de document. Story sortie de s27 en revue du découpage (m3) :
s27 portait trois sujets et onze critères pour une complexité de 3.

**La réintégration se fait au calcul de la cible**, point de passage unique posé par s25 et étendu
par s27 — pas à l'envoi. C'est le seul endroit où les trois cibles passent, donc le seul où la règle
ne peut pas être oubliée.

**Le mécanisme se code, la classification se configure.** La nature de chaque modèle est une doctrine
posée par défaut, à faire confirmer par le conseil RGPD : c'est une donnée de configuration du
tenant, jamais une constante.

**Classification du premier tenant** (arbitrage de la prestataire, 18 septembre 2026) — ce sont des
valeurs de **seed**, pas des constantes, et elles restent à faire confirmer par le conseil RGPD :

| Type d'envoi                                              | Nature        |
| --------------------------------------------------------- | ------------- |
| Convocation à l'assemblée générale                        | `statutaire`  |
| Facture disponible dans l'espace membre                   | `statutaire`  |
| Relance manuelle (modèle de s25)                          | `statutaire`  |
| Relance automatique d'impayé — déclarée par s29           | `statutaire`  |
| Invitation de lancement et sa relance — déclarées par s42 | `statutaire`  |
| Publication de documents après l'AG                       | `facultative` |
| Campagne libre                                            | `facultative` |

Deux arbitrages à ne pas « corriger » : la publication post-AG est facultative, parce que les
documents restent consultables dans l'espace documentaire ; et la campagne libre n'atteint **jamais**
un désinscrit, quel qu'en soit le sujet — pas de case « information obligatoire » à l'envoi, qui
permettrait de contourner une désinscription. L'invitation de lancement est statutaire pour sa
**relance** : un membre qui s'est désinscrit depuis l'email de lancement sans jamais se connecter
reçoit quand même la relance, qui porte sur son accès au service.

Sur-exclure est le sens sûr de l'erreur : un modèle sans nature connue se traite comme `facultative`,
jamais l'inverse.

Les deux lignes « déclarée par » ne sont pas des clés de cette story : conformément à la règle de s02
(« les clés propres à une story arrivent avec elle »), s29 et s42 déclarent chacune la nature de leurs
envois dans ce mécanisme, avec la valeur de seed du tableau. Elles figurent ici pour que la
classification du premier tenant se lise en un seul endroit.

---

## Story s28-publipostage-pdf — Générer le courrier des membres sans email

**En tant que** membre du bureau **je veux** produire un PDF prêt à imprimer pour les membres sans email
**afin qu'**ils reçoivent la même information que les autres, sans double saisie.

### Complexity

3

### Acceptance criteria

- [ ] Depuis une campagne, le bureau génère un PDF unique contenant un courrier par fiche sans adresse email de la cible.
- [ ] Les fiches sans email qui portent le même nom et la même adresse de domicile (un propriétaire de plusieurs terrains, s55) sont signalées au bureau avant la génération, qui choisit de les regrouper en un seul courrier ou d'en garder un par terrain. Rien n'est regroupé d'office.
- [ ] Chaque courrier porte les variables du destinataire (nom, libellé d'entreprise le cas échéant, adresse de domicile, parcelle, date), issues du même contenu que la version email — sans ressaisie.
- [ ] Le PDF est directement imprimable : format A4, un courrier par page, bloc adresse positionné pour une enveloppe à fenêtre DL (110 × 220 mm, fenêtre à gauche) — position vérifiée par un test sur les coordonnées du bloc dans le PDF généré.
- [ ] Une cible sans aucun membre dépourvu d'email indique qu'il n'y a pas de courrier à produire, plutôt que de produire un PDF vide.
- [ ] Un membre disposant d'un email n'apparaît pas dans le publipostage, et réciproquement : aucun membre de la cible n'est oublié des deux canaux.

### Dependencies

s12, s25, s55

### Agentic notes

Réf. `PRD` (angle n°2 : « Les membres sans email cessent d'être des exclus »), `V5 §3.3`.

C'est **l'angle le plus concret et le moins imité du produit**, et un critère de succès explicite
(« Une campagne produit un PDF de publipostage exploitable […] sans ressaisie »). Le critère de
complétude — email ∪ courrier = toute la cible, sans intersection ni oubli — est le test qui porte
l'angle : l'écrire en premier.

Le marquage « joignable par courrier uniquement » vient du modèle membre (s12), que l'import (s13)
se contente de renseigner — d'où la dépendance sur s12 et non sur s13, qui ne fournit que des
données de test. Ne pas déduire l'absence d'email d'une chaîne vide ambiguë : s'appuyer sur
le champ explicite.

Cimetière : ce n'est **pas** un plan B de connexion. Ces membres n'ont toujours pas de compte, et
c'est assumé.

Génération PDF : brique tierce assumée. Vérifier en `/ks-research` que la solution retenue tourne
sur le VPS LWS (2 vCore, 4 Go) — un moteur à navigateur headless y est un risque de mémoire réel.

Depuis s55 ([ADR 058](decisions/058-adresses-domicile-et-terrain-colonnes-typees.md)) : l'adresse du
courrier est le **domicile** (`member_profile.home_*`), jamais le terrain (`land_*`) ; le libellé
d'entreprise est `company_name`. La comparaison « même nom et même adresse de domicile » est celle que
l'import fait déjà pour sa remarque `same_name_and_address`.

---

## Story s29-relances-impayes — Relancer automatiquement les impayés

**En tant que** membre du bureau **je veux** que les impayés soient relancés automatiquement
**afin de** ne pas suivre à la main des dizaines de relances.

### Complexity

4

### Acceptance criteria

- [ ] Quand la relance automatique est activée pour le tenant, un membre dont une facture est « impayée » au sens du prédicat de s19 reçoit jusqu'à 3 relances, déclenchées 3, 2 puis 1 semaine après la **date d'échéance** de cette facture.
- [ ] Désactivée, aucune relance automatique ne part, et le reste des campagnes fonctionne normalement.
- [ ] Une facture réglée entre deux relances interrompt la série ; aucune relance ultérieure ne part.
- [ ] Un membre ne reçoit jamais deux fois la même relance, même si le traitement est rejoué (idempotence vérifiée par un test).
- [ ] Les relances passent par l'adaptateur d'envoi et sont décomptées du budget quotidien du tenant (s52) : une relance qui dépasserait le budget est reportée, pas perdue.
- [ ] Une relance part à **toutes les adresses actives** de la fiche en impayé (s54), et une adresse portée par plusieurs fiches (s53) ne reçoit pas deux fois la même relance pour la même échéance.
- [ ] Les relances ne ciblent que les membres en impayé au sens du prédicat de s19 ; aucun membre à jour, ni aucun membre dont le statut est en attente de classement, n'en reçoit.
- [ ] La relance automatique déclare sa nature dans le mécanisme de s27b, avec la valeur de seed `statutaire` pour le premier tenant. Avec la nature `statutaire`, un membre désinscrit en impayé reçoit la relance ; avec `facultative`, il ne la reçoit pas — vérifié sur les deux cas.
- [ ] Une page de back-office liste, par impayé : nom du membre, numéro de parcelle, date de la facture, nombre et dates des relances déjà envoyées.
- [ ] Les membres en impayé sans email apparaissent dans la page de suivi, marqués « courrier », avec une action qui génère leur publipostage de relance (s28) ; ils ne sont ni relancés par email ni omis de la liste.

### Dependencies

s02, s19, s25, s26, s27, s27b, s28, s52, s53, s54

### Agentic notes

Réf. `V5 §8.3`, `CDCT §8.3`.

Risque (complexité 4) : trois pièges se cumulent. **Planification** (une série par facture, décalée
de semaines, qui survit aux redéploiements), **idempotence** (un traitement rejoué ne doit pas
renvoyer une relance déjà partie — un test explicite, pas une intention), et **ciblage** (le
sous-groupe impayés est recalculé à chaque échéance, pas figé au lancement de la série).

**Cette story n'est pas bloquée par la réserve Pennylane** — le tableau des réserves en tête de
document ne bloque que s20. Le champ Pennylane qui fait foi pour « impayé » et sa date n'est pas
connu (`Annexe A`), mais la série de relances se conçoit contre l'interface de facturation de s19 et
la cible calculée par s27 : avec la seule saisie manuelle, la story est testable de bout en bout.
Ne pas attendre s20 pour la livrer, et ne coder ici aucune détection Pennylane spécifique.

La cible des relances passe par le calcul de la cible de s27, comme toutes les autres. Qu'un membre
désinscrit reçoive ou non une relance découle de la **nature configurée** de la relance automatique
(s27b, `statutaire` pour le premier tenant) : ne pas contourner le filtre de désinscription ici, ni
coder la nature en dur. Si le conseil RGPD reclasse la relance, on change une valeur, pas du code.

L'activation est un **paramètre de tenant** (s02) : comportement développé pour tous, activé au cas
par cas. C'est explicitement demandé par le PRD.

Hors périmètre de cette story : la détection automatique d'une nouvelle facture. La notification
« facture disponible » reste à **déclenchement manuel** par le bureau (`CDCT §8.3`).

**Amendé le 15 novembre 2026** (réponses 3, 5 et 6 des factures) :

- **L'échéance est la même pour tous**, avec une facture par terrain et par an : les trois relances d'une
  série tombent aux mêmes trois dates pour tous les impayés, soit potentiellement plusieurs centaines
  d'envois le même jour. Le budget de s52 (300 par jour, dont une réserve de 100 pour les emails de connexion, soit 200 envois
  reportables) les étale ; ajouter un test de volume (200 impayés
  relancés le même jour) et vérifier que le report ne fait pas se télescoper la relance suivante.
- **Un propriétaire de plusieurs terrains** (s53) peut avoir plusieurs factures impayées : le critère 6
  tranche déjà le nombre d'envois (une relance par adresse et par échéance, qui regroupe ses factures) ;
  `/ks-design` ne décide que de la présentation des factures regroupées dans cette relance.
- **Toutes les adresses de la fiche** reçoivent la relance (s54). Un statut à classer est signalé à la
  présidente par email (s19) et ne déclenche aucune relance.

---

## Story s30-stats-campagnes — Voir si les campagnes sont lues

**En tant que** membre du bureau **je veux** consulter les taux d'ouverture et de clic de mes campagnes
**afin de** savoir si l'information passe.

### Complexity

2

### Acceptance criteria

- [ ] La fiche d'une campagne envoyée affiche le nombre d'envois, d'ouvertures et de clics, avec les taux correspondants.
- [ ] Une campagne étalée en plusieurs parts (s26) présente des statistiques consolidées sur l'ensemble de la campagne.
- [ ] Des statistiques indisponibles ou pas encore consolidées côté fournisseur s'affichent comme telles, sans chiffre inventé ni zéro trompeur.
- [ ] Les statistiques d'une association ne sont jamais visibles d'une autre.

### Dependencies

s25, s26

### Agentic notes

Réf. `PRD` (« Statistiques d'ouverture et de clic », inspiré de Lotisoft), `V5 §8.1`.

Brevo mesure déjà : **restitution, pas mesure**. Aucun pixel de tracking, aucun compteur maison — ce
serait à la fois du travail dupliqué et une surface RGPD supplémentaire.

Distinguer « 0 ouverture » de « statistique pas encore disponible » : c'est le critère qui évite au
bureau de conclure à tort que personne ne lit ses campagnes.

---

# Bloc D — Espace documentaire (janvier 2027 au contrat — avancé avant le vote)

## Story s31-documents-partages — Consulter les documents de l'association

**En tant que** membre propriétaire **je veux** accéder aux statuts, PV et ordres du jour
**afin de** retrouver les documents de l'association sans les demander au bureau.

### Complexity

2

### Acceptance criteria

- [ ] Le bureau dépose un document partagé (titre, catégorie, fichier) et le voit apparaître dans l'espace documentaire des membres.
- [ ] Tout membre authentifié consulte et télécharge les documents partagés de son association.
- [ ] Un visiteur non connecté n'accède ni à la liste ni à un fichier, y compris par une URL directe.
- [ ] Les documents d'une association ne sont jamais accessibles depuis une autre.
- [ ] Le bureau retire un document ; il disparaît de la liste et son URL directe cesse de servir le fichier.

### Dependencies

s01b, s03, s03b, s12, s12d

### Agentic notes

Réf. `V5 §7.1`, `CDCT §7`. Volumétrie modeste : un ordre du jour et un compte-rendu d'AG par an,
plus les statuts.

Point de sécurité central : le fichier ne doit **jamais** être servi par une URL publique devinable.
L'accès passe par une route qui vérifie la session et le tenant avant de servir le contenu. Un
`<a href>` vers un chemin de stockage direct est un échec de review.

Stockage : adaptateur `local` et route de lecture posés par s01b (ADR 004, pas Supabase) ; cette
story y ajoute la lecture authentifiée. Volumétrie du VPS (100 Go) à prendre en compte dès cette
story ; la sauvegarde des fichiers relève de s12c-sauvegarde. Déclarer la colonne de clé de fichier
de cette story dans l'inventaire que lit le test de restauration de s12c, sans quoi un document
perdu à la restauration passerait inaperçu.

---

## Story s32-documents-nominatifs — Accéder à ses documents personnels

**En tant que** membre propriétaire **je veux** accéder à mes documents nominatifs
**afin de** récupérer ma facture et ma convocation sans risque qu'un autre membre les voie.

### Complexity

4

### Acceptance criteria

- [ ] Le bureau dépose un document nominatif pour un membre donné ; ce membre le voit dans son espace.
- [ ] Chaque fiche membre dispose d'un dossier **physiquement séparé** : les fichiers d'une fiche ne sont pas stockés dans un répertoire partagé filtré à la lecture.
- [ ] Un compte relié à plusieurs fiches (s53) voit les documents de chacune, chacun indiquant son terrain ; il ne voit aucun document d'une fiche qui n'est pas reliée à son compte.
- [ ] Un membre n'accède à aucun document d'un autre membre, y compris en forgeant l'identifiant du document ou le chemin du fichier (test d'autorisation croisée **et** test de traversée de chemin).
- [ ] Un document daté d'avant la vente d'une parcelle reste accessible à l'ancien propriétaire et invisible du nouveau.
- [ ] Le bureau accède à l'ensemble des documents nominatifs de son association, et à aucun de ceux d'une autre.
- [ ] Un dépôt en lot associe chaque fichier au bon membre, ou rejette la ligne en la signalant, sans jamais rattacher un document au mauvais membre.

### Dependencies

s12, s12d, s31, s53

### Agentic notes

Réf. `V5 §7.1`, `CDCT §7`. Volumétrie : une facture et une convocation par membre et par an sur
**400 propriétaires** (comptage tranché en s13), soit ~800 documents nominatifs par an — et non 600 :
les 100 membres sans email ont eux aussi des factures et des convocations, ils les reçoivent par
courrier (s28). Prévoir la marge de croissance.

Corollaire à ne pas manquer : un dossier nominatif existe pour un membre **sans compte**. Le
cloisonnement du stockage ne peut donc pas être indexé sur l'identifiant de connexion — il s'indexe
sur la **clé primaire de la fiche membre** (règle transverse), qui existe avec ou sans compte.

Risque (complexité 4) : l'exigence n'est pas « filtrer à la lecture » mais **« exclure tout accès
croisé même en cas de bug d'autorisation »** (`CDCT §7`). C'est une exigence de défense en
profondeur : cloisonnement au niveau du stockage **en plus** de l'autorisation applicative. Un agent
qui implémente un filtre `WHERE member_id = ?` sur un répertoire commun a produit exactement ce que
le CDC refuse. À trancher en `/ks-architect` (arborescence, nommage non devinable, droits) avant
`/ks-plan`.

La dépendance sur s31 n'est pas fonctionnelle mais technique : cette story réutilise la **route de
service authentifiée** que s31 pose pour les documents partagés, sur l'adaptateur de stockage de s01b. C'est ce
qui garantit qu'aucun fichier n'est servi par une URL publique devinable — la propriété la plus
importante de cette story.

Le critère de la parcelle vendue s'appuie sur la résolution datée de s12 : le document appartient au
propriétaire **au moment des faits**.

C'est le critère de succès n°1 du PRD (« et à rien qui appartienne à un autre membre ») dans sa forme
la plus exigeante. Prévoir la review en conséquence.

Cimetière : pas de classification automatique des documents par IA.

Sauvegarde : déclarer la colonne de clé de fichier de cette story dans l'inventaire que lit le
test de restauration de s12c (voir ses notes).

**Amendé le 15 novembre 2026** (revue du découpage) : le dossier est celui de la **fiche**, donc du
terrain (modèle de s53), pas celui du compte. Le cloisonnement reste indexé sur la clé primaire de la
fiche ; c'est l'autorisation de lecture qui passe de « ma fiche » à « mes fiches ».

---

# Bloc E — Vote (décembre 2026 au contrat — replacé après la GED, dont il dépend)

## Story s33-vote-asl-community — Voter à distance et publier les résultats

**En tant que** présidente **je veux** ouvrir le vote à distance et publier résolutions, résultats et PV
**afin que** les membres votent avant l'AG et consultent ensuite les décisions.

### Complexity

3

### Acceptance criteria

- [ ] La présidente ouvre puis ferme la période de vote ; hors période, l'accès à l'espace de vote n'est pas proposé aux membres.
- [ ] Un membre connecté accède à l'espace de vote externe depuis son espace pendant la période ouverte. À la livraison de s58, cet accès est réservé à l'adresse votante de chaque terrain : s58 restreint ce critère et met son test à jour.
- [ ] L'URL de l'espace de vote externe est un paramètre de tenant, pas une constante du code.
- [ ] La présidente saisit les résolutions soumises au vote et les publie ; les membres les consultent.
- [ ] La présidente publie les résultats et le PV ; ils deviennent consultables par les membres.
- [ ] Un membre du bureau qui n'est pas la présidente ne peut ni saisir une résolution ni publier de résultat ni de PV (test d'autorisation explicite).
- [ ] Le module se désactive par tenant : désactivé, ni la page de vote ni les résolutions n'existent, **aucun point d'entrée n'y renvoie** depuis l'espace membre, et le reste du site est intact.
- [ ] Le service de vote est appelé derrière une interface : changer de fournisseur ne demande aucune modification de la présentation (prouvé par un test doublant l'implémentation).

### Dependencies

s02, s12, s31, s53

### Agentic notes

Réf. `V5 §6`, `CDCT §6`.

**Bloquée par une condition suspensive du devis** : accès ASL Community confirmé par écrit **et**
vérification que les statuts autorisent le vote électronique. `CDCT §6` est explicite — ne pas
commencer avant la levée de la réserve. `/ks-research` commence par là. Le module étant activable,
son décalage n'empêche aucune autre story.

L'interface interchangeable est **stratégique**, pas cosmétique (angle n°6 du PRD) : ASL Community
est simultanément fournisseur et concurrent partiel, et le vote par correspondance est à l'origine
du projet. Internaliser un jour ne doit demander qu'une nouvelle implémentation.

**Position client (6 septembre 2026)** : le module de vote se fera, d'une façon ou d'une autre — c'est
la demande fondatrice du projet. Ce qui reste incertain, c'est le **fournisseur**, pas l'existence du
besoin. La réserve porte donc sur le calendrier et sur l'implémentation, jamais sur l'opportunité.
Conséquence pour le découpage : aucune autre story ne doit dépendre de celle-ci — c'est pourquoi s37
n'en dépend plus. Seule exception, s58 (adresse votante), qui appartient au même module et partage sa réserve.

⚠️ **Attention au périmètre si le fournisseur change** : brancher un autre prestataire est une
nouvelle implémentation de l'interface, donc du travail prévu. Développer le moteur de vote
nous-mêmes est autre chose : dépouillement, quorum et procurations sont explicitement au cimetière du
PRD. Le PRD envisage l'internalisation comme une évolution future (angle n°6), pas comme une story de
ce projet — elle appellerait un devis complémentaire et un passage par `/ks-prd`, pas une extension
silencieuse de s33.

Cimetière : **aucune logique de vote** — ni dépouillement, ni quorum, ni procurations, ni émargement,
ni synchronisation temps réel. Le site redirige et publie, point. Un agent qui commence à compter
des voix est hors périmètre.

Restriction présidente : c'était à l'écriture de cette story la **seule** action réservée du produit ; l'import annuel des coordonnées (s56) en est une autre. Elle est codée
ici sur les rôles fixes de s03b ; s37 la rendra configurable sans la changer.

Dépendance à s31 : le PV et les résultats sont publiés comme documents partagés — ils s'appuient
sur la GED, qui est donc ordonnée avant. Les convocations, elles, sont nominatives (s32).

**Multi-vote (15 novembre 2026)** : à La Fourche, une cotisation = un droit de vote, donc un propriétaire de
plusieurs terrains (s53) dispose de plusieurs droits. Le site ne compte pas les voix (cimetière) : la règle
est celle d'ASL Community. La présidente demande de **vérifier avec eux comment ils gèrent le multi-vote**
(l'interlocuteur chez ASL Community est indiqué dans la réponse de La Fourche, hors git). La réponse décide si le site se limite à rediriger ou s'il doit
aussi transmettre le nombre de terrains du membre. Ajouté aux réserves en tête de document. L'adresse qui détient
le droit de vote de chaque terrain est désignée par s58 (titulaire par défaut, modifiable par le bureau seul).

---

# Bloc F — Modules et fonctionnalités complémentaires (fév 2027)

## Story s34-module-voirie — Suivre l'état des chemins et portails

**En tant que** visiteur ou membre **je veux** consulter l'état des chemins et des portails
**afin de** savoir ce qui est en travaux ou à remplacer.

### Complexity

2

### Acceptance criteria

- [ ] Le bureau crée et modifie des chemins et des portails, chacun avec un statut et un message libre.
- [ ] La page publique du module affiche la liste avec statut et message, plus le plan des voiries téléversé par le bureau.
- [ ] Le plan est une image statique téléversée en back-office ; le remplacer met à jour la page.
- [ ] Le module se désactive par tenant : désactivé, la page n'existe pas et aucune navigation n'y renvoie.

### Dependencies

s01, s04, s04b

### Agentic notes

Réf. `V5 §9`, `CDCT §9`. Hors devis initial, offert à La Fourche, mais **module produit** : activable
par tenant comme les autres.

Décision d'architecture actée, à ne pas rouvrir : le modèle Voirie **n'est pas fusionné** avec le
module Eau. Eau = individuel et facturable, Voirie = collectif et non facturable. Le PRD range
l'abstraction « ressource partagée » commune au cimetière — à réévaluer seulement si un troisième
domaine similaire apparaît réellement.

Cimetière : pas de carte interactive ni de plan cliquable — image statique, décision client
explicite.

Données de seed disponibles : la liste des chemins et portails de La Fourche figure dans
`docs/Admin-MEL/ASL_LA_FOURCHE_Presentation.pdf` (support AG du 24/07/2026).

Sauvegarde : déclarer la colonne de clé de fichier du plan des voiries dans l'inventaire que lit le
test de restauration de s12c (voir ses notes).

---

## Story s35a-annonces-socle-membre — Publier une annonce entre membres, en attente de modération

⚠️ **Scindée de s35 le 4 décembre 2026, après sa recherche, son design et son plan**
(`docs/research/s35a-annonces-socle-membre.md`) : le plan comptait quatorze tâches et touchait une
table sous RLS, le registre d'actions, la barre latérale du bureau, le hub de l'espace membre, le
service d'activation des modules, sept écrans et un workflow de modération sans précédent dans le code
— une complexité 4 de fait. Coupe : **s35a** livre le socle et le parcours du membre — modèle, domaine
de catégories, action `annonce.manage`, filtrage des points d'entrée par module (ADR 081), catégories
de départ créées à l'activation, écran des catégories du bureau, page des annonces, soumission,
« Mes annonces », correction et suppression par l'auteur ; **s35b** livre la modération par le bureau.
Livrable sûr : le module n'est activé que par le SuperAdmin, et on ne l'active pas chez La Fourche
avant s35b (une annonce soumise resterait en attente). Dans les stories antérieures et ailleurs dans
ce document, « s35 » désigne les deux. **Arbitrages du 4 décembre 2026 (utilisatrice)** : l'auteur est
informé dans « Mes annonces » (statut, motif de rejet), sans email ; une annonce rejetée se corrige et
se renvoie ; les cinq catégories de départ sont créées à l'activation du module quand le domaine n'en a
aucune, libellés dans `messages/fr.json` ; coordonnées en deux champs (téléphone, email), au moins un
des deux ; l'historique de modération ne garde pas le nom du décideur ; les annonces d'une fiche close
(s57) restent publiées jusqu'à suppression par le bureau — détail dans
`docs/research/s35a-annonces-socle-membre.md`, section « Arbitrages ».

**En tant que** membre propriétaire **je veux** soumettre une annonce destinée aux autres membres
**afin de** vendre, prêter ou proposer un service entre voisins.

### Complexity

3

### Acceptance criteria

- [ ] Un membre soumet une annonce (catégorie, titre, texte, coordonnées de contact) ; elle est enregistrée en attente de modération et n'est visible de personne d'autre : absente de la page des annonces pour les autres membres, présente « en attente » dans les annonces de son auteur.
- [ ] Les catégories sont administrables par le bureau, dans la limite de 10 ; les cinq catégories de départ sont fournies en seed.
- [ ] Une annonce n'a aucune expiration automatique : seule une suppression manuelle la retire, et son auteur peut supprimer la sienne, quel que soit son statut.
- [ ] Le module se désactive par tenant : désactivé, ni la page ni le formulaire de soumission n'existent, et **aucun point d'entrée n'y renvoie** dans l'espace membre — pas un lien grisé, pas une entrée vide.

### Dependencies

s10, s12, s12d

### Agentic notes

Réf. `V5 §5.8`, `CDCT §5.8`. Catégories de départ : entretien d'espaces verts, prêt de matériel,
recherche de matériel, services, divers. L'« annuaire des services » séparé est abandonné, fusionné
ici comme catégorie.

Réutiliser le modèle de catégories livré par s10 et déjà réutilisé par s23 (plafond 10,
administrable, discriminant de domaine) plutôt que d'en écrire un troisième. La dépendance porte sur
s10, propriétaire du modèle, et non sur s23 : les deux réutilisations sont indépendantes l'une de
l'autre.

Ne pas confondre avec la page « Contacts utiles » (contenu CMS géré par le bureau, s04) : celle-ci
est du contenu généré par les membres avec workflow de modération. Deux modèles distincts,
explicitement.

Activable par tenant parce que la modération obligatoire crée une charge récurrente pour un bureau
bénévole (`PRD`) — c'est une décision produit, pas une commodité technique.

La page des annonces publiées (tri par catégorie puis par date, membres connectés seuls) est livrée
ici, mais rien ne publie avant s35b : la publication se teste en s35a par une ligne publiée écrite
sous le tenant. De même, la correction d'une annonce rejetée par son auteur (retour en attente) est
livrée ici ; le rejet qui la rend atteignable arrive avec s35b.

Cimetière : pas de messagerie privée entre membres. Le contact passe par les coordonnées que
l'auteur choisit d'afficher dans son annonce, rien d'autre.

---

## Story s35b-annonces-moderation — Modérer les annonces des membres

⚠️ **Scindée de s35 le 4 décembre 2026** (voir s35a). Elle réutilise le modèle `classified_ad`, ses
transitions, l'action `annonce.manage`, le filtrage par module, le formulaire d'annonce et la page des
annonces posés par s35a, sans rien en réimplémenter. Recherche et design :
`docs/research/s35a-annonces-socle-membre.md`, `docs/designs/s35a-annonces-socle-membre.md` (écrans E
et F). L'historique de l'examen s'affiche **sans le nom du décideur** (arbitrage du 4 décembre 2026) :
la maquette F1, qui écrit « par … », est corrigée en conséquence.

**En tant que** membre du bureau **je veux** accepter, modifier ou rejeter les annonces soumises
**afin de** ne publier entre voisins que des annonces conformes.

### Complexity

2

### Acceptance criteria

- [ ] Le bureau accepte telle quelle, modifie puis accepte, ou rejette avec un motif ; l'auteur est informé de la décision.
- [ ] L'acceptation publie l'annonce : elle apparaît sur la page des annonces, triée par catégorie puis par date, visible des seuls membres connectés.
- [ ] Le bureau supprime une annonce publiée ou en attente ; avec la suppression par son auteur (s35a), c'est la seule façon dont une annonce quitte la page — aucune expiration automatique.

### Dependencies

s35a

### Agentic notes

Réf. `V5 §5.8`, `CDCT §5.8`, `PRD` (complexité annoncée 3 pour s35 entière, ici 2 : le socle, le
filtrage par module et le parcours du membre sont portés par s35a).

L'auteur est informé dans « Mes annonces » (statut, motif de rejet, « publiée après modification par
le bureau »), sans email ni au bureau ni à l'auteur (arbitrages du 4 décembre 2026). Une décision sur
une annonce déjà traitée ou supprimée est refusée, jamais appliquée deux fois.

Les annonces d'une fiche close (s57) restent publiées jusqu'à suppression par le bureau : leur auteur
n'a plus d'espace membre.

Le module reste désactivé chez La Fourche tant que cette story n'est pas livrée ; son activation est
décidée à part.

---

## Story s36-modeles-documents — Générer un document depuis un modèle

**En tant que** membre du bureau **je veux** générer une convocation ou un courrier type pré-rempli
**afin de** ne pas repartir d'une page blanche à chaque AG.

### Complexity

3

### Acceptance criteria

- [ ] Le bureau crée un modèle de document avec des variables (nom, parcelle, date, association) et le retrouve dans une liste réutilisable.
- [ ] Générer un document depuis un modèle pour un membre remplace les variables par ses valeurs et produit un fichier téléchargeable.
- [ ] Une génération en lot pour un groupe (s27) produit un document par membre, déposable directement dans les dossiers nominatifs (s32).
- [ ] Une variable inconnue est signalée à l'enregistrement du modèle, pas laissée telle quelle dans le document produit.
- [ ] Les modèles d'une association ne sont jamais visibles d'une autre.

### Dependencies

s27, s28, s32

### Agentic notes

Réf. `PRD` (« Modèles de documents réutilisables », inspiré de Lotisoft) : convocation, PV, courrier
type — **au-delà des modèles d'email** (s25), qui restent un système distinct.

**Ancrage de la génération en lot** : la ligne du PRD nomme « convocation, PV, courrier type ». Or
une convocation d'AG est par nature produite pour tous les membres à la fois et déposée dans leurs
dossiers nominatifs — la produire une par une la rendrait inutilisable pour un bureau bénévole. Le
lot n'est donc pas une extension mais la forme d'usage de la ligne du périmètre, obtenue en composant
s27 (cibles), s28 (moteur PDF) et s32 (dossiers nominatifs) sans rien inventer.

Réutiliser le moteur de variables et de génération PDF de s28 : c'est la même mécanique appliquée à
un document unitaire plutôt qu'à un publipostage. Si cette story réintroduit un second moteur, le
découpage a échoué.

Le dépôt en lot dans les dossiers nominatifs passe par le mécanisme de s32 — ne pas écrire dans le
stockage en contournant sa couche de cloisonnement.

Sauvegarde : si un document généré est conservé, déclarer sa colonne de clé de fichier dans
l'inventaire que lit le test de restauration de s12c.

---

## Story s37a-droits-par-role-sans-ecran — Rendre les droits par rôle configurables par association

⚠️ **Scindée de s37 le 3 décembre 2026, après sa recherche, son design et son plan**
(`docs/research/s37a-droits-par-role-sans-ecran.md`) : le plan comptait onze tâches et touchait la
session, l'autorisation, une table sous RLS, une vingtaine d'écrans et la barre latérale — une
complexité 5 de fait. Coupe : **s37a** rend la décision d'autorisation configurable par association,
**sans écran** — métadonnées de la matrice, table de surcharge, canal de session, verrou de s14,
gardes d'interface rebranchées, lectures croisées corrigées, barre latérale filtrée ; **s37b** livre
l'écran de la matrice. Livrable sûr : aucun écran n'écrit de surcharge en s37a, les surcharges
n'existent que si des lignes sont insérées (tests, maintenance) ; sans ligne, rien ne change. Dans les
stories antérieures et ailleurs dans ce document, « s37 » désigne les deux. **Arbitrages du
3 décembre 2026 (utilisatrice)** : régler la matrice est une action du registre, réservée à la
présidence par défaut, ouvrable au Bureau, jamais retirable à la présidence ; colonne Président(e)
verrouillée, Bureau réglable partout, Membre réglable seulement sur l'espace membre, pas de colonne
SuperAdmin ; la barre latérale et les écrans masquent ce que le rôle ne peut plus faire — détail dans
`docs/research/s37a-droits-par-role-sans-ecran.md`, section « Arbitrages ».

**En tant que** présidente **je veux** que les droits de chaque rôle puissent être réglés pour mon
association **afin de** réserver ou d'ouvrir une action sans dépendre du prestataire, sans que rien ne
change tant que rien n'est réglé.

### Complexity

4

### Acceptance criteria

- [ ] Une surcharge qui retire un droit à un rôle bloque l'action pour ses titulaires dès la requête suivante, **côté serveur** (test sur l'appel serveur direct, pas seulement sur le bouton masqué) **et** en interface : l'entrée de la barre latérale et l'écran gardé par cette action disparaissent ou rendent le refus.
- [ ] Toute action déclarée au registre apparaît dans la matrice calculée avec, par défaut, exactement les rôles qui l'exécutaient avant : la suite de tests d'autorisation des stories précédentes passe sans modification une fois la surcharge branchée.
- [ ] Une story ultérieure qui introduit une action réservée la déclare, et cette action apparaît dans la matrice calculée sans modification du code de la matrice (vérifié en enregistrant une action de test).
- [ ] Les actions d'un module désactivé, ou d'un module non encore livré, n'apparaissent pas dans la matrice calculée et n'y laissent pas de ligne orpheline.
- [ ] Un module de test déclarant une action réservée à la présidente la voit apparaître dans la matrice calculée, réservée par défaut, et refusée aux autres rôles. (La vérification sur les actions réelles du vote appartient à s33, qui peut être livrée bien après.)
- [ ] Le stockage des surcharges est propre à chaque association et ne fuit pas d'un tenant à l'autre (test d'isolation RLS de la nouvelle table).

### Dependencies

s03b

_(Couplage volontairement lâche : la matrice se nourrit du registre d'actions créé en s03b et alimenté
par chaque story au titre des règles transverses, pas des stories elles-mêmes. Elle n'a donc aucune
dépendance de feature — voir les notes.)_

### Agentic notes

Réf. `V5 §2, §3.2`, `CDCT §2` (« prévoir un mécanisme de permission par rôle configurable en BO
plutôt qu'un hardcode par action »), `PRD` (complexité 4 pour s37 entière).

Risque (complexité 4) : autorisation **transverse à tout le produit**. Placée tard exprès — la
matrice se dérive d'actions réelles, existantes et testées, et non l'inverse. La coder trop tôt
aurait produit une abstraction devinée.

**La matrice est alimentée par le registre d'actions créé en s03b**, que chaque story alimente au fur
et à mesure (règle transverse en tête de document). Cette story n'instrumente donc rien
rétroactivement : elle lit un registre déjà rempli et lui ajoute la configuration par tenant. C'est ce
qui lui permet de ne dépendre d'aucune story de feature. C'est ce qui permet à
s38 d'ajouter « déclencher l'export » après coup, et au module vote d'apparaître quand il est livré
sans que cette story l'attende. Faire dépendre la matrice d'une feature précise — le vote en
particulier, suspendu à une condition suspensive du devis — rendrait une feature du tronc commun
otage d'un module activable. C'est le défaut relevé en revue du découpage, corrigé ici.

CASL est déjà présent dans le boilerplate
(`.claude/rules/02-services/rule-casl-authorization.md`) : rendre ses règles paramétrables par
tenant, ne pas remplacer la brique. (La recherche a établi que l'autorisation par action ne passe pas
par CASL, ADR 018 : la surcharge compose avec le registre, CASL n'est pas concerné — ADR 080.)

Le vrai piège est la régression silencieuse : chaque story antérieure a ses propres tests
d'autorisation. Ils doivent tous continuer à passer **sans modification** une fois la surcharge
branchée, avec la configuration par défaut. C'est le filet de sécurité de cette story — et la raison
pour laquelle sa liste de dépendances est courte alors que son critère 2 porte sur tout le produit :
ce sont les tests existants qui font foi, pas une dépendance déclarée story par story.

Deuxième piège, relevé à la revue de s44 : un écran peut **lire** par une action et **écrire** par une
autre. L'écran « Page d'accueil » (s44) enregistre sous `site.home.manage` mais liste les pages par
`getPagesForBureauDal`, gardé par `page.manage`. Les deux ont aujourd'hui les mêmes rôles par défaut,
donc rien ne casse ; dès qu'un rôle aura l'une sans l'autre, il recevra une erreur d'autorisation en
ouvrant l'écran. Cette story doit y ajouter une lecture dédiée des pages publiées (ou lever la
dépendance), et corriger les autres écrans qui croisent ainsi deux actions du registre (recensés par
la recherche) **avant** que s37b rende la matrice éditable.

Le verrou de s14 (« dernier compte capable d'attribuer les rôles », ADR 039) se redéfinit ici par
l'action `member.role.assign` et non plus par le rôle : sans cela, il compterait comme capables des
comptes à qui la matrice a retiré ce droit.

---

## Story s37b-ecran-droits-par-role — Ajuster les droits par rôle

⚠️ **Scindée de s37 le 3 décembre 2026** (voir s37a). Elle réutilise le registre et ses métadonnées
(`ACTION_MATRIX`), la matrice calculée (`buildPermissionMatrix`), la table de surcharge et son
repository, l'action `association.permissions.manage` et le canal de session posés par s37a, sans rien
en réimplémenter. Design : `docs/designs/s37b-ecran-droits-par-role.md`.

**En tant que** présidente **je veux** régler ce que chaque rôle peut faire depuis le back-office
**afin de** réserver ou d'ouvrir une action sans dépendre du prestataire.

### Complexity

3

### Acceptance criteria

- [ ] Une page de back-office présente la matrice rôle × action et permet d'accorder ou de retirer un droit.
- [ ] Retirer un droit à un rôle depuis cette page bloque immédiatement l'action pour ses titulaires, en interface **et** côté serveur, vérifié de bout en bout (e2e : au rechargement suivant, l'entrée disparaît de la barre latérale et l'adresse directe rend le refus).
- [ ] La configuration réglée depuis la page est propre à chaque association et ne fuit pas d'un tenant à l'autre : le Bureau d'une autre association garde le droit retiré dans la première.
- [ ] Une configuration ne peut pas retirer à la présidente le droit de modifier la matrice elle-même (verrouillage anti-blocage), y compris par un enregistrement forgé côté serveur.

### Dependencies

s37a

### Agentic notes

Réf. `V5 §2, §3.2`, `CDCT §2`, `PRD` (complexité 4 pour s37 entière, ici 3 : l'autorisation
transverse est portée par s37a).

L'écran est un **formulaire** : cases + un seul bouton d'enregistrement, pas de `switch` à effet
immédiat — un clic égaré serait un retrait de droit en production. Colonne Président(e) cochée et
verrouillée, colonne Membre réglable seulement sur les actions de l'espace membre, pas de colonne
SuperAdmin (arbitrages du 3 décembre 2026, `docs/research/s37a-droits-par-role-sans-ecran.md`,
section « Arbitrages »). Le serveur revalide ces bornes : une ligne `owner`, ou une ligne `member` sur
une action du back-office, est refusée à l'enregistrement.

Le verrou anti-blocage est un vrai risque terrain : un bureau bénévole qui se retire ses propres
droits n'a aucun moyen de revenir en arrière sans le prestataire. D'où la présidence intouchable, et
une confirmation quand un membre du Bureau retire à son propre rôle le droit de régler la matrice.

L'entrée « Droits par rôle » de la barre latérale arrive avec l'écran ; le filtrage des entrées selon
les droits est déjà livré par s37a.

---

## Story s38-export-donnees — Exporter les données de l'association

**En tant que** présidente **je veux** exporter l'ensemble des données de mon association
**afin de** rester libre de mes données et de répondre à une demande de portabilité.

### Complexity

4

### Acceptance criteria

- [ ] La présidente déclenche un export complet et récupère une archive ZIP contenant : un fichier CSV par type de donnée tabulaire (membres, parcelles, relevés, factures, campagnes, signalements), un fichier JSON pour les contenus structurés, les fichiers d'origine des documents, et un `README` décrivant chaque fichier et ses colonnes.
- [ ] Les CSV sont encodés en UTF-8 avec BOM, leur séparateur est celui documenté dans le README, chaque ligne porte le même nombre de colonnes que son en-tête, et le JSON est valide au parsing.
- [ ] L'archive contient les **données membres** : membres, coordonnées, parcelles avec leurs périodes de propriété, relevés d'eau, factures, notes internes et échanges, état d'invitation et d'adoption, historique des attributions de rôle.
- [ ] L'archive contient les **contenus publiés du tronc commun** : pages, actualités, fiches du bureau, analyses d'eau, bandeau d'alerte, **entrées de menu et pied de page** (s04b). Les contenus des trois modules activables — vote, voirie, petites annonces — ne sont **délibérément pas énumérés ici** : ils entrent dans l'archive par le mécanisme du critère 9 dès que le module est livré et actif, et leur présence est vérifiée par le test de complétude de s39. Un agent qui code cette liste en dur reproduit exactement le défaut que le critère 9 interdit.
- [ ] L'archive contient les **documents** : partagés, nominatifs, et modèles de documents, avec leurs fichiers d'origine.
- [ ] L'archive contient les **communications** : campagnes, leurs statistiques d'ouverture et de clic, leur état de planification, l'historique des relances, les groupes de destinataires.
- [ ] L'archive contient les **échanges entrants** : signalements, messages de contact, questions au bureau.
- [ ] L'archive contient la **configuration** : paramètres du tenant, matrice de permissions, et les fichiers d'identité de l'association (logo et favicon, s01b).
- [ ] Les données d'un module non livré ou désactivé (vote) ne font pas échouer l'export. Réciproquement, le mécanisme est **piloté par l'inventaire des tables scopées**, et non par une liste écrite à la main : un module livré et actif entre dans l'archive sans modification de cette story.
- [ ] L'export ne contient **aucune** donnée d'une autre association (test d'isolation sur l'archive produite).
- [ ] L'export s'exécute en tâche de fond : la requête qui le déclenche répond immédiatement sans attendre l'archive, une lecture concurrente sur le site répond pendant la génération, et la présidente est notifiée quand l'archive est prête.

### Dependencies

s01b, s02, s04, s04b, s05, s06, s07, s08, s09, s10, s12, s14, s17, s19, s23, s24, s25, s26, s27, s27b, s29, s30, s31, s32, s36, s37a, s37b, s42a, s42b, s52, s53, s54, s55

### Agentic notes

Réf. `PRD` (« Export et portabilité des données », angle n°5 : « Pas de verrouillage »), RGPD (droit
à la portabilité).

Risque (complexité 4) : trente et une dépendances, six familles de contenu, exécution en tâche de
fond avec notification, écriture en flux sur un VPS à 4 Go. Le harnais de complétude en a été sorti
(s39) en revue du découpage — la story se lisait comme une 5 déjà scindée une fois (s40) mais pas
assez. Ce qui reste est un moteur d'export et son archive, pas une traversée du produit.

L'**export individuel d'un membre** en est sorti (s40) en revue du découpage : deux valeurs, deux
utilisateurs, deux surfaces d'autorisation — la présidente exporte l'association, un membre exerce
son droit d'accès. Les garder ensemble faisait de cette story une 5 déguisée en 4.

Double usage assumé : argument commercial anti-verrouillage **et** conformité (portabilité). Les
notes internes de s24 y figurent parce qu'elles sont des données de l'association ; le droit d'accès
d'un membre à celles qui le concernent relève de s40, qui réutilise ce moteur.

L'action « déclencher un export » est une action réservée : elle se déclare au registre de la
matrice de permissions (s37), qui est extensible par construction — pas besoin de rouvrir s37.

Sa liste de dépendances est longue **parce que c'est le sens de la story** : elle doit exporter tout
ce que le produit stocke. **Aucun des trois modules activables n'y figure** — ni s33 (vote), ni s34
(voirie), ni s35 (petites annonces). Le traitement est désormais uniforme, alors que s34 et s35 y
étaient en dur pendant que s33 en était exclue : une incohérence relevée en revue du découpage
(F-13). Le raisonnement qui excluait s33 vaut pour les trois — un module activable peut être
désactivé chez un tenant, et l'export ne doit être otage d'aucun. Leurs données entrent dans
l'archive par le test de complétude de s39 dès que le module est livré, sans rouvrir cette story.
C'est cohérent avec le critère 9. Les trois modules retirés ramenaient la story de vingt-sept
dépendances à vingt-quatre ; la scission de s04 en a rendu une — s04b, productrice du menu et du
pied de page (D-02) — d'où vingt-cinq à l'époque. La liste ci-dessus fait foi : trente et une
aujourd'hui, avec s01b, s27b, s52, s53, s54 et s55.

Le critère 9 énonce une propriété **du mécanisme**, pas du résultat d'un test local : c'est le
harnais de s39 qui la vérifie mécaniquement, une story plus loin. La clause qui le disait vivait dans
le critère lui-même et le rendait à moitié intestable (D-06) ; elle est ici, à sa place.

**Une énumération écrite à la main finit toujours par oublier un type de donnée** — c'est exactement
ce qui s'est produit en revue du découpage, où six types manquaient. C'est pourquoi le garde-fou
mécanique qui rend l'oubli impossible fait l'objet d'une story propre (s39), livrée juste après :
cette story-ci produit l'archive, celle-là garantit qu'elle ne rate rien, aujourd'hui comme dans
trois ans.

Chaque story qui ajoute un type de donnée après celle-ci doit l'ajouter à l'export — le noter dans
son plan.

Placée en dernier parce qu'elle doit couvrir **tout** ce qui existe. Corollaire : c'est aussi la
story qui révèle une donnée oubliée par le scoping tenant. Traiter un échec du test d'isolation ici
comme un défaut de la story fautive, pas comme un défaut de l'export.

Volumétrie : archive potentiellement lourde (documents nominatifs de 400 propriétaires, cf. s13 et
s32) sur un VPS à 4 Go.
Générer en flux vers le disque, pas en mémoire.

---

## Story s39-completude-export — Garantir qu'aucune donnée n'échappe à l'export

⚠️ **Seule story transverse du découpage.** Elle ne livre aucun comportement observable par un
utilisateur : c'est un garde-fou de non-régression qui compare deux inventaires. Sa valeur est réelle
— sans lui, l'export de s38 se périme silencieusement à chaque table ajoutée — mais ce n'est pas une
tranche de produit, et elle aurait pu rester un critère de s38. Elle en a été sortie parce que s38 se
lisait comme une 5. Dérogation assumée et bornée à cette story.

**En tant que** présidente **je veux** que l'export reste complet à mesure que le produit évolue
**afin de** ne pas découvrir dans trois ans qu'une partie de nos données n'en sortait jamais.

### Complexity

2

### Acceptance criteria

- [ ] Un test compare l'inventaire des tables scopées par `organization_id` à l'inventaire des fichiers produits par l'export (s38), et échoue si une table n'est ni exportée ni déclarée exclue.
- [ ] Le registre des exclusions porte, pour chaque table exclue, son motif ; une exclusion sans motif fait échouer le test.
- [ ] Ajouter une table scopée sans toucher à l'export fait échouer ce test — vérifié en ajoutant une table de contrôle.
- [ ] Le rapport d'échec nomme les tables fautives, de sorte que la story qui les a introduites soit identifiable sans lecture du schéma.

### Dependencies

s38

### Agentic notes

Réf. `PRD` (« Export complet dans un format ouvert », angle n°5 : « Pas de verrouillage ») et RGPD
(portabilité).

Sortie de s38 en revue du découpage : l'export d'un côté, sa garantie de complétude de l'autre. s38
produisait déjà l'archive ; cette story empêche qu'elle se périme silencieusement à mesure que les
stories suivantes ajoutent des tables.

**C'est un garde-fou, pas un rapport.** Sa valeur est de rendre l'oubli impossible plutôt que
détectable : un export incomplet ne se voit pas à l'usage — l'association ne sait pas ce qui manque —
et c'est précisément ce qui rend l'argument anti-verrouillage du PRD vérifiable ou creux.

Le motif d'exclusion est obligatoire par conception : une table peut légitimement ne pas être
exportée (journal technique, cache), mais jamais sans que quelqu'un l'ait écrit.

Limite connue : ce garde-fou compare des **tables**. Les fichiers posés sur le disque sous le
répertoire d'une association (logo et favicon de s01b, documents de s31 et s32) y échappent ; leur
présence dans l'archive est portée par les critères de s38, pas par ce test.

Ce test appartient à la suite exécutée en continu, pas à un contrôle manuel : il doit casser au
moment où la table est ajoutée, pas au prochain export demandé par une présidente.

---

## Story s40-export-membre — Obtenir la copie de ses propres données

**En tant que** membre propriétaire **je veux** obtenir une copie de toutes les données que
l'association détient sur moi **afin d'**exercer mon droit d'accès.

### Complexity

2

### Acceptance criteria

- [ ] Un membre connecté demande sa copie et la reçoit dans le même format ouvert que l'export d'association (CSV, JSON, fichiers d'origine, README).
- [ ] La copie demandée en ligne contient toutes les données le concernant — coordonnées, factures, relevés, documents, ses questions au bureau (s23) et ses signalements (s22) — **sauf le fil privé du bureau de s24** (notes internes **et** échanges consignés par le bureau) ; elle indique que ce fil s'obtient auprès du bureau.
- [ ] La copie couvre **toutes les fiches dont le compte qui la demande est l'adresse titulaire** (s53, s54) : un propriétaire de plusieurs terrains reçoit en une fois les données de chacun ; un proche, supplémentaire sur la fiche d'un parent, n'y reçoit pas les données de ce parent.
- [ ] La copie ne contient **aucune** donnée d'un autre membre — vérifié sur une association comportant plusieurs membres, y compris pour un membre multi-parcelles et pour une fiche portant plusieurs adresses (s54).
- [ ] Les données rattachées à une parcelle qu'il a vendue lui restent acquises pour la période où il en était propriétaire, et pas au-delà.
- [ ] Le bureau produit, pour un membre qui en fait la demande par courrier ou en personne, avec ou sans compte, une **copie complète**, fil de s24 compris (notes et échanges).
- [ ] La demande et sa livraison sont tracées, avec leur date, pour prouver le respect du délai légal.
- [ ] Cette trace est soit incluse dans l'export d'association (s38), soit **déclarée au registre des exclusions avec son motif** : le test de complétude de s39 continue de passer.

### Dependencies

s12, s12d, s22, s23, s24, s38, s39, s53, s54

### Agentic notes

Réf. `PRD` (« Export et portabilité des données »), RGPD article 15 (droit d'accès).

**Notes internes : règle retenue le 15 novembre 2026, en attente de l'avis du conseil RGPD** (réserve en
tête de document) : avec s54, un proche du propriétaire se connecte avec sa propre adresse et ouvre le même
espace. Pour qu'il n'obtienne pas ce que le bureau écrit sur le propriétaire, la copie en ligne exclut tout le
fil de s24, notes et échanges ; la copie complète passe par le bureau, qui vérifie l'identité du demandeur. Si l'avis permet
d'inclure ce fil dans la copie en ligne, c'est une nouvelle story, pas une retouche de celle-ci.

Sortie de s38 en revue du découpage : l'export d'association et l'export individuel sont deux
valeurs, deux utilisateurs et deux surfaces d'autorisation. s38 sert la présidente (portabilité,
anti-verrouillage), celle-ci sert un membre (droit d'accès) — et c'est la seule des deux qui doit
fonctionner **pour un membre sans compte**, via le bureau, puisqu'un quart d'entre eux ne se
connectera jamais.

Réutiliser la machinerie de s38 (formats, écriture en flux, README) : ce n'est pas un second moteur
d'export, c'est le même filtré sur un membre.

Le piège est l'inverse de celui de s38 : là-bas on cherche l'exhaustivité, ici la **stricte
limitation**. Le fil de s24 (notes et échanges) entre dans la copie produite par le bureau — ce sont des
données personnelles le concernant, même si l'interface ne les lui montre jamais — mais rien qui concerne un autre membre,
pas même dans un fichier partagé. Écrire le test d'isolation avant le code.

La résolution par période de propriété vient de s12 : un ex-propriétaire reçoit ce qui le concernait
quand il l'était, pas ce qui a suivi.

---

## Story s41-simulation-role — Déboguer en se mettant à la place d'un utilisateur

**En tant que** SuperAdmin Zourite Studio **je veux** consulter le site avec le rôle d'un utilisateur
d'une association **afin de** reproduire un problème signalé par le bureau sans lui demander ses accès.

### Complexity

2

### Acceptance criteria

⚠️ **Fusionnée dans s48 par l'arbitrage du 14/12/2026 (ADR 090)** : la simulation de rôle passe par la
session à la place d'un compte, complétée. Critères reformulés en conséquence ; rôle sans titulaire
hors périmètre, assumé.

- [x] Le SuperAdmin choisit une association et un **titulaire** du rôle voulu (écran SuperAdmin des membres, s48) et navigue avec **exactement** les droits de ce compte, matrice s37 comprise, **sans** ses réglages réservés (`editableBy: 'super_admin'`). Un rôle sans titulaire ne se simule pas (assumé).
- [x] Une bannière permanente signale la session et permet d'en sortir depuis n'importe quelle page — acquis s48.
- [x] La matrice de permissions configurée pour l'association s'applique (s37), pas les droits par défaut — acquis s48.
- [x] Chaque entrée (et sortie) est tracée : SuperAdmin, association, compte visé, **rôle**, horodatage.
- [x] Cette trace est exportée (s38) ; le test de complétude de s39 continue de passer ; la copie de s40 la classe déjà (`attached`).
- [x] Aucun rôle d'association ne peut déclencher la session ; la fonction n'est pas exposée aux associations — acquis s48.
- [x] **Toute** écriture faite pendant la session est attribuée au SuperAdmin (dette de l'ADR 041 §5 soldée), ou n'est pas écrite quand elle prouverait un fait que seul le compte vu peut établir.

### Dependencies

s01, s03b, s24, s37a, s37b, s38, s39, s48

### Agentic notes

Réf. `PRD` (Target users : « SuperAdmin — support et débogage, simulation de rôle, non exposé aux
associations »), `CDCT §2`, et ligne « Simulation de rôle SuperAdmin (support et débogage) » du périmètre, complexité
2 — ajoutée en revue du découpage. Capacité interne à Zourite Studio, non exposée aux associations.

Sortie de s01 en revue du découpage : s01 y groupait quatre valeurs distinctes, et la simulation
répond au besoin d'un autre utilisateur. Placée après s37 pour que la simulation reflète la matrice
configurée plutôt que des droits devinés.

Le piège est l'attribution des écritures : une simulation qui écrit sous l'identité du rôle simulé
corrompt les notes internes (s24) et l'historique des membres, et rend le débogage indistinguable
d'une action du bureau. La traçabilité n'est pas un confort, c'est ce qui rend la fonction
acceptable sur des données personnelles.

Ne pas confondre avec l'attribution de rôles (s14) ni avec la matrice de permissions (s37) : ici aucun
droit n'est modifié. La simulation consulte le site sous une autre identité ; une écriture faite
pendant une simulation reste possible mais est attribuée au SuperAdmin (critère ci-dessus, PRD :
« écritures tracées au SuperAdmin »).

---

## Story s42a-invitation-individuelle — Inviter un membre à rejoindre son espace

⚠️ **Scindée de s42 le 24 novembre 2026, avant son design**, au seuil que prévoyaient ses notes
(complexité 5) : la recherche (`docs/research/s42a-invitation-individuelle.md`, complément du 24/11) a
compté au moins douze tâches et trois écrans. Coupe prévue par la story : **s42a** porte l'invitation
individuelle (ex-s15) et tout ce que le lancement réutilise — générateur du lien d'invitation hors
requête, traces « invitée le » et « connectée le » par adresse, état sur la fiche ; **s42b** porte le
lancement de masse, le courrier, la relance et le suivi d'adoption. Dans les stories antérieures, « s42 »
désigne les deux. **Arbitrages du 24 novembre 2026 (utilisatrice)** : le lien d'une invitation vaut plus
longtemps que le lien demandé (paramètre de tenant, valeur de seed 7 jours) ; l'invitation individuelle
est un envoi **reportable** faute de budget, rejoué avec un lien neuf ; le courrier du lancement a son
propre texte, réglage de tenant (s42b).

**En tant que** membre du bureau **je veux** envoyer à un membre son invitation à se connecter **afin
qu'**il sache qu'il a un espace et puisse y entrer sans explication au téléphone — c'est le chemin d'un
propriétaire arrivé après le lancement.

### Complexity

4

### Acceptance criteria

- [ ] Depuis la fiche d'un membre disposant d'une adresse email active, le bureau déclenche l'envoi d'une invitation ; elle part à **chaque adresse active de la fiche** (s54), chacune avec son propre lien de connexion valide.
- [ ] L'invitation part par le même canal transactionnel que le lien magique (s03), dont elle reprend l'en-tête au logo de l'association (s01b, ou son nom à défaut), et porte le nom de l'association.
- [ ] Le texte de l'invitation est un paramètre de tenant : le modifier change l'email suivant, sans redéploiement.
- [ ] Le lien d'une invitation reste valable pendant une durée propre, paramètre de tenant (valeur de seed : 7 jours), distincte des 20 minutes du lien demandé depuis la page de connexion, qui ne change pas. Passé ce délai, ou déjà utilisé, il mène à la page du lien invalide de s03, d'où le membre redemande un lien.
- [ ] La fiche membre affiche l'état de l'invitation **adresse par adresse** : jamais invitée, invitée le <date>, ou connectée au moins une fois le <date>. « Connectée » se déduit de la **première connexion réussie** de l'adresse sur cette association — pas d'un clic sur le lien, ni d'une connexion sur une autre association, ni d'une connexion à la place du membre (s48).
- [ ] Inviter un membre marqué « joignable par courrier uniquement » est refusé avec un message expliquant qu'il relève du courrier, et non par une erreur technique.
- [ ] Réinviter un membre déjà invité est possible et remplace l'invitation précédente de chaque adresse de la fiche ; les anciens liens cessent de fonctionner.
- [ ] L'invitation passe par l'adaptateur d'envoi et le budget quotidien du tenant (s52) sous une nature propre, « Invitation », visible dans les envois en attente : au-delà du budget, elle est reportée au lendemain, jamais perdue, et part alors avec un lien **neuf** — le lien n'est jamais conservé avec l'email reporté.
- [ ] Le bureau d'une association ne peut inviter aucun membre d'une autre.
- [ ] Le lien d'une invitation pointe vers le domaine de l'association du membre et y ouvre la session — vérifié sur deux associations, pour une invitation partie aussitôt comme pour une invitation reportée, rejouée hors de toute requête.

### Dependencies

s02, s03, s03c, s12, s12d, s52, s53, s54

### Agentic notes

Réf. `PRD` (ligne « Connexion par lien magique » : « flux d'invitation, expiration et absence de mot de
passe à éprouver auprès d'un public âgé »), `docs/research/s42a-invitation-individuelle.md` (les deux
parties ; le complément du 24/11 fait foi sur la fiche depuis s53 et s54).

**Elle n'implémente ni compte ni lien magique** (repris de s15) : le compte vient de s12d (ouvrir un
compte n'envoie rien), le lien de s03 — même jeton, même révocation, même vérification. Une seconde
implémentation du lien de connexion serait un défaut de review. Seuls changent l'enveloppe (gabarit
d'invitation), la durée de vie, l'absence du quota par adresse de la demande anonyme (geste authentifié
du bureau) et l'association, **passée en paramètre** et lue en base (ADR 022) au lieu d'être déduite de
l'hôte : s42b génère ces liens depuis la livraison d'une part, sans requête. Prolonger le lien touche la
ligne `verification` de Better Auth : décision à porter dans un ADR.

**L'enveloppe est transactionnelle** : pas l'habillage de campagne de s25, pas de lien de désinscription.
Le lancement (s42b) insère le même texte et le même lien dans le gabarit de campagne.

**À vérifier en review, pas en test** : que le texte par défaut de l'invitation n'énumère aucune
fonctionnalité livrée après cette story ; le bureau l'enrichira au fil des mises en ligne. Public âgé et
peu à l'aise : la rédaction de l'email compte autant que le mécanisme ; elle se traite en `/ks-design`,
sa qualité relève de la recette. Le design system (§5.5) décrit une « Invitation initiale » en trois
étapes : il vise l'envoi de lancement ; le « téléphone du bureau » qu'il cite n'existe dans aucun
réglage (gap à remonter, pas à combler).

Les traces « invitée le » et « connectée le » sont **par adresse et par association** (un même compte
peut être membre de deux associations, s53) : une table métier sous RLS forcée, test d'accès croisé en
e2e. Les comptes déjà connectés avant la livraison n'ont aucune trace et partent « jamais connectés ».

Le lien porte un secret à usage unique : ni journalisé, ni conservé dans l'email reporté, ni exporté
(s38).

---

## Story s42b-lancement-invitations — Faire entrer les membres dans le service

⚠️ **Scindée de s42 le 24 novembre 2026** (voir s42a). Elle réutilise le générateur de lien, les traces
d'invitation et de connexion, et le texte de l'invitation posés par s42a, sans rien en réimplémenter.

**En tant que** membre du bureau **je veux** annoncer le site à tous les propriétaires d'un seul geste
**afin que** chacun sache qu'il a un espace — ou, à défaut, que le site existe.

### Complexity

4

### Acceptance criteria

- [ ] Une campagne d'invitation part vers tous les membres disposant d'une adresse email, chaque destinataire recevant un lien de connexion qui lui est propre.
- [ ] La même opération produit, pour les membres sans email, un publipostage PDF (s28) annonçant le site public et ses contenus consultables sans compte. Son texte est un paramètre de tenant, distinct de celui de l'invitation : il ne contient ni lien de connexion ni promesse d'accès.
- [ ] L'invitation de lancement et sa relance déclarent leur nature dans le mécanisme de s27b, avec la valeur de seed `statutaire` pour le premier tenant, et la suivent : avec la nature `statutaire` (valeur du premier tenant), la relance atteint aussi un membre qui s'est désinscrit depuis l'email de lancement sans s'être connecté — vérifié sur ce cas ; avec `facultative`, elle l'exclut.
- [ ] L'email de lancement porte l'habillage commun des campagnes (s25) — en-tête au logo, pied de page avec lien de désinscription — et, avec la nature `statutaire`, la mention de s27b indiquant qu'il est reçu malgré une désinscription. Son texte et son lien de connexion sont ceux de l'invitation individuelle (s42a).
- [ ] Aucune fiche n'est omise des deux canaux : chaque fiche de l'association est couverte soit par au moins une adresse email destinataire, soit par un courrier, jamais par aucun des deux. Le décompte se fait **en fiches**, pas en messages : une fiche peut valoir plusieurs adresses (s54) et une adresse plusieurs fiches (s53).
- [ ] L'invitation part à **chaque adresse active de la fiche** (s54), chacune avec son propre lien de connexion. Une adresse portée par plusieurs fiches (s53) ne reçoit qu'une invitation.
- [ ] Le bureau suit l'adoption **par adresse** : nombre d'invitations envoyées, nombre d'adresses s'étant connectées au moins une fois, liste des adresses jamais connectées avec leur fiche, où une adresse non active (en attente de confirmation ou désactivée par l'import) apparaît marquée comme telle. Une adresse portée par plusieurs fiches (s53) a un seul état, affiché sur chacune. La couverture des canaux reste comptée en fiches (critère 5).
- [ ] Relancer les jamais connectés renvoie une invitation à chaque adresse **active** jamais connectée — jamais à une adresse en attente de confirmation ou désactivée —, qu'elle ait déjà été invitée ou non (une adresse ajoutée après le lancement comprise), y compris celle d'un proche sur une fiche dont le propriétaire s'est déjà connecté, sans réinviter une adresse déjà connectée.
- [ ] L'opération passe par l'adaptateur d'envoi et respecte le budget quotidien du tenant (s52) : au-delà du budget, elle se scinde et se reporte comme n'importe quel envoi.
- [ ] Un lien d'invitation envoyé par une part reportée au lendemain, donc hors de toute requête, pointe vers le domaine de l'association et y ouvre la session — vérifié sur deux associations.

### Dependencies

s02, s13, s25, s26, s27, s27b, s28, s42a, s52, s53, s54

### Agentic notes

Réf. `PRD` (ligne « Connexion par lien magique » : « flux d'invitation […] à éprouver auprès d'un
public âgé »), `V5 §2, §3.3`, `docs/research/s42a-invitation-individuelle.md` (complément du 24/11/2026).
Story créée en revue du découpage : les stories précédentes livraient un service que **personne
n'aurait su utiliser** — aucune ne disait comment 300 propriétaires apprennent qu'ils ont un espace.

**À vérifier en review, pas en test** : que le courrier ne promette aucun accès à ces membres. C'est
un jugement rédactionnel, comme pour le texte par défaut de l'invitation (s42a).

**Le courrier des 100 sans email n'est pas une invitation** : ils n'ont pas de compte et n'en auront
pas (cimetière du PRD — aucun plan B de connexion). Leur courrier annonce le site public, les
analyses d'eau consultables sans compte, et rappelle que le bureau continue de les joindre par
courrier. Promettre un accès dans ce courrier serait un défaut fonctionnel, pas une maladresse de
rédaction. Le PDF de s28 imprime aujourd'hui le corps de l'email : le lancement doit lui donner le
texte du courrier, jamais celui de l'invitation.

La ligne « Connexion par lien magique » du périmètre nomme le flux d'invitation **et** son suivi
d'adoption (« qui a été invité, qui s'est connecté »), précisé en revue du découpage. Il est retenu
parce que le critère de succès « les membres sans email reçoivent la même information que
les autres » n'est vérifiable qu'en sachant qui a reçu quoi — sans ce suivi, le lancement serait un
envoi à l'aveugle sur la population que le PRD désigne comme la plus fragile.

C'est le moment de vérité de l'angle n°2 du PRD : les deux populations reçoivent la même information
au même moment, depuis le même outil, sans double saisie.

Un seul mécanisme d'invitation, appliqué à un membre (s42a) ou à une cible entière (lancement,
relance) : ni second gabarit d'invitation, ni seconde génération de lien. **Mais l'enveloppe change** :
le lancement est un envoi de masse — il porte le gabarit commun de s25 et son lien de désinscription,
obligatoire sur tout envoi de masse. Le texte et le lien de l'invitation s'insèrent dans ce gabarit.
Le moteur est celui des campagnes (cœur partagé `createCampaignInTenant`, patron de s29, ADR 070) : la
cible, les parts, le budget, le dédoublonnage par adresse et le courrier existent déjà.

L'état « connecté au moins une fois » vient des traces de s42a (première connexion réussie sur
l'association, pas un clic sur le lien). « Désactivée par l'import » est un statut d'adresse que pose
s56, non livrée : tant qu'elle ne l'est pas, seule l'adresse en attente de confirmation est marquée.

Le lien de connexion propre à chaque destinataire est une variable de campagne d'un genre nouveau —
elle porte un secret à usage unique. Ne pas la journaliser, ne pas la stocker dans l'archive de
campagne (s25), ne pas la faire figurer dans l'export (s38) : il naît à la livraison de chaque
destinataire.

---

## Story s43-locale-unique — Servir le site en français seul, sans préfixe de langue

⚠️ **Story hors du tableau de périmètre du PRD.** Elle applique l'**ADR 008** (framing, 8 septembre
2026), qu'aucune story ne portait : le plan de s01 l'avait noté (« aucune story ne le porte »), la
revue de s04 aussi. Ajoutée le 30 septembre 2026 au moment du plan de s11, qui la **contourne** sans
l'appliquer (sitemap limité aux adresses sans préfixe, adresse canonique sur chaque page publique).
Arbitrage de l'utilisatrice : le contournement de s11 est accepté à condition que l'application soit
prévue ; elle peut venir plus tard.

**En tant que** visiteur **je veux** que chaque page du site n'ait qu'une adresse, en français
**afin que** les liens partagés par le bureau soient courts, stables, et que les moteurs de recherche
ne voient pas trois fois la même page.

### Complexity

2

### Acceptance criteria

- [ ] Le routage ne déclare qu'une locale, `fr`, sans préfixe d'URL : toute page publique, du bureau ou de l'espace membre est servie à son adresse sans préfixe, en français, avec `<html lang="fr">`.
- [ ] Une adresse préfixée par `/fr`, `/en` ou `/es` ne sert plus aucune page : elle redirige de façon permanente vers la même adresse sans préfixe.
- [ ] Les routes authentifiées (bureau, espace membre, SuperAdmin) restent protégées par le proxy sans préfixe de langue : un visiteur sans session qui ouvre `/bureau` est renvoyé vers la connexion, comme avant.
- [ ] Les liens écrits dans les emails (lien de connexion, notifications au bureau) et le sitemap (s11) ne portent aucun préfixe de langue.
- [ ] `messages/en.json` et `messages/es.json` sont retirés, ainsi que le sélecteur de langue ; aucun libellé ne manque en français.

### Dependencies

s11

### Agentic notes

Réf. `ADR 008`.

**Point de rupture annoncé par l'ADR** : `src/proxy.ts` manipule explicitement le préfixe de locale
(`localeOf`, `stripLocalePrefix`) pour reconnaître les segments authentifiés. C'est là que la story
peut casser la protection des routes sans erreur visible — d'où le critère 3, à prouver en e2e.

Les routes restent physiquement sous `src/app/[locale]/` (décision de l'ADR) : aucun déplacement de
fichier. Les specs e2e et les tests qui visitent `/fr/…` ou `/en/…` sont à revoir ; c'est l'essentiel
du coût.

Aujourd'hui la locale par défaut est `en` : l'adresse sans préfixe sert la locale anglaise, dont les
messages ont été alignés à la main sur le français par les stories précédentes. Vérifier qu'aucun
écran ne perd un libellé au retrait de `en.json`.

À faire **de préférence avant la mise en ligne (s12b)** pour qu'aucune adresse préfixée ne soit
jamais publiée, mais sans en faire une dépendance bloquante : les adresses sans préfixe, les seules
que s11 déclare, restent valides après la story.

---

## Story s44-page-accueil — Choisir la page d'accueil du site

**En tant que** membre du bureau **je veux** désigner quelle page du site sert d'accueil **afin que**
un visiteur qui tape l'adresse de l'association arrive sur le contenu de l'association, et non sur
la vitrine commerciale du boilerplate.

Ajoutée le 7 octobre 2026, avec s45 et s46, pour le nettoyage des pages héritées décidé le 6 octobre.
La racine `/` sert encore le hero marketing du boilerplate (« La plateforme SaaS moderne pour booster
votre business », lien vers `/pricing`, « Essayez gratuitement »). Arbitrage de l'utilisatrice : une
page du CMS désignée par le bureau, avec un accueil minimal par défaut.

### Complexity

3

### Acceptance criteria

- [ ] Depuis le back-office, le bureau désigne une page publiée du CMS (s04) comme page d'accueil ; `/` affiche alors le contenu de cette page, avec la navigation (s04b) et le bandeau d'alerte (s07) du site public.
- [ ] Sans page désignée, ou si la page désignée est dépubliée, `/` affiche un accueil minimal : nom et logo de l'association et ses dernières actualités publiées (s05). Il n'affiche jamais un texte, un lien ou un bouton de la vitrine du boilerplate (`/pricing`, « Essayez gratuitement »).
- [ ] Le choix est un paramètre d'association : deux associations ont chacune leur propre page d'accueil, et le bureau d'une association ne peut pas désigner une page d'une autre association, ni côté interface ni côté serveur — prouvé par un test d'accès croisé.
- [ ] Seuls le bureau, la Présidence de l'association du domaine appelé et le SuperAdmin changent la page d'accueil ; tout autre utilisateur authentifié reçoit un refus, côté interface et côté serveur.
- [ ] Changer de page d'accueil prend effet à la requête suivante, sans redéploiement.
- [ ] La page désignée n'a qu'une adresse pour les moteurs : le sitemap (s11) la liste une seule fois, sous `/`, et son adresse propre `/<slug>` déclare `/` comme adresse canonique.

### Dependencies

s02, s04, s04b, s05, s07, s11

### Agentic notes

Réf. `V5 §3.1`, `CDCT §3.1` (l'accueil est une page du site public) ; `ADR 007` (une page = blocs
typés) ; `ADR 010` (le choix est un paramètre d'association, jamais un slug codé en dur).

- `src/app/[locale]/page.tsx` est la page à remplacer. Le titre de page vient déjà de l'association
  (s11, `resolveFixedPageSeo`) : le garder. Le rendu d'une page CMS existe déjà sous
  `src/app/[locale]/(public)/[slug]` : le réutiliser, ne pas le dupliquer.
- Le paramètre vit dans le registre d'association (`ASSOCIATION_SETTINGS_REGISTRY`,
  `src/services/association-settings-service.ts`, table `organization_setting`). Il référence une
  page par son **identifiant**, pas par son slug, qui peut changer.
- Où le bureau fait ce choix (réglages, navigation, ou liste des pages) : à trancher en `/ks-design`,
  sur la base du design system.
- Une page désignée puis dépubliée : la lecture publique ne doit pas la servir (même règle que
  `/<slug>`). C'est l'accueil minimal qui prend le relais. La dépublication existe depuis s04 ; la
  suppression d'une page n'existe pas dans le produit, elle n'est donc pas un cas de cette story.
- Le sélecteur de thème n'est pas traité ici : l'accueil, servi sous `(public)`, l'affiche comme le
  reste du site public jusqu'à s45, qui passe tout le produit en clair (arbitrage du 7 octobre 2026).
- Les specs `e2e/homepage.spec.ts` et `e2e/mobile.spec.ts` vérifient aujourd'hui le texte de la
  vitrine (« La plateforme SaaS moderne… ») : elles sont à réécrire sur le nouveau comportement.
- Les clés `HomePage.*` de `messages/fr.json` qui ne servent plus sont retirées ; le retrait du reste
  de la vitrine (`/pricing`, `/checkout`…) est s45, pas ici.

---

## Story s45-retrait-pages-publiques-heritees — Ne servir que le site de l'association

⚠️ **Story hors du tableau de périmètre du PRD.** Elle ne livre pas de fonctionnalité : elle retire
des écrans du boilerplate que l'ADR 009 n'avait pas couverts (il ne retirait que les sous-systèmes
coûteux en RLS). Décidée le 6 octobre 2026, arbitrages du 7 octobre : **suppression du code**, pas
simple masquage ; la vitrine commerciale de la plateforme est retirée des domaines d'association.
Arbitrages du 7 octobre, après la recherche : l'abonnement de la plateforme est créé par le
SuperAdmin (Stripe ou `/admin`), sans parcours d'achat en ligne ; les mentions légales et la
politique de confidentialité d'une association sont des pages du CMS publiées par le bureau.
Arbitrage du 7 octobre, après la revue du découpage : le produit ne s'affiche plus qu'en clair, et
le sélecteur de thème est retiré (revient sur l'ADR 012).

**En tant que** visiteur du site d'une association **je veux** ne trouver que les pages de cette
association **afin de** ne pas tomber sur un blog, une documentation technique ou une page de tarifs
qui ne la concernent pas, et de voir le site s'afficher en clair, sans sélecteur de thème.

### Complexity

3

### Acceptance criteria

- [ ] Les adresses du blog hérité (`/blog`, `/blog/<slug>`, `/blog/category/…`, `/blog/page/…`), de la documentation héritée (`/docs`, `/docs/…`) et de la vitrine de la plateforme (`/pricing`, `/pricing_old`, `/checkout/…`, `/privacy`, `/terms`) ne servent plus rien sur le domaine d'une association, quelle que soit la valeur de `NEXT_PUBLIC_ENABLED_PAGES` : les adresses à plusieurs segments répondent 404, et celles à un seul segment (`/blog`, `/docs`, `/pricing`, `/pricing_old`, `/privacy`, `/terms`) affichent « Page non trouvée » comme toute adresse inconnue du site (statut 200 : sous Cache Components, la route des pages du CMS ne peut plus changer le statut en cours de rendu, ADR 013).
- [ ] Le back-office de la plateforme ne propose plus la gestion du blog : `/admin/blog` et ses sous-pages répondent 404 et n'apparaissent plus dans la navigation de `/admin` ; les autres écrans de `/admin` (associations, utilisateurs, plans, abonnements, réglages) restent accessibles au SuperAdmin.
- [ ] Aucune page servie (site public, connexion, réinitialisation, double authentification, back-office du bureau, `/admin`) ne contient de lien vers une adresse retirée — vérifié en e2e sur les pages principales.
- [ ] `/modules/<module>`, la sonde d'activation de module de s01, reste en place et `e2e/tenant-isolation.spec.ts` passe sans modification.
- [ ] Le sitemap (s11) ne liste et le `robots.txt` ne mentionne plus aucune adresse retirée.
- [ ] L'abonnement Stripe de la plateforme continue de fonctionner : le webhook `/api/webhooks/stripe` et les écrans plans et abonnements de `/admin` passent leurs tests.
- [ ] Les familles `blog` et `docs` disparaissent de `NEXT_PUBLIC_ENABLED_PAGES` (schéma, `.env.development`, CI) ; `pnpm build` passe et ne génère plus aucune page retirée.
- [ ] Le produit ne s'affiche qu'en clair : aucune page (site public, connexion, back-office du bureau, compte, `/admin`) ne propose de sélecteur de thème, et un navigateur réglé en mode sombre voit les pages en clair — vérifié en e2e avec un navigateur en mode sombre.
- [ ] Aucune règle de `.claude/rules/` (ni sa copie `.cursor/rules/`) ni aucune note de story ne cite comme exemple un fichier ou une route retirés : notamment `rule-react-cache-next-cache.md` (routes bloquantes assumées, exemples du blog) et `rule-mdx-rendering.md`, les autres étant inventoriées au plan par une recherche sur les chemins retirés ; `pnpm check:rules` passe.

### Dependencies

s43, s44

### Agentic notes

Réf. `ADR 009` (modèle de retrait, voie de retour par `upstream/main`), `ADR 023` (blog hérité hors
produit).

- **Voie de retour** : le commit de la story se défait par `git revert` ; un écran se récupère depuis
  l'historique de `main` ou depuis `upstream/main`, comme le décrit l'ADR 009.
- **Aucune migration** : les tables `posts`, `posts_translation`, `categories`, `hashtags`,
  `post_hashtags` restent (ADR 023). Les services et repositories devenus orphelins par le retrait
  des écrans : le plan décide s'ils partent aussi, sans toucher au schéma.
- Contenus à retirer avec leurs écrans : `content/blog/`, `src/app/[locale]/docs/_files/`,
  `public/docs/`, les composants `src/components/features/blog/` et `src/components/features/docs/`,
  `src/components/features/admin/blog/`, et les espaces de noms correspondants de `messages/fr.json`.
- Le formulaire de connexion (`src/components/features/auth/forms/login.tsx`) et le rendu MDX
  (`src/components/mdx-components.tsx`) référencent des pages retirées : à vérifier. Le rendu MDX sert
  peut-être encore ailleurs ; ne le retirer que s'il devient orphelin
  (`.claude/rules/01-presentation/rule-mdx-rendering.md`).
- `/checkout/*` est le parcours d'achat public du boilerplate ; la facturation plateforme
  (ADR 011 : Stripe = Zourite Studio ↔ association) se pilote depuis `/admin`. Vérifier que le plugin
  Stripe de Better Auth (`src/lib/better-auth/auth.ts`) ne dépend pas d'une route retirée pour ses
  redirections de succès ou d'annulation.
- Le retrait solde des constats laissés par la revue de s43 : m9 (canonical et `hreflang` préfixés de
  la documentation), m10 (`'en'` en dur dans `src/lib/files/search.ts`), le test de recherche des docs
  qui dépasse son délai sur le montage 9p, et m7 pour `docs/authentication-system.md` l. 392-393, qui
  cite encore `messages/en.json` et `messages/es.json`.
- Les specs e2e et les tests unitaires qui visitent ces pages sont retirés avec elles, pas désactivés.
  Quatre specs utilisent `/privacy` comme page publique de référence : elles visent désormais une page
  publique du produit (voir la recherche).
- `/modules/[module]` **n'est pas** de la vitrine : sonde d'activation de s01, réservée aux futurs
  modules par l'ADR 020. Ne pas la retirer.
- Mentions légales : aucun code. Le bureau les publie comme pages du CMS (s04) ; les liens
  `/privacy` et `/terms` des écrans de connexion sont retirés, pas redirigés.
- Le type `PriceRecap` (`src/components/features/checkout-stripe/`) est importé par
  `stripe-utils.ts`, conservé : le déplacer avant de retirer le dossier.
- `EnabledPageSchema` refuse une valeur inconnue : retirer `blog` et `docs` de l'enum sans les retirer
  de chaque `.env` empêche le démarrage et le build.
- **Mode clair seul** : la story écrit une ADR qui remplace l'ADR 012 (une ADR est immuable). Forcer
  le thème clair au niveau de `next-themes` plutôt que retirer le mode sombre : sans migration, la
  colonne `user.theme`, l'enum `theme_type`, le bloc `.dark` et les classes `dark:` restent mais ne
  s'appliquent plus. C'est ce qui évite le « retrait à moitié » que l'ADR 012 a rejeté (classes
  `dark:` actives par-dessus des tokens clairs). Le cookie `theme` et l'en-tête `x-theme` de
  `src/proxy.ts` deviennent sans effet : le plan décide s'ils partent. Mettre à jour la consigne
  « en clair et en sombre » de `rule-mdx-rendering.md`.

---

## Story s46-comptes-herites-minimum — Ne garder que l'essentiel du compte

⚠️ **Story hors du tableau de périmètre du PRD**, pour la même raison que s45. Arbitrage du 7 octobre
2026 : garder le minimum, retirer le reste, en attendant l'espace membre du bloc B. Précisé après la
recherche : il n'existe plus d'écran de profil (retiré en s12a) ; on garde la sécurité seule.
Arbitrage du 7 octobre, après la revue du découpage : l'espace membre garde l'adresse `/dashboard`,
où s12d posera « Mes parcelles ».
**Scindée le 13 octobre 2026**, au plan (environ seize tâches) : cette story garde les retraits et
l'espace membre vide ; la connexion — destination par rôle, connexion limitée à l'association du
domaine, inscription fermée, Google — passe dans **s46b**, qui se joue juste après.

**En tant que** membre du bureau **je veux** un espace de compte réduit à ma sécurité **afin de** ne
pas me perdre dans des écrans de clés d'API, d'organisations ou d'abonnement qui ne servent pas
l'association.

### Complexity

3

### Acceptance criteria

- [ ] `/account` reste accessible à tout utilisateur connecté et ne propose que la sécurité (email, mot de passe, double authentification, sessions) ; les adresses `/account/settings`, `/account/api-keys`, `/account/notifications`, `/account/organizations/…`, `/account/invitations/…`, `/account/billing/…` et `/team/…` répondent 404, et aucun menu n'y renvoie.
- [ ] `/dashboard` devient l'espace membre : il ne montre plus rien du tableau de bord du boilerplate, seulement le nom de l'association et un lien vers la sécurité du compte (`/account`), en attendant « Mes parcelles » (s12d). Sans session, il redirige vers la connexion comme aujourd'hui.
- [ ] Sur le domaine d'une association, le menu de `/admin` propose au SuperAdmin un lien vers le back-office du bureau de cette association (`/bureau`), qui s'ouvre sans nouvelle connexion.
- [ ] Les familles `apikey`, `organization`, `invitation`, `subscription`, `notifications` et `settings` disparaissent de `NEXT_PUBLIC_ENABLED_PAGES` (schéma, `.env.development`, CI). (`settings` ajoutée au découpage : sa seule page, `/account/settings`, répond 404.)
- [ ] Les dates encore affichées par les écrans conservés sont formatées en français : `DEFAULT_LOCALE` de `src/lib/helper/date-helper.ts` vaut `fr`, et un test le vérifie.
- [ ] Aucune règle de `.claude/rules/` (ni sa copie `.cursor/rules/`) ni aucune note de story ne cite comme exemple un écran ou un fichier retirés : notamment `rule-form-front.md`, qui désigne `edit-user-settings.tsx` comme « exemple vivant » (les autres règles qui citent `/account/settings` ou ce fichier sont inventoriées au plan) ; les notes de s16 sont rebranchées sur un écran conservé ; `pnpm check:rules` passe.

### Dependencies

s03, s03b, s43, s45

### Agentic notes

Réf. `ADR 009` (modèle de retrait et voie de retour), `ADR 008` (locale unique).

- **Voie de retour** : comme s45, `git revert` ou récupération depuis `main` / `upstream/main`.
- **Aucune migration** : les tables `apikey`, `two_factor`, `user_settings`, `notifications`,
  `invitation` restent. Le plugin `apiKey` de Better Auth peut rester branché sans écran ; le plan
  tranche s'il faut le retirer, sans toucher au schéma.
- **La destination après connexion ne change pas ici** : elle reste `/dashboard` pour tous jusqu'à
  s46b. Un membre du bureau qui se connecte entre les deux stories arrive sur l'espace membre vide,
  avec le lien vers sa sécurité ; il atteint `/bureau` par l'adresse.
- `src/proxy.ts` et ses tests protègent `/dashboard` et `/account` : à mettre à jour sans affaiblir la
  protection des segments conservés.
- L'invitation de s42 est un lien magique, pas l'invitation d'organisation de Better Auth : retirer
  `/account/invitations` ne la gêne pas. Vérifier qu'aucun autre parcours du bloc B (s42) ne
  cite un écran retiré.
- **Espace membre** : `/dashboard` est conservé comme adresse de l'espace membre, parce que le design
  de s12d (`docs/designs/s12-membres-parcelles.md`, écran 6) y place « Mes parcelles ». Cette story
  vide la page ; s12d la remplit. Ne pas renommer l'adresse ici. Le design system interdit la barre
  latérale et les onglets côté membre (§2, « À éviter ») et fixe le gabarit (`max-w-[1000px]`, une
  colonne, §1.6).
- `updateUserSettingsAction` et `user_settings.twoFactorType` restent : la double authentification
  s'en sert. Ne retirer que l'écran de réglages.
- `/register` et les tests d'inscription de `e2e/auth.spec.ts` restent jusqu'à s46b.

---

## Story s46b-connexion-limitee-association — Ne se connecter que chez son association

⚠️ **Story hors du tableau de périmètre du PRD**, pour la même raison que s45. Scindée de s46 le
13 octobre 2026 (voir son en-tête). Arbitrages du 7 octobre repris de s46 : le membre propriétaire
arrive sur l'espace membre après sa connexion ; quel que soit le mode de connexion, un compte ne se
connecte que sur le domaine de son association.

**En tant que** membre du bureau **je veux** que seuls les membres de mon association puissent se
connecter sur son site, et arriver directement là où je travaille, **afin qu'**aucun inconnu ni
membre d'une autre association ne puisse y ouvrir une session.

### Complexity

4

### Acceptance criteria

- [ ] Après connexion, quel que soit le mode, un membre du bureau ou la Présidence de l'association du domaine appelé arrive sur `/bureau`, le SuperAdmin sur `/admin` — même s'il a aussi un rôle dans l'association —, et un membre propriétaire sur l'espace membre (`/dashboard`).
- [ ] Un compte ne se connecte que sur le domaine d'une association dont il est membre, **quel que soit le mode** : mot de passe, lien magique, double authentification ou Google. Un compte membre de l'association A qui tente de se connecter sur le domaine de l'association B n'obtient aucune session et reçoit le même message qu'un compte inconnu. Seul le SuperAdmin fait exception. Preuves : un test e2e d'accès croisé entre deux associations pour le mot de passe et pour le lien magique (jeton émis sur A, ouvert sur B compris) ; un test unitaire du point de contrôle unique, appelé tel que l'appellent les quatre modes — membre de A refusé sur B, membre de A accepté sur A, SuperAdmin accepté partout, hôte sans association refusé sauf au SuperAdmin. La double authentification et Google n'ont pas de test e2e dédié : le seed n'a aucun compte à double authentification et Google n'a aucun écran en V1.
- [ ] L'inscription libre est fermée : `/register` répond 404, et une création de compte par mot de passe adressée directement au serveur d'authentification est refusée. Un compte ne naît que du provisioning d'une association (s01), de l'ouverture du compte d'une fiche membre (s12d, à venir) ou du seed — prouvé par un test qui tente l'inscription et constate qu'aucun utilisateur n'est créé. Le webhook Stripe ne crée plus de compte : l'achat « invité » (`metadata.source = 'custom_checkout'`), dont l'écran est parti avec s45, ne crée plus d'utilisateur — prouvé par un test unitaire de `onStripeEvent` qui reçoit cet événement et constate qu'aucun utilisateur n'est créé.
- [ ] Un lien magique demandé pour une adresse inconnue ne crée aucun compte (fermeture déjà faite par s03, gardée par un test).
- [ ] La connexion par Google n'est proposée sur aucun écran : sa configuration serveur reste en place pour une V2 (PRD, « Reporté en V2 »), avec `disableSignUp`, et un compte Google inconnu ne crée aucun utilisateur. Apple n'est ni proposé ni configuré en V1 (extension V2, même ligne du PRD) ; GitHub est retiré. Aucune trace d'Apple ni de GitHub ne reste dans les écrans, les actions, le schéma d'environnement ni la CI.

### Dependencies

s03, s03b, s03c, s46

### Agentic notes

Réf. `ADR 003` (tenant par le domaine), `ADR 022` (lien et session sur le domaine de l'association).
La recherche de s46 (`docs/research/s46-comptes-herites-minimum.md`, rédigée avant la scission) couvre
déjà ce périmètre : `/ks-research s46b` la reprend et la vérifie au lieu de repartir de zéro.

- `/dashboard` est aujourd'hui la destination codée en dur de tous les parcours de connexion :
  `src/app/[locale]/(auth)/action.ts` (l. 143, 235, 390, 472, 552, 612), `verify-request/otp/otp.tsx`,
  `verify-request/totp/totp.tsx`. Centraliser la destination dans une seule fonction qui lit le rôle
  dans l'association du domaine appelé ; ne pas recopier la règle six fois. Le contrôle de rôle
  existe déjà (s03b) : le réutiliser.
- **Connexion limitée à son association** — c'est un trou du code livré, pas seulement une règle
  nouvelle : seul le lien magique vérifie l'appartenance (`isMemberOf`,
  `src/lib/better-auth/magic-link-integration.ts`). `loginCredentialAction`
  (`src/app/[locale]/(auth)/action.ts`) ne la vérifie pas, et le hook `session.create.before` de
  `src/lib/better-auth/auth.ts` ne contrôle que le bannissement. Le contrôle doit vivre à **un seul
  endroit** que tous les modes traversent (l'ouverture de la session est le candidat naturel), avec
  la même résolution du tenant par le domaine appelé (ADR 003) et la même règle que le lien magique.
  Le message de refus ne doit pas révéler que le compte existe ailleurs.
- Fermer l'inscription : `disableSignUp` (Better Auth) sur `emailAndPassword` et sur le lien
  magique. Le seed et la création de comptes par le back-office passent par l'API serveur ; vérifier
  qu'ils ne dépendent pas de l'inscription publique. Specs touchées : `e2e/auth.spec.ts` (inscription),
  celles qui épinglent `/dashboard` après connexion (`e2e/magic-link.spec.ts`, voir la recherche), et
  celles qui connectent le compte `admin` global sur un domaine d'association
  (`e2e/association-settings.spec.ts`, `e2e/association-identity.spec.ts`) : sans ligne `member`, il
  ne s'y connecte plus dès cette story, pas seulement à s47 (revue du découpage du 13 octobre).
- **Le point de contrôle unique est testable seul** : la règle (utilisateur, association du domaine
  appelé → session acceptée ou non) vit dans une fonction pure, appelée par le hook d'ouverture de
  session. Le test unitaire du critère 2 porte sur cette fonction et sur l'appel du hook ; le plan
  dit comment le hook reçoit le domaine pour chaque mode (`loginCredentialAction` n'envoie pas les
  `headers` aujourd'hui).
- **Webhook Stripe** : `handleGuestCheckoutSessionCompleted` (`src/lib/stripe/stripe-events.ts`) crée
  un utilisateur par `createUserFromStripeService` pour un achat « invité ». Plus aucun code de
  l'application ne crée de session de paiement (`checkout.sessions.create` absent de `src/`) : seule
  une session créée hors de l'application (tableau de bord Stripe, CLI) déclencherait encore la
  branche. La retirer avec `createUserFromStripeService` (service, façade,
  schéma) et `handleFullCheckoutSessionCompleted`, dont l'appel est déjà commenté (l. 66). Le reste du webhook (abonnements gérés par le plugin, paiement en plusieurs
  fois) ne change pas. Voie de retour : `git revert`, ou `upstream/main` (ADR 009).
- Solde aussi m6 et les commentaires anglais de m7 dans `e2e/auth.spec.ts` (revue de s43).
- **Google en sommeil, Apple en V2** (arbitrage du 13 octobre, à la revue du découpage) : la
  configuration `socialProviders.google` reste, avec `disableSignUp` (Better Auth 1.7.1) ; aucun
  bouton, aucun choix multi-domaine, aucune déclaration de domaine dans la console Google en V1. Apple
  n'a aucune configuration serveur aujourd'hui (seulement l'enum `AuthMethodSchema`, les types
  d'`action.ts`, `register-form` et `ci.yml:76`) : ces traces partent avec `/register`. La V2 est
  décrite dans le PRD (« Reporté en V2 »).
- Le lien magique fixe sa destination avant de savoir qui se connecte : une destination par rôle
  suppose une route de passage après ouverture de la session (voir la recherche).

Risque (complexité 4) : trois changements de l'authentification dans la même story — la fermeture de
l'inscription sur trois canaux, la connexion limitée à l'association du domaine pour quatre modes, et
la destination par rôle résolue après l'ouverture de la session, par une route de passage nouvelle.
Une erreur sur l'un d'eux ouvre une session à qui ne doit pas en avoir, ou enferme un membre dehors.
Les tests d'accès croisé sont ce qui le couvre ; le seed n'a aucun compte à double authentification
(voir la recherche). Google, en sommeil sans écran, n'ajoute pas de quatrième changement.

---

## Story s47-roles-globaux-reduits — Ne garder que les rôles globaux qui servent

⚠️ **Story hors du tableau de périmètre du PRD**, pour la même raison que s45 et s46. Arbitrage du
7 octobre 2026, après la revue du découpage : les rôles **globaux** `admin`, `moderator`, `redactor`
et `public` du boilerplate ne correspondent à aucun rôle d'ASL-CMS. Membre (`member`), Bureau
(`board`) et Présidence (`owner`) sont des rôles **d'association**, portés par la table `member` :
ils ne changent pas. Le SuperAdmin est le rôle global `super_admin`. Il ne reste que deux rôles
globaux : `user` (tout compte ordinaire) et `super_admin`. `public`, qui désigne le visiteur sans
compte, n'a ni droit ni compte : le code traite déjà « aucun rôle » de la même façon.
Elle se joue avant s12b : retirer une valeur d'énumération Postgres avant qu'une base de production
existe ne coûte qu'une migration sur des données de recette.

**En tant que** SuperAdmin **je veux** qu'il n'existe plus de rôle global sans équivalent dans
l'association **afin que** aucun droit de la plateforme ne dépende d'un rôle que le modèle d'ASL-CMS ne connaît
pas, et que seul le SuperAdmin entre dans `/admin`.

### Complexity

3

### Acceptance criteria

- [ ] Seul le SuperAdmin accède à `/admin` et à ses actions serveur ; un compte de rôle global `user` reçoit un refus, côté interface et côté serveur — prouvé par un test pour chaque action serveur de `/admin`.
- [ ] Le formulaire de gestion des utilisateurs de `/admin` ne propose plus que les rôles globaux `user` et `super_admin`, et le serveur refuse toute autre valeur, y compris `admin`, `moderator`, `redactor` et `public` — prouvé par un test unitaire sur la validation. Les rôles d'association (`member`, `board`, `owner`) sont inchangés.
- [ ] Une migration appliquée à une base qui contient des comptes de rôle `admin`, `moderator`, `redactor` ou `public` aboutit sans erreur, ces comptes passent à `user` et gardent leurs lignes `member` — vérifié dans la CI sur le Postgres éphémère : base du seed de `main`, migrations de la branche appliquées, contrôle des deux points.
- [ ] Le seed ne crée plus aucun compte de ces rôles ; les specs e2e et les tests unitaires qui s'en servaient sont réécrits sur un rôle conservé ou retirés, pas désactivés.
- [ ] Aucune règle de `.claude/rules/` (ni sa copie `.cursor/rules/`) ne cite plus ces rôles — notamment `rule-roles-and-organization-roles.md`, `rule-casl-authorization.md` et `rule-seed-usersroles-and-organization.md` — et `pnpm check:rules` passe.

### Dependencies

s03b, s46b

### Agentic notes

Réf. `ADR 009` (modèle de retrait).

- **Deux niveaux de rôles, à ne pas confondre** : le rôle global (`user.role`, `RoleConst`) est
  celui que cette story réduit ; le rôle d'association (`member.role`, `UserOrganizationRoleConst`)
  est celui de Membre, Bureau et Présidence, et n'est pas touché.
- **Homonymie à ne pas casser** : `UserOrganizationRoleConst.ADMIN` vaut `board`, c'est le **Bureau**
  de l'association (s03b). Il n'est pas concerné. Seul `RoleConst.ADMIN` (`admin`, global) part.
- **Migration** : Postgres ne sait pas retirer une valeur d'une énumération. Il faut convertir les
  comptes, créer le nouveau type, y basculer la colonne `user.role`, puis supprimer l'ancien. Ordre
  imposé par AGENTS.md, pour que le journal et le snapshot restent cohérents : (1) une migration
  `drizzle-kit generate --custom` pour la **seule conversion des données** ; (2) la modification de
  `roleEnum` dans `src/db/models/auth-model.ts` ; (3) `pnpm db:generate`, qui produit le changement
  de type — comme s03b l'a fait pour `organization_role`. Jamais de SQL écrit à la main dans
  `drizzle/migrations/`. La migration est le second commit de la story, pour pouvoir la défaire
  seule. La CI e2e monte la base par `db:push` et n'exécute aucune migration : le contrôle du
  critère de migration est un test dédié, sur le précédent de s12c.
- **Voie de retour** : `git revert` du code, et une nouvelle migration qui rajoute les valeurs. Les
  comptes convertis ne retrouvent pas leur ancien rôle — il n'en existe aucun en production.
- **Piège Better Auth** : le plugin `admin()` (`src/lib/better-auth/auth.ts`) reconnaît par défaut le
  rôle `admin` comme administrateur. Lui déclarer `super_admin`, sinon le SuperAdmin perd les
  opérations du plugin (bannir, changer un rôle) au moment où `admin` disparaît.
- Une cinquantaine d'occurrences de `RoleConst.ADMIN` : la plupart sont la paire
  `[RoleConst.ADMIN, RoleConst.SUPER_ADMIN]` des actions de `/admin`, et `withAuthAdmin` s'appuie sur
  la hiérarchie `roleHierarchy`. `isAdmin` de `auth-provider.tsx` est à revoir.
- `public` part aussi : `authorization-service.ts` le traite comme le cas « aucun rôle » (droits de
  visiteur), `isPublic` de `auth-provider.tsx` est à retirer. Le défaut de la colonne `user.role`
  est déjà `user`.
- **Propriétés du diff, à vérifier en review** : aucune occurrence restante de `RoleConst.ADMIN`,
  `MODERATOR`, `REDACTOR` ni `PUBLIC` dans le code d'autorisation, et `roleHierarchy` réduit à
  `user` et `super_admin`.
- **Pourquoi après s46b** : les deux stories touchent `src/lib/better-auth/auth.ts`, la destination
  après connexion et l'exception réservée au SuperAdmin (s46b, connexion limitée à l'association).
  s47 n'a de sens qu'une fois cette exception posée ; ne pas les réordonner sans le vérifier.
- Des tests vérifient aujourd'hui qu'un `admin` global est **refusé** sur les réglages d'une
  association (`e2e/association-settings.spec.ts`) : ils se réécrivent sur `user`, ils ne
  disparaissent pas.

---

## Story s48-connexion-a-la-place — Agir à la place d'un compte, en garde-fou

⚠️ **Story hors du tableau de périmètre du PRD**, ajoutée hors revue le 28 octobre 2026, après
s14. Arbitrage de l'utilisatrice : **le SuperAdmin peut tout faire**, c'est le garde-fou de la
plateforme quand une association se bloque (Président(e) partie sans transmettre la présidence,
bureau vide, membre incapable de se connecter). s14 (ADR 039) a retiré la modification de rôle de
l'écran SuperAdmin ; plutôt que de rouvrir des portes latérales dans chaque règle, le SuperAdmin se
connecte **à la place** d'un compte et agit par les écrans normaux, avec ses règles et sa trace.

**En tant que** SuperAdmin Zourite Studio **je veux** me connecter à la place de n'importe quel
compte d'une association, sans connaître son mot de passe **afin de** réaliser en son nom une action
qu'il ne peut pas ou plus faire lui-même (passer la présidence, nommer le bureau, corriger sa fiche).

### Complexity

3

### Acceptance criteria

- [ ] Depuis l'écran SuperAdmin des membres d'une association, un SuperAdmin choisit un compte et ouvre une session à sa place, sur le domaine de cette association, sans mot de passe ni lien magique ; il voit et fait exactement ce que ce compte voit et fait.
- [ ] Une bannière permanente, sur toutes les pages, dit à la place de qui le SuperAdmin agit et permet d'en sortir ; la sortie rend la session SuperAdmin d'origine.
- [ ] Seul le rôle global `super_admin` peut ouvrir une telle session, côté interface et côté serveur ; un compte `user`, quel que soit son rôle d'association, reçoit un refus — prouvé par un test, y compris par un appel direct à la route HTTP du plugin.
- [ ] On ne peut pas se connecter à la place d'un autre SuperAdmin, ni enchaîner deux sessions à la place.
- [ ] Chaque ouverture et chaque sortie sont tracées : SuperAdmin, compte visé, association, horodatage ; la table est scopée par `organization_id`, sous RLS forcée, avec un test d'accès croisé entre deux tenants.
- [ ] Une écriture faite pendant la session est **attribuée au SuperAdmin** dans les traces existantes (au minimum `member_role_event` de s14 et `incident_report_event` de s10) : l'auteur est le SuperAdmin, et la trace dit pour le compte de qui il a agi.
- [ ] La session à la place expire d'elle-même (durée paramétrée, pas en dur) et ne permet pas de changer le mot de passe, l'adresse email ni la double authentification du compte visé.
- [ ] La table de trace entre dans l'inventaire des tables scopées (`docs/architecture.md`, `src/db/rls-inventory.test.ts`) : s38, jouée plus tard, l'exporte ou la déclare au registre des exclusions avec son motif.

### Dependencies

s03, s03c, s12d, s14, s46b, s47

### Agentic notes

Réf. arbitrage du 28 octobre 2026 (« le SuperAdmin peut tout faire, il ne doit pas avoir de
limitation : c'est justement un garde-fou »), `PRD` (Target users : SuperAdmin, support et
débogage), ADR 034 (connexion limitée à l'association du domaine), ADR 035 (deux rôles globaux),
ADR 039 (un seul chemin de changement de rôle, tracé).

- **La brique existe, en sommeil** : le plugin `admin()` de Better Auth est monté
  (`src/lib/better-auth/auth.ts`, `adminRoles: ['super_admin']`) et sait ouvrir une session à la
  place d'un compte (route `impersonate-user` / `stop-impersonating`) ; la colonne
  `session.impersonated_by` existe déjà (`src/db/models/auth-model.ts`). Rien ne l'utilise, aucun
  test ne la couvre : `/ks-research` vérifie le comportement réel de la version installée (durée,
  cookie de la session d'origine, ce que rend `getSession`).
- **Interaction avec le contrôle d'ouverture de session** (`associationSessionGuard`, ADR 034, rejoué
  par `getAuthUser`, ADR 038) : la session ouverte est celle du compte visé, elle doit passer le
  contrôle du domaine de son association. Ouvrir la session à la place sur l'hôte de la plateforme
  serait refusé : le point d'entrée doit vivre sur le domaine de l'association.
- **Le piège est l'attribution** : sans travail, toute écriture part sous l'identité du compte visé
  (`customSession` relit le compte de la session) et la trace de s14 dirait « la Président(e) a
  transmis la présidence », ce qui est faux. Le service qui écrit une trace lit
  `impersonatedBy` et enregistre le SuperAdmin comme auteur.
- **Ne pas confondre avec s41** (simulation de rôle) : s41 consulte le site avec les droits **d'un
  rôle** pour déboguer, sans personne derrière ; s48 agit **en tant qu'une personne précise**. Si
  s48 couvre le besoin de support, s41 pourra être revue (fusion ou retrait) à sa recherche.
  → Fusion retenue le 14/12/2026 (ADR 090) : s41 complète s48 (rôle tracé, droits exacts, attribution
  soldée).
- **Règle transverse posée par cet arbitrage** : aucune règle métier ne limite le SuperAdmin acteur.
  Les stories suivantes vérifient, en design et en revue, qu'il garde un chemin pour agir.
- **Ordre** : toutes les dépendances sont livrées ou en cours (s14) ; elle peut se jouer dès la
  fusion de s14.
- **Écart au design, arrêté au plan (D5)** : l'alerte d'expiration de la connexion prestataire (planches
  4c, 4d) ne cite **pas** le nom du compte visé — aucune donnée personnelle dans une URL. Elle dit « La
  session à la place d'un compte s'est terminée. Reconnectez-vous pour continuer. »

---

## Story s49-correctif-proxy-nginx — Servir le site derrière nginx sans erreur

⚠️ **Story hors du tableau de périmètre du PRD**, ajoutée hors revue le 4 novembre 2026, pendant la
recette de s12b sur le VPS. s12b est livrée (PR #44, revue passée) et son premier critère — le domaine
d'une association répond en HTTPS et sert son site — est faux en conditions réelles : la page
d'accueil répond 500 derrière nginx. Aucun contrôle automatique n'a pu l'attraper : l'e2e lance
Next sans `-H` et sans proxy, et le contrôle de fin de déploiement parle à l'application sans
`X-Forwarded-Proto` et accepte tout statut inférieur à 500. Seule la recette contre le serveur
déployé pouvait le révéler, et c'est ce qui s'est passé. Ce correctif porte donc sa propre branche
et sa propre PR ; la recherche, le plan et la revue de s12b restent intacts.

**En tant que** prestataire (SuperAdmin) **je veux** que le site d'une association s'ouvre sur son
domaine, derrière nginx, tel que le déploiement de s12b l'installe **afin que** la recette de s12b
puisse se terminer et que la mise en production repose sur une configuration éprouvée.

### Complexity

2

### Acceptance criteria

- [ ] Sur le serveur déployé, la page d'accueil du domaine d'une association, demandée en HTTPS, répond
      200 et sert le site de cette association — ni une erreur serveur, ni une redirection de
      l'accueil vers lui-même — vérifié par le test de fumée de s12b rejoué sur deux domaines
      d'associations distinctes ; un domaine inconnu répond toujours 404.
- [ ] Le contrôle qui clôt un déploiement et un retour arrière échoue quand l'application répond comme
      elle le faisait avant ce correctif (erreur serveur, ou accueil redirigé vers lui-même) — prouvé
      par un test, pas par un essai sur le serveur.
- [ ] L'application n'écoute toujours que sur la machine elle-même : le port 3100 n'est pas joignable de
      l'extérieur, et nginx l'atteint — vérifié par la procédure d'exploitation (`ss`), et par le test
      qui garde déjà cette propriété.
- [ ] Le contrat entre le service systemd, nginx et Next est gardé par un test automatisé : il échoue si
      l'adresse sous laquelle Next se désigne et celle de ses réécritures internes redeviennent
      incohérentes.
- [ ] Une décision écrite (nouvel ADR, l'ADR 036 est immuable) dit pourquoi le service est lancé ainsi,
      avec les options écartées ; la procédure d'exploitation (`docs/exploitation/README.md`) est
      à jour, y compris les commandes qu'elle fait taper.
- [ ] `ops:bootstrap` aboutit sur le serveur de recette (Node 22.22.2) sans préchargement ni option
      passée à la main, et la purge quotidienne de s08b (`asl-cms-purge`) aboutit sous le même Node
      — ou, si la cause relève de la version de Node, la version minimale est écrite dans la
      procédure (section 2.3) et contrôlée à la préparation du serveur.

### Dependencies

s12b

### Agentic notes

Réf. recherche `docs/research/s49-correctif-proxy-nginx.md` (cause établie dans le code de Next 16.3.0
et confirmée sur le VPS le 4 novembre 2026), ADR 008 (locale unique sans préfixe : c'est la
réécriture `/` → `/fr` qui est en cause), ADR 031 (redirections `/fr` → `/`), ADR 036
(déploiement).

- **Ne pas toucher à la protection de l'ADR 036** : nginx écrase `Host`, `X-Forwarded-Host`,
  `X-Forwarded-Proto`, `X-Forwarded-For`, et l'application n'est pas joignable sans passer par lui.
  Le correctif ne doit relâcher aucune de ces garanties pour contourner l'erreur.
- **Le piège est la résolution de `localhost`** : sur le VPS elle donne `::1` avant `127.0.0.1`.
  Lancer Next avec `-H localhost` seul le ferait écouter en IPv6 et nginx (qui vise `127.0.0.1`)
  n'y arriverait plus ; `deploy.sh`, `rollback.sh` et l'orchestrateur visent aussi `127.0.0.1:3100`.
- **Le contrôle de fin de déploiement est aveugle à ce défaut** : il accepte tout statut inférieur à
  500 (`scripts/ops/deploy-release.ts`) et l'accueil répondait 308, pas 500, sans l'en-tête.
- **Ordre** : le serveur de recette reste en 500 tant que cette story n'est pas déployée ; la
  recette de s12b (association B, critères 5 et 6, tâche 10) reprend après.

---

## Story s50-navigation-liens-libres — Ajouter au menu un lien vers une adresse quelconque

⚠️ **Story hors du tableau de périmètre du PRD**, ajoutée le 5 novembre 2026 à la demande de
l'utilisatrice, pendant la recette de s12b. Elle **élargit s04b**, dont les notes interdisaient
d'élargir le périmètre du menu : une entrée de menu ne vise aujourd'hui qu'une **page** créée dans
« Pages » (`menu_item.page_id` est la seule cible). Les routes fixes du site — `/contact`,
`/actualites`, `/analyses-eau`, `/le-bureau`, `/signaler` — ne sont donc adressables par aucune
entrée de menu : un visiteur ne les trouve que s'il en connaît l'adresse. Le défaut a été vu en
cherchant la page de contact d'une association de recette. **Une seule profondeur de menu** reste la
règle de s04b : cette story ne crée pas de sous-menus.

**En tant que** membre du bureau **je veux** ajouter au menu une entrée composée d'un libellé et d'une
adresse, interne ou externe, **afin que** le visiteur atteigne le formulaire de contact, les actualités
ou un site partenaire depuis le menu, sans que j'aie à fabriquer une page pour cela.

### Complexity

2

### Acceptance criteria

- [ ] Le bureau ajoute une entrée « libellé + adresse » : l'adresse est un **chemin interne** (commence
      par `/`, par exemple `/contact`) ou une **adresse externe** en `https://`. Elle s'ordonne, se
      retire et se masque comme une entrée pointant vers une page (s04b, critères 1 et 6).
- [ ] Le menu rendu au visiteur affiche cette entrée à sa place ; l'entrée externe porte
      `rel="noopener noreferrer"`.
- [ ] Une adresse refusée n'enregistre rien et affiche l'erreur sur le champ : schéma autre que
      `https` (`javascript:`, `data:`, `http:`…), adresse relative au protocole (`//hôte`), libellé vide.
      Vérifié par test, y compris sur la validation côté serveur.
- [ ] Les entrées pointant vers une page, déjà enregistrées, restent inchangées par la migration et
      continuent de s'afficher ; une entrée ne vise **jamais à la fois** une page et une adresse libre
      (contrainte en base, pas seulement dans le formulaire).
- [ ] L'entrée est scopée au tenant : deux associations servent deux menus distincts — vérifié par un
      test d'accès croisé entre deux tenants (RLS déjà forcée sur `menu_item`).
- [ ] Ajouter, modifier ou retirer une entrée libre met le menu à jour **sans délai de
      revalidation** (même invalidation que s04b).
- [ ] Un membre non-bureau ne peut ni ajouter ni modifier une entrée.

### Dependencies

s04b

### Agentic notes

Réf. recette de s12b (5 novembre 2026) ; `docs/stories.md` s04b (périmètre, piège du cache du menu).
Le modèle actuel est `src/db/models/menu-item-model.ts` : `page_id`, `rank`, `visible`.

- **Migration** : étendre `menu_item` (libellé et adresse, `page_id` devenant facultatif, contrainte
  « une page **ou** une adresse »). Générée par `pnpm db:generate`, jamais écrite à la main
  (AGENTS.md, « Database Migration Safety »).
- **Sécurité des adresses** : liste blanche (chemin interne ou `https://`), jamais une liste noire de
  schémas dangereux. La même validation vaut à l'écriture et au rendu : une adresse déjà en base ne
  doit jamais produire un `href` dangereux.
- **Piège cache** : le menu est rendu sur toutes les pages publiques et caché (`'use cache'` +
  `cacheTag`) ; l'invalidation par `updateTag` de s04b couvre aussi les entrées libres, à vérifier.
- **Piège s34** : un module désactivé « n'a plus de page et aucune navigation n'y renvoie » (s34).
  Un lien libre vers `/actualites` ou `/analyses-eau` reste affiché même si le module est désactivé :
  à trancher au plan (avertir le bureau, ou masquer les liens vers les routes d'un module désactivé).
- **À ne pas faire ici** : valider qu'un chemin interne désigne une route existante (le bureau peut
  viser une page future), ouvrir un nouvel onglet pour les liens externes (public âgé : un lien
  s'ouvre où le visiteur s'attend à rester), ou toucher au pied de page.
- **Design** : l'écran de composition du menu existe (s04b) ; ajouter l'entrée libre est une variante
  de son formulaire, composée des composants du design system, sans en inventer.

---

## Story s51-polices-hebergees — Servir les polices avec le site, sans dépendre de Google

⚠️ **Story hors du tableau de périmètre du PRD**, ajoutée le 5 novembre 2026 après deux échecs de build
le même jour. `next build` récupère trois polices sur Internet au moment de compiler
(`next/font/google` dans `src/app/[locale]/base-layout.tsx` : Public Sans, Source Serif 4 et JetBrains
Mono). Quand ce téléchargement échoue, le build s'arrête sur `Module not found: Can't resolve
'@vercel/turbopack-next/internal/font/google/font'` / `next/font/google queries have exactly one
entry` : un déploiement sur le VPS a échoué une fois (la version en service restait intacte), et le
job e2e de la CI a échoué trois fois de suite sur la PR #54, **bloquant la CI de toute PR** tant que
Google ne répond pas. Une dépendance externe au build n'a pas de raison d'exister pour trois fichiers
qu'on peut livrer avec le site.

**En tant que** prestataire (SuperAdmin) **je veux** que le site se construise sans accès à Google
**afin que** ni un déploiement ni la CI n'échouent sur le téléchargement d'une police.

### Complexity

1

### Acceptance criteria

- [ ] Le dépôt ne contient plus aucun import de `next/font/google` ; les trois familles (Public Sans,
      Source Serif 4, JetBrains Mono) sont chargées depuis des fichiers du dépôt (`next/font/local`),
      aux mêmes graisses que celles servies aujourd'hui — vérifié par un test qui échoue si
      `next/font/google` réapparaît.
- [ ] Le build de production aboutit **sans aucun accès réseau vers `fonts.googleapis.com` et
      `fonts.gstatic.com`** — vérifié en CI (e2e), sans dépendre de la disponibilité de Google.
- [ ] Aucune page servie ne charge une ressource depuis un domaine Google Fonts : le HTML rendu et ses
      feuilles de style ne contiennent aucune de ces adresses — vérifié en e2e sur une page publique
      et une page du back-office.
- [ ] Le rendu typographique est inchangé : mêmes familles et mêmes variables CSS
      (`--font-public-sans`, …), donc aucune modification du design system.
- [ ] Les fichiers de polices sont livrés avec leur licence (SIL Open Font License) dans le dépôt.

### Dependencies

s12b

### Agentic notes

Réf. `docs/exploitation/recette-s12b.md` (constat du 5 novembre 2026), ADR 012/033 (mode clair seul),
`docs/design-system.md` (les trois familles y sont déjà nommées).

- **Piège** : `src/app/[locale]/base-layout.test.tsx` mocke `next/font/google` ; le test doit suivre le
  nouvel import (`next/font/local`).
- **Taille** : ne livrer que les sous-ensembles et les graisses réellement utilisés (latin ;
  400/500/600/700 pour Public Sans), au format `woff2`, pour ne pas alourdir le dépôt ni la page.
- **À ne pas faire ici** : changer de police, ajouter une graisse, ou toucher au design system.
- **Effet sur la CI** : tant que cette story n'est pas livrée, un job e2e rouge sur
  `Module not found … font/google` est un faux négatif lié à Google, pas à la PR.

---

## Story s52-budget-envoi-adaptateur — Tenir le quota d'envoi de tous les emails

⚠️ **Story issue de la ligne « Envoi échelonné » du PRD**, scindée de s26 le 11 novembre 2026 : le PRD réclame déjà un budget quotidien décompté par tout email sortant. Le quota Brevo est
**par compte et par jour, tous envois confondus** : étaler une campagne (s26) ne borne rien si les
invitations, les relances et le reste s'y ajoutent. Cette story tient ce budget **dans l'adaptateur
d'envoi** que tous les emails traversent, et reporte au lendemain ce qui le dépasserait.

**En tant que** prestataire (SuperAdmin) et membre du bureau **je veux** que le total des emails d'une
association ne dépasse jamais le quota du jour, et que ce qui ne part pas aujourd'hui parte demain
**afin de** ne pas générer de surcoût ni perdre un envoi.

### Complexity

4 — risque : un compteur atomique en base, un changement de signature de l'adaptateur qui touche tous les appelants, du contenu personnel stocké puis purgé pour les envois reportés, et le rejeu par le planificateur de s26. Un oubli de décompte laisse dépasser le plafond sans erreur.

### Acceptance criteria

- [ ] Chaque association dispose d'un **budget quotidien d'envoi** (300 par défaut, paramètre de tenant, sans redéploiement), décompté dans l'adaptateur d'envoi par **tout** email sortant qui le traverse — pas seulement les campagnes. Vérifié avec un émetteur de test distinct des campagnes, sur l'adaptateur et non sur une énumération d'émetteurs.
- [ ] Le décompte est **atomique et transverse** : deux envois simultanés ne peuvent pas, ensemble, dépasser le budget ; le compteur vit en base, pas en mémoire (un redémarrage ne le remet pas à zéro).
- [ ] **Les emails de connexion ne sont jamais reportés ni refusés pour cause de budget** : lien de connexion et autres emails de sécurité partent toujours, même budget épuisé. Ils sont décomptés ; une **réserve** (valeur de tenant, 100 par défaut) est mise de côté pour eux, de sorte que les envois reportables ne peuvent pas consommer plus que `budget − réserve`.
- [ ] Un envoi reportable qui dépasserait le budget du jour n'est ni refusé ni perdu : il est **reporté au lendemain** et le bureau voit qu'il est en attente (nature, date de report).
- [ ] Un envoi reporté part effectivement le jour suivant, sans action humaine, et une seule fois — même si le planificateur est déclenché deux fois ou redémarré entre-temps.
- [ ] Les campagnes de s26 passent par ce budget : une campagne dont une part dépasserait le reliquat du jour est reportée, pas écartée ; le plafond de 100 de s26 reste valable comme plafond propre aux campagnes.
- [ ] Un email dont le contenu est conservé pour être rejoué (envoi reporté) n'expose jamais ce contenu dans un journal, ni à une autre association ; il est purgé une fois parti.
- [ ] Les emails de plateforme sans association (SuperAdmin, système) ne consomment le budget d'aucune association.
- [ ] Les budgets sont isolés par tenant : un test d'accès croisé prouve qu'une association ne lit ni ne consomme le budget d'une autre.
- [ ] La limite du jour se calcule sur le jour de `Europe/Paris`, et un test fixe la frontière de changement de jour (23h59 / 00h00 heure de Paris).

### Dependencies

s26

### Agentic notes

Réf. ADR 005 (« le quota est une propriété du transport »), ADR 006, `docs/research/s26-envoi-echelonne.md`
(pièges 1, 2, 3, 7 et 8).

**Avant le plan :** vérifier chez Brevo à quel instant le quota quotidien se remet à zéro, et consigner la réponse ici ; elle fixe la frontière de jour que le test du critère sur `Europe/Paris` doit reproduire.

**Vérification Brevo (14 novembre 2026) :** non confirmée sur la source officielle. Une source secondaire
indique que la limite quotidienne de l'offre gratuite se remet à zéro à **minuit UTC** ; la page d'aide
de Brevo (« limites de l'offre gratuite ») répond 403 et n'a pas pu être relue. Arbitrage de
l'utilisatrice (ADR 053) : le jour du budget reste celui de `Europe/Paris` (critère 10), avec une
**marge** — rien de reportable n'est rejoué avant **02:00 heure de Paris**, ce qui couvre une remise à zéro
à minuit UTC en hiver comme en été. À reconfirmer auprès du support Brevo.

**Écran :** la vue des envois en attente, visible du bureau, passe par `/ks-design s52` ; l'écran qui la porte est à désigner à ce moment-là, sans inventer de composant hors du design system.

**Piège n°1 — l'adaptateur ne connaît pas l'association.** `sendEmailService` n'a pas d'`organizationId` ;
un paramètre optionnel laisse passer des envois non comptés en silence, le mode d'échec que cette story
veut empêcher. À trancher en `/ks-plan` : paramètre obligatoire, avec une valeur explicite « plateforme »
pour les emails sans association, plutôt qu'un oubli silencieux.

**Piège n°2 — le report d'un email unitaire suppose de conserver le message.** Destinataire, objet,
texte, HTML : des données personnelles en base. Les stocker dans `scheduled_job.payload` ou dans une
table dédiée est à trancher en `/ks-plan` ; dans les deux cas, purge après envoi et jamais dans un
journal.

**Décision du 11 novembre 2026 (utilisatrice) :** garder une réserve pour les emails de connexion. Les
envois de campagne sont déjà plafonnés à 100/jour par s26 ; la réserve s'applique en plus aux envois
reportables que cette story intercepte.

**Réutilise le planificateur de s26** (`scheduled_job`) pour rejouer les envois reportés ; ne crée pas
de second planificateur. Table du compteur : `daily_send_budget` (nom prévu par `docs/architecture.md`)
ou généralisation de `rate_limit_event` — le compteur du limiteur n'est pas conditionnel, un budget
exige un incrément **refusé au plafond dans la même instruction**. À trancher en `/ks-plan`.

**Preuve sur l'adaptateur.** s29 (relances) et s42 (lancement) sont livrées après cette story et ne
peuvent pas servir de preuve ; chacune porte de son côté un critère affirmant qu'elle passe bien par
l'adaptateur.

⚠️ Comme s26 : si plusieurs associations partagent un même compte Brevo, le quota est partagé et le
budget doit être arbitré entre tenants — hors périmètre tant qu'il y a un client et une clé.

---

**Cinq stories ajoutées le 15 novembre 2026**, après les réponses de La Fourche aux trois documents de
questions (`docs/Admin-MEL/questions-factures-la-fourche.md`, `questions-import-membres-la-fourche.md`,
`demande-fichier-releves-eau-la-fourche.md`). Elles portent ce que ces réponses ajoutent au périmètre : un
seul accès pour plusieurs terrains, plusieurs adresses connectables, deux types d'adresse, la mise à jour
annuelle des coordonnées, la coupure d'accès du vendeur. **Inscrites au PRD le 15 novembre 2026**, à la
revue du découpage : chacune a sa ligne datée dans le tableau « Replicated (core loop) ». Leur prise en
charge contractuelle (catalogue ou devis complémentaire) reste à confirmer avec le client ; elle ne change
pas l'ordre du découpage.

---

## Story s53-un-acces-plusieurs-terrains — Retrouver tous ses terrains avec un seul accès

**En tant que** propriétaire de plusieurs terrains **je veux** me connecter une seule fois et retrouver tous mes
terrains, leurs factures et leurs relevés **afin de** ne pas gérer autant d'accès que de compteurs.

### Complexity

4

### Acceptance criteria

- [ ] Une même adresse email peut figurer sur plusieurs fiches d'une association : ces fiches désignent alors **une seule personne**, qui a un seul compte de connexion relié à chacune d'elles.
- [ ] Après connexion, ce propriétaire arrive sur « Mes terrains », qui liste ses terrains (fiche, parcelle, compteur), sans changer de compte. Les factures et la consommation de chaque terrain s'y ajoutent avec s19 et s18, qui portent ce critère.
- [ ] Quand le bureau saisit sur une fiche une adresse déjà portée par une autre fiche de l'association (un deuxième terrain acheté plus tard, une fiche créée à la main), le site nomme le détenteur du compte existant et demande de confirmer qu'il s'agit de la même personne : confirmé, la fiche est reliée à ce compte ; refusé, rien n'est enregistré. Aucun compte n'est fusionné.
- [ ] Un membre ne voit que les fiches reliées à son compte : accès croisé testé en forgeant l'identifiant d'une fiche d'un autre membre, de la même association comme d'une autre.
- [ ] L'import de s13 ne rejette plus une ligne parce que son adresse est portée par une autre fiche : une fixture anonymisée versionnée, qui reproduit le cas du fichier réel (25 lignes, 10 adresses partagées), crée une fiche par client Pennylane, reliées au même compte ; chaque regroupement par adresse partagée est signalé au rapport, pour que le bureau puisse déceler une faute de frappe.
- [ ] Retirer l'adresse d'une fiche ne ferme pas l'accès aux autres fiches du même compte : l'accès se ferme quand plus aucune fiche ne porte l'adresse.
- [ ] Une campagne n'envoie qu'**un seul message par adresse**, même quand plusieurs fiches la portent (dédoublonnage au calcul de la cible de s25, que les relances et le lancement réutilisent).
- [ ] Le bureau voit, dans la liste des membres, le nombre de terrains que porte chaque compte.

### Dependencies

s12, s12d, s13, s16, s25

### Agentic notes

Réf. réponses de La Fourche : import 8 (« plusieurs terrains détenus par la même personne »), 10 (« 1 cotisation
= 1 droit de vote […] un accès unique, avec soit toutes les factures au même endroit, soit des sous-espaces
(1 par parcelle). À trancher pour faire au plus simple »).

**Arbitrage de la prestataire sur délégation de La Fourche** : **toutes les factures au même endroit**, plutôt
que des sous-espaces. C'est le plus simple et il suffit à la lecture. À valider avec la présidente.

Risque (complexité 4) : le lien fiche ↔ compte devient **plusieurs-à-un**. Il cassait trois hypothèses
livrées : l'index unique `(organization_id, user_id)` de l'ADR 037, l'index unique de l'adresse par
association de s12, et le rejet « email déjà utilisé » de l'import (s13). Toute lecture de « ma fiche » au
singulier (espace membre de s12d, coordonnées de s16, signalements de s22, questions de s23, documents de
s31 et s32) devient « mes fiches » : `/ks-research` en dresse l'inventaire avant de concevoir, sans quoi un
appelant oublié n'affiche que la première fiche. Un nouvel ADR remplace l'ADR 037 (les ADR sont immuables).

**Modèle retenu pour la recherche** : une fiche par client Pennylane, donc par terrain. L'identifiant
Pennylane reste sur la fiche (ADR 048) et la facture reste rattachée à la fiche facturée (s19). L'option
rejetée — une fiche par personne, qui porterait N terrains — déplacerait l'identifiant Pennylane sur la
parcelle, casserait s13 et contredirait « la facture suit la personne facturée ». La relation à introduire
est une table de liaison fiche ↔ compte : l'ADR 037 l'écartait tant que la relation était 1-1, ce qui
n'est plus vrai. s54 en a besoin aussi, d'où l'ordre s53 puis s54.

Une même adresse sur deux fiches est ici **une même personne** : c'est la réponse de La Fourche, mais une
faute de frappe dans le fichier rattacherait la fiche d'un inconnu à un compte et lui ouvrirait ses factures
et ses documents. D'où le signalement au rapport, qui est un critère, pas un confort. Ne jamais fusionner
d'office des fiches d'adresses différentes.

**Règle de l'adresse partagée** (tranchée à la revue du découpage du 15 novembre 2026, commune à s53 et s54) :
une adresse portée par plusieurs fiches désigne toujours **une seule personne**, donc un seul compte. Le
bureau est seul à pouvoir relier une fiche à un compte existant, par la confirmation explicite du critère 3.
Le membre, lui, ne peut pas ajouter une adresse déjà portée par une fiche non reliée à son compte (s54).
« Une seule personne » désigne la personne qui détient le compte, pas forcément le propriétaire : depuis s54,
l'adresse a un rôle propre à chaque fiche (décision du 16 novembre 2026). Le proche qui possède lui-même un
terrain est titulaire du sien et supplémentaire sur celui de son parent, avec un seul compte. Le vote se
désigne par terrain (s58), et la copie de s40 ne couvre que les fiches où l'adresse est titulaire.
C'est le chemin des nouveaux membres « rajoutés manuellement au fil de l'eau » (s56).

À trancher en `/ks-design` : un membre qui corrige ses coordonnées (s16) corrige-t-il une fiche ou toutes ses
fiches ? Les coordonnées d'une personne sont les mêmes d'un terrain à l'autre.

Le droit de vote est porté par le terrain (s33) ; cette story ne compte aucune voix.

Déclarer les colonnes et tables ajoutées à l'inventaire de s12c (sauvegarde) et à l'export de s38.
Multi-tenant : table sous RLS forcée et test d'accès croisé entre deux associations.

---

## Story s54-adresses-email-multiples — Plusieurs adresses par membre, chacune pouvant se connecter

**En tant que** membre du bureau **je veux** qu'un membre puisse avoir plusieurs adresses email, dont chacune
permet de se connecter **afin que** les enfants d'un propriétaire âgé gèrent son espace avec leur propre adresse.

### Complexity

4

### Acceptance criteria

- [ ] Une fiche porte une ou plusieurs adresses email ; chaque adresse active permet de se connecter et ouvre le même espace membre.
- [ ] **Toutes les adresses actives se connectent** (décision de l'association du 16 novembre 2026) : l'adresse titulaire — celle déjà reliée à un compte avant cette story ou, pour une fiche nouvelle, la première saisie ou importée — et les adresses **supplémentaires** ouvrent le même espace, avec les mêmes droits dans l'espace membre, sans paramètre qui coupe les secondes. Ce qui distingue l'adresse titulaire : les règles de gestion des critères 8 et 9, la copie en ligne des données et la voix du terrain par défaut, qui la suivent — portées par s40 et s58, livrées après, et testées de leur côté. Vérifié sur une fiche à deux adresses.
- [ ] Les campagnes (s25, s26) et les emails déjà émis par le site vers un membre partent à **toutes** les adresses actives de la fiche : aucune distinction entre adresse principale et secondaires pour les envois. Les relances (s29) et les invitations (s42), livrées après, portent ce critère de leur côté.
- [ ] Depuis son espace, une personne connectée ajoute des adresses à la fiche (elles sont supplémentaires) et **ne modifie que sa propre adresse**, qu'elle soit titulaire ou supplémentaire : elle ne modifie jamais l'adresse d'une autre personne de la fiche (décision du 16 novembre 2026). Elle ne retire pas non plus sa propre adresse de la fiche : elle le demande au bureau. Tant qu'une adresse qu'elle a ajoutée n'est pas confirmée, la personne qui l'a ajoutée peut l'annuler ou la corriger ; une adresse non confirmée expire après un délai paramétré du tenant (valeur de seed : 7 jours). Le bureau ajoute, modifie et supprime toutes les adresses de n'importe quel membre. Test d'autorisation sur l'appel serveur direct : une adresse supplémentaire qui tente de modifier l'adresse titulaire, et l'inverse, est refusée.
- [ ] Une adresse est **active d'office** quand elle vient du fichier (import de s13, puis de s56) ou qu'elle est saisie par le bureau, comme avant cette story. Une adresse ajoutée **ou modifiée** par le membre n'est active qu'après confirmation par un lien envoyé à cette adresse : une faute de frappe n'ouvre pas l'espace à un inconnu. Pendant la confirmation d'une adresse modifiée, titulaire ou supplémentaire, l'ancienne reste active. Une adresse non active ne reçoit rien et ne permet pas de se connecter.
- [ ] **Non-régression** : toutes les adresses présentes à la livraison sont actives et titulaires de leur fiche. Un membre qui se connectait avant cette story se connecte encore, et reçoit toujours les campagnes — vérifié sur une fiche et un compte créés avant la migration.
- [ ] Le membre ne peut pas ajouter une adresse déjà portée par une fiche de l'association qui n'est pas reliée à son compte : refus avec un message explicite l'invitant à s'adresser au bureau. Seul le bureau relie une fiche à un compte existant, par la confirmation de s53. Aucun compte n'est fusionné.
- [ ] **Rôle propre à chaque fiche** (décision du 16 novembre 2026) : une adresse portée par plusieurs fiches a un rôle sur chacune, titulaire ou supplémentaire, indépendamment des autres. Le propriétaire de plusieurs terrains est titulaire sur chacun ; le proche qui possède lui-même un terrain est titulaire du sien et supplémentaire sur celui de son parent. Quand le bureau ajoute une adresse déjà portée par une autre fiche, il choisit son rôle sur la fiche visée ; l'import (s13, s56) applique la règle de la cellule (première adresse titulaire à la création). Testé sur une adresse titulaire d'une fiche et supplémentaire sur une autre : elle ouvre les deux espaces, le titre de l'une ne change rien à l'autre.
- [ ] **Succession de l'adresse titulaire** : une fiche qui porte au moins une adresse active a exactement une adresse titulaire. Modifier ou remplacer l'adresse titulaire — par le bureau, par l'import annuel (s56) ou par la personne titulaire elle-même une fois la nouvelle adresse confirmée — transfère le titre à la nouvelle adresse ; jusqu'à la confirmation, l'ancienne reste titulaire. Le bureau ne supprime l'adresse titulaire qu'en désignant, dans la même opération, celle qui la remplace : une nouvelle adresse qu'il saisit, ou une adresse active de la fiche qu'il choisit. Sans remplaçante, le site refuse la suppression, sauf s'il s'agit de la dernière adresse active de la fiche : la fiche repasse alors « courrier uniquement », comme le permet s12d (non-régression testée). Une fiche sans adresse active qui en reçoit une — saisie par le bureau, ou ajoutée par le membre et confirmée — en fait son adresse titulaire, donc votante par défaut (s58). Le bureau peut aussi désigner une autre adresse active de la fiche comme titulaire en gardant les deux : l'ancienne devient supplémentaire. Aucune adresse n'est promue d'office par le site, sauf par l'import annuel quand l'adresse titulaire disparaît du fichier (s56). À la création d'une fiche, dans une cellule d'import à plusieurs adresses, la première est titulaire ; pour une fiche existante, l'ordre des adresses dans la cellule ne déplace pas le titre. Chaque cas est testé.
- [ ] Retirer une adresse d'une fiche ferme l'accès de cette adresse **à cette fiche**, à la requête suivante (ADR 038), sans toucher aux autres adresses ni à l'historique ; si la même adresse est portée par d'autres fiches, son accès à celles-ci reste ouvert (s53).
- [ ] L'import de s13 reprend **toutes** les adresses d'une cellule qui en contient plusieurs ; la remarque « adresse ignorée » disparaît du rapport. L'import annuel (s56) porte le même critère.
- [ ] Les adresses d'une fiche s'affichent dans la fiche du bureau, avec leur origine (fichier Pennylane ou saisie sur le site).

### Dependencies

s03, s12d, s16, s25, s26, s53

### Agentic notes

Réf. réponses de La Fourche : import 7 (« envoyer les mails à tout le monde » ; connexion avec chaque email),
9 (« tout le monde reçoit toutes les communications » ; le membre modifie son adresse, le bureau modifie et
supprime tout le monde ; « idéalement chaque adresse devrait pouvoir se connecter »), 11.

Risque (complexité 4) : trois décisions livrées sont remises en cause. L'adresse unique d'une fiche (s12) ; la
règle **ADR 040**, qui réserve la modification de l'adresse au bureau seul, alors que chaque personne connectée ajoute
désormais des adresses et modifie la sienne ; le lien 1-1 de l'ADR 037, déjà élargi par s53. Deux nouveaux ADR, pas de
modification des anciens. La table de liaison fiche ↔ compte de s53 sert ici dans l'autre sens (une fiche,
plusieurs comptes) : concevoir les deux ensemble en `/ks-research`.

Cette story **étend le calcul de la cible** des campagnes (point de passage unique de s25, étendu par s27) :
une fiche vaut N destinataires, et le budget d'envoi de s52 compte des adresses, pas des fiches. Avec 413
fiches, le nombre d'envois d'une campagne augmente d'autant : revoir la durée d'étalement affichée par s26.
L'invitation de lancement (s42) part à chaque adresse.

La confirmation par lien est un critère de sécurité, pas un confort : une adresse ajoutée par le membre et non
confirmée ne reçoit rien et ne permet pas de se connecter. Ne pas la remplacer par une validation de format.
Les adresses venues du fichier ou saisies par le bureau en sont dispensées : l'association les tient du
propriétaire lui-même, et les soumettre au lien couperait les ~300 comptes existants (non-régression).

**Réserve RGPD** (PRD, _Constraints_, ajoutée le 15 novembre 2026) : un proche connecté avec sa propre
adresse accède aux factures, à la consommation et aux documents nominatifs du propriétaire. L'association a
décidé le 16 novembre 2026 que **tout le monde doit pouvoir se connecter** : le paramètre qui coupait la
connexion des adresses supplémentaires en attendant l'avis est abandonné. L'avis reste demandé ; s'il
restreint l'accès d'un tiers, ce sera une nouvelle story.

**Envois aux adresses supplémentaires** : La Fourche demande que
« tout le monde reçoive toutes les communications », et l'association tient ces adresses du propriétaire
(fichier, bureau) ou de son espace (confirmation par lien). La question est aussi posée au conseil RGPD dans le même avis, relances d'impayés et mise à disposition de facture
comprises. Si l'avis les inclut, ce sera une nouvelle story.

La succession de l'adresse titulaire n'est pas un détail : sans elle, un propriétaire qui change d'adresse
(cas nominal de s56) deviendrait « supplémentaire » et perdrait ce qui revient à la titulaire, dont le vote par défaut (s58). Ne jamais
promouvoir d'office l'adresse d'un proche. Seule
exception, décidée le 16 novembre 2026 : l'import annuel, quand l'adresse titulaire disparaît du fichier, en
désigne une autre et notifie le bureau, qui vérifie le choix avec les personnes concernées (s56). Le bureau
retire l'adresse titulaire pour la remplacer, jamais pour la laisser vacante (décision du 16 novembre 2026) :
une fiche qui a une adresse active a donc toujours son adresse titulaire, et l'état « sans adresse
titulaire » n'existe pas.

Le critère « membre sans email » de s12 (« joignable par courrier uniquement ») reste vrai : une fiche sans
aucune adresse. Déclarer les colonnes à l'inventaire de s12c et à l'export de s38.

---

## Story s55-adresses-typees-entreprise — Distinguer l'adresse du terrain et celle du domicile, et nommer l'entreprise

**En tant que** membre du bureau **je veux** distinguer l'adresse du terrain de vacances et le domicile du
propriétaire, et nommer l'entreprise qui y est domiciliée **afin que** le courrier de l'association arrive
chez le bon destinataire.

### Complexity

2

### Acceptance criteria

- [ ] Une fiche porte deux adresses de types distincts, toutes deux facultatives : « terrain » (le terrain de vacances, à Vias) et « domicile » (la domiciliation du propriétaire le reste de l'année).
- [ ] L'adresse de domicile est l'adresse postale de la fiche : là où le site affiche ou fournit une adresse postale aujourd'hui (fiche du bureau, coordonnées de s16), c'est elle. Le courrier de s28, livré après, l'utilise (critère porté par s28).
- [ ] Une fiche sans adresse email et sans adresse de domicile est signalée comme incomplète dans la liste des membres (même règle que s12, déplacée sur le domicile).
- [ ] Une fiche peut porter un libellé « nom de l'entreprise » (domiciliation d'une entreprise établie sur le terrain : restaurant, supérette) : il s'imprime dans le bloc adresse du courrier et s'affiche dans la fiche ; il ne change rien d'autre (rôle, facture, droit de vote).
- [ ] Le bureau saisit les deux adresses et le libellé depuis la fiche ; le membre corrige son adresse de domicile depuis son espace (s16).
- [ ] L'import de s13 renseigne les deux types depuis les colonnes du fichier ; l'import annuel (s56) porte le même critère.

### Dependencies

s12, s13, s16

### Agentic notes

Réf. réponses de La Fourche : import 4 (17 entreprises : membres comme les autres, « rajoutons un libellé "nom
entreprise" dans l'adresse »), 5 (deux typologies d'adresse, le domicile servant au courrier quand il n'y a pas
d'email).

**Trois questions à instruire en `/ks-research`, sur le fichier réel** (`docs/inputs/`, hors git) :
(1) l'adresse de livraison différente (16 lignes) est-elle celle du terrain ? (2) l'adresse du terrain
peut-elle se déduire de l'association et de la parcelle, auquel cas elle n'est pas stockée ? (3) comment
reconnaître une entreprise dans le fichier, qui n'a peut-être pas de colonne explicite ?

L'adresse postale livrée par s12 devient l'adresse de domicile, par migration de données, sans perte.
Ne pas inventer de règle de reconnaissance des entreprises sans l'avoir vérifiée sur le fichier.

Déclarer les colonnes à l'inventaire de s12c et à l'export de s38.

---

## Story s56-import-annuel-coordonnees — Mettre à jour les coordonnées depuis le fichier de l'année

**En tant que** présidente **je veux** déposer chaque année le fichier clients de Pennylane **afin que** les
coordonnées des membres soient à jour sans ressaisie ni passage par le prestataire.

### Complexity

3

### Acceptance criteria

- [ ] La présidente dépose le fichier annuel depuis le back-office de son association, sans passer par le SuperAdmin ; l'action est déclarée au registre, avec Président(e) par défaut.
- [ ] Les fiches existantes sont rapprochées par l'identifiant client Pennylane (ADR 048) ; leurs adresses postales, leur téléphone et leurs adresses email sont mis à jour, **sauf une valeur modifiée sur le site après le dernier import**, qui est conservée et signalée au rapport (défaut à confirmer avec La Fourche, voir les notes).
- [ ] Quand le fichier remplace l'adresse titulaire d'une fiche (s54), la nouvelle adresse devient titulaire (la première dans l'ordre de la cellule si le fichier en apporte plusieurs) et l'ancienne n'est plus active : le propriétaire qui a changé d'adresse se connecte avec la nouvelle. Le rapport signale le remplacement.
- [ ] Quand l'adresse titulaire d'une fiche est absente du fichier et qu'aucune adresse nouvelle ne la remplace, elle n'est plus active, et le site désigne arbitrairement une autre adresse de la fiche comme titulaire, parmi celles qui restent actives après l'import (présentes dans le fichier, ou ajoutées sur le site). Le bureau est notifié de chaque désignation (fiche, ancienne et nouvelle adresse titulaire) au rapport et dans les notifications du back-office, sans email, pour vérifier le choix avec les personnes concernées et le corriger au besoin (s54). Sans autre adresse active, la fiche reste sans adresse, gérée par courrier (s12).
- [ ] Une adresse venue d'un fichier précédent, non titulaire, absente du nouveau fichier n'est plus active (défaut à confirmer avec La Fourche).
- [ ] Comme l'import initial : toutes les adresses email d'une cellule qui en contient plusieurs sont reprises (s54), et les adresses de terrain et de domicile sont renseignées depuis leurs colonnes (s55).
- [ ] Une ligne dont l'identifiant est inconnu n'est **pas** créée : elle est listée au rapport comme « membre à créer à la main ».
- [ ] L'import ne change jamais la propriété d'une parcelle : les ventes se saisissent par le bureau (s12).
- [ ] Une adresse email ajoutée sur le site (s54) n'est pas supprimée par un fichier qui ne la contient pas.
- [ ] Les lignes invalides sont rejetées une à une et listées au rapport éphémère (ADR 047) sans bloquer les autres ; réimporter le même fichier ne change rien.

### Dependencies

s13, s20, s53, s54, s55

### Agentic notes

Réf. réponse de La Fourche : import 6 (« la présidente pourra importer le fichier chaque année pour mettre à
jour les coordonnées des membres. Les nouveaux membres sont rajoutés manuellement au fil de l'eau en suivant
les achats et les ventes »).

Réutilise le lecteur et le mappage de s13 (ADR 047, ADR 048) et ajoute la voie « mise à jour » : s13 ne fait que
créer, une ligne déjà présente y est ignorée. Un nouveau membre créé à la main n'a pas d'identifiant Pennylane :
le bureau le renseigne sur la fiche (s20), faute de quoi la mise à jour annuelle ne le retrouve pas.

**Question ouverte à trancher avec La Fourche** : quand le fichier et une correction faite par le membre sur le
site (s16) divergent, qui l'emporte ? Défaut retenu dans le critère 2, à confirmer : le fichier ne remplace pas une valeur modifiée sur le site
après le dernier import, et le rapport la signale.

À évaluer en `/ks-research` de s20 : l'API Pennylane expose les clients. Si elle fournit les mêmes champs, cette
story devient une synchronisation sans fichier, ce qui n'est pas son périmètre mais peut le simplifier.

Depuis s55 ([ADR 058](decisions/058-adresses-domicile-et-terrain-colonnes-typees.md)) : la règle d'import
des deux adresses vit dans le mappage de s13 — l'`Adresse` est le domicile, sauf quand l'`Adresse de
Livraison` est renseignée (la livraison est alors le domicile, l'`Adresse` le terrain) ; `Type de Client =
Entreprise` donne le nom de l'entreprise. Le code postal et la commune du terrain par défaut sont des
**paramètres d'association** (`member.default_land_postal_code`, `member.default_land_city`), appliqués
aux fiches **créées** sans terrain : à décider ici s'ils s'appliquent aussi à une mise à jour.

---

## Story s57-acces-ancien-proprietaire — Couper l'accès du vendeur six mois après la vente

**En tant que** membre du bureau **je veux** que le vendeur d'un terrain garde son accès six mois puis le perde,
son espace restant consultable par le bureau **afin que** le vendeur récupère ses documents sans que l'accès
reste ouvert indéfiniment.

### Complexity

3

### Acceptance criteria

- [ ] Quand un membre n'est plus propriétaire d'aucun terrain (toutes ses périodes de propriété sont closes, s12), l'accès de **toutes** les adresses et de tous les comptes reliés à ses fiches (s53, s54 — celle d'un proche comprise) reste ouvert pendant un délai paramétré du tenant, dont la valeur de seed est six mois à partir de la fin de la dernière période.
- [ ] Passé le délai, l'accès est fermé sans rien supprimer : fiche, historique, factures, relevés et documents sont conservés, et le bureau consulte l'espace devenu inactif de ce membre depuis la fiche membre du back-office, qui donne accès à ses factures, relevés et documents comme pour un membre actif. Passé le délai, aucune adresse reliée ne se connecte plus **à ces fiches** ; ses fiches restantes ailleurs ne sont pas touchées (critère 5).
- [ ] Le contrôle se fait à chaque lecture de session (ADR 038), sans tâche planifiée : testé avec une horloge doublée un jour avant et un jour après l'échéance.
- [ ] Un propriétaire qui vend un terrain mais en garde un autre conserve son accès : le délai ne s'applique qu'à qui n'a plus aucun terrain.
- [ ] Une adresse supplémentaire sur la fiche du vendeur (un proche) perd l'accès à cette fiche avec lui, au même délai ; l'accès aux fiches où elle est titulaire, ou dont le propriétaire n'a pas vendu, n'est pas touché.
- [ ] Pendant le délai, le vendeur voit les factures et les documents d'avant la vente (s19, s32) et pas ceux d'après ; une facture impayée reste visible, le site n'agit pas sur la dette.
- [ ] Un membre qui redevient propriétaire (rachat) retrouve son accès sans intervention.
- [ ] Le bureau voit sur la fiche la date de fin d'accès prévue.

### Dependencies

s12, s12d, s19, s32, s53, s54

### Agentic notes

Réf. réponses de La Fourche : factures 12 et 13 (« le notaire gère au prorata », « le notaire gère les dettes »,
« on laisse l'accès au vendeur pendant 6 mois […] puis on coupe l'accès, mais on garde l'espace membre inactif
consultable pour le bureau »).

Cette story lève le « bloquant conformité » de s12 pour la partie fonctionnelle : la règle est fournie. Le délai
part de la **fin de la propriété** (date de la vente saisie par le bureau), pas de « la cotisation soldée »
comme l'écrivait `V5 §5.1`. Le conseil RGPD reste à consulter sur la durée de conservation : le délai est un
paramètre de tenant, jamais une constante, et **aucune purge** n'est codée ici.

Réutilise `canOpenSessionOn` de l'ADR 038, à étendre d'une condition « propriétaire, ou dans le délai après sa
dernière propriété ». Fermer l'accès ne retire jamais un rôle autre que `member` (règle de s12d : un membre du
bureau qui vend son terrain garde le bureau).

Le notaire gère le prorata et les dettes : aucune logique de prorata ni de solde dans le site.

---

## Story s58-adresse-votante — Désigner, pour chaque terrain, l'adresse qui détient le droit de vote

**En tant que** membre du bureau **je veux** désigner, pour chaque terrain, l'adresse email qui détient son droit
de vote **afin qu'**un terrain porte une seule voix, même quand plusieurs adresses ouvrent son espace.

### Complexity

2

### Acceptance criteria

- [ ] Chaque fiche qui porte au moins une adresse active a **exactement une adresse votante**, choisie parmi ses adresses actives. Par défaut, c'est l'adresse titulaire (s54) : à la livraison, toutes les fiches existantes ont leur adresse titulaire pour adresse votante (non-régression testée).
- [ ] Le bureau désigne une autre adresse active de la fiche comme adresse votante, depuis la fiche membre du back-office ; l'action est déclarée au registre (s03b). Le choix se fait **par fiche** : un propriétaire de trois terrains peut avoir trois adresses votantes différentes.
- [ ] Le membre voit, dans « Mes terrains » (s53), l'adresse votante de chacun de ses terrains, mais ne peut pas la changer : l'appel serveur direct est refusé (test d'autorisation explicite, pas seulement le bouton absent).
- [ ] Pendant la période de vote (s33), l'accès à l'espace de vote n'est proposé qu'à une adresse votante d'au moins une fiche ; une adresse qui ne vote pour aucun terrain ne le voit pas. Le site affiche à l'adresse votante le nombre de terrains pour lesquels elle vote.
- [ ] Tant que le bureau n'a pas désigné d'autre adresse, la voix **suit l'adresse titulaire** : quand le titre passe à une autre adresse — remplacement (s54, s56) ou changement de titulaire qui garde l'ancienne comme supplémentaire (s54) —, la voix passe avec lui. Une adresse votante désignée par le bureau garde la voix quand la titulaire change. Désigner l'adresse titulaire comme votante, ou voir l'adresse désignée devenir titulaire, ramène au défaut : la voix suit de nouveau la titulaire. Si l'adresse votante désignée est retirée ou n'est plus active, la voix revient à l'adresse titulaire. Quand la personne de l'adresse votante désignée corrige elle-même son adresse (s54), la désignation suit la nouvelle adresse une fois celle-ci confirmée ; quand c'est le bureau qui la modifie, la désignation suit la nouvelle adresse aussitôt. Quand l'import annuel désactive l'adresse votante désignée (s56), la voix revient à la titulaire et le bureau en est notifié comme au critère suivant. Chaque cas est testé.
- [ ] Quand l'import annuel désigne d'office une nouvelle adresse titulaire (s56) et que la voix la suit, la notification au bureau le dit : elle nomme la nouvelle adresse votante du terrain.
- [ ] Une fiche sans adresse (courrier uniquement, s12) n'a pas d'adresse votante ; le bureau la voit marquée « vote hors site » dans la fiche.
- [ ] Module de vote désactivé (s33) : ni l'adresse votante ni aucune mention du vote n'apparaissent, côté membre comme côté bureau.
- [ ] Un membre du bureau d'une association ne peut ni lire ni désigner l'adresse votante d'une fiche d'une autre association (accès croisé testé).

### Dependencies

s03b, s33, s53, s54, s56

### Agentic notes

Décision de l'association du 16 novembre 2026 : une cotisation = un droit de vote, donc un droit par terrain
(note « Multi-vote » de s33). Plusieurs adresses ouvrent le même espace (s54) ; sans cette story, chacune
pourrait accéder au vote du même terrain. Le défaut est l'adresse titulaire, seul le bureau change.

Le site ne compte toujours aucune voix (cimetière de s33) : il désigne qui accède à l'espace de vote, et
affiche le nombre de terrains concernés. Transmettre ce nombre à ASL Community dépend de leur réponse sur le
multi-vote (réserve de s33) : ne pas le coder avant.

Ce n'est **pas une procuration** (cimetière de s33) : l'adresse votante est l'adresse officielle qui porte la
voix du terrain, désignée par le bureau, et le site ne gère ni mandat ni délégation entre membres. Le cas d'un
votant qui n'est pas le propriétaire est posé à ASL Community avec la validation statutaire (réserves).

Déclarer la nouvelle donnée à l'inventaire de s12c et à l'export de s38 ; si une table est créée, elle porte
`organization_id` et une RLS forcée. Le test de complétude de s39 doit continuer de passer.

---

## Story s59-refus-droit-retire — Dire au Bureau qu'un droit lui est retiré, et à qui le demander

**En tant que** membre du bureau à qui un droit a été retiré **je veux** lire, en arrivant sur la page
concernée, que ce droit n'est pas ouvert à mon rôle et que la présidence peut me le rendre **afin de**
savoir à qui m'adresser, au lieu de lire que la page est réservée au bureau dont je fais partie.

### Complexity

2

### Acceptance criteria

- [ ] Sur toute page du back-office gardée par une action du registre (s03b, s37a), un membre du Bureau à qui cette action est retirée voit un refus qui dit que le droit n'est pas ouvert à son rôle et qu'il peut s'adresser à la présidence de l'association. Il ne lit plus « réservée au bureau » ni « adressez-vous à un membre du bureau ».
- [ ] Le refus de rôle rendu par le layout du back-office reste inchangé : une personne qui n'est pas du Bureau garde le refus actuel (`BureauAccessDenied` par défaut, ou `MemberSpaceAccessDenied` pour un simple membre), testé.
- [ ] Le refus garde la barre latérale du back-office et propose un retour vers une page accessible au rôle ; l'écran des droits par rôle (s37b) garde son texte dédié.
- [ ] Les textes vivent dans `messages/fr.json` ; aucun texte propre à une page n'est dupliqué : un seul texte de refus « droit retiré » sert à toutes les pages gardées par une action.
- [ ] Vérifié de bout en bout (e2e) : la présidente retire au Bureau un droit depuis `/bureau/droits`, et le compte Bureau, à l'adresse directe de la page concernée, lit le nouveau refus.

### Dependencies

s37a, s37b

### Agentic notes

Relevé à la revue de s37b (4 décembre 2026, mineur 1 de `docs/reviews/s37b-ecran-droits-par-role.md`) et
déjà noté comme « design system gap » au design de s37b. À livrer **avant la mise en production** : c'est
s37b qui rend le cas atteignable depuis l'écran ; avant, il fallait écrire une surcharge en base.

Aujourd'hui, une cinquantaine de pages sous `src/app/[locale]/(bureau)/` rendent `<BureauAccessDenied />`
sans namespace quand l'action est refusée (ex. `bureau/actualites/page.tsx`), donc le texte de
`BureauIdentityPage.denied`, écrit pour le refus de **rôle** du layout. Séparer les deux cas : le refus de
rôle garde ce texte ; le refus d'**action** prend le texte « droit retiré ». Le libellé exact se tranche au
design, dans le design system existant (aucun composant nouveau) ; le texte de s37b
(`BureauPermissionsPage.denied`) en est le modèle.

Pas de règle métier ni de donnée nouvelle : seul le texte affiché change. Ne pas toucher à la décision
d'autorisation (`canPerformAction`, gardes des pages) ; les tests d'autorisation existants restent verts
sans modification.

---

# Récapitulatif — ordre et dépendances

| Id   | Story                            | Cx  | Dépend de                                                                                                                                                                  | Bloc |
| ---- | -------------------------------- | --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| s01  | provisionner-association         | 4   | —                                                                                                                                                                          | A    |
| s01b | logo-association                 | 3   | s01                                                                                                                                                                        | A    |
| s02  | parametres-association           | 3   | s01, s01b                                                                                                                                                                  | A    |
| s03  | connexion-lien-magique           | 3   | s01, s01b, s02                                                                                                                                                             | A    |
| s03b | roles-registre-actions           | 3   | s01, s01b, s02                                                                                                                                                             | A    |
| s03c | session-multi-domaine            | 3   | s03                                                                                                                                                                        | A    |
| s04  | pages-cms                        | 4   | s01, s02, s03b                                                                                                                                                             | A    |
| s04b | navigation-publique              | 2   | s04                                                                                                                                                                        | A    |
| s05  | actualites                       | 2   | s04                                                                                                                                                                        | A    |
| s06  | presentation-bureau              | 2   | s04                                                                                                                                                                        | A    |
| s07  | bandeau-alerte                   | 1   | s01, s03b                                                                                                                                                                  | A    |
| s08  | formulaire-contact               | 2   | s02, s04                                                                                                                                                                   | A    |
| s08b | limitation-debit-formulaires     | 1   | s08                                                                                                                                                                        | A    |
| s09  | analyses-eau                     | 2   | s04                                                                                                                                                                        | A    |
| s10  | signalements-publics             | 3   | s02, s04, s08b                                                                                                                                                             | A    |
| s11  | seo                              | 2   | s02, s04, s05, s09                                                                                                                                                         | A    |
| s12  | membres-parcelles                | 4   | s01, s03, s03b                                                                                                                                                             | B    |
| s12a | retrait-supabase                 | 2   | s01b                                                                                                                                                                       | B    |
| s12b | mise-en-ligne                    | 3   | s01, s01b, s03, s03c, s08b, s12a, s44, s45, s46, s46b, s47                                                                                                                 | B    |
| s12c | sauvegarde                       | 3   | s01b, s04, s05, s06, s09, s12b                                                                                                                                             | B    |
| s12d | comptes-membres                  | 3   | s03, s03c, s12, s46, s46b                                                                                                                                                  | B    |
| s13  | import-initial-membres           | 3   | s12, s12d, s12c                                                                                                                                                            | B    |
| s14  | attribuer-roles                  | 2   | s03b, s12, s12d                                                                                                                                                            | B    |
| s16  | coordonnees-membre               | 1   | s12, s12d                                                                                                                                                                  | B    |
| s17  | import-releves-eau               | 3   | s02, s12, s13                                                                                                                                                              | B    |
| s18  | historique-consommation          | 2   | s17, s53                                                                                                                                                                   | B    |
| s19  | factures-liste                   | 3   | s02, s12, s12d, s53                                                                                                                                                        | B    |
| s20  | factures-pennylane               | 3   | s02, s19                                                                                                                                                                   | B    |
| s21  | redirection-paiement             | 2   | s02, s19, s20                                                                                                                                                              | B    |
| s22  | signalement-membre               | 2   | s10, s12, s12d                                                                                                                                                             | B    |
| s23  | questions-bureau                 | 2   | s02, s10, s12, s12d                                                                                                                                                        | B    |
| s24  | notes-internes-membre            | 2   | s12                                                                                                                                                                        | B    |
| s25  | campagnes-email                  | 3   | s02, s03, s12                                                                                                                                                              | C    |
| s26  | envoi-echelonne                  | 4   | s02, s12b, s25                                                                                                                                                             | C    |
| s27  | groupes-destinataires            | 3   | s19, s25, s54                                                                                                                                                              | C    |
| s27b | nature-envois                    | 2   | s25, s27                                                                                                                                                                   | C    |
| s28  | publipostage-pdf                 | 3   | s12, s25, s55                                                                                                                                                              | C    |
| s29  | relances-impayes                 | 4   | s02, s19, s25, s26, s27, s27b, s28, s52, s53, s54                                                                                                                          | C    |
| s30  | stats-campagnes                  | 2   | s25, s26                                                                                                                                                                   | C    |
| s31  | documents-partages               | 2   | s01b, s03, s03b, s12, s12d                                                                                                                                                 | D    |
| s32  | documents-nominatifs             | 4   | s12, s12d, s31, s53                                                                                                                                                        | D    |
| s33  | vote-asl-community               | 3   | s02, s12, s31, s53                                                                                                                                                         | E    |
| s34  | module-voirie                    | 2   | s01, s04, s04b                                                                                                                                                             | F    |
| s35a | annonces-socle-membre            | 3   | s10, s12, s12d                                                                                                                                                             | F    |
| s35b | annonces-moderation              | 2   | s35a                                                                                                                                                                       | F    |
| s36  | modeles-documents                | 3   | s27, s28, s32                                                                                                                                                              | F    |
| s37a | droits-par-role-sans-ecran       | 4   | s03b                                                                                                                                                                       | F    |
| s37b | ecran-droits-par-role            | 3   | s37a                                                                                                                                                                       | F    |
| s38  | export-donnees                   | 4   | s01b, s02, s04, s04b, s05, s06, s07, s08, s09, s10, s12, s14, s17, s19, s23, s24, s25, s26, s27, s27b, s29, s30, s31, s32, s36, s37a, s37b, s42a, s42b, s52, s53, s54, s55 | F    |
| s39  | completude-export                | 2   | s38                                                                                                                                                                        | F    |
| s40  | export-membre                    | 2   | s12, s12d, s22, s23, s24, s38, s39, s53, s54                                                                                                                               | F    |
| s41  | simulation-role                  | 2   | s01, s03b, s24, s37a, s37b, s38, s39, s48                                                                                                                                  | F    |
| s42a | invitation-individuelle          | 4   | s02, s03, s03c, s12, s12d, s52, s53, s54                                                                                                                                   | F    |
| s42b | lancement-invitations            | 4   | s02, s13, s25, s26, s27, s27b, s28, s42a, s52, s53, s54                                                                                                                    | F    |
| s43  | locale-unique                    | 2   | s11                                                                                                                                                                        | A    |
| s44  | page-accueil                     | 3   | s02, s04, s04b, s05, s07, s11                                                                                                                                              | A    |
| s45  | retrait-pages-publiques-heritees | 3   | s43, s44                                                                                                                                                                   | A    |
| s46  | comptes-herites-minimum          | 3   | s03, s03b, s43, s45                                                                                                                                                        | B    |
| s46b | connexion-limitee-association    | 4   | s03, s03b, s03c, s46                                                                                                                                                       | B    |
| s47  | roles-globaux-reduits            | 3   | s03b, s46b                                                                                                                                                                 | B    |
| s48  | connexion-a-la-place             | 3   | s03, s03c, s12d, s14, s46b, s47                                                                                                                                            | B    |
| s49  | correctif-proxy-nginx            | 2   | s12b                                                                                                                                                                       | B    |
| s50  | navigation-liens-libres          | 2   | s04b                                                                                                                                                                       | A    |
| s51  | polices-hebergees                | 1   | s12b                                                                                                                                                                       | B    |
| s52  | budget-envoi-adaptateur          | 4   | s26                                                                                                                                                                        | C    |
| s53  | un-acces-plusieurs-terrains      | 4   | s12, s12d, s13, s16, s25                                                                                                                                                   | B    |
| s54  | adresses-email-multiples         | 4   | s03, s12d, s16, s25, s26, s53                                                                                                                                              | B    |
| s55  | adresses-typees-entreprise       | 2   | s12, s13, s16                                                                                                                                                              | B    |
| s56  | import-annuel-coordonnees        | 3   | s13, s20, s53, s54, s55                                                                                                                                                    | B    |
| s57  | acces-ancien-proprietaire        | 3   | s12, s12d, s19, s32, s53, s54                                                                                                                                              | B    |
| s58  | adresse-votante                  | 2   | s03b, s33, s53, s54, s56                                                                                                                                                   | E    |
| s59  | refus-droit-retire               | 2   | s37a, s37b                                                                                                                                                                 | F    |

**72 stories, aucune à 5.** Répartition : cinq à 1, vingt-six à 2, vingt-sept à 3, quatorze à 4 (s35 scindée en s35a et s35b le 4 décembre 2026, s59 ajoutée le 4 décembre 2026, s37 scindée en s37a et s37b le 3 décembre 2026, s42 scindée en s42a et s42b le 24 novembre 2026, s58 ajoutée le 16 novembre 2026, s53 à s57 ajoutées le 15 novembre 2026, s15 fondue dans s42 le 23 octobre 2026, s48 ajoutée le 28 octobre 2026, s49 ajoutée le 4 novembre 2026, s50 et s51 ajoutées le 5 novembre 2026, s52 scindée de s26 le 11 novembre 2026).
**s53 à s57**, ajoutées après les réponses de La Fourche, ont chacune leur ligne au PRD depuis la revue du découpage du 15 novembre 2026 ; s58 relève de la ligne « Vote » des modules activables. **Treize stories sont hors du tableau de périmètre du PRD**, chacune justifiée dans son en-tête :
s39, garde-fou de non-régression de l'export, qui ne livre aucune valeur observable par un
utilisateur de l'association ; s12a, le retrait de Supabase, qui solde la contrainte du PRD sur le
remplacement des briques du boilerplate ; s12b, la mise en ligne, qu'exige le critère de succès
« mise en production effective sur le VPS » ; s12c, la sauvegarde, que s13 attend avant
d'importer les données réelles ; s43, l'application de l'ADR 008 (locale unique), ajoutée au plan
de s11 ; s45 et s46, le retrait des pages héritées du boilerplate (blog, docs, vitrine, comptes),
décidé le 6 octobre 2026 et placé avant s12b avec s44, la page d'accueil choisie par le bureau ;
s46b, la connexion limitée à l'association du domaine, scindée de s46 le 13 octobre ;
s47, le retrait des rôles globaux du boilerplate sans équivalent dans l'association, décidé à la
revue du découpage du 7 octobre ; s48, la connexion du SuperAdmin à la place d'un compte, garde-fou
décidé le 28 octobre après s14; s49, le correctif de la
mise en ligne (s12b) derrière nginx, découvert à la recette du 4 novembre ; s50, les liens libres du
menu, demandés le 5 novembre après la recette de s12b ; s51, les polices servies avec le site, après deux
échecs de build dus au téléchargement chez Google. s52, scindée de s26 le 11 novembre, n'en fait pas partie : elle porte la part « budget quotidien » de la ligne « Envoi échelonné » du PRD.

L'application du design system au boilerplate — longtemps portée par une story `s00` — **a été sortie
du découpage** (arbitrage du 9 septembre 2026). Ce n'était pas une tranche de produit mais une
préparation du socle, et la tenir dans le pipeline coûtait plus qu'elle ne rapportait : quatre
passages de revue consécutifs y ont buté. Elle est conduite hors killer-saas ; l'inventaire mesuré du
travail vit dans `docs/adaptation-socle-design-system.md`, et la contrainte qu'elle imposait aux
stories d'écran reste, en règle transverse « Socle habillé ».
Sa surface est énumérée dans le tableau mesuré de `docs/adaptation-socle-design-system.md`, et elle est préalable à toute story porteuse d'écran
(voir « Règles transverses »).
Les treize stories à 4 — s01 (isolation multi-tenant), s04 (back-office éditorial : modèle en
blocs typés et réordonnancement accessible), s12 (modèle membre↔parcelle
daté), s26
(planificateur, étalement des campagnes et suivi par destinataire), s29 (planification et idempotence des
relances), s32 (cloisonnement physique des documents nominatifs), s37a (autorisation transverse, configurable par association),
s38 (moteur d'export et son archive), s42a et s42b (invitation individuelle puis lancement de masse, absorbent s15), s46b (inscription fermée, connexion limitée à l'association du
domaine, destination par rôle), s52 (budget atomique en base, adaptateur d'envoi, report des envois), s53 (lien fiche ↔ compte rendu plusieurs-à-un), s54 (plusieurs adresses connectables, confirmation, retrait ciblé) — portent chacune leur risque
explicité dans leurs notes agentiques, à trancher en `/ks-architect` ou `/ks-design` avant
`/ks-plan`.

Quatre écarts avec les scores du PRD, tous documentés dans la story concernée plutôt que lissés :
s04 à 4 contre 3, que le modèle en blocs typés de l'ADR 007 porte au-dessus du chiffrage du PRD ;
s27 à 3 contre 2 (elle porte le calcul de la cible « impayés » en plus des groupes composés à la
main) ; s38 à 4 contre 3 (trente et une dépendances, six familles de contenu, exécution en tâche de
fond, écriture en flux sur un VPS à 4 Go) ; et l'identité visuelle, chiffrée 2 par le PRD, portée par
s01b à 3 — le logo et le favicon y tirent le stockage de fichiers de l'ADR 004, que le PRD ne
chiffrait pas — et, pour la teinte, par s02, dont le 3 couvre d'abord le registre de paramètres. Le
PRD chiffre des _features_, ce tableau chiffre des _tranches livrables_.

Dix stories ont été ajoutées en revue du découpage : s12b (mise en ligne, qui manquait avant
l'import des données réelles — majeur M4), s12c (sauvegarde, scindée hors de s12b),
s27b (nature des envois, scindée hors de s27), s04b (navigation du site public, scindée hors
de s04 qui empilait deux lignes de périmètre — premier id intercalé), s14 (attribution
des rôles — les rôles
existaient et la matrice était prévue, mais rien ne permettait de désigner la présidente ni le
bureau), s15 (invitation unitaire, sortie de s03 où elle créait une dépendance circulaire vers s12 ; fondue dans s42 le 23 octobre 2026),
s39 (garde-fou de complétude, sorti de s38), s40 (export individuel d'un membre, sorti de s38 qui
portait deux valeurs utilisateur distinctes), s41 (simulation de rôle, sortie de s01) et s42
(invitation des membres au lancement, qui n'était couverte par aucune story — le service existait
sans que personne sache qu'il existe).

**s01b a été ajoutée hors revue**, le 17 septembre 2026, lors de la recherche de s02 : le stockage de
fichiers de l'ADR 004 n'était porté par aucune story alors que s04, s09, s31 et s32 le supposaient.
Elle le pose sur la première valeur qui en a besoin — le logo et le favicon, sortis de s02 — et
porte un id intercalé parce que s02 en dépend. Le critère de validation de s02 a été reformulé le
même jour : le registre ne déclare que les clés utilisées, les autres types se prouvent sur le
registre.

**s03 a été scindée en trois le 19 septembre 2026**, avant son plan, au seuil que prévoyaient ses
notes : la recherche y a compté cinq sujets à risque, dont l'adaptateur d'envoi de l'ADR 005, absent du
code. s03 garde le lien magique et l'adaptateur (3), **s03b** prend les rôles et le registre d'actions
(3), **s03c** la session sur le domaine de chaque association (3). Les deux ids sont intercalés parce
que toute la suite en dépend : le registre est une règle transverse, et s12b et s42 supposent le
lien propre au domaine. Le même jour, la durée du lien est passée de 4 heures à **20 minutes**, et la
connexion par mot de passe est conservée, au moins pour le SuperAdmin.

**s12a a été ajoutée hors revue**, le 2026-09-20, après la livraison de s03, en dressant la liste des
paramétrages du premier déploiement : les variables Supabase sont encore exigées au démarrage et deux
formulaires hérités écrivent encore vers ce stockage, alors que l'ADR 004 l'a remplacé. Elle porte un
id intercalé parce que s12b en dépend. Le même jour, `production.yml` et `preview.yml`, qui ne
déployaient rien et échouaient à chaque poussée sur `main`, ont été retirés en Quick Fix, et le
critère correspondant de s12b a été supprimé.

**s08b, s12d, s43 à s47 ont été ajoutées après la revue du 20 septembre.** s08b est la limitation
de débit scindée de s08 le 24 septembre (livrée). s12d scinde s12 le 30 septembre (comptes de
membres), avec s43, la locale unique. s44 à s47 sont inscrites le 7 octobre, après la décision du
6 octobre de nettoyer le boilerplate avant la mise en ligne : s44 l'accueil, s45 les pages publiques
et le mode clair seul, s46 les comptes et la connexion limitée à l'association du domaine, s47 les
rôles globaux. Elles ont passé la revue du 7 octobre, dont les arbitrages sont écrits dans leurs
en-têtes. s46 a été scindée au plan le 13 octobre : s46 garde les retraits et l'espace membre, s46b
la connexion (destination par rôle, connexion limitée au domaine, inscription fermée). Google et
Apple sont reportés en V2 le même jour (PRD).

**Ordre vs calendrier contractuel** : la GED (s31, s32) est placée **avant** le vote (s33), alors
que le calendrier du devis annonce l'inverse (vote en décembre 2026, GED en janvier 2027). Arbitrage
client du 6 septembre 2026 : la dépendance prime sur le jalon, le chiffrage calendaire ayant été
établi avant le passage au développement agentique. Le vote publie son PV via les documents partagés
plutôt que de se doter d'un stockage à lui — et il reste de toute façon suspendu à la levée de la
réserve ASL Community.

Les mois indiqués sur les blocs restent ceux du devis : ce sont des **jalons de livraison**, pas des
contraintes d'ordonnancement. Les échéances contractuelles inchangées sont la recette (mars 2027) et
la mise en production (mai 2027).
