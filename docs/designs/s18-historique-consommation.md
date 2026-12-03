# Design — Story s18-historique-consommation

> Conçu le 2026-12-03, chemin **agent** (`/ks-orchestrator`). Source visuelle unique :
> `docs/design-system.md`. Contexte de code : `docs/research/s18-historique-consommation.md`.
> Écrans d'ancrage :
> - s53 : carte « Mes terrains », vocabulaire « terrain » ;
> - s19 : carte « Mes factures », dont la feuille de style de la maquette est reprise telle quelle ;
> - s57 : parcelle vendue.
>
> **Mode clair uniquement** ([ADR 033](../decisions/033-mode-clair-seul.md)).

Contrôle visuel : non fait — le Chromium de Playwright ne démarre pas dans le conteneur
(`libnspr4.so` absente, comme pour s17 et s19). Repli en lecture seule :
- aucune couleur hors des tokens de `:root` ;
- les seuls styles en ligne sont ceux de la maquette de s19 (`text-align:right` d'en-tête,
  `position:absolute` du sprite) ;
- quatre planches présentes, chacune en cadre ordinateur et en cadre mobile 390 px ;
- tableau en ordinateur, cartes empilées en mobile (§3.5).

## Périmètre du design

Un seul écran, `/dashboard`, avec une carte de plus, en **ordinateur (1 280 px) et mobile (390 px)**.
Données fictives : association « Clos-Fleuri », compteurs `0045821`, `0051207` et `0039114`.

| Écran | Route                                             | États   |
| ----- | ------------------------------------------------- | ------- |
| 1     | `/dashboard` — carte « Ma consommation d'eau »    | 1a à 1f |

**Non dessiné**, parce que la story ne le demande pas :
- une vue des relevés par le bureau ;
- un graphique, un export ;
- les alertes de dérive (le membre repère la dérive en lisant le tableau) ;
- une saisie ou une contestation de relevé (le pied de carte renvoie au bureau).

## Screen(s)

### Écran 1 — Espace membre : « Ma consommation d'eau » (`/dashboard`)

La carte est placée **juste après « Mes terrains » et avant « Mes factures »**. C'est l'angle n° 1 du
PRD, et la consommation explique la facture qui suit. Elle se lit derrière son propre `<Suspense>`,
comme « Mes factures ». Pas de sous-page : deux relevés par an et par compteur tiennent dans la carte.
Le §8 interdit les onglets côté membre.

- Titre `h2` serif 20 px « Ma consommation d'eau ». Phrase `card-lead` :
  - un terrain : « Vos relevés par année, les plus récents en premier. La consommation est la
    différence avec le relevé précédent du même compteur. » ;
  - plusieurs : « Les relevés de vos {n} terrains, compteur par compteur, les plus récents en
    premier. Les consommations ne sont pas additionnées : chaque terrain a sa facture. »
- **Une section par terrain**, et un terrain est un compteur (critère 2). Les sections suivent l'ordre
  de « Mes terrains ».
  - Titre `h3` : « Parcelle **12** » + `meta` « Compteur **0045821** ».
  - Deux parcelles qui partagent un compteur sont nommées ensemble (« Parcelles 12 et 13 »).
  - Le nom de la fiche s'écrit quand il diffère du compte (« SCI Les Pins »), comme dans « Mes
    factures ».
  - Une parcelle vendue ajoute « vendue le jj/mm/aaaa ».
- **Par année**, décroissante : sous-titre `h4` « 2026 ». L'année est celle du relevé.
- Tableau par année, relevés décroissants. Colonnes :
  - **Relevé le** (`data`, `jj/mm/aaaa`) ;
  - **Index** (`data`, à droite, « 483 m³ ») ;
  - **Consommation de la période** (`data` « 103 m³ » + `meta` « depuis le 08/08/2025 ») ;
  - **Mention** (`badge` `secondary` « Estimé par le releveur » pour un index marqué « H », sinon
    vide).
