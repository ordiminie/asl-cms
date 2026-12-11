# Revue — s40-export-membre (copie des données d'un membre)

Tour 3. Branche `feature/s40-export-membre`, jugée contre `main` (`git diff main...feature/s40-export-membre`). Ce tour relit comme du code neuf le seul commit ajouté depuis le tour 2, `c8c5ad92` (tâche 17 du plan, correctif CI e2e). Il relit ensuite tout le diff de la story pour chercher les régressions qu'il aurait pu introduire, et toutes les requêtes SQL de `e2e/member-data-copy.spec.ts` pour la même classe d'erreur.

## Tours 1 et 2 en bref

- **Tour 1** (Max severity: major, Ship allowed: yes) : deux majeurs. **M1** : la copie complète du bureau contournait le droit sur le fil s24, car le `requires` de la matrice n'était pas appliqué à l'exécution. **M2** : l'UUID d'une fiche non couverte passait par des lignes partagées (`campaign_recipient.member_profile_id`, `member_role_event.member_profile_id`). S'y ajoutaient les mineurs m1 à m5. Ils ont été corrigés par les tâches 13 à 16.
- **Tour 2** (Max severity: minor, Ship allowed: yes) : M1, M2, m1 et m2 sont corrigés. Cinq nouveaux mineurs, n1 à n5. m3 et m5 restent ouverts, m4 l'est en partie.
- **Après le tour 2**, le job CI « Tests e2e (build de production) » de la PR 105 a échoué dans le `beforeAll` (`seedFixture`). L'insertion dans `member_document` a renvoyé « inconsistent types deduced for parameter $1 ». Le tour 2 avait affirmé « contraintes NOT NULL / FK / unicité satisfaites » sur les fixtures e2e. Cette affirmation était juste, mais il n'avait pas contrôlé le typage des paramètres. Ce tour le fait pour toutes les requêtes.

## Verdict

Le correctif est juste, minimal et conforme à la tâche 17. Aucune autre requête de la spec ne présente la même erreur, ni d'autre erreur SQL détectable à la lecture. Aucun critique, aucun majeur. Pas de nouveau mineur. Les mineurs ouverts restent listés plus bas.

## Tests exécutés par le reviewer

- `pnpm exec eslint e2e/member-data-copy.spec.ts` : exit 0.
- `NODE_OPTIONS=--max-old-space-size=6144 pnpm exec tsc --noEmit` : exit 0.
- `pnpm test --run` (suite complète, sur le montage 9p) : **634/636 fichiers, 8429 tests passés, 1 ignoré, 2 en échec par timeout**. Les deux fichiers en cause sont `src/app/[locale]/fonts.test.ts` (5000 ms) et `src/lib/better-auth/magic-link-integration-imports.test.ts` (15000 ms). Aucun des deux n'est dans le diff de la story. Relancés seuls, ils passent : 5/5 et 2/2. Les timeouts viennent de la charge sur le montage 9p, pas de la story.
- e2e et `pnpm build` non lancés (CI seule, comme convenu).

## Le correctif `c8c5ad92`

Le diff touche une ligne de `e2e/member-data-copy.spec.ts` (253) et ajoute la section « Correctif CI — e2e » au plan, avec la tâche 17 cochée. Rien d'autre.

```sql
values ($1, $2, $3, $4, $5::date,
        $1::uuid::text || '/member-documents/' || $2::uuid::text || '/' || gen_random_uuid()::text || '.pdf',
        10)
```

1. **L'erreur de déduction est résolue.**
   - `pg` (node-postgres 8.22) envoie les paramètres sans OID, donc de type inconnu, et Postgres en déduit le type.
   - Le cast explicite `$1::uuid` fixe le type de `$1` à `uuid`. Le `$1` nu de la colonne `organization_id` (uuid) est ensuite converti vers ce même type, sans conflit. Idem pour `$2` et `member_profile_id` (uuid).
   - Avant le correctif, `$1::text` fixait `text`, et la conversion vers uuid de la colonne déclenchait l'erreur. Le cast `uuid → text` qui suit porte sur une expression déjà typée et ne touche plus au paramètre.
   - `$3` va dans `title` (text), `$4` dans `category_id` (uuid), et `$5::date` sert une seule fois. Chaque paramètre n'a donc qu'un type.
2. **Le `file_key` produit est identique à celui visé.**
   - Les ids viennent de `returning id` ou `select id`, que `pg` renvoie sous la forme canonique de Postgres : minuscules, avec tirets. `uuid::text` donne exactement cette chaîne.
   - Ce point compte : `archivePathOfKey` (`src/services/member-data-copy-build-service.ts:308-315`) exige le préfixe exact `${organizationId}/`. Il est respecté.
   - Le fichier lui-même n'existe pas sur disque. C'est sans conséquence : `openLocalStorageReadStream` renvoie `null` et la clé passe dans `missingFiles`, sans faire échouer la copie.
3. **Le plan est respecté.** La tâche 17 est exécutée comme écrite, sans autre changement de la fixture ni des assertions. `docs/logs/` reste non suivi et n'est pas embarqué.

## Requêtes de la spec contrôlées contre le schéma

Toutes les requêtes ont été comparées aux modèles (`src/db/models/`) et au dernier snapshot (`drizzle/migrations/meta/0099_snapshot.json`). Le snapshot sert pour les colonnes NOT NULL sans défaut, les CHECK et les FK restrictives. Les énumérations ont été vérifiées dans les migrations. `e2e/support/database.ts` n'est pas modifié par la story.

**Déjà passées en CI avant l'échec :** `insertUser`, `insertProfile`, `categoryOf`, le calcul du jour de vente, `member_profile_email`, `member_profile_account`, `parcel`, `parcel_ownership`, `water_reading` et `member_invoice` (`$4::date` répété, un seul type).

