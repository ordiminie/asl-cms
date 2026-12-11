# Design — Story s40-export-membre

> Conçu le 2026-12-10, chemin **agent** (`/ks-design --agent`). Source visuelle unique :
> `docs/design-system.md`. Contexte : `docs/research/s40-export-membre.md` (§4 points d'entrée UI,
> questions 1 à 3, 7 à 9, « Arbitrages rendus » du 10/12/2026). Patron : s38
> (`docs/designs/s38-export-donnees.md`, formes versées au §3.23) et ses composants
> `data-export-status-card`, `data-export-status-skeleton`, gabarit `data-export-ready-email.tsx`.
>
> **Mode clair uniquement** ([ADR 033](../decisions/033-mode-clair-seul.md)). Seul l'email a sa
> jumelle sombre forcée (§5.2).

Contrôle visuel : fait le 2026-12-10 à 1280 et 390 px

(Chromium headless de Playwright, bibliothèques système chargées depuis un sysroot du scratchpad ;
`scrollWidth` = largeur de la fenêtre dans les deux largeurs, aucun cadre en débordement ; 16
planches relues dans les deux largeurs. Une passe de correction : dates du tableau d'historique qui
se coupaient en ordinateur (`nowrap`), objet de l'email du bureau ramené sous 60 caractères.)

## Périmètre du design

Trois surfaces, rien d'autre :

1. la carte **« Copie de mes données »** de l'espace membre (`/dashboard`, `MemberSpace`) ;
2. la carte **« Copie des données »** de la fiche d'un propriétaire côté bureau
   (`/bureau/proprietaires/[id]`, `MemberProfileDetail`), avec le dialog « Marquer comme remise » ;
3. l'email **« copie prête »**, en deux textes (membre, bureau).

Hors périmètre : le contenu du README et de l'archive (moteur, registre de portée), la route de
téléchargement (pas d'écran), le libellé de l'action dans la matrice des droits (texte seul), un
écran pour une fiche close (plus de session : la demande passe par le bureau, carte 2).

Données fictives : « Rives Vertes » (RV, teinte 195), aujourd'hui = 10/12/2026, conservation
7 jours (paramètre `export.archive_retention_days` de s38 — recherche, question 6).

## Screen(s)

### 1. Espace membre — carte « Copie de mes données »

- **Place** : dernière carte métier de l'espace, juste avant la carte de sécurité, dans les états
  « complet » et « sans parcelle » (jamais pour un compte sans fiche ni accès). Gabarit des cartes
  membres : `Card` `px-4 py-6 sm:px-6`, titre `h2` serif 20 px ; colonne `max-w-[1000px]`, en-tête
  de §3.12, marqueur « Espace personnel » (§3.4) inchangé. Lue derrière son propre `<Suspense>`.
- **Corps (état vide)** :
  - ce que contient la copie, en `body` : « Obtenez une copie de tout ce que l'association conserve
    sur vous : coordonnées, parcelles et relevés d'eau, factures, documents, questions au bureau,
    signalements, campagnes reçues. » ;
  - le format, en `meta` : « Un fichier ZIP : des tableaux qui s'ouvrent dans un tableur (CSV), vos
    documents d'origine, et un fichier README qui explique chaque tableau. » (« CSV », « ZIP »,
    « README » gardés comme en s38, chacun avec ce qu'il permet) ;
  - **les fiches couvertes** (critère 3), forme du « plan écrit » (§3.13, filet gauche 2 px) :
    « Elle couvre vos 2 terrains : » puis une ligne par fiche dont le compte est l'adresse
    titulaire — nom de la fiche, parcelles en `data`. Une fiche **en délai après la vente** porte
    « vendue le jj/mm/aaaa : seulement les données d'avant la vente » (arbitrage du 10/12, ADR 075
    §5). Une seule fiche : « Elle couvre votre terrain : … » ;
  - **le fil s24** (critère 2), `alert` neutre fond `muted` + `Info` : « Les notes et échanges que
    le bureau consigne sur votre fiche n'y figurent pas. Pour les obtenir, adressez-vous au
    bureau : écrire au bureau. » (lien vers la page Contact). Rendue dans les états vide, en
    préparation et prête ;
  - `meta` : « La préparation peut prendre quelques minutes. Nous vous enverrons un email quand
    votre copie sera prête. » ;
  - bouton `outline` « Demander ma copie » (toutes les actions des cartes de l'espace sont
    `outline` ; aucune carte n'est l'action attendue de l'écran).
- **Proche** (adresse supplémentaire sur la fiche d'un parent, titulaire de rien — recherche,
  question 9 et piège 1) : la phrase d'ouverture devient « … ce que l'association conserve sur
  votre compte … », et l'`alert` `muted` + `Info` remplace la liste des fiches et la mention s24 :
  « Votre adresse est une adresse supplémentaire sur la fiche de {titulaire}. Votre copie
  contiendra seulement les données de votre compte : votre nom, votre adresse email, vos
  invitations et connexions. Les données de cette fiche s'obtiennent par sa titulaire, ou auprès du
  bureau : écrire au bureau. » Compte mixte (titulaire d'une fiche, proche sur une autre) : la
  liste des fiches couvertes, puis cette phrase pour l'autre fiche.
- **Paires d'état** (`dl`, forme « Compteur » de §3.13 ; 4 colonnes, 2 sous 1 024 px, une par ligne
  sous 640 px) : « Demandée le », « Prête le », « Taille », « Disponible jusqu'au »,
  « Téléchargée le » (après le premier téléchargement), « Échec le ». Dates `jj/mm/aaaa à hh:mm`.
  Fichier sans donnée nominative : `copie-donnees-AAAA-MM-JJ.zip`.

### 2. Espace bureau — fiche d'un propriétaire, carte « Copie des données »

- **Place** : dernière carte de la fiche, **après « Notes et échanges »** (la copie les contient).
  Gabarit `DetailCard` : titre `h2` serif 24 px. **Non rendue** sans le droit de produire la copie
  (action à créer, recherche question 5), comme « Notes et échanges » sans `member.note.manage`.
- **Corps** :
  - intro : « Pour un membre qui demande ses données par courrier ou en personne, avec ou sans
    compte. La copie est complète : elle contient aussi les notes et échanges du bureau sur cette
    fiche. » ;
  - couverture : « Le compte titulaire de cette fiche réunit aussi : {fiche} (parcelle n). La copie
    couvrira les deux fiches. » (recherche, question 8 — **non arbitrée**, voir plus bas) ; fiche sans
    compte : « Cette fiche n'a pas de compte : la copie couvre cette fiche seule. » ;
  - section « Nouvelle demande » (titre 17 px / 600, sous un filet) : champ date **« Demande reçue
    le »** (§3.9 : saisie au clavier, pré-rempli à aujourd'hui, jamais dans le futur — arbitrage du
    10/12 ; aide « Date de réception du courrier ou de la visite : le délai légal court à partir de
    ce jour. »), puis `radio-group` **« Reçue par »** : « Courrier » / « En personne » (vocabulaire
    des canaux du fil s24 ; à confirmer au plan), bouton `outline` « Produire la copie complète »,
    puis `meta` « Vérifiez l'identité du demandeur avant de lui remettre la copie. » Le formulaire
    n'est pas rendu pendant une préparation ;
  - paires d'état : « Demande reçue le » (date seule, saisie), « Reçue par », « Enregistrée le »
    (`jj/mm/aaaa à hh:mm`, date d'enregistrement conservée à côté — arbitrage du 10/12), « Par »
    (membre du bureau), « Prête le », « Taille », « Disponible jusqu'au », « Remise le », « Remise »
    (mode), « Échec le » ;
  - copie prête : deux `outline` — « Télécharger la copie » (`Download`) et « Marquer comme
    remise » ; `meta` : « Le délai légal court jusqu'à la remise au membre. Une fois la copie
    remise, par courrier ou en main propre, enregistrez-en la date. » ;
  - **« Historique des demandes »** (critère 7, preuve du délai) : `table` du bureau, de la plus
    récente à la plus ancienne, colonnes **Demande reçue le** (`data`) · **Canal** (« Courrier »,
    « En personne », « En ligne, par le membre ») · **Prête le** (`data`) · **Remise le** (`data`
    + `meta` « en main propre » / « par courrier » / « téléchargée » pour une copie en ligne) ·
    **État** (`badge`). Aucune action par ligne. Les demandes en ligne de la fiche y figurent :
    leur remise est le premier téléchargement par le membre. Cartes empilées sous 640 px (§3.5),
    25 lignes par page (10 sous 640 px), « Précédent / Suivant » écrits s'il y en a plus. Vide :
    « Aucune demande enregistrée pour cette fiche. » (l'action qui comble est le formulaire juste
    au-dessus).
- **Dialog « Marquer la copie comme remise »** (deux champs, limite de §2.1) : `meta` « Copie
  demandée le 08/12/2026 par courrier. », champ date « Remise le » (pré-rempli à aujourd'hui ; ni
  après aujourd'hui, ni avant la date de réception — aide écrite), `radio-group` « Remise » : « Par
  courrier » / « En main propre » (à confirmer). `default` « Enregistrer la remise », `outline`
  « Annuler », Échap ferme ; ancré en bas sous 640 px, boutons 56 px empilés, principal d'abord
  (§3.11). Pas d'`alert-dialog` : rien n'est supprimé.

### 3. Email « copie prête »

Gabarit de s38 (`data-export-ready-email.tsx` : en-tête accent + filet `accent-solid`, corps, pied
`muted`), **plus un bouton en table doublé de l'URL en clair** (§5.1). Le lien mène à un écran,
session requise, jamais au fichier (recherche, piège 12). Pied de forme transactionnelle (§5.4).

- **Membre** (copie en ligne) — objet « ASL {nom} — votre copie de données est prête »,
  pré-en-tête « Elle se télécharge depuis votre espace membre jusqu'au jj/mm/aaaa » ; titre « Votre
  copie de données est prête » ; date de la demande, comment la télécharger, date d'expiration,
  rappel du fil s24 obtenu auprès du bureau ; bouton « Ouvrir mon espace » → `/dashboard` ; pied
  « Cet email vous est envoyé parce que vous avez demandé une copie de vos données sur le site de
  {nom}. »
- **Bureau** (copie produite par le bureau, envoyée au membre du bureau qui l'a demandée —
  recherche, question 7) — objet « ASL {nom} — copie des données de {membre} prête » ; corps : date
  et canal de la demande, téléchargement depuis la fiche jusqu'au jj/mm/aaaa, rappel d'enregistrer
  la remise ; bouton « Ouvrir la fiche » ; pied « … parce que vous avez produit une copie des
  données d'un membre sur le site de {nom}. »
- Jumelles sombres de §5.2 (`#171A1E`, `#E8EBEF`, `#9DA6AE`, `#2063B0`, `#8CC3FC`) ; l'en-tête
  accent peut être sacrifié. Report au lendemain par le budget d'envoi (s52) : l'écran n'en dit
  rien, la carte dit « Prête » dès que l'archive l'est.

### Mobile (390 px)

Espace membre : en-tête §3.12 (nom sur deux lignes, « Se déconnecter » 56 px), marges 16 px,
cartes 16 px de padding, paires une par ligne, boutons pleine largeur 56 px. Bureau : barre en
tiroir (`sheet`) sous 1 024 px, champs date 56 px / 18 px, historique en cartes empilées, dialog
ancré en bas. Email : colonne unique qui se resserre, marges 20 px. Même contenu, mêmes états.

## Mockup

`docs/designs/s40-export-membre.html` — référence visuelle, **16 planches** (chaque planche d'écran
en cadre ordinateur puis cadre mobile 390 px ; emails en clair 600, sombre forcé 600, et 390 pour le
membre). **Ne pas copier en production** : l'exécution construit avec les vrais composants
(`card`, `badge`, `button`, `alert`, `skeleton`, `table`, `dialog`, `radio-group`, le champ date de
§3.9, `breadcrumb`, gabarit email de s38). Les blocs en tirets résument les cartes existantes ;
les valeurs soulignées en pointillé dépendent d'un point à confirmer.

| Planche | Contenu                                                                      | État du contrat |
| ------- | ---------------------------------------------------------------------------- | --------------- |
| M1      | Membre titulaire de 2 fiches (dont une en délai après vente), aucune copie   | vide            |
| M2      | Proche, adresse supplémentaire sur la fiche de sa mère                       | vide (variante) |
| M3      | Juste après la demande : « Demande enregistrée. », badge « En préparation »  | chargement      |
| M4      | Copie prête : paires, fichier, « Télécharger ma copie »                      | succès          |
| M5      | Préparation échouée : `alert` destructive, « Demander de nouveau »           | erreur          |
| M6      | Ouverture de l'espace : carte en skeleton                                    | chargement      |
| B1      | Fiche sans demande : formulaire, couverture multi-fiches, historique vide    | vide            |
| B2      | Fiche sans compte, date de réception dans le futur                           | erreur (saisie) |
| B3      | Juste après « Produire la copie complète » : demande tracée, en préparation  | chargement      |
| B4      | Copie prête, pas encore remise : télécharger / marquer comme remise          | succès          |
| B5      | Dialog « Marquer la copie comme remise »                                     | saisie          |
| B6      | Copie remise : « Remise enregistrée. », historique avec une demande en ligne | succès          |
| B7      | Préparation échouée, demande conservée, « Relancer la copie »                | erreur          |
| B8      | Ouverture de la fiche : carte en skeleton                                    | chargement      |
| E1      | Email au membre : clair, sombre forcé, 390 px                                | —               |
| E2      | Email au membre du bureau : clair, sombre forcé                              | —               |

## Reused components (from the design system)

- `card` — gabarit des cartes membres (titre serif 20 px) et `DetailCard` du bureau (serif 24 px).
- `badge` — états d'une tâche de fond (§3.23) : `secondary` « En préparation », `outline` texte
  `muted-foreground` « Prête », « Expirée », « Remise » (voir manque 1), `destructive` « En échec ».
- `dl` de paires — forme « Compteur » de §3.13.
- Plan écrit à filet gauche 2 px (§3.13) — la liste des fiches couvertes.
- `alert` neutre `CircleCheck` `role="status"` — succès (§3.2) ; `alert` destructive 2 px
  `role="alert"` — échec et résumé d'erreurs ancré (§3.9) ; `alert` fond `muted` + `Info` — mention
  du fil s24 et cas du proche (variante « muted », manque connu du §9, déjà employée en s21, s32,
  s35a).
- `button` — `outline` dans les deux cartes, `Download` 20 px ; `default` « Enregistrer la remise »
  dans le dialog ; chargement au clic : « Demande en cours… » / « Enregistrement… », désactivé,
  largeur conservée.
- Champ date (§3.9), `radio-group` (§2.1, 2 options), formulaire et erreurs (§3.1).
- `table` du bureau + cartes empilées sous 640 px (§3.5), zébrure `--table-stripe`.
- `dialog` à deux champs, ancré en bas sous 640 px (§3.11), voile `--overlay`.
- `skeleton` sur une carte d'état (exception de §3.23).
- Gabarit email de s38 + bouton en table et URL en clair (§5.1), pied transactionnel (§5.4),
  jumelles sombres (§5.2).

## States

- **Vide / par défaut**
  - Membre (M1, M2) : contenu, couverture, mention s24, « Demander ma copie ».
  - Bureau (B1) : intro, couverture, formulaire pré-rempli, historique (vide ou rempli).
- **Chargement**
  - Au clic : libellé remplacé, bouton désactivé, largeur conservée.
  - En préparation (M3, B3) : `alert` de succès dans la carte (« Demande enregistrée. » / « Copie
    demandée. »), qui disparaît au rechargement ; badge « En préparation » ; paires ; aucune barre
    de progression ; pas de bouton de demande ni de formulaire. Pas de rafraîchissement
    automatique (§3.23).
  - Ouverture (M6, B8) : titre + `skeleton`, `aria-busy="true"`, aucun bouton ni champ.
- **Erreur**
  - Préparation échouée (M5, B7) : badge « En échec », `alert` destructive qui dit que rien n'est
    perdu ; côté bureau, la demande reste tracée et garde sa date de réception à la relance.
  - Action refusée par le serveur : `alert` destructive en tête de carte (« Votre demande n'a pas pu
    être enregistrée. Aucune copie n'a été demandée. Réessayez dans un instant. »), carte dans son
    état précédent.
  - Saisie du bureau (B2) : date future ou invalide, date de remise avant la réception → résumé
    ancré + message sous le champ, rendus aussi par le serveur.
- **Succès**
  - Prête (M4, B4) : paires, nom du fichier, téléchargement ; membre : « Votre premier
    téléchargement est noté : il atteste que la copie vous a été remise. » ; bureau : rappel du
    délai et de la remise.
  - Remise (B6) : `alert` « Remise enregistrée. La copie demandée le … a été remise le …, en main
    propre. », badge « Remise », historique à jour, formulaire revenu.
  - Expirée (non dessinée) : badge `outline` « Expirée », « Votre copie du jj/mm/aaaa a été
    supprimée. » + « Demander une nouvelle copie » (côté bureau, le formulaire revient).

## Design system gaps

Aucun composant ni token inventé. Points **non comblés ici** :

1. **État « livré » d'une tâche de fond.** §3.23 s'arrête à « Prête » / « Expirée ». La maquette
   ajoute « Remise » en `outline` texte `muted-foreground` (forme « terminé ») et la paire
   « Téléchargée le » côté membre. À inscrire au §3.23 avec son vocabulaire, ou à trancher.
2. **Statut saisi à la main avec sa date** (« Marquer comme remise ») — même besoin que le manque
   « Suivi du courrier » du §9 (« posté le 12/09 »). Composé ici avec un `dialog` à deux champs ;
   à verser comme forme générale si retenu.
3. **Nature d'email « notification à un membre ».** §5.4 ne connaît que facultatif, statutaire,
   transactionnel et notification au bureau. La copie prête du membre emprunte le pied
   transactionnel (l'envoi répond à sa demande) ; la nature `member_notification` proposée par la
   recherche (question 7) est à déclarer au §5.4 et au vocabulaire des natures (§3.13).
4. **Gabarit email de notification avec bouton.** Le gabarit de s38 n'a qu'un lien ; la maquette
   lui ajoute le bouton en table + URL en clair du §5.1 (même manque que « Contenu d'invitation
   dans l'habillage de campagne », s42b). À décrire au §5.5.
5. **Variante `alert` « muted »** — manque connu du §9, réemployé ici sans le combler.
6. **Ordre des cartes de l'espace membre** — aucune règle ne fixe où se place une nouvelle carte ;
   proposé : juste avant la carte de sécurité.

## Points à confirmer au plan

1. **Canal de réception « Courrier / En personne »** (`radio-group` de B1) — le critère 6 nomme les
   deux, la recherche ne prévoit qu'un `channel` `online` / `bureau`. Sans colonne, le champ
   disparaît et l'historique dit « Bureau ».
2. **Mode de remise** (« Par courrier » / « En main propre ») dans le dialog — même question.
3. **Portée de la copie du bureau pour un compte titulaire de plusieurs fiches** (question 8, non
   arbitrée) — dessinée : la fiche ouverte plus les fiches du même compte titulaire, annoncées avant
   le clic ; sinon la phrase de couverture devient « la copie couvre cette fiche seule ».
4. **Une copie à la fois** par demandeur et par canal, et une nouvelle demande qui remplace l'archive
   précédente (question 6) — dessiné : ni bouton ni formulaire pendant la préparation ; trace de
   chaque demande conservée dans l'historique.
5. **Affichage d'une échéance légale** (réception + un mois) — non dessinée : l'écran donne les
   dates, il ne calcule pas le délai. À ajouter seulement si la règle est posée en paramètre.
6. **Nom de l'action du bureau** et de son libellé dans la matrice
   (`BureauPermissionsPage.actions.<id>.label`), proposition : « Produire la copie des données d'un
   membre ».
