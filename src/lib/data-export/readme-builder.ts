import {CSV_BOM, CSV_LINE_END} from './csv-writer'

/**
 * Le `README.txt` de l'archive d'export (s38, ADR 084 §8) : conventions,
 * chaque fichier et chaque colonne, exclusions avec leurs motifs, fichiers
 * introuvables, dates de début et de fin. Fonction pure : les textes viennent
 * de `messages/fr.json` (`DataExport.readme`) par le traducteur reçu.
 * Réutilisé par s40 : textes d'un autre namespace, notes facultatives.
 */

export type ReadmeTranslator = (
  key: string,
  values?: Record<string, string | number>
) => string

export type ReadmeColumn = {name: string; type: string; notNull: boolean}

export type ReadmeFileEntry = {
  path: string
  description: string
  columns?: readonly ReadmeColumn[]
}

export type ReadmeInput = {
  t: ReadmeTranslator
  associationName: string
  startedAt: Date
  finishedAt: Date
  files: readonly ReadmeFileEntry[]
  excludedTables: readonly {table: string; reason: string}[]
  excludedColumns: readonly {table: string; column: string; reason: string}[]
  undeclaredSensitiveColumns: readonly {table: string; column: string}[]
  missingFiles: readonly string[]
  /** Copie de membre (s40) : notes rendues après l'introduction. */
  introNotes?: readonly string[]
  /**
   * Copie de membre (s40) : notes des fichiers d'origine, à la place de la
   * note sur les modèles de documents de l'export d'association.
   */
  originalFilesNotes?: readonly string[]
}

const listOrNone = (t: ReadmeTranslator, items: readonly string[]): string[] =>
  items.length === 0 ? [t('none')] : items.map((item) => `- ${item}`)

const columnLines = (
  t: ReadmeTranslator,
  columns: readonly ReadmeColumn[]
): string[] => [
  `  ${t('columnsTitle')}`,
  ...columns.map(
    (column) =>
      `  - ${t('columnLine', {
        name: column.name,
        type: column.type,
        requirement: column.notNull ? t('required') : t('optional'),
      })}`
  ),
]

const fileLines = (
  t: ReadmeTranslator,
  files: readonly ReadmeFileEntry[]
): string[] =>
  files.flatMap((file) => [
    file.path,
    `  ${file.description}`,
    ...(file.columns ? columnLines(t, file.columns) : []),
    '',
  ])

const section = (title: string, lines: readonly string[]): string[] => [
  title,
  '='.repeat(title.length),
  ...lines,
  '',
]

/** Le texte du README, BOM en tête, lignes en CRLF. */
export const buildReadme = (input: ReadmeInput): string => {
  const {t} = input
  const excludedColumns = [
    ...input.excludedColumns.map(
      (entry) => `${entry.table}.${entry.column} : ${entry.reason}`
    ),
    ...input.undeclaredSensitiveColumns.map(
      (entry) =>
        `${entry.table}.${entry.column} : ${t('undeclaredColumnReason')}`
    ),
  ]
  const lines = [
    ...section(t('title', {name: input.associationName}), [
      t('intro'),
      ...(input.introNotes ?? []),
      '',
      t('notAtomic', {
        startedAt: input.startedAt.toISOString(),
        finishedAt: input.finishedAt.toISOString(),
      }),
    ]),
    ...section(t('conventionsTitle'), [
      t('conventions'),
      t('valuesConventions'),
    ]),
    ...section(t('filesTitle'), fileLines(t, input.files)),
    ...section(t('originalFilesTitle'), [
      t('originalFiles'),
      ...(input.originalFilesNotes ?? [t('documentTemplatesNoFile')]),
    ]),
    ...section(t('missingFilesTitle'), [
      ...(input.missingFiles.length === 0
        ? [t('noMissingFiles')]
        : input.missingFiles.map((file) => `- ${file}`)),
    ]),
    ...section(
      t('excludedTablesTitle'),
      listOrNone(
        t,
        input.excludedTables.map((entry) => `${entry.table} : ${entry.reason}`)
      )
    ),
    ...section(t('excludedColumnsTitle'), listOrNone(t, excludedColumns)),
  ]
  return `${CSV_BOM}${lines.map((line) => line.replaceAll(/\r?\n/g, ' ')).join(CSV_LINE_END)}`
}
