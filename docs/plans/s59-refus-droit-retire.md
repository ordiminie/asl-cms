---
validated: yes
---

# Plan — Story s59-refus-droit-retire

Branch: `feature/s59-refus-droit-retire`, créée depuis `main` à jour (vérifier `origin/main..main` vide
avant de brancher). Ne pas embarquer `docs/logs/`. Le commit de story embarque la recherche, le design
(`.md` + `.html`) et ce plan ; la revue arrive au ship.

Sources : `docs/research/s59-refus-droit-retire.md` (inventaire des 53 refus avec fichier:ligne, garde
et namespace ; liste des 19 tests de rendu touchés ; pièges), `docs/designs/s59-refus-droit-retire.md`
(+ `.html`, référence visuelle seulement), `docs/reviews/s37b-ecran-droits-par-role.md` (mineur 1,
origine de la story).

## Target story

En tant que membre du Bureau à qui un droit a été retiré, je lis en arrivant sur la page concernée que
ce droit n'est pas ouvert à mon rôle et que la présidence peut me le rendre. Critères :

1. Sur toute page du back-office gardée par une action du registre, un membre du Bureau sans cette
   action voit un refus qui dit que le droit n'est pas ouvert à son rôle et renvoie à la présidence ;
   plus de « réservée au bureau » ni de « adressez-vous à un membre du bureau ».
2. Le refus de rôle rendu par le layout reste inchangé (`BureauAccessDenied` par défaut, ou
   `MemberSpaceAccessDenied` pour un simple membre), testé.
3. Le refus garde la barre latérale et propose un retour vers une page accessible au rôle ; l'écran des
   droits (s37b) garde son texte dédié.
4. Textes dans `messages/fr.json` ; un seul texte « droit retiré » pour toutes les pages gardées par une
   action.
5. e2e : la présidente retire un droit au Bureau depuis `/bureau/droits`, le compte Bureau lit le nouveau
   refus à l'adresse directe.

## Décisions

1. **Texte** (design) : nouveau namespace `BureauActionDenied` dans `messages/fr.json`, apostrophes
   typographiques `’` :
   - `title` : « Cette page ne vous est pas accessible »
   - `description` : « Cette page relève d’un droit qui n’est pas ouvert à votre rôle. Pour qu’il vous
     soit ouvert, adressez-vous à la présidence de l’association. »
   - `back` : « Revenir à l’accueil du site »
2. **Retour vers `/`** (design) : aucune page du back-office n'est garantie au Bureau (`/bureau` redirige
   vers `/bureau/pages`, gardée par `page.manage`, réglable) ; `/` est public. C'est déjà le
   `backHref` par défaut du composant.
3. **Mécanique : namespace explicite sur chaque page gardée par une action.** Le défaut de
   `BureauAccessDenied` reste `BureauIdentityPage.denied` (le refus de rôle du layout, critère 2) : le
   layout, `layout.test.tsx` et `bureau-access-denied.test.tsx:12-31` ne changent pas. Contre la
   rechute (une future page qui oublierait le namespace), un test statique vérifie que toute page sous
   `(bureau)/bureau/` qui rend `<BureauAccessDenied` lui passe un namespace.
4. **Textes dédiés de s56 et s17 remplacés par le texte unique** (critère 4, qui n'exempte que s37b) :
   `proprietaires/mise-a-jour` et `proprietaires/releves-eau` passent à `BureauActionDenied`, retour `/`.
   Leurs namespaces `BureauMemberAnnualImport.denied` et `BureauWaterReadingImport.denied` sortent de
   l'union du composant et de `messages/fr.json` (« réservée à la présidence » devenait faux quand la
   présidence ouvre puis referme le droit au Bureau ; leur retour `/bureau/proprietaires` pouvait
   boucler).
5. **Refus de s37b** : texte dédié conservé (critère 3), mais son lien de retour passe à `/` avec
   « Revenir à l’accueil du site » (arbitrage de l'utilisatrice du 4 décembre 2026 : « Revenir aux
   pages » → `/bureau/pages` pouvait mener à un second refus si `page.manage` est retiré au Bureau).
   `bureau/droits/page.tsx` ne passe plus de `backHref` ; la clé `BureauPermissionsPage.denied.back`
   prend le nouveau libellé.
