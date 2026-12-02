import {describe, expect, it, vi} from 'vitest'

import {render, screen, userEvent, within} from '@/__tests__/customRender'
import type {
  WaterReadingImportReportDTO,
  WaterReadingReportEmailOutcome,
} from '@/services/types/domain/water-reading-import-types'

import {WaterReadingImportReport} from './water-reading-import-report'

const PROFILE_ID = '33333333-3333-4333-8333-333333333333'

/** Donnees fictives, formes du design (compteurs `99XX…`, parcelles `ZZ …`). */
const FULL: WaterReadingImportReportDTO = {
  linesRead: 6,
  linesImported: 3,
  linesRejected: 3,
  membersConcerned: 2,
  readingsRecorded: 9,
  readingsAlreadyPresent: 1,
  metersRecorded: 3,
  period: {from: '2025-01-10', to: '2027-02-03'},
  estimatedReadings: 2,
  rejections: [
    {
      line: 2,
      meterNumber: '99XX000002',
      parcelNumber: 'ZZ 002',
      reason: 'unknown_meter',
    },
    {
      line: 3,
      meterNumber: '99XX000003',
      parcelNumber: 'ZZ 003',
      reason: 'index_decrease',
      readOn: '2027-02-03',
      value: 412,
      previousReadOn: '2026-08-08',
      previousValue: 436,
    },
    {
      line: 4,
      meterNumber: '99XX000004',
      parcelNumber: 'ZZ 004',
      reason: 'conflicting_reading',
      readOn: '2026-08-08',
      value: 98,
      storedValue: 96,
    },
  ],
  parcelMismatches: [
    {
      line: 5,
      meterNumber: '99XX000005',
      fileParcelNumber: 'ZZ 005',
      siteParcelNumber: 'ZZ 005-006',
      memberProfileId: PROFILE_ID,
      memberName: 'Fiche Fictive',
    },
  ],
  unownedReadings: [
    {
      line: 7,
      meterNumber: '99XX000007',
      parcelNumber: 'ZZ 007',
      dates: ['2025-07-10', '2026-02-03'],
    },
  ],
}

const SENT: WaterReadingReportEmailOutcome = {status: 'sent', recipients: 5}

const renderReport = (
  report: WaterReadingImportReportDTO = FULL,
  email: WaterReadingReportEmailOutcome = SENT
) => {
  const onImportAnother = vi.fn()
  render(
    <WaterReadingImportReport
      report={report}
      email={email}
      fileName="releves-eau-2027.csv"
      associationName="Rives Vertes"
      importedAt="2027-02-12T09:14:00.000Z"
      onImportAnother={onImportAnother}
    />
  )
  return {onImportAnother}
}

const section = (name: RegExp) =>
  screen.getByRole('region', {name}) as HTMLElement

describe('WaterReadingImportReport — écran 2 (s17)', () => {
  it('2a : bandeau, envoi par email et bilan complet', () => {
    renderReport()

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Rapport d’import des relevés',
      })
    ).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(
      'Import terminé : 9 relevés enregistrés pour 3 compteurs.'
    )
    expect(screen.getByRole('status')).toHaveTextContent(
      '3 lignes mises de côté et 2 points à vérifier'
    )
    expect(
      screen.getByText(
        /Rapport envoyé par email au Bureau et à la Présidence \(5 adresses\)/
      )
    ).toBeInTheDocument()
    const summary = section(/Bilan/)
    expect(summary).toHaveTextContent('Lignes lues6')
    expect(summary).toHaveTextContent('Membres concernés2')
    expect(summary).toHaveTextContent('Relevés déjà présents1')
    expect(summary).toHaveTextContent('Période10/01/2025 → 03/02/2027')
    expect(summary).toHaveTextContent('Index estimés par le releveur2')
  })

  it('détaille chaque ligne mise de côté avec son numéro et les valeurs en cause', () => {
    renderReport()

    const rejections = section(/Lignes mises de côté/)
    expect(rejections).toHaveTextContent('Compteur inconnu du site')
    expect(rejections).toHaveTextContent(
      'Index en recul : 412 le 03/02/2027, 436 le 08/08/2026'
    )
    expect(rejections).toHaveTextContent(
      'Index différent d’un relevé déjà enregistré : 96 le 08/08/2026 sur le site, 98 dans le fichier'
    )
    expect(
      within(rejections).getAllByText('99XX000002').length
    ).toBeGreaterThan(0)
  })

  it('lie la fiche d’une parcelle différente et liste les relevés sans propriétaire', () => {
    renderReport()

    const mismatches = section(/Parcelle différente de celle du compteur/)
    expect(
      within(mismatches).getAllByRole('link', {name: 'Fiche Fictive'})[0]
    ).toHaveAttribute('href', `/bureau/proprietaires/${PROFILE_ID}`)
    expect(mismatches).toHaveTextContent('ZZ 005-006')
    expect(section(/Relevés sans propriétaire/)).toHaveTextContent(
      '10/07/2025, 03/02/2026'
    )
  })

  it('2b : réimport, aucun nouveau relevé et les lignes mises de côté le restent', () => {
    renderReport({
      ...FULL,
      readingsRecorded: 0,
      readingsAlreadyPresent: 10,
      metersRecorded: 0,
      parcelMismatches: [],
      unownedReadings: [],
    })

    expect(screen.getByRole('status')).toHaveTextContent(
      'Aucun nouveau relevé : ceux de ce fichier sont déjà enregistrés.'
    )
    expect(screen.getByRole('status')).toHaveTextContent(
      'Les 3 lignes mises de côté le sont toujours.'
    )
    expect(
      screen.getByText('Tous les relevés ont un propriétaire à leur date.')
    ).toBeInTheDocument()
  })

  it('2c : aucune ligne utile, alerte destructive qui suggère un autre fichier', () => {
    renderReport({
      ...FULL,
      linesImported: 0,
      readingsRecorded: 0,
      readingsAlreadyPresent: 0,
      metersRecorded: 0,
      membersConcerned: 0,
      period: null,
      parcelMismatches: [],
      unownedReadings: [],
    })

    expect(
      screen.getByText('Aucun relevé n’a été enregistré.')
    ).toBeInTheDocument()
    expect(
      screen.getByText(/vérifiez que c’est bien le fichier de Rives Vertes/)
    ).toBeInTheDocument()
  })

  it('2d : email reporté par le plafond quotidien, la date de l’envoi', () => {
    renderReport(FULL, {status: 'deferred', until: '2027-02-13', recipients: 5})

    expect(
      screen.getByText('L’email du rapport partira demain matin.')
    ).toBeInTheDocument()
    expect(screen.getByText(/reporté au 13\/02\/2027/)).toBeInTheDocument()
  })

  it('dit quand l’email n’a pas pu partir', () => {
    renderReport(FULL, {status: 'failed'})

    expect(
      screen.getByText(/L’email du rapport n’a pas pu partir/)
    ).toBeInTheDocument()
  })

  it('« Importer un autre fichier » revient au dépôt', async () => {
    const {onImportAnother} = renderReport()

    await userEvent.click(
      screen.getByRole('button', {name: 'Importer un autre fichier'})
    )

    expect(onImportAnother).toHaveBeenCalled()
    expect(
      screen.getByRole('link', {name: 'Retour aux propriétaires'})
    ).toHaveAttribute('href', '/bureau/proprietaires')
  })
})
