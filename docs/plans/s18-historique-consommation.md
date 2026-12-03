---
validated: yes
---

# Plan — Story s18-historique-consommation

Branch: `feature/s18-historique-consommation`

## Target story

**s18 — Consulter sa consommation d'eau.** Un membre voit, dans son espace, ses relevés par année avec
la consommation de chaque période, terrain par terrain. Contexte : `docs/research/s18-historique-consommation.md`.
Écran : `docs/designs/s18-historique-consommation.md` + `.html`.

Critères d'acceptation :

1. Un tableau des relevés par année, avec la consommation de la période.
2. Plusieurs terrains (s53) : une section par compteur, depuis l'accès unique, **sans total**.
3. Aucun relevé d'un autre membre, même en forgeant un identifiant (test d'autorisation croisée).
4. Parcelle vendue : le vendeur garde les relevés d'avant la vente, l'acquéreur voit ceux d'après.
5. Sans relevé, un message d'attente explicite.

### Choix fixés par ce plan

Ces choix découlent des critères, de l'ADR 079 et des précédents s19, s32 et s57. Aucun n'est un
arbitrage ouvert.

- **Consommation** : la différence avec le relevé **précédent visible du membre** sur le même compteur.
  - Le premier relevé visible d'un compteur n'a pas de chiffre. C'est le cas du premier relevé de
    l'acquéreur : le calculer révélerait l'index du vendeur (critère 3).
  - Aucun calcul ne traverse deux numéros de compteur.
  - Un index en recul ne donne jamais un chiffre négatif : il donne un marqueur.
- **Groupement** :
  - par fiche accessible, dans l'ordre de `getMyAccessibleProfiles` (ordre de « Mes terrains ») ;
  - puis par compteur dans la fiche, en nommant les parcelles portant ce compteur ;
  - puis par année du relevé, décroissante, et les relevés décroissants dans l'année.
- **Aucun total**, ni entre terrains ni par année (design).
- **Fiche en délai (s57)** : `isBeforeSale(readOn, access)` s'applique en plus de la jointure datée de
  s17, comme pour les factures.
- **Pas de `'use cache'`** ni de `'use cache: private'` : la DAL de l'espace n'en porte aucun (ADR 038).
  Ce choix prime sur la note de la story.
- **Erreur de lecture (1f)** :
  - la DAL attrape une erreur inattendue du service et rend `{status: 'unavailable'}`, que la carte
    affiche seule ;
  - elle journalise la classe de l'erreur, sans donnée ;
  - une `AuthorizationError` n'est pas attrapée.
- **Libellés** dans `MemberSpacePage.waterConsumption` (`messages/fr.json`).
- **Seed inchangé.** L'e2e insère et efface ses propres relevés, préfixe `00TS`. L'e2e de s17 efface
  `00TC%` et importe sur les compteurs `00TC` : aucun relevé partagé.

## Tasks (ordered)

1. [x] **Types et règle pure du calcul** — test d'abord.
   - Types dans `src/services/types/domain/member-space-types.ts` :
     - `MyWaterConsumptionDTO` = `{status: 'ready'; landCount; hasAnyReading; meters: MyMeterHistoryDTO[]}`
       | `{status: 'unavailable'}` ;
     - `MyMeterHistoryDTO` = `{meterNumber | null; parcelNumbers; holderName | null; soldOn | null;
years: {year; readings: MyWaterReadingDTO[]}[]}` ;
     - `MyWaterReadingDTO` = `{readOn; indexValue; isEstimated; consumption: number | null;
since: string | null; regression: boolean}`.
   - `src/services/rules/water-consumption-rules.ts` : `buildMeterHistories(…)` pure, sans base ni
     horloge.
   - Tests (`water-consumption-rules.test.ts`), **le cas de la vente écrit en premier** :
     - **Vente en cours d'année** : vendeur, relevés jusqu'à la veille de la vente ; acquéreur,
       premier relevé à `consumption: null`.
     - Deux relevés consécutifs : la différence et la date `since`.
     - Années décroissantes, relevés décroissants.
     - Deux parcelles sur un compteur : une seule section, deux numéros.
     - Compteur remplacé : deux séries, aucun calcul croisé.
     - Index en recul : `regression: true` et `consumption: null`.
     - Index estimé conservé.
     - Parcelle actuelle sans compteur : section `meterNumber: null`, sans relevé.
     - Compteur actuel sans relevé : section vide.
     - Parcelle vendue : `soldOn`.
