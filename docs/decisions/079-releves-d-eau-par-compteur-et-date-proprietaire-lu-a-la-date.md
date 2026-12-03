# ADR 079 — Relevés d'eau : un relevé par compteur et par date, rattaché à la parcelle, propriétaire lu à la date

- Status: accepted
- Date: 2026-12-02
- Scope: story s17-import-releves-eau

## Context

s17 importe le tableur des relevés de compteurs, converti hors du produit depuis l'état des
consommations du releveur (PDF). Ce tableur a une ligne par compteur et cinq colonnes « Index
jj/mm/aaaa ». Il mesure deux relevés par an, et chaque fichier reprend les dates des précédents.
Arbitrages du 02/12 : rattachement par **n° de compteur**, import des **cinq colonnes**, CSV seul.

Le critère 4 exige que le relevé aille au propriétaire de la parcelle à la date du relevé. L'ADR 029 pose
qu'aucune colonne « propriétaire actuel » n'existe et que le propriétaire se lit toujours par date.
Une vente peut être saisie **après** l'import des relevés qu'elle concerne.

## Decision

- **Table `water_reading`**, une ligne par relevé :
  - `organization_id` et policy `tenant_isolation` forcée ;
  - `parcel_id` vers la parcelle qui porte le compteur à l'import, en `RESTRICT` ;
  - `meter_number`, recopié tel qu'il est lu : il reste exact si le compteur est changé plus tard ;
  - `read_on` (`date`), `index_value` (entier ≥ 0, `CHECK`), `is_estimated` (booléen, marque « H » du
    releveur), `created_at`.
- **Clé d'idempotence `UNIQUE (organization_id, meter_number, read_on)`**. Un même relevé réimporté
  est « déjà présent ». Le même relevé avec une autre valeur fait rejeter la ligne : le site ne corrige
  pas un fichier nettoyé par le bureau (note de la story).
- **Aucune colonne de propriétaire sur le relevé.** Le propriétaire se lit **à la date du relevé** par
  `parcel_ownership` (règle `ownerAt`), à chaque lecture. L'import ne le résout que pour son rapport :
  membres concernés, relevés sans propriétaire.
- **La consommation n'est pas stockée** : c'est la différence entre deux relevés consécutifs du même
  compteur, calculée à la lecture (s18).
- Les observations libres du releveur ne sont **pas** importées.

## Considered options

- **Propriétaire figé sur le relevé (`member_profile_id`)** — rejeté : une vente saisie après l'import
  laisserait l'historique au mauvais propriétaire, ce qui est exactement l'erreur que l'ADR 029 interdit.
  Le rattachement serait à réécrire à chaque vente.
- **Clé `(parcel_id, read_on)`** — rejetée : un compteur remplacé sur la même parcelle donnerait deux
  relevés d'appareils différents à la même date. La clé d'import réelle est le compteur.
- **Consommation stockée telle qu'elle est lue dans le fichier** — rejetée : c'est une valeur dérivée,
  qui deviendrait fausse si un relevé intermédiaire était ajouté.
- **Le seul dernier index** — écarté par l'arbitrage du 02/12 : l'historique de deux ans est disponible
  dès le premier fichier.
- **Observations du releveur conservées** — rejetées : c'est un texte libre d'un tiers sur la
  consommation d'une personne, et aucun écran n'en a l'usage. Une story pourra les ajouter.

## Consequences

- s18 lit les relevés d'une fiche en joignant `parcel_ownership` à `read_on`. Le repository de s17 fournit
  cette lecture, et le critère 4 est prouvé dessus.
- Une vente saisie tard réattribue d'elle-même les relevés postérieurs à l'acquéreur.
- Un compteur porté par plusieurs parcelles du site est ambigu : la ligne est rejetée, sans deviner.
- L'email du rapport reporté par le plafond quotidien (ADR 053) passe par `deferred_email` jusqu'à son
  envoi. Il n'y porte ni nom ni parcelle : seulement des comptages, des numéros de ligne et des compteurs.
