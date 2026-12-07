# ADR 082 — Voirie : une table d'éléments à discriminant, des statuts administrés, le plan dans une table dédiée

- Status: accepted
- Date: 2026-12-07
- Scope: story s34-module-voirie

## Context

s34 livre le module activable `voirie` (clé déjà présente dans l'énuméré `organization_module`, ADR 010 et 081) : le bureau tient une liste de **chemins** et de **portails**, chacun avec un statut et un message
libre, et dépose un **plan des voiries** (image statique, une par association) affiché sur la page
publique `/voirie`.

L'utilisatrice a tranché (recherche s34, « Arbitrages » du 7 décembre 2026) : statuts **administrés par
l'association**, mêmes statuts pour chemins et portails, statuts de départ créés à l'activation (« Bon
état, À réparer, Travaux en cours, À remplacer, Fait »), badge neutre ; ordre **manuel** par le bureau, en
deux sections (chemins puis portails), sans pagination ; données de La Fourche saisies par le bureau, seed
de test à noms fictifs. Décision antérieure à ne pas rouvrir : la voirie **n'est pas fusionnée** avec le
module Eau.

Restent trois choix structurels : la forme des éléments (une table ou deux), le support des statuts, et
l'endroit où vit la clé du plan — qui doit être vue par l'inventaire des clés de fichier de s12c
(`FILE_KEY_COLUMNS`, ADR 045), par sa garde unitaire (`src/db/file-key-inventory.test.ts`, qui ne
reconnaît que les colonnes suffixées `_key` des modèles) et par le `seedFixture` de
`e2e/backup-restore.spec.ts` (une clé par famille **et** par association).

## Decision

**1. Une seule table `voirie_item`, à discriminant `kind`.**

`id`, `organization_id` (NOT NULL, FK `organization` en cascade), `kind` (`pgEnum` `voirie_item_kind` :
`path`, `gate` — fermé par le code, la story le nomme), `name`, `status_id` (NOT NULL, FK
`association_category`, `RESTRICT`), `message` (nullable), `rank` (entier, ordre **dans son `kind`**),
`created_at`, `updated_at`. Index `(organization_id, kind, rank)`, sans contrainte d'unicité sur le rang
(la renumérotation rang par rang la violerait, précédent `board_member`). Un portail n'est **pas** rattaché
à un chemin : le document source désigne parfois deux portails sur une ligne, un côté de chemin ou une
zone, avec des intitulés qui ne recoupent pas la liste des chemins ; un nom libre suffit.

**2. Les statuts sont des catégories administrables (ADR 028), domaine `voirie_status`.**

Une valeur de plus dans `CATEGORY_DOMAINS` (`text`, sans migration), plafond commun de 10, écran
`ReportCategoriesManager` réutilisé, statuts de départ créés à l'activation par le mécanisme de l'ADR 081
§2 (noms dans `messages/fr.json`). Aucune sémantique n'est attachée à un libellé : badge neutre unique.

**3. Le plan vit dans une table `voirie_plan`, une ligne par association.**

`organization_id` (clé primaire, FK `organization` en cascade), `image_key` (NOT NULL), `byte_size`
(entier, NOT NULL), `uploaded_at` (`timestamptz`, NOT NULL). Pas de ligne = pas de plan : la page publique
n'en montre pas. RLS forcée comme toute table métier. Le fichier passe par la chaîne des fichiers de
contenu (ADR 023) : nouvelle portée `voirie` dans `ContentFileScopeConst`, clé
`buildContentFileKey(organizationId, 'voirie', organizationId, 'plan', format)`, servie par
`/api/files`. Remplacement dans l'ordre des précédents : nouveau fichier écrit → ligne remplacée (rend
l'ancienne clé) → ancien fichier effacé ; si l'écriture de la ligne échoue, le nouveau fichier est effacé.
Le fichier est stocké **tel quel** (validé par signature binaire, PNG, JPEG ou WebP, 5 Mo au plus, le
plafond des images de contenu) : pas de redimensionnement (ADR 024 vise les photos de personnes et les
images de page ; un plan réduit perd ses détails).

## Considered options

- **Deux tables `voirie_path` et `voirie_gate`** — rejeté : mêmes colonnes, mêmes statuts, même écran ;
  tout code (DAO, service, DTO, compteurs d'usage des statuts) serait écrit deux fois, et passer un élément
  de chemin à portail deviendrait un déplacement entre tables.
- **Portail rattaché à un chemin (FK)** — rejeté : les données réelles ne s'y prêtent pas (deux portails
  sur une ligne, côté de chemin, zone sans chemin), et la story n'en tire aucun usage.
- **Statuts fermés par le code (`pgEnum` + libellés dans `messages/fr.json`)** — rejeté par l'arbitrage
  de l'utilisatrice et l'ADR 010 : la liste n'est fixée nulle part et chaque association a la sienne.
- **Table de statuts propre à la voirie** — rejeté : l'ADR 028 a posé une table générique précisément
  pour éviter une table et un écran par usage ; plafond, doublons, suppression logique et écran existent.
- **Clé du plan en colonne de `organization`** (précédent du logo d'identité) — rejeté : une donnée de
  module sur la table des associations, lue et écrite hors de toute RLS de module, et une colonne qui
  resterait sur chaque association sans le module.
- **Clé du plan dans `organization_setting`** — rejeté : la valeur n'est pas une colonne `_key`, donc ni
  la garde unitaire de l'inventaire ni le test de restauration de s12c ne la verraient ; les paramètres
  sont des valeurs de réglage, pas des références de fichier.
- **Le plan comme ligne spéciale de `voirie_item`** — rejeté : colonnes nullables pour l'un ou l'autre
  usage, et un « élément » sans nom ni statut fausserait listes et compteurs.

## Consequences

- Deux tables de plus sous RLS forcée (classement de `docs/architecture.md` : 64 tables, 45 scopées).
- `FILE_KEY_COLUMNS` gagne `{table: 'voirie_plan', column: 'image_key'}` ; `seedFixture` de
  `e2e/backup-restore.spec.ts` dépose un plan pour chacune des deux associations (en gardant la ligne
  d'origine éventuelle pour la remettre après le test).
- Le rang est propre à un `kind` : création en fin de liste, changement de `kind` = fin de l'autre liste
  et renumérotation de la liste quittée, suppression = renumérotation sans trou, réordonnancement d'une
  seule liste à la fois (un ordre qui mêle les deux `kind` ou omet un élément est refusé).
- Renommer ou supprimer un statut change la page publique : les actions des statuts de la voirie
  invalident aussi le cache de la liste publique.
- Après désactivation du module, le fichier du plan reste servi par `/api/files` à qui connaît sa clé
  (non devinable, aucun lien n'y mène) ; la route ne connaît pas les modules et n'est pas modifiée. Les
  données sont conservées : réactiver le module rend la page telle qu'elle était.
- Si un troisième domaine « ressource partagée » apparaît (cimetière, PRD), l'abstraction se réévalue à
  ce moment-là, pas avant.
