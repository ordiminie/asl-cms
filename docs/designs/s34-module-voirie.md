# Design — Story s34-module-voirie

> Conçu le 2026-12-07, chemin **agent** (`/ks-design`). Source visuelle unique : `docs/design-system.md`.
> Contexte de code et arbitrages : `docs/research/s34-module-voirie.md` (la section « Arbitrages » fait
> foi : statuts administrés par l'association, badge neutre, ordre manuel en deux sections, pas de
> pagination, saisie par le bureau, noms fictifs). Modèles de forme : s06 (`<SortableList />` du bureau),
> s09 (image de contenu, page publique d'un modèle à champs fixes), s35a (module activable, écran de
> catégories réutilisé).
>
> **Mode clair uniquement** ([ADR 033](../decisions/033-mode-clair-seul.md)). Aucune version sombre.
> **Aucun email.** Aucune carte interactive ni plan cliquable (décision client, PRD l.129).

Contrôle visuel : fait le 2026-12-07 à 1280 et 390 px

(Chromium headless de Playwright, bibliothèques système chargées depuis un sysroot d'un autre scratchpad ;
capture pleine page et par planche aux deux largeurs ; `scrollWidth` = largeur de fenêtre aux deux tailles,
aucun élément hors de son cadre. Une passe de correction : le carré du monogramme de la barre mobile
héritait par collision de nom de classe la hauteur minimale de la mise en page du bureau. Seules valeurs
hors échelle d'espacement : la gouttière publique mobile de 18 px (§1.6) et `shadow-lg` du socle sur les
dialogues.)

## Screen(s)

Données fictives : « Rives Vertes » (RV, teinte 195), aujourd'hui 07/12/2026. Six chemins et trois
portails aux noms **inventés** (Allée des Mésanges, Chemin du Moulin-Bas, Portail de l'aire de jeux…) :
aucun nom du document du client. Statuts : les cinq de départ — Bon état, À réparer, Travaux en cours,
À remplacer, Fait. Chaque écran est dessiné en **ordinateur** et en **mobile 390 px**, mêmes contenus.
Garde `requireEnabledModuleDal('voirie')` en tête de chaque page **et** de chaque Server Action.

### A — Points d'entrée (module activé seulement)

- **Back-office** : entrée « Voirie » de la barre latérale, groupe « Le site », **après « Analyses
  d'eau », avant « Navigation »**, **sans icône** (le vocabulaire du §1.7 n'en a pas ; `Map` désigne la
  parcelle), active sur ses sous-routes, gardée par l'action de gestion de la voirie.
- **Site public** : aucune entrée fixe dans l'en-tête ni le pied. Le visiteur arrive par une **entrée
  libre du menu** (`/voirie`, s50) que le bureau compose.
- **Module désactivé** : ni entrée de barre ou de tiroir, ni page `/bureau/voirie…`, ni page `/voirie`
  (« introuvable », 200 sous Cache Components), **l'entrée libre du menu vers `/voirie` n'est pas
  rendue** et `/voirie` sort du plan du site (critère 4, Q6/Q7 de la recherche). Pas de lien grisé, pas
  de page vide (§2.1, « une entrée n'apparaît qu'avec son module »). Note de la planche A, pas un écran.

### B — Page publique (`/voirie`)

