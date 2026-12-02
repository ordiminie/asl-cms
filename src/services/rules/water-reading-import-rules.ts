import {
  AcceptedWaterReadingLine,
  StoredWaterReading,
  WaterReadingCandidate,
  WaterReadingDecision,
  WaterReadingImportContext,
  WaterReadingImportReportDTO,
  WaterReadingLine,
  WaterReadingLineOutcome,
  WaterReadingOwner,
  WaterReadingOwnershipPeriod,
  WaterReadingParcel,
  WaterReadingPlan,
  WaterReadingRejectionConst,
  WaterReadingRejectionDTO,
} from '../types/domain/water-reading-import-types'
import {ownerAt} from './parcel-ownership-rules'

/**
 * Regles pures de l'import des releves d'eau (s17, ADR 079) : ni base, ni
 * horloge. Le service lit le contexte en une fois, ces regles decident ligne
 * par ligne, puis font le bilan des ecritures.
 *
 * Le rattachement passe par le **numero de compteur** (arbitrage du 02/12) ;
 * le proprietaire de chaque releve se lit a sa date (`ownerAt`), periode
 * demi-ouverte : le jour de la vente appartient a l'acquereur.
 */

const meterKeyOf = (meterNumber: string): string =>
  meterNumber.trim().toUpperCase()

const SECTION_AND_NUMBER = /^([A-Z]+)\s*(\d.*)$/
const PARCEL_SEPARATOR = /[-/]/
const LEADING_ZEROS = /^0+(?=\d)/

const withoutLeadingZeros = (number: string): string =>
  number.replace(LEADING_ZEROS, '')

/**
 * Les parcelles d'une ecriture, zeros en tete retires et jumelees
 * developpees : « ZZ 012-013 », « ZZ 12-ZZ 13 » et « ZZ 12/13 » valent
 * ZZ 12 et ZZ 13.
 */
const expandParcels = (text: string): Set<string> => {
  let section: string | null = null
  const parcels = new Set<string>()
  for (const raw of text.toUpperCase().split(PARCEL_SEPARATOR)) {
    const part = raw.trim().replaceAll(/\s+/g, ' ')
    if (part === '') continue
    const match = SECTION_AND_NUMBER.exec(part)
    if (match) {
      section = match[1]
      parcels.add(`${match[1]} ${withoutLeadingZeros(match[2])}`)
    } else if (section && /^\d/.test(part)) {
      parcels.add(`${section} ${withoutLeadingZeros(part)}`)
    } else {
      parcels.add(withoutLeadingZeros(part))
    }
  }
  return parcels
}

/** Deux ecritures designent-elles les memes parcelles ? */
export const sameParcels = (file: string, site: string): boolean => {
  const inFile = expandParcels(file)
  const onSite = expandParcels(site)
  return (
    inFile.size === onSite.size &&
    [...inFile].every((parcel) => onSite.has(parcel))
  )
}

const groupBy = <T>(items: readonly T[], keyOf: (item: T) => string) => {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const key = keyOf(item)
    groups.set(key, [...(groups.get(key) ?? []), item])
  }
  return groups
}

type Rejected = Omit<
  WaterReadingRejectionDTO,
  'line' | 'meterNumber' | 'parcelNumber'
>

const conflictOf = (
  readings: readonly WaterReadingCandidate[],
  stored: ReadonlyMap<string, number>
): Rejected | undefined => {
  for (const reading of readings) {
    const storedValue = stored.get(reading.readOn)
    if (storedValue !== undefined && storedValue !== reading.indexValue) {
      return {
        reason: WaterReadingRejectionConst.CONFLICTING_READING,
        readOn: reading.readOn,
        value: reading.indexValue,
        storedValue,
      }
    }
  }
  return undefined
}

