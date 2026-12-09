# ADR 084 — Export : inventaire des tables lu dans le catalogue Postgres, registres d'exclusion à motif, formats ouverts

- Status: accepted
- Date: 2026-12-09
- Scope: story s38-export-donnees

## Context

s38 exporte toutes les données d'une association. Son critère 9 impose que l'export soit **piloté par
l'inventaire des tables scopées**, pas par une liste écrite à la main : un module livré et actif (ou
désactivé, arbitrage du 9 décembre 2026) entre dans l'archive sans retoucher l'export. s39 viendra
comparer, en continu, l'inventaire des tables scopées à ce que l'export produit, avec un registre des
exclusions à motif obligatoire.

Trois sources possibles d'inventaire existent dans le dépôt (recherche s38, §1, pièges 1 à 3) :

- le schéma Drizzle (`schema` de `src/db/models/db.ts`) : il ne sait pas quelles tables sont sous RLS
  (les policies vivent dans les migrations SQL custom), il ignore `rate-limit-model.ts`, et un critère
  « porte `organization_id` » rate `content_block` (scopée par jointure sur `page`) et ramasse `member`
  et `invitation` (plan identité, ADR 014) ;
- les sources lues par `src/db/rls-inventory.test.ts` (regex sur `pgTable` et sur les `FORCE ROW LEVEL
SECURITY` des migrations) : fiables en test, mais pas un registre d'exécution ;
- le catalogue Postgres (`pg_class.relforcerowsecurity`) : lisible par le rôle applicatif, et c'est la
  seule source qui coïncide exactement avec le classement « Scopée par une policy RLS forcée » de
  `docs/architecture.md`.

Le format de sortie n'est pas fixé non plus : un CSV par table ou par « type de donnée » métier, quel
séparateur, quoi en JSON.

## Decision

1. **Inventaire d'exécution = catalogue Postgres.** L'export énumère les tables du schéma `public` dont
   `relforcerowsecurity` est vrai, avec leurs colonnes (`pg_attribute`, ordre de déclaration) et leur
   clé primaire (`pg_index.indisprimary`). « Table scopée » signifie donc ici, comme dans
   `docs/architecture.md` : **sous policy RLS forcée**. Chaque table est lue sous `withTenant` : la RLS
   filtre, y compris pour `content_block`.
2. **Un CSV par table, générique** : `tables/<nom_de_table>.csv`, toutes les colonnes moins les
   colonnes exclues. Le nom du fichier se déduit du nom de la table par une fonction pure
   (`exportFileNameOf`) : s39 calcule la liste des fichiers produits sans lancer d'export.