- Gabarit public `max-w-[1200px]`, contenu en colonne `max-w-[68ch]`, texte 18 px. `h1` « Voirie »,
  une phrase en `body-lg` (« L'état des chemins et des portails du domaine, tenu à jour par le bureau
  de l'association. »).
- **Plan des voiries** — `h2` serif 26 px, puis l'**image de contenu** (§3.9) : largeur de colonne, ratio
  d'origine, hauteur plafonnée à 520 px, **contenue et centrée sur un bandeau `muted`, jamais rognée**,
  `loading="lazy"`, `alt` « Plan des voiries de {association} ». Mobile : pleine largeur sans marge (§4).
  Sous l'image, en pointillé sur la maquette : **lien proposé « Ouvrir le plan en taille réelle »**
  (poids écrit) vers le fichier lui-même — **manque 2, à arbitrer**, pas une forme acquise.
- **Chemins** puis **Portails** — `h2` serif 26 px chacun, liste dans **l'ordre choisi par le bureau**.
  Un élément : nom en 18 px / 600 (`body-strong-public`), **badge de statut neutre** sur la même ligne
  (passe dessous si la place manque), puis le **message** en `body-lg`, retours à la ligne conservés.
  Sans message, l'élément s'arrête au badge : rien à sa place.
- Aucune action, aucune date, aucun filtre, pas de pagination.

### C — Bureau : « Voirie » (`/bureau/voirie`)

- `h1` « Voirie », ligne `meta` « L'état des chemins et des portails, publié sur /voirie. Vos
  modifications y sont visibles immédiatement. » Barre d'outils : `outline` « Gérer les statuts »
  (écran F) et **le seul `default`** « Ajouter un chemin ou un portail ».
- Trois `card`, dans l'ordre de la page publique :
  1. **« Plan des voiries »** (écran D) — aperçu contenu sur bandeau `muted`, `meta` « Déposé le
     `jj/mm/aaaa` · PNG · `1,8 Mo` », `meta` sur la description lue par les lecteurs d'écran (déduite du
     nom de l'association, rien à saisir — forme s06), puis `file-upload` « Remplacer le plan »
     (consignes **avant** l'échec : « PNG, JPEG ou WebP, 5 Mo au plus. Le nouveau plan remplace l'actuel
     sur le site dès son dépôt. » ; zone de dépôt **et** « Choisir un fichier » ; pas de zone au tactile).
  2. **« Chemins (n) »** et 3. **« Portails (n) »** — deux **`<SortableList />` indépendantes** (§2.4,
     repris tel quel de s06) : un élément ne se déplace que dans sa section. Ligne de 72 px mini :
     poignée `GripVertical` (zone 44 px), pastille de rang écrite « 2 sur 6 », nom en `body-strong`,
     badge de statut neutre, message en `meta` ; puis « Monter » / « Descendre » (`outline` 44 px,
     visibles en permanence, désactivés **et annoncés** aux extrémités) et **« Modifier »**, seule action
     d'édition de la ligne. La suppression vit sur la page de modification (E3), comme s09 — la règle
     « une seule action par ligne » reste tenue hors des boutons propres au composant.
- Mobile : barre en tiroir (`sheet`, bouton « Menu » 44 px) ; boutons de la barre d'outils empilés en
  pleine largeur 56 px ; chaque ligne en carte : poignée à gauche, rang, nom, badge, message, puis
  « Monter » / « Descendre » côte à côte (44 px) et « Modifier » pleine largeur 56 px.

### D — Bureau : remplacer le plan (carte de C)

- Un fichier choisi part aussitôt (Server Action). Envoi : `progress` **indéterminée** + « Envoi de
  {nom du fichier} », sans pourcentage ; **l'aperçu actuel reste visible** ; le bouton dit « Envoi en
  cours… », désactivé, largeur conservée.
- Échec (format, poids) : `alert` `destructive` 2 px ancrée **dans la carte** : « Le plan n'a pas été
  remplacé : le fichier pèse 7,2 Mo, au-delà de 5 Mo. Le plan actuel reste en ligne. Rien n'est
  perdu : … ».
- Succès : `alert` neutre `CircleCheck` « Plan remplacé. Le nouveau plan est visible dès maintenant sur
  /voirie ; l'ancien a été effacé. », nouvel aperçu et nouvelle ligne `meta`.
- Sans plan (C2) : « Aucun plan déposé. La page publique n'en montre pas tant que vous n'en avez pas
  déposé un. » + `file-upload` « Déposer le plan ».

### E — Bureau : ajouter / modifier (`/bureau/voirie/nouveau`, `/bureau/voirie/{id}`)

- Une **page**, pas un `dialog` (quatre champs, limite de deux au §2.1). `breadcrumb` « Voirie › … »,
  `h1` « Ajouter un chemin ou un portail » / « Modifier « {nom} » », `meta` « visible sur /voirie dès
  son enregistrement, à la fin de sa liste » (création) ou « En ligne sur /voirie, chemin 2 sur 6 »
  (modification). Colonne `max-w-[68ch]`, une `card` formulaire :
  1. **Type** — `radio-group` « Chemin » / « Portail » (deux options), « Chemin » coché par défaut ; aide
     « Un chemin s'affiche dans la liste « Chemins », un portail dans « Portails » » ; en modification,
     « Passer en « Portail » le place à la fin de la liste des portails. »
  2. **Nom** — `input` + compteur (plafond proposé 80), aide avec deux exemples fictifs.
  3. **Statut** — `select` « Choisissez… » (plus de trois options), aide qui renvoie à « Statuts de la
     voirie ».
  4. **Message — Facultatif** — `textarea` + compteur (plafond proposé 500), aide « Ce que les membres
     et les visiteurs doivent savoir, par exemple « Rénovation prévue le 12 janvier 2027 ». Les retours
     à la ligne sont conservés. »
- Boutons : `default` « Ajouter à la liste » / « Enregistrer les modifications », `outline` « Annuler »
  (côte à côte 48 px ; empilés 56 px en mobile, le principal en premier).
- Erreurs (E2) : résumé `destructive` 2 px ancré, focus à la soumission, liens d'ancrage ; bordure 2 px
  et message sous le champ ; compteur en `--destructive-text` au dépassement seulement, avec « 23
  caractères de trop. ». Enregistrement : « Enregistrement… », largeur conservée.
- Retour sur la liste : `alert` neutre `CircleCheck` ancrée sous le titre (« « Impasse des Fougères »
  enregistrée, statut « À réparer ». Visible dès maintenant sur /voirie, en position 3 sur 6 des
  chemins. »). Pas de toast.
- Suppression (E3) : `outline` « Supprimer « {nom} » » sous un filet, à 32 px du formulaire, jamais à
  côté du bouton principal ; `alert-dialog` « Supprimer « Chemin du Moulin-Bas » ? Il disparaît de la
  page /voirie avec son statut et son message. Les autres chemins gardent leur ordre. Cette action est
  définitive. », bouton `destructive` « Supprimer le chemin » / « Supprimer le portail ».
- Aucun statut (E4) : `alert` neutre `Info` fond `muted` qui renvoie à l'écran F ; le `select` dit
  « Aucun statut disponible » ; une soumission rend l'erreur du champ.

### F — Bureau : statuts de la voirie (réutilisé, non redessiné)

`/bureau/voirie/statuts` rend **`ReportCategoriesManager`** tel quel (s10, repris par s23, s31, s35a),
sur un domaine `association_category` propre à la voirie : namespace de textes sur le patron de
`BureauClassifiedAdCategoriesPage` (« Statuts de la voirie », « Ajouter un statut », vide « Aucun statut.
Un chemin ou un portail en porte toujours un : créez-en un, par exemple « Bon état ». »),
`showRoutingEmail={false}` (`dialog` à un seul champ « Nom », 40 caractères), `showUsageCount` (nombre de
chemins et portails qui portent le statut), « n sur 10 possibles », 11ᵉ refusé en `alert` `destructive`,
suppression par `alert-dialog` qui dit combien d'éléments le portent. Accès : « Gérer les statuts » (C)
et le lien d'aide du champ Statut (E). Pas d'entrée de barre propre.

## Mockup

`docs/designs/s34-module-voirie.html` — référence visuelle, **14 planches**, chaque cadre ordinateur
suivi du même contenu en cadre mobile 390 px (copie automatique, mise en page par requêtes de conteneur).
**Ne pas copier en production** : l'exécution construit avec les vrais composants (`<SortableList />`,
`file-upload`, `progress`, `alert`, `alert-dialog`, `ReportCategoriesManager`…). Le plan dessiné est un
schéma neutre, pas une carte. Polices depuis Google Fonts, comme les autres maquettes.

