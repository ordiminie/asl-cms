# ADR 086 — Export : état en table dédiée, tâche de fond du planificateur avec bail renouvelé, purge planifiée

- Status: accepted
- Date: 2026-12-09
- Scope: story s38-export-donnees

## Context

Critère 11 de s38 : la requête qui déclenche l'export répond tout de suite, une lecture concurrente du
site répond pendant la génération, la présidente est notifiée quand l'archive est prête. L'écran
(design s38) lit un état : demandé, en préparation, prête, en échec, expirée, avec le demandeur, les
dates et la taille. Arbitrages du 9 décembre 2026 : **une seule archive à la fois**, un nouvel export
remplace la précédente ; durée de conservation en paramètre d'association, défaut 7 jours, purge
automatique à échéance ; notification par email au demandeur seul et état visible à l'écran.

Le planificateur existe (ADR 006, ADR 052, s26) : `scheduled_job`, gestionnaires par `kind`, passage
immédiat par `after()` (`runImmediateCampaignPass`). Mais son verrou est réputé périmé après
**15 minutes** (`SCHEDULED_JOB_LOCK_STALE_MS`, global) : un export plus long serait repris par le
passage suivant pendant qu'il tourne encore. Et le service `asl-cms-planificateur` est
`Type=oneshot` : un passage long y retarde les tâches de toutes les associations.

## Decision

1. **Table d'état dédiée `data_export`**, scopée (RLS forcée, policy `tenant_isolation`), **une ligne
   par association** (clé primaire `organization_id`, `CASCADE`) : `generation_id` (UUID unique, nom
   de l'archive et clé d'idempotence des tâches), `status` (énuméré `data_export_status` : `requested`,
   `running`, `ready`, `failed`, `expired`), `requested_by_user_id` (vers `user`, `SET NULL`),
   `requested_at`, `started_at`, `heartbeat_at`, `ready_at`, `failed_at`, `expires_at`, `byte_size`.
   Elle est déclarée au registre d'exclusion de l'export (ADR 084) : c'est l'état de l'export lui-même.
   La règle « une archive à la fois » est structurelle.
2. **Demande** (Server Action → façade → service, autorisation par `canPerformAction` sur la nouvelle
   action `association.data.export`, `defaultRoles: ['owner']`) : dans un seul `withTenant`, verrou
   consultatif `data_export:{organizationId}` (patron `lockCampaignScheduleTxnDao`), refus si un export
   est `requested` ou `running` (résultat « déjà en préparation », pas une erreur), sinon nouvelle
   génération écrite sur la ligne et tâche `data_export.build` enfilée (`payload` : l'identifiant de
   génération seul). Après validation, l'archive précédente est effacée du disque (échec journalisé,
   sans effet sur la demande). L'action pose `after()` d'un passage immédiat limité aux gestionnaires
   de l'export et à cette association.
3. **Bail renouvelé, en plus du verrou du planificateur.** Le gestionnaire prend la génération par une
   mise à jour conditionnelle : `requested`, ou `running` dont le `heartbeat_at` est plus vieux que le
   **bail** (2 minutes). Il renouvelle `heartbeat_at` au plus toutes les 30 secondes pendant la
   génération (chaque renouvellement dans son propre `withTenant`). Si la prise échoue, un autre
   processus génère : le gestionnaire rend `released`, sans rien faire. Ainsi un passage qui reprend la
   tâche après 15 minutes ne lance **jamais** une seconde génération, et un processus mort (redémarrage
   pendant un déploiement) laisse un bail périmé que le passage suivant reprend de zéro.
4. **Aucune transaction longue.** La génération lit table par table, par pages de 500 lignes en
   pagination par clé primaire, **chaque page dans son propre `withTenant`** : une connexion n'est
   tenue que le temps d'une page, le site continue de répondre (pool de 10 en production). Le prix :
   l'archive n'est pas un instantané atomique, ce que dit le README.
5. **Fin** : archive renommée, ligne passée à `ready` avec `ready_at`, `byte_size` et
   `expires_at = ready_at + N jours`, N lu au paramètre `export.archive_retention_days` (registre
   ADR 016, défaut 7, de 1 à 30, modifiable par le bureau dans « Réglages ») ; tâche `data_export.purge`
   enfilée à `expires_at` ; email `board_notification` au demandeur seul (décompte du budget, report
   possible au lendemain, ADR 053), lien vers `/bureau/export` sur le domaine de l'association, jamais
   vers le fichier. Un échec de l'email n'annule pas l'archive. Un échec de génération efface la partie
   écrite et passe la ligne à `failed` (aucun email).
6. **Purge** : la tâche `data_export.purge` efface l'archive et passe la ligne à `expired` si la
   génération est toujours la même et l'échéance passée ; sinon elle ne fait rien. En lecture,
   l'écran et la route traitent toute archive dont l'échéance est passée comme expirée, même si la
   purge n'a pas encore tourné (minuterie absente ou en retard).

## Considered options

- Lire l'état dans `scheduled_job` (et la présence du fichier) — rejeté : ADR 052 a déjà écarté de
  lire un état visible dans le `payload` jsonb ; ni demandeur, ni taille, ni échéance n'y ont leur
  place, et une tâche terminée ne dit pas si l'archive a été purgée.
- Une ligne par export (historique) — rejeté : l'arbitrage veut une seule archive ; l'historique des
  demandes n'est pas demandé (s40 tracera ses propres demandes).
- Allonger le verrou du planificateur pour ce `kind` — rejeté : le délai est global et partagé par
  toutes les tâches (ADR 052) ; un délai par `kind` modifie le cœur du planificateur pour un cas.
- Découper l'export en tâches courtes (une par table) — rejeté : l'archive est un flux unique ;
  l'assembler par morceaux impose des fichiers intermédiaires et une reprise par morceau, pour un
  gain nul face au bail.
- Générer seulement par la minuterie — rejeté : jusqu'à 5 minutes d'attente, et la minuterie n'est
  pas encore installée sur le VPS ; le passage immédiat garde la génération dans le processus Next,
  dont `after()` est pleinement pris en charge par `next start`.
- Une transaction `REPEATABLE READ` pour tout l'export (instantané cohérent) — rejeté : tient une
  connexion et une transaction ouvertes pendant toute la génération.
- Notification par la table `notifications` — rejeté : sans `organization_id` ni écran.

## Consequences

- Nouvelle table scopée (65 tables, 46 scopées) : migration générée, migration RLS par
  `drizzle-kit generate --custom`, classement de `docs/architecture.md`, test d'accès croisé e2e.
- La purge dépend de la minuterie du planificateur, **non installée sur le VPS** à ce jour : à
  installer au prochain déploiement (déjà inscrit). Sans elle, l'archive expirée n'est plus servie
  mais reste sur le disque jusqu'au prochain export.
- Une génération reprise après la mort du processus tourne dans le service `oneshot` du planificateur
  et y retarde les autres tâches le temps de l'export : cas dégradé accepté.
- Un nouvel export efface l'archive prête **au lancement** : l'écran le dit avant le clic.