2. [x] **Service `getMyWaterConsumptionService(organizationId)`** dans
       `src/services/member-space-service.ts`, exposé par `member-space-service-facade.ts`.
   - Comme `getMyInvoicesService` :
     - validation `memberProfileOrganizationIdSchema` ;
     - `getAuthUser()`, et sinon `AuthorizationError` ;
     - sous `withTenant`, `getMyAccessibleProfiles` ;
     - `undefined` sans fiche.
   - Pour chaque fiche, il lit :
     - `listWaterReadingsForMemberProfileDao(profile.id)`, filtré par `isBeforeSale` ;
     - `getCurrentParcelsByMemberDao` (compteurs actuels, parcelles sans compteur) ;
     - `getMemberFormerParcelsDao` (date de vente).
   - Puis il appelle la règle.
   - Tests (`src/services/__tests__/member-space-water-consumption.test.ts`, DAO mockés) :
     - sans session → refus ;
     - organisation invalide → erreur de validation ;
     - compte sans fiche → `undefined` ;
     - **le DAO n'est appelé qu'avec les identifiants des fiches du compte** (critère 3, côté
       service) ;
     - fiche `grace` : les relevés du jour de la vente et d'après sont écartés ;
     - fiche `closed` absente (rendue par `getMyAccessibleProfiles`) ;
     - deux fiches → deux groupes, dans l'ordre ;
     - `hasAnyReading` faux quand aucun relevé n'existe.
3. [x] **DAL `getMyWaterConsumptionDal()`** dans `src/app/dal/member-space-dal.ts`.
   - `cache(async () => …)`, tenant par `requireCurrentTenantDal()`, aucun `'use cache'`.
   - Une erreur inattendue donne `{status: 'unavailable'}` et un journal de la classe de l'erreur. Une
     `AuthorizationError` repart telle quelle.
   - Tests dans `member-space-dal.test.ts`.
4. [x] **Carte `MyWaterConsumptionCard`** + `MyWaterConsumptionCardLoading` dans
       `src/components/features/member-space/my-water-consumption-card.tsx`, sur le modèle de
       `my-invoices-card.tsx`. États 1a à 1f du design :
   - `table` en ordinateur et cartes empilées sous 640 px (§3.5) ;
   - `badge` `secondary` « Estimé par le releveur » ;
   - « Premier relevé de ce compteur ici » ;
   - index en recul ;
   - terrain sans compteur, compteur sans relevé ;
   - parcelle vendue avec sa phrase ;
   - vide (critère 5) : sans aucun relevé sur aucun terrain, la carte ne montre que le message
     d'attente, sans section ;
   - chargement, `alert` d'erreur.
   - Unités « m³ », dates `jj/mm/aaaa`, nombres formatés `fr-FR`. Libellés
     `MemberSpacePage.waterConsumption` dans `messages/fr.json`.
   - Tests (`my-water-consumption-card.test.tsx`) : chaque état ; aucun total affiché ; aucun
     identifiant dans le DOM.
5. [x] **Branchement dans l'espace.**
   - `MemberSpace` reçoit `waterConsumptionPromise` et rend la carte **après « Mes terrains », avant
     « Mes factures »**, derrière son propre `<Suspense>`. Elle n'apparaît que dans la forme avec
     parcelles.
   - `dashboard/page.tsx` crée la promesse.
   - Tests : `member-space.test.tsx` (ordre des cartes, absence dans les formes sans fiche et sans
     parcelle) et `dashboard/page.test.tsx`.
