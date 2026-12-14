# Architecture — ASL-CMS (Lp)

> Le **quoi** et le **pourquoi** sont dans `docs/prd.md`. Ce document fixe le **comment** et les
> conventions. Les décisions structurantes sont chacune motivée dans un ADR (`docs/decisions/`) ;
> ce document en donne la vue d'ensemble et renvoie au détail.
>
> Base : boilerplate **ship-saas** (ADR 001). Les conventions ci-dessous sont celles du boilerplate,
> **relevées dans le code**, complétées des écarts qu'ASL-CMS impose. Un écart non listé ici est un
> écart non décidé.

## Stack

| Couche                 | Technologie                                                                                                                                                               | Note                                                  |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Framework              | Next.js **16.3** (App Router, Turbopack), React **19.2**                                                                                                                  | `cacheComponents: true` — rien n'est caché par défaut |
| Langage                | TypeScript strict                                                                                                                                                         | `pnpm` imposé, jamais `npm`                           |
| UI                     | Tailwind **4**, shadcn/ui, Radix UI, `lucide-react` / `@tabler/icons-react`                                                                                               | `components.json` présent                             |
| Édition                | **Milkdown** (WYSIWYG) + **@dnd-kit** (ordre des blocs)                                                                                                                   | ADR 007 — déjà dans les dépendances                   |
| Base de données        | PostgreSQL **17**, Drizzle ORM                                                                                                                                            | RLS forcée, ADR 002                                   |
| Authentification       | **Better Auth 1.7.1** — plugins `magicLink`, `organization`, `admin`, `twoFactor`, `apiKey`, `bearer`, `stripe`                                                           | Lien magique natif (s03)                              |
| Autorisation           | **CASL** (`@casl/ability`)                                                                                                                                                | Rôles globaux + rôles d'organisation                  |
| Validation             | **Zod 4**                                                                                                                                                                 | Client (RHF) _et_ serveur, schémas partagés           |
| i18n                   | **next-intl**, locale unique `fr` sans préfixe                                                                                                                            | ADR 008                                               |
| Email                  | **Brevo**, derrière le contrat `EmailTransport` ; gabarits `react-email`                                                                                                  | ADR 005, ADR 017 — Resend en secours                  |
| Documents PDF          | **pdfkit** (lettres du courrier postal, page de calage), relu en test par `pdfjs-dist` (dev)                                                                              | ADR 066 — sans navigateur                             |
| Fichiers               | Disque du **VPS**, seul adaptateur du factory de stockage                                                                                                                 | ADR 004 — Supabase retiré en s12a                     |
| Tâches planifiées      | Table `scheduled_job` + minuterie systemd du serveur (`asl-cms-*.timer`)                                                                                                  | ADR 006, ADR 036 — remplace Inngest                   |
| Facturation plateforme | **Stripe** (Zourite Studio ↔ association)                                                                                                                                 | Conservé du boilerplate                               |
| Facturation membres    | **Pennylane**, derrière un contrat interchangeable                                                                                                                        | ADR 011 — sans rapport avec Stripe                    |
| Vote                   | **ASL Community**, derrière un contrat interchangeable                                                                                                                    | ADR 011 — module activable                            |
| Observabilité          | Sentry, Winston (`@/lib/logger`)                                                                                                                                          | Logger **serveur uniquement**                         |
| Tests                  | Vitest (unitaire, `jsdom` + `node`), Playwright (e2e)                                                                                                                     | Pas de couche intermédiaire, pas de TestContainers    |
| Hébergement            | VPS unique (recette : Debian partagé ; cible : LWS France, 2 vCore / 4 Go / 100 Go SSD, infogéré) — service systemd sans conteneur, build sur le serveur, nginx + certbot | ADR 036 — un seul runtime, une seule base             |

`docker-compose.yml` et le `Dockerfile` du dépôt servent **l'environnement de développement agentique**
(conteneur + Postgres jetable), pas la production. En production, l'application tourne **sans
conteneur** : un service systemd lié à `127.0.0.1`, construit sur le serveur dans un répertoire par
version, derrière nginx et un certificat par domaine (ADR 036). Procédure d'exploitation — préparation,
ajout d'un domaine, déploiement, retour arrière, minuteries : `docs/exploitation/README.md`.

## Repo structure

```
src/
  app/
    [locale]/            Routes. Le segment reste, le préfixe est masqué (ADR 008)
      (public)/          Site public — visiteur anonyme
      (app)/             Espace membre et back-office bureau — session requise
      admin/             SuperAdmin Zourite Studio — bloquant, rend un vrai 403
    api/                 Routes API (auth, webhooks, tick du planificateur)
    dal/                 Data Access Layer : cache + transformation en DTO
  components/
    ui/                  shadcn/ui — primitives, non métier
    features/<domaine>/  Composants métier, un dossier par domaine
    context/, hooks/
  db/
    models/              Schémas Drizzle + types `*Model`
    repositories/        Requêtes SQL — suffixe `Dao`
    scripts/             migrate, seed, clear, check
  services/
    <domaine>-service.ts Logique métier : validation puis autorisation puis repository
    facades/             Interface exposée à la présentation (+ interceptors de log)
    authorization/       `can*` par domaine, adossés à CASL
    validation/          Schémas Zod de service
    types/domain/        Types de domaine — les seuls que la présentation connaît
  lib/                   Adaptateurs techniques (emails, files, stripe, better-auth, helper)
  i18n/, proxy.ts, env.ts
drizzle/migrations/      Générées, jamais écrites à la main
e2e/                     Playwright — seul endroit où la RLS est réellement testée
docs/                    PRD, stories, architecture, decisions/, research/, plans/, reviews/
.claude/rules/           Règles canoniques (.cursor/rules/ en est une copie générée)
```

## Patterns & conventions

### Architecture en couches — la règle centrale

```
Présentation → Façade → Service (validation + autorisation) → Repository → Drizzle
     ↘ lecture : DAL (cache, DTO) ↗
```

- La présentation **n'importe jamais** `src/db/models` ni `src/db/repositories`. Un type nécessaire à
  l'interface appartient à `src/services/types/domain/`.
- **Lectures** : par le DAL, qui porte le cache et transforme en DTO. **Mutations** : par Server Action.
- Un service **n'importe jamais sa façade** ni celle d'un autre service.
- Tout service applique, dans cet ordre : `safeParse` Zod → `AuthorizationError` si le `can*` refuse →
  appel du repository. Le modèle canonique est **`provisionOrganizationService` dans
  `src/services/organization-service.ts`** (désigné par s01 en remplacement de `createProjectService`,
  parti avec l'ADR 009). ⚠️ Les fonctions **plus anciennes** du même fichier, `createOrganizationService`
  en tête, font l'inverse — autorisation puis validation. C'est l'écart du boilerplate, pas la
  convention : ne pas les recopier.
- Détail complet : `.claude/rules/00-generals/rule-architecture.md`.

### Multi-tenant — la convention qui engage 42 stories

- Toute table métier porte `organization_id`, est couverte par une policy RLS **forcée**, et sa story
  prouve l'isolation par un test d'accès croisé entre deux tenants (ADR 002).
- **Une seule exception, et elle est bornée** : `member` et `invitation` portent `organization_id`
  sans être des données métier — c'est le **plan identité**, exempté par l'ADR 014 parce que sa
  lecture principale précède la résolution du tenant. Aucune table métier future n'hérite de cette
  exemption. Le classement complet des 21 tables est plus bas, section « Data model ».
- Les repositories appellent `getDb()`, **jamais `db` directement** : `getDb()` retourne la transaction
  du scope de tenant courant s'il y en a un.
- Tout chemin serveur touchant une table métier s'exécute dans `withTenant(organizationId, ...)`.
  **Un oubli ne fuite pas : il ne retourne rien.** Symptôme sûr, mais déroutant — c'est la première
  hypothèse à tester devant un « zéro résultat » inexpliqué.
- Le tenant vient du **domaine appelé** (ADR 003), résolu côté serveur et non dans le middleware.
- Le bypass SuperAdmin (`withRlsBypass()`) est la seule porte dérobée : toute nouvelle occurrence dans
  un diff est un point d'arrêt de revue.
- **Hors de l'application, un seul contournement : le rôle de sauvegarde `asl_backup`** (s12c,
  ADR 045). `BYPASSRLS`, membre de `pg_read_all_data`, ni superuser ni propriétaire : il lit toutes les
  lignes pour `pg_dump` et n'écrit rien. Il n'est utilisé que par `scripts/ops/backup.ts`
  (`BACKUP_DATABASE_URL`), qui vérifie ses privilèges avant chaque sauvegarde
  (`assertBackupRolePrivileges`) ; `db:check` continue de refuser `BYPASSRLS` pour le rôle
  applicatif. La restauration est un acte humain, sous un superutilisateur, vers une base vide.
- **La RLS n'est pas testable en test unitaire** — `src/db/models/db.ts` refuse toute connexion en test
  et les repositories sont mockés. Le test d'isolation est un **test e2e Playwright**.

### Rien en dur

Adresses de notification, catégories, seuils, textes par défaut, activation des relances : tout va en
paramètre d'association (ADR 010). Les valeurs du CDCT §4.6 sont des **valeurs de seed du premier
tenant**, pas des constantes. Une valeur codée en dur est un échec de review.

**Forme retenue par s02 (ADR 016, [`docs/decisions/016-registre-des-parametres-en-code.md`](decisions/016-registre-des-parametres-en-code.md))** :
la définition d'un paramètre (type, obligatoire, défaut constant ou référence à une autre clé,
libellés, page) vit dans un **registre typé dans le code**
(`src/services/types/domain/association-settings-types.ts`) ; `organization_setting` ne stocke que
les valeurs. Absence de ligne = défaut du registre. Lecture cachée par association
(`getAssociationSettingsDal`, tag `association-settings:<id>`), invalidée par `updateTag`.

Les **secrets** ne sont pas des paramètres : ils vivent dans `@/env` (validation Zod, `@t3-oss/env-nextjs`).
`process.env` en accès direct est interdit par ESLint.

### Cache Components

- Lecture publique → `'use cache'` + `cacheLife` + `cacheTag` **dans la fonction du DAL**.
- Donnée par utilisateur → **pas de cache**, `<Suspense>` et streaming. Ne jamais `await` la session au
  niveau supérieur d'un layout.
- Interdits dans un scope `'use cache'` : `new Date()`, `Math.random()`, `headers()`, `cookies()`, et
  **le `logger`** — l'intercepteur de services horodate à chaque appel. Devant une erreur de prerender
  sur une page sans rapport, **suspecter le logger avant la page**.
- Une modification que l'utilisateur doit voir tout de suite s'invalide par `updateTag`, pas `revalidateTag`.
- Détail : `.claude/rules/01-presentation/rule-react-cache-next-cache.md`.

### Référencement (s11)

- **Chaque domaine sert son association** : `sitemap.ts`, `robots.ts` et les métadonnées lisent le
  tenant du domaine appelé, ce qui les rend dynamiques. Le sitemap liste l'accueil, les pages à
  adresse fixe, les pages CMS et les actualités **publiées** (`getPublishedSitemapEntriesDal`, lue
  sous `withTenant`, **sans `'use cache'`** : publier ajoute la page à la requête suivante, sans
  invalidation). Ni le blog hérité ni les pages du produit : s45 a retiré leurs routes (blog,
  documentation, `/pricing`, `/checkout`, `/privacy`, `/terms`) et `blog`, `docs` ont quitté
  `NEXT_PUBLIC_ENABLED_PAGES`. Un domaine qui ne sert aucune association rend un sitemap vide et un
  `robots.txt` qui interdit tout.
- **Deux protections pour les routes authentifiées** (critère 3) : `robots.txt` interdit chaque
  segment de `AUTHENTICATED_SEGMENTS` (`src/lib/routing/authenticated-segments.ts`), **la même
  liste que le proxy** — un nouveau segment authentifié se déclare là, et il est protégé des deux
  côtés du même geste — plus les écrans de connexion et `/api/` ; et les layouts `(app)`,
  `(bureau)`, `(auth)` et `admin` portent `robots: noindex, nofollow`, qui couvre par construction
  toute route créée dessous, quel que soit son segment.
