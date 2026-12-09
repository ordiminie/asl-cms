/**
 * Lecteurs des sources du schema (s38, extraits de `rls-inventory.test.ts`).
 *
 * Fonctions **pures** sur le texte des modeles, des migrations et du
 * classement de `docs/architecture.md` : la garde d'inventaire RLS les
 * utilise, et s39 comparera `stillForcedTablesIn` au plan de l'export sans
 * base. Ce module vit **hors de `src/db/models/`** : drizzle-kit charge chaque
 * fichier de ce dossier comme un modele.
 */

const sorted = (names: string[]): string[] => [...new Set(names)].sort()

/**
 * Les tables declarees par `pgTable` dans une source de modele.
 *
 * Le motif accepte chiffres et majuscules : borne aux minuscules, il aurait
 * ignore en silence une table `analyse_eau_2024` — ni exigee au classement, ni
 * comptee. C'est exactement ainsi que `rate_limit_event` avait derive.
 */
export const tableNamesIn = (source: string): string[] =>
  sorted(
    [...source.matchAll(/pgTable\(\s*'([A-Za-z0-9_]+)'/g)].map(
      (match) => match[1]
    )
  )

/** Les tables passees en RLS forcee par une migration. */
export const forcedTablesIn = (sql: string): string[] =>
  sorted(
    [
      ...sql.matchAll(
        /ALTER TABLE "([A-Za-z0-9_]+)" FORCE ROW LEVEL SECURITY/g
      ),
    ].map((match) => match[1])
  )

/** Les tables retirees par une migration (`DROP TABLE`). */
export const droppedTablesIn = (sql: string): string[] =>
  sorted(
    [...sql.matchAll(/DROP TABLE "([A-Za-z0-9_]+)"/g)].map((match) => match[1])
  )

/**
 * Les tables forcees que les migrations n'ont pas retirees depuis : une
 * table supprimee (`member_unsubscribe`, s54) quitte le classement, sa
 * policy avec elle.
 */
export const stillForcedTablesIn = (sqls: string[]): string[] => {
  const dropped = new Set(sqls.flatMap((sql) => droppedTablesIn(sql)))
  return sorted(
    sqls
      .flatMap((sql) => forcedTablesIn(sql))
      .filter((table) => !dropped.has(table))
  )
}

/** Les tables nommees en premiere colonne d'un tableau du classement. */
export const listedTablesIn = (block: string): string[] =>
  sorted(
    block
      .split('\n')
      .filter((line) => line.trimStart().startsWith('|'))
      .flatMap((line) => {
        const firstCell = line.trimStart().slice(1).split('|')[0] ?? ''
        return [...firstCell.matchAll(/`([A-Za-z0-9_]+)`/g)].map(
          (match) => match[1]
        )
      })
  )

/**
 * Decoupe une section entre deux titres. Une borne introuvable **echoue**,
 * en nommant le titre attendu : une section renommee doit casser le test,
 * jamais le reduire silencieusement a une tranche vide ou a tout le document.
 */
export const sliceSection = (
  text: string,
  startHeading: string,
  endHeading: string
): string => {
  const start = text.indexOf(startHeading)
  if (start === -1) {
    throw new Error(
      `Titre introuvable dans docs/architecture.md : ${startHeading}`
    )
  }

  const end = text.indexOf(endHeading, start)
  if (end === -1) {
    throw new Error(
      `Titre introuvable dans docs/architecture.md : ${endHeading}`
    )
  }

  return text.slice(start, end)
}