6. [x] **e2e `e2e/water-consumption.spec.ts`** (CI seulement). Elle insère des relevés `00TS…` par
       connexion de maintenance et les efface en `finally`.
   - **Critère 4, vendeuse** : Lucie Moreau (`lucie.moreau@example.test`), parcelle 9 vendue le
     01/10/2019. Elle voit les relevés de 2019 d'avant la vente, pas ceux de 2020, avec la phrase de
     vente.
   - **Critère 4, acquéreur** : `user@gmail.com` est relié temporairement à la fiche de Marcel Laurent
     (`member_profile_account`, précédent de s32 dans `member-documents.spec.ts`), puis délié en
     `finally`. Il voit les relevés de 2020, dont le premier sans consommation, et aucun de 2019.
   - **Critères 1 et 2** : Claire Meunier, parcelles 12 et 13 sur deux compteurs `00TS`. Elle voit
     deux sections, années et consommations, et aucun total.
   - **Critère 3** :
     - un membre de Marketing Pro (`contact@sci-les-pins.test`, `127.0.0.1`) ne voit aucun relevé de
       TechCorp ;
     - `/dashboard?memberProfileId=<fiche de Meunier>` pour Moreau ne montre rien de Meunier ;
     - une lecture directe sous le tenant B ne rend aucun relevé de A.
   - **Critère 5** : un compte avec parcelles et sans relevé (Bernard Lefèvre) voit le message
     d'attente.

## Files touched

- `src/services/types/domain/member-space-types.ts` (modifié)
- `src/services/rules/water-consumption-rules.ts` + `.test.ts` (nouveaux)
- `src/services/member-space-service.ts`, `src/services/facades/member-space-service-facade.ts`
  (modifiés)
- `src/services/__tests__/member-space-water-consumption.test.ts` (nouveau)
- `src/app/dal/member-space-dal.ts` + `.test.ts` (modifiés)
- `src/components/features/member-space/my-water-consumption-card.tsx` + `.test.tsx` (nouveaux)
- `src/components/features/member-space/member-space.tsx` + `.test.tsx` (modifiés)
- `src/app/[locale]/(app)/dashboard/page.tsx` + `page.test.tsx` (modifiés)
- `messages/fr.json` (modifié)
- `e2e/water-consumption.spec.ts` (nouveau)
- Documents de la story : recherche, design (`.md` + `.html`), plan.

Aucune migration, aucun modèle, aucun réglage, aucune action du registre : la lecture est celle du
membre sur ses propres fiches, comme « Mes factures ».

## Test strategy

- **Unitaires (Vitest)** :
  - la règle pure porte le calcul et les critères 1, 2 et 4 (cas de la vente écrit en premier) ;
  - le service porte l'autorisation : session, fiches du compte seules, délai s57 ;
  - la DAL porte le repli d'erreur ;
  - les composants portent les états du design et le critère 5.
- **e2e (Playwright, CI)** : la RLS, le croisement entre associations, l'identifiant forgé et la
  vente vue des deux côtés, sur une vraie base. Non lancé en local.
- `pnpm test --run`, ESLint et `tsc --noEmit` verts. Pas de `pnpm build` en local.

## Definition of Done

- Les cinq critères sont couverts par au moins un test, et la vente vue des deux côtés en e2e.
- Aucun `'use cache'` sur la lecture et aucun identifiant de fiche dans l'écran.
- Les journaux n'ont aucune donnée personnelle (l'intercepteur ne journalise ni les arguments ni les
  résultats).
- Aucune régression : suite unitaire verte, e2e existantes intactes (seed inchangé, préfixe `00TS`).
- Un seul commit de story sur `feature/s18-historique-consommation`, avec la recherche, le design et
  le plan. Revue passée, PR ouverte.
