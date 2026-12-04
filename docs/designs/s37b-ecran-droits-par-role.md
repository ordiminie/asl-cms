# Design — Story s37b-ecran-droits-par-role

> Conçu le 2026-12-03, chemin **agent** (`/ks-design --agent`). Source visuelle unique :
> `docs/design-system.md`. Contexte de code et arbitrages (liants) :
> `docs/research/s37a-droits-par-role-sans-ecran.md`, section « Arbitrages ».
>
> **Conçu pour s37, avant sa scission du 3 décembre 2026** en s37a (décision configurable, sans écran)
> et s37b (cet écran). Le design est celui de s37b. Le **filtrage** des entrées de la barre latérale
> selon les droits (manque 7, arbitrage Q7) est livré par **s37a** ; l'entrée « Droits par rôle » et
> tout l'écran `/bureau/droits` sont livrés par **s37b**. Les « Points à trancher au plan » en fin de
> document ont été tranchés par `docs/plans/s37a-droits-par-role-sans-ecran.md` (identifiant, libellés,
> groupes, dépendances) et `docs/plans/s37b-ecran-droits-par-role.md` (refus H, confirmation G).
>
> **Mode clair uniquement** ([ADR 033](../decisions/033-mode-clair-seul.md)). Aucune version sombre.

Contrôle visuel : fait le 2026-12-03 à 1280 et 390 px (Chromium headless de Playwright, bibliothèques
système chargées depuis un sysroot du scratchpad ; aucun débordement horizontal à 390 px ; une passe de
correction : voile du dialogue limité à la zone de l'application, soulignement retiré des boutons-liens,
accents graves parasites retirés des notes de planche).

## Périmètre du design

Un écran du back-office, en **ordinateur (1 280 px) et mobile (390 px)**, huit planches (A à H).
Données fictives : association « Rives Vertes » (monogramme « RV », teinte 195).

- Route proposée : **`/bureau/droits`** (tenant résolu par le domaine, jamais un `organizationId` du
  formulaire — ADR 003).
- Entrée de barre latérale **« Droits par rôle »**, groupe « L'association », après « Réglages », sans
  icône (comme les autres entrées du groupe). **Visible seulement pour qui a le droit** de modifier la
  matrice (arbitrage Q7).

## Screen(s)

### En-tête

`h1` « Droits par rôle », puis une phrase d'usage (« Cochez ce que chaque rôle peut faire. Un droit
retiré s'applique dès l'enregistrement à toutes les personnes qui ont ce rôle, sur le site et dans le
back-office. ») et une légende en trois puces, écrite une fois pour toute la page :

- **Président(e)** : a toujours tous les droits ; sa colonne ne se modifie pas.
- **Membre** : « — » sur les actions du back-office, qui n'est pas ouvert aux membres. Seul l'espace
  membre se règle.
- L'équipe technique de la plateforme garde un accès complet, pour vous dépanner (pas de colonne
  SuperAdmin — arbitrage Q2).

Quand au moins une ligne diffère du défaut : une barre d'outils « 3 lignes diffèrent du défaut. » +
bouton `outline` **« Tout rétablir par défaut »** (`Undo2`/flèche de retour 20 px).

### La matrice — une carte par rubrique du back-office

Une `card` par groupe, titre `h3` 20 px, puis un `table` : **Action** (en-tête de ligne) · **Membre** ·
**Bureau** · **Président(e)** · **Par rapport au défaut**. Lignes de 56 px au moins, zébrure
`--table-stripe`, en-tête `muted` 15 px / 600.

