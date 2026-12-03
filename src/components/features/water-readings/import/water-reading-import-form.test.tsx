import {describe, expect, it, vi} from 'vitest'

import {render, screen, userEvent} from '@/__tests__/customRender'

import {WaterReadingImportForm} from './water-reading-import-form'

const csv = () =>
  new File(['N° compteur;Index 10/01/2026\n'], 'releves-eau-2027.csv', {
    type: 'text/csv',
  })

const renderForm = (
  props: Partial<React.ComponentProps<typeof WaterReadingImportForm>> = {}
) => {
  const formAction = vi.fn()
  const view = render(
    <WaterReadingImportForm
      formAction={formAction}
      pending={false}
      {...props}
    />
  )
  return {formAction, ...view}
}

const submitButton = () =>
  screen.getByRole('button', {name: 'Importer les relevés'})

const fileInput = () => screen.getByLabelText('Fichier des relevés d’eau')

describe('WaterReadingImportForm — écran 1 (s17)', () => {
  it('1a : sans fichier, le bouton est désactivé et le dit', () => {
    renderForm()

    expect(submitButton()).toBeDisabled()
    expect(
      screen.getByText('Choisissez un fichier pour continuer.')
    ).toBeInTheDocument()
    expect(screen.getByRole('link', {name: 'Annuler'})).toHaveAttribute(
      'href',
      '/bureau/proprietaires'
    )
    expect(
      screen.getByText(
        'Le rapport est envoyé par email au Bureau et à la Présidence.'
      )
    ).toBeInTheDocument()
  })

  it('1b : fichier déposé, envoie le fichier seul — jamais une association', async () => {
    const {formAction} = renderForm()

    await userEvent.upload(fileInput(), csv())
    expect(screen.getByText('releves-eau-2027.csv')).toBeInTheDocument()
    await userEvent.click(submitButton())

    const [formData] = formAction.mock.calls[0] as [FormData]
    expect((formData.get('file') as File).name).toBe('releves-eau-2027.csv')
    expect(formData.get('organizationId')).toBeNull()
  })

  it('1c : pendant l’import, le formulaire est figé et la barre nomme le fichier', async () => {
    const {formAction, rerender} = renderForm()
    await userEvent.upload(fileInput(), csv())

    rerender(<WaterReadingImportForm formAction={formAction} pending />)

    expect(
      screen.getByRole('button', {name: 'Import en cours…'})
    ).toBeDisabled()
    expect(
      screen.getByRole('progressbar', {
        name: 'Import depuis releves-eau-2027.csv en cours…',
      })
    ).toBeInTheDocument()
  })

  it('1d : fichier refusé, l’alerte nomme la cause et dit que rien n’est enregistré', () => {
    renderForm({
      state: {
        success: false,
        error: 'file_unreadable',
        title: 'Le fichier ne peut pas être lu.',
        message: 'Aucun relevé n’a été enregistré.',
        detail: 'Il manque la colonne « N° compteur ».',
      },
    })

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Le fichier ne peut pas être lu.')
    expect(alert).toHaveTextContent('Aucun relevé n’a été enregistré.')
    expect(alert).toHaveTextContent('« N° compteur »')
  })

  it('1e : arrêt en cours, « Réessayer » relance le même fichier', async () => {
    const {formAction} = renderForm({
      state: {
        success: false,
        error: 'failed',
        title: 'L’import s’est arrêté en cours de route.',
        message: 'Les relevés déjà enregistrés sont conservés.',
      },
    })
    await userEvent.upload(fileInput(), csv())

    await userEvent.click(screen.getByRole('button', {name: 'Réessayer'}))

    expect(formAction).toHaveBeenCalledTimes(1)
  })
})
