import {describe, expect, it} from 'vitest'

import {render, screen} from '@/__tests__/customRender'

import {BureauAccessDenied} from './bureau-access-denied'

describe('BureauAccessDenied — ecran B', () => {
  it('dit que la page est reservee au bureau, et propose de revenir a l accueil', () => {
    render(<BureauAccessDenied />)

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: "Cette page est réservée au bureau de l'association",
      })
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        'Si vous pensez devoir y accéder, adressez-vous à un membre du bureau.'
      )
    ).toBeInTheDocument()
    const back = screen.getByRole('link', {name: "Revenir à l'accueil"})
    expect(back).toHaveAttribute('href', '/')
    expect(back).not.toHaveClass('bg-primary')
  })

  it('n expose aucune rubrique d administration', () => {
    render(<BureauAccessDenied />)

    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(screen.queryByText('Identité')).not.toBeInTheDocument()
  })
})

describe('BureauAccessDenied — droit non ouvert au rôle (s59)', () => {
  it('dit que le droit n’est pas ouvert au rôle, renvoie à la présidence et à l’accueil du site', () => {
    render(<BureauAccessDenied namespace="BureauActionDenied" />)

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Cette page ne vous est pas accessible',
      })
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        'Cette page relève d’un droit qui n’est pas ouvert à votre rôle. Pour qu’il vous soit ouvert, adressez-vous à la présidence de l’association.'
      )
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', {name: 'Revenir à l’accueil du site'})
    ).toHaveAttribute('href', '/')
    expect(screen.queryByText(/réservée au bureau/)).not.toBeInTheDocument()
    expect(
      screen.queryByText(/adressez-vous à un membre du bureau/)
    ).not.toBeInTheDocument()
  })
})
