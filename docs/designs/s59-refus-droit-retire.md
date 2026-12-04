# Design — Story s59-refus-droit-retire

> Conçu le 2026-12-04, chemin **agent** (`/ks-design --agent`). Source visuelle unique :
> `docs/design-system.md`. Contexte de code : `docs/research/s59-refus-droit-retire.md` (inventaire des
> 53 refus, pièges, questions ouvertes). Modèle : refus H de s37b
> (`docs/designs/s37b-ecran-droits-par-role.md`) et son texte réel `BureauPermissionsPage.denied`.
>
> **Mode clair uniquement** ([ADR 033](../decisions/033-mode-clair-seul.md)). Aucune version sombre.

Contrôle visuel : fait le 2026-12-04 à 1280 et 390 px

(Chromium headless de Playwright, bibliothèques système chargées depuis un sysroot du scratchpad ;
aucun débordement horizontal à 390 px ; une passe de correction : planche B agrandie pour que le
tiroir ouvert ne soit plus coupé au bas du cadre.)

## Périmètre du design

Un seul écran : la **page de refus « droit non ouvert à votre rôle »**, que voit un membre du Bureau
sur une page du back-office gardée par une action du registre qu'il n'a pas (retirée par la présidence,
ou jamais ouverte au Bureau). Ordinateur 1 280 px et mobile 390 px. Données fictives : « Rives
Vertes » (RV, teinte 195).

**Aucun composant nouveau, aucune forme nouvelle** : c'est la forme existante de `BureauAccessDenied`
(écran B de s01b, refus de page de s56 1f, §9 du design system « Refus d'une page du back-office, barre
latérale conservée ») — `h1` serif 34 px, phrase 17 px en `muted-foreground`, lien de retour `button`
`outline` (48 px, 56 px pleine largeur sous 640 px), colonne de 760 px centrée. Seul le **texte**
change, et un seul texte sert aux 49 pages aujourd'hui sans namespace (critère 4).

Hors périmètre, dessinés seulement pour comparaison et **inchangés** : le refus de rôle du layout
(critère 2) et le refus dédié de s37b (critère 3).

## Screen(s)

### Le refus « droit non ouvert » — sous le layout du bureau, barre latérale conservée

La barre latérale est déjà rendue par le layout (`BureauSidebar`, filtrée par les droits du compte,
s37a) : l'entrée de la page refusée n'y figure pas. Le contenu de `<main>` est le refus seul — aucune
donnée de la page, aucun fil d'Ariane, aucun autre bouton.

**Texte proposé** (namespace nouveau de `messages/fr.json`, apostrophes typographiques `’` comme le
modèle s37b ; nom du namespace à fixer au plan, ex. `BureauActionDenied.denied`) :

| Clé           | Texte                                                                                                                                      |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `title`       | Cette page ne vous est pas accessible                                                                                                      |
| `description` | Cette page relève d’un droit qui n’est pas ouvert à votre rôle. Pour qu’il vous soit ouvert, adressez-vous à la présidence de l’association. |
| `back`        | Revenir à l’accueil du site                                                                                                                |

Pourquoi ces mots :

- **« n’est pas ouvert à votre rôle »**, jamais « retiré » : la phrase reste juste pour un droit
  retiré (`news.manage`…) comme pour un droit **jamais ouvert** au Bureau (`member.contact.import`,
  `association.permissions.manage`, présidence seule par défaut). C'est la formule du critère 1.
- **« Cette page relève d’un droit »** : le texte est unique (critère 4), il ne peut pas nommer
  l'action. Il reste exact sur les 5 pages à garde conjointe de deux actions (il en manque au moins
  une).
- **« adressez-vous à la présidence de l’association »** : la seule personne qui règle les droits
  (s37b). Ne dit plus « réservée au bureau » ni « adressez-vous à un membre du bureau » (critère 1).
- **Titre partagé** avec quatre refus existants (s37b, s56, s17, C4 de s12d) : c'est le titre de la
  famille « page refusée » ; ce qui distingue le refus est la phrase. Conséquence pour les tests : un
  e2e distingue ce refus **par la description**, pas par le titre (piège 3 de la recherche).
- Pas d'icône dans le bouton : le composant réel n'en a pas (la flèche de la planche H de s37b n'a
  pas été implémentée) ; aucune prop à ajouter.

### Le lien de retour — l'accueil du site, `/`