**Jamais exécutées en CI** (après `member_document` dans `seedFixture`, puis les 5 tests, `beforeEach` et `afterAll`). Résultat ligne par ligne :

| Requête | Constat |
| --- | --- |
| `member_note` (VALUES à deux lignes) | Chaque ligne est convertie vers les types des colonnes : `$1` et `$2` sont uuid dans les deux lignes, sans conflit. `'note'` et `'exchange'` appartiennent à `member_note_kind`, `'phone'` à `member_note_channel`. `member_note_channel_kind_check` est respecté (`note`/null, `exchange`/`phone`). `entry_date` reçoit une date. OK |
| `member_question` | `member_id`, `category_id` et `body` NOT NULL fournis. Catégorie du domaine `question`. OK |
| `incident_report` | `location` et `description` NOT NULL fournis. Paramètres uuid ou text sans cast concurrent. OK |
| `campaign` | Les 10 colonnes NOT NULL sans défaut sont fournies. `'sent'` appartient à `campaign_status`, `target_kind` est en text libre. `gen_random_uuid()` existe nativement en PG 17. OK |
| `campaign_part` | `number`, `scheduled_for`, `recipient_count` fournis. `'sent'` appartient à `campaign_part_status`. OK |
| `campaign_recipient` (×3) | `email`, `part_id` et `unsubscribe_token` fournis. `'sent'` appartient à `campaign_recipient_status`. Unicité `(campaign_id, lower(email))` et `(organization_id, unsubscribe_token)` respectée : trois adresses et trois jetons distincts. OK |
| `campaign_recipient_profile` (×4) | PK `(campaign_recipient_id, member_profile_id)` sans doublon. OK |
| `member_role_event` | `'member'` appartient à `organization_role` (`admin` renommé `board` en 0011, `member` inchangé). `'assignment'` appartient à `member_role_event_reason`. OK |
| `cleanUp` | `$1` et `$2` sont des text sous `LIKE`. `uuid[] && array(select uuid)` est cohérent. `requester_user_id` (uuid) est comparé à `"user".id` (uuid). L'ordre des suppressions respecte toutes les FK `restrict` vers `member_profile`, `parcel` et `association_category`. Les campagnes sont supprimées en cascade. `scheduled_job.payload->>'copyId'` correspond aux payloads `{copyId}` du service (`member-data-copy-service.ts:347, 507`). OK |
| `resetRateLimits` | `slug = any($1)` avec un tableau JS, déduit en `text[]`. OK |
| `latestCopyOf` | `$1` est comparé à des colonnes uuid. `'online'` et `'mail'` appartiennent à `member_data_copy_channel`. `member_profile_ids` (uuid[], OID 2951) est bien parsé en tableau par pg-types, donc `[...ids].sort()` est valide. OK |
| Accès croisé | `'failed'` appartient à `member_data_copy_status`. La lecture sans scope vaut 0 ligne (`current_setting(..., true)` renvoie NULL dans la policy 0099), sans erreur. OK |
| Purge | `expires_at` n'est soumis à aucun CHECK. `kind = 'member_data_copy.purge'` correspond à `MEMBER_DATA_COPY_PURGE_JOB_KIND`, et `idempotency_key = copyId` correspond au service (:505). OK |

Aucun paramètre n'a deux types. Il n'y a ni valeur d'énumération inexistante, ni colonne NOT NULL omise, ni insertion text vers integer ou date sans cast que Postgres ne saurait résoudre. Limite : la logique des 5 tests jamais exécutés (contenu des archives, emails) n'est vérifiée que par la CI. Elle a été relue au tour 2 et le correctif n'y touche pas.

## Statut des constats

| Constat | Statut |
| --- | --- |
| M1 — droit sur le fil s24 contournable | Corrigé (tour 2) |
| M2 — UUID d'une autre fiche via une ligne partagée | Corrigé (tour 2) |
| m1 — relance d'une copie dont la fiche est supprimée | Corrigé (tour 2) |
| m2 — lignes de la fiche du titulaire concernant un proche | Corrigé (tour 2) |
| m3 — date future refusée seulement côté client en e2e | Ouvert |
| m4 — fixture e2e sans multi-parcelles, groupe ni compteur partagé | En partie |
| m5 — `emptyMemberCopyKeys` utilisée par les seuls tests (`member-data-copy-scope-rules.ts:54`) | Ouvert |
| n1 — ADR 088, décision 6 : exclusion `campaign_recipient.member_profile_id` et registre `MEMBER_COPY_FOREIGN_PROFILE_COLUMNS` absents | Ouvert |
| n2 — ADR 089, décision 8, et `docs/architecture.md:517` : les trois droits ne sont pas écrits | Ouvert |
| n3 — pas de test de relance avec un droit retiré | Ouvert |
| n4 — `MEMBER_DATA_COPY_REQUIRED_ACTIONS` recopie à la main le `requires` de la matrice | Ouvert |
| n5 — la mise à blanc de `member_role_event.member_profile_id` n'est pas dite dans le README de l'archive | Ouvert |

Détail cosmétique (déjà noté au tour 2) : `recipient_count` de la campagne de fixture vaut 2 pour 3 destinataires.

## Nouveaux constats

### CRITICAL

Aucun.

### MAJOR

Aucun.

### MINOR

Aucun nouveau. Les mineurs ouverts restent consignés ici pour le tour final des mineurs.

## Plan

La tâche 17 est présente, cochée et exécutée comme écrite. Rien hors plan. Les tâches 1 à 16 sont inchangées depuis le tour 2.

Max severity: minor
Ship allowed: yes
