import {describe, expect, it} from 'vitest'

import {act, render, screen, within} from '@/__tests__/customRender'
import type {
  MyMeterHistoryDTO,
  MyWaterConsumptionDTO,
  MyWaterReadingDTO,
} from '@/services/types/domain/member-space-types'

import {
  MyWaterConsumptionCard,
  MyWaterConsumptionCardLoading,
} from './my-water-consumption-card'

const reading = (
  overrides: Partial<MyWaterReadingDTO> = {}
): MyWaterReadingDTO => ({
  readOn: '2026-02-03',
  indexValue: 1483,
  isEstimated: false,
  consumption: 103,
  since: '2025-08-08',
  regression: false,
  ...overrides,
})

const meter = (
  overrides: Partial<MyMeterHistoryDTO> = {}
): MyMeterHistoryDTO => ({
  meterNumber: '00TS000012',
  parcelNumbers: ['12'],
  holderName: null,
  soldOn: null,
  years: [],
  ...overrides,
})

const ready = (
  meters: MyMeterHistoryDTO[],
  hasAnyReading = true
): MyWaterConsumptionDTO => ({
  status: 'ready',
  landCount: meters.length,
  hasAnyReading,
  meters,
})

const ONE: MyWaterConsumptionDTO = ready([
  meter({
    years: [
      {year: 2026, readings: [reading()]},
      {
        year: 2025,
        readings: [
          reading({
            readOn: '2025-08-08',
            indexValue: 1380,
            consumption: 62,
            since: '2025-01-31',
          }),
          reading({
            readOn: '2025-01-31',
            indexValue: 1318,
            isEstimated: true,
            consumption: null,
            since: null,
          }),
        ],
      },
    ],
  }),
])

const renderCard = async (consumption: MyWaterConsumptionDTO) => {
  await act(async () => {
    render(<MyWaterConsumptionCard consumption={consumption} />)
  })
}

const card = () =>
  screen.getByRole('region', {name: 'Ma consommation d’eau'}) as HTMLElement
const tables = () => within(card()).getAllByRole('table')
const bodyRows = (table: HTMLElement) =>
  within(table).getAllByRole('row').slice(1) as HTMLTableRowElement[]
const cellTexts = (row: HTMLTableRowElement) =>
  [...row.cells].map((cell) => cell.textContent)

describe('MyWaterConsumptionCard — un terrain (1a, critère 1)', () => {
  it('un tableau par année, décroissante, colonnes du design', async () => {
    await renderCard(ONE)

    expect(
      within(card())
        .getAllByRole('heading', {level: 4})
        .map((heading) => heading.textContent)
    ).toEqual(['2026', '2025'])
    expect(
      within(tables()[0])
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent)
    ).toEqual(['Relevé le', 'Index', 'Consommation de la période', 'Mention'])
    expect(tables()).toHaveLength(2)
  })

  it('date jj/mm/aaaa, index en m³ formaté, consommation et date du relevé précédent', async () => {
    await renderCard(ONE)

    const [row] = bodyRows(tables()[0])
    const [readOn, index, consumption] = cellTexts(row)
    expect(readOn).toBe('03/02/2026')
    expect(index?.replace(/\s/g, ' ')).toBe('1 483 m³')
    expect(consumption).toContain('103 m³')
    expect(consumption).toContain('depuis le 08/08/2025')
  })

  it('premier relevé visible : la mention, sans chiffre ; index estimé : le badge', async () => {
    await renderCard(ONE)

    const [, first] = bodyRows(tables()[1])
    const [, , consumption, mention] = cellTexts(first)
    expect(consumption).toBe('Premier relevé de ce compteur ici')
    expect(mention).toBe('Estimé par le releveur')
    expect(within(first).getByText('Estimé par le releveur')).toHaveClass(
      'bg-secondary'
    )
  })

  it('titre du terrain : parcelle et compteur ; phrase d’introduction au singulier', async () => {
    await renderCard(ONE)

    const [title] = within(card()).getAllByRole('heading', {level: 3})
    expect(title.textContent).toBe('Parcelle 12 · Compteur 00TS000012')
    expect(
      within(card()).getByText(/Vos relevés par année/)
    ).toBeInTheDocument()
  })

  it('sous 640 px : une carte par relevé, la date en titre puis le badge', async () => {
    await renderCard(ONE)

    const cards = within(card()).getAllByTestId('my-water-reading-card')
    expect(cards).toHaveLength(3)
    expect(cards[2].firstElementChild?.textContent).toBe('31/01/2025')
    expect(within(cards[2]).getByText('Estimé par le releveur')).toBeVisible()
  })

  it('un index en recul : un tiret et le renvoi au bureau, jamais un chiffre négatif', async () => {
    await renderCard(
      ready([
        meter({
          years: [
            {
              year: 2025,
              readings: [
                reading({
                  readOn: '2025-08-08',
                  indexValue: 300,
                  consumption: null,
                  since: null,
                  regression: true,
                }),
              ],
            },
          ],
        }),
      ])
    )

    const [, , consumption] = cellTexts(bodyRows(tables()[0])[0])
    expect(consumption).toContain('—')
    expect(consumption).toContain('Index en recul, voir le bureau')
    expect(card().textContent).not.toMatch(/-\d/)
  })
})

