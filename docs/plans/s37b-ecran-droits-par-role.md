---
validated: yes
---

# Plan — Story s37b-ecran-droits-par-role

Branch: `feature/s37b-ecran-droits-par-role`, créée depuis `main` à jour **après la fusion de s37a**
(vérifier `origin/main..main` vide avant de brancher). Ne pas embarquer `docs/logs/`. Le commit de story
embarque la recherche s37b, le design (`.md` + `.html`), ce plan, puis la revue au ship.

Sources : `docs/research/s37b-ecran-droits-par-role.md` (renvoie à
`docs/research/s37a-droits-par-role-sans-ecran.md`, contexte de code partagé, section « Arbitrages »
liante), `docs/designs/s37b-ecran-droits-par-role.md` (+ `.html`, référence visuelle seulement),
`docs/plans/s37a-droits-par-role-sans-ecran.md` (décisions partagées), `docs/reviews/s37a-droits-par-role-sans-ecran.md`
(mineurs éventuels), [ADR 080](../decisions/080-droits-par-role-surcharge-chargee-avec-la-session.md).

Scission : s37 a été scindée le 3 décembre 2026 (décision de l'utilisatrice, plan validé). Ce plan
reprend les tâches 8 à 11 du plan unique de s37, plus l'entrée « Droits par rôle » de la barre latérale
(tirée de l'ancienne tâche 7). Le bloc d'isolation RLS de la table est livré par s37a.

## Target story

En tant que présidente, je règle ce que chaque rôle peut faire depuis le back-office, pour réserver ou
ouvrir une action sans dépendre du prestataire. Critères, dans l'ordre de la story :

1. Une page de back-office présente la matrice rôle × action et permet d'accorder ou de retirer un droit.
2. Retirer un droit depuis cette page bloque **immédiatement** l'action pour ses titulaires, en interface
   **et** côté serveur, vérifié de bout en bout (e2e).
3. La configuration réglée depuis la page est propre à chaque association : le Bureau d'une autre
   association garde le droit retiré dans la première.
4. La présidente ne peut jamais perdre le droit de modifier la matrice (anti-blocage), y compris par un
   enregistrement forgé côté serveur.

## Décisions

**Partagées avec s37a** (`docs/plans/s37a-droits-par-role-sans-ecran.md`, non rouvertes) : arbitrages
Q1 à Q11 (décisions 1 et 2), canal de session et règle de décision (3, 4), action
`association.permissions.manage` (5), `ACTION_MATRIX`, libellés et groupes (6), dépendances écrites
`requires` (7), stockage par écarts et `replaceActionOverridesTxnDao` (8), accès au back-office par rôle
(9), barre latérale filtrée (12).

**Propres à s37b** :

1. **Service de la matrice** : lecture gardée par `association.permissions.manage` ; modules actifs lus
   par le service d'organisation existant ; matrice construite par `buildPermissionMatrix` (s37a), jamais
   recalculée dans l'écran. Écriture : `safeParse` Zod, puis autorisation, puis validation contre le
   registre (rôle `owner` refusé, `member` refusé sur une action du back-office, action inconnue ou d'un
   module inactif refusée), écarts seuls (`overridesFromMatrix`) écrits sous
   `withTenant(organizationId)` — l'association vient du domaine, jamais du formulaire (ADR 003).
2. **Pas de cache** : la matrice et la décision se lisent par requête ; pas de `updateTag` (rien n'est
   caché). L'effet d'un enregistrement arrive à la requête suivante par le canal de session (ADR 080).
3. **Entrée « Droits par rôle »** (`/bureau/droits`) dans le groupe « L'association », après
   « Réglages », sans icône, `actionId: association.permissions.manage`, libellé
   `BureauIdentityPage.nav.permissions`. Masquée par le filtrage de s37a pour qui n'a pas l'action.
4. **Textes non tranchés par le design** : refus H — « Le réglage des droits par rôle ne vous est pas
   ouvert. Pour qu'un droit vous soit ouvert, adressez-vous à la présidence de l'association. » (reste
   vrai si le droit a été ouvert puis retiré au Bureau). Perte de l'identité par le Bureau : aucun
   avertissement (non dessiné). Confirmation G : seulement quand la personne connectée est du Bureau et
   décoche la case Bureau de « Modifier les droits par rôle » ; le serveur ne la bloque pas.
5. **Manques du design system** 1 à 8 (design) : composés avec les composants existants, laissés au
   design ; aucun ajout freestyle à `docs/design-system.md`.

## Tasks (ordered)

1. [x] **Service de la matrice (critères 1, 3, 4)** — dans `action-permission-service.ts` (posé par
       s37a) : `getPermissionMatrixService(organizationId)` (`canPerformAction(ASSOCIATION_PERMISSIONS_MANAGE)`,
       modules actifs de l'association, `buildPermissionMatrix`) et
       `savePermissionMatrixService(organizationId, input)` : schéma Zod dans `src/services/validation/`,
       `safeParse`, autorisation, validation contre le registre (décision 1 : ligne `owner` refusée —
       critère 4 côté serveur), écarts seuls écrits par `replaceActionOverridesTxnDao` sous
       `withTenant(organizationId)` ; rend le résumé des changements (pour l'alerte de succès D). Façade.
       **Vérif** : tests — présidente lit et écrit ; Bureau refusé par défaut, autorisé si ouvert ;
       SuperAdmin autorisé ; `member` refusé ; ligne `owner` refusée ; ligne `member` sur `news.manage`
       refusée ; case remise au défaut → aucune ligne ; `withTenant` reçoit l'association passée, jamais
       un identifiant du formulaire.
2. [x] **Écran `/bureau/droits` (design A à H, critère 1)** —
       `src/app/[locale]/(bureau)/bureau/droits/page.tsx` (garde `canManageCurrentPermissionsDal`, refus H
       avec barre latérale, `Suspense` + `skeleton` F), `actions.ts` (`requireActionAuth()`, tenant du
       domaine, `getTranslations`, `AuthorizationError` → message, pas de `updateTag`), DAL
       `src/app/dal/action-permission-dal.ts` (non cachée) ;
       `src/components/features/permissions/permission-matrix-form.tsx` (client, React Hook Form, patron
       `association-settings-form.tsx`) : une `card` par groupe, `table` + `checkbox` par cellule (nom
       accessible « {rôle} — {action} »), cellule présidence inactive + « Toujours », « — » + nom
       accessible pour Membre hors espace membre, `badge` « Modifié » + défaut écrit + « Rétablir le
       défaut », dépendances écrites (`requires`) en `meta`, « Tout rétablir par défaut », phrase
       `aria-live`, bouton unique désactivé sans changement, `alert` succès/échec, `alert-dialog` G ;
       cartes empilées sous 640 px, sans pagination. Composants existants seulement, aucun token ni
       composant nouveau. Textes `BureauPermissionsPage.*` (libellés des actions et groupes déjà posés par
       s37a). **Vérif** : tests du composant (25 lignes au défaut sans badge ; cocher → « 1 changement à
       enregistrer » ; présidence non modifiable ; Membre réglable seulement dans « Espace membre » ;
       dialogue G pour un Bureau seulement) ; test de l'action (refus traduit, appel de la façade avec le
       tenant du domaine).
3. [x] **Entrée « Droits par rôle » (décision 3)** — `bureau-sidebar.tsx` : entrée après « Réglages »
       avec `actionId: association.permissions.manage` ; `messages/fr.json`
       (`BureauIdentityPage.nav.permissions`). **Vérif** : test du composant — entrée visible seulement
       avec `association.permissions.manage` (présidente par défaut ; Bureau après ouverture), masquée
       sinon.
4. [x] **e2e de l'écran (critères 1, 2, 3, 4)** — `e2e/permissions.spec.ts` (série, lignes nettoyées en
       `afterAll` par `asMaintenance`) : présidente ouvre `/bureau/droits`, voit la ligne « Modifier les
       droits par rôle » verrouillée (4) ; retire `news.manage` au Bureau, enregistre → le compte Bureau,
       au rechargement, n'a plus « Actualités » dans la barre et voit le refus à l'adresse directe (2) ;
       Bureau sans entrée « Droits par rôle » et refusé à l'adresse directe, puis autorisé après
       ouverture par la présidente ; retrait de `shared.document.read` aux membres → le membre perd ses
       documents partagés ; un `member` n'atteint pas `/bureau` ; le Bureau de Marketing Pro
       (`127.0.0.1`) garde `news.manage` quand TechCorp (`localhost`) le retire (3). **Vérif** : e2e en CI
       GitHub (jamais en local) ; suites existantes, dont `action-permission-override-rls` (s37a), vertes
       sans modification.
5. [x] **Docs et contrôles** — `docs/architecture.md` si l'écran y est référencé (rubrique du
       back-office) ; manques 1 à 8 du design laissés au design (décision 5). **Vérif** : `pnpm lint`,
       typecheck, `pnpm check:rules`, `pnpm test --run` verts (copie sur disque local si le montage 9p
       fait expirer les workers ; un timeout ne compte jamais comme vert).

## Files touched

- Services : `action-permission-service.ts` (lecture et écriture de la matrice) + sa façade,
  `src/services/validation/` (schéma de la matrice).
- DAL : `src/app/dal/action-permission-dal.ts` (nouveau).
- Présentation : `src/app/[locale]/(bureau)/bureau/droits/` (nouveau : `page.tsx`, `actions.ts`),
  `src/components/features/permissions/` (nouveau), `bureau-sidebar.tsx` (entrée « Droits par rôle »),
  `messages/fr.json` (`BureauPermissionsPage.*` de l'écran, `BureauIdentityPage.nav.permissions`).
- Tests : nouveaux fichiers seulement (service de la matrice, formulaire, action, barre latérale) ;
  `e2e/permissions.spec.ts` (nouveau). Aucun test existant modifié.
- Docs : recherche s37b, design, plan, `docs/architecture.md` le cas échéant.

## Test strategy

- **Unitaires (Vitest, `pnpm test --run <chemin>`)** : service de la matrice (autorisation, validation
  anti-blocage et portée Membre, écarts seuls, `withTenant`) ; formulaire (états A à H) ; action ;
  entrée de la barre latérale.
- **Autorisation par appel direct** (critère 4) : enregistrement d'une ligne `owner` forgée refusé par
  le service, sans passer par l'interface.
- **e2e (Playwright, CI)** : effet au rechargement suivant, barre et adresse directe (critère 2) ;
  isolation entre deux tenants vue par l'écran (TechCorp `localhost`, Marketing Pro `127.0.0.1`,
  critère 3).

## Definition of Done

- Une PR, branche `feature/s37b-ecran-droits-par-role`, après la fusion de s37a ; un commit de story.
- Les quatre critères couverts par un test nommé.
- Rien de s37a réimplémenté : matrice par `buildPermissionMatrix`, écriture par
  `replaceActionOverridesTxnDao`, décision par `canPerformAction`.
- Présidence verrouillée côté serveur ; colonne Membre bornée à l'espace membre côté serveur.
- Aucun composant ni token inventé ; textes dans `messages/fr.json`.
- `/ks-review` passée sans critique ; e2e verts en CI.
