# ADR 089 — Copie des données d'un membre : une trace par demande, cycle de vie à bail, livraison tracée

- Status: accepted
- Date: 2026-12-10
- Scope: story s40-export-membre

## Context

La demande d'une copie et sa livraison doivent être tracées avec leur date, pour prouver le respect
du délai légal d'un mois (critère 7), et cette trace doit être exportée par s38 ou déclarée exclue
avec motif (critère 8). Deux canaux coexistent : en ligne, par le membre connecté ; au bureau, pour
une demande reçue par courrier ou en personne, avec ou sans compte (critère 6, un quart des membres
ne se connectera jamais).

L'état de l'export d'association (`data_export`, ADR 086) porte une ligne par association : une copie
de membre ne peut pas y vivre, la règle « une à la fois » bloquerait l'association entière. Les
arbitrages du 10 décembre 2026 fixent : la livraison en ligne est le premier téléchargement ; la
remise du bureau est déclarée avec sa date (« Marquer comme remise ») ; la date de réception d'une
demande au bureau est saisie (défaut aujourd'hui, jamais dans le futur) et la date d'enregistrement
est conservée à côté.

## Decision

1. **Table `member_data_copy`, une ligne par demande**, jamais purgée avec l'archive. `id` UUID =
   identifiant de l'archive ; `organization_id` (`CASCADE`) ; `channel` (`online` / `mail` /
   `in_person`, vocabulaire de `member_note_channel`) ; `subject_member_profile_id` (fiche ouverte
   au bureau, nulle en ligne, `SET NULL`) ; `member_profile_ids uuid[]` — **instantané** des fiches
   couvertes, sans clé étrangère : la trace survit à la fiche, vide pour un proche ;
   `requester_user_id` (`SET NULL`) ; `received_on` (date saisie au bureau, jour de Paris de la
   demande en ligne) ; `requested_at` (enregistrement) ; `status` (`requested` / `running` /
   `ready` / `failed` / `expired`) ; bail `heartbeat_at` ; `ready_at`, `failed_at`, `expires_at`,
   `byte_size` ; remise `delivered_on`, `delivery_mode` (`download` / `mail` / `in_person`),
   `delivered_recorded_at`, `delivered_by_user_id` (`SET NULL`). `CHECK` : mode ssi date de remise ;
   remise ≥ réception ; en ligne ⇔ mode `download` (quand une remise existe) ; une copie en ligne n'a
   pas de fiche ouverte. Index `(organization_id, requester_user_id)` et GIN sur
   `member_profile_ids` (historique d'une fiche par `@>`). RLS forcée, policy `tenant_isolation`.
2. **« Remise » n'est pas un statut** : c'est `delivered_on`. Une copie remise peut ensuite expirer.
3. **Une préparation à la fois** : en ligne par **compte demandeur**, au bureau par **fiche
   ouverte**. Verrou consultatif par transaction ; une seconde demande rend `already_running`, sans
   écriture.
4. **Remplacement** : une nouvelle demande passe à `expired` la copie `ready` précédente du même
   demandeur (ou de la même fiche) et efface son archive après validation ; la trace reste.
5. **Relance d'un échec** : la **même ligne** repasse à `requested` (même `id`, même
   `received_on`, même `requested_at`) et une nouvelle tâche est enfilée. Une seule mécanique pour
   les deux canaux.
6. **Livraison en ligne** : `delivered_on` (jour de Paris), `delivery_mode = 'download'`,
   `delivered_recorded_at` posés à l'ouverture réussie du flux **par le demandeur**, une seule fois
   (mise à jour conditionnelle `delivered_on is null`).
7. **Remise au bureau** : une seule fois (refus si déjà remise : la trace est une preuve), sur une
   copie du bureau `ready` ou `expired` ; date ≤ aujourd'hui (Paris) et ≥ `received_on` ; mode
   `mail` ou `in_person`. Validation Zod client et serveur.
