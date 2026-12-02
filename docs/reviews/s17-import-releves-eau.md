# Revue — s17-import-releves-eau

- Date : 2026-12-02
- Diff relu : `git diff main...feature/s17-import-releves-eau` (commit `87ef7411`)
- Relecteur : subagent `reviewer`, contexte neuf, lecture seule
- Tour : 1

Je n'ai trouvé aucun bloquant : six points mineurs, aucun majeur, aucun critique.

## Constats

### Mineurs

1. **La tâche 7 du plan est cochée alors qu'une partie n'a pas été faite** (écart (a))
   - Où : `docs/plans/s17-import-releves-eau.md:130-133`. La liste « Files touched » (l. 188) annonce aussi `src/lib/emails/email-registry.ts`.
   - Le gabarit n'est pas inscrit au « registre des gabarits ». Sur le fond, l'écart est **acceptable**. `EMAIL_REGISTRY` ne sert qu'à la page d'envoi de test du SuperAdmin. Il ne contient pas non plus l'alerte de s19 (`invoice-status-alert`) que le plan prenait pour modèle.
   - Correction : une ligne au plan ou à la PR qui explique l'écart, pour que la case ne laisse pas croire que c'est fait.

2. **Le texte dit « recopié tel qu'il est lu », alors que le compteur est normalisé** (écart (e))
   - Où : `src/db/models/water-reading-model.ts:24-25` et `docs/architecture.md:460`.
   - Le mappeur applique `trim().toUpperCase()` (`src/lib/import/water-readings-mapper.ts`). La normalisation est **acceptable** : le plan la prévoit (tâche 2), et lecture, comparaison et écriture utilisent la même clé. Seul le texte est faux.
   - Correction : écrire « recopié normalisé (sans espaces autour, en majuscules) ».

3. **Une écriture qui échoue ne laisse aucune trace dans les journaux**
   - Où : `src/services/water-reading-import-service.ts:855` (`catch {}` dans `writeLine`). Même chose à la l. 920 pour `sendReport`, qui journalise un message fixe sans la cause.
   - Scénario : une contrainte ou une erreur de connexion fait échouer des lignes. Le bureau voit « Enregistrement interrompu », mais l'exploitant n'a rien pour diagnostiquer, ce que `rule-general-technical` interdit.
   - Correction : journaliser la classe ou le code de l'erreur (par exemple `error.code` de Postgres) avec le numéro de ligne, sans valeur métier. Cela respecte l'ADR 047.

4. **L'assertion « sans nom » de l'e2e ne vise que le nom écrit dans le fichier**
   - Où : `e2e/water-readings-import.spec.ts:252`. `FILE_OWNER_NAME` vient de la colonne « Propriétaire », que le mappeur ne lit jamais.
   - Le vrai risque, un nom issu de la base (`parcelMismatches[].memberName`), est couvert en unitaire : `src/services/__tests__/water-readings-report-email-service.real-i18n.test.tsx:194-196`.
   - Correction (facultative) : ajouter en e2e des `not.toContain` sur les noms du seed.

5. **L'email ne nomme pas qui a fait l'import, contrairement à la maquette** (écart (b))
   - **Acceptable** : le plan, tâche 7, demande un email « sans nom ni parcelle », et il prime sur la maquette.
   - Correction : signaler l'écart dans la PR, ou corriger la maquette.

6. **`action-registry-types.test.ts` n'a pas de cas pour `water.reading.import`**
   - La matrice d'autorisation est testée dans `src/services/__tests__/water-reading-import-service.test.ts:345-376`. Il ne manque que la ligne qui fige `defaultRoles: ['owner','board']`, comme le fait le cas de `member.contact.import`.

### Écarts déclarés par l'implémenteur