Critère 3 : « un retour vers une page accessible au rôle ». Vérifié dans le code :

- **Il n'existe pas d'accueil du back-office.** `/bureau` n'a pas de page : `next.config.ts:22` le
  redirige vers `/bureau/pages`, gardée par `page.manage`. Les 52 pages sous `bureau/` sont **toutes**
  gardées par une action du registre (inventaire de la recherche), et toutes les actions du Bureau
  sont réglables, `page.manage` compris. **Aucune page du back-office n'est garantie au Bureau** : un
  retour fixe vers `/bureau/pages` (celui de s37b) ou `/bureau/proprietaires` (s56, s17) peut mener à
  un second refus — une boucle.
- **L'accueil du site `/`** est public : accessible à tout le monde, quels que soient les droits. C'est
  déjà le retour par défaut du composant (`backHref = '/'`). Retenu.
- `/dashboard` (« Revenir à mon espace ») est aussi accessible à tout compte connecté, mais c'est
  l'espace **membre** : un membre du Bureau sans fiche y lit la page de s46. Écarté.
- Un retour **calculé** (première entrée permise de la barre, via `getCurrentBureauRightsDal()`) est
  possible mais : il exige d'exporter `NAV_GROUPS` ou d'en dupliquer la table, il ne peut pas avoir un
  libellé fixe (« Revenir à … » change selon la cible), et il retombe quand même sur `/` quand le
  Bureau n'a plus aucun droit (planche D). **Il n'apporte rien que la barre latérale conservée ne
  donne déjà** : les pages permises sont juste à gauche (ou dans le tiroir). Écarté.

Libellé **« Revenir à l’accueil du site »** plutôt que « Revenir à l’accueil » : le lien sort du
back-office, autant le dire. (Le refus de rôle du layout garde son « Revenir à l'accueil » : critère 2.)

### Mobile (390 px)

Sous 1 024 px la barre passe en tiroir (`sheet`, §1.6) : en-tête 64 px fond `sidebar` avec
`<AssociationMark />` et le bouton `outline` « Menu » (44 px). Refus en colonne, marges 16 px, titre
sur trois lignes, phrase, puis le lien de retour **pleine largeur 56 px**. Tiroir ouvert : voile
`--overlay`, les rubriques permises, sans l'entrée refusée (planche B).

## Mockup

`docs/designs/s59-refus-droit-retire.html` — référence visuelle, **7 planches**, chacune en cadre
ordinateur puis cadre mobile 390 px (B : mobile seul). **Ne pas copier en production** : l'exécution
garde le composant réel `BureauAccessDenied` et ne change que son texte (namespace + clés de
`messages/fr.json`).

| Planche | Contenu                                                                                         | Statut            |
| ------- | ----------------------------------------------------------------------------------------------- | ----------------- |
| A       | Bureau privé de « Publier les actualités », `/bureau/actualites` — le nouveau refus             | **nouveau texte** |
| B       | Même refus en mobile, tiroir ouvert : la barre conservée, sans « Actualités »                    | **nouveau texte** |
| C       | Droit jamais ouvert au Bureau, `/bureau/proprietaires/mise-a-jour` (proposition : texte unique)   | **à arbitrer**    |
| D       | Cas limite : tous les droits retirés, la barre ne garde que l'identité de l'association          | **nouveau texte** |
| E       | Compte hors Bureau : refus de rôle du layout (`BureauIdentityPage.denied`), sans barre           | inchangé          |
| F       | Simple membre : `MemberSpaceAccessDenied` (C4 de s12d), retour vers son espace                   | inchangé          |
| G       | `/bureau/droits` (s37b) : texte dédié conservé                                                   | inchangé          |

## Reused components (from the design system)

- `BureauAccessDenied` — la forme de §9 « Refus d'une page du back-office, barre latérale
  conservée » (s56) ; seul le namespace change pour les refus d'action.
- `sidebar` (via `BureauSidebar`, filtrée par droits — s37a) + `<AssociationMark />` ; tiroir
  `sheet` sous `lg` avec le bouton `outline` « Menu ».
- `button` `outline` en lien (`Button asChild`), 48 px / 56 px pleine largeur en mobile. Un seul
  bouton à l'écran.
- `MemberSpaceAccessDenied` — inchangé, montré pour comparaison.

## States

Les quatre états du contrat ramenés à une page de refus :

- **Nominal** — le refus lui-même (planches A, B, C). C'est le seul contenu de la page.
- **Vide** — sans objet pour le refus. Son seul analogue est la **barre latérale vide** (planche D) :
  un Bureau privé de tous ses droits garde le back-office (garde de rôle du layout), mais la barre
  n'affiche plus aucun groupe (règle existante : un groupe vide n'est pas rendu). Rien à dessiner de
  plus ; c'est ce cas qui impose un retour hors du back-office.
