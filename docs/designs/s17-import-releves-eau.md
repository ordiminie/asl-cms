# Design — Story s17-import-releves-eau

> Conçu le 2026-12-02 par l'agent, à la demande de l'orchestrateur. Point de départ : le design de s56
> (`docs/designs/s56-import-annuel-coordonnees.md` + `.html`), dont les formes sont reprises telles
> quelles : dépôt, rapport éphémère, compteur `dl`, sections paginées. Source visuelle unique :
> `docs/design-system.md`. Contexte de code et arbitrages du 02/12 :
> `docs/research/s17-import-releves-eau.md`.
>
> **Mode clair uniquement** ([ADR 033](../decisions/033-mode-clair-seul.md)). Seul l'email a ses
> jumelles sombres (§5.2).

Contrôle visuel : non fait — le Chromium de Playwright ne démarre pas dans le conteneur
(`libnspr4.so` absente). Repli en lecture seule à la place : aucun style en ligne, aucune couleur hors
des tokens (§1.1) ni des tables hexadécimales de l'email (§5.2, §5.3), les 15 planches présentes,
chacune en cadre bureau (ou email 600 px) puis en cadre mobile 390 px. La feuille de style reprend
celle de la maquette de s56, qui a été contrôlée visuellement le 26/11.

## Périmètre du design

Un point d'entrée, deux écrans et un email, en **ordinateur (1 280 px) et mobile (390 px)**. Données
fictives : association « Rives Vertes » (monogramme « RV », teinte 195), fichier
`releves-eau-2027.csv` (41 Ko), compteurs `21VA000014`, parcelles `AE 014`. Aucun nom ni numéro réel.
Route proposée : **`/bureau/proprietaires/releves-eau`**, sous-route de « Propriétaires » comme s56.
Le tenant est résolu par le domaine, jamais par un `organizationId` du formulaire (ADR 003).

| Écran | Où                                  | Planches                                                                                               |
| ----- | ----------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 0     | `/bureau/proprietaires`             | 0a (bouton d'entrée, Bureau et Présidence)                                                             |
| 1     | `/bureau/proprietaires/releves-eau` | 1a vide · 1b prêt · 1c chargement · 1d, 1e erreurs · 1f accès refusé                                   |
| 2     | même route, après l'import          | 2a rapport complet · 2b réimport · 2c aucune ligne utile · 2d email reporté · 2e chargement · 2f échec |
| 3     | boîte mail du Bureau                | 3a email clair · 3b sombre forcé                                                                       |

## Screen(s)

### Écran 0 — Point d'entrée

Sur la liste des propriétaires (s12), un bouton `outline` **« Importer les relevés d'eau »** (icône
`Upload`), 48 px, pleine largeur 56 px en mobile. Il est visible des rôles de la nouvelle action
d'import (Bureau et Présidence par défaut). Le bouton de s56, « Mettre à jour les coordonnées », reste
réservé à la présidence. Pas de nouvelle entrée de barre latérale : « Propriétaires » reste actif.

### Écran 1 — Déposer le fichier

Fil d'Ariane « Propriétaires › Importer les relevés d'eau », `h1` « Importer les relevés d'eau » et une
phrase d'usage. Colonne de 880 px au plus.

1. **Carte « Fichier »** — « Fichier CSV (.csv) des relevés, 16 Mo au plus. Une ligne par compteur, une
   colonne « Index » par date de relevé. » Le composant `file-upload` est repris de s56.
2. **Carte « Ce qui va se passer »** (fond `muted`), cinq puces :
   - le rapprochement se fait par **numéro de compteur**, et un compteur inconnu est mis de côté ;
   - chaque colonne « Index » devient un relevé daté, qui suit la parcelle : après une vente, il reste
     au propriétaire de l'époque ;
   - les lignes douteuses sont mises de côté sans bloquer les autres, et le site ne corrige rien ;
   - un relevé déjà enregistré n'est pas dupliqué ;
   - le rapport est envoyé par email au Bureau et à la Présidence.