6. **Tests de rendu existants** : 19 tests de pages et `e2e/permissions.spec.ts:185` assertent le titre
   « réservée au bureau » sur un refus d'**action**. Les mettre à jour vers le nouveau texte est la
   conséquence mécanique de la story, pas une modification d'un test d'autorisation : la décision
   d'autorisation (gardes, `canPerformAction`) ne change pas et aucun test qui l'asserte ne bouge. Le
   nouveau titre étant partagé avec d'autres refus, les assertions portent sur la **description**.
7. **Hors périmètre** : les messages `errors.forbidden` des Server Actions (« Cette action est réservée
   au bureau… ») ont le même défaut ; à signaler dans la PR comme suite possible. Le §9 du design system
   et l'écart tiroir 768/1024 px (gaps du design) ne sont pas touchés.

## Tasks (ordered)

1. [x] **Texte et composant** — `messages/fr.json` : namespace `BureauActionDenied` (décision 1) ;
       retrait de `BureauMemberAnnualImport.denied` et `BureauWaterReadingImport.denied` (décision 4,
       après vérification par grep qu'aucun autre code ne les lit). `bureau-access-denied.tsx` : union
       `namespace` = `BureauIdentityPage.denied` | `BureauActionDenied` | `BureauPermissionsPage.denied` ;
       JSDoc corrigée (« sans barre latérale » est faux pour un refus de page). **Vérif** :
       `bureau-access-denied.test.tsx` — cas sans prop inchangé ; nouveau cas `BureauActionDenied`
       (titre, description exacte, lien « Revenir à l’accueil du site » vers `/`) ; cas s56/s17 retirés
       ou remplacés.
2. [x] **Pages gardées par une action** — les 49 pages sans namespace + `proprietaires/mise-a-jour` +
       `proprietaires/releves-eau` (liste exacte : inventaire de la recherche) passent
       `namespace="BureauActionDenied"`, sans `backHref`. Rien d'autre ne change dans ces pages (garde,
       ordre, `notFound()`). `bureau/droits/page.tsx` : retour vers `/` (décision 5).
       **Vérif** : les 19 tests de rendu listés par la recherche assertent la nouvelle description ;
       `layout.test.tsx` vert sans modification.
3. [x] **Garde contre la rechute** — test statique (Vitest, `node`) : parcourt
       `src/app/[locale]/(bureau)/bureau/**/page.tsx`, échoue si un `<BureauAccessDenied` y est rendu
       sans `namespace`. **Vérif** : le test échoue si on retire le namespace d'une page (contrôlé
       localement), passe sur l'état final.
4. [x] **e2e (critère 5)** — `e2e/permissions.spec.ts` test 3 : la présidente retire `news.manage` au
       Bureau, le Bureau sur `/bureau/actualites` lit la description de `BureauActionDenied` et le lien
       « Revenir à l’accueil du site » ; `BUREAU_DENIED_TITLE` remplacé. Les tests qui visent le refus
       du layout (simple membre) inchangés. **Vérif** : e2e en CI GitHub, jamais en local.
5. [x] **Contrôles** — `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm check:rules`, `pnpm test --run`
       verts (copie sur disque local si le montage 9p fait expirer des workers ; un timeout n'est jamais
       vert).

## Files touched

- `messages/fr.json`
- `src/components/features/association/bureau-access-denied.tsx` (+ son test)
- 51 pages sous `src/app/[locale]/(bureau)/bureau/` (+ `droits/page.tsx`, retour vers `/`)
- 19 tests de rendu de ces pages (texte attendu)
- Nouveau : test statique de garde (emplacement à côté du composant ou sous `src/app/[locale]/(bureau)/`)
- `e2e/permissions.spec.ts`
- Docs : recherche, design, plan

Non touchés : `src/app/[locale]/(bureau)/layout.tsx`, `layout.test.tsx`, `member-space-access-denied.tsx`,
gardes et services d'autorisation, `noindex-layouts.test.ts`.

## Test strategy

- **Unitaires** : composant (nouveau namespace, défaut inchangé) ; pages (description du nouveau refus) ;
  layout (refus de rôle inchangé, critère 2) ; test statique anti-rechute (critère 4).
- **e2e (CI)** : critère 5 depuis l'écran des droits, assertion sur la description (titre partagé).

## Definition of Done

- Une PR, un commit de story, branche `feature/s59-refus-droit-retire`.
- Plus aucune page gardée par une action ne rend le texte de rôle ; le refus de rôle du layout inchangé.
- Un seul texte de refus d'action, dans `messages/fr.json` ; aucun composant ni token nouveau.
- `/ks-review` passée sans critique ; e2e verts en CI.
