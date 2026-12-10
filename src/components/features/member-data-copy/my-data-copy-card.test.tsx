import {describe, expect, it, vi} from 'vitest'

import {render, screen, userEvent, within} from '@/__tests__/customRender'
import type {
  MemberDataCopyDTO,
  MyDataCopyDTO,
} from '@/services/types/domain/member-data-copy-types'

import {MyDataCopyCard} from './my-data-copy-card'
import {MyDataCopySkeleton} from './my-data-copy-skeleton'

const COPY = '22222222-2222-4222-8222-222222222222'

const HOLDER: MyDataCopyDTO['coverage'] = {
  profiles: [
    {id: 'p1', name: 'Jean Morel', parcelNumbers: ['12', '14'], soldOn: null},
    {
      id: 'p2',
      name: 'SCI du Moulin',
      parcelNumbers: ['31'],
      soldOn: '2026-10-14',
    },
  ],
  additionalOn: [],
}

const RELATIVE: MyDataCopyDTO['coverage'] = {
  profiles: [],
  additionalOn: ['Lucie Lenoir'],
}

const copy = (
  overrides: Partial<MemberDataCopyDTO> = {}
): MemberDataCopyDTO => ({
  id: COPY,
  channel: 'online',
  status: 'ready',
  receivedOn: '2026-12-10',
  requestedAt: new Date('2026-12-10T09:05:00.000Z'),
  requestedByName: 'Jean Morel',
  readyAt: new Date('2026-12-10T09:12:00.000Z'),
  failedAt: null,
  expiresAt: new Date('2026-12-17T09:12:00.000Z'),
  byteSize: 4_200_000,
  deliveredOn: null,
  deliveryMode: null,
  ...overrides,
})

const actions = () => ({
  requestAction: vi.fn(async () => ({status: 'requested' as const})),
  retryAction: vi.fn(async () => ({status: 'requested' as const})),
})

const renderCard = (status: MyDataCopyDTO, a = actions()) => {
  render(<MyDataCopyCard status={status} {...a} />)
  return {
    card: screen.getByRole('region', {name: 'Copie de mes données'}),
    ...a,
  }
}

