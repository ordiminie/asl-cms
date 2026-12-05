import {beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'

import {
  render,
  screen,
  userEvent,
  waitFor,
  within,
} from '@/__tests__/customRender'

import {ClassifiedAdForm} from './classified-ad-form'
import type {ClassifiedAdFormState} from './classified-ad-form-validation'

const CATEGORY_ID = '44444444-4444-4444-8444-444444444444'
const CATEGORIES = [
  {id: CATEGORY_ID, name: 'Prêt de matériel'},
  {id: '66666666-6666-4666-8666-666666666666', name: 'Services'},
]

const action =
  vi.fn<
    (
      state: ClassifiedAdFormState,
      formData: FormData
    ) => Promise<ClassifiedAdFormState>
  >()

const categoryField = () => screen.getByRole('combobox', {name: 'Catégorie'})
const titleField = () => screen.getByRole('textbox', {name: 'Titre'})
const bodyField = () =>
  screen.getByRole('textbox', {name: 'Texte de l’annonce'})
const phoneField = () => screen.getByRole('textbox', {name: 'Téléphone'})
const emailField = () => screen.getByRole('textbox', {name: 'Email'})
const submitButton = () =>
  screen.getByRole('button', {name: 'Envoyer l’annonce au bureau'})

const chooseCategory = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(categoryField())
  await user.click(screen.getByRole('option', {name: 'Prêt de matériel'}))
}

beforeAll(() => {
  Element.prototype.hasPointerCapture = vi.fn(() => false)
  Element.prototype.releasePointerCapture = vi.fn()
  Element.prototype.scrollIntoView = vi.fn()
})

beforeEach(() => {
  vi.clearAllMocks()
  action.mockResolvedValue({status: 'idle'})
})

describe('ClassifiedAdForm — écran D du design s35a', () => {
  it('D1 : cinq champs, coordonnées vides dans leur groupe, un seul bouton default', () => {
    render(<ClassifiedAdForm categories={CATEGORIES} action={action} />)

    expect(categoryField()).toBeInTheDocument()
    expect(titleField()).toHaveValue('')
    expect(bodyField().tagName).toBe('TEXTAREA')
    const group = screen.getByRole('group', {
      name: 'Vos coordonnées dans l’annonce',
    })
    expect(within(group).getByRole('textbox', {name: 'Téléphone'})).toHaveValue(
      ''
    )
    expect(within(group).getByRole('textbox', {name: 'Email'})).toHaveValue('')
    expect(phoneField()).toHaveAttribute('type', 'tel')
    expect(emailField()).toHaveAttribute('type', 'email')
    expect(screen.getByText(/^0\s\/\s80$/)).toBeInTheDocument()
    expect(screen.getByText(/^0\s\/\s1\s000$/)).toBeInTheDocument()
    const primary = document.querySelectorAll('[data-slot="button"].bg-primary')
    expect(primary).toHaveLength(1)
    expect(screen.getByRole('link', {name: 'Annuler'})).toHaveAttribute(
      'href',
      '/dashboard/annonces'
    )
  })

  it('D2 : erreurs sous les champs, erreur du groupe de coordonnées, résumé, sans envoi', async () => {
    const user = userEvent.setup()
    render(<ClassifiedAdForm categories={CATEGORIES} action={action} />)

    await chooseCategory(user)
    await user.type(bodyField(), 'Débroussailleuse thermique.')
    await user.click(submitButton())

    const summary = await screen.findByText('Deux points à corriger')
    expect(summary).toBeInTheDocument()
    expect(
      screen.getAllByText('Donnez un titre à l’annonce.').length
    ).toBeGreaterThan(0)
    const group = screen.getByRole('group', {
      name: 'Vos coordonnées dans l’annonce',
    })
    expect(
      within(group).getByText(
        'Indiquez un téléphone ou une adresse email : sans l’un des deux, personne ne pourra vous répondre.'
      )
    ).toBeInTheDocument()
    expect(action).not.toHaveBeenCalled()
  })

  it('envoie les seuls champs du formulaire, sans identité', async () => {
    const user = userEvent.setup()
    render(<ClassifiedAdForm categories={CATEGORIES} action={action} />)

    await chooseCategory(user)
    await user.type(titleField(), 'Remorque à prêter')
    await user.type(bodyField(), 'Remorque bâchée.')
    await user.type(phoneField(), '06 00 00 00 02')
    await user.click(submitButton())

    await waitFor(() => expect(action).toHaveBeenCalled())
    const formData = action.mock.calls[0][1]
    expect(Object.fromEntries(formData.entries())).toEqual({
      categoryId: CATEGORY_ID,
      title: 'Remorque à prêter',
      body: 'Remorque bâchée.',
      contactPhone: '06 00 00 00 02',
      contactEmail: '',
    })
  })

  it('D3 : échec technique, alerte en tête et saisie conservée', async () => {
    action.mockResolvedValue({status: 'failed'})
    const user = userEvent.setup()
    render(<ClassifiedAdForm categories={CATEGORIES} action={action} />)

    await chooseCategory(user)
    await user.type(titleField(), 'Remorque à prêter')
    await user.type(bodyField(), 'Remorque bâchée.')
    await user.type(emailField(), 'lucie@exemple.fr')
    await user.click(submitButton())

    expect(
      await screen.findByText(/L’annonce n’a pas pu être envoyée/)
    ).toBeInTheDocument()
    expect(titleField()).toHaveValue('Remorque à prêter')
    expect(emailField()).toHaveValue('lucie@exemple.fr')
  })

  it('affiche les erreurs renvoyées par le serveur', async () => {
    action.mockResolvedValue({
      status: 'invalid',
      errors: [{field: 'contactEmail', message: 'Adresse refusée.'}],
    })
    const user = userEvent.setup()
    render(<ClassifiedAdForm categories={CATEGORIES} action={action} />)

    await chooseCategory(user)
    await user.type(titleField(), 'Remorque')
    await user.type(bodyField(), 'Texte')
    await user.type(emailField(), 'lucie@exemple.fr')
    await user.click(submitButton())

    expect(
      (await screen.findAllByText('Adresse refusée.')).length
    ).toBeGreaterThan(0)
  })

  it('D4 : correction, champs pré-remplis et bouton « Renvoyer »', () => {
    render(
      <ClassifiedAdForm
        categories={CATEGORIES}
        action={action}
        mode="resubmit"
        initialValues={{
          categoryId: CATEGORY_ID,
          title: 'Garde de chats',
          body: 'Matin et soir.',
          contactPhone: '',
          contactEmail: 'lucie@exemple.fr',
        }}
      />
    )

    expect(titleField()).toHaveValue('Garde de chats')
    expect(bodyField()).toHaveValue('Matin et soir.')
    expect(emailField()).toHaveValue('lucie@exemple.fr')
    expect(
      screen.getByRole('button', {name: 'Renvoyer l’annonce au bureau'})
    ).toBeInTheDocument()
  })
})

