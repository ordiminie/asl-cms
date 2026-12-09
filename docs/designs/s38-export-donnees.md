# Design — Story s38-export-donnees

> Conçu le 2026-12-09, chemin **agent** (`/ks-design --agent`). Source visuelle unique :
> `docs/design-system.md`. Contexte de code : `docs/research/s38-export-donnees.md` (§10 UI, ancrages,
> questions ouvertes 7, 8, 9, 11, 12, 16). Modèles : `/bureau/droits` (s37b) pour la page, s59 pour le
> refus, s26/s52 (§3.13) pour l'état d'un traitement en arrière-plan.
>
> **Mode clair uniquement** ([ADR 033](../decisions/033-mode-clair-seul.md)). Aucune version sombre.

Contrôle visuel : fait le 2026-12-09 à 1280 et 390 px

(Chromium headless de Playwright, bibliothèques système chargées depuis un sysroot du scratchpad ;
aucun débordement horizontal à 1280 ni à 390 px, `scrollWidth` = largeur de la fenêtre ; six planches
relues dans les deux largeurs ; aucune correction nécessaire.)

## Périmètre du design

Un seul écran : **« Export des données »**, dans l'espace bureau, pour la présidence (et le Bureau si
la présidence lui ouvre le droit). Ordinateur 1 280 px et mobile 390 px. Données fictives : « Rives
Vertes » (RV, teinte 195).

Hors périmètre : l'email de notification « archive prête » (si ce canal est retenu, son gabarit suit
§5.1 et §5.5 du design system, patron `sendInvoiceStatusAlertEmailService`), le contenu du README,
l'export individuel d'un membre (s40).

## Screen(s)

### Place dans le back-office

- Route proposée **`/bureau/export`** (nom à fixer au plan), tenant résolu par le domaine (ADR 003).
- Entrée de barre latérale **« Export des données »**, groupe « L'association », **après « Droits par
  rôle »**, sans icône (comme les autres entrées du groupe), gardée par la nouvelle action du registre
  (`NAV_GROUPS`, `actionId`). Absente pour qui n'a pas le droit (filtrage s37a).
- Fil d'Ariane « Association › Export des données », comme `/bureau/droits`.
- Gabarit de `bureau/droits/page.tsx` : colonne `max-w-[1040px]`, `px-4 sm:px-8`, `gap-8`.

### En-tête

`h1` « Export des données » (serif 34 px), puis une phrase `muted-foreground` : « Téléchargez une
archive de toutes les données de votre association : pour en garder une copie, changer d'outil ou
répondre à une demande de portabilité. Son contenu est détaillé plus bas. »

### Carte 1 — « Votre export » (l'état, l'action)

Première carte, parce qu'elle porte l'action. `card`, titre `h3` 20 px « Votre export » suivi du
`badge` d'état sur la même ligne. Corps selon l'état (voir « States ») :

- paires libellé / valeur en `dl` (forme « Compteur » de §3.13 : libellé `meta`, valeur `data`
  17 px ; 4 colonnes en ordinateur, 2 entre 640 et 1 023 px, **une paire par ligne** sous 640 px) :
  « Demandé le », « Par » (texte), « Prête le », « Taille », « Disponible jusqu'au », « Échec le » ;
- une phrase ou une `alert` ;
- la rangée d'actions (un seul bouton `default` ; sous 640 px, boutons pleine largeur 56 px empilés).

Dates en `jj/mm/aaaa à hh:mm` (§3.6, back-office). Taille en Mo/Go écrite (« 248 Mo »). Nom de
fichier sans donnée nominative (piège 13 de la recherche), proposé : `export-donnees-AAAA-MM-JJ.zip`.

### Carte 2 — « Ce que contient l'archive » (statique)

Toujours rendue, y compris pendant le chargement de l'état :

- « Un fichier ZIP qui contient : » puis une liste à puces — un tableau CSV par type de donnée, encodé
  en UTF-8, qui s'ouvre dans un tableur ; un fichier JSON pour les contenus structurés (pages et leurs
  blocs, menu) ; les fichiers d'origine des documents, du logo et du favicon ; un README qui décrit
  chaque fichier et chacune de ses colonnes.
- Les six familles du critère, une ligne chacune (libellé en 600, filet gauche 2 px `border`, forme du
  « plan écrit » de §3.13) : **Propriétaires**, **Contenus du site**, **Documents**, **Campagnes**,
  **Messages reçus**, **Configuration** (texte exact dans la maquette, vocabulaire de la barre latérale).
- « S'y ajoutent les données des modules de votre association, comme la voirie ou les petites
  annonces. » — formulation **générique** : l'écran n'énumère pas les modules en dur (critère 9), il
  les cite en exemple. Le libellé exact dépend de la question 12 (voir plus bas).