8. **Téléchargement** : copie en ligne → le seul compte demandeur ; copie du bureau → tout compte
   qui porte `member.data.copy`. Toute autre situation → 404 (401 sans session).
9. **Archives** sous `{DATA_EXPORT_ROOT}/{org}/member-copies/{id}.zip`
   (`memberDataCopyArchivePathOf`, mêmes gardes UUID et confinement que s38) : séparation
   structurelle d'avec l'archive d'association. Nom au téléchargement `copie-donnees-AAAA-MM-JJ.zip`,
   sans donnée nominative.
10. **Tâches de fond** `member_data_copy.build` et `member_data_copy.purge` (patron ADR 086 : bail de
    2 minutes, battement de 30 secondes, une page de 500 lignes par `withTenant`, aucune
    transaction tenue pendant la génération), passage immédiat par `after()`. Conservation :
    `export.archive_retention_days` (ADR 010), purge à l'échéance qui garde la ligne.
11. **Droit du bureau** : action réservée `member.data.copy` (`owner`, `board` par défaut, groupe
    « membres », `requires` gestion des fiches **et** du fil s24, puisque la copie complète le
    contient). **Aucune action côté membre** : un droit RGPD ne se désactive pas par réglage ; il
    suffit que l'espace serve au moins une fiche du compte.
12. **Email « copie prête »** au demandeur seul, décompté du budget quotidien et reportable :
    nouvelle nature `member_notification` pour la copie en ligne (au membre, lien `/dashboard`),
    `board_notification` pour la copie du bureau (au membre du bureau, lien vers la fiche).
    Référence `{type: 'member_data_copy', id}`. Un échec d'email n'annule pas la copie ; le lien
    mène à un écran, jamais au fichier.
13. **Trace exportée par s38** : `member_data_copy` est sous RLS forcée, décrite au README
    (`DataExport.readme.tables.member_data_copy`) et classée dans `docs/architecture.md` ; le test de
    complétude de s39 reste vert **sans** exclusion. Elle est en revanche **hors de la copie** elle-même
    (ADR 088) : c'est l'historique tenu par le bureau.

## Considered options

- Une ligne par membre (dernière demande seulement) — rejetée : la preuve du délai exige la trace de
  **chaque** demande et de sa remise.
- Réutiliser `data_export` avec un discriminant — rejetée : une ligne par association (ADR 086 §1),
  la règle « une à la fois » bloquerait l'association entière.
- Une table de liaison copie ↔ fiche avec clé étrangère — rejetée : la trace disparaîtrait ou
  bloquerait la suppression d'une fiche ; l'instantané `uuid[]` survit et suffit à l'historique.
- « Livrée » = archive prête, ou email parti — rejetée par l'arbitrage : le délai court jusqu'à la
  mise à disposition effective (premier téléchargement) ou à la remise déclarée.
- Un statut `delivered` — rejeté : une copie remise peut encore expirer ; deux faits, deux colonnes.
- Archives au même niveau que l'export d'association (`{org}/{id}.zip`) — rejetée : la séparation
  structurelle évite toute confusion de purge (piège 17 de la recherche).
- Détourner la nature `board_notification` pour l'email au membre — rejetée : la vue « Envois en
  attente » doit dire à qui part l'email ; `member_notification` est reportable comme elle.
- Une action de la matrice côté membre — rejetée : un droit d'accès RGPD ne se ferme pas par réglage.

## Consequences

- La purge efface l'archive, jamais la ligne : la table grandit d'une ligne par demande, sans
  donnée nominative au-delà des identifiants.
- `CHECK` sur la fiche ouverte : il interdit une fiche ouverte en ligne mais ne l'exige pas au
  bureau, pour que `SET NULL` à la suppression d'une fiche laisse la trace en place.
- La relance réutilise la ligne : `failed_at` est remis à zéro, la trace garde la date de réception
  et d'enregistrement d'origine.
- Au déploiement : rien de nouveau côté serveur (même `DATA_EXPORT_ROOT`) ; la minuterie du
  planificateur est requise pour la purge.