3. **Action** — un seul bouton `default` « Importer les relevés », avec un lien « Annuler ». Sans
   fichier, le bouton est désactivé et une phrase dit pourquoi.

### Écran 2 — Lire le rapport (éphémère, ADR 047)

`h1` « Rapport d'import des relevés », puis une ligne `meta` : fichier · association · date et heure.
Ensuite, dans l'ordre :

- **Bandeau de résultat** — `alert` neutre `CircleCheck`, `role="status"` : « Import terminé : 1 845
  relevés enregistrés pour 369 compteurs. » + « 6 lignes mises de côté et 3 points à vérifier… ».
- **Mention d'envoi** (`Mail` 16 px, `meta`) : « Rapport envoyé par email au Bureau et à la Présidence
  (5 adresses). L'email donne les comptages et les lignes mises de côté, sans nom de propriétaire. »
- **Mention de confidentialité** (`Lock` 16 px), dans le texte de s13 et s56.
- **Carte « Bilan »** — compteur `dl` (§3.13) de huit paires :
  - Lignes lues · Lignes importées · Lignes mises de côté · Membres concernés ;
  - Relevés enregistrés · Relevés déjà présents · Période (première → dernière date d'index) · Index
    estimés par le releveur.
  - Contrôle : lignes lues = importées + mises de côté.
- **Trois cartes de section**, sur le modèle de s56 : titre `h3` + décompte, phrase d'usage, tableau
  (25 lignes par page, 10 sous 640 px, cartes empilées sous 640 px, §3.5).
  1. **Lignes mises de côté** — Ligne · Compteur · Parcelle (fichier) · Motif. Motifs : compteur inconnu
     du site · index en recul · index illisible (avec la colonne) · compteur en double dans le fichier ·
     index différent d'un relevé déjà enregistré · aucun index · compteur porté par plusieurs parcelles
     du site (ajouté au plan : la ligne est rejetée sans deviner, ADR 079). Le motif donne les valeurs
     en cause.
  2. **Parcelle différente de celle du compteur** — Ligne · Compteur · Parcelle dans le fichier ·
     Parcelle du compteur sur le site · Fiche (lien). Le relevé est enregistré quand même (arbitrage
     du 02/12).
  3. **Relevés sans propriétaire à leur date** — Ligne · Compteur · Parcelle · dates concernées. Le
     relevé est enregistré sur la parcelle, mais il n'apparaîtra dans aucun espace membre.
- **Actions** — « Retour aux propriétaires » (`default`) · « Importer un autre fichier » (`outline`).

Une section vide se réduit à son titre « (0) » et à une ligne en `muted-foreground`.

### Écran 3 — L'email du rapport

Il est de **nature « notification interne au bureau »** (§5.4) : pied transactionnel sur fond `muted`,
sans désinscription. Il part aux comptes de rôle Bureau et Présidence de l'association (arbitrage du
02/12).

- **Objet** : « Relevés d'eau importés : 6 lignes mises de côté », ou « … : aucune ligne mise de côté ».
- **Corps** :
  - qui a importé, quel fichier, quand ;
  - le bilan, en table de comptages ;
  - les lignes mises de côté, avec ligne, compteur et motif : **sans nom de propriétaire ni parcelle**,
    pour qu'aucune donnée nominative ne quitte le site ;
  - une phrase qui renvoie au site pour le détail, avec relance du même fichier ;
  - un bouton « Ouvrir l'import des relevés » en table, doublé de l'URL en clair.
- **Pied** : « Cet email vous est envoyé parce qu'un fichier de relevés d'eau a été importé sur le site
  de {nom}, et que vous êtes membre du Bureau ou de la Présidence de l'association. »
- **Couleurs** : jumelles sombres de §5.2 en 3b. Le filet de l'en-tête sera sacrifié en sombre forcé.

## Mockup

