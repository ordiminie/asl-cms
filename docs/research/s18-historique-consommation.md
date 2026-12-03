# Research — Story s18-historique-consommation

> Recherche du 2026-12-03, faite par l'orchestrateur sur `main` après la fusion de s17 (PR 92,
> `491e7240`). Les fichiers et les signatures citées ont été ouverts.

## Target story

**s18 — Consulter sa consommation d'eau.** Un membre propriétaire voit l'historique de ses relevés
pour suivre sa consommation et repérer une dérive. C'est l'angle n° 1 du PRD : la ressource
individuelle mesurée devient visible pour la première fois. Complexité 2. Dépend de s17 (relevés
importés) et de s53 (un accès, plusieurs terrains).

Critères d'acceptation :

1. Un membre connecté voit un tableau de ses relevés par année, avec la consommation de la période.
2. Un propriétaire de plusieurs terrains (s53) voit la consommation de chacun depuis son accès unique.
   Un terrain = un compteur. Les consommations sont regroupées, pas additionnées : aucun cumul n'est
   exigé (amendement du 15/11 ; la note laisse au design le soin de dire s'il reste affiché).
3. Un membre ne voit aucun relevé d'un autre membre, même en forgeant un identifiant dans l'URL ou
   l'appel serveur (test d'autorisation croisée).
4. Après la vente d'une parcelle, l'ancien propriétaire garde les relevés antérieurs à la vente et ne
   voit pas les suivants. Le nouveau voit l'inverse.
5. Un membre sans relevé importé voit un message d'attente explicite, pas un tableau vide.

## Current state of the code

- **Relevés (s17, ADR 079)** : table `water_reading` (`src/db/models/water-reading-model.ts`) :
  - `organization_id` et RLS forcée ;
  - `parcel_id` (RESTRICT) ;
  - `meter_number`, normalisé `trim().toUpperCase()` ;
  - `read_on` (date), `index_value` (entier ≥ 0), `is_estimated`.

  La clé unique est `(organization_id, meter_number, read_on)`. Aucune colonne de propriétaire. La
  consommation n'est **pas** stockée : l'ADR 079 la renvoie au calcul à la lecture, en s18.
- **Lecture déjà prête** : `listWaterReadingsForMemberProfileDao(memberProfileId)` dans
  `src/db/repositories/water-reading-repository.ts:76`.
  - Elle rend `MemberWaterReadingRow {parcelId, parcelNumber, meterNumber, readOn, indexValue,
    isEstimated}[]`, triés par compteur puis par date.
  - Elle joint `parcel_ownership` **à la date du relevé**, sur la période demi-ouverte
    `starts_on <= read_on` et (`ends_on IS NULL OR ends_on > read_on`).
  - Elle passe par `getDb()`, donc elle ne rend rien hors `withTenant`.
  - Elle a été écrite par s17 pour s18, et aucun code ne l'appelle encore.
- **Espace membre** (`/dashboard`, `src/app/[locale]/(app)/dashboard/page.tsx`) :
  - la page crée les promesses de la DAL et rend `MemberSpace`
    (`src/components/features/member-space/member-space.tsx`) derrière un `<Suspense>` ;
  - avec parcelles, l'ordre des cartes est : `MyLandsCard` → `MyInvoices` (s19, avec son propre
    `<Suspense>`) → documents → coordonnées → emails → signalements → question → sécurité ;
  - un compte sans fiche ou sans parcelle a ses propres formes (`MemberSpaceWithoutProfile`,
    `MemberSpaceWithoutParcels`).
- **Service** : `src/services/member-space-service.ts`, avec la façade
  `src/services/facades/member-space-service-facade.ts`. L'intercepteur porte
  `shouldLogDetails: () => false`.
  - `getMyLandsService(organizationId)` et `getMyInvoicesService(organizationId)` n'ont **aucun
    identifiant de fiche en entrée**.
  - Les deux vérifient `getAuthUser()`, puis travaillent sous `withTenant` avec
    `getMyAccessibleProfiles(organizationId, userId)`.
- **Accès après la vente (s57, ADR 075)** : `getMyAccessibleProfiles`
  (`src/services/member-profile-access-service.ts:63`) rend `AccessibleProfile = MyMemberProfileRow &
  {access: ProfileAccess}`, sans les fiches `closed`. Pour une fiche `grace`, `isBeforeSale(day, access)`
  (`src/services/rules/member-profile-access-rules.ts`) ne laisse passer que ce qui est daté strictement
  avant la vente. C'est la règle que les factures appliquent (`visibleInvoicesOf`).
- **DAL** : `src/app/dal/member-space-dal.ts`.
  - Le fichier n'a **aucun `'use cache'`** : ce sont des données par utilisateur, et l'en-tête du
    fichier invoque l'ADR 038.
  - Chaque getter est un `cache(async () => …)` qui résout le tenant par `requireCurrentTenantDal()`.

## Anchor points

- `getMyWaterConsumptionService(organizationId)` dans `member-space-service.ts`, exposé par la
  façade, sur le modèle de `getMyInvoicesService`. Il ne prend aucun identifiant de fiche.
