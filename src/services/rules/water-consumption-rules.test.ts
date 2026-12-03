import {describe, expect, it} from 'vitest'

import {
  buildMeterHistories,
  type MeterHistoryProfile,
  type MeterReadingRow,
} from './water-consumption-rules'

const ACCOUNT = 'Jeanne Fictive'

const reading = (
  readOn: string,
  indexValue: number,
  overrides: Partial<MeterReadingRow> = {}
): MeterReadingRow => ({
  parcelNumber: '9',
  meterNumber: '00TS000009',
  readOn,
  indexValue,
  isEstimated: false,
  ...overrides,
})

const profile = (
  overrides: Partial<MeterHistoryProfile> = {}
): MeterHistoryProfile => ({
  name: ACCOUNT,
  readings: [],
  currentParcels: [],
  formerParcels: [],
  ...overrides,
})

describe('buildMeterHistories — vente en cours d’année (critère 4)', () => {
  it('le vendeur garde ses relevés d’avant la vente, datés de sa vente ; le premier relevé de l’acquéreur n’a pas de consommation', () => {
    const seller = buildMeterHistories(
      [
        profile({
          readings: [reading('2019-01-10', 135), reading('2019-07-10', 156)],
          formerParcels: [{number: '9', endsOn: '2019-10-01'}],
        }),
      ],
      ACCOUNT
    )
    expect(seller).toEqual([
      {
        meterNumber: '00TS000009',
        parcelNumbers: ['9'],
        holderName: null,
        soldOn: '2019-10-01',
        years: [
          {
            year: 2019,
            readings: [
              {
                readOn: '2019-07-10',
                indexValue: 156,
                isEstimated: false,
                consumption: 21,
                since: '2019-01-10',
                regression: false,
              },
              {
                readOn: '2019-01-10',
                indexValue: 135,
                isEstimated: false,
                consumption: null,
                since: null,
                regression: false,
              },
            ],
          },
        ],
      },
    ])

    const buyer = buildMeterHistories(
      [
        profile({
          readings: [reading('2020-01-10', 172), reading('2020-07-10', 190)],
          currentParcels: [{number: '9', meterNumber: '00TS000009'}],
        }),
      ],
      ACCOUNT
    )
    const [buyerMeter] = buyer
    expect(buyerMeter.soldOn).toBeNull()
    expect(buyerMeter.years).toEqual([
      {
        year: 2020,
        readings: [
          expect.objectContaining({
            readOn: '2020-07-10',
            consumption: 18,
            since: '2020-01-10',
          }),
          expect.objectContaining({
            readOn: '2020-01-10',
            indexValue: 172,
            consumption: null,
            since: null,
          }),
        ],
      },
    ])
  })
})

describe('buildMeterHistories — consommation entre relevés visibles', () => {
  it('deux relevés consécutifs : la différence et la date du précédent', () => {
    const [meter] = buildMeterHistories(
      [
        profile({
          readings: [reading('2025-08-08', 380), reading('2026-02-03', 483)],
          currentParcels: [{number: '9', meterNumber: '00TS000009'}],
        }),
      ],
      ACCOUNT
    )
    expect(meter.years[0].readings[0]).toEqual({
      readOn: '2026-02-03',
      indexValue: 483,
      isEstimated: false,
      consumption: 103,
      since: '2025-08-08',
      regression: false,
    })
  })

  it('années décroissantes, relevés décroissants dans l’année, quel que soit l’ordre reçu', () => {
    const [meter] = buildMeterHistories(
      [
        profile({
          readings: [
            reading('2025-08-08', 380),
            reading('2024-01-10', 209),
            reading('2026-02-03', 483),
            reading('2025-01-31', 318),
          ],
          currentParcels: [{number: '9', meterNumber: '00TS000009'}],
        }),
      ],
      ACCOUNT
    )
    expect(
      meter.years.map(({year, readings}) => [
        year,
        readings.map(({readOn}) => readOn),
      ])
    ).toEqual([
      [2026, ['2026-02-03']],
      [2025, ['2025-08-08', '2025-01-31']],
      [2024, ['2024-01-10']],
    ])
    expect(meter.years[1].readings[1]).toEqual(
      expect.objectContaining({consumption: 109, since: '2024-01-10'})
    )
  })

  it('un index en recul donne un marqueur, jamais un chiffre négatif', () => {
    const [meter] = buildMeterHistories(
      [
        profile({
          readings: [reading('2025-01-31', 318), reading('2025-08-08', 300)],
          currentParcels: [{number: '9', meterNumber: '00TS000009'}],
        }),
      ],
      ACCOUNT
    )
    expect(meter.years[0].readings[0]).toEqual(
      expect.objectContaining({
        readOn: '2025-08-08',
        consumption: null,
        regression: true,
      })
    )
  })

  it('un index estimé reste marqué', () => {
    const [meter] = buildMeterHistories(
      [
        profile({
          readings: [
            reading('2025-01-31', 318, {isEstimated: true}),
            reading('2025-08-08', 380),
          ],
          currentParcels: [{number: '9', meterNumber: '00TS000009'}],
        }),
      ],
      ACCOUNT
    )
    expect(
      meter.years[0].readings.map(({readOn, isEstimated}) => [
        readOn,
        isEstimated,
      ])
    ).toEqual([
      ['2025-08-08', false],
      ['2025-01-31', true],
    ])
  })
})