Groupes et libellés (25 lignes : les 24 du registre + l'action nouvelle, ajoutée au registre par s37a). L'identifiant de la
nouvelle action et l'emplacement des libellés (`messages/fr.json`, clé déduite de l'`id` ou portée par
l'entrée du registre — piège C.7 de la recherche) sont à fixer au plan.

| Groupe        | Action affichée                                           | Identifiant                   | Défaut                 |
| ------------- | --------------------------------------------------------- | ----------------------------- | ---------------------- |
| Le site       | Créer, modifier et publier les pages                      | `page.manage`                 | Bureau, présidence     |
|               | Composer la page d'accueil                                | `site.home.manage`            | Bureau, présidence     |
|               | Publier les actualités                                    | `news.manage`                 | Bureau, présidence     |
|               | Publier les analyses d'eau                                | `water.analysis.manage`       | Bureau, présidence     |
|               | Organiser le menu du site                                 | `site.navigation.manage`      | Bureau, présidence     |
|               | Lire les messages reçus                                   | `contact.message.read`        | Bureau, présidence     |
|               | Traiter les signalements                                  | `report.manage`               | Bureau, présidence     |
|               | Présenter les membres du bureau                           | `board.member.manage`         | Bureau, présidence     |
|               | Publier le bandeau d'alerte                               | `site.alert.manage`           | Bureau, présidence     |
| Propriétaires | Gérer les fiches des propriétaires                        | `member.profile.manage`       | Bureau, présidence     |
|               | Attribuer les rôles                                       | `member.role.assign`          | Bureau, présidence     |
|               | Écrire les notes internes sur une fiche                   | `member.note.manage`          | Bureau, présidence     |
|               | Gérer les factures d'un propriétaire                      | `member.invoice.manage`       | Bureau, présidence     |
|               | Mettre à jour les coordonnées depuis le fichier Pennylane | `member.contact.import`       | présidence seule       |
|               | Importer les relevés d'eau                                | `water.reading.import`        | Bureau, présidence     |
|               | Répondre aux questions des membres                        | `question.manage`             | Bureau, présidence     |
| Documents     | Déposer les documents partagés                            | `shared.document.manage`      | Bureau, présidence     |
|               | Déposer les documents nominatifs                          | `member.document.manage`      | Bureau, présidence     |
|               | Gérer les modèles de documents                            | `document.template.manage`    | Bureau, présidence     |
| Campagnes     | Préparer et envoyer les campagnes                         | `campaign.manage`             | Bureau, présidence     |
|               | Gérer les groupes de destinataires                        | `campaign.group.manage`       | Bureau, présidence     |
| L'association | Modifier l'identité de l'association                      | `association.identity.update` | Bureau, présidence     |
|               | Modifier les réglages                                     | `association.settings.update` | Bureau, présidence     |
|               | **Modifier les droits par rôle** (nouvelle, s37a)         | à fixer au plan               | présidence seule       |
| Espace membre | Consulter les documents partagés                          | `shared.document.read`        | membres, Bureau, prés. |

Le groupe **« Espace membre »** est placé en dernier, avec une phrase sous son titre (« Ce que les
membres font depuis leur espace. Seul groupe où la colonne Membre se règle. ») : il rend visible la
règle de l'arbitrage Q2/Q3 sans la répéter ligne à ligne.

**Cellules** :

- **Président(e)** — `checkbox` cochée, **inactive** (fond `muted`, coche `muted-foreground`,
  `aria-disabled`) + le mot **« Toujours »** en `meta`. Pas d'icône `Lock` : elle est réservée à la
  donnée personnelle (§1.7, §3.4).
- **Bureau** — `checkbox` réglable sur toutes les lignes (cible 44 × 44, nom accessible « Bureau —
  {action} »).
- **Membre** — `checkbox` réglable sur les lignes de l'espace membre seulement ; ailleurs « — » avec le
  nom accessible « Sans objet : le back-office n'est pas ouvert aux membres ».
- **Par rapport au défaut** — vide si la ligne suit le défaut. Sinon : `badge` `secondary`
  **« Modifié »**, la phrase `meta` du défaut (« Par défaut : Bureau et présidence ») et le lien
  **« Rétablir le défaut »** — seule action de la ligne (§2.1).

**Ligne « Modifier les droits par rôle »** — réservée à la présidence par défaut, ouvrable au Bureau ;
sous le libellé, en `meta` : « La présidence garde toujours ce droit : sans lui, plus personne dans
l'association ne pourrait corriger les droits. » (critère 8, anti-blocage).

**Dépendances serveur écrites** (conjonctions voulues par ADR, recherche B) — en `meta` sous le libellé :
« Nécessite aussi « Gérer les fiches des propriétaires ». » sur les factures et la mise à jour des
coordonnées ; « Nécessite aussi « Déposer les documents nominatifs » et « Gérer les fiches des
propriétaires ». » sur les modèles. L'écran **informe**, il ne coche rien à la place de l'utilisatrice.

**Modules** — une action d'un module désactivé ou non livré n'apparaît pas ; si tout un groupe est
concerné, la carte du groupe n'est pas rendue (aucun titre vide, critère 5). Aujourd'hui aucune action
n'appartient à un module : aucun groupe de module n'est maquetté.

### Enregistrement

Sous la dernière carte : bouton `default` unique **« Enregistrer les droits »** (256 px mini) + phrase
`meta` `aria-live="polite"` : « Aucun changement à enregistrer. » (bouton désactivé) ou « 3 changements
à enregistrer. ». Rien ne s'applique au clic sur une case : **`checkbox` + enregistrement**, conforme
au §3.1 (« l'effet attend l'enregistrement »), et pas de `switch` — une matrice de 25 × 2 cases à effet
immédiat ferait d'un clic égaré un retrait de droit en production. L'effet est immédiat **à
l'enregistrement** (critère 2). « Rétablir le défaut » et « Tout rétablir par défaut » remettent les
cases au défaut **dans le formulaire** ; l'enregistrement reste l'acte.

### Mobile (< 640 px) — cartes empilées (§3.5)

Le tableau devient, dans chaque carte de groupe, **une carte par action** : le libellé en titre (+
badge « Modifié » à côté, défaut et dépendance en `meta` dessous), puis **trois paires libellé /
contrôle**, dans l'ordre des colonnes : « Membre » (case ou « Sans objet »), « Bureau » (case),
« Président(e) » (case inactive + « Toujours »), chaque paire sur 44 px au moins. « Rétablir le défaut »
devient un bouton `outline` pleine largeur 56 px. Barre latérale en tiroir (`sheet`) sous `lg`, bouton
« Enregistrer les droits » pleine largeur 56 px sous la phrase d'état. **Pas de pagination** : c'est un
formulaire (voir manque 2).

## Mockup

`docs/designs/s37b-ecran-droits-par-role.html` — référence visuelle, 8 planches, chacune en cadre
ordinateur puis cadre mobile 390 px. **Ne pas copier en production** : l'exécution construit l'écran
avec les vrais composants du socle (`table`, `checkbox`, `badge`, `card`, `alert`, `alert-dialog`,
`skeleton`, `button`) et le gabarit généré de `bureau/reglages` (`association-settings-form.tsx`) comme
patron d'écran tiré d'un registre.

## Reused components (from the design system)

- `sidebar` + `<AssociationMark />` — back-office, « Droits par rôle » actif (fond `sidebar-accent` + 600) ; tiroir sous `lg`.
- `card` (une par groupe), `table` (en-tête `muted`, zébrure `--table-stripe`, 56 px), cartes empilées
  sous 640 px (§3.5).
- `checkbox` — booléen enregistré (§3.1), état inactif pour la présidence.
- `badge` `secondary` « Modifié » — un statut, pas une action.
- `button` — un seul `default` (« Enregistrer les droits ») ; `outline` pour « Tout rétablir par
  défaut » ; chargement « Enregistrement… », désactivé, largeur conservée.
- `alert` — succès neutre `CircleCheck` (`role="status"`) ; échec `destructive` 2 px `AlertTriangle`
  (`role="alert"`, focus).
- `alert-dialog` — confirmation du retrait de son propre droit de modifier la matrice (planche G).
- `skeleton` — chargement du tableau seulement (§2.1).
- Refus d'une page, barre latérale conservée — forme de s56 (§9, `BureauAccessDenied` avec texte et lien).

## States

- **Nominal** (A) — présidente, droits par défaut, 25 lignes ; pas de badge ni de « Tout rétablir » ;
  bouton désactivé + « Aucun changement à enregistrer. ».
- **Modifications en cours** (B) — badges « Modifié », défaut écrit, « Rétablir le défaut »,
  « 3 changements à enregistrer. », bouton actif.
- **Chargement** — F : titre et légende rendus, trois lignes `skeleton` par carte, `aria-busy`, pas de
  bouton. C : enregistrement — cases figées, bouton « Enregistrement… ».
- **Vide** — **pas d'état vide dessiné, et c'est voulu** : la ligne « Modifier les droits par rôle »
  ne relève d'aucun module, la matrice a donc toujours au moins une ligne. Un module désactivé retire
  son groupe sans laisser de titre (critère 5).
- **Erreur** (E) — « Les droits n'ont pas pu être enregistrés. Les droits d'avant restent en vigueur.
  Vos choix sont toujours cochés sur cette page : rien n'est perdu. Réessayez dans un instant. »,
  ancrée au-dessus du bouton. Un refus serveur à l'enregistrement (droit retiré entre-temps) prend la
  même forme avec son propre texte.
- **Succès** (D) — « Droits enregistrés. » + ce qui a changé, en phrases (« le Bureau peut modifier
  les droits par rôle et ne peut plus écrire de notes internes ; les membres ne voient plus les
  documents partagés dans leur espace. »), ancrée en tête de page. Les lignes qui diffèrent gardent
  « Modifié ».
- **Confirmation** (G) — membre du Bureau qui décoche « Modifier les droits par rôle » pour le Bureau :
  `alert-dialog` à l'enregistrement, « Retirer ce droit à votre propre rôle ? », « Garder ce droit » /
  « Retirer et enregistrer ». Jamais vu par la présidente (case verrouillée).
- **Accès refusé** (H) — membre du Bureau sans le droit : pas d'entrée dans la barre latérale ; à
  l'adresse directe, « Cette page ne vous est pas accessible » + « Le réglage des droits par rôle est
  réservé à la présidence de l'association. Pour qu'un droit vous soit ouvert, adressez-vous à elle. »
  - « Revenir aux pages ». Aucune donnée de matrice. Le refus vit aussi côté serveur (lecture et
    enregistrement). Un membre (rôle `member`) n'atteint pas `/bureau` (layout inchangé).

## Design system gaps

Besoins non couverts, **non inventés ici** :

1. **Tableau dont les cellules sont des contrôles de formulaire** — le §2.1 décrit des lignes de
   données avec une action ; une matrice de cases (25 lignes × 2 colonnes réglables) n'est décrite
   nulle part. Composé : `table` + `checkbox` par cellule, nom accessible « {rôle} — {action} », seule
   action de ligne « Rétablir le défaut ». À inscrire au §3 si retenu.
2. **Cartes empilées d'un formulaire, sans pagination** — le §3.5 prévoit 10 cartes par page ; paginer
   un formulaire ferait perdre de vue des cases modifiées non enregistrées. Retenu : toutes les cartes,
   rangées par groupe, sans pagination. Écart à trancher.
3. **Cellule verrouillée et cellule sans objet** — aucune forme pour une case « toujours vraie, non
   modifiable » ni pour « sans objet ». Retenu : case inactive + « Toujours » ; « — » + nom accessible
   et légende en tête. `Lock` volontairement écarté (réservé à la donnée personnelle, §1.7/§3.4).
4. **Indicateur « différent du défaut »** — badge `secondary` « Modifié » + défaut écrit : forme
   proposée, pas encore au §3.10/§3.13 (vocabulaire des états).
5. **Phrase d'état des changements non enregistrés** (« 3 changements à enregistrer. ») et bouton
   d'enregistrement désactivé sans changement — pas de forme au §3.1 ; même manque de token « bouton
   désactivé » que s13/s56.
6. **`alert-dialog` pour un acte réversible par un tiers seulement** — le §2.1 le réserve à
   l'irréversible ; retirer son propre droit de modifier la matrice est irréversible **pour soi**
   (seule la présidence peut le rendre). Usage proposé, à confirmer.
7. **Entrée « Droits par rôle »** de la barre du bureau (groupe « L'association », après « Réglages »,
   sans icône) et **filtrage des entrées selon les droits** (Q7) — à inscrire au §2.1 `sidebar` : une
   entrée n'apparaît que si le rôle a l'action de sa page ; un groupe sans entrée disparaît (règle déjà
   écrite pour un groupe vide). Le filtrage est livré par s37a, l'entrée « Droits par rôle » par s37b.
8. **Dépendance entre actions écrite en `meta`** (« Nécessite aussi … ») — forme proposée, aucune règle
   au §3.

**Points à trancher au plan** (produit / code, pas des manques du système) :

- Identifiant de l'action « Modifier les droits par rôle » et source des libellés (clés
  `messages/fr.json` portées par le registre ou déduites de l'`id`), groupe de rattachement de chaque
  action (champ du registre ?).
- Que faire si le Bureau perd `association.identity.update` (garde du layout `(bureau)` aujourd'hui en
  dur) : la page doit-elle l'avertir ? Non dessiné.
- Dépendances serveur : simple mention écrite (retenu ici) ou blocage à l'enregistrement d'une
  combinaison incohérente ?
- Libellé du refus (H) : « réservé à la présidence » est vrai par défaut ; si le droit est ouvert au
  Bureau, le texte doit rester juste pour un Bureau qui l'aurait perdu.