/** Le premier recul de la fusion fichier + base, triee par date. */
const decreaseOf = (
  readings: readonly WaterReadingCandidate[],
  stored: readonly StoredWaterReading[]
): Rejected | undefined => {
  const merged = new Map<string, number>(
    stored.map((reading) => [reading.readOn, reading.indexValue])
  )
  for (const reading of readings) merged.set(reading.readOn, reading.indexValue)
  const ordered = [...merged.entries()].sort(([a], [b]) => a.localeCompare(b))
  for (let index = 1; index < ordered.length; index++) {
    const [previousReadOn, previousValue] = ordered[index - 1]
    const [readOn, value] = ordered[index]
    if (value < previousValue) {
      return {
        reason: WaterReadingRejectionConst.INDEX_DECREASE,
        readOn,
        value,
        previousReadOn,
        previousValue,
      }
    }
  }
  return undefined
}

const ownersOf = (
  readings: readonly WaterReadingCandidate[],
  periods: readonly WaterReadingOwnershipPeriod[]
): WaterReadingOwner[] =>
  readings.map((reading) => {
    const memberProfileId = ownerAt([...periods], reading.readOn)
    const period = periods.find(
      (candidate) => candidate.memberProfileId === memberProfileId
    )
    return period
      ? {
          readOn: reading.readOn,
          owner: {
            memberProfileId: period.memberProfileId,
            memberName: period.memberName,
          },
        }
      : {readOn: reading.readOn}
  })

type Indexed = {
  parcelsByMeter: Map<string, WaterReadingParcel[]>
  storedByMeter: Map<string, StoredWaterReading[]>
  periodsByParcel: Map<string, WaterReadingOwnershipPeriod[]>
}

const decideLine = (
  line: WaterReadingLine,
  indexed: Indexed
): {accepted: AcceptedWaterReadingLine} | {rejected: Rejected} => {
  const parcels = indexed.parcelsByMeter.get(meterKeyOf(line.meterNumber)) ?? []
  if (parcels.length === 0) {
    return {rejected: {reason: WaterReadingRejectionConst.UNKNOWN_METER}}
  }
  if (parcels.length > 1) {
    return {rejected: {reason: WaterReadingRejectionConst.SHARED_METER}}
  }
  const [parcel] = parcels
  const stored = indexed.storedByMeter.get(meterKeyOf(line.meterNumber)) ?? []
  const storedByDate = new Map(
    stored.map((reading) => [reading.readOn, reading.indexValue])
  )
  const refusal =
    conflictOf(line.readings, storedByDate) ?? decreaseOf(line.readings, stored)
  if (refusal) return {rejected: refusal}

  return {
    accepted: {
      line: line.line,
      meterNumber: line.meterNumber,
      fileParcelNumber: line.parcelNumber,
      parcelId: parcel.id,
      parcelNumber: parcel.number,
      parcelMismatch:
        line.parcelNumber !== '' &&
        !sameParcels(line.parcelNumber, parcel.number),
      toWrite: line.readings.filter(
        (reading) => !storedByDate.has(reading.readOn)
      ),
      alreadyPresent: line.readings.filter((reading) =>
        storedByDate.has(reading.readOn)
      ),
      owners: ownersOf(
        line.readings,
        indexed.periodsByParcel.get(parcel.id) ?? []
      ),
    },
  }
}

/** Retient ou met de cote chaque ligne du fichier, au vu de la base. */
export const decideWaterReadingLines = (
  lines: readonly WaterReadingLine[],
  context: WaterReadingImportContext
): WaterReadingDecision => {
  const indexed: Indexed = {
    parcelsByMeter: groupBy(context.parcels, (parcel) =>
      meterKeyOf(parcel.meterNumber)
    ),
    storedByMeter: groupBy(context.storedReadings, (reading) =>
      meterKeyOf(reading.meterNumber)
    ),
    periodsByParcel: groupBy(context.periods, (period) => period.parcelId),
  }
  const accepted: AcceptedWaterReadingLine[] = []
  const rejections: WaterReadingRejectionDTO[] = []
  for (const line of lines) {
    const decided = decideLine(line, indexed)
    if ('accepted' in decided) {
      accepted.push(decided.accepted)
    } else {
      rejections.push({
        line: line.line,
        meterNumber: line.meterNumber,
        parcelNumber: line.parcelNumber,
        ...decided.rejected,
      })
    }
  }
  return {accepted, rejections}
}

