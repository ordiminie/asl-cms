import type {
  MyMeterHistoryDTO,
  MyWaterReadingDTO,
  MyWaterReadingYearDTO,
} from '../types/domain/member-space-types'

/**
 * Regles pures de « Ma consommation d'eau » (s18, ADR 079) : ni base, ni
 * horloge. Le service lit les releves **deja visibles** de chaque fiche ;
 * ces regles calculent la consommation et regroupent par compteur, puis par
 * annee.
 *
 * La consommation est la difference avec le releve precedent **visible** du
 * meme compteur : le premier releve visible n'a pas de chiffre (chez
 * l'acquereur, le calculer revelerait l'index du vendeur). Aucun calcul ne
 * traverse deux numeros de compteur, et un index en recul donne un marqueur,
 * jamais un chiffre negatif.
 */

/** Un releve visible d'une fiche, tel que la jointure datee le rend. */
export type MeterReadingRow = {
  parcelNumber: string
  meterNumber: string
  readOn: string
  indexValue: number
  isEstimated: boolean
}

/** Ce que le service lit d'une fiche accessible. */
export type MeterHistoryProfile = {
  name: string
  readings: readonly MeterReadingRow[]
  currentParcels: readonly {number: string; meterNumber: string | null}[]
  formerParcels: readonly {number: string; endsOn: string}[]
}

type MeterSection = {
  meterNumber: string | null
  parcelNumbers: string[]
  isCurrent: boolean
  readings: MeterReadingRow[]
}

const meterKeyOf = (meterNumber: string): string =>
  meterNumber.trim().toUpperCase()

const compareNumbers = (a: string, b: string): number =>
  a.localeCompare(b, 'fr', {numeric: true})

const withNumber = (numbers: readonly string[], number: string): string[] =>
  numbers.includes(number) ? [...numbers] : [...numbers, number]

/** Les sections d'une fiche : un compteur, ou une parcelle sans compteur. */
const sectionsOf = (profile: MeterHistoryProfile): MeterSection[] => {
  const byMeter = new Map<string, MeterSection>()
  const withoutMeter: MeterSection[] = []
  const sectionFor = (key: string): MeterSection =>
    byMeter.get(key) ?? {
      meterNumber: key,
      parcelNumbers: [],
      isCurrent: false,
      readings: [],
    }

  for (const parcel of profile.currentParcels) {
    if (parcel.meterNumber === null || parcel.meterNumber.trim() === '') {
      withoutMeter.push({
        meterNumber: null,
        parcelNumbers: [parcel.number],
        isCurrent: true,
        readings: [],
      })
      continue
    }
    const key = meterKeyOf(parcel.meterNumber)
    const section = sectionFor(key)
    byMeter.set(key, {
      ...section,
      isCurrent: true,
      parcelNumbers: withNumber(section.parcelNumbers, parcel.number),
    })
  }

  for (const row of profile.readings) {
    const key = meterKeyOf(row.meterNumber)
    const section = sectionFor(key)
    byMeter.set(key, {
      ...section,
      parcelNumbers: withNumber(section.parcelNumbers, row.parcelNumber),
      readings: [...section.readings, row],
    })
  }

  const read = new Set(profile.readings.map(({parcelNumber}) => parcelNumber))
  return [
    ...byMeter.values(),
    ...withoutMeter.filter(({parcelNumbers: [number]}) => !read.has(number)),
  ]
}

/** Le plus petit numero de parcelle d'une section, pour l'ordre. */
const firstNumberOf = (section: MeterSection): string =>
  section.parcelNumbers.toSorted(compareNumbers)[0] ?? ''

/**
 * L'ordre des sections d'une fiche : par parcelle, le compteur actuel avant
 * un compteur remplace, puis par numero de compteur.
 */
const compareSections = (a: MeterSection, b: MeterSection): number =>
  compareNumbers(firstNumberOf(a), firstNumberOf(b)) ||
  Number(b.isCurrent) - Number(a.isCurrent) ||
  (a.meterNumber ?? '').localeCompare(b.meterNumber ?? '')

/** Chaque releve avec sa consommation depuis le precedent, croissants. */
const withConsumption = (
  readings: readonly MeterReadingRow[]
): MyWaterReadingDTO[] =>
  readings
    .toSorted((a, b) => a.readOn.localeCompare(b.readOn))
    .map((row, index, sorted) => {
      const previous = index > 0 ? sorted[index - 1] : undefined
      const delta = previous ? row.indexValue - previous.indexValue : null
      const regression = delta !== null && delta < 0
      return {
        readOn: row.readOn,
        indexValue: row.indexValue,
        isEstimated: row.isEstimated,
        consumption: delta === null || regression ? null : delta,
        since: previous && !regression ? previous.readOn : null,
        regression,
      }
    })

/** Par annee du releve, decroissante ; releves decroissants dans l'annee. */
const byYear = (readings: MyWaterReadingDTO[]): MyWaterReadingYearDTO[] => {
  const years = new Map<number, MyWaterReadingDTO[]>()
  for (const reading of readings.toReversed()) {
    const year = Number(reading.readOn.slice(0, 4))
    years.set(year, [...(years.get(year) ?? []), reading])
  }
  return [...years.entries()]
    .sort(([a], [b]) => b - a)
    .map(([year, yearReadings]) => ({year, readings: yearReadings}))
}

/**
 * La date de vente d'une section dont aucune parcelle n'est plus a la fiche :
 * la plus recente fin de periode de ses parcelles vendues.
 */
const soldOnOf = (
  section: MeterSection,
  profile: MeterHistoryProfile
): string | null => {
  const current = new Set(profile.currentParcels.map(({number}) => number))
  if (section.parcelNumbers.some((number) => current.has(number))) return null
  const ends = profile.formerParcels
    .filter(({number}) => section.parcelNumbers.includes(number))
    .map(({endsOn}) => endsOn)
    .sort()
  return ends.at(-1) ?? null
}

/**
 * Les sections de « Ma consommation d'eau » : par fiche, dans l'ordre recu
 * (celui de « Mes terrains »), puis par compteur. Le nom de la fiche n'est
 * donne que s'il n'est pas celui du compte. Aucun total.
 */
export const buildMeterHistories = (
  profiles: readonly MeterHistoryProfile[],
  accountName: string
): MyMeterHistoryDTO[] =>
  profiles.flatMap((profile) =>
    sectionsOf(profile)
      .sort(compareSections)
      .map((section) => ({
        meterNumber: section.meterNumber,
        parcelNumbers: section.parcelNumbers.toSorted(compareNumbers),
        holderName: profile.name === accountName ? null : profile.name,
        soldOn: soldOnOf(section, profile),
        years: byYear(withConsumption(section.readings)),
      }))
  )