- **L'ADR 008 est appliqué** (s43-locale-unique, ADR 031) : le routage ne déclare que `fr`, avec
  `localePrefix: 'never'` ; le sitemap n'émet que des adresses sans préfixe, sans alternative de
  langue, et chaque page publique déclare l'adresse sans préfixe comme canonique. Les anciennes
  adresses `/fr/x`, `/en/x` et `/es/x` redirigent en **308** vers `/x` par les `redirects()` de
  `next.config.ts` ; la liste `LEGACY_LOCALE_PREFIXES` (`src/lib/routing/legacy-locale-prefixes.ts`)
  alimente aussi les interdictions préfixées de `robots.txt` et les slugs réservés du CMS.
- Les métadonnées d'une page suivent une chaîne de repli pure (`src/lib/seo/resolve-metadata.ts`) :
  ce que le bureau a saisi, sinon la page, sinon l'association (description et code Google en
  paramètres, ADR 016), sinon rien — jamais une balise vide. L'image de repli est générée par
  `/api/identity/share-image` (`next/og`, police Source Serif 4 versée au dépôt sous licence OFL).

### Nommage

| Élément                   | Convention        | Exemple                       |
| ------------------------- | ----------------- | ----------------------------- |
| Fichier                   | kebab-case        | `member-parcel-service.ts`    |
| Composant React           | PascalCase        | `WaterAnalysisForm`           |
| Fonction de repository    | suffixe `Dao`     | `getMemberByIdDao`            |
| Fonction transactionnelle | suffixe `TxnDao`  | `createMemberAndParcelTxnDao` |
| Fonction de service       | suffixe `Service` | `getMemberByIdService`        |
| Fonction du DAL           | suffixe `Dal`     | `getMemberByIdDal`            |
| Fonction d'autorisation   | préfixe `can`     | `canReadMember`               |
| Server Action             | suffixe `Action`  | `updateMemberAction`          |

Style : Prettier — 2 espaces, **guillemets simples, pas de point-virgule**, 80 colonnes, classes Tailwind triées.
Programmation **fonctionnelle** privilégiée ; un SDK tiers à classes se WRAPPE dans un adaptateur fonctionnel.
Le code nouveau s'ajoute **en fin de fichier**.

### Tests

- **`pnpm test --run`** — jamais `pnpm test`, qui reste en watch et ne rend jamais la main. Le verdict
  est la ligne `Tests N passed`, pas celle de pnpm.
- Unitaire (Vitest) : services, fonctions, composants. Base et authentification **mockées** (`vi.mock`).
  Tester les deux rôles globaux — USER et SUPER_ADMIN (ADR 035) — plus le visiteur sans compte, et les
  rôles d'organisation quand ils s'appliquent.
- e2e (Playwright) : parcours complets, **contre le build de production** (`pnpm build && pnpm start`),
  sur un Postgres éphémère seedé. C'est là que vivent les tests de RLS et d'accès croisé.
- Migrations : `pnpm db:generate`, ou `drizzle-kit generate --custom` pour du SQL sur mesure (policies RLS).
  **Jamais de SQL écrit à la main** dans `drizzle/migrations/`, jamais d'édition de `meta/_journal.json`.

## Data model

Le boilerplate fournit `user`, `session`, `account`, `organization`, `member`, `invitation`,
`verification` (Better Auth), `app_settings`, `notifications`, `posts`, plus les tables Stripe
(`subscription`, `subscription_plan`).

⚠️ **Il n'y a pas de table `files`.** Ce document la listait ; `src/db/repositories/files-repository.ts`
est en réalité un adaptateur de stockage objet, pas un repository Drizzle. Aucune policy RLS n'a donc
à la couvrir. L'ADR 004 remplace ce stockage par le disque du VPS, derrière le même factory.

**État depuis s12a** : l'adaptateur `local` (`src/lib/files/storage/local-storage.ts`) est le **seul
stockage du produit**, confiné sous `LOCAL_STORAGE_ROOT` (`@/env`), écriture par fichier temporaire puis
renommage. `createStorage` n'accepte plus que `'local'`, `STORAGE_TYPE` absente vaut `local`, les paquets
et les variables Supabase ont quitté le dépôt, et un test de garde interdit tout import d'un SDK Supabase
dans `src/`. Deux chaînes l'utilisent : le **logo et le favicon** des associations (s01b) et les fichiers
d'article du blog hérité, dont le service reste sans écran depuis que s45 a retiré `/admin/blog`
(chaîne `posts` conservée). Les clés d'identité sont générées par le serveur
(`{organizationId}/identity/{logo|favicon}-{uuid}.{png|webp|ico}`), jamais tirées d'un nom fourni, et
référencées sur `organization`. Lecture par `GET /api/identity/{logo|favicon}` : type énuméré, tenant
du domaine appelé, clé lue en base — aucun chemin ne vient de la requête ; `?v=` (version tirée de la
clé) autorise un cache long ; sans favicon, la route sert le monogramme de l'association.

