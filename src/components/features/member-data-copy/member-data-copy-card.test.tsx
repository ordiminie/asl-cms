import {describe, expect, it, vi} from 'vitest'

import {render, screen, userEvent, within} from '@/__tests__/customRender'
import type {
  MemberDataCopyDTO,
  MemberDataCopyPanelDTO,
} from '@/services/types/domain/member-data-copy-types'

import {MemberDataCopyCard} from './member-data-copy-card'
import {MemberDataCopySkeleton} from './member-data-copy-skeleton'

vi.mock('next/navigation', () => ({useRouter: () => ({refresh: vi.fn()})}))

/** Le `radio-group` de Radix mesure ses options : jsdom n'a pas l'API. */
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const PROFILE = '33333333-3333-4333-8333-333333333333'
const COPY = '22222222-2222-4222-8222-222222222222'
const TODAY = '2026-12-10'

const copy = (
  overrides: Partial<MemberDataCopyDTO> = {}
): MemberDataCopyDTO => ({
  id: COPY,
  channel: 'mail',
  status: 'ready',
  receivedOn: '2026-12-08',
  requestedAt: new Date('2026-12-10T09:05:00.000Z'),
  requestedByName: 'Sophie Bureau',
  readyAt: new Date('2026-12-10T09:12:00.000Z'),
  failedAt: null,
  expiresAt: new Date('2026-12-17T09:12:00.000Z'),
  byteSize: 12_000_000,
  deliveredOn: null,
  deliveryMode: null,
  ...overrides,
})

const panel = (
  overrides: Partial<MemberDataCopyPanelDTO> = {}
): MemberDataCopyPanelDTO => ({
  coverage: {
    hasHolderAccount: true,
    otherProfiles: [
      {id: 'p2', name: 'SCI du Moulin', parcelNumbers: ['31'], soldOn: null},
    ],
  },
  current: null,
  history: {items: [], page: 1, pageCount: 1},
  ...overrides,
})

const actions = () => ({
  requestAction: vi.fn(async () => ({status: 'requested' as const})),
  retryAction: vi.fn(async () => ({status: 'requested' as const})),
  deliveryAction: vi.fn(async () => ({status: 'recorded' as const})),
})

const renderCard = (data: MemberDataCopyPanelDTO, a = actions()) => {
  render(
    <MemberDataCopyCard
      memberProfileId={PROFILE}
      panel={data}
      today={TODAY}
      {...a}
    />
  )
  return {card: screen.getByRole('region', {name: 'Copie des données'}), ...a}
}