`docs/designs/s17-import-releves-eau.html` — référence visuelle de 15 planches (0a, 1a–1f, 2a–2f,
3a–3b). **Ne pas copier en production** : l'exécution construit l'écran avec les vrais composants du
socle. Elle réutilise ceux de s13 et s56 là où ils conviennent : `pageOf`, `Pager`, les formes du
formulaire et du rapport. Le gabarit d'email suit `src/lib/emails/invoice-status-alert-email.tsx` (s19).

## Reused components (from the design system)

- `sidebar`, `breadcrumb`, `card` — back-office de l'association, « Propriétaires » actif, tiroir sous `lg`.
- `file-upload` — zone de dépôt + bouton ; zone masquée au tactile.
- `button` — un seul `default` par écran ; en chargement, « Import en cours… », désactivé.
- `alert` — succès neutre `CircleCheck` ; erreur `destructive` 2 px `AlertTriangle` ; report d'email
  neutre `Clock`.
- `progress` indéterminée + nom du fichier ; `skeleton` sur le chargement du rapport.
- Compteur `dl` (§3.13) pour le bilan.
- `table`, `pagination`, cartes empilées sous 640 px (§3.5).
- Accès refusé : forme de s56 (1f), barre latérale conservée.
- Email : en-tête de l'association, tables `role="presentation"`, bouton en table, URL en clair, pied de
  notification interne (§5.1–§5.4).

## States

- **Vide** — 1a : aucun fichier, bouton désactivé et phrase.
- **Chargement** — 1c : formulaire figé, `progress` indéterminée, « Import en cours… ». 2e : `skeleton`
  du rapport.
- **Erreur** :
  - 1d **fichier refusé avant toute écriture** : phrases du lecteur de s13 pour l'encodage et les
    guillemets, et nouvelle phrase « Il manque la colonne « N° compteur », ou aucune colonne
    « Index jj/mm/aaaa » » ;
  - 1e arrêt en cours de route : les relevés écrits restent, relancer termine sans doublon ;
  - 2c aucune ligne utile : `alert` `destructive`, qui suggère un fichier d'une autre association ;
  - 2f rapport non affiché : l'import est fait et l'email parti.
- **Succès** — 2a rapport complet · 2b **réimport du même fichier** (« Aucun nouveau relevé… », les
  lignes mises de côté le sont toujours, critère 5) · 2d **email reporté** par le plafond quotidien (s52) :
  alerte neutre, envoi le lendemain sans rien à faire.
- **Accès refusé** — 1f : un rôle que l'association a retiré de l'action d'import. Aucune donnée n'est
  affichée, et la garde vit aussi dans le service et l'action.

## Design system gaps

Besoins non couverts, **non inventés ici** :

1. **Bouton désactivé** — pas de token (même manque que s13 et s56) : on garde l'état `disabled` du
   composant `button`.
2. **Accès refusé dans le back-office avec barre latérale** — forme composée en s56 (gap 4), toujours
   pas inscrite au §3. Reprise telle quelle.
3. **Alerte « report d'envoi »** (2d) — le §3.13 décrit l'étalement d'une campagne, pas un email
   isolé reporté. Retenu ici : `alert` neutre `Clock` sans nouveau token, à confirmer.
4. **Email avec table de données** — les huit envois maquettés (§5.5) n'ont pas de table de lignes
   rejetées. Retenu : tables `role="presentation"` aux couleurs de §5.3, filets `border`. À inscrire
   au §5.5 comme neuvième envoi si la forme est retenue.

**Points à trancher au plan** (choix de produit ou techniques, pas des manques du système) :

- Grain du rejet : **la ligne entière** (maquetté, conforme au critère 2 « détaillées avec leur numéro
  de ligne ») ou chaque index séparément.
- Email envoyé **à chaque import** (maquetté, c'est la trace durable d'un rapport éphémère) ou
  seulement en présence de lignes mises de côté.
- Sort des index marqués « H » et des observations du releveur : le bilan compte les index estimés,
  mais leur stockage reste à décider.
- Libellé de l'action au registre et route (`/bureau/proprietaires/releves-eau`, couverte par
  `matchesSubroutes` de « Propriétaires »).