**Fichiers de contenu depuis s05** (ADR 023) : les fichiers déposés dans un contenu — blocs de page
(s04), image d'actualité (s05), puis fiches du bureau et analyses d'eau — passent par **une seule**
chaîne. Un module de domaine isomorphe
(`src/services/types/domain/content-file-types.ts`) déclare les **portées** (`pages`, `news`,
`board`, `water-analysis` — l'affiche et le PDF d'une analyse d'eau, s09, ADR 026),
construit la clé `{organizationId}/{portée}/{ownerId}/{slotId}-{uuid}.{ext}` et vérifie qu'une clé
lue dans une requête vit sous une portée enregistrée de l'association résolue par le domaine.
La lecture publique est `GET /api/files/[...key]` (`readContentFileService`, sans autorisation et
délibérément : ces fichiers s'affichent sur le site) ; `/api/pages/files/[...key]` reste servie par
**le même** gestionnaire, pour ne casser aucune adresse déjà rendue, mais **bornée à la portée
`pages`** : ce chemin historique ne sert pas les fichiers d'actualité ni ceux des portées à venir,
et tout nouveau client passe par `/api/files`. Une implémentation, deux chemins, une portée en
moins sur l'ancien. La validation reste celle de s04 : format
jugé sur la **signature binaire**, 5 Mo par image, 10 Mo par document, `X-Content-Type-Options:
nosniff` et cache long `immutable` (la clé change à chaque remplacement).

**Redimensionnement à l'écriture depuis s06** (ADR 024) : une image de contenu est redimensionnée
**avant** d'être écrite, par `sharp` (`src/lib/files/resize-image.ts`), et l'original n'est pas
conservé — le fichier stocké est le fichier servi. Une photo de fiche du bureau entre en PNG, JPEG
ou WebP et sort en **WebP carré de 512 px**, recadré au centre, sans métadonnée EXIF. Le
redimensionnement s'intercale **après** la validation par signature binaire : un fichier refusé
n'est jamais décodé. Les images de blocs de s04 ne sont pas reprises — ce serait changer le rendu
d'une story livrée.

**Enveloppe d'une requête — décision du 23/09/2026, appliquée en s06 et complétée en s09.** Les plafonds par fichier
ci-dessus ne servent à rien tant que l'enveloppe de la requête est plus basse : jusqu'à s06,
`next.config.ts` fixait `serverActions.bodySizeLimit: '2mb'`, donc **tout dépôt de plus de 2 Mo était
refusé par Next avant d'atteindre la validation**, sans le message de poids. Défaut latent depuis s04 :
aucun test ne déposait un fichier de cette taille. Les ordres de grandeur réels le rendent bloquant —
une photo prise au téléphone pèse 2 à 5 Mo, un PDF d'analyse scanné en couleur jusqu'à 8 Mo — et s09
dépose **une affiche et un PDF dans la même soumission** (son critère 4 interdit le dépôt en deux
temps). L'enveloppe est donc à **16 Mo** (`bodySizeLimit: '16mb'`), soit la somme des deux plafonds
plus la marge des champs de formulaire. **s09 y ajoute `proxyClientMaxBodySize: '16mb'`** : les routes
du bureau passent par `src/proxy.ts`, qui met le corps en mémoire jusqu'à 10 Mo par défaut puis le
**tronque** avec un simple avertissement — une affiche de 5 Mo et un PDF de 10 Mo arriveraient
corrompus au lieu d'être refusés. Une garde mécanique interdit que l'enveloppe redescende sous le plus
grand plafond de `CONTENT_FILE_MAX_BYTES` — celui d'un document, 10 Mo, pas celui d'une image — et que
le proxy tronque sous elle (`src/services/__tests__/board-member-service.test.ts`) ; l'e2e de s09
publie une affiche de 4 Mo et un PDF de 8 Mo dans la même soumission. Le plafond écrit sous un champ de dépôt est
toujours celui réellement appliqué, jamais l'enveloppe. À vérifier en même temps : la limite du serveur
web devant l'application (s12b), qui a la sienne et tronque au-delà.

**Inventaire des clés de fichier depuis s12c** (ADR 045) : `src/lib/files/file-key-inventory.ts` est la
liste **unique** des endroits où la base référence un fichier de `LOCAL_STORAGE_ROOT` — les colonnes
`…_key` (`organization.identity_logo_key`, `identity_favicon_key`, `page.share_image_key`,
`news.image_key`, `board_member.photo_key`, `water_analysis.poster_key`, `report_key`,
`shared_document.file_key`, `member_document.file_key`, `voirie_plan.image_key` — plan des voiries,
portée de fichier `voirie`, s34, ADR 082) **et** les
chemins JSON des blocs de page (`content_block.data` : `fileKey` des blocs image et PDF,
`images[].fileKey` de la galerie), qu'aucun nom de colonne ne révèle. Le test de restauration
(`e2e/backup-restore.spec.ts`) vérifie chaque clé listée contre les fichiers restaurés ;
`src/db/file-key-inventory.test.ts` échoue sur toute colonne `_key` des modèles et toute propriété
`…Key` d'un type de bloc non déclarées. **Toute story qui stocke un fichier complète l'inventaire dans
le même commit.** La sauvegarde elle-même (base puis fichiers, répertoire daté publié par renommage,
rétention, signal de vie externe) est décrite dans `docs/exploitation/README.md`, section 8.1.

Entités ajoutées par ASL-CMS, par domaine :

- **Tenancy** — `organization` étendue d'un **domaine unique indexé** (ADR 003), de **drapeaux de
  modules** typés (ADR 010) et des **clés de stockage du logo et du favicon** (`identity_logo_key`,
  `identity_favicon_key`, nullables, ADR 015) ; `organization_setting` en clé composite
  `(organization_id, key)`, valeurs seules, définitions au registre du code (ADR 016).
- **Membres et parcelles** (s12, ADR 029) — `member_profile` (fiche d'un propriétaire, **existe sans
  compte** : 100 des 400 propriétaires de La Fourche n'ont pas d'email), `parcel`, et surtout
  `parcel_ownership`, la relation **datée** fiche ↔ parcelle. C'est le cœur du modèle : l'historique
  est attaché à la parcelle **au moment des faits**. Une vente ne transfère ni les factures, ni les
  documents, ni les relevés antérieurs. Ce n'est pas une clé étrangère `parcel → membre_courant`, et
  c'est l'erreur de conception à ne pas commettre : **aucune colonne « propriétaire actuel »
  n'existe**, le propriétaire se lit toujours par date.
  - **Période demi-ouverte `[starts_on, ends_on)`** : `ends_on` est le jour de la vente, premier jour
    de l'acquéreur ; le dernier jour du vendeur est la veille. Une vente ne produit ni jour de
    chevauchement ni jour sans propriétaire. La seule traduction à l'écran — « au 14/06/2026 » pour
    une vente le 15 — vit dans `lastOwnershipDayOf` (`src/services/rules/parcel-ownership-rules.ts`).
  - **Lecture datée : `getParcelOwnerAtService(organizationId, parcelId, date)`**
    (`src/services/parcel-ownership-service.ts`) rend la fiche propriétaire à cette date, ou rien.
    **C'est le point d'entrée de s18, s19, s28 et s32** : aucune de ces stories ne relit
    `parcel_ownership` par elle-même, et aucune ne déduit le propriétaire « d'aujourd'hui ».
  - **Non-chevauchement** : garantie **applicative**, sous verrou de la ligne `parcel`
    (`SELECT … FOR UPDATE` dans la transaction du scope de tenant), puis règles pures (`findOverlap`,
    `planSale`). Tout chemin d'écriture d'une période — l'import de s13 compris — passe par
    `attachParcelService` ou `recordSaleService`, jamais par un DAO direct.
  - **Une période close est immuable** : la seule mise à jour exposée par le repository pose `ends_on`
    sur une période ouverte (`WHERE ends_on IS NULL`). Aucune fonction ne modifie ni ne supprime une
    période close.
  - **`member` n'est pas `member_profile`.** `member` est le pivot Better Auth identité ↔ association
    (plan identité, exempté de RLS, ADR 014) : il dit qui a un compte et quel rôle. `member_profile`
    est la **fiche métier** d'un propriétaire, sous RLS forcée, qui existe sans compte. Le lien
    entre une fiche et son compte est la table de liaison `member_profile_account` (s53, ADR 054,
    remplace l'ADR 037 ; unicité `(member_profile_id, user_id)` depuis s54, ADR 056) : **un compte par
    adresse active**, donc plusieurs comptes par fiche, et un compte peut porter plusieurs fiches (une
    adresse partagée par plusieurs fiches d'une association = une personne = un compte). Chaque
    adresse active d'une fiche a un compte (ligne `member` de rôle `member` posée si absente, rôle
    existant jamais touché) ; relier une fiche à un compte déjà ouvert exige la confirmation du
    bureau. Retirer une adresse retire le lien **de ce compte à cette fiche**, puis la ligne `member`
    **seulement si son rôle est `member` et qu'aucune autre fiche n'est reliée au compte**, sans
    jamais supprimer le `user`. « Mes fiches » se lit toujours triée (premier numéro de parcelle
    actuelle).
  - **Adresses d'une fiche** (s54, ADR 056, remplace l'ADR 040) : table `member_profile_email`, une
    ligne par adresse, avec un rôle **propre à la fiche** (`holder` titulaire / `additional`
    supplémentaire), un statut (`active` / `pending` tant que le lien de confirmation envoyé par le
    membre n'est pas cliqué), une origine (`file` / `site`) et le refus des campagnes
    (`unsubscribed_at`, ADR 057). Au plus une titulaire active par fiche (index unique partiel), et
    exactement une dès qu'une adresse est active (règle pure de succession,
    `src/services/rules/member-email-rules.ts`). Troisième statut depuis s56 (ADR 076) :
    `disabled_by_import`, une adresse que le fichier de l'année ne porte plus — ligne conservée,
    supplémentaire, désinscription intacte, **pas active** (ni connexion, ni envoi, ni invitation),
    réactivée si un fichier suivant la porte à nouveau.
  - **Mise à jour annuelle des coordonnées** (s56, ADR 077) : `member_profile` porte l'instantané des
    valeurs lues dans le dernier fichier Pennylane (`pennylane_import_snapshot` jsonb, par groupe :
    domicile, terrain, téléphone, adresses email) et sa date (`pennylane_imported_at`), écrits par
    l'import sans toucher `updated_at`. Règle « le site l'emporte » par comparaison fichier / fiche /
    instantané (`src/services/rules/member-annual-import-rules.ts`) ; aucune fiche créée, aucune
    parcelle touchée.
  - **« Courrier uniquement »** = aucune adresse **active** (`NOT EXISTS` sur `member_profile_email`),
    calculé à la lecture : `member_profile` ne porte plus ni `email` ni `mail_only` (ADR 056 §2).
    **« Fiche incomplète »** (courrier uniquement et aucune adresse postale) est calculée à la
    lecture, pas stockée.
  - `association.member_count` (Réglages) reste saisi à la main : s12 ne le branche pas sur le
    décompte des fiches.
- **Identité** — la clé de rattachement d'un membre est **sa clé primaire arbitraire**. Jamais l'email
  (absent, changeant, partagé dans un foyer), jamais le numéro de parcelle (non unique, transmis à la vente).
  Vrai pour le stockage nominatif, le rapprochement Pennylane, le dédoublonnage d'import et l'export.
- **Contenu** — `page` et `content_block` (ADR 007) ; `news` (s05, ADR 023 : titre, `published_on`,
  `image_key` + `image_alt`, `content` markdown, `status`, slug stable fixé au premier enregistrement
  titré), puis `board_member`, `water_analysis`,
  `alert_banner` comme modèles à champs fixes.
- **Catégories** — `association_category` (s10, ADR 028) : **une seule table générique**, avec un
  discriminant `domain` (texte fermé par le code : `'report'` aujourd'hui ; s23 et s35 ajoutent leur
  valeur sans migration). Nom unique parmi les actives d'un domaine, sans casse ; **plafond de 10 par
  domaine et par association**, tenu sous `pg_advisory_xact_lock` (compte puis insertion) ; adresse de
  routage facultative, **vide écrite `NULL`** ; suppression **logique** (`deleted_at`) : les objets
  déjà rattachés gardent le nom. Le nom `categories` reste au blog hérité.
- **Factures des membres** — `member_invoice` et `invoice_status_alert` (s19, ADR 059), derrière le
  contrat de lecture `MemberBillingProvider` (`src/services/billing/`, implémentation choisie par le
  réglage `billing.provider`). La facture est rattachée à la **fiche facturée**, jamais à la parcelle ;
  la parcelle facturée est descriptive. Le statut est opaque ; son classement (impayé / réglé / à
  classer) vient de deux réglages de tenant et de la règle pure `classifyInvoiceStatus`
  (`src/services/rules/member-invoice-rules.ts`), que s21, s27 et s29 importent. L'écriture manuelle vit
  dans `member-invoice-service`, gardée par `canWrite` ; une facture `pennylane` n'y est jamais modifiée.
  s20 (ADR 062) ajoute l'implémentation `pennylane` (`canWrite: false`) : une synchronisation planifiée
  (`billing.sync_pennylane`, client HTTP `src/lib/pennylane/` en `GET` seul et à liste blanche) écrit
  `member_invoice` ; l'affichage lit la base, jamais l'API. État par association dans
  `billing_sync_state`.
- **Eau** — `water_reading` (s17, ADR 079) : un relevé par compteur et par date, importé du tableur
  des relevés, rattaché à la parcelle qui porte le compteur. Clé d'idempotence
  `UNIQUE (organization_id, meter_number, read_on)`. Ni propriétaire ni consommation stockés : le
  propriétaire se lit à la date du relevé dans `parcel_ownership`, la consommation se calcule entre deux
  relevés (s18).
- **Signalements** — `incident_report` + `incident_report_event` (s10, ADR 028), workflow
  `reported → in_progress → resolved` **à sens unique**, changement conditionnel (statut attendu
  vérifié par l'`UPDATE`) et événement dans la même transaction, chaque événement horodaté et
  attribué (nom copié au changement). Variante publique anonyme (`/signaler`) : **aucun rapprochement avec un
  membre**, `member_id` nullable sans clé étrangère, jamais écrit — s22 (variante membre identifiée)
  posera la contrainte. Destinataires de l'avertissement : l'adresse de contact des Réglages, lue à
  l'envoi, **plus** l'adresse de routage de la catégorie, dédupliquées, un envoi par destinataire.
- **Communication** — `email_template`, `campaign`, `recipient_group` et `recipient_group_member` (s27, ADR 060), `unsubscribe`, `email_send_budget`,
  et `scheduled_job` (ADR 006). Chaque modèle porte une **nature** : un désinscrit sort des envois
  facultatifs, reste dans les envois statutaires. La classification est une **donnée de configuration**,
  à confirmer par le conseil RGPD — pas une constante.
- **Documents** — `shared_document` (s31, ADR 069) : les documents **partagés** avec tous les membres
  authentifiés (statuts, PV, ordres du jour), table **dédiée**, sans discriminant partagé / nominatif.
  Catégorie du domaine `document` de `association_category` ; PDF seul, 10 Mo ; clé
  `{org}/shared-documents/{id}/file-{uuid}.pdf` **hors** de `CONTENT_FILE_SCOPES`, servie par la seule
  route authentifiée `GET /api/documents/[id]` (identifiant relu sous le tenant du domaine, `no-store`).
  Les documents **nominatifs** ont leur propre table, `member_document` (s32, ADR 073) : rattachés à
  **une fiche** (`member_profile_id`, `RESTRICT`), jamais au compte ; catégorie du domaine
  `member_document` ; `document_date` saisie, descriptive. Clé
  `{org}/member-documents/{profileId}/{docId}-{uuid}.pdf`, **un dossier physiquement séparé par fiche**,
  hors de `CONTENT_FILE_SCOPES` ; lecture et écriture par un stockage **ouvert sur le dossier de la
  fiche** ; la route `GET /api/member-documents/[id]` applique trois contrôles indépendants (RLS,
  possession de la fiche ou `member.document.manage`, cohérence clé ↔ fiche) et rend 404 pour tout
  refus.
- **Autorisation** — ⚠️ pas une table : `action_registry` est un **module de code isomorphe**
  (`src/services/types/domain/action-registry-types.ts`, ADR 018), sans écran ni migration. Chaque
  story y déclare ses actions avec leurs rôles d'association par défaut ; `canPerformAction`
  (`src/services/authorization/action-registry-authorization.ts`) le lit pour trancher.
  Première action réservée à la présidence seule (`defaultRoles: ['owner']`) :
  `member.contact.import`, la mise à jour annuelle des coordonnées (s56).
  **Surcharge par association (s37a, ADR 080)** : la table `action_permission_override` ne porte
  que les écarts au défaut du registre ; `customSession` la charge pour l'association du domaine
  et l'attache au compte (`user.actionOverrides`), et `canPerformAction` — **synchrone, signature
  inchangée** — compose registre et surcharge par une règle pure
  (`src/services/rules/action-permission-rules.ts`) : présidence toujours autorisée, Bureau selon
  sa ligne, Membre seulement sur les actions de l'espace membre, surcharge d'une autre association
  refusée. Les métadonnées de la matrice (groupe, module, dépendances écrites) vivent à côté du
  registre, dans `ACTION_MATRIX` (`action-matrix-types.ts`). Aucune décision d'autorisation n'est
  cachée : `getCurrentUserDal` (`'use cache: private'`) ne sert jamais de garde. Le « compte
  capable » de l'ADR 039 se compte par l'action `member.role.assign`. **Accès au back-office par
  le rôle** : le layout `(bureau)` s'ouvre à la présidence, au Bureau et au SuperAdmin
  (`canAccessCurrentBureauDal`, `canManageAssociation`), jamais au rôle `member` ; chaque écran
  garde ensuite sa propre action, et la barre latérale n'affiche que les entrées dont l'action est
  permise (`getCurrentBureauRightsDal`, par requête). Un écran qui lit sous une autre action que la
  sienne passe par une lecture dédiée (pages pour l'accueil et la navigation), une garde conjointe
  (sous-pages de la fiche, avec `member.profile.manage`) ou une garde de carte (notes internes).
  **Écran de réglage (s37b)** : `/bureau/droits`, gardé par l'action `association.permissions.manage`
  (présidence seule par défaut, ouvrable au Bureau), lit la matrice calculée par
  `buildPermissionMatrix` et n'écrit que les écarts (`replaceActionOverridesTxnDao`, sous
  `withTenant`) ; le service refuse toute ligne `owner` et toute ligne `member` hors de l'espace
  membre. Rien n'est caché : l'effet arrive à la requête suivante, par la session.
- **Modules activables (ADR 010, ADR 081)** — premier module réel : `annonces`, les petites annonces
  entre membres (s35a ; modération par le bureau en s35b). `organization.enabled_modules` reste réglé
  par le SuperAdmin seul. **Le module filtre les points d'entrée, pas la décision** :
  `canPerformAction` ignore le module ; la règle pure `isActionInEnabledModule`
  (`action-permission-rules.ts`) retire de `buildPermissionMatrix` et de `listAllowedActionsService`
  (donc de la barre latérale du bureau) toute action dont l'entrée `ACTION_MATRIX` porte un module
  inactif (`annonce.manage` porte `module: 'annonces'`). Les cartes de l'espace membre reçoivent une
  promesse qui rend `undefined` quand le module est inactif (`getMyClassifiedAdsSummaryDal`) : ni
  carte, ni lien grisé. La garde serveur reste `requireEnabledModuleDal('annonces')` en tête de chaque
  page **et** de chaque Server Action du module, vérifiée par un test statique
  (`src/app/[locale]/classified-ad-module-guard.test.ts`). **Données de départ à l'activation** :
  `updateOrganizationModulesService` crée, sous `withTenant` de l'association visée, les catégories
  de départ du domaine `classified_ad` lues dans `messages/fr.json`
  (`ClassifiedAdStartingCategories.names`), seulement si le domaine n'a aucune catégorie active
  (`createStartingCategoriesIfNoneTxnDao`, même verrou que le plafond de l'ADR 028).
- **Petites annonces (s35a)** — `classified_ad` : un enregistrement par annonce, workflow porté par la
  ligne (`pending` → `published` | `rejected`, `rejected` → `pending` à la correction par l'auteur),
  fiche de l'auteur résolue par la session (ADR 049), au moins une coordonnée (téléphone ou email),
  aucune expiration, suppression physique. Lire et soumettre suivent la possession d'une fiche
  accessible, sans action du registre ; la page des annonces ne montre jamais l'identité de l'auteur.
- **Modération des petites annonces (s35b)** — file, examen et décisions du bureau sous
  `annonce.manage` (garde `AuthorizationError` dans le service, refus s59 à l'écran). Toute décision
  s'écrit `UPDATE … WHERE status = 'pending'` : une annonce déjà traitée ou supprimée rend
  `already_decided`, rien n'est écrit. Accepter ne remet pas à zéro le dernier rejet (historique lu
  dans la ligne) ; aucun décideur stocké, aucun email, aucune expiration.
- **Voirie (s34, ADR 082)** — deuxième module réel, `voirie`, et **première page publique de
  module** (`/voirie`). Une table `voirie_item` à discriminant `kind` (`path` / `gate`), statut
  obligatoire vers une catégorie du domaine `voirie_status` (ADR 028, `RESTRICT`), message facultatif,
  rang propre à chaque `kind` (création en fin de liste, changement de `kind` = fin de l'autre liste
  et renumérotation de la liste quittée, suppression sans trou, réordonnancement d'une seule liste,
  refusé s'il n'est pas exactement l'ensemble de ce `kind`). Le plan vit dans `voirie_plan`, une ligne
  par association (portée de fichier `voirie`, stocké tel quel, PNG/JPEG/WebP, 5 Mo) ; son
  remplacement suit l'ordre nouveau fichier → ligne (rend l'ancienne clé) → ancien fichier effacé.
  Une seule action, `voirie.manage` (`module: 'voirie'`, groupe « Le site »), garde éléments, ordre,
  plan et statuts. Statuts de départ créés à l'activation (`VoirieStartingStatuses.names`) : la
  table module → `{domaine, namespace}` de `createModuleStartingDataIfNone` porte désormais
  `annonces` et `voirie`. Un statut encore porté ne se supprime pas (`CategoryInUseError`, pour
  `voirie_status` seulement). Lecture publique cachée sous `voirieTag(orgId)`, invalidée après chaque
  mutation, statuts compris. Garde `requireEnabledModuleDal('voirie')` en tête de chaque page, de
  chaque Server Action **et** de `generateMetadata` de `/voirie`, vérifiée par
  `src/app/[locale]/voirie-module-guard.test.ts`.
- **Page publique d'un module : menu et sitemap (ADR 083)** — `MODULE_PUBLIC_PATHS`
  (`organization-types.ts`, `voirie: ['/voirie']`) et la règle pure `isPublicPathInEnabledModules`
  retirent, **après** la lecture cachée de la navigation (`getCurrentPublicSiteNavigationDal`, avec
  `tenant.enabledModules`), toute entrée libre du menu qui vise l'adresse d'un module inactif ; le
  sitemap ajoute les adresses des seuls modules actifs (`publicPathsOfEnabledModules`). Le cache de
  navigation n'est pas touché. Un lien écrit dans le pied de page ou un bloc n'est filtré par rien ;
  le fichier du plan reste servi par `/api/files` à qui connaît sa clé.
- **Export des données de l'association (s38, ADR 084, 085, 086)** — archive ZIP pour la
  présidence (action `association.data.export`, `defaultRoles: ['owner']`, ouvrable au Bureau par la
  matrice). **Inventaire = catalogue Postgres** : les tables du schéma `public` à
  `relforcerowsecurity` (colonnes par `pg_attribute`, clé par `pg_index`), lues par
  `listForcedRlsTablesDao` ; aucune liste de tables écrite dans l'export, un module désactivé est
  exporté. **Registres d'exclusion à motif** (`src/services/rules/data-export-inventory-rules.ts`) :
  `EXPORT_EXCLUDED_TABLES` (tables techniques et `data_export`), `EXPORT_EXCLUDED_COLUMNS` (secrets),
  défaut fermé sur un nom de colonne en `token|secret|hash|password` non déclaré ; un test confronte
  les registres aux sources et exige la description `DataExport.readme.tables.<table>` de toute
  table exportée. Un CSV par table (`tables/<table>.csv`, `exportFileNameOf`, UTF-8 avec BOM, `;`,
  formules neutralisées), `contenus-structures.json` (pages et blocs ordonnés, menu, pied de page,
  bandeau, paramètres résolus, droits effectifs), `comptes/` (plan identité, filtré par
  `organization_id`), fichiers d'origine sous `fichiers/` (`FILE_KEY_COLUMNS`,
  `FILE_KEY_JSON_PATHS`, lus en flux par `openLocalStorageReadStream`), `README.txt` en dernier. Une
  ligne lue d'une autre association fait échouer l'export. **Tâche de fond** : `data_export.build`
  et `data_export.purge` au planificateur, passage immédiat par `after()`, **bail** de 2 minutes
  renouvelé toutes les 30 s (`heartbeat_at`) contre le verrou de 15 minutes, chaque page de 500
  lignes dans son propre `withTenant`. **Archive** écrite par `yazl` dans
  `DATA_EXPORT_ROOT/{org}/{génération}.zip` (chemin déduit, jamais stocké ; `.part` puis
  renommage), hors de `LOCAL_STORAGE_ROOT` et des sauvegardes ; servie **en flux** par
  `GET /api/data-export/[id]` (401 sans session, 404 pour tout le reste). Une archive à la fois
  (`data_export`, une ligne par association) ; durée en paramètre `export.archive_retention_days`
  (défaut 7) ; email `board_notification` au demandeur seul, lien vers `/bureau/export`, jamais vers
  le fichier.
- **Complétude de l'export (s39, ADR 087)** — `src/db/data-export-completeness.test.ts` compare
  l'inventaire scopé (**union** : colonne `organization_id` des modèles ∪ RLS forcée des
  migrations) au plan d'export, à `EXPORT_EXPLICIT_SOURCES` (`member`, `invitation` → `comptes/`,
  registre lu par le moteur) et à `EXPORT_EXCLUDED_TABLES` ; le rapport d'échec nomme la table, son
  modèle et sa ligne du classement ci-dessous. Toute story qui ajoute une table scopée (s40)
  l'exporte (RLS forcée, ou source explicite déclarée) ou l'exclut avec son motif.
- **Copie des données d'un membre (s40, ADR 088, 089)** — droit d'accès RGPD, **même machinerie
  que s38** (CSV, ZIP en flux, README paramétré par le namespace `MemberDataCopy.readme`, stockage,
  bail, route en flux), **réduite aux ensembles de clés** des fiches couvertes. En ligne, le membre
  couvre les fiches dont son compte est l'**adresse titulaire** (jamais `getMyAccessibleProfiles` :
  un proche ne reçoit que son compte), servies par l'espace, une fiche en délai coupée au jour de
  la vente ; sans le fil s24 (`member_note`). Au bureau (action `member.data.copy`, owner + board,
  `requires` fiches et fil s24), la copie complète couvre la fiche et celles du même compte
  titulaire. **Registre de portée à défaut fermé** `MEMBER_COPY_TABLE_SCOPES`
  (`src/services/rules/member-data-copy-scope-rules.ts`) : chaque table forcée y est rattachée par
  ses clés, classée fil du bureau, ou hors copie avec motif ; `src/db/member-data-copy-scope-sources.test.ts`
  échoue sur une table non classée. Lecture par `readScopedTablePageDao` (`= any($1::uuid[])`, valeurs
  liées) et contrôle de chaque ligne écrite (`assertRowInMemberScope`) : une ligne hors portée fait
  échouer la génération. Trace `member_data_copy`, **une ligne par demande** (canal, instantané
  `member_profile_ids`, date de réception, préparation, remise datée), exportée par s38. Archives sous
  `DATA_EXPORT_ROOT/{org}/member-copies/{id}.zip`, servies par `GET /api/member-data-copy/[id]`
  (demandeur en ligne seul, ou `member.data.copy`) ; livraison en ligne = premier téléchargement ;
  remise au bureau déclarée une fois. Email « copie prête » au demandeur seul (nature
  `member_notification` au membre, `board_notification` au bureau), décompté du budget. Toute story
  qui ajoute une table scopée la classe aussi dans ce registre.

### Classement RLS des 66 tables du schéma

Le critère 9 de s01 exige que l'ensemble des tables **exemptées** soit exactement celui listé ici.
Les 66 tables du schéma (20 après le retrait ADR 009, plus `organization_setting` de s02, plus `rate_limit_event` de s03, plus `page` et `content_block` de s04, plus `menu_item` de s04b, plus `news` de s05, plus `board_member` de s06, plus `contact_message` de s08, plus `water_analysis` de s09, plus `association_category`, `incident_report` et `incident_report_event` de s10, plus `member_profile`, `parcel` et `parcel_ownership` de s12, plus `member_role_event` de s14, plus `impersonation_event` de s48, plus `member_note` de s24, plus `campaign`, `campaign_recipient` et `member_unsubscribe` de s25, plus `scheduled_job` et `campaign_part` de s26, plus `email_send_budget` et `deferred_email` de s52, plus `member_question` de s23, plus `member_profile_account` de s53, plus `member_profile_email` de s54, moins `member_unsubscribe` retirée par s54, ADR 057, plus `member_invoice` et `invoice_status_alert` de s19, plus `recipient_group` et `recipient_group_member` de s27, plus `campaign_recipient_profile` de s27, ADR 061, plus `billing_sync_state` de s20, ADR 062, plus `campaign_letter_profile` de s28, ADR 065, plus `shared_document` de s31, ADR 069, plus `unpaid_reminder` de s29, ADR 070, plus `member_invitation_state` de s42a, ADR 071, plus `member_document` de s32, ADR 073, plus `document_template` de s36, ADR 074, plus `water_reading` de s17, ADR 079, plus `action_permission_override` de s37a, ADR 080, plus `classified_ad` de s35a, ADR 081, plus `voirie_item` et `voirie_plan` de s34, ADR 082, plus `data_export` de s38, ADR 086, plus `member_data_copy` de s40, ADR 089) sont donc toutes classées, sans reste. Toute
addition à cette liste se justifie en revue, et chaque ligne ci-dessous porte sa justification.

Le classement est tenu par un test (`src/db/rls-inventory.test.ts`, hors du glob de schéma de
drizzle-kit) : il lit les
déclarations `pgTable` et les `FORCE ROW LEVEL SECURITY` des migrations, et échoue si une table
manque au classement ou si un décompte ci-dessous ne correspond plus. C'est la dérive de
`rate_limit_event`, scopée en s03 mais classée seulement en s05, qui l'a motivé.

**Scopée par une policy RLS forcée** — 47 tables

| Table                        | Pourquoi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `user_submissions`           | Donnée métier de l'association (contact, retours). Porte `organization_id`, policy `tenant_isolation` forcée. C'est sur elle que s01 prouve l'accès croisé.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `organization_setting`       | Paramètres de l'association (adresses, teinte : ADR 010, ADR 016). Porte `organization_id`, policy `tenant_isolation` forcée (`0007`). Absence de ligne = valeur par défaut du registre.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `rate_limit_event`           | Compteurs du limiteur, table unique (s03 ; fenêtre `window_start` en s08b). Porte `organization_id`, policy `tenant_isolation` forcée (`0009`) : hors `withTenant`, aucun compteur ne se lit ni ne s'écrit. **Classée ici seulement en s05** — l'omission datait de s03, la policy, elle, n'a jamais manqué.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `page`                       | Pages du site public (ADR 007, ADR 020, s04). Porte `organization_id`, policy `tenant_isolation` forcée (`0013`). Slug unique **par association**, jamais globalement.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `content_block`              | Blocs typés d'une page (ADR 019, s04). **Sans `organization_id`** : le tenant est celui de la page, et la policy `tenant_isolation` forcée (`0013`) joint `page` pour le retrouver — donc aucune colonne de tenant dupliquée à tenir cohérente.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `menu_item`                  | Entrées du menu du site public (ADR 021, s04b). Porte `organization_id` **directement**, comme `page` : la policy `tenant_isolation` forcée (`0015`) n'a pas de jointure à faire, la lecture réelle étant « toutes les entrées de cette association ».                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `news`                       | Actualités datées de l'association (ADR 023, s05). Porte `organization_id` **directement**, policy `tenant_isolation` forcée (`0017`). Slug unique **par association**, nul tant que l'actualité n'a pas de titre.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `board_member`               | Fiches du bureau (ADR 007, ADR 024, s06). Porte `organization_id` **directement**, policy `tenant_isolation` forcée (`0019`). **Aucune clé étrangère vers `user` ni vers un membre propriétaire** : une fiche n'est pas un compte. Rangs contigus garantis applicativement, sans contrainte d'unicité.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `contact_message`            | Messages envoyés depuis la page publique `/contact` (ADR 025, s08). Porte `organization_id` **`NOT NULL`**, en `cascade`, policy `tenant_isolation` forcée (`0021`). **Ni jsonb ni colonne d'adresse** : aucune IP de visiteur ne peut y être écrite. `user_submissions` reste au boilerplate.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `water_analysis`             | Analyses d'eau publiées (ADR 007, ADR 026, s09). Porte `organization_id` **directement**, policy `tenant_isolation` forcée (`0025`). **Ni `status` ni `image_alt`** : la publication est directe, et le texte alternatif de l'affiche est dérivé de `sampled_on` au rendu.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `association_category`       | Catégories administrables, **génériques par domaine** (ADR 028, s10 ; `'report'` aujourd'hui, s23 et s35 demain). Porte `organization_id` **directement**, policy `tenant_isolation` forcée (`0027`). Suppression **logique** (`deleted_at`) ; nom unique parmi les actives d'un domaine, sans casse ; plafond de 10 tenu sous `pg_advisory_xact_lock`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `incident_report`            | Signalements envoyés depuis `/signaler` (ADR 028, s10). Porte `organization_id` **directement**, policy `tenant_isolation` forcée (`0027`). **Ni jsonb ni colonne d'adresse** (discipline de `contact_message`). `category_id` en `RESTRICT` ; `member_id` nullable **sans clé étrangère**, jamais écrit (s22 posera la contrainte).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `incident_report_event`      | Historique des statuts d'un signalement (s10, critère 3). Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0027`), sans jointure. `author_user_id` en `SET NULL` et `author_name` copié au changement : l'attribution survit à la suppression d'un compte.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `member_profile`             | Fiches des propriétaires (ADR 029, s12). Porte `organization_id` **directement**, policy `tenant_isolation` forcée (`0030`). **Clé primaire UUID, seule identité** : jamais l'email ni un numéro de parcelle. Aucune colonne d'adresse **email** depuis s54 (ADR 056) : les adresses email vivent dans `member_profile_email`, « courrier uniquement » se calcule à la lecture (`NOT EXISTS` d'une adresse active). Deux adresses **postales** typées, facultatives (s55, ADR 058) : le domicile `home_*` (l'adresse postale, renommée sans perte en `0062`), le terrain `land_*`, et le libellé `company_name` ; s38 devra les déclarer. Instantané du dernier import Pennylane (s56, ADR 077) : `pennylane_import_snapshot` (jsonb) et `pennylane_imported_at`, facultatifs, couverts par la même policy ; donnée personnelle, s38 devra la déclarer. À ne pas confondre avec `member` (Better Auth, plan identité) : une fiche existe sans compte. Aucune colonne de compte : le lien vit dans `member_profile_account`. |
| `parcel`                     | Parcelles d'une association (ADR 029, s12). Porte `organization_id` **directement**, policy `tenant_isolation` forcée (`0030`). Numéro unique **par association**. **Aucune colonne « propriétaire actuel »** : il se lit par date.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `parcel_ownership`           | Périodes de propriété, la relation **datée** fiche ↔ parcelle (ADR 029, s12). Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0030`), sans jointure. Période demi-ouverte `[starts_on, ends_on)`, `CHECK (ends_on > starts_on)`, clés étrangères en `RESTRICT`. Non-chevauchement contrôlé par le service sous verrou de la ligne `parcel` ; une période close n'est plus jamais écrite.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `member_role_event`          | Trace des changements de rôle d'association (ADR 039, s14). Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0036`), sans jointure. Une ligne par compte dont le rôle change (une passation en écrit deux) ; `member_profile_id`, `target_user_id` et `author_user_id` en `SET NULL`, noms copiés au changement : l'historique survit à la suppression d'une fiche ou d'un compte. Stockée, sans écran.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `impersonation_event`        | Trace des sessions ouvertes par le SuperAdmin à la place d'un compte (ADR 041, s48). Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0038`), sans jointure. Une ligne par ouverture (`opened`) et une par sortie explicite (`closed`), reliées par `session_id` copié ; `admin_user_id` et `target_user_id` en `SET NULL`, noms copiés. `target_role` (`organization_role`, nullable, s41, ADR 090) : rôle du compte visé copié à l'écriture, nul pour l'historique. Motif facultatif. Stockée, sans écran ; exportée par s38.                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `member_note`                | Notes internes et échanges consignés par le bureau sur un membre (ADR 050, s24). Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0042`), sans jointure. Un seul fil : `kind` (`note` / `exchange`), `channel` renseigné si et seulement si échange (`CHECK`). `member_profile_id` en `RESTRICT` ; `author_user_id` et `on_behalf_of_user_id` en `SET NULL`, noms copiés à l'écriture. Suppression physique. Réservée au bureau ; s38, s39 et s40 devront la déclarer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `campaign`                   | Archive d'une campagne email (ADR 051, s25) : objet, texte d'aperçu, corps Markdown tel qu'écrit, modèle d'origine, nature `facultative` / `statutaire` figée à la création (enum `campaign_nature`, défaut `facultative`, s27b, ADR 064 : commande la livraison et le pied de page ; `unsubscribed_count` s'y lit — adresses exclues en facultative, désinscrites qui l'ont reçue en statutaire), cible, décomptes figés à l'envoi, statut ; `letter_text` : texte du courrier d'un lancement des invitations, figé à la création (s42b, ADR 072 §6, nul pour toute autre campagne). Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0044`), sans jointure. `UNIQUE (organization_id, submission_id)` : un double clic retrouve la campagne. Auteur copié, `SET NULL`. Réservée au bureau ; s38 devra la déclarer.                                                                                                                                                                                  |
| `campaign_recipient`         | Une ligne d'envoi par destinataire, créée avant le premier email (ADR 051, s25) : statut `pending` / `sending` / `sent` / `to_verify` / `failed` / `unsubscribed` (s26, ADR 052), `settled` (réglée avant l'envoi, s29, ADR 070) et `superseded` (invitation écartée à l'envoi : adresse déjà connectée ou réinvitée, s42b, ADR 072 §5), part d'envoi `part_id`, jeton de désinscription aléatoire. Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0044`) : un jeton d'une autre association ne se résout pas. Adresse visée `email` (s54, ADR 057), `UNIQUE (campaign_id, lower(email))` : un envoi par adresse ; fiche en `SET NULL`. s38 devra la déclarer.                                                                                                                                                                                                                                                                                                                                      |
| `campaign_recipient_profile` | Fiches ciblées que représente l'adresse d'un destinataire, figées à la création de la campagne (s27, ADR 061) : la livraison ne cite qu'elles dans `{nom}` et `{parcelle}`, la désinscription reste évaluée sur toutes les fiches de l'adresse. Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0068`), sans jointure. Clé primaire `(campaign_recipient_id, member_profile_id)` ; ligne d'envoi et fiche en `CASCADE`. s38 devra la déclarer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `campaign_letter_profile`    | Fiches ciblées **sans adresse email active**, figées à la création de la campagne dans la même transaction que ses destinataires (s28, ADR 065) : le courrier postal ne se génère que depuis cet ensemble, adresses et parcelles relues à la génération. Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0073`), sans jointure. Clé primaire `(campaign_id, member_profile_id)` ; campagne, association et fiche en `CASCADE`. s38 devra la déclarer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `scheduled_job`              | Planificateur en base (ADR 006, ADR 052, s26) : une tâche due par ligne (`kind`, `run_after`, `payload` jsonb **d'identifiants seulement**, `attempts`, `locked_at`, `completed_at`, `failed_at`). Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0046`) : le passage ouvre un `withTenant` par association, jamais `withRlsBypass`. `UNIQUE (organization_id, kind, idempotency_key)`. s29, s38 et s52 la réutilisent.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `campaign_part`              | Une part quotidienne d'une campagne (ADR 052, s26) : jour de Paris, nombre de destinataires, statut `scheduled` / `sending` / `sent` / `failed` ; `deferred_to` / `deferred_count` : jour et taille du reste reporté faute de budget (s52, `0051`), comptés ce jour-là par le plan d'envoi. Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0046`), sans jointure. `UNIQUE (campaign_id, number)` ; campagne en `CASCADE`. Chaque `campaign_recipient` porte son `part_id` (rattrapage des campagnes de s25 : `0047`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `email_send_budget`          | Budget d'envoi quotidien d'une association (ADR 053, s52) : une ligne par `(organization_id, day)` (jour de Paris), `reportable_count` et `login_count`. Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0050`). Un envoi reportable s'accorde par un incrément **conditionnel** (`ON CONFLICT DO UPDATE … WHERE reportable_count + 1 <= limite − réserve`) ; la connexion s'incrémente sans plafond. Remplace la `daily_send_budget` prévue.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `deferred_email`             | Email reporté faute de budget (ADR 053, s52) : message **déjà rendu** (destinataire, objet, texte, HTML, en-têtes), `send_on` (jour de Paris), statut `pending` / `sending` / `to_verify` / `failed` (refusé à chaque tentative, adresse et contenu effacés), référence d'affichage (type + id). Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0050`). **Supprimé une fois parti** ; la vue du bureau ne lit ni l'adresse ni le contenu. Rejoué par la tâche `email.deliver_deferred` du planificateur. `confirmation_token_hash` (s54, nullable) : pour un lien de confirmation d'adresse reporté, le **hash seul** de son jeton, jamais le jeton en clair (le corps porte une marque) ; au rejeu, il désigne les attentes du lien, reçoit le hash du jeton neuf, et s'efface en échec définitif ou à vérifier.                                                                                                                                                                                   |
| `member_question`            | Question posée par un membre connecté au bureau (s23). Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0053`), sans jointure. `member_id` vers la fiche (`member_profile`, ADR 049) en `RESTRICT`, identité lue **par jointure**, jamais copiée ; `category_id` obligatoire vers un sujet du domaine `question` (`association_category`, ADR 028) en `RESTRICT` : un sujet supprimé logiquement garde ses questions (critère 5). Témoin `notification_failed`. s38 devra la déclarer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `member_profile_account`     | Lien fiche ↔ compte (ADR 054, s53, remplace la colonne `member_profile.user_id` de l'ADR 037). Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0055`), sans jointure. `UNIQUE (member_profile_id, user_id)` depuis s54 (ADR 056 §3) : un compte par adresse active, plusieurs par fiche ; index `(organization_id, user_id)` : un compte peut porter plusieurs fiches. Fiche et `user` en `CASCADE`. Reprise des liens existants dans `0055`. Couverte par la sauvegarde de s12c (`pg_read_all_data`) ; s38 devra la déclarer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `member_profile_email`       | Adresses d'une fiche (ADR 056, s54, remplace `member_profile.email`). Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0058`), sans jointure. Rôle `holder` / `additional` propre à la fiche, statut `active` / `pending` / `disabled_by_import` (s56, ADR 076 : désactivée par l'import, conservée), origine `file` / `site`, auteur d'un ajout par le membre (`SET NULL`), adresse remplacée par une modification en attente (`CASCADE`), **hash** SHA-256 du jeton de confirmation (jamais le jeton), échéance, refus des campagnes `unsubscribed_at` (ADR 057). `UNIQUE (member_profile_id, lower(email))`, unique partiel « une titulaire active par fiche », index `(organization_id, lower(email))`. Reprise des adresses, des refus et des lignes d'envoi dans `0058`. Couverte par la sauvegarde de s12c (`pg_read_all_data`) ; s38 devra la déclarer.                                                                                                                                       |
| `member_invoice`             | Facture d'un membre (s19, ADR 059). Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0064`), sans jointure. `member_profile_id` vers la fiche facturée en `RESTRICT` (**clé de rattachement**, seule lue pour la visibilité) ; `parcel_id` (terrain, `RESTRICT`) **descriptif**, vérifié à l'écriture ; **nul** sous `pennylane` (s20, ADR 062 §4, `CHECK`, `0069`), le terrain étant celui de la fiche. `has_pdf` (s20) : présence d'un PDF, jamais son adresse. `source` `site` / `pennylane` (enum), `external_id` unique par association quand non nul, `year`, `issued_on` ≤ `due_on`, `amount_cents` > 0 (euro implicite), `status` texte **opaque** sans `CHECK` de valeurs. Aucun champ de paiement. s38 devra la déclarer.                                                                                                                                                                                                                                                                   |
| `invoice_status_alert`       | Statut de facture « à classer » déjà signalé au bureau (s19, ADR 059 §5) : `UNIQUE (organization_id, status)`, `notified_at`. Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0064`). Réclamée avant l'envoi, libérée si l'envoi échoue.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `billing_sync_state`         | État de la synchronisation Pennylane (s20, ADR 062 §7) : clé primaire `organization_id` (`CASCADE`), `last_attempt_at`, `last_success_at`, `last_error`, `counts`, `unmatched_customers` et `terrain_mismatches` en jsonb. Policy `tenant_isolation` forcée (`0070`). Ni adresse de PDF ni moyen de paiement. s38 devra la déclarer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `recipient_group`            | Groupe de destinataires composé par le bureau (s27, ADR 060). Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0066`), sans jointure. Nom unique par association sans casse (`UNIQUE (organization_id, lower(name))`). Sa suppression ne touche ni les fiches ni les campagnes : `campaign.target_group_id` en `SET NULL`, nom copié dans `campaign.target_group_name`. s38 devra la déclarer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `recipient_group_member`     | Appartenance d'une fiche à un groupe (s27, ADR 060). Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0066`), sans jointure. Clé primaire `(group_id, member_profile_id)` ; groupe et fiche en `CASCADE` : une fiche supprimée quitte ses groupes. Le service refuse une fiche illisible sous le tenant. s38 devra la déclarer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `shared_document`            | Documents partagés avec tous les membres authentifiés de l'association (s31, ADR 069). Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0076`), sans jointure. `category_id` vers une catégorie du domaine `document` en `RESTRICT` (suppression logique : le nom reste lisible). `file_key` **hors** des portées publiques de `CONTENT_FILE_SCOPES`, servie par la seule route authentifiée `GET /api/documents/[id]` : un identifiant d'une autre association ne rend rien.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `unpaid_reminder`            | Rang d'une relance d'impayé (s29, ADR 070 §6) : `UNIQUE (organization_id, due_on, rank)`, `rank` entre 1 et 3, `campaign_id` vers la campagne du rang en `CASCADE`. Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0078`), sans jointure. Écrite dans la **même transaction** que la campagne : un passage rejoué de `billing.unpaid_reminders` ne crée ni seconde campagne ni second rang. Aucune donnée de membre : le suivi se dérive des lignes de la campagne.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `member_invitation_state`    | Traces d'invitation et de première connexion d'un compte sur une association (s42a, ADR 071) : `UNIQUE (organization_id, user_id)`, `last_invited_at` (dernier envoi d'invitation **parti**), `first_signed_in_at` (première connexion réussie, hors connexion à la place du membre, écrite une seule fois). Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0080`), sans jointure. `user` en `CASCADE`. Jamais de lien ni de jeton. Couverte par la sauvegarde de s12c (`pg_read_all_data`) ; s38 devra la déclarer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `member_document`            | Documents nominatifs d'une fiche (s32, ADR 073). Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0083`), sans jointure. `member_profile_id` en `RESTRICT` est la clé de rattachement (une vente ne déplace rien, ADR 059 §3) ; `category_id` vers une catégorie du domaine `member_document`. `file_key` dans le dossier de la fiche, **hors** de `CONTENT_FILE_SCOPES`, servie par la seule route `GET /api/member-documents/[id]` après trois contrôles : un identifiant d'une autre association ne rend rien.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `document_template`          | Modèles de documents du bureau (s36, ADR 074). Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0085`), sans jointure. Table plate : nom interne, objet et texte en Markdown restreint, variables non remplacées ; aucune clé de fichier, aucun lien vers les documents déposés, qui restent figés dans `member_document`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `water_reading`              | Relevés d'eau importés (s17, ADR 079). Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0089`), sans jointure. `parcel_id` vers la parcelle qui porte le compteur à l'import, en `RESTRICT` ; `meter_number` recopié tel qu'il est lu ; `UNIQUE (organization_id, meter_number, read_on)` rend le réimport idempotent ; `CHECK index_value >= 0`. **Aucune colonne de propriétaire** : il se lit à la date du relevé (ADR 029).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `action_permission_override` | Surcharges des droits par rôle d'une association (s37a, ADR 080). Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0091`), sans jointure. PK `(organization_id, action_id, role)`, `allowed` booléen, `updated_by` en `SET NULL` ; `CHECK (role <> 'owner')` : la présidence ne se surcharge jamais. **Seuls les écarts au défaut** du registre d'actions sont écrits ; absence de ligne = défaut (ADR 018). Lue avec la session, sous `withTenant`, pour l'association du domaine.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `classified_ad`              | Petites annonces entre membres (s35a, ADR 081 ; modérées par le bureau en s35b). Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0093`), sans jointure. Un seul enregistrement par annonce, workflow porté par la ligne : `status` (`pending` / `published` / `rejected`), dernier rejet (`rejected_at`, `rejection_reason`), `resubmitted_at`, `edited_by_board` ; **aucune colonne vers le compte qui décide**. `member_id` vers la fiche (ADR 049) et `category_id` vers une catégorie du domaine `classified_ad` (ADR 028), tous deux en `RESTRICT`. `CHECK` : au moins une coordonnée (téléphone ou email). Aucune expiration, suppression physique. s38 devra la déclarer.                                                                                                                                                                                                                                                                                                                     |
| `voirie_item`                | Chemins et portails de la voirie (s34, ADR 082 §1). Porte son propre `organization_id`, policy `tenant_isolation` forcée (`0095`), sans jointure. Une seule table à discriminant `kind` (`path` / `gate`), aucun lien portail → chemin ; `status_id` vers un statut du domaine `voirie_status` (`association_category`, ADR 028) en `RESTRICT` ; `message` facultatif ; `rank` propre à un `kind`, sans contrainte d'unicité (précédent `board_member`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `voirie_plan`                | Plan des voiries (s34, ADR 082 §3) : clé primaire `organization_id` (`CASCADE`), une ligne au plus par association, pas de ligne = pas de plan. `image_key` (portée de fichier `voirie`, déclarée dans `FILE_KEY_COLUMNS`), `byte_size`, `uploaded_at`. Policy `tenant_isolation` forcée (`0095`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `data_export`                | État de l'export des données (s38, ADR 086 §1) : clé primaire `organization_id` (`CASCADE`), une ligne au plus par association (une archive à la fois). `generation_id` unique (nom de l'archive, déduit sous `DATA_EXPORT_ROOT`, ADR 085), `status` (`data_export_status`), demandeur (`SET NULL`), dates d'étape, bail `heartbeat_at`, `byte_size`. Aucune colonne `_key`. Exclue de l'export lui-même (ADR 084). Policy `tenant_isolation` forcée (`0097`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `member_data_copy`           | Trace des demandes de copie des données d'un membre (s40, ADR 089 §1) : une ligne par demande, jamais purgée avec l'archive (preuve du délai légal). `id` UUID (nom de l'archive, déduit sous `DATA_EXPORT_ROOT/{org}/member-copies/`), `channel` (`online` / `mail` / `in_person`), fiche ouverte au bureau (`SET NULL`), instantané `member_profile_ids uuid[]` sans clé étrangère, demandeur et auteur de la remise (`SET NULL`), `received_on`, dates d'étape, bail, `delivered_on` et `delivery_mode` (`CHECK`). Aucune colonne `_key`. Exportée par s38 ; hors de la copie elle-même (ADR 088). Policy `tenant_isolation` forcée (`0099`).                                                                                                                                                                                                                                                                                                                                                                            |

