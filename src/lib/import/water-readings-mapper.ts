import {
  WATER_READING_INDEX_COLUMN,
  WATER_READING_METER_COLUMN,
  WaterReadingCandidate,
  WaterReadingLine,
  WaterReadingMappingResult,
  WaterReadingRejectionConst,
  WaterReadingRejectionDTO,
} from '@/services/types/domain/water-reading-import-types'

import {CsvRecord, CsvTable, normalizeHeader} from './csv-reader'

/**
 * Mappage du tableur des releves de compteurs (s17, ADR 079). Fonctions
 * pures : aucune ecriture, aucune horloge, aucune lecture de la base.
 *
 * Grammaire figee par le plan : `N° compteur` requise, au moins une colonne
 * `Index jj/mm/aaaa` dont la date vient de l'en-tete, `Parcelle` et
 * `Index estimés (H)` facultatives, toute autre colonne ignoree. Une ligne
 * douteuse est mise de cote en entier, sans corriger le fichier.
 */

const METER_HEADER = normalizeHeader(WATER_READING_METER_COLUMN)
const PARCEL_HEADER = normalizeHeader('Parcelle')
const ESTIMATED_HEADER = normalizeHeader('Index estimés (H)')
const INDEX_HEADER = /^index (\d{2})\/(\d{2})\/(\d{4})$/
const FRENCH_DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/
const ESTIMATED_SEPARATOR = ','
const DIGITS = /^\d+$/
/** Plafond d'une colonne `integer` de Postgres. */
const MAX_INDEX = 2_147_483_647
const SPACES = /[\s  ]/g

type IndexColumn = {position: number; readOn: string}

type Columns = {
  meter: number
  parcel: number | undefined
  estimated: number | undefined
  indexes: IndexColumn[]
}

/** `jj/mm/aaaa` → `aaaa-mm-jj`, ou rien si la date n'existe pas (31/02). */
const isoDateOf = (day: string, month: string, year: string) => {
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  const valid =
    date.getUTCFullYear() === Number(year) &&
    date.getUTCMonth() === Number(month) - 1 &&
    date.getUTCDate() === Number(day)
  return valid ? `${year}-${month}-${day}` : undefined
}

const indexColumnsOf = (headers: string[]): IndexColumn[] =>
  headers.flatMap((header, position) => {
    const match = INDEX_HEADER.exec(header)
    const readOn = match ? isoDateOf(match[1], match[2], match[3]) : undefined
    return readOn ? [{position, readOn}] : []
  })

const positionOf = (headers: string[], header: string) => {
  const position = headers.indexOf(header)
  return position === -1 ? undefined : position
}

const columnsOf = (
  headers: string[]
): {ok: true; columns: Columns} | {ok: false; missingColumns: string[]} => {
  const meter = positionOf(headers, METER_HEADER)
  const indexes = indexColumnsOf(headers)
  const missingColumns = [
    ...(meter === undefined ? [WATER_READING_METER_COLUMN] : []),
    ...(indexes.length === 0 ? [WATER_READING_INDEX_COLUMN] : []),
  ]
  if (meter === undefined || missingColumns.length > 0) {
    return {ok: false, missingColumns}
  }
  return {
    ok: true,
    columns: {
      meter,
      parcel: positionOf(headers, PARCEL_HEADER),
      estimated: positionOf(headers, ESTIMATED_HEADER),
      indexes,
    },
  }
}

const cellAt = (record: CsvRecord, position: number | undefined): string =>
  position === undefined ? '' : (record.values[position] ?? '').trim()

/** Les dates marquees « H », `aaaa-mm-jj` ; une date illisible est ignoree. */
const estimatedDatesOf = (cell: string): Set<string> =>
  new Set(
    cell.split(ESTIMATED_SEPARATOR).flatMap((part) => {
      const match = FRENCH_DATE.exec(part.trim())
      const readOn = match ? isoDateOf(match[1], match[2], match[3]) : undefined
      return readOn ? [readOn] : []
    })
  )

/** Un index entier positif, espaces de milliers toleres ; sinon rien. */
const indexValueOf = (cell: string): number | undefined => {
  const digits = cell.replace(SPACES, '')
  if (!DIGITS.test(digits)) return undefined
  const value = Number(digits)
  return value <= MAX_INDEX ? value : undefined
}

type LineOutcome =
  | {ok: true; line: WaterReadingLine}
  | {ok: false; rejection: WaterReadingRejectionDTO}