describe('ClassifiedAdForm — mode bureau (s35b, écran F3)', () => {
  const renderBoardForm = () =>
    render(
      <ClassifiedAdForm
        categories={CATEGORIES}
        action={action}
        mode="board"
        cancelHref="/bureau/annonces/a1"
        initialValues={{
          categoryId: CATEGORY_ID,
          title: 'Débroussailleuse à prêter le week-end',
          body: 'Débroussailleuse thermique.',
          contactPhone: '06 00 00 00 02',
          contactEmail: '',
        }}
      />
    )

  it('pré-remplit les cinq champs, avec les libellés du bureau', () => {
    renderBoardForm()

    expect(titleField()).toHaveValue('Débroussailleuse à prêter le week-end')
    expect(phoneField()).toHaveValue('06 00 00 00 02')
    expect(
      screen.getByRole('group', {
        name: 'Coordonnées de l’auteur dans l’annonce',
      })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', {name: 'Accepter avec ces modifications'})
    ).toBeInTheDocument()
    expect(screen.getByRole('link', {name: 'Annuler'})).toHaveAttribute(
      'href',
      '/bureau/annonces/a1'
    )
    expect(
      screen.queryByText(/Le bureau relit chaque annonce/)
    ).not.toBeInTheDocument()
  })

  it('applique les mêmes règles : aucune coordonnée refusée, sans envoi', async () => {
    const user = userEvent.setup()
    renderBoardForm()

    await user.clear(phoneField())
    await user.click(
      screen.getByRole('button', {name: 'Accepter avec ces modifications'})
    )

    expect(
      (
        await screen.findAllByText(
          'Indiquez un téléphone ou une adresse email : sans l’un des deux, personne ne pourra vous répondre.'
        )
      ).length
    ).toBeGreaterThan(0)
    expect(action).not.toHaveBeenCalled()
  })
})