describe('MemberDataCopyCard — fiche du bureau (s40, B1 à B7)', () => {
  it('B1 : intro, couverture multi-fiches, formulaire pré-rempli, historique vide', () => {
    const {card} = renderCard(panel())

    expect(card).toHaveTextContent('par courrier ou en personne')
    expect(card).toHaveTextContent(
      'Le compte titulaire de cette fiche réunit aussi : SCI du Moulin (parcelle 31). La copie couvrira les deux fiches.'
    )
    expect(
      within(card).getByLabelText('Demande reçue le', {exact: true})
    ).toHaveValue('10/12/2026')
    expect(within(card).getByRole('radio', {name: 'Courrier'})).toBeChecked()
    expect(
      within(card).getByRole('button', {name: 'Produire la copie complète'})
    ).toBeEnabled()
    expect(card).toHaveTextContent('Vérifiez l’identité du demandeur')
    expect(card).toHaveTextContent(
      'Aucune demande enregistrée pour cette fiche.'
    )
  })

  it('B2 : fiche sans compte ; date future refusée avant l’envoi, message sous le champ', async () => {
    const a = actions()
    const {card} = renderCard(
      panel({coverage: {hasHolderAccount: false, otherProfiles: []}}),
      a
    )

    expect(card).toHaveTextContent(
      'Cette fiche n’a pas de compte : la copie couvre cette fiche seule.'
    )
    const field = within(card).getByLabelText('Demande reçue le', {exact: true})
    await userEvent.clear(field)
    await userEvent.type(field, '24/12/2026')
    await userEvent.click(
      within(card).getByRole('button', {name: 'Produire la copie complète'})
    )

    expect(
      (
        await within(card).findAllByText(
          'La date ne peut pas être après aujourd’hui.'
        )
      ).length
    ).toBeGreaterThan(0)
    expect(a.requestAction).not.toHaveBeenCalled()
  })

  it('B2 : erreurs rendues par le serveur sous le champ', async () => {
    const a = actions()
    a.requestAction.mockResolvedValue({
      status: 'invalid',
      errors: [
        {
          field: 'receivedOn',
          message: 'La date ne peut pas être après aujourd’hui.',
        },
      ],
    } as never)
    const {card} = renderCard(panel(), a)

    await userEvent.click(
      within(card).getByRole('button', {name: 'Produire la copie complète'})
    )

    expect(
      (
        await within(card).findAllByText(
          'La date ne peut pas être après aujourd’hui.'
        )
      ).length
    ).toBeGreaterThan(0)
  })

  it('B3 : envoi de la demande, alerte « Copie demandée. »', async () => {
    const a = actions()
    const {card} = renderCard(panel(), a)

    await userEvent.click(
      within(card).getByRole('radio', {name: 'En personne'})
    )
    await userEvent.click(
      within(card).getByRole('button', {name: 'Produire la copie complète'})
    )

    expect(await within(card).findByRole('status')).toHaveTextContent(
      'Copie demandée.'
    )
    const [profileId, formData] = a.requestAction.mock.calls[0] as unknown as [
      string,
      FormData,
    ]
    expect(profileId).toBe(PROFILE)
    expect(formData.get('receivedOn')).toBe('10/12/2026')
    expect(formData.get('channel')).toBe('in_person')
  })

  it('B3 : en préparation : badge, paires, aucun formulaire', () => {
    const {card} = renderCard(
      panel({
        current: copy({status: 'running', readyAt: null, expiresAt: null}),
      })
    )

    expect(
      within(card).getByText('En préparation', {exact: true})
    ).toBeVisible()
    expect(card).toHaveTextContent('08/12/2026')
    expect(card).toHaveTextContent('Enregistrée le')
    expect(card).toHaveTextContent('10/12/2026 à 10:05')
    expect(card).toHaveTextContent('Sophie Bureau')
    expect(
      within(card).queryByRole('button', {name: 'Produire la copie complète'})
    ).toBeNull()
  })

  it('B4 : prête : téléchargement, « Marquer comme remise », rappel du délai', () => {
    const {card} = renderCard(panel({current: copy()}))

    expect(within(card).getByText('Prête', {exact: true})).toBeVisible()
    expect(card).toHaveTextContent('12 Mo')
    expect(
      within(card).getByRole('link', {name: 'Télécharger la copie'})
    ).toHaveAttribute('href', `/api/member-data-copy/${COPY}`)
    expect(
      within(card).getByRole('button', {name: 'Marquer comme remise'})
    ).toBeEnabled()
    expect(card).toHaveTextContent('Le délai légal court jusqu’à la remise')
  })

  it('B5 et B6 : remise enregistrée par le dialog, alerte de succès', async () => {
    const a = actions()
    const {card} = renderCard(panel({current: copy()}), a)

    await userEvent.click(
      within(card).getByRole('button', {name: 'Marquer comme remise'})
    )
    const dialog = screen.getByRole('dialog', {
      name: 'Marquer la copie comme remise',
    })
    expect(dialog).toHaveTextContent(
      'Copie demandée le 08/12/2026 par courrier.'
    )
    await userEvent.click(
      within(dialog).getByRole('radio', {name: 'En main propre'})
    )
    await userEvent.click(
      within(dialog).getByRole('button', {name: 'Enregistrer la remise'})
    )

    const status = await within(card).findByRole('status')
    expect(status).toHaveTextContent('Remise enregistrée.')
    expect(status).toHaveTextContent(
      'La copie demandée le 08/12/2026 a été remise le 10/12/2026, en main propre.'
    )
    const [, copyId, formData] = a.deliveryAction.mock.calls[0] as unknown as [
      string,
      string,
      FormData,
    ]
    expect(copyId).toBe(COPY)
    expect(formData.get('mode')).toBe('in_person')
    expect(formData.get('deliveredOn')).toBe('10/12/2026')
  })

  it('B5 : une remise avant la réception est refusée dans le dialog', async () => {
    const a = actions()
    const {card} = renderCard(panel({current: copy()}), a)

    await userEvent.click(
      within(card).getByRole('button', {name: 'Marquer comme remise'})
    )
    const dialog = screen.getByRole('dialog')
    const field = within(dialog).getByLabelText('Remise le', {exact: true})
    await userEvent.clear(field)
    await userEvent.type(field, '07/12/2026')
    await userEvent.click(
      within(dialog).getByRole('radio', {name: 'Par courrier'})
    )
    await userEvent.click(
      within(dialog).getByRole('button', {name: 'Enregistrer la remise'})
    )

    expect(
      await within(dialog).findByText(
        'La remise ne peut pas être avant la réception de la demande.'
      )
    ).toBeVisible()
    expect(a.deliveryAction).not.toHaveBeenCalled()
  })

  it('B6 : remise : badge « Remise », formulaire revenu', () => {
    const {card} = renderCard(
      panel({
        current: copy({deliveredOn: '2026-12-10', deliveryMode: 'in_person'}),
      })
    )

    expect(card.querySelector('[data-slot="badge"]')).toHaveTextContent(
      'Remise'
    )
    expect(
      within(card).queryByRole('button', {name: 'Marquer comme remise'})
    ).toBeNull()
    expect(
      within(card).getByRole('button', {name: 'Produire la copie complète'})
    ).toBeEnabled()
  })

  it('B7 : échec : demande conservée, « Relancer la copie » relance la même copie', async () => {
    const a = actions()
    const {card} = renderCard(
      panel({
        current: copy({
          status: 'failed',
          readyAt: null,
          failedAt: new Date('2026-12-10T09:20:00.000Z'),
        }),
      }),
      a
    )

    expect(within(card).getByRole('alert')).toHaveTextContent(
      'La demande du 08/12/2026 reste enregistrée'
    )
    await userEvent.click(
      within(card).getByRole('button', {name: 'Relancer la copie'})
    )
    expect(a.retryAction).toHaveBeenCalledWith(PROFILE, COPY)
  })

  it('expirée : « La copie du … a été supprimée », formulaire revenu', () => {
    const {card} = renderCard(panel({current: copy({status: 'expired'})}))

    expect(within(card).getByText('Expirée', {exact: true})).toBeVisible()
    expect(card).toHaveTextContent('La copie du 10/12/2026 a été supprimée.')
    expect(within(card).queryByRole('link', {name: /Télécharger/})).toBeNull()
    expect(
      within(card).getByRole('button', {name: 'Produire la copie complète'})
    ).toBeEnabled()
  })

  it('historique : une copie en ligne « téléchargée », une copie du bureau remise, pagination', () => {
    const {card} = renderCard(
      panel({
        history: {
          items: [
            copy({deliveredOn: '2026-12-10', deliveryMode: 'mail'}),
            copy({
              id: 'online-1',
              channel: 'online',
              receivedOn: '2026-03-02',
              readyAt: new Date('2026-03-02T09:00:00.000Z'),
              deliveredOn: '2026-03-02',
              deliveryMode: 'download',
              status: 'expired',
            }),
          ],
          page: 1,
          pageCount: 2,
        },
      })
    )

    const history = within(card).getByRole('region', {
      name: 'Historique des demandes',
    })
    const rows = within(within(history).getByRole('table')).getAllByRole('row')
    expect(rows[1]).toHaveTextContent('08/12/2026')
    expect(rows[1]).toHaveTextContent('Courrier')
    expect(rows[1]).toHaveTextContent('par courrier')
    expect(rows[2]).toHaveTextContent('En ligne, par le membre')
    expect(rows[2]).toHaveTextContent('téléchargée')
    expect(
      within(history).getByRole('link', {name: 'Suivant'})
    ).toHaveAttribute('href', `/bureau/proprietaires/${PROFILE}?copies=2`)
  })
})

describe('MemberDataCopySkeleton — ouverture (B8)', () => {
  it('titre, lignes en attente, occupée, aucun champ ni bouton', () => {
    render(<MemberDataCopySkeleton />)

    const card = screen.getByRole('region', {
      name: 'Chargement de la copie des données',
    })
    expect(card).toHaveAttribute('aria-busy', 'true')
    expect(card).toHaveTextContent('Copie des données')
    expect(within(card).queryByRole('button')).toBeNull()
    expect(within(card).queryByRole('textbox')).toBeNull()
  })
})
