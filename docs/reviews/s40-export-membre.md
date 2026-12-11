# Revue — s40-export-membre (copie des données d'un membre)

Tour 2. Branche `feature/s40-export-membre`, jugée contre `main`
(`git diff main...feature/s40-export-membre`) : `21e24d09` (story) et `3135b9b2` (correctif, relu comme
du code neuf, puis tout le diff à nouveau).

## Tour 1 en bref

Le tour 1 (Max severity: major, Ship allowed: yes) avait relevé deux majeurs : **M1**, la copie
complète du bureau contournait le droit sur le fil s24 (le `requires` de la matrice n'était pas
appliqué à l'exécution) ; **M2**, l'UUID d'une fiche non couverte passait par des lignes partagées
(`campaign_recipient.member_profile_id`, `member_role_event.member_profile_id`). S'y ajoutaient les
mineurs m1 à m5. L'utilisatrice a arbitré « corriger avant de livrer » : tâches 13 à 16 du plan.

## Verdict

Les deux majeurs sont corrigés ; le correctif ne casse rien. Aucun critique, aucun nouveau majeur. Cinq
nouveaux mineurs (documentation, couverture de test) ; m3 et m5 restent ouverts, m4 en partie.

## Tests exécutés par le reviewer (copie en disque local, `node_modules` en lien symbolique)

- `pnpm exec vitest --run` sur les 33 fichiers de test du diff + `src/db/`, `src/services/`,
  `src/lib/data-export` : **Test Files 255 passed (255), Tests 4975 passed | 1 skipped (4976)**,
  148 s, aucun timeout (14 tests de plus qu'au tour 1).
- `NODE_OPTIONS=--max-old-space-size=6144 pnpm exec tsc --noEmit` : exit 0.
- `pnpm lint` : exit 0 ; 2 avertissements sur des fichiers non suivis (`.remember/`, `.scratch/`).
- `pnpm check:rules` : règles et documentation alignées.
- Mutations (sur la copie, restaurées) : retirer `MEMBER_NOTE_MANAGE` de
  `MEMBER_DATA_COPY_REQUIRED_ACTIONS` → 3 tests rouges (carte, refus demande/panneau/remise, 404) ;
  remplacer `redactForeignProfileReferences` par la ligne brute → 2 tests rouges.
- e2e et `pnpm build` non lancés (CI).

## Statut des constats du tour 1

| Constat                                                         | Statut      | Vérification                                                                                                                                                               |
| --------------------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1 — droit sur le fil s24 contournable                          | **Corrigé** | Trois droits exigés sur chaque chemin (voir ci-dessous)                                                                                                                    |
| M2 — UUID d'une autre fiche via ligne partagée                  | **Corrigé** | Exclusion + mise à blanc (voir ci-dessous)                                                                                                                                 |
| m1 — relance d'une copie dont la fiche est supprimée            | **Corrigé** | `retryRequesterOf` lève `MemberDataCopySubjectDeletedError` ; l'action traduit en `errors.subjectDeleted` (clé présente) ; plus d'`eq(uuid, '')` ; testé service et action |
| m2 — lignes de la fiche du titulaire concernant un proche       | **Corrigé** | Consigné dans les Consequences de l'ADR 088                                                                                                                                |
| m3 — date future refusée seulement côté client en e2e           | Ouvert      | Mineur, accepté                                                                                                                                                            |
| m4 — fixture e2e sans multi-parcelles, groupe, compteur partagé | En partie   | Adresse partagée et trace de rôle ajoutées ; le reste manque toujours                                                                                                      |
| m5 — `emptyMemberCopyKeys` utilisée par les seuls tests         | Ouvert      | `member-data-copy-scope-rules.ts:54`                                                                                                                                       |

### M1 — chemins vérifiés

`MEMBER_DATA_COPY_REQUIRED_ACTIONS` (`member-data-copy-types.ts:736-740`) = `member.data.copy`,
`member.profile.manage`, `member.note.manage`, appliquée par `mayProduceMemberDataCopy` /
`canProduceMemberDataCopy`.

| Chemin                                                                  | Contrôle                   | Test du retrait d'un droit |
| ----------------------------------------------------------------------- | -------------------------- | -------------------------- |
| Demande (`requestMemberDataCopyService`, :732)                          | `requireProduceRight`      | Oui                        |
| Panneau (`getMemberDataCopyPanelService`, :767)                         | idem                       | Oui                        |
| Remise (`recordMemberDataCopyDeliveryService`, :905)                    | idem                       | Oui                        |
| Relance (`retryMemberDataCopyService`, :859 → `requireCopyRight`, :826) | idem                       | **Non** (n3)               |
| Téléchargement (`mayOpen`, :934-941)                                    | `mayProduceMemberDataCopy` | Oui (404)                  |
| Carte (`canProduceMemberDataCopyDal`, `member-data-copy-dal.ts:46`)     | `.every` sur la liste      | Oui                        |

Aucun chemin ne contourne le contrôle. Le côté membre n'est pas touché : une copie en ligne ne s'ouvre
que par `requesterUserId === userId`, sans droit du bureau.

### M2 — aucune référence à une fiche non couverte

- `campaign_recipient.member_profile_id` exclue (`MEMBER_COPY_EXCLUDED_COLUMNS`, avec motif, listée au
  README).
- `member_role_event.member_profile_id` vidée hors de l'ensemble couvert
  (`MEMBER_COPY_FOREIGN_PROFILE_COLUMNS`, `redactForeignProfileReferences`), après
  `assertRowInMemberScope` et juste avant l'écriture (`member-data-copy-build-service.ts:233-240`),
  pour les copies en ligne et du bureau.
- Parcours de toutes les tables du registre : plus aucune colonne ne peut porter l'identifiant d'une
  fiche non couverte ; les colonnes d'auteur (comptes du bureau) suivent le patron de `member_note`
  (ADR 088, décision 8).

### Ajouts e2e

Valeurs d'énumération valides (`to_role='member'`, `reason='assignment'`), contraintes NOT NULL / FK /
unicité satisfaites, insertions par `asMaintenance` (outil e2e existant), nettoyage complet. Les
assertions échoueraient sur une fuite : (a) `expectNothingOfOthers` interdit `fixture.other` dans toute
l'archive ; (b) `not.toContain(fixture.one)` et cellule `member_profile_id` vide vérifiée.
Cosmétique : `recipient_count` de la campagne de fixture vaut 2 pour 3 destinataires.

## Nouveaux constats

### CRITICAL

Aucun.

### MAJOR

Aucun.

### MINOR

- **n1** — `docs/decisions/088-…:57-59` (décision 6) ne cite que `parcel.meter_number` : ni
  l'exclusion de `campaign_recipient.member_profile_id`, ni le registre
  `MEMBER_COPY_FOREIGN_PROFILE_COLUMNS`. Compléter la décision (l'ADR voyage encore avec la branche).
- **n2** — `docs/decisions/089-…:52-53` (décision 8) et `docs/architecture.md:517` décrivent encore la
  règle d'avant M1 (« `member.data.copy` » seul). Écrire les trois droits.
- **n3** — `retryMemberDataCopyService` (`member-data-copy-service.ts:859`) : aucun test de relance
  avec un droit retiré ; un refactor revenant au seul `member.data.copy` resterait vert. Ajouter la
  relance au `describe.each` du refus.
- **n4** — `MEMBER_DATA_COPY_REQUIRED_ACTIONS` recopie à la main le `requires` de
  `ACTION_MATRIX[MEMBER_DATA_COPY]` : dériver la liste ou ajouter un test d'égalité. Hors s40, déjà
  présent : les autres `requires` de la matrice ne sont pas appliqués non plus — sujet d'une story à
  part.
- **n5** — La mise à blanc de `member_role_event.member_profile_id` n'est pas dite dans le README de
  l'archive (une cellule vide y signifie « valeur absente ») : ajouter une note.

Rappel : m3 ouvert, m4 en partie, m5 ouvert. Les mineurs restent consignés ici pour le tour final des
mineurs.

## Plan

Tâches 13 à 16 présentes, cochées, exécutées comme écrites ; rien hors plan (le nouvel export
`mayProduceMemberDataCopy` est nécessaire à `mayOpen`).

Max severity: minor
Ship allowed: yes
