import {describe, expect, it} from 'vitest'

import {readCsv} from './csv-reader'
import {mapWaterReadings} from './water-readings-mapper'

/**
 * Tables fictives a la forme du tableur de reference (hors git) : memes
 * colonnes, valeurs inventees. Aucun nom ni numero reel.
 */
const HEADERS = [
  'Rue',
  'Parcelle',
  'Propriétaire',
  'Occupant',
  'Type compteur',
  'N° compteur',
  'Index 10/01/2024',
  'Index 10/07/2024',
  'Index 31/01/2025',
  'Index estimés (H)',
  'Consommation',
  'Observation',
]

type Row = {
  parcel?: string
  meter?: string
  indexes?: [string, string, string]
  estimated?: string
}

const lineOf = ({
  parcel = 'ZZ 001',
  meter = '99XX000001',
  indexes = ['10', '20', '30'],
  estimated = '',
}: Row): string =>
  [
    'Allée Fictive',
    parcel,
    'Personne Fictive',
    '',
    'GPA',
    meter,
    ...indexes,
    estimated,
    '10',
    '',
  ].join(';')

const tableOf = (rows: Row[], headers: string[] = HEADERS) => {
  const text = [headers.join(';'), ...rows.map(lineOf)].join('\n')
  const read = readCsv(new TextEncoder().encode(text))
  if (!read.ok) throw new Error(read.reason)
  return read.table
}

const planOf = (rows: Row[]) => {
  const result = mapWaterReadings(tableOf(rows))
  if (!result.ok) throw new Error('fichier refusé')
  return result.plan
}

describe('mapWaterReadings — colonnes', () => {
  it('refuse un fichier sans colonne « N° compteur »', () => {
    const headers = HEADERS.map((title) =>
      title === 'N° compteur' ? 'Compteur' : title
    )

    expect(mapWaterReadings(tableOf([{}], headers))).toEqual({
      ok: false,
      reason: 'missing_columns',
      missingColumns: ['N° compteur'],
    })
  })

  it('refuse un fichier sans aucune colonne « Index jj/mm/aaaa »', () => {
    const headers = [
      'Parcelle',
      'N° compteur',
      'Index estimés (H)',
      'Index 31/02/2025',
    ]
    const text = `${headers.join(';')}\nZZ 001;99XX000001;;12`
    const read = readCsv(new TextEncoder().encode(text))
    if (!read.ok) throw new Error(read.reason)

    expect(mapWaterReadings(read.table)).toEqual({
      ok: false,
      reason: 'missing_columns',
      missingColumns: ['Index jj/mm/aaaa'],
    })
  })

  it('n’exige pas la parcelle ni la marque « H », et ignore les autres colonnes', () => {
    const text = 'N° compteur;Index 10/01/2024;Divers\n99xx000001 ;  42 ;x'
    const read = readCsv(new TextEncoder().encode(text))
    if (!read.ok) throw new Error(read.reason)

    expect(mapWaterReadings(read.table)).toEqual({
      ok: true,
      plan: {
        linesRead: 1,
        lines: [
          {
            line: 2,
            meterNumber: '99XX000001',
            parcelNumber: '',
            readings: [
              {readOn: '2024-01-10', indexValue: 42, isEstimated: false},
            ],
          },
        ],
        rejections: [],
      },
    })
  })
})

