import {describe, expect, it} from 'vitest'

import {
  WaterReadingImportContext,
  WaterReadingLine,
  WaterReadingPlan,
} from '../types/domain/water-reading-import-types'
import {
  buildWaterReadingReport,
  decideWaterReadingLines,
  sameParcels,
} from './water-reading-import-rules'

/** Donnees fictives : aucune parcelle, aucun compteur ni nom reels. */
const PARCEL_47 = {id: 'parcel-47', number: '47', meterNumber: '99XX000047'}
const PARCEL_12 = {id: 'parcel-12', number: 'ZZ 12', meterNumber: '99XX000012'}

const SALE_PERIODS = [
  {
    id: 'period-seller',
    parcelId: PARCEL_47.id,
    memberProfileId: 'seller',
    memberName: 'Vendeur Fictif',
    startsOn: '1998-02-03',
    endsOn: '2025-06-15',
  },
  {
    id: 'period-buyer',
    parcelId: PARCEL_47.id,
    memberProfileId: 'buyer',
    memberName: 'Acquéreur Fictif',
    startsOn: '2025-06-15',
    endsOn: null,
  },
]

const reading = (readOn: string, indexValue: number, isEstimated = false) => ({
  readOn,
  indexValue,
  isEstimated,
})

const lineOf = (
  overrides: Partial<WaterReadingLine> = {}
): WaterReadingLine => ({
  line: 2,
  meterNumber: PARCEL_47.meterNumber,
  parcelNumber: '47',
  readings: [reading('2025-01-31', 100), reading('2025-08-08', 120)],
  ...overrides,
})

const contextOf = (
  overrides: Partial<WaterReadingImportContext> = {}
): WaterReadingImportContext => ({
  parcels: [PARCEL_47, PARCEL_12],
  storedReadings: [],
  periods: SALE_PERIODS,
  ...overrides,
})

describe('decideWaterReadingLines — parcelle vendue en cours d’année (critère 4)', () => {
  it('rattache le relevé d’avant la vente au vendeur, celui du jour de la vente et après à l’acquéreur', () => {
    const decision = decideWaterReadingLines(
      [
        lineOf({
          readings: [
            reading('2025-06-14', 100),
            reading('2025-06-15', 110),
            reading('2025-08-08', 120),
          ],
        }),
      ],
      contextOf()
    )

    expect(decision.accepted[0].owners).toEqual([
      {
        readOn: '2025-06-14',
        owner: {memberProfileId: 'seller', memberName: 'Vendeur Fictif'},
      },
      {
        readOn: '2025-06-15',
        owner: {memberProfileId: 'buyer', memberName: 'Acquéreur Fictif'},
      },
      {
        readOn: '2025-08-08',
        owner: {memberProfileId: 'buyer', memberName: 'Acquéreur Fictif'},
      },
    ])
  })

  it('signale un relevé sans propriétaire à sa date, sans le refuser', () => {
    const decision = decideWaterReadingLines(
      [lineOf({readings: [reading('1990-01-10', 5)]})],
      contextOf()
    )

    expect(decision.rejections).toEqual([])
    expect(decision.accepted[0].owners).toEqual([{readOn: '1990-01-10'}])
  })
})