describe('buildMeterHistories — un terrain est un compteur (critère 2)', () => {
  it('deux parcelles sur un compteur : une seule section, deux numéros', () => {
    const meters = buildMeterHistories(
      [
        profile({
          readings: [
            reading('2025-01-31', 318, {parcelNumber: '12'}),
            reading('2025-08-08', 380, {parcelNumber: '12'}),
          ],
          currentParcels: [
            {number: '13', meterNumber: '00TS000009'},
            {number: '12', meterNumber: '00ts000009 '},
          ],
        }),
      ],
      ACCOUNT
    )
    expect(meters).toHaveLength(1)
    expect(meters[0].parcelNumbers).toEqual(['12', '13'])
    expect(meters[0].years[0].readings).toHaveLength(2)
  })

  it('un compteur remplacé forme une autre série, sans calcul croisé', () => {
    const meters = buildMeterHistories(
      [
        profile({
          readings: [
            reading('2024-07-10', 243, {meterNumber: '00TS000001'}),
            reading('2025-01-31', 12, {meterNumber: '00TS000002'}),
            reading('2025-08-08', 40, {meterNumber: '00TS000002'}),
          ],
          currentParcels: [{number: '9', meterNumber: '00TS000002'}],
        }),
      ],
      ACCOUNT
    )
    expect(meters.map(({meterNumber}) => meterNumber)).toEqual([
      '00TS000002',
      '00TS000001',
    ])
    const [current, replaced] = meters
    expect(current.years[0].readings.at(-1)).toEqual(
      expect.objectContaining({
        readOn: '2025-01-31',
        consumption: null,
        regression: false,
      })
    )
    expect(replaced.years[0].readings[0]).toEqual(
      expect.objectContaining({consumption: null, since: null})
    )
  })

  it('une parcelle actuelle sans compteur : une section sans compteur ni relevé', () => {
    const meters = buildMeterHistories(
      [profile({currentParcels: [{number: '31', meterNumber: null}]})],
      ACCOUNT
    )
    expect(meters).toEqual([
      {
        meterNumber: null,
        parcelNumbers: ['31'],
        holderName: null,
        soldOn: null,
        years: [],
      },
    ])
  })

  it('un compteur actuel sans relevé : une section vide', () => {
    const meters = buildMeterHistories(
      [profile({currentParcels: [{number: '40', meterNumber: '00TS000040'}]})],
      ACCOUNT
    )
    expect(meters).toEqual([
      {
        meterNumber: '00TS000040',
        parcelNumbers: ['40'],
        holderName: null,
        soldOn: null,
        years: [],
      },
    ])
  })

  it('une parcelle vendue porte sa date de vente ; une parcelle gardée n’en porte pas', () => {
    const meters = buildMeterHistories(
      [
        profile({
          readings: [
            reading('2019-07-10', 156),
            reading('2019-07-10', 70, {
              parcelNumber: '21',
              meterNumber: '00TS000021',
            }),
          ],
          currentParcels: [{number: '21', meterNumber: '00TS000021'}],
          formerParcels: [{number: '9', endsOn: '2019-10-01'}],
        }),
      ],
      ACCOUNT
    )
    expect(
      meters.map(({parcelNumbers, soldOn}) => [parcelNumbers, soldOn])
    ).toEqual([
      [['9'], '2019-10-01'],
      [['21'], null],
    ])
  })

  it('une section par fiche, dans l’ordre reçu, nommée quand la fiche n’est pas le compte', () => {
    const meters = buildMeterHistories(
      [
        profile({
          currentParcels: [{number: '27', meterNumber: '00TS000027'}],
        }),
        profile({
          name: 'SCI Fictive',
          currentParcels: [{number: '3', meterNumber: '00TS000003'}],
        }),
      ],
      ACCOUNT
    )
    expect(
      meters.map(({parcelNumbers, holderName}) => [parcelNumbers, holderName])
    ).toEqual([
      [['27'], null],
      [['3'], 'SCI Fictive'],
    ])
  })
})

describe('buildMeterHistories — parcelle sans compteur enregistré mais relevée', () => {
  it('ses relevés suffisent : pas de section « sans compteur » en plus', () => {
    const meters = buildMeterHistories(
      [
        profile({
          readings: [reading('2020-01-10', 172), reading('2020-07-10', 190)],
          currentParcels: [{number: '9', meterNumber: null}],
        }),
      ],
      ACCOUNT
    )
    expect(
      meters.map(({meterNumber, parcelNumbers}) => [meterNumber, parcelNumbers])
    ).toEqual([['00TS000009', ['9']]])
  })
})