describe('MyDataCopyCard — espace membre (s40, M1 à M5)', () => {
  it('M1 : contenu, fiches couvertes, fiche vendue en délai, fil s24, demande', () => {
    const {card} = renderCard({coverage: HOLDER, copy: null})

    expect(card).toHaveTextContent(
      'tout ce que l’association conserve sur vous'
    )
    expect(card).toHaveTextContent('Elle couvre vos 2 terrains :')
    expect(card).toHaveTextContent('Jean Morel — parcelles 12 et 14')
    expect(card).toHaveTextContent(
      'vendue le 14/10/2026 : seulement les données d’avant la vente'
    )
    expect(card).toHaveTextContent('Les notes et échanges')
    expect(
      within(card).getByRole('link', {name: 'écrire au bureau'})
    ).toHaveAttribute('href', '/contact')
    expect(
      within(card).getByRole('button', {name: 'Demander ma copie'})
    ).toBeEnabled()
  })

  it('M1 : une seule fiche, « votre terrain »', () => {
    const {card} = renderCard({
      coverage: {profiles: [HOLDER.profiles[0]], additionalOn: []},
      copy: null,
    })

    expect(card).toHaveTextContent('Elle couvre votre terrain :')
  })

  it('M2 : un proche ne voit aucune liste de fiches, seulement son compte', () => {
    const {card} = renderCard({coverage: RELATIVE, copy: null})

    expect(card).toHaveTextContent(
      'ce que l’association conserve sur votre compte'
    )
    expect(card).toHaveTextContent(
      'Votre adresse est une adresse supplémentaire sur la fiche de Lucie Lenoir'
    )
    expect(card).not.toHaveTextContent('Elle couvre')
    expect(within(card).queryByRole('list')).toBeNull()
  })

  it('M2 : un compte mixte voit ses fiches, puis la phrase de l’autre fiche', () => {
    const {card} = renderCard({
      coverage: {
        profiles: [HOLDER.profiles[0]],
        additionalOn: ['Lucie Lenoir'],
      },
      copy: null,
    })

    expect(card).toHaveTextContent('Elle couvre votre terrain :')
    expect(card).toHaveTextContent(
      'aussi une adresse supplémentaire sur la fiche de Lucie Lenoir'
    )
  })

  it('M3 : en préparation, après la demande : alerte, badge, aucun bouton', async () => {
    const a = actions()
    const view = render(
      <MyDataCopyCard status={{coverage: HOLDER, copy: null}} {...a} />
    )
    await userEvent.click(
      screen.getByRole('button', {name: 'Demander ma copie'})
    )

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Demande enregistrée.'
    )
    view.rerender(
      <MyDataCopyCard
        status={{
          coverage: HOLDER,
          copy: copy({status: 'running', readyAt: null, expiresAt: null}),
        }}
        {...a}
      />
    )
    const card = screen.getByRole('region', {name: 'Copie de mes données'})
    expect(
      within(card).getByText('En préparation', {exact: true})
    ).toBeVisible()
    expect(within(card).queryByRole('button')).toBeNull()
    expect(card).toHaveTextContent('Demandée le')
  })

  it('M4 : prête : paires datées, taille en Mo, fichier, téléchargement', () => {
    const {card} = renderCard({coverage: HOLDER, copy: copy()})

    expect(within(card).getByText('Prête', {exact: true})).toBeVisible()
    expect(card).toHaveTextContent('10/12/2026 à 10:12')
    expect(card).toHaveTextContent('4 Mo')
    expect(card).toHaveTextContent('17/12/2026 à 10:12')
    expect(card).toHaveTextContent('copie-donnees-2026-12-10.zip')
    expect(
      within(card).getByRole('link', {name: 'Télécharger ma copie'})
    ).toHaveAttribute('href', `/api/member-data-copy/${COPY}`)
    expect(card).toHaveTextContent('Votre premier téléchargement est noté')
    expect(card).not.toHaveTextContent('Téléchargée le')
  })

  it('M4 : après le premier téléchargement, « Téléchargée le »', () => {
    const {card} = renderCard({
      coverage: HOLDER,
      copy: copy({deliveredOn: '2026-12-11', deliveryMode: 'download'}),
    })

    expect(card).toHaveTextContent('Téléchargée le')
    expect(card).toHaveTextContent('11/12/2026')
  })

  it('M5 : échec : alerte destructive, « Demander de nouveau » relance la même copie', async () => {
    const {card, retryAction} = renderCard({
      coverage: HOLDER,
      copy: copy({
        status: 'failed',
        readyAt: null,
        failedAt: new Date('2026-12-10T09:20:00.000Z'),
      }),
    })

    expect(within(card).getByText('En échec', {exact: true})).toBeVisible()
    expect(within(card).getByRole('alert')).toHaveTextContent(
      'Votre copie n’a pas pu être préparée.'
    )
    await userEvent.click(
      within(card).getByRole('button', {name: 'Demander de nouveau'})
    )
    expect(retryAction).toHaveBeenCalledWith(COPY)
  })

  it('expirée : « Votre copie du … a été supprimée », nouvelle demande possible', () => {
    const {card} = renderCard({
      coverage: HOLDER,
      copy: copy({status: 'expired'}),
    })

    expect(within(card).getByText('Expirée', {exact: true})).toBeVisible()
    expect(card).toHaveTextContent('Votre copie du 10/12/2026 a été supprimée.')
    expect(
      within(card).getByRole('button', {name: 'Demander une nouvelle copie'})
    ).toBeEnabled()
    expect(within(card).queryByRole('link', {name: /Télécharger/})).toBeNull()
  })

  it('refus du serveur : alerte en tête de carte, carte dans son état précédent', async () => {
    const a = actions()
    a.requestAction.mockResolvedValue({
      status: 'error',
      message: 'Votre demande n’a pas pu être enregistrée.',
    } as never)
    const {card} = renderCard({coverage: HOLDER, copy: null}, a)

    await userEvent.click(
      within(card).getByRole('button', {name: 'Demander ma copie'})
    )

    expect(await within(card).findByRole('alert')).toHaveTextContent(
      'Votre demande n’a pas pu être enregistrée.'
    )
    expect(
      within(card).getByRole('button', {name: 'Demander ma copie'})
    ).toBeEnabled()
  })
})

describe('MyDataCopySkeleton — ouverture (M6)', () => {
  it('titre, lignes en attente, occupée, aucun bouton', () => {
    render(<MyDataCopySkeleton />)

    const card = screen.getByRole('region', {
      name: 'Chargement de la copie de vos données',
    })
    expect(card).toHaveAttribute('aria-busy', 'true')
    expect(card).toHaveTextContent('Copie de mes données')
    expect(within(card).queryByRole('button')).toBeNull()
  })
})