- `getMyWaterConsumptionDal()` dans `member-space-dal.ts`.
- Une promesse de plus dans `dashboard/page.tsx`. Une carte de plus dans `MemberSpace`, avec son propre
  `<Suspense>`, comme `MyInvoices`.
- Une règle pure de calcul (consommation entre relevés consécutifs d'un compteur, regroupement par
  terrain et par année) dans `src/services/rules/`.
- Les libellés dans l'espace de noms `MemberSpacePage` de `messages/fr.json`, où vivent ceux de
  l'espace.

## Verified APIs / functions

- `listWaterReadingsForMemberProfileDao(memberProfileId: string): Promise<MemberWaterReadingRow[]>`,
  `water-reading-repository.ts:76`.
- `getMyAccessibleProfiles(organizationId, userId): Promise<AccessibleProfile[]>`,
  `member-profile-access-service.ts:63`.
- `isBeforeSale(day: string, access: ProfileAccess): boolean`, `member-profile-access-rules.ts`.
- `withTenant`, `src/db/tenant-scope.ts:128`. `getAuthUser`, `src/services/authentication/auth-service`.
- `memberProfileOrganizationIdSchema`, `src/services/validation/member-profile-validation`.
- `requireCurrentTenantDal`, `src/app/dal/tenant-dal`.
- Les types `MyLandDTO`, `MyInvoicesDTO` et `MyInvoiceDTO` (`parcelNumbers`, `meterNumber`,
  `holderName`) dans `src/services/types/domain/member-space-types.ts`. C'est le modèle du « terrain »
  affiché dans une ligne.

## Traps & constraints

- **Pas de `'use cache: private'`, malgré la note de la story.** La DAL de l'espace membre n'en met
  aucun (ADR 038 : l'accès fermé est contrôlé à chaque lecture). Suivre la DAL, et ne jamais exporter
  de fonction prenant un `memberProfileId` côté présentation.
- **Consommation à cheval sur une vente.** La consommation d'une période se calcule entre deux relevés
  consécutifs du même compteur. Le premier relevé de l'acquéreur a pour précédent un relevé du vendeur.
  - Le montrer révélerait l'index du vendeur (`index − consommation`), ce que le critère 3 exclut.
  - La consommation se calcule donc **uniquement entre relevés visibles du membre**. Le premier relevé
    visible d'un compteur n'a pas de consommation.
  - Le critère 4 tranche ce point, ce n'est donc pas un arbitrage.
- **Fiche en délai (s57)** : la jointure par date exclut déjà les relevés postérieurs à la vente.
  Appliquer quand même `isBeforeSale` pour une fiche `grace`, comme les factures : une seule règle
  pour toutes les données datées de l'espace.
- **Un terrain = un compteur** (s53, mémoire « Terrain = compteur + parcelles ») :
  - deux parcelles peuvent partager un compteur ;
  - regrouper par compteur dans chaque fiche, et nommer les parcelles du compteur et la fiche quand
    elle diffère du compte, comme une ligne de « Mes factures ».
- **Compteur remplacé** : un nouveau numéro sur la même parcelle forme une autre série. Aucun calcul
  ne traverse deux numéros.
- **Index en recul** : l'import de s17 le rejette. La règle doit quand même rester sûre (pas de
  consommation négative affichée comme un chiffre). À tester.
- **e2e et seed** :
  - L'e2e de s17 (`water-readings-import.spec.ts`) importe des relevés sur les compteurs
    `00TC000012`, `00TC000013`, `00TC000021` et `00TC000047`. Il **efface `00TC%`** à la fin.
  - Les relevés de l'e2e de s18 doivent donc avoir **leur propre préfixe** (`00TS…`), être insérés et
    effacés par la spec, et ne pas dépendre du seed. `water_reading.parcel_id` est indépendant de
    `parcel.meter_number`, ce qui rend l'insertion directe possible.
- **Comptes du seed TechCorp utiles** :
  - Lucie Moreau (`lucie.moreau@example.test`) : parcelle 21 actuelle, et parcelle 9 vendue le
    01/10/2019 à Marcel Laurent, qui n'a pas de compte. Sa fiche est `owner` (elle garde la 21).
  - Claire Meunier (`claire.meunier@techcorp-solutions.test`) : parcelles 12 et 13, deux compteurs
    dans une fiche.
  - Bernard Lefèvre : trois fiches, parcelles 61 à 63, sans compteur. Elles doivent le rester (e2e de
    s53 et s20).
  - Marketing Pro : `contact@sci-les-pins.test`, pour l'isolation entre associations.
  - Dubois et Roy (parcelle 47) n'ont pas d'email, donc pas de compte.
- **RLS** : non testable en unitaire. Le test d'accès croisé est un e2e (AGENTS.md).

## Open questions

- Comment l'e2e prouve « le nouveau voit l'inverse », alors que l'acquéreur de la parcelle 9 n'a pas
  de compte : relier temporairement un compte à sa fiche dans la spec, ou s'en remettre au test
  unitaire de la règle et à la jointure datée de s17 ? À trancher au plan, sans incidence produit.
- Placement de la carte et présentation par année : à trancher au design (agent).