type ReadingsOutcome =
  | {ok: true; readings: WaterReadingCandidate[]}
  | {
      ok: false
      detail: Omit<
        WaterReadingRejectionDTO,
        'line' | 'meterNumber' | 'parcelNumber'
      >
    }

const firstDecreaseOf = (readings: WaterReadingCandidate[]) => {
  for (let index = 1; index < readings.length; index++) {
    const previous = readings[index - 1]
    const current = readings[index]
    if (current.indexValue < previous.indexValue) {
      return {
        reason: WaterReadingRejectionConst.INDEX_DECREASE,
        readOn: current.readOn,
        value: current.indexValue,
        previousReadOn: previous.readOn,
        previousValue: previous.indexValue,
      }
    }
  }
  return undefined
}

const readingsOf = (record: CsvRecord, columns: Columns): ReadingsOutcome => {
  const estimated = estimatedDatesOf(cellAt(record, columns.estimated))
  const readings: WaterReadingCandidate[] = []
  for (const column of columns.indexes) {
    const cell = cellAt(record, column.position)
    if (!cell) continue
    const indexValue = indexValueOf(cell)
    if (indexValue === undefined) {
      return {
        ok: false,
        detail: {
          reason: WaterReadingRejectionConst.UNREADABLE_INDEX,
          readOn: column.readOn,
        },
      }
    }
    readings.push({
      readOn: column.readOn,
      indexValue,
      isEstimated: estimated.has(column.readOn),
    })
  }
  if (readings.length === 0) {
    return {ok: false, detail: {reason: WaterReadingRejectionConst.NO_INDEX}}
  }
  const sorted = readings.sort((a, b) => a.readOn.localeCompare(b.readOn))
  const decrease = firstDecreaseOf(sorted)
  return decrease ? {ok: false, detail: decrease} : {ok: true, readings: sorted}
}

/** Le compteur tel qu'il est compare et ecrit. */
const meterKeyOf = (meterNumber: string): string =>
  meterNumber.trim().toUpperCase()

const parseLine = (
  record: CsvRecord,
  columns: Columns,
  firstLineOfMeter: Map<string, number>
): LineOutcome => {
  if (!record.wellFormed) {
    return {
      ok: false,
      rejection: {
        line: record.line,
        meterNumber: '',
        parcelNumber: '',
        reason: WaterReadingRejectionConst.MALFORMED_LINE,
      },
    }
  }
  const meterNumber = meterKeyOf(cellAt(record, columns.meter))
  const parcelNumber = cellAt(record, columns.parcel)
  const reject = (
    detail: Omit<
      WaterReadingRejectionDTO,
      'line' | 'meterNumber' | 'parcelNumber'
    >
  ): LineOutcome => ({
    ok: false,
    rejection: {line: record.line, meterNumber, parcelNumber, ...detail},
  })

  if (!meterNumber) {
    return reject({reason: WaterReadingRejectionConst.MISSING_METER})
  }
  const firstLine = firstLineOfMeter.get(meterNumber)
  if (firstLine !== undefined) {
    return reject({
      reason: WaterReadingRejectionConst.DUPLICATE_METER,
      relatedLine: firstLine,
    })
  }
  firstLineOfMeter.set(meterNumber, record.line)

  const readings = readingsOf(record, columns)
  if (!readings.ok) return reject(readings.detail)
  return {
    ok: true,
    line: {
      line: record.line,
      meterNumber,
      parcelNumber,
      readings: readings.readings,
    },
  }
}

/** Les lignes importables et les lignes mises de cote du fichier. */
export const mapWaterReadings = (
  table: CsvTable
): WaterReadingMappingResult => {
  const found = columnsOf(table.headers)
  if (!found.ok) {
    return {
      ok: false,
      reason: 'missing_columns',
      missingColumns: found.missingColumns,
    }
  }

  const firstLineOfMeter = new Map<string, number>()
  const outcomes = table.records.map((record) =>
    parseLine(record, found.columns, firstLineOfMeter)
  )
  return {
    ok: true,
    plan: {
      linesRead: table.records.length,
      lines: outcomes.flatMap((outcome) => (outcome.ok ? [outcome.line] : [])),
      rejections: outcomes.flatMap((outcome) =>
        outcome.ok ? [] : [outcome.rejection]
      ),
    },
  }
}