- **Consommation** : c'est la différence avec le relevé **précédent visible** du même compteur. Le
  premier relevé visible d'un compteur affiche `meta` « Premier relevé de ce compteur ici », sans
  chiffre.
  - Chez l'acquéreur, ce cas couvre aussi le premier relevé après la vente : le chiffre demanderait
    l'index du vendeur, que le critère 3 lui interdit de voir.
  - Un index en recul (refusé à l'import, mais possible en théorie) s'affiche « — » avec `meta`
    « Index en recul, voir le bureau », jamais en chiffre négatif.
- **Aucun total** entre terrains, ni sur l'année. La note de la story laissait la question au design.
  Le critère 2 ne l'exige pas, une facture existe par terrain, et une année ne couvre pas exactement
  deux périodes.
- **Terrain sans compteur** : ligne `Info` « Ce terrain n'a pas de compteur enregistré : aucun relevé
  ne peut s'y rattacher. Le bureau peut le compléter. »
- **Compteur sans relevé** : ligne `Droplet` « Pas encore de relevé pour ce compteur. Les compteurs
  sont relevés deux fois par an ; le relevé apparaîtra ici après le prochain import du bureau. »
- **Parcelle vendue** (critère 4) : la section garde les relevés antérieurs à la vente, suivie de
  `meta` « Les relevés postérieurs à la vente appartiennent au nouveau propriétaire et ne s'affichent
  pas ici. »
- Pied de carte : « Un relevé vous semble faux ? Écrivez au bureau depuis la page Contact. »
- **Mobile (§3.5)** : une carte par relevé. La date est le titre, le badge vient dessous (§3.9),
  puis les paires Index et Consommation de la période. Pas de pagination : moins de dix relevés par
  compteur et par an.
- **Aucun identifiant** de fiche, de parcelle ni de relevé dans l'écran ou dans un lien : la carte
  vient de la session et du domaine (critère 3).

## Mockup

`docs/designs/s18-historique-consommation.html` — référence visuelle de 4 planches (1a, 1b, 1c,
1d–1f). **Ne pas copier en production** : l'exécution compose la carte avec les vrais composants du
socle, sur le modèle de `my-invoices-card.tsx` (s19).

## Reused components (from the design system)

- `card` — carte de l'espace membre, titre serif `h2`, `card-lead`.
- `table` + cartes empilées sous 640 px (§3.5), cellules `data` en chiffres tabulaires.
- `badge` `secondary` — mention « Estimé par le releveur ». Le mot porte l'information, pas la
  couleur (§3.8).
- `skeleton` — chargement (§3.2).
- `alert` — erreur de lecture, ancrée dans la carte (§3.2).
- Icônes `Droplet` et `Info` (Lucide, 20 px), déjà présentes dans les maquettes s19 et s53.
- Marqueur « Espace personnel » (§3.4) : déjà en tête de l'espace, inchangé.

## States

- **Vide** — 1d. Aucun relevé sur aucun terrain : « Aucun relevé importé pour l'instant. Les compteurs
  sont relevés deux fois par an ; vos relevés apparaîtront ici après le prochain import du bureau. »
  (critère 5). Rien à combler côté membre, donc pas d'action : c'est la même exception au §3.2 que
  « Mes factures » 1b.
- **Chargement** — 1e : `skeleton`, `aria-busy`.
- **Erreur** — 1f : `alert` « Vos relevés n'ont pas pu être lus. Rien n'est perdu : ils restent
  enregistrés. Rechargez la page dans un instant. » La carte échoue seule, sans emporter l'espace.
- **Succès** — 1a (un terrain), 1b (trois terrains, dont un compteur sans relevé et un terrain sans
  compteur), 1c (parcelle vendue, côté vendeur et côté acquéreur).

## Design system gaps

1. **Mention « estimé »** : aucune forme n'est arrêtée pour une valeur estimée par un tiers. Retenu :
   `badge` `secondary` avec un mot explicite, sans couleur nouvelle. À confirmer au §3.9.
2. **Sous-titre d'année dans une carte** (`h4` 17 px 600) : c'est la forme du `sub` de la maquette de
   s19, sans token nouveau. À inscrire au §3 si elle se répète.