| Puce | Écran                   | État                                                              |
| ---- | ----------------------- | ----------------------------------------------------------------- |
| A    | Points d'entrée         | Entrée de barre (actif) ; module désactivé (note)                 |
| B1   | Page publique           | Remplie (succès de lecture) : plan, chemins, portails             |
| B2   | Page publique           | Vide ; partielle (sans plan, sans portail)                        |
| B3   | Page publique           | Chargement et erreur : non dessinés, raison écrite                |
| C1   | Bureau — liste          | Remplie : plan + deux listes ordonnables                          |
| C2   | Bureau — liste          | Vide (module tout juste activé)                                   |
| C3   | Bureau — liste          | Chargement (`skeleton`), puis erreur de lecture                   |
| C4   | Bureau — liste          | Succès d'enregistrement, après déplacement (annulation), ordre non enregistré |
| D    | Bureau — plan           | Envoi en cours, échec, succès                                     |
| E1   | Bureau — formulaire     | Vierge                                                            |
| E2   | Bureau — formulaire     | Erreurs (nom vide, message trop long), enregistrement en cours    |
| E3   | Bureau — formulaire     | Modification, puis `alert-dialog` de suppression                  |
| E4   | Bureau — formulaire     | Vide : aucun statut disponible                                    |
| F    | Bureau — statuts        | Note : écran réutilisé                                            |