- **Chargement** — sans objet : le refus est rendu côté serveur d'un bloc, après la garde. Le seul
  chargement est celui du layout (`<Suspense fallback={null}>`), qui n'est pas modifié.
- **Erreur** — sans objet : une erreur de lecture des droits relève de `error.tsx` existant, pas de
  cet écran.
- **Succès** — sans objet : le refus ne déclenche aucune action.

## Design system gaps

Aucun besoin non couvert : la forme du refus de page avec barre conservée est au §9 depuis s56. Deux
remarques, **non comblées ici** :

1. **Le §9 décrit encore le refus de page comme une forme « reçue » par page** (« `BureauAccessDenied`
   reçoit un texte et un lien de retour facultatifs ») : avec s59, il y a **deux textes types** — le
   refus de rôle (layout, sans barre) et le refus d'action (page, avec barre) — plus les textes dédiés
   restants. À inscrire au §9 (ou au §3) comme forme arrêtée, avec la règle du retour : **un refus
   d'action renvoie à `/`, jamais vers une page du back-office**, aucune n'étant garantie au Bureau.
2. **Point d'alignement code / design system** (constat, hors s59) : le design system place le tiroir
   sous `lg` (1 024 px) ; l'en-tête mobile du layout est `md:hidden` (768 px), et le `sidebar` de
   shadcn bascule à 768 px. Entre 768 et 1 023 px, le code montre la barre fixe. Non touché ici.

## Décisions à arbitrer au plan

1. **Pages à texte dédié s56 et s17** (`proprietaires/mise-a-jour`, `proprietaires/releves-eau`).
   Proposition du design : **les basculer sur le texte unique**, retour `/`. Raisons : le critère 4
   veut « un seul texte de refus pour toutes les pages gardées par une action » et seul s37b est
   exempté (critère 3) ; `BureauMemberAnnualImport.denied` dit « réservée à la présidence », faux si
   la présidence a ouvert puis refermé le droit au Bureau, et ne dit pas « adressez-vous à la
   présidence » ; leurs deux textes renvoient vers `/bureau/proprietaires`, qui peut être refusé
   (`member.profile.manage` réglable). Conséquences : les namespaces
   `BureauMemberAnnualImport.denied` et `BureauWaterReadingImport.denied` deviennent inutilisés
   (retrait, et `bureau-access-denied.test.tsx:34-58` change), la phrase d'aide « ouvrez-la depuis la
   liste des propriétaires » disparaît. **Question produit** : cette aide vaut-elle une exception au
   critère 4 ? Le design pense que non : l'entrée « Propriétaires » est dans la barre quand le droit
   existe.
2. **Retour de s37b** (`/bureau/droits`, « Revenir aux pages » → `/bureau/pages`) : même risque de
   boucle si `page.manage` est retiré au Bureau. La story dit que s37b **garde son texte** ; changer
   la cible change aussi la clé `back`. Garder tel quel (lecture littérale du critère 3), ou passer
   son retour à `/` « Revenir à l’accueil du site » (cohérence, aucune boucle) ? À trancher.
3. **Mécanique** (question 4 de la recherche) : namespace passé explicitement par les 49 pages, ou
   défaut du composant changé et namespace de rôle passé explicitement par le layout. Le design ne
   tranche pas ; il note seulement que le critère 2 dit « `BureauAccessDenied` par défaut » pour le
   refus de rôle, ce qui penche pour la première option.
4. **Nom du namespace** du refus d'action (proposition `BureauActionDenied.denied`) et mise à jour du
   JSDoc périmé du composant (« Sans barre laterale d'administration »).
5. **Tests de rendu** qui assertent l'ancien titre (19 fichiers + `e2e/permissions.spec.ts:185`) :
   changement mécanique de texte attendu, la décision d'autorisation ne bougeant pas (question 5 de
   la recherche).
6. Hors périmètre, à noter pour une story de suivi éventuelle : les textes `errors.forbidden` des
   Server Actions (« Cette action est réservée au bureau de l'association. ») ont le même défaut.