describe('MyWaterConsumptionCard — plusieurs terrains (1b, critère 2)', () => {
  const THREE = ready([
    meter({
      meterNumber: '00TS000027',
      parcelNumbers: ['27'],
      years: [{year: 2026, readings: [reading({consumption: 4})]}],
    }),
    meter({
      meterNumber: '00TS000040',
      parcelNumbers: ['40', '41'],
    }),
    meter({
      meterNumber: null,
      parcelNumbers: ['31'],
      holderName: 'SCI Fictive',
    }),
  ])

  it('une section par terrain, dans l’ordre reçu, phrase au pluriel', async () => {
    await renderCard(THREE)

    const titles = within(card())
      .getAllByRole('heading', {level: 3})
      .map((heading) => heading.textContent)
    expect(titles).toHaveLength(3)
    expect(titles[0]).toContain('Parcelle 27')
    expect(titles[1]).toContain('Parcelles 40 et 41')
    expect(titles[2]).toContain('Parcelle 31')
    expect(titles[2]).toContain('SCI Fictive')
    expect(titles[2]).toContain('Compteur non renseigné')
    expect(within(card()).getByText(/vos 3 terrains/)).toBeInTheDocument()
  })

  it('compteur sans relevé et terrain sans compteur : leurs phrases', async () => {
    await renderCard(THREE)

    expect(
      within(card()).getByText(/Pas encore de relevé pour ce compteur/)
    ).toBeInTheDocument()
    expect(
      within(card()).getByText(/Ce terrain n’a pas de compteur enregistré/)
    ).toBeInTheDocument()
  })

  it('aucun total, ni entre terrains ni par année', async () => {
    await renderCard(THREE)

    expect(card().textContent).not.toMatch(/total/i)
  })
})

describe('MyWaterConsumptionCard — parcelle vendue (1c, critère 4)', () => {
  it('la date de vente au titre, et la phrase sur les relevés suivants', async () => {
    await renderCard(
      ready([
        meter({
          meterNumber: '00TS000009',
          parcelNumbers: ['9'],
          soldOn: '2019-10-01',
          years: [
            {
              year: 2019,
              readings: [
                reading({readOn: '2019-07-10', consumption: null, since: null}),
              ],
            },
          ],
        }),
      ])
    )

    const [title] = within(card()).getAllByRole('heading', {level: 3})
    expect(title.textContent).toContain('vendue le 01/10/2019')
    expect(
      within(card()).getByText(
        /Les relevés postérieurs à la vente appartiennent au nouveau propriétaire/
      )
    ).toBeInTheDocument()
  })
})

describe('MyWaterConsumptionCard — aucun relevé (1d, critère 5)', () => {
  it('le seul message d’attente, sans section ni tableau', async () => {
    await renderCard(ready([meter(), meter({meterNumber: null})], false))

    expect(
      within(card()).getByText(/Aucun relevé importé pour l’instant/)
    ).toBeInTheDocument()
    expect(within(card()).queryByRole('table')).toBeNull()
    expect(within(card()).queryAllByRole('heading', {level: 3})).toHaveLength(0)
    expect(
      within(card()).getByRole('link', {name: /page Contact/})
    ).toHaveAttribute('href', '/contact')
  })
})

describe('MyWaterConsumptionCard — erreur de lecture (1f)', () => {
  it('une alerte dans la carte, rien d’autre', async () => {
    await renderCard({status: 'unavailable'})

    const alert = within(card()).getByRole('alert')
    expect(alert.textContent).toContain('Vos relevés n’ont pas pu être lus.')
    expect(alert.textContent).toContain('Rien n’est perdu')
    expect(within(card()).queryByRole('table')).toBeNull()
  })
})

describe('MyWaterConsumptionCard — aucun identifiant (critère 3)', () => {
  it('aucun identifiant ni lien vers un relevé dans le DOM', async () => {
    await renderCard(ONE)

    const html = card().innerHTML
    expect(html).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/)
    expect(
      within(card())
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'))
    ).toEqual(['/contact'])
  })
})

describe('MyWaterConsumptionCardLoading — chargement (1e)', () => {
  it('trois lignes en squelette, la carte occupée', async () => {
    await act(async () => {
      render(<MyWaterConsumptionCardLoading />)
    })

    expect(card()).toHaveAttribute('aria-busy', 'true')
    expect(card().querySelectorAll('[data-slot="skeleton"]')).toHaveLength(3)
  })
})