describe('decideWaterReadingLines — rejets', () => {
  it('met de côté un compteur inconnu du site', () => {
    const decision = decideWaterReadingLines(
      [lineOf({meterNumber: '99XX000001', parcelNumber: 'ZZ 1'})],
      contextOf()
    )

    expect(decision.accepted).toEqual([])
    expect(decision.rejections).toEqual([
      {
        line: 2,
        meterNumber: '99XX000001',
        parcelNumber: 'ZZ 1',
        reason: 'unknown_meter',
      },
    ])
  })

  it('compare le compteur du site sans casse ni espaces', () => {
    const decision = decideWaterReadingLines(
      [lineOf()],
      contextOf({parcels: [{...PARCEL_47, meterNumber: ' 99xx000047 '}]})
    )

    expect(decision.accepted).toHaveLength(1)
  })

  it('met de côté un compteur porté par plusieurs parcelles du site', () => {
    const decision = decideWaterReadingLines(
      [lineOf()],
      contextOf({
        parcels: [
          PARCEL_47,
          {id: 'parcel-48', number: '48', meterNumber: PARCEL_47.meterNumber},
        ],
      })
    )

    expect(decision.rejections.map((rejection) => rejection.reason)).toEqual([
      'shared_meter',
    ])
  })

  it('met de côté un index différent d’un relevé déjà enregistré, valeurs citées', () => {
    const decision = decideWaterReadingLines(
      [lineOf()],
      contextOf({
        storedReadings: [
          {
            meterNumber: PARCEL_47.meterNumber,
            readOn: '2025-08-08',
            indexValue: 118,
          },
        ],
      })
    )

    expect(decision.rejections).toEqual([
      {
        line: 2,
        meterNumber: PARCEL_47.meterNumber,
        parcelNumber: '47',
        reason: 'conflicting_reading',
        readOn: '2025-08-08',
        value: 120,
        storedValue: 118,
      },
    ])
  })

  it('met de côté un index qui recule par rapport à la base', () => {
    const decision = decideWaterReadingLines(
      [lineOf({readings: [reading('2026-02-03', 90)]})],
      contextOf({
        storedReadings: [
          {
            meterNumber: PARCEL_47.meterNumber,
            readOn: '2025-08-08',
            indexValue: 120,
          },
        ],
      })
    )

    expect(decision.rejections).toEqual([
      {
        line: 2,
        meterNumber: PARCEL_47.meterNumber,
        parcelNumber: '47',
        reason: 'index_decrease',
        readOn: '2026-02-03',
        value: 90,
        previousReadOn: '2025-08-08',
        previousValue: 120,
      },
    ])
  })

  it('juge le recul sur la fusion triée par date, un relevé ancien du fichier compris', () => {
    const decision = decideWaterReadingLines(
      [lineOf({readings: [reading('2024-01-10', 150)]})],
      contextOf({
        storedReadings: [
          {
            meterNumber: PARCEL_47.meterNumber,
            readOn: '2025-01-31',
            indexValue: 100,
          },
        ],
      })
    )

    expect(decision.rejections[0]).toMatchObject({
      reason: 'index_decrease',
      readOn: '2025-01-31',
      value: 100,
      previousReadOn: '2024-01-10',
      previousValue: 150,
    })
  })
})

describe('decideWaterReadingLines — remarques et partage', () => {
  it('écrit ce qui manque et reconnaît ce qui est déjà enregistré', () => {
    const decision = decideWaterReadingLines(
      [lineOf()],
      contextOf({
        storedReadings: [
          {
            meterNumber: PARCEL_47.meterNumber,
            readOn: '2025-01-31',
            indexValue: 100,
          },
        ],
      })
    )

    expect(decision.accepted[0]).toMatchObject({
      parcelId: PARCEL_47.id,
      toWrite: [reading('2025-08-08', 120)],
      alreadyPresent: [reading('2025-01-31', 100)],
    })
  })

  it('signale une parcelle du fichier différente de celle du compteur', () => {
    const decision = decideWaterReadingLines(
      [lineOf({parcelNumber: '48'})],
      contextOf()
    )

    expect(decision.rejections).toEqual([])
    expect(decision.accepted[0]).toMatchObject({
      fileParcelNumber: '48',
      parcelNumber: '47',
      parcelMismatch: true,
    })
  })

  it('ne signale rien quand le fichier n’écrit pas de parcelle', () => {
    const decision = decideWaterReadingLines(
      [lineOf({parcelNumber: ''})],
      contextOf()
    )

    expect(decision.accepted[0].parcelMismatch).toBe(false)
  })
})

describe('sameParcels — zéros en tête et parcelles jumelées', () => {
  it.each([
    ['ZZ 012', 'ZZ 12'],
    ['zz  12', 'ZZ 12'],
    ['ZZ 123-124', 'ZZ 124-123'],
    ['ZZ 123-ZZ 124', 'ZZ 123-124'],
    ['ZX 001/002', 'ZX 1-2'],
  ])('%s vaut %s', (file, site) => {
    expect(sameParcels(file, site)).toBe(true)
  })

  it.each([
    ['ZZ 023', 'ZZ 023-024'],
    ['ZZ 124', 'ZZ 125-124'],
    ['ZZ 123', 'ZZ 132'],
    ['ZZ 12', 'ZY 12'],
  ])('%s ne vaut pas %s', (file, site) => {
    expect(sameParcels(file, site)).toBe(false)
  })
})

