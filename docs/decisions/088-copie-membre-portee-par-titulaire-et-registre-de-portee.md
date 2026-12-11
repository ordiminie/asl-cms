# ADR 088 — Copie des données d'un membre : portée par l'adresse titulaire, registre de portée à défaut fermé

- Status: accepted
- Date: 2026-12-10
- Scope: story s40-export-membre

## Context

s40 donne à un membre la copie des données que l'association détient sur lui (RGPD art. 15). Le
piège est l'inverse de celui de l'export d'association (ADR 084) : là, l'exhaustivité ; ici, la
**stricte limitation** — rien qui concerne un autre membre, « pas même dans un fichier partagé ».

Ce qui rend la portée délicate (recherche s40, §1 à §3) :

- l'espace membre ne distingue pas titulaire et proche : `getMyAccessibleProfiles` rend toutes les
  fiches reliées au compte, celles où il n'est qu'adresse supplémentaire comprises (s53, s54) ;
- le rattachement à un membre suit des chemins différents selon la table : par la fiche
  (`member_profile_id`, `member_id`), par le compte (`target_user_id`, `user_id`), par une parcelle
  sur une période de propriété (`water_reading`), par un objet intermédiaire
  (`incident_report_event` → `incident_report`, `campaign_recipient` →
  `campaign_recipient_profile`) ;
- une parcelle vendue garde des données « acquises » au vendeur pour sa période, et pas au-delà ;
  l'espace masque en délai de grâce ce qui est daté du jour de la vente ou après (ADR 075 §5) ;
- `parcel.meter_number` est l'état **courant** de la parcelle : celui d'un acquéreur, peut-être ;
- le fil privé du bureau (s24) est retiré de la copie en ligne, en attente de l'avis du conseil
  RGPD, mais figure dans la copie complète produite par le bureau ;
- une table ajoutée demain, sous RLS forcée, ne doit ni fuiter dans la copie ni y manquer sans bruit.

## Decision

1. **Fiches couvertes en ligne = adresse titulaire.** La copie en ligne couvre les fiches de
   l'association dont le compte demandeur est l'adresse **titulaire active** (`holderUserIdSql() =
userId`), et parmi elles celles que l'espace sert encore (fiches `closed` exclues). Un proche
   (adresse supplémentaire seulement) ne reçoit **que les données de son compte** — jamais une ligne
   de la fiche du parent, ni sa propre adresse supplémentaire sur cette fiche. Une fiche en délai est
   **coupée au jour de la vente** pour ses relevés, factures et documents (`isBeforeSale`).
2. **Fiches couvertes au bureau** : la fiche ouverte, plus les autres fiches dont le **même compte
   titulaire** est titulaire, fiches closes comprises, sans coupure ; sans compte titulaire, la fiche
   seule. Annoncé avant le clic.