**Plan identité — exemptées** (ADR 014) : ces tables ne portent aucune donnée de l'association et
répondent à « qui est cet utilisateur, et où a-t-il le droit d'aller ». Elles sont lues **avant**
qu'un tenant soit connu. — 9 tables

| Table                                        | Pourquoi                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `user`, `session`, `account`, `verification` | Tables Better Auth, sans `organization_id`. Une identité n'appartient pas à un tenant.                                                                                                                                                                                                                                                                                                       |
| `apikey`, `two_factor`, `user_settings`      | Rattachées à `user_id`, jamais à une association. Scopées par utilisateur, pas par tenant.                                                                                                                                                                                                                                                                                                   |
| `member`, `invitation`                       | **Le pivot identité ↔ tenant** (ADR 014). Elles portent `organization_id` mais leur lecture principale est inter-tenant par construction : le `customSession` de Better Auth charge toutes les organisations d'un utilisateur à chaque requête. Sous policy, l'inscription et la session ne fonctionnent plus — mesuré. Isolation applicative (CASL) ; risque résiduel nommé dans l'ADR 014. |

**Plan plateforme — exemptées** : ce sont les données de Zourite Studio sur ses clients, pas les
données d'un client. — 4 tables

| Table                               | Pourquoi                                                                                                                                                                                                                                                                    |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app_settings`                      | Réglages de la plateforme. Les réglages **par association** vivent dans `organization_setting` (ADR 010, ADR 016), scopée ci-dessus.                                                                                                                                        |
| `organization`                      | **C'est le tenant.** Elle ne porte pas `organization_id` par nature, et sa lecture par domaine précède toute résolution de tenant (ADR 003). Ses colonnes `identity_logo_key` et `identity_favicon_key` (ADR 015) voyagent avec cette lecture et restent donc exemptées.    |
| `subscription`, `subscription_plan` | Abonnement **plateforme** Stripe. `subscription` se rattache au tenant par `reference_id` (`text`, polymorphe Better Auth) : une policy sur `organization_id` ne la verrait pas. À ne jamais confondre avec la facturation des membres (Pennylane, ADR 011, lecture seule). |

**Contenu du socle, hors produit ou pas encore rattaché à un tenant — exemptées** : elles ne portent
aujourd'hui **aucune** colonne de rattachement, et aucun contenu d'association n'y est écrit. — 6 tables

| Table                                                                   | Pourquoi exemptée                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `posts`, `posts_translation`, `categories`, `hashtags`, `post_hashtags` | **Blog hérité du boilerplate, hors produit** (ADR 023, qui remplace sur ce point « base des actualités » de l'ADR 009). Les actualités de s05 vivent dans `news`. Depuis s45, aucun écran ne les lit plus (`/blog` et `/admin/blog` retirés) ; la chaîne de persistance reste, hors de tout scope. `sitemap.ts` ne les lit plus depuis s11 : le sitemap d'une association ne liste que son propre contenu publié. Leur retrait est l'affaire d'une story dédiée. |
| `notifications`                                                         | Rattachée à `user_id`. Une notification d'association demandera `organization_id`, donc une policy.                                                                                                                                                                                                                                                                                                                                                              |

Enfin, les tables de migration Drizzle (`drizzle.__drizzle_migrations`) sont hors périmètre : elles
n'appartiennent à aucun tenant et ne sont écrites que par le rôle propriétaire.

## Integration points

| Intégration        | Rôle                                            | Forme                                              | Réserve                                                                                       |
| ------------------ | ----------------------------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| **Better Auth**    | Lien magique 20 min, sessions, organisations    | Natif boilerplate                                  | —                                                                                             |
| **Brevo**          | Email transactionnel et campagnes, statistiques | Contrat `EmailTransport` (ADR 005)                 | Contenu des 4 modèles à rédiger                                                               |
| **Pennylane**      | Factures membres, lecture seule                 | Contrat `MemberBillingProvider` (ADR 011, ADR 059) | Levée le 15/11 (accès API et clé en main) ; contrat et implémentation `manual` livrés par s19 |
| **ASL Community**  | Vote en ligne                                   | Contrat `VoteProvider` (ADR 011)                   | **Bloque s33** — accès + validation statutaire                                                |
| **Stripe**         | Abonnement plateforme Zourite ↔ association     | Natif boilerplate                                  | Ne jamais confondre avec Pennylane                                                            |
| **Sentry**         | Erreurs serveur et client                       | Natif boilerplate                                  | —                                                                                             |
| **Search Console** | SEO (s11)                                       | Par tenant                                         | —                                                                                             |

**Le courrier postal** (s28, ADR 065, ADR 066, ADR 067) — les fiches ciblées **sans adresse email
active** sont figées à la création de la campagne (`campaign_letter_profile`, même transaction que ses
destinataires) ; email ∪ courrier couvre la cible, sans intersection, un refus d'envoi facultatif
n'étant ni l'un ni l'autre. Le PDF se génère à la demande, en mémoire, jamais stocké, par
`src/lib/letters/` (`pdfkit`, déclaré dans `serverExternalPackages`, polices du site embarquées) :
`GET /api/campaigns/[id]/courrier?lettres=par-personne|par-terrain` et `GET /api/campaigns/calage`
(`Cache-Control: no-store`, nom de fichier sans donnée nominative). Adresse : domicile, sinon terrain,
sinon nom seul ; homonymes (même nom, même domicile, clé partagée avec l'import) signalés, regroupés
seulement au choix du bureau ; deux réglages bornés (`letter.address_offset_x_mm` / `_y_mm`) calent le
cadre de l'adresse. Une campagne antérieure à s28 n'a pas de courrier. Le courrier ne décompte rien du
budget email.

**Le contrat d'envoi `EmailTransport`** (s03, ADR 005, ADR 017) — `src/lib/emails/transport/`. Tout email
part par `sendEmailService` (`src/services/email-service.ts`), qui rend le gabarit `react-email` en HTML,
fournit toujours la version texte et confie le message au transport actif. **Aucun code métier n'importe
un SDK de fournisseur** : `resend` n'est importé que par son adaptateur (un test le vérifie). Un échec
d'envoi est une `EmailTransportError`, quel que soit le fournisseur.

**Le budget quotidien se tient dans l'adaptateur** (s52, ADR 053). `sendEmailService(payload, context)`
reçoit une portée **obligatoire** — `{scope: 'tenant', organizationId, nature}` ou
`{scope: 'platform', nature}` — et rend `sent | deferred | skipped`. Un envoi de plateforme ne touche
aucun budget. Un envoi d'association est décompté sur `email_send_budget` (jour de Paris) : `login` (lien
de connexion) toujours accordé et décompté ; tout autre envoi accordé par un incrément conditionnel
plafonné à `limite − réserve` (réglages `email.daily_send_limit` et `email.login_reserve`, modifiables par
le SuperAdmin seul). Refusé, il est **reporté** : le message rendu est conservé dans `deferred_email` avec
sa tâche `email.deliver_deferred` (même transaction), rejouée au plus tôt le lendemain à **02:00 heure de
Paris**, puis supprimé une fois parti. Refusé par le fournisseur, il est retenté jusqu'à
`campaign.send_max_attempts` fois, puis passe `failed` (adresse et contenu effacés, « En échec » pour le
bureau, témoin `notification_failed` posé sur le message ou le signalement d'origine). Une campagne n'est
jamais copiée : son destinataire reste `pending` et la tâche de la part est reportée sans tentative
comptée ; le reste part d'abord le lendemain, compté ce jour-là, et les parts programmées glissent au
premier jour qui les tient sous `campaign.daily_send_cap`, toutes campagnes confondues. La marge de 02:00
ne vaut que pour les rejeux et les parts d'un jour suivant : un envoi reportable **direct** entre 00:00 et
02:00 heure de Paris compte sur le nouveau jour de Paris, alors que Brevo (s'il compte en UTC) est encore
sur la veille — volume faible, accepté. Le bureau lit le jour et les envois en attente sur
`/bureau/envois`.

| `EMAIL_TRANSPORT` | Implémentation                                                 | Usage                                  | Variable exigée  |
| ----------------- | -------------------------------------------------------------- | -------------------------------------- | ---------------- |
| `brevo`           | `POST https://api.brevo.com/v3/smtp/email` par `fetch`         | **production** (doit y être déclaré)   | `BREVO_API_KEY`  |
| `resend`          | SDK `resend`, isolé dans son adaptateur                        | secours, activable sans code (ADR 017) | `RESEND_API_KEY` |
| `file`            | un JSON par message dans `EMAIL_OUTBOX_DIR` (temporaire sinon) | **défaut hors production**, CI, e2e    | —                |
| `memory`          | messages gardés en mémoire                                     | tests unitaires                        | —                |