describe('mapWaterReadings — lignes', () => {
  it('lit un relevé daté par colonne « Index », la date venant de l’en-tête', () => {
    const plan = planOf([
      {
        parcel: ' ZZ 007 ',
        meter: '99XX000007',
        indexes: ['100', '', '130'],
        estimated: '31/01/2025',
      },
    ])

    expect(plan).toEqual({
      linesRead: 1,
      lines: [
        {
          line: 2,
          meterNumber: '99XX000007',
          parcelNumber: 'ZZ 007',
          readings: [
            {readOn: '2024-01-10', indexValue: 100, isEstimated: false},
            {readOn: '2025-01-31', indexValue: 130, isEstimated: true},
          ],
        },
      ],
      rejections: [],
    })
  })

  it('marque estimés les index dont la date figure, séparée par « , », dans la colonne « H »', () => {
    const plan = planOf([{estimated: '10/01/2024, 10/07/2024'}])

    expect(
      plan.lines[0].readings.map((reading) => reading.isEstimated)
    ).toEqual([true, true, false])
  })

  it('met de côté une ligne sans compteur', () => {
    const plan = planOf([{meter: '  ', parcel: 'ZZ 002'}])

    expect(plan.lines).toEqual([])
    expect(plan.rejections).toEqual([
      {
        line: 2,
        meterNumber: '',
        parcelNumber: 'ZZ 002',
        reason: 'missing_meter',
      },
    ])
  })

  it('met de côté un index illisible en nommant sa colonne', () => {
    const plan = planOf([{indexes: ['10', '2O', '30']}])

    expect(plan.rejections).toEqual([
      {
        line: 2,
        meterNumber: '99XX000001',
        parcelNumber: 'ZZ 001',
        reason: 'unreadable_index',
        readOn: '2024-07-10',
      },
    ])
  })

  it('refuse un index décimal ou négatif', () => {
    const plan = planOf([
      {meter: 'M1', indexes: ['10,5', '', '']},
      {meter: 'M2', indexes: ['-3', '', '']},
    ])

    expect(plan.rejections.map((rejection) => rejection.reason)).toEqual([
      'unreadable_index',
      'unreadable_index',
    ])
  })

  it('met de côté une ligne sans aucun index', () => {
    const plan = planOf([{indexes: ['', '', '']}])

    expect(plan.rejections).toEqual([
      {
        line: 2,
        meterNumber: '99XX000001',
        parcelNumber: 'ZZ 001',
        reason: 'no_index',
      },
    ])
  })

  it('met de côté un index qui recule dans la ligne, valeurs citées', () => {
    const plan = planOf([{indexes: ['10', '40', '35']}])

    expect(plan.rejections).toEqual([
      {
        line: 2,
        meterNumber: '99XX000001',
        parcelNumber: 'ZZ 001',
        reason: 'index_decrease',
        readOn: '2025-01-31',
        value: 35,
        previousReadOn: '2024-07-10',
        previousValue: 40,
      },
    ])
  })

  it('accepte un index égal au précédent', () => {
    expect(planOf([{indexes: ['10', '10', '10']}]).rejections).toEqual([])
  })

  it('met de côté les lignes suivantes d’un compteur en double, avec renvoi à la première', () => {
    const plan = planOf([
      {meter: '99XX000001', parcel: 'ZZ 001'},
      {meter: '99xx000001 ', parcel: 'ZZ 009'},
    ])

    expect(plan.lines.map((line) => line.line)).toEqual([2])
    expect(plan.rejections).toEqual([
      {
        line: 3,
        meterNumber: '99XX000001',
        parcelNumber: 'ZZ 009',
        reason: 'duplicate_meter',
        relatedLine: 2,
      },
    ])
  })

  it('met de côté une ligne mal formée', () => {
    const text = `${HEADERS.join(';')}\nAllée;ZZ 001;x`
    const read = readCsv(new TextEncoder().encode(text))
    if (!read.ok) throw new Error(read.reason)
    const result = mapWaterReadings(read.table)

    expect(result.ok && result.plan.rejections).toEqual([
      {line: 2, meterNumber: '', parcelNumber: '', reason: 'malformed_line'},
    ])
  })

  it('compte toutes les lignes lues, importables ou non', () => {
    const plan = planOf([{meter: 'M1'}, {meter: ''}, {meter: 'M3'}])

    expect(plan.linesRead).toBe(3)
    expect(plan.lines).toHaveLength(2)
    expect(plan.rejections).toHaveLength(1)
  })
})