## Reused components (from the design system)

- `card` — cartes du bureau (plan, chemins, portails, formulaire) ; bordure 1 px sans ombre.
- `<SortableList />` (§2.4) — deux instances, poignée + « Monter / Descendre » de premier rang, rang écrit,
  annulation 10 s ancrée sous la liste, `aria-live="polite"`.
- Image de contenu (§3.9) — plan public, plafond 520 px, bandeau `muted`, jamais rognée ; aperçu réduit
  dans la carte du bureau.
- `file-upload` (§2.1) et `progress` indéterminée — dépôt et remplacement du plan.
- `form`, `label`, `radio-group` (type), `input` + compteur (§3.9), `select` (statut), `textarea` +
  compteur.
- `badge` — statut, **une seule forme neutre** pour toutes les valeurs (contour `border`, texte
  `foreground`, sans point ni couleur) : voir manque 1.
- `button` — un seul `default` par écran ; `outline` ailleurs ; `destructive` seulement dans
  l'`alert-dialog`. 48 px, 56 px en mobile, 44 px pour « Monter / Descendre / Modifier » des lignes.
- `alert` — neutre `CircleCheck` (succès), neutre `Info` fond `muted` (aucun statut), `destructive` 2 px
  (résumé d'erreurs, lecture, ordre, téléversement). `alert-dialog` (suppression).
- `skeleton` (listes seules), `breadcrumb`, `sidebar` + `sheet`, `<AssociationMark />`.
- `ReportCategoriesManager` (s10/s23/s31/s35a), `showRoutingEmail={false}`, `showUsageCount`.
- `BureauAccessDenied` (s59) pour un membre du bureau privé du droit : existant, non dessiné.
- Icônes : `GripVertical`, `ArrowUp`, `ArrowDown`, `CircleCheck`, `CircleAlert`, `Info`, `Menu`. Aucune
  icône nouvelle.

## States

- **A** : entrée active ; module désactivé → rien (note).
- **B (public)** : rempli (B1) · vide et partiel (B2). **Chargement : aucun** — rendu serveur d'une lecture
  publique cachée. **Erreur : aucune forme propre** — un échec n'est jamais montré au visiteur (§8) ; un
  plan sans fichier est omis, une lecture en échec relève de la page d'erreur du gabarit public existant.
- **C (bureau)** : rempli (C1) · vide (C2) · chargement et erreur (C3) · succès, déplacement, échec de
  l'ordre (C4). Accès refusé : `BureauAccessDenied` existant.
- **D (plan)** : sans plan (C2) · envoi en cours · échec · succès.
- **E (formulaire)** : vierge (E1) · erreurs et enregistrement (E2) · modification et suppression (E3) ·
  vide = aucun statut (E4). Un élément supprimé entre-temps renvoie sur la liste avec une `alert`
  `destructive` (forme C3), non dessinée.
- **F** : ceux de `ReportCategoriesManager`, inchangés.

## Design system gaps

Aucun composant, token, couleur ni espacement inventé. Besoins non couverts, composés au plus près de
l'existant — **à arbitrer au plan, pas comblés ici** :

1. **Statut d'état d'un objet (non workflow), aux libellés administrés.** Le §3.10 ne connaît que les
   statuts de workflow, dont la forme dépend de l'étape (`secondary`, `outline` + point, `outline`
   atténué). Ici, l'arbitrage interdit toute sémantique codée sur un libellé que le bureau peut renommer :
   **une seule forme pour toutes les valeurs**, le `badge` `outline` texte `foreground`, sans point ni
   couleur. À inscrire au §3.10 comme « statut administrable ».