La clé d'un fournisseur n'est exigée que pour son propre transport (`get-email-transport.ts`) ; en
production, l'absence de `EMAIL_TRANSPORT` est une erreur plutôt qu'un défaut silencieux. Les couleurs
des emails vivent dans `src/lib/emails/theme.ts` (jumelles hexadécimales, design system §5.3).

**La demande de lien de connexion** (s03) — `src/lib/better-auth/magic-link-integration.ts`. Elle ne
passe que par `requestMagicLinkAction` (plancher de 1,5 s, même écran B quoi qu'il arrive) :

- **`POST /api/auth/sign-in/magic-link` est fermé** (`disabledPaths` de Better Auth, qui n'agit que sur le
  routeur HTTP). `auth.api.signInMagicLink`, appelé par l'action, et `GET /api/auth/magic-link/verify`,
  ouvert par l'email, restent en service.
- **Seul le dernier lien fonctionne** : avant l'envoi, les jetons en attente de la même adresse sont
  supprimés de la table `verification`, par l'adaptateur de Better Auth reçu dans le contexte de l'appel
  (la table et son format appartiennent à la bibliothèque).
- **Limitation de débit : 3 demandes par adresse et par jour**, en base : table `rate_limit_event`
  (`organization_id`, RLS forcée), une ligne par association, **empreinte HMAC-SHA256** de l'adresse en
  minuscules (jamais en clair, usage `magic_link.address`) et fenêtre du jour (`window_start` = minuit
  Europe/Paris depuis s08b), avec le nombre de demandes du jour ; unicité sur les trois. Le comptage est **atomique en une requête** (`insert … on conflict … do update set count = count + 1
returning count`, sans verrou applicatif) ; le changement de jour remet le compteur à zéro sans tâche
  planifiée, et les lignes dont la fenêtre précède minuit sont purgées à chaque demande. Une adresse inconnue est comptée
  aussi. Le seuil est un **réglage de l'association** (registre, ADR 010 et 016 :
  `login.link_requests_per_address_per_day`, défaut 3, de 1 à 20), modifiable dans « Réglages ». Au-delà :
  aucun email, le lien précédent reste valable, et l'écran reste l'écran B. **Aucune limite de demande par
  accès internet** : aucune IP n'est lue ici (la première entrée de `x-forwarded-for` est fournie par le
  client) — l'ouverture du lien, elle, est limitée par IP côté Better Auth (point suivant).
  Compromis accepté : un tiers peut épuiser les demandes du jour d'un membre, que l'écran B renvoie vers le
  bureau. Le budget quotidien d'envoi est tenu par l'adaptateur (s52, ADR 053) : le lien de connexion y
  est décompté sans jamais être refusé.
