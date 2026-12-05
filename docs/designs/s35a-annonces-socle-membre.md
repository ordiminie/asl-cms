# Design — Story s35a-annonces-socle-membre

> Couvre s35a et s35b (scindées le 4 décembre 2026) ; s35b réutilise ce document (écrans E et F).

> Conçu le 2026-12-04, chemin **agent** (`/ks-design`). Source visuelle unique : `docs/design-system.md`.
> Contexte de code et arbitrages : `docs/research/s35a-annonces-socle-membre.md` (la section « Arbitrages »
> fait foi). Modèles de forme : s23 (`docs/designs/s23-questions-bureau.md`), s22 (« Mes signalements »).
>
> **Mode clair uniquement** ([ADR 033](../decisions/033-mode-clair-seul.md)). Aucune version sombre.
> **Aucun gabarit d'email** : aucune décision n'est envoyée par email (arbitrage Q1), aucune alerte au
> bureau (Q2 par défaut).

Contrôle visuel : fait le 2026-12-04 à 1280 et 390 px

(Chromium headless de Playwright, bibliothèques système chargées depuis un sysroot d'un autre scratchpad ;
capture pleine page et capture par planche aux deux largeurs ; `scrollWidth` = largeur de fenêtre aux
deux tailles, aucun élément ne sort de son cadre. Deux passes de correction, toutes deux sur les colonnes
du tableau du bureau : le titre était trop étroit, puis le bouton « Supprimer » rognait sur la colonne
Action. Seules valeurs hors échelle d'espacement : celles de `shadow-lg` du socle, sur les dialogues.)

## Screen(s)

Données fictives : « Rives Vertes » (RV, teinte 195), membre connectée Lucie Moreau, aujourd'hui
04/12/2026. Chaque écran est dessiné en **ordinateur** et en **mobile 390 px**, avec les mêmes contenus.
Les routes suivent l'arbitrage Q3 : tout sous `/dashboard/annonces`, qui hérite du proxy et de `withAuth`.
Garde `requireEnabledModuleDal('annonces')` en tête de chaque page **et** de chaque Server Action.

### A — Points d'entrée (module activé seulement)

- **Espace membre** (`/dashboard`) : carte `card` « Petites annonces », `h2` serif 20 px, une phrase, un
  bouton `outline` « Voir les annonces » (pleine largeur 56 px en mobile). Placée **après « Une question
  pour le bureau ? », avant « Sécurité du compte »**. Rendue dans les états « avec parcelles » et « sans
  parcelle » (la lecture et la soumission suivent la possession d'une fiche, Q6), **jamais** dans l'état
  sans fiche (comme s22 et s23).
- **Auteur informé** (critère 2, sans email) : si le membre a au moins une annonce rejetée, la carte
  porte en plus une `alert` neutre `Info` fond `muted` (forme §3.16) : « Le bureau a rejeté une de vos
  annonces. Le motif est écrit dans « Mes annonces » : vous pouvez la corriger et la renvoyer. »
- **Back-office** : entrée « Petites annonces » de la barre latérale, groupe « L'association », juste
  après « Questions des membres », **sans icône** (le vocabulaire du §1.7 n'en a pas), active sur les
  sous-routes ; gardée par l'action `annonce.manage`.
- **Module désactivé** : ni carte (dans aucun des trois états du hub), ni entrée de barre ou de tiroir,
  ni bouton « Gérer les catégories ». Pas de lien grisé, pas de carte vide. Une adresse tapée à la main
  rend la page « introuvable » (`notFound()`, qui rend un 200 sous Cache Components : l'e2e asserte
  l'absence de contenu). C'est une note de la planche A, pas un écran.

### B — Page des annonces (`/dashboard/annonces`)

- Gabarit de l'espace membre (§1.6, en-tête §3.12) : lien « Revenir à mon espace » (`ArrowLeft`), `h1`
  « Petites annonces », phrase d'introduction qui dit comment répondre (« utilisez les coordonnées que son
  auteur a choisi d'afficher »), bouton **`default` unique** « Publier une annonce » à droite du titre
  (pleine largeur 56 px sous le titre en mobile).
- Carte « Mes annonces » (écran C) en tête, **seulement si le membre en a**.
- Puis **une `card` par catégorie qui porte au moins une annonce publiée** : titre `h2` serif 20 px (le
  nom de la catégorie), catégories dans l'ordre des noms (`listActiveCategoriesDao`), annonces de la plus
  récente à la plus ancienne (critère 3). Une catégorie vide n'est pas rendue.
- Une annonce : titre `h3` 17 px / 600 ; texte en `body`, retours à la ligne conservés, 68 ch au plus ;
  coordonnées en paires `meta` 600 / valeur — « Téléphone » en lien `tel:`, « Email » en lien `mailto:`,
  seulement celles que l'auteur a remplies ; `meta` « Publiée le `jj/mm/aaaa` » (`data`).
- **Rien d'autre** : ni nom de l'auteur, ni formulaire « contacter l'auteur », ni messagerie (cimetière).
  Pas de marqueur « Espace personnel » (§3.4) : la page montre les données d'autres membres.
- Pas de pagination dessinée : le volume d'une association (une poignée d'annonces par catégorie) tient
  sur une page ; voir « Décisions à arbitrer au plan ».

### C — « Mes annonces » (carte de la page B)

- `card` « Mes annonces », une ligne par annonce du membre (de sa fiche, Q9), plus récente d'abord :
  titre en `body-strong`, `meta` « Catégorie · envoyée le `jj/mm/aaaa` » (ou « publiée le »), badge de
  statut, et pour une annonce rejetée **le motif du bureau** en paragraphe à filet gauche 2 px `border`
  (« Motif du bureau : … »).
- Statuts, en composition du §3.10, **aucune couleur nouvelle** :
  - « En attente de modération » — étape en cours : `badge` `secondary` ;
  - « Rejetée » — étape qui demande une action de l'auteur : `outline` + point plein `primary` ;
  - « Publiée » — étape close : `outline`, texte `muted-foreground`. Une annonce acceptée après
    modification porte en plus la ligne `meta` « Publiée après modification par le bureau ».
- **Une seule action par ligne** (§2.1) : « Corriger l'annonce » (`outline`) pour une rejetée ;
  « Supprimer » (`outline`) pour une en attente ou publiée. Supprimer une rejetée se fait depuis la page
  de correction (D4). Mobile : bouton pleine largeur 56 px sous la ligne.
- Supprimer → `alert-dialog` (irréversible, bouton `destructive` « Supprimer l'annonce »).

### D — Formulaire de soumission et de correction

- `/dashboard/annonces/nouvelle`, colonne `max-w-[68ch]` : lien « Revenir aux annonces », `h1` « Publier
  une annonce », une `card` formulaire (une colonne, libellés au-dessus, 48 px / 56 px mobile) :
  1. **Catégorie** — `select` « Choisissez… » (catégories actives du domaine, plus de 3 options) ;
  2. **Titre** — `input` + compteur (§3.9), plafond proposé 80 ;
  3. **Texte de l'annonce** — `textarea` 144 px mini + compteur, plafond proposé 1 000 ;
  4. `fieldset` **« Vos coordonnées dans l'annonce »** — phrase d'aide écrite d'avance : « Renseignez au
     moins l'une des deux. Elles seront lues par tous les membres connectés de l'association, et
     seulement par eux. » ; **Téléphone** (`input` `type="tel"`) et **Email** (`input` `type="email"`),
     **vides par défaut**, jamais pré-remplis depuis la fiche (Q12). Pas d'astérisque, pas de
     « Facultatif » sur l'un ou l'autre : la règle est celle du groupe.
- Sous un filet : « Le bureau relit chaque annonce avant de la publier. Vous suivrez son état dans « Mes
  annonces ». » Puis `default` « Envoyer l'annonce au bureau » et `outline` « Annuler » (côte à côte
  48 px ; empilés 56 px en mobile, le principal en premier).
- Après l'envoi : retour sur `/dashboard/annonces?annonce=envoyee`, `alert` neutre `CircleCheck` dans
  « Mes annonces » (C1) : « Annonce envoyée au bureau. Elle est en attente de modération : les autres
  membres la verront dès que le bureau l'aura acceptée. »
- **Correction** (`/dashboard/annonces/{id}/corriger`, D4) : même formulaire pré-rempli, `h1` « Corriger
  votre annonce », en tête une `alert` neutre `Info` fond `muted` avec la date du rejet et le motif (filet
  gauche 2 px), puis « Corrigez-la puis renvoyez-la : elle repassera en modération ». Bouton `default`
  « Renvoyer l'annonce au bureau » ; sous un filet, `outline` « Supprimer l'annonce » (→ `alert-dialog`).
  Accessible seulement pour une annonce **rejetée** de la fiche du membre.

### E — Bureau : « Petites annonces » (`/bureau/annonces`)

- `h1` « Petites annonces », phrase `meta`, bouton `outline` « Gérer les catégories » dans la barre
  d'outils.
- Carte « À modérer (n) » — `h2` 20 px Public Sans (titre de carte du back-office), tableau **Reçue le**
  (`data`) · **Catégorie** · **Titre** (+ `meta` « Renvoyée après correction » le cas échéant) ·
  **Auteur** (nom de la fiche) · action unique `outline` « Examiner ». Plus ancienne d'abord (une file).
- Carte « Publiées (n) » — **Publiée le** · Catégorie · Titre · Auteur · action unique `outline`
  « Supprimer » (→ `alert-dialog`, F4). Plus récente d'abord, 25 par page, « Précédent / Suivant »
  écrits (« Précédent » inactif en page 1, §3.13).
- Sous 640 px : cartes empilées (§3.5), titre en tête, paires dans l'ordre des colonnes, action pleine
  largeur 56 px, 10 cartes par page. Sous 1 024 px : barre en tiroir (`sheet`), bouton « Menu » 44 px.
- Les annonces rejetées en attente de correction ne figurent dans aucune des deux cartes (rien n'est à
  faire côté bureau).

### F — Bureau : examiner, puis décider

- `/bureau/annonces/{id}` : fil d'Ariane, `h1` « Examiner l'annonce », liste de définitions Auteur (lien
  vers la fiche) · Catégorie · Reçue le (`jj/mm/aaaa hh:mm`) · **Historique** (forme §3.10, une phrase :
  « Rejetée le … par … : « motif », puis renvoyée après correction ») quand il y en a un. **Décision du
  4 décembre 2026** : l'historique s'affiche **sans « par … »** (le décideur n'est pas stocké) —
  « Rejetée le … : « motif », puis renvoyée après correction » ; la maquette HTML n'est pas retouchée,
  la correction se fait à l'exécution de s35b. Puis une `card`
  « Ce que les membres liront » qui rend l'annonce **exactement** comme la page B.
- Trois décisions : `default` « Accepter telle quelle », `outline` « Modifier puis accepter »,
  `outline` « Rejeter ». Mobile : empilées 56 px, le principal en premier.
- **Rejeter** (F2) : `dialog` à un champ, « Motif du rejet » (`textarea` + compteur, plafond proposé
  500), aide « L'auteur le lira dans son espace. Il pourra corriger son annonce et vous la renvoyer. ».
  Motif **obligatoire** : résumé `destructive` ancré en tête du `dialog`, message sous le champ, `dialog`
  ouvert. Bouton `default` « Rejeter l'annonce » (pas `destructive` : rien n'est perdu). Mobile : ancré
  en bas, boutons empilés 56 px (§3.11).
- **Modifier puis accepter** (F3, `/bureau/annonces/{id}/modifier`) : les cinq champs du formulaire
  membre, pré-remplis, mêmes règles et mêmes erreurs ; `alert` neutre `Info` fond `muted` : « L'annonce
  sera publiée avec vos modifications. Son auteur la verra telle que vous la publiez… » ; un seul
  `default` « Accepter avec ces modifications », `outline` « Annuler ».
- Retour sur la file après une décision : `alert` neutre `CircleCheck` ancrée sous le titre (« Annonce
  acceptée : « … ». Elle est visible sur la page des annonces des membres, dans « … ». » / « Annonce
  rejetée : … Son auteur lit votre motif dans son espace et peut la corriger. »). Pas de toast.

### G — Bureau : catégories des annonces (réutilisé, non redessiné)

`/bureau/annonces/categories` rend **`ReportCategoriesManager`** tel quel (s10, repris par s23 et s31),
sur le patron de `bureau/questions/sujets/` : namespace de textes propre (sur le modèle de
`BureauQuestionCategoriesPage` : « Catégories des annonces », « Revenir aux annonces »),
`showRoutingEmail={false}` (aucun envoi : ni colonne ni champ d'adresse, `dialog` à un seul champ, §3.18),
`showUsageCount` (nombre d'annonces par catégorie), compteur « n sur 10 », 11ᵉ catégorie refusée en
`alert` `destructive` sous le titre (§3.10), suppression par `alert-dialog` qui dit combien d'annonces la
portent. La planche G le décrit, sans maquette.

## Mockup

`docs/designs/s35a-annonces-socle-membre.html` — référence visuelle, **20 planches**, chaque cadre ordinateur
suivi du même contenu en cadre mobile 390 px (copie automatique, mise en page par requêtes de conteneur).
**Ne pas copier en production** : l'exécution construit avec les vrais composants. Les polices viennent
de Google Fonts, comme les autres maquettes.

| Puce | Écran                        | État                                                                  |
| ---- | ---------------------------- | --------------------------------------------------------------------- |
| A    | Points d'entrée              | Carte du hub, carte avec annonce rejetée, entrée de barre, module off |
| B1   | Page des annonces            | Nominal (succès de lecture) : « Mes annonces » + trois catégories     |
| B2   | Page des annonces            | Vide                                                                  |
| B3   | Page des annonces            | Chargement, puis erreur de lecture                                    |
| C1   | Mes annonces                 | Succès après l'envoi, « publiée après modification »                  |
| C2   | Mes annonces                 | Suppression confirmée, puis échec                                     |
| C3   | Mes annonces                 | Chargement (vide = carte non rendue, B2)                              |
| D1   | Formulaire                   | Vierge                                                                |
| D2   | Formulaire                   | Erreurs : titre vide, aucune coordonnée                               |
| D3   | Formulaire                   | Envoi en cours, puis échec technique + email incomplet                |
| D4   | Formulaire                   | Correction d'une annonce rejetée (motif, renvoi, suppression)         |
| D5   | Formulaire                   | Vide : aucune catégorie ouverte                                       |
| E1   | Bureau — file                | Nominal : à modérer + publiées                                        |
| E2   | Bureau — file                | Vide (dont variante sans catégorie), chargement                       |
| E3   | Bureau — file                | Succès d'une décision, erreur « déjà traitée »                        |
| F1   | Bureau — examiner            | Détail et trois décisions                                             |
| F2   | Bureau — rejeter             | `dialog` motif obligatoire, en erreur                                 |
| F3   | Bureau — modifier puis accepter | Formulaire pré-rempli                                              |
| F4   | Bureau — supprimer une publiée | `alert-dialog`                                                      |
| G    | Bureau — catégories          | Note : écran réutilisé                                                |

## Reused components (from the design system)

- `card` — carte du hub, page des annonces (une par catégorie), « Mes annonces », formulaire, cartes du
  bureau ; bordure 1 px sans ombre.
- `form`, `label`, `select`, `input` (`tel`, `email`), `textarea`, compteur de caractères (§3.9),
  `fieldset` + `legend` pour le groupe de coordonnées.
- `button` — un seul `default` par écran (« Publier une annonce », « Envoyer l'annonce au bureau »,
  « Renvoyer… », « Accepter telle quelle », « Accepter avec ces modifications », « Rejeter l'annonce »
  dans son `dialog`) ; `outline` partout ailleurs ; `destructive` seulement dans les `alert-dialog` de
  suppression. 48 px, 56 px en mobile, jamais `sm`.
- `badge` — statuts de workflow composés comme au §3.10 (`secondary`, `outline` + point `primary`,
  `outline` `muted-foreground`).
- `alert` — neutre + `CircleCheck` `primary` (succès) ; neutre `Info` fond `muted` (motif, information,
  §3.16) ; `destructive` 2 px (résumé d'erreurs, échec, « déjà traitée »).
- `alert-dialog` (suppressions) ; `dialog` à un champ (rejet), ancré en bas en mobile (§3.11).
- `table` → cartes empilées sous 640 px (§3.5), zébrure `--table-stripe`, `pagination` « Précédent /
  Suivant » ; `skeleton` sur les listes seules.
- `sidebar` (`BureauSidebar`, entrée nouvelle) et tiroir `sheet` sous `lg` ; `breadcrumb` au 2ᵉ niveau ;
  en-tête de l'espace membre (§3.12) avec `<AssociationMark />`.
- `ReportCategoriesManager` (s10/s23/s31), avec `showRoutingEmail={false}`.
- Historique d'un objet (§3.10) pour la ligne « Historique » de F1.
- Icônes : `ArrowLeft`, `CircleCheck`, `AlertTriangle`, `Info`, `LogOut`, `Menu`. Aucune icône nouvelle.

## States

- **A** : carte (nominal), carte avec rejet ; module désactivé → rien (note) ; compte sans fiche → pas
  de carte (comme s22, non dessiné).
- **B** : succès de lecture (B1) · vide (B2) · chargement et erreur (B3).
- **C** : succès après envoi (C1) · suppression et échec (C2) · chargement (C3) · vide = carte absente.
- **D** : vierge (D1) · erreurs (D2) · envoi en cours et échec (D3) · correction (D4) · vide = aucune
  catégorie (D5).
- **E** : nominal (E1) · vide et chargement (E2) · succès et erreur (E3) ; accès sans `annonce.manage` →
  `BureauAccessDenied` existant (texte s59), non dessiné.
- **F** : détail (F1) · rejet en erreur (F2) · modification (F3) · suppression (F4) ; une annonce déjà
  traitée ou retirée renvoie sur la file avec l'erreur E3.
- **G** : ceux de `ReportCategoriesManager`, inchangés.

## Design system gaps

Aucun composant, token, couleur ni espacement inventé. Besoins non couverts, composés au plus près de
l'existant — **à arbitrer au plan, pas comblés ici** :

1. **Liste publique groupée par catégorie côté membre, sur une page dédiée.** Plus proche : la « carte
   groupée par catégorie » de s31 (§3.18, une carte, groupes en `h3`). Ici, une page entière : composée
   en **une `card` par catégorie** (titre `h2` serif 20 px). À verser au §3 comme variante de §3.18 si
   retenue.
2. **Statuts de modération** (« En attente de modération », « Rejetée », « Publiée »). Aucune forme
   propre ; composés avec la règle des statuts de workflow du §3.10, sans couleur nouvelle. Rejet en
   `outline` + point `primary` (étape qui attend l'auteur), jamais en rouge. À inscrire au §3.10 comme
   vocabulaire de la modération.
3. **Motif d'une décision affiché à un membre.** Aucune forme : paragraphe à filet gauche 2 px `border`
   (le filet du « plan écrit » de §3.13) dans « Mes annonces », et `alert` neutre `Info` fond `muted`
   (§3.16) en tête de la correction. Rappel : la variante `alert` « muted » est elle-même un manque
   recensé au §9, encore composée à la main.
4. **Écran de modération** (examiner, accepter / modifier puis accepter / rejeter avec motif). Aucune
   forme au système. Composé avec le détail de s23 (C2) pour la lecture, un `dialog` à un champ pour le
   rejet, et une page pour « modifier puis accepter » (cinq champs : au-delà de la limite de deux champs
   du `dialog`, §2.1). Trois actions de décision sur une même page (un `default`, deux `outline`) : la
   règle « une seule action par ligne » est tenue dans la file, qui n'a qu'« Examiner ».
5. **Groupe de champs « au moins l'un des deux »**. Le §3.1 ne prévoit que l'obligatoire et le
   « Facultatif » écrit. Composé avec `fieldset` + `legend` + phrase d'aide écrite d'avance ; l'erreur
   « aucun des deux » porte sur le groupe (bordure 2 px `destructive` du `fieldset`, message sous la
   légende, lien d'ancrage vers « Téléphone » dans le résumé). À décrire au §3.1.
6. **Entrée « Petites annonces » de la barre du bureau** — item sans icône du groupe « L'association »,
   après « Questions des membres » : à inscrire avec les autres entrées (comme s32, s36, s42b). **Premier
   filtrage par module** de la barre et du hub : forme « absent, jamais grisé » à inscrire au §2.1
   (`sidebar` : « un groupe n'apparaît qu'avec sa première page » s'étend à « une entrée n'apparaît
   qu'avec son module »).

## Décisions à arbitrer au plan

1. **Nom de l'auteur sur la page des annonces** : non affiché (seules les coordonnées choisies, PRD
   « coordonnées volontairement affichées »). Afficher le nom de la fiche serait une donnée personnelle
   de plus, non demandée par les critères.
2. **« Publiée après modification par le bureau »** (C1, F3) : proposé pour que l'auteur sache que son
   texte a changé (question 7 de la recherche, partiellement tranchée). Le texte d'origine n'est pas
   montré ; à confirmer, avec ou sans trace stockée.
3. **Plafonds** : titre 80, texte 1 000, motif 500 caractères — valeurs proposées.
4. **Catégorie supprimée** portant des annonces publiées (Q10) : proposition — l'annonce reste en ligne,
   rangée sous son ancien nom suivi de « — catégorie supprimée » en `meta` (forme s10/s23), dernier
   groupe de la page. Non dessiné.
5. **Ordre des catégories** : ordre des noms, celui de `listActiveCategoriesDao` (« Divers » passe donc
   en tête quand elle porte une annonce). Un ordre réglable n'est pas demandé.
6. **Pas de pagination** sur la page des annonces des membres (volume modeste, groupement par catégorie
   incompatible avec une coupe par page). Si le volume l'exige plus tard : pagination par catégorie.