const readingsOf = (
  line: AcceptedWaterReadingLine
): WaterReadingCandidate[] => [...line.toWrite, ...line.alreadyPresent]

const periodOf = (lines: readonly AcceptedWaterReadingLine[]) => {
  const dates = lines
    .flatMap((line) => readingsOf(line).map((reading) => reading.readOn))
    .sort()
  return dates.length === 0
    ? null
    : {from: dates[0], to: dates[dates.length - 1]}
}

const lastOwnerOf = (line: AcceptedWaterReadingLine) =>
  line.owners[line.owners.length - 1]?.owner

/**
 * Le rapport ephemere : bilan, lignes mises de cote (une ecriture echouee
 * comprise), parcelles differentes, releves sans proprietaire a leur date.
 */
export const buildWaterReadingReport = (
  plan: WaterReadingPlan,
  decision: WaterReadingDecision,
  outcomes: readonly WaterReadingLineOutcome[]
): WaterReadingImportReportDTO => {
  const outcomeOf = new Map(outcomes.map((outcome) => [outcome.line, outcome]))
  const written = decision.accepted.flatMap((line) => {
    const outcome = outcomeOf.get(line.line)
    return outcome?.status === 'written'
      ? [{line, recorded: outcome.recorded}]
      : []
  })
  const failed: WaterReadingRejectionDTO[] = decision.accepted
    .filter((line) => outcomeOf.get(line.line)?.status !== 'written')
    .map((line) => ({
      line: line.line,
      meterNumber: line.meterNumber,
      parcelNumber: line.fileParcelNumber,
      reason: WaterReadingRejectionConst.WRITE_FAILED,
    }))
  const rejections = [
    ...plan.rejections,
    ...decision.rejections,
    ...failed,
  ].sort((a, b) => a.line - b.line)
  const imported = written.map(({line}) => line)
  const readingsRecorded = written.reduce(
    (sum, {recorded}) => sum + recorded,
    0
  )
  const readingsTotal = imported.reduce(
    (sum, line) => sum + readingsOf(line).length,
    0
  )

  return {
    linesRead: plan.linesRead,
    linesImported: imported.length,
    linesRejected: rejections.length,
    membersConcerned: new Set(
      imported.flatMap((line) =>
        line.owners.flatMap(({owner}) => (owner ? [owner.memberProfileId] : []))
      )
    ).size,
    readingsRecorded,
    readingsAlreadyPresent: readingsTotal - readingsRecorded,
    metersRecorded: written.filter(({recorded}) => recorded > 0).length,
    period: periodOf(imported),
    estimatedReadings: imported.reduce(
      (sum, line) =>
        sum + readingsOf(line).filter((reading) => reading.isEstimated).length,
      0
    ),
    rejections,
    parcelMismatches: imported
      .filter((line) => line.parcelMismatch)
      .map((line) => {
        const owner = lastOwnerOf(line)
        return {
          line: line.line,
          meterNumber: line.meterNumber,
          fileParcelNumber: line.fileParcelNumber,
          siteParcelNumber: line.parcelNumber,
          ...(owner ?? {}),
        }
      }),
    unownedReadings: imported.flatMap((line) => {
      const dates = line.owners
        .filter(({owner}) => !owner)
        .map(({readOn}) => readOn)
      return dates.length === 0
        ? []
        : [
            {
              line: line.line,
              meterNumber: line.meterNumber,
              parcelNumber: line.parcelNumber,
              dates,
            },
          ]
    }),
  }
}