- **L'ouverture du lien est limitée par Better Auth, par IP : 30 par minute** (`rateLimit` passé à
  `magicLink()`, `MAGIC_LINK_VERIFY_RATE_LIMIT` dans `magic-link-constants.ts`). Le plugin pose lui-même une
  règle de débit sur ses deux routes, et son défaut — 5 par minute — ne garde en pratique que
  `GET /api/auth/magic-link/verify`, la seule ouverte : au-delà, la page affiche le 429 de Better Auth au
  lieu de l'écran attendu. Or cette règle compte **par adresse IP** : un foyer, le bureau de l'association
  ou un accès partagé sortent tous par la même, et 5 par minute les bloquerait mutuellement. Le jeton fait
  32 caractères tirés au hasard (~190 bits) : la force brute n'est pas la menace, le compteur ne garde que
  du martèlement, d'où 30. C'est une **garde d'infrastructure**, pas un réglage d'association (l'ADR 010
  vise les valeurs métier) ; le stockage est celui de Better Auth, en mémoire du processus, donc remis à
  zéro à chaque redémarrage et propre à chaque instance.
- **Aucun import statique de la couche service** dans l'intégration : `auth.ts` l'importe, et chaque façade
  remonte à `auth.ts` par `auth-service`. Les façades sont chargées par `import()` à l'appel ;
  `magic-link-integration-imports.test.ts` parcourt le graphe d'imports et échoue au premier cycle.