- En `meta` : « L'archive contient les données personnelles de tous les propriétaires. Conservez-la
  dans un endroit sûr et ne la transmettez qu'à qui en a besoin. » Pas d'icône `Lock` : elle est
  réservée au marqueur « Espace personnel » (§3.4).

Les mots « CSV », « JSON », « ZIP », « README » sont gardés : ils sont exigés par le critère 1 et c'est
ce qu'une demande de portabilité vérifie ; chacun est accompagné de ce qu'il permet (« s'ouvre dans un
tableur »). Ce n'est pas du jargon d'interface au sens de §3.6.

### Mobile (390 px)

Barre latérale en tiroir (`sheet`) sous 1 024 px, en-tête 64 px avec `<AssociationMark />` et le bouton
`outline` « Menu ». Une colonne, marges 16 px, cartes à 16 px de padding, paires une par ligne, boutons
pleine largeur 56 px. Même contenu, mêmes états.

## Mockup

`docs/designs/s38-export-donnees.html` — référence visuelle, **6 planches**, chacune en cadre ordinateur
puis cadre mobile 390 px. **Ne pas copier en production** : l'exécution construit l'écran avec les
vrais composants (`card`, `badge`, `button`, `alert`, `skeleton`, `breadcrumb`, `BureauAccessDenied`).
Les valeurs **soulignées en pointillé** dans la maquette (« nous vous préviendrons », « Disponible
jusqu'au ») dépendent d'une règle non décidée : représentées, pas tranchées.

| Planche | Contenu                                                             | État du contrat |
| ------- | ------------------------------------------------------------------- | --------------- |
| A       | Jamais exporté : « Aucun export pour l'instant. » + « Lancer un export » | vide            |
| B       | Juste après le clic : succès « Export demandé. », badge « En préparation » | chargement      |
| C       | Archive prête : date, taille, fichier, « Télécharger l'archive »    | nominal         |
| D       | Échec de la préparation : `alert` destructive, « Relancer un export » | erreur          |
| E       | Ouverture de la page : la carte d'état en skeleton                  | chargement      |
| F       | Membre du Bureau sans le droit : refus de s59                       | refus           |

## Reused components (from the design system)

- `sidebar` (via `BureauSidebar`, filtrée par droits) + `<AssociationMark />` ; `sheet` sous `lg`.
- `breadcrumb` (2ᵉ niveau du back-office).
- `card` (deux), bordure 1 px sans ombre.
- `badge` — `secondary` « En préparation » (en cours), `outline` texte `muted-foreground` « Prête »
  (terminé), `destructive` « En échec » : la composition « États d'un envoi » de §3.13.
- `dl` de paires — forme « Compteur » de §3.13 (pas de composant « statistique »).
- `button` — `default` unique par état (« Lancer un export », « Télécharger l'archive » avec `Download`
  20 px, « Relancer un export ») ; `outline` « Lancer un nouvel export » ; chargement au clic :
  « Lancement… », désactivé, largeur conservée (§2.1).
- `alert` neutre + `CircleCheck` `primary`, `role="status"` — succès du lancement (§3.2).
- `alert` destructive 2 px + `AlertTriangle`, `role="alert"` — échec (§3.2, §3.9).
- `skeleton` — fallback du `<Suspense>` de la carte d'état (voir manque 2).
- `BureauAccessDenied` namespace `BureauActionDenied` — refus de s59, texte inchangé.

## States

- **Vide** (A) — « Aucun export pour l'instant. » + phrase `meta` : « La préparation se fait en
  arrière-plan et peut prendre plusieurs minutes. Vous pourrez quitter cette page : nous vous
  préviendrons quand l'archive sera prête. » + bouton `default` « Lancer un export ».
- **Chargement**
  - Au clic (A → B) : bouton « Lancement… » désactivé, largeur conservée.
  - Export en préparation (B) : `alert` de succès en tête juste après le lancement (« Export demandé.
    Vous pouvez quitter cette page ou continuer à travailler : nous vous préviendrons quand l'archive
    sera prête. »), qui disparaît au rechargement ; carte : badge « En préparation », « Demandé le »,
    « Par » (nom de la personne qui a lancé), « L'archive se prépare en arrière-plan. Le site reste
    disponible pendant ce temps. » (critère 11). **Aucune barre de progression** : la source ne compte
    rien (§2.1, pas de pourcentage inventé). Bouton « Lancer un export » visible mais désactivé +
    « Un export est déjà en préparation. » — **à confirmer** (question 8).
  - Ouverture de la page (E) : en-tête et carte 2 rendus ; carte d'état en skeleton,
    `aria-busy="true"`, aucun bouton tant que l'état n'est pas lu.
  - Rafraîchissement de l'état pendant que la page est ouverte : non dessiné (rechargement manuel en
    V1, ou rafraîchissement périodique) — à décider au plan.
