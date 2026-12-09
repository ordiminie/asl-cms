import {Readable} from 'node:stream'

/**
 * Écrivain CSV de l'export (s38, ADR 084 §7), en miroir du lecteur de
 * l'ADR 047 : fonctions pures, sans dépendance. UTF-8 avec BOM, séparateur
 * point-virgule, fins de ligne CRLF, guillemets doublés. Réutilisé par s40.
 */

export const CSV_BOM = '﻿'
export const CSV_SEPARATOR = ';'
export const CSV_LINE_END = '\r\n'

const NEEDS_QUOTES = /[;"\r\n]/
const FORMULA_START = /^[=@\t\r]/
const SIGNED_START = /^[+-]/
/** Un nombre signé (`-12,5`) ou un numéro de téléphone (`+33 6 12 34 56 78`). */
const SIGNED_NUMBER_OR_PHONE = /^[+-]\d[\d\s.,()]*$/

/**
 * Une cellule texte qui commencerait une formule de tableur reçoit une
 * apostrophe en tête : un visiteur anonyme écrit dans `contact_message`.
 */
const neutralizeFormula = (text: string): string => {
  if (FORMULA_START.test(text)) return `'${text}`
  if (SIGNED_START.test(text) && !SIGNED_NUMBER_OR_PHONE.test(text)) {
    return `'${text}`
  }
  return text
}

/**
 * Un `Date` au format des horodatages lus en base (microsecondes) : un même
 * format dans `tables/` et `comptes/`.
 */
const isoUtcOf = (date: Date): string =>
  date.toISOString().replace(/Z$/, '000Z')

/**
 * La valeur d'une cellule, avant mise entre guillemets : vide pour une valeur
 * absente, ISO 8601 UTC pour une date, `true`/`false`, JSON compact pour un
 * objet ou un tableau.
 */
export const serializeCsvValue = (value: unknown): string => {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return isoUtcOf(value)
  if (typeof value === 'string') return neutralizeFormula(value)
  if (
    typeof value === 'number' ||
    typeof value === 'bigint' ||
    typeof value === 'boolean'
  ) {
    return String(value)
  }
  return JSON.stringify(value)
}

const quoteField = (field: string): string =>
  NEEDS_QUOTES.test(field) ? `"${field.replaceAll('"', '""')}"` : field

const lineOf = (fields: readonly string[]): string =>
  `${fields.map(quoteField).join(CSV_SEPARATOR)}${CSV_LINE_END}`

/** La ligne d'en-tête : les noms de colonnes, tels quels. */
export const csvHeaderLine = (columns: readonly string[]): string =>
  lineOf(columns)

/** Une ligne de données, une cellule par valeur. */
export const csvRowLine = (values: readonly unknown[]): string =>
  lineOf(values.map(serializeCsvValue))

async function* csvChunks(
  columns: readonly string[],
  rowBatches: AsyncIterable<readonly (readonly unknown[])[]>
): AsyncGenerator<string> {
  yield `${CSV_BOM}${csvHeaderLine(columns)}`
  for await (const rows of rowBatches) {
    if (rows.length === 0) continue
    yield rows.map(csvRowLine).join('')
  }
}

/**
 * Un fichier CSV entier en flux : BOM et en-tête, puis chaque page de lignes,
 * tirée à la demande. Une table vide donne son seul en-tête.
 */
export const createCsvStream = (
  columns: readonly string[],
  rowBatches: AsyncIterable<readonly (readonly unknown[])[]>
): Readable => Readable.from(csvChunks(columns, rowBatches))