**Le lien et la session sur le domaine de l'association** (s03c, ADR 022) —
`src/lib/better-auth/association-origin.ts`. Better Auth garde un `baseURL` **fixe** (`BETTER_AUTH_URL`) :

- **Origine d'une association** : `associationOriginOf(organization.domain)` = `BETTER_AUTH_URL` dont le nom
  d'hôte devient le domaine lu en base (protocole et port conservés, aucun en-tête lu : utilisable hors
  requête, pour s42). `BETTER_AUTH_URL` ne désigne donc plus « le site » mais le **protocole et le
  port de la plateforme** ; en production, HTTPS partout.
- **Le lien est rebasé dans `sendMagicLink`** (`rebaseMagicLinkUrl`) : chemin et jeton gardés, origine de
  l'association, `callbackURL` / `errorCallbackURL` / `newUserCallbackURL` absolus sur cette origine (une
  adresse de retour vers une autre origine est ramenée à son chemin). Le logo de l'email est construit sur
  la même origine.
- **Non-membre = inconnu** : un compte sans appartenance à l'association du domaine appelé ne reçoit rien,
  après le décompte du quota (la durée ne trahit rien) — même écran B. La règle est
  `canOpenSessionOn` (`association-membership.ts`) : le SuperAdmin reçoit un lien sur tout domaine (s46b).
- **Contrôle à l'ouverture de session** (s46b, ADR 034) : le plugin local `associationSessionGuard()`
  (`association-session-guard.ts`), **en tête** du tableau `plugins` — avant `admin()`, dont le contrôle de
  bannissement révélerait sinon un compte d'une autre association —, porte un seul hook
  `session.create.before`, traversé par les quatre modes (mot de passe, double authentification, lien
  magique, Google). Il lit `context.headers ?? context.request.headers`, résout l'association du domaine,
  relit le compte et renvoie `false` si `canOpenSessionOn` refuse : aucune session, et l'erreur générique
  de chaque mode, rendue comme celle d'un compte inconnu. **Fermé par défaut** : contexte nul, en-têtes
  absents ou domaine sans association refusent tout compte sauf le SuperAdmin. Toute action qui ouvre une
  session par `auth.api.*` doit donc transmettre les `headers` de la requête.