- **Erreur**
  - Préparation échouée (D) : badge « En échec », « Demandé le », « Échec le », `alert` destructive :
    « L'export n'a pas pu être préparé. Aucune archive n'a été produite. Vos données n'ont pas été
    modifiées : rien n'est perdu. Relancez l'export ; si l'échec se répète, prévenez l'équipe
    technique de la plateforme. » + `default` « Relancer un export ».
  - Lancement refusé par le serveur (Server Action en échec) : même `alert` en tête de page,
    « L'export n'a pas pu être lancé. Aucun export n'a été demandé. Réessayez dans un instant. » ; la
    carte reste dans son état précédent. Décrit dans la note de la planche D.
- **Nominal / succès** (C) — badge « Prête », « Demandé le », « Prête le », « Taille »,
  « Disponible jusqu'au » (si une durée est décidée), nom du fichier, `default` « Télécharger
  l'archive » (lien vers la route authentifiée en flux, jamais un chemin de fichier), `outline`
  « Lancer un nouvel export ».
- **Refus** (F) — membre du Bureau sans l'action : `BureauActionDenied` (s59), barre conservée sans
  l'entrée, aucune donnée de l'écran.

## Design system gaps

Aucun composant ni token inventé. Trois points, **non comblés ici** :

1. **État d'un traitement en arrière-plan hors envoi d'email.** La composition de §3.13 (« États d'un
   envoi » : `secondary` en cours, `outline` terminé, `destructive` en échec) est réemployée pour un
   export ; elle mérite d'être inscrite comme forme générale (« état d'une tâche de fond »), avec les
   libellés « En préparation », « Prête », « En échec ». Même remarque que le « plan écrit d'un envoi
   du système » (s42b).
2. **`skeleton` sur une carte d'état.** §2.1 réserve le `skeleton` aux listes et tableaux. La carte
   « Votre export » n'est ni l'un ni l'autre, mais doit attendre une lecture derrière `<Suspense>`.
   Alternatives : skeleton (dessiné), ou fallback `null` / phrase « Lecture de l'état… ». À trancher.
3. **Nouvelle entrée « Export des données »** de la barre du bureau — item sans icône du groupe
   « L'association », après « Droits par rôle » : à inscrire avec les autres entrées du groupe (même
   manque que « Invitations », « Documents nominatifs », « Modèles de documents »).

## Points à confirmer au plan

Règles métier **non décidées** que l'écran représente de façon neutre (questions de la recherche) :

1. **Durée de conservation de l'archive** (Q7, ADR 010 : paramètre, pas constante) — la paire
   « Disponible jusqu'au » n'existe que si une durée est retenue ; si elle l'est, prévoir l'état
   **« Archive expirée »** (badge `outline`, « L'archive du jj/mm/aaaa a été supprimée. » + « Lancer
   un export »), non dessiné.
2. **Canal de notification** (Q11) — l'écran dit seulement « nous vous préviendrons ». Si c'est un
   email (`board_notification`, reportable au lendemain quand le budget du jour est épuisé), la phrase
   devient « nous vous enverrons un email » et le report éventuel doit pouvoir s'écrire. Destinataire :
   le demandeur seul ou toutes les présidences. Le lien de l'email pointe vers cet écran (session
   requise), jamais vers le fichier.
3. **Un seul export à la fois** (Q8) — maquette : bouton désactivé pendant la préparation. Autre
   option : bouton masqué. Et **un nouvel export remplace-t-il l'archive prête** ? La maquette montre
   « Lancer un nouvel export » sans le dire ; si oui, ajouter la phrase « L'archive actuelle sera
   remplacée. » (pas d'`alert-dialog` : rien d'irréversible tant que la nouvelle n'est pas prête, à
   vérifier).
4. **Suivi de l'état** (Q9) — l'écran suppose un état lisible (demandé / en préparation / prête /
   échec, avec demandeur, dates, taille) : table d'état ou équivalent.
5. **Modules désactivés** (Q12) — la phrase « S'y ajoutent les données des modules de votre
   association » est vraie dans les deux lectures ; à préciser si les modules désactivés sont exclus.
6. **Qui peut déclencher** (Q16) — dessiné : présidence par défaut, Bureau si le droit lui est ouvert ;
   « Par » affiche le nom de la personne. Libellé de l'action dans la matrice (`BureauPermissionsPage.
   actions.<id>.label`), proposition « Exporter les données de l'association ».
7. **Nom de route** (`/bureau/export` proposé) et **nom du fichier** (`export-donnees-AAAA-MM-JJ.zip`
   proposé, sans nom de personne).
