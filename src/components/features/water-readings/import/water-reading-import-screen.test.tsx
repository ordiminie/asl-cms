import {describe, expect, it, vi} from 'vitest'

import {render, screen, userEvent} from '@/__tests__/customRender'

import {WaterReadingImportScreen} from './water-reading-import-screen'
import type {WaterReadingImportFormState} from './water-reading-import-state'

const SUCCESS: WaterReadingImportFormState = {
  success: true,
  fileName: 'releves-eau-2027.csv',
  importedAt: '2027-02-12T09:14:00.000Z',
  email: {status: 'sent', recipients: 2},
  report: {
    linesRead: 1,
    linesImported: 1,
    linesRejected: 0,
    membersConcerned: 1,
    readingsRecorded: 2,
    readingsAlreadyPresent: 0,
    metersRecorded: 1,
    period: {from: '2026-01-10', to: '2026-07-10'},
    estimatedReadings: 0,
    rejections: [],
    parcelMismatches: [],
    unownedReadings: [],
  },
}

describe('WaterReadingImportScreen — du dépôt au rapport', () => {
  it('affiche le rapport après l’import, puis revient au formulaire', async () => {
    const importAction = vi.fn(async () => SUCCESS)
    render(
      <WaterReadingImportScreen
        associationName="Rives Vertes"
        importAction={importAction}
      />
    )

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Importer les relevés d’eau',
      })
    ).toBeInTheDocument()
    await userEvent.upload(
      screen.getByLabelText('Fichier des relevés d’eau'),
      new File(['a;b\n'], 'releves-eau-2027.csv', {type: 'text/csv'})
    )
    await userEvent.click(
      screen.getByRole('button', {name: 'Importer les relevés'})
    )

    expect(
      await screen.findByRole('heading', {name: 'Rapport d’import des relevés'})
    ).toBeInTheDocument()

    await userEvent.click(
      screen.getByRole('button', {name: 'Importer un autre fichier'})
    )

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Importer les relevés d’eau',
      })
    ).toBeInTheDocument()
  })
})
