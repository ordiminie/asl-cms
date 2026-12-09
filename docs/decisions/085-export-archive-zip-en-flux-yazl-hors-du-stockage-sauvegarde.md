# ADR 085 — Export : archive ZIP écrite en flux par `yazl`, sous un répertoire dédié hors du stockage sauvegardé, servie en flux

- Status: accepted
- Date: 2026-12-09
- Scope: story s38-export-donnees

## Context

L'archive de s38 contient les CSV de toutes les tables, un JSON, un README et les **fichiers
d'origine** (documents nominatifs de 400 propriétaires, documents partagés, images, logo, favicon).
Elle peut peser plusieurs centaines de Mo, voire quelques Go, sur un VPS de 4 Go de mémoire et
2 vCPU. Le dépôt n'a **aucune** bibliothèque ZIP directe (`fflate@0.8.3` n'est que transitive, via
`pdfkit`) ni aucun écrivain CSV, et toutes les routes de téléchargement existantes bufferisent le
fichier (`arrayBuffer()`).

Contraintes d'exploitation (recherche s38, pièges 6 à 8) : les services systemd ont `PrivateTmp=true`
(un fichier écrit dans `/tmp` par le planificateur est invisible de Next) et ne peuvent écrire que
sous `/srv/asl-cms/shared` ; tout `LOCAL_STORAGE_ROOT` part dans `files.tar.gz` à chaque sauvegarde ;
toute colonne `…_key` doit être déclarée à l'inventaire des clés de fichier (ADR 045) et un fichier
déclaré doit exister après restauration.

## Decision

1. **Bibliothèque : `yazl`** (dépendance de production, ajoutée par `pnpm add`), enveloppée dans un
   adaptateur fonctionnel `src/lib/data-export/zip-archive-writer.ts` (règle du dépôt : une API à
   classe passe derrière des fonctions). Écriture en flux, contre-pression native (`outputStream`
   Node), **ZIP64 automatique** au-delà de 4 Gio ou de 65 535 entrées, choix par entrée entre
   compression et stockage. Les PDF et images (déjà compressés) sont **stockés** (`compress: false`),
   CSV, JSON et README sont compressés : moins de CPU sur 2 vCPU. Une entrée à la fois ; chaque source
   est un flux tiré à la demande (pages de lignes, `createReadStream` d'un fichier), jamais un tampon
   complet.
2. **`fflate` en dépendance de développement seulement** (déjà au lockfile, même version 0.8.3) : les
   tests unitaires et l'e2e relisent l'archive par `unzipSync`. Aucun code de production ne l'importe.
3. **Lieu : nouvelle variable serveur `DATA_EXPORT_ROOT`** (`@/env`, obligatoire comme
   `LOCAL_STORAGE_ROOT`), en production `/srv/asl-cms/shared/exports` : dans `shared/` (écrivable par
   les deux services, visible des deux malgré `PrivateTmp`), **hors** de `LOCAL_STORAGE_ROOT` et de
   `BACKUP_DIR` (une archive purgée n'a rien à faire dans les sauvegardes). Chemin **déduit**, jamais
   stocké : `{DATA_EXPORT_ROOT}/{organizationId}/{generationId}.zip`, les deux segments validés comme
   UUID et confinés sous la racine. Aucune colonne `…_key` : l'inventaire de l'ADR 045 et le test de
   restauration ne sont pas concernés.
4. **Écriture atomique** : l'archive s'écrit dans `{generationId}.zip.part`, puis est renommée ; un
   échec efface la partie. Une reprise après arrêt du processus recommence la partie de zéro.
5. **Lecture des fichiers d'origine en flux** : nouvelle fonction exportée de
   `src/lib/files/storage/local-storage.ts` qui ouvre un `ReadStream` après la même garde que
   `resolveInsideRoot` (clé vide, octet nul, chemin absolu, `..`, sortie de racine). Le contrat
   `StorageOperations` n'est pas élargi : l'adaptateur `s3` n'est pas en service (ADR 004).
6. **Téléchargement en flux** : `GET /api/data-export/[id]` (identifiant de génération), patron de
   `api/member-documents/[id]` — tenant par le domaine, session + action contrôlées par le service,
   401 sans session, 404 pour tout le reste (non UUID, autre génération, autre association, pas prête,
   expirée), `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `Content-Type:
application/zip`, `Content-Length`, nom `export-donnees-AAAA-MM-JJ.zip` sans donnée nominative ;
   corps `Readable.toWeb(createReadStream(…))`, jamais bufferisé.

## Considered options

- `fflate` en production — rejeté : pas de ZIP64 (plafond de 4 Gio et 65 535 entrées, à portée d'une
  association qui dépose des scans), et une API à rappel synchrone sans contre-pression à câbler à la
  main. Gardé pour relire en test.
- `archiver` — rejeté : une dizaine de paquets transitifs (`zip-stream`, `archiver-utils`,
  `readable-stream`, `lazystream`…) pour le même service que `yazl` et son unique dépendance.
- `zip` du système via `spawn` — rejeté : binaire absent du VPS par défaut, rien de testable en
  unitaire, et l'écriture des CSV devrait passer par des fichiers intermédiaires.
- ZIP écrit à la main — rejeté : en-têtes locaux, CRC32, ZIP64 et descripteurs de données : une
  réinvention où l'erreur passe inaperçue jusqu'à ce qu'un tableur refuse l'archive.
- Archive sous `LOCAL_STORAGE_ROOT/{org}/exports/` — rejeté : gonfle chaque sauvegarde et impose une
  colonne de clé à l'inventaire de l'ADR 045, dont le test de restauration exigerait un fichier purgé.
- Archive dans `/tmp` — rejeté : `PrivateTmp=true` la rend invisible d'un service à l'autre.
- Lien de téléchargement signé envoyé par email — rejeté : un secret de plus, sans session (précédent
  s42a) ; l'email pointe vers l'écran.

## Consequences

- Nouvelle dépendance de production `yazl` (et ses types en développement si le paquet ne les
  embarque pas ; à vérifier à l'installation), nouvelle dépendance de développement `fflate`.
- Nouvelle variable `DATA_EXPORT_ROOT` : `.env.test`, `env.example`, `.github/workflows/ci.yml`,
  `ops/env.production.example` (+ son test) ; un `.env` local existant doit l'ajouter. Le répertoire
  est créé au déploiement (`docs/exploitation/README.md`).
- Les archives ne sont **pas** sauvegardées : une restauration les perd, ce qui est voulu (elles se
  régénèrent). La ligne `data_export` restaurée pointerait vers une archive absente : la route rend
  404 et l'écran propose un nouvel export.
- s40 réutilise l'adaptateur et le répertoire (sous-dossier distinct à décider dans s40).