3. **Registre pur `MEMBER_COPY_TABLE_SCOPES`** (`src/services/rules/member-data-copy-scope-rules.ts`) :
   chaque table sous RLS forcée y est classée `attached` (une ou plusieurs clés `{column, keySet}`
   en OU), `boardThread` (`member_note`) ou `outOfCopy` avec un motif non vide (`contact_message` —
   aucun lien à une fiche, l'email n'est jamais une identité —, tables techniques, tables de
   l'association, `member_data_copy` elle-même). Un test sur les sources, miroir de s39, échoue si
   une table forcée n'est pas classée, si une table classée n'est plus forcée, ou si une clé n'existe
   pas dans le modèle. À l'exécution, une table du plan d'export non classée fait échouer la copie
   (défaut fermé).
4. **Ensembles de clés résolus, valeurs liées.** Les fiches couvertes donnent, sous `withTenant`,
   les ensembles `profiles`, `accounts`, `parcels`, `waterReadings`, `invoices`, `documents`,
   `incidentReports`, `campaigns`, `campaignRecipients`, `recipientGroups`. Chaque table se lit par
   un DAO de page **filtrée** (`readScopedTablePageDao`, extension de `readTablePageDao`) :
   `where (<col> = any($1::uuid[]) or …)`, identifiants cités, valeurs liées, jamais interpolées ;
   un ensemble vide ne lit rien.
5. **Défense en profondeur** : chaque ligne écrite est contrôlée contre ses ensembles de clés
   (`assertRowInMemberScope`) en plus du contrôle `organization_id` de s38. Une ligne hors portée
   **fait échouer** la génération : la partie écrite est effacée, rien n'est livré.
6. **Colonnes propres à la copie** : registre `MEMBER_COPY_EXCLUDED_COLUMNS` à motif —
   `parcel.meter_number` (le compteur à la date de chaque relevé est dans `water_reading`), en plus
   des exclusions de s38.
7. **Contenu de l'archive** : `tables/<table>.csv` (mêmes noms que s38) pour les seules tables dont
   un ensemble de clés est non vide, `compte/compte.csv` (compte demandeur en ligne ; comptes
   titulaires au bureau), `fichiers/…` (fichiers des documents retenus), `README.txt` (namespace
   `MemberDataCopy.readme`, notes : fiches couvertes, fil s24, proche, période avant la vente,
   renvoi à « Mes factures »). Pas de `contenus-structures.json` : identité, pages, réglages et droits
   ne concernent pas un membre. Les PDF Pennylane ne sont pas téléchargés à la génération
   (dépendance externe, lien expirant) : les factures sont exportées en lignes.
8. **Fil s24** : la copie en ligne exclut **toute** la table `member_note` (notes et échanges) et le
   dit ; la copie du bureau l'inclut, auteurs compris (ce sont des membres du bureau). Si l'avis du
   conseil RGPD l'autorise, le changement est local : `boardThread` → `attached`.
9. **Même machinerie que s38** : CSV, ZIP en flux, README paramétré, stockage, bail, route en flux.
   Pas de second moteur.

## Considered options

- Réutiliser `getMyAccessibleProfiles` pour les fiches couvertes — rejetée : un proche recevrait la
  fiche de son parent (critère 3).
- Un filtre générique `member_profile_id in (…)` sur toutes les tables — rejetée : les chemins de
  rattachement diffèrent (compte, parcelle sur période, objets intermédiaires) ; il aurait laissé
  passer les périodes d'un successeur et toutes les lignes d'un destinataire partagé.
- Un second moteur dédié à la copie — rejetée : formats, écriture en flux et README divergeraient de
  l'export d'association (critère 1 : même format ouvert).
- Assembler la copie avec les DAO existants de l'espace membre (`listInvoicesByProfileIdsDao`…) —
  rejetée : ils rendent des **vues partielles**, pas des lignes complètes moins les colonnes
  secrètes, et chaque nouvelle table aurait demandé un DAO de plus.
- Une liste écrite à la main des tables à copier — rejetée : une table future manquerait ou
  fuiterait sans bruit ; le registre à défaut fermé, vérifié contre les migrations, l'empêche.

## Consequences

- **Toute story qui ajoute une table scopée** doit la classer dans `MEMBER_COPY_TABLE_SCOPES`
  (rattachée avec sa clé, fil du bureau, ou hors copie avec motif), en plus des obligations de s38 et
  s39 : `src/db/member-data-copy-scope-sources.test.ts` est rouge sinon. s41 (simulation de rôle)
  devra classer sa trace.
- Les ensembles de clés sont résolus en mémoire : pour un membre, ils sont petits (quelques fiches,
  quelques centaines de lignes) ; le filtre `= any` reste lié et paginé.
- Une question posée par un proche sans fiche propre est rangée sur la fiche du parent (ADR 054 §7) :
  la copie du parent la contient, celle du proche non — conforme à la lettre du critère 3.
- Plus généralement, **toute ligne rattachée à la fiche du titulaire entre dans sa copie**, y compris
  celles qui concernent un proche : ses questions rangées sur la fiche, la trace de son rôle posée sur
  la fiche (`member_role_event.member_profile_id`). C'est la conséquence voulue de la décision 1 (D3) :
  la fiche appartient au titulaire, le proche n'y est qu'une adresse supplémentaire, et l'association
  tient ces lignes au titre de la fiche. Les en retirer obligerait à attribuer chaque ligne à un compte
  auteur, ce que les tables ne portent pas de façon uniforme, et retirerait au titulaire une partie
  de ce que l'association conserve sur sa fiche. Inversement, la copie du proche reçoit sa trace de
  rôle par son compte, mais l'identifiant de la fiche du parent y est vidé : aucune copie ne nomme
  une fiche qu'elle ne couvre pas (critère 4).
- L'isolation entre membres et entre associations n'est prouvable qu'en e2e
  (`e2e/member-data-copy.spec.ts`) : la RLS n'est pas testable en unitaire.