- **(a)** Registre des gabarits : acceptable, voir constat 1.
- **(b)** Nom de la personne qui importe absent de l'email : acceptable, voir constat 5.
- **(c)** Nouveau motif `write_failed` : acceptable. Il découle de la tâche 6 (une ligne en échec n'arrête pas les suivantes). Ses libellés sont présents à l'écran et dans l'email, et les 10 motifs sont présents des deux côtés.
- **(d)** `admin@gmail.com` promu au Bureau pendant la spec, puis remis `member` : acceptable. C'est le rôle du seed, `member-roles.spec.ts` fait de même, et la CI tourne avec `workers: 1`.
- **(e)** Compteur normalisé : acceptable, voir constat 2.

## Ce que j'ai vérifié

**Tests**

- `pnpm test --run` : 7175 passés, 2 en échec, 1 ignoré.
- Les deux échecs sont des « Test timed out » du montage 9p, dans `fonts.test.ts` et `magic-link-integration-imports.test.ts`, que la story ne touche pas. Relancés seuls : `Tests 7 passed`.
- `tsc --noEmit` : aucune erreur. ESLint sur les fichiers du diff : aucune erreur. Ni build ni e2e lancés en local, comme prévu.

**Références**

- Chaque symbole importé a été ouvert, dont `readCsv`, `ownerAt`, `canPerformAction`, `withTenant`, `getDb` et `sendEmailService`.
- Tous existent avec la signature utilisée.

**Multi-tenant**

- `water_reading` porte `organization_id`.
- La migration 0089 active **et force** la RLS, avec la policy `tenant_isolation`.
- La table est classée dans `docs/architecture.md`, et le test d'inventaire RLS est vert.
- Les nouveaux DAO passent par `getDb()` sous `withTenant`, et le diff n'ajoute aucun `withRlsBypass`.
- L'e2e contient un test d'accès croisé en lecture et en écriture.

**Critère 4 (propriétaire à la date du relevé)**

- Aucune colonne de propriétaire. La règle `ownerAt` lit des périodes demi-ouvertes.
- Le test de la vente en cours d'année vérifie que la veille va au vendeur, et le jour de la vente comme les jours suivants à l'acquéreur.
- C'est cohérent avec la parcelle 47 du seed.

**Idempotence**

- Une même cible `UNIQUE (organization_id, meter_number, read_on)` dans le modèle, la migration 0088 et `onConflictDoNothing`.
- Un relevé réimporté avec une autre valeur rejette la ligne (`conflicting_reading`).

**Autorisation**

- `WATER_READING_IMPORT` est accordée par défaut à `owner` et `board`.
- Le contrôle est fait dans le service, avant toute lecture du fichier, ainsi que dans la page et la DAL.
- Le tenant vient de `requireCurrentTenantDal`, jamais d'un champ du formulaire.

**Email**

- Un seul point d'envoi, `sendEmailService`, avec la nature `board_notification`.
- Le budget quotidien et le report d'envoi s'appliquent.
- Destinataires : comptes Présidence et Bureau, dédoublonnés, SuperAdmin exclu.
- L'email ne transmet que des comptages, des numéros de ligne et des compteurs.

**ADR 047**

- L'intercepteur ne journalise pas les détails, et le service ne journalise que des comptages, ce qu'un test vérifie.
- Le rapport n'est enregistré nulle part.

**Migrations**

- La chaîne des snapshots est cohérente : 0087 → 0088 → 0089.

**Dépôt public**

- Fixture, seed et tests n'utilisent que des valeurs fictives.
- Aucun fichier de `docs/inputs/` ni de `docs/logs/` n'est commité.

**ADR 010**

- Les destinataires sont lus par rôle (arbitrage du 02/12), et les libellés sont dans `messages/fr.json`.

**Régressions**

- Le seed ajoute un compteur aux parcelles 12, 13, 21 et 47, et laisse les parcelles 61 à 63 sans compteur, comme l'attendent les e2e existantes.
- La FK `RESTRICT` ne gêne pas les nettoyages e2e existants.

Max severity: minor
Ship allowed: yes