describe('buildWaterReadingReport', () => {
  const planOf = (lines: WaterReadingLine[]): WaterReadingPlan => ({
    linesRead: lines.length + 1,
    lines,
    rejections: [
      {line: 9, meterNumber: '', parcelNumber: '', reason: 'missing_meter'},
    ],
  })

  it('fait le bilan d’un premier import', () => {
    const lines = [
      lineOf({
        readings: [
          reading('2025-01-31', 100, true),
          reading('2025-08-08', 120),
        ],
      }),
      lineOf({
        line: 3,
        meterNumber: PARCEL_12.meterNumber,
        parcelNumber: 'ZZ 012',
        readings: [reading('2024-07-10', 7)],
      }),
    ]
    const plan = planOf(lines)
    const decision = decideWaterReadingLines(lines, contextOf())
    const report = buildWaterReadingReport(plan, decision, [
      {line: 2, status: 'written', recorded: 2},
      {line: 3, status: 'written', recorded: 1},
    ])

    expect(report).toEqual({
      linesRead: 3,
      linesImported: 2,
      linesRejected: 1,
      membersConcerned: 2,
      readingsRecorded: 3,
      readingsAlreadyPresent: 0,
      metersRecorded: 2,
      period: {from: '2024-07-10', to: '2025-08-08'},
      estimatedReadings: 1,
      rejections: plan.rejections,
      parcelMismatches: [],
      unownedReadings: [
        {
          line: 3,
          meterNumber: PARCEL_12.meterNumber,
          parcelNumber: 'ZZ 12',
          dates: ['2024-07-10'],
        },
      ],
    })
  })

  it('la deuxième passe du même fichier ne produit que du « déjà présent » (critère 5)', () => {
    const lines = [lineOf()]
    const decision = decideWaterReadingLines(
      lines,
      contextOf({
        storedReadings: [
          {
            meterNumber: PARCEL_47.meterNumber,
            readOn: '2025-01-31',
            indexValue: 100,
          },
          {
            meterNumber: PARCEL_47.meterNumber,
            readOn: '2025-08-08',
            indexValue: 120,
          },
        ],
      })
    )
    const report = buildWaterReadingReport(planOf(lines), decision, [
      {line: 2, status: 'written', recorded: 0},
    ])

    expect(decision.accepted[0].toWrite).toEqual([])
    expect(report).toMatchObject({
      linesImported: 1,
      readingsRecorded: 0,
      readingsAlreadyPresent: 2,
      metersRecorded: 0,
      membersConcerned: 2,
    })
  })

  it('compte en « déjà présent » un relevé que l’écriture n’a pas posé (conflit absorbé)', () => {
    const lines = [lineOf()]
    const decision = decideWaterReadingLines(lines, contextOf())
    const report = buildWaterReadingReport(planOf(lines), decision, [
      {line: 2, status: 'written', recorded: 1},
    ])

    expect(report.readingsRecorded).toBe(1)
    expect(report.readingsAlreadyPresent).toBe(1)
  })

  it('met de côté une ligne dont l’écriture a échoué, sans toucher aux autres', () => {
    const lines = [
      lineOf(),
      lineOf({
        line: 3,
        meterNumber: PARCEL_12.meterNumber,
        parcelNumber: 'ZZ 12',
        readings: [reading('2025-01-31', 7)],
      }),
    ]
    const decision = decideWaterReadingLines(lines, contextOf())
    const report = buildWaterReadingReport(planOf(lines), decision, [
      {line: 2, status: 'failed'},
      {line: 3, status: 'written', recorded: 1},
    ])

    expect(report).toMatchObject({
      linesImported: 1,
      linesRejected: 2,
      readingsRecorded: 1,
      period: {from: '2025-01-31', to: '2025-01-31'},
    })
    expect(report.rejections.map((rejection) => rejection.line)).toEqual([2, 9])
    expect(report.rejections[0]).toEqual({
      line: 2,
      meterNumber: PARCEL_47.meterNumber,
      parcelNumber: '47',
      reason: 'write_failed',
    })
  })

  it('nomme la fiche propriétaire au dernier relevé d’une parcelle différente', () => {
    const lines = [lineOf({parcelNumber: '48'})]
    const decision = decideWaterReadingLines(lines, contextOf())
    const report = buildWaterReadingReport(planOf(lines), decision, [
      {line: 2, status: 'written', recorded: 2},
    ])

    expect(report.parcelMismatches).toEqual([
      {
        line: 2,
        meterNumber: PARCEL_47.meterNumber,
        fileParcelNumber: '48',
        siteParcelNumber: '47',
        memberProfileId: 'buyer',
        memberName: 'Acquéreur Fictif',
      },
    ])
  })

  it('n’a pas de période quand aucune ligne n’est importée', () => {
    const report = buildWaterReadingReport(
      planOf([]),
      {accepted: [], rejections: []},
      []
    )

    expect(report.period).toBeNull()
    expect(report.membersConcerned).toBe(0)
  })
})