- **Accès après la vente** (s57, [ADR 075](decisions/075-acces-apres-la-vente-regle-par-fiche-calculee-a-chaque-lecture.md),
  complète l'ADR 038) : `canOpenSessionOn(user, organization, {impersonated})` est **asynchrone** et reste la
  règle unique de ses quatre appelants (`getAuthUser`, hook `session.create.before`, `sendMagicLink`,
  `issueInvitation`). SuperAdmin → oui ; pas de ligne `member` → non ; session ouverte à la place d'un compte
  (s48, `impersonatedBy`, reçu par le hook) → oui ; rôle `board` / `owner` → oui ; sinon la façade
  `hasMemberSpaceAccessService`, chargée par `import()`, décide : oui sans fiche reliée ou si une fiche reliée
  est hors `closed`. Erreur de lecture → refus journalisé. L'état d'une fiche (`out_of_rule`, `owner`,
  `grace`, `closed`) est recalculé à chaque lecture depuis `parcel_ownership` et le paramètre
  `member.access_after_sale_months` (mois, seed 6, SuperAdmin seul, carte « Accès à l'espace membre ») :
  rien n'est stocké, rien n'est supprimé. Côté membre, `getMyAccessibleProfiles` remplace « mes fiches »
  dans tous les lecteurs et écrivains (une fiche `closed` en sort ; une fiche `grace` ne montre que les
  factures et documents d'avant la vente) ; le bureau garde `getMyMemberProfiles` et voit tout.
- **Inscription fermée** (s46b) : `disableSignUp` sur le mot de passe, sur Google (configuré, sans écran)
  et sur le lien magique ; plus de `/register`, et le webhook Stripe ne crée plus aucun compte.
- **Destination après connexion** (s46b) : `postLoginPathOf` rend une **page finale** (`POST_LOGIN_PATHS`) :
  SuperAdmin → `/admin`, bureau et Présidence de l'association du domaine → `/bureau/pages`, tout autre
  compte → `/dashboard`. Jamais une adresse qui redirige encore (Route Handler, source de `redirects()`) :
  après une **Server Action**, Next suit la chaîne côté serveur et laisse la barre d'adresse sur la
  première adresse (garde : `post-login-paths.test.ts`).
  - **Actions du mot de passe et de la double authentification** : elles calculent la destination
    elles-mêmes (`getPostLoginPathOfAccountDal`, compte lu par son email — le cookie de la session qui
    vient de s'ouvrir n'est pas encore dans la requête) et redirigent directement vers la page finale.
  - **Route de passage `/login/destination`** : un Route Handler, pour les connexions par une vraie
    navigation du navigateur (`callbackURL` du lien magique, vérification d'email, navigation client des
    écrans OTP et TOTP). Il lit la session et l'association du domaine (`getPostLoginPathDal`) et rend un
    **307** relatif vers la même page finale ; sans session → `/login`. `/bureau` reste redirigé vers
    `/bureau/pages` par `next.config.ts`.
- **`trustedOrigins` est une fonction** (`trustedOriginsOf`) : la liste `BETTER_AUTH_TRUSTED_ORIGINS`, plus
  l'origine de l'association servie par l'hôte de la requête, lue en base à chaque requête. Une nouvelle
  association est reconnue sans redéploiement ; aucune origine à joker n'est produite (un domaine portant
  `*` ou `?` n'a pas d'origine). Coût connu, à surveiller : une lecture d'association (et un passage par
  l'intercepteur de la façade) par requête `/api/auth/*`, cookie ou non, et une seconde pour une requête
  avec cookie hors `GET`/`HEAD`/`OPTIONS` (`validateOrigin` rappelle la fonction) — ADR 022.
- **Cookie de session propre à l'hôte** : ni `domain`, ni `crossSubDomainCookies`. Il est posé par la réponse
  de `/magic-link/verify`, servie par le domaine de l'association : une session ouverte sur A n'est jamais
  envoyée à B.
- **Client navigateur** (`auth-client.ts`) sans `baseURL` : Better Auth prend l'origine de la page.
- **Reste connu** : les pages héritées du groupe `(app)` (`account/organizations`, `team/[slug]`,
  `activeOrganizationId`) ne sont pas scopées au domaine — un membre de A et B connecté sur A peut y lire B.
  Les liens OTP (2FA) sont encore construits sur `NEXT_PUBLIC_APP_URL` : depuis s46b, un lien OTP ouvert sur
  l'hôte de la plateforme y est refusé par le contrôle d'ouverture de session (ADR 034). Les liens
  d'invitation, eux, sont rebasés sur l'origine de l'association depuis s42a (ADR 071), y compris ceux du
  lancement de s42b, émis hors requête par le planificateur (ADR 072). Le callback de Google est sur l'hôte de la plateforme : il n'y ouvre de session qu'au SuperAdmin
  (la V2 devra en donner un par domaine). Les liens de **vérification d'email**, de **changement
  d'adresse** et de **réinitialisation du mot de passe**, eux, sont couverts depuis s46b :
  `verificationLinkOnAssociation` (`email-verification-link.ts`) les rebase sur l'origine de l'association du domaine appelé, comme le
  lien magique ; l'hôte vient de la `Request` passée par Better Auth (appel HTTP), sinon des en-têtes de
  la requête Next (appel direct `auth.api.*` depuis une Server Action, où Better Auth 1.7.1 ne passe aucune
  `Request`). Demandés depuis un hôte sans association (le SuperAdmin sur la plateforme) ou hors requête,
  ils restent sur la plateforme : seul le SuperAdmin peut y ouvrir la session qu'ils créent. **À vérifier
  en s12b** : derrière le reverse proxy du VPS, `Host` et `x-forwarded-host` (Better Auth n'honore ce
  dernier qu'avec `advanced.trustedProxyHeaders`, non activé) et le protocole résolu, dont dépend le
  préfixe `__Secure-` du cookie lu par `src/proxy.ts`.

**Agir à la place d'un compte** (s48, ADR 041 et 042 ; complétée par s41, ADR 090) —
`src/services/impersonation-service.ts`. Elle couvre aussi la « simulation de rôle » : on choisit un
titulaire du rôle voulu ; un rôle sans titulaire ne se simule pas (assumé).

- **Un seul chemin** : `POST /api/auth/admin/impersonate-user` et `/admin/stop-impersonating` sont fermés
  (`disabledPaths`, `IMPERSONATION_DISABLED_HTTP_PATHS`) ; seul le service appelle
  `auth.api.impersonateUser` / `stopImpersonating` avec les en-têtes de la requête, puis écrit la trace
  `impersonation_event` (`opened`, `closed`) dans la même requête. SuperAdmin seul, sur le **domaine de
  l'association visée** (le contrôle de l'ADR 034 s'applique à la session imitée), ni SuperAdmin ni
  compte suspendu visé, jamais deux sessions enchaînées. Point d'entrée : l'écran SuperAdmin des membres.
  Chaque ligne copie le **rôle** du compte visé dans l'association (`target_role`, à l'ouverture et à la
  sortie ; nul si l'appartenance est introuvable, la trace est écrite quand même).
- **Exactement les droits du compte vu** (s41, ADR 090) : pendant la session, les réglages
  `editableBy: 'super_admin'` sont en lecture seule (`canEditSuperAdminOnlySettingsService` exige un
  SuperAdmin **sous son propre compte**) et `/admin` est fermé. Les lecteurs de `impersonator` /
  `impersonatedBy` sont figés par `impersonation-readers-sources.test.ts` (schéma, attribution, refus,
  affichage, ouverture) : aucun ne donne un droit ; un nouveau lecteur est un point d'arrêt de revue.
- **Durée** : `IMPERSONATION_SESSION_DURATION_SECONDS` (`@/env`, défaut 1800, plafond 3600), passée à
  `impersonationSessionDuration` du plugin `admin()` ; la barre lit `session.expiresAt`.
- **Attribution** : `getActingContext()` (`auth-service.ts`) rend le compte vu et l'imitateur
  (`session.impersonatedBy`, présent aussi dans le cookie cache, prouvé par
  `impersonation.real-auth.test.ts`) ; `effectiveAuthor` donne l'auteur d'une trace : le SuperAdmin, avec
  `on_behalf_of_user_id` / `on_behalf_of_name` = le compte vu, sur `member_role_event` et
  `incident_report_event`. L'autorisation juge toujours le compte vu. **Tout nouvel écrivain de trace passe
  par ce helper**, en lisant `getActingContext()` **avant** `withTenant`. Dette de l'ADR 041 §5 **soldée**
  par s41 (ADR 090, décision 4) : auteur effectif, sans colonne « pour le compte de », pour
  `organization_setting.updated_by` (réglages, accueil, bandeau, pied de page),
  `action_permission_override.updated_by`, `data_export.requested_by_user_id`, et pour la demande et la
  remise d'une copie **du bureau** (`member_data_copy`). Inchangées, clés fonctionnelles : le demandeur
  d'une copie en ligne, `member_profile_email.added_by_user_id`, `posts.authorid` (blog hérité) ; `news`
  n'a pas de colonne d'auteur. La livraison d'une copie en ligne n'est **pas** écrite quand le
  téléchargement a lieu pendant une session à la place.
- **Écritures sensibles refusées** pendant l'imitation : plugin local `impersonationGuard()` (hook `before`,
  monté juste après `associationSessionGuard()`) sur `/change-password`, `/change-email`, `/two-factor/*`,
  `/delete-user`, `/link-social`, `/unlink-account` ; les actions de `/account` refusent aussi d'elles-mêmes.
- **Barre** : `ImpersonationBarSlot` en premier enfant de `<body>` (`base-layout.tsx`), derrière son
  propre `<Suspense>` ; il ne lit la session que si le cookie `*.admin_session` est présent. Ouverture et
  sortie rechargent la page entière. Ni l'expiration ni la déconnexion pendant la session ne sont tracées
  (ADR 041, limites assumées).

**Contraintes structurantes**

- **300 emails/jour, par compte Brevo.** Ce n'est pas une limite d'affichage : le budget quotidien
  d'envoi par association est décompté par **tout** email sortant — invitations, campagnes, relances,
  lancement — avec report au lendemain plutôt que perte. Il vit en base, pas en mémoire.
- **Aucune donnée bancaire ne transite** par le produit. Le paiement est une redirection (s21). Hors
  périmètre DSP2/PCI, et cela doit le rester.
- Les statuts de facture Pennylane sont **transportés tels quels**, jamais réduits à un booléen.
- Les formulaires publics sont limités en débit sur **empreinte d'IP hachée, purgée sous 24 h** (s08b).
  L'action de `/contact` (`src/app/[locale]/(public)/contact/actions.ts`) et celle de `/signaler`
  (s10, `src/app/[locale]/(public)/signaler/actions.ts`) consomment le quota du visiteur **entre la
  validation et l'écriture** : seule une soumission bien formée compte, et une soumission refusée
  n'écrit rien et n'envoie rien. Les deux partagent **le même usage `contact.ip`, donc le même
  compteur** : le seuil atteint par des messages ferme aussi le signalement, et inversement (s10,
  décision E) ; elles lisent l'IP par la même fonction, `readVisitorIp` (`src/lib/helper/visitor-ip.ts`). Le seuil est un **réglage de l'association**
  (`contact.messages_per_visitor_per_hour`, défaut 3, de 1 à 20, **un seul seuil pour tous les
  formulaires publics**, que s10 réemploie tel quel), relu à chaque soumission. La fenêtre est
  l'**heure pleine**, pas glissante : l'incrément atomique de s03 est conservé, au prix d'au plus
  2 × N envois à cheval sur un changement d'heure.
  - **L'adresse IP** est la **dernière** entrée de `x-forwarded-for` (celle qu'ajoute le reverse
    proxy), sinon `x-real-ip` — jamais la première, fournie par le client. Sans IP résoluble, l'envoi
    passe **sans être compté** (avec un avertissement journalisé) : un seau commun couperait le
    formulaire pour toute l'association. La vérification des en-têtes du proxy est à la charge de s12b.
  - **Aucune IP en clair nulle part** : l'empreinte est un HMAC-SHA256 par `BETTER_AUTH_SECRET` de
    `association \n usage \n ip` (usage `contact.ip`), jamais un hash nu ; l'IP ne traverse que
    `consumeContactMessageQuotaService`, dont l'intercepteur ne journalise pas les arguments, et
    `contact_message` n'a aucune colonne où l'écrire (ADR 025).
  - **Un seul limiteur dans le produit** : `rate_limit_event` a été généralisée (fenêtre horodatée
    `window_start`, usage dans l'empreinte, purge par **seuil**), elle n'a pas été dupliquée. Deux
    usages la partagent : `magic_link.address` (jour, purge sous minuit) et `contact.ip` (heure, purge
    sous 24 h). **Invariant** : chaque purge n'efface que des lignes dont la fenêtre est déjà close pour
    tous les usages, son seuil étant toujours antérieur ou égal au début de la fenêtre courante de
    l'usage le plus long (le jour) — les deux purges sont inoffensives l'une pour l'autre.
  - **La purge des empreintes de plus de 24 h** s'exécute à chaque soumission (dans le scope du tenant
    courant) **et** seule, hors requête : `purgeExpiredRateLimitFingerprintsService` liste les
    associations (`organization` est exemptée de RLS) et ouvre un `withTenant` pour chacune — jamais
    `withRlsBypass()`. Point d'entrée : `pnpm tsx src/db/scripts/purge-rate-limit-fingerprints.ts`.
    **s12b** y branche son déclencheur quotidien ; s26 pourra la reprendre dans `scheduled_job` sans
    changer l'opération.

## Design / UX

Le design system global est capté dans `docs/design-system.md` (`/ks-design-system`), l'écran de chaque
story dans `docs/designs/<id>.md`. Inventer un composant ou un token hors du système est interdit : on
compose avec l'existant, et un manque est un **« design system gap » à remonter**, jamais à combler
en freestyle.

Trois exigences pèsent plus lourd que les autres :

1. **Le back-office est le risque produit n°1.** L'ADR 001 l'a écrit en écartant WordPress : si le bureau
   ne s'approprie pas le BO, la promesse tombe, quel que soit le reste. La référence d'ergonomie visée est
   celle d'un éditeur de pages type WordPress. Le critère de recette est sans échappatoire — un
   membre du bureau, seul devant l'écran, crée et publie une page, une actualité et une analyse d'eau.
2. **Le public visé est âgé et peu à l'aise avec l'informatique**, et se connecte rarement, pour une
   raison précise. Cibles larges, contrastes francs, libellés explicites, aucun jargon, aucun parcours
   à plusieurs étapes là où une seule suffit.
3. **La saisie d'une analyse d'eau est fréquente** (au moins mensuelle) : elle demande une UI de saisie
   rapide, pas un formulaire lourd.

Le site public est une **vitrine référencée**, pas un intranet : alertes, actualités, analyses d'eau et
signalement de fuite sont consultables **sans compte** — c'est l'angle n°3 du PRD.