3. **Registre des tables exclues** (`EXPORT_EXCLUDED_TABLES`, `{table, reason}`, motif non vide
   obligatoire) — contenu initial : `scheduled_job` (file technique d'identifiants), `rate_limit_event`
   (empreintes hachées purgées sous 24 h, s08b : « rien à exporter »), `email_send_budget` (compteur
   technique du jour), `deferred_email` (emails déjà rendus, porteurs de jetons ; leur objet métier est
   exporté par sa table d'origine), `billing_sync_state` (curseur technique de synchronisation ; les
   factures sont dans `member_invoice`), `invoice_status_alert` (dédoublonnage des alertes au bureau),
   `data_export` (l'état de l'export lui-même). `impersonation_event` et `user_submissions` **sont
   exportées**.
4. **Registre des colonnes exclues** (`EXPORT_EXCLUDED_COLUMNS`, `{table, column, reason}`) :
   `campaign_recipient.unsubscribe_token` et `member_profile_email.confirmation_token_hash` (secrets).
   Défaut fermé : à l'exécution, une colonne dont le nom évoque un secret (`token`, `secret`, `hash`,
   `password`) et qui n'est déclarée nulle part est **retirée** et journalisée ; un test sur les sources
   des modèles échoue sur une telle colonne non déclarée (au registre d'exclusion ou à une liste
   d'autorisation motivée). Le lien d'invitation n'est stocké nulle part (s42a/b) : rien à exclure.
5. **Sources du plan identité, explicites et bornées** (hors critère 9, qui porte sur les tables
   scopées) : les comptes rattachés à l'association (`member` de cette association ∪ comptes liés par
   `member_profile_account`, joints à `user` : identifiant, nom, email, rôle courant) →
   `comptes/comptes.csv` ; les invitations Better Auth de l'association (sans leur identifiant) →
   `comptes/invitations.csv` ; l'identité de l'association (`organization` : nom, slug, domaine,
   description, modules actifs, date de création, chemins du logo et du favicon dans l'archive) → JSON.
   Rien d'une autre association, rien du plan plateforme (`limit_overrides`, Stripe).
6. **Un fichier JSON unique** `contenus-structures.json` pour ce qu'un tableau rend mal : l'identité,
   les pages avec leurs blocs **ordonnés et imbriqués**, le menu ordonné, le pied de page, le bandeau
   d'alerte, les paramètres **résolus** (défauts du registre compris, ADR 016) et la matrice de droits
   **effective** par rôle (`isActionAllowedForTenant`). Ces vues **s'ajoutent** aux CSV bruts des mêmes
   tables : l'exhaustivité est portée par les CSV, la lisibilité par le JSON.
7. **CSV** : UTF-8 avec BOM, séparateur **point-virgule `;`** (arbitrage du 9 décembre 2026 ; fichiers
   réels de l'association, ADR 047), fins de ligne CRLF, guillemets doublés, champ entre guillemets
   s'il contient `;`, `"`, CR ou LF. Valeurs : vide = absent, dates en ISO 8601 UTC, booléens
   `true`/`false`, `jsonb` et tableaux en JSON compact. **Neutralisation des formules** : une cellule
   texte qui commence par `=`, `@`, tabulation ou retour chariot, ou par `+`/`-` suivi d'autre chose
   qu'un nombre ou un numéro de téléphone, reçoit une apostrophe en tête (un message de contact public
   peut contenir `=HYPERLINK(…)`) ; `+33 6 …` reste intact. Écrivain **maison**, sans dépendance, en
   miroir du lecteur de l'ADR 047.
8. **README généré** (`README.txt`, UTF-8 avec BOM) : conventions ci-dessus, chaque fichier avec sa
   description (`messages/fr.json`, `DataExport.readme.tables.<table>`) et chaque colonne (nom, type
   Postgres, obligatoire ou non), les tables et colonnes exclues avec leur motif, l'absence de fichier
   pour les modèles de documents (ADR 074), les fichiers introuvables sur le disque, et le fait que
   l'archive n'est pas un instantané atomique (dates de début et de fin).
9. **Modules désactivés : exportés** (arbitrage du 9 décembre 2026) — l'export ne lit pas
   `enabled_modules` pour choisir ses tables ; une table vide donne un CSV réduit à son en-tête.

## Considered options

- Schéma Drizzle + colonne `organization_id` — rejeté : rate `content_block`, ramasse `member` et
  `invitation`, ignore `rate_limit_event` ; et Drizzle ne voit pas la RLS.
- Registre écrit en code, vérifié par test — rejeté : c'est la « liste écrite à la main » que le
  critère 9 interdit ; le test le rattraperait, mais l'export lui-même resterait une énumération.
- Relire les sources (regex des migrations) à l'exécution — rejeté : les sources ne sont pas livrées
  comme données d'exécution, et la vérité d'exécution est la base migrée.
- Un CSV par « type de donnée » métier (fiche + adresses + comptes joints) — rejeté : chaque vue
  jointe est écrite à la main, donc périssable ; le JSON couvre le besoin de lisibilité.
- Séparateur `,` — rejeté par l'utilisatrice : un tableur français l'ouvre mal.
- Pas de neutralisation des formules (fidélité stricte) — rejeté : un visiteur anonyme écrit dans
  `contact_message` ; la présidente ouvre le fichier dans un tableur.
- Exporter seulement les tables des modules actifs — rejeté par l'utilisatrice : la désactivation
  masque, elle ne supprime pas ; les données restent celles de l'association.

## Consequences

- Une table scopée ajoutée par une story future **entre seule** dans l'archive. Elle doit en revanche
  ajouter sa description au README (un test échoue sinon) et déclarer ses colonnes secrètes ; ses
  colonnes de clé de fichier suivent déjà la règle de `file-key-inventory.ts` (ADR 045) et leurs
  fichiers entrent alors dans l'archive.
- s39 compare l'inventaire des sources (`stillForcedTablesIn`) à `planExportTables` +
  `EXPORT_EXCLUDED_TABLES`, sans base : les lecteurs de sources sont extraits de
  `rls-inventory.test.ts` dans un module importable.
- Une table scopée **sans clé primaire** ne peut pas être lue par pages : l'export échoue en la
  nommant (aucune n'existe aujourd'hui ; vérifié par l'e2e sur la base migrée).
- Les CSV portent des noms de tables techniques (anglais) ; le README les traduit.
- s40 réutilise l'écrivain CSV, le README et l'archive, avec un filtre par membre : ce n'est pas un
  second moteur.