2. **Plan plus haut que 520 px.** Un plan de voirie détaillé, souvent en portrait, devient illisible
   contenu dans 520 px (§3.9 plafonne la hauteur ; la galerie seule s'agrandit, et la carte interactive
   est exclue). Proposition dessinée en pointillé : un **lien texte « Ouvrir le plan en taille réelle »**
   (poids écrit) vers le fichier lui-même, dans le même onglet. À trancher : lien, `dialog` d'agrandissement
   (manque « visionneuse » du §9), ou rien.
3. **Liste publique en sections ordonnées à la main.** Plus proche : la liste publique groupée par
   catégorie (§3.10, s35a), mais en cartes et triée par nom. Composé ici en **deux sections `h2`** sur la
   colonne de lecture, sans carte, éléments séparés par un filet, dans l'ordre du bureau. À verser au
   §3 si retenu.
4. **Deux `<SortableList />` sur une même page.** Le §2.4 décrit une liste ; deux listes indépendantes
   posent la portée de la bande d'annulation (une par liste, dessinée sous la liste concernée) et de
   l'annonce `aria-live`. À préciser au §2.4.
5. **Entrée « Voirie » de la barre du bureau** — item sans icône du groupe « Le site », après « Analyses
   d'eau » : à inscrire avec les autres entrées. **Première entrée filtrée par module dans « Le site »**,
   et premier filtrage d'une **entrée libre du menu public** par module : prolongement de « une entrée
   n'apparaît qu'avec son module » (§2.1) au menu public, à écrire.

## Décisions à arbitrer au plan

1. **Message facultatif** (proposé) : un « Bon état » n'a rien à dire. Plafonds proposés : nom 80,
   message 500 caractères.
2. **Ordre des statuts dans le `select`** : celui du gestionnaire de catégories (ordre des noms : « À
   remplacer, À réparer, Bon état, Fait, Travaux en cours »), ou l'ordre de création des statuts de départ.
3. **Supprimer un statut porté par des éléments** : refus tant qu'il sert, ou report sur un autre statut —
   l'`alert-dialog` de F le dit dans les deux cas.
4. **Retirer le plan sans le remplacer** : non dessiné (la story ne le demande pas). S'il est retenu :
   `outline` « Retirer le plan » sous l'aperçu + `alert-dialog`.
5. **Date de mise à jour publique** d'un élément : non affichée (une date utile s'écrit dans le message).
6. **Description du plan** déduite (« Plan des voiries de {association} ») plutôt que saisie : proposée,
   comme la photo du bureau (s06).
7. **Plafond de poids du plan** : 5 Mo, celui des images de contenu ; un plan scanné peut le dépasser (trap
   15 de la recherche). La consigne écrit la limite réellement appliquée.
