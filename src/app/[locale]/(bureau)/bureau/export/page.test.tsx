import {
  Children,
  cloneElement,
  isValidElement,
  ReactElement,
  ReactNode,
} from 'react'
import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next-intl/server', async () => {
  const messages = (await import('../../../../../../messages/fr.json')).default
  const lookup = (namespace: string, key: string) =>
    [...namespace.split('.'), ...key.split('.')].reduce<unknown>(
      (node, part) => (node as Record<string, unknown>)?.[part],
      messages
    ) as string

  return {
    setRequestLocale: vi.fn(),
    getTranslations: async (namespace: string) => (key: string) =>
      lookup(namespace, key),
  }
})
vi.mock('@/app/dal/data-export-dal', () => ({
  canExportCurrentAssociationDataDal: vi.fn(),
  getCurrentDataExportStatusDal: vi.fn(),
}))
vi.mock('./actions', () => ({requestDataExportAction: vi.fn()}))

import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@/__tests__/customRender'
import {
  canExportCurrentAssociationDataDal,
  getCurrentDataExportStatusDal,
} from '@/app/dal/data-export-dal'
import {DataExportStatusSkeleton} from '@/components/features/data-export/data-export-status-skeleton'
import type {DataExportStatusDTO} from '@/services/types/domain/data-export-types'

import {requestDataExportAction} from './actions'
import BureauDataExportPage from './page'

const GEN = '22222222-2222-4222-8222-222222222222'

/**
 * Les sections asynchrones de la page (derrière `<Suspense>`) sont résolues
 * avant le rendu : le rendu client ne sait pas attendre un composant serveur.
 */
const resolveTree = async (node: ReactNode): Promise<ReactNode> => {
  if (Array.isArray(node)) return Promise.all(node.map(resolveTree))
  if (!isValidElement(node)) return node
  const element = node as ReactElement<{children?: ReactNode}>
  if (
    typeof element.type === 'function' &&
    element.type.constructor.name === 'AsyncFunction'
  ) {
    const type = element.type as (props: unknown) => Promise<ReactNode>
    return resolveTree(await type(element.props))
  }
  if (element.props.children === undefined) return element
  const children = await Promise.all(
    Children.toArray(element.props.children).map(resolveTree)
  )
  return cloneElement(element, undefined, ...children)
}

const renderPage = async (status: DataExportStatusDTO = {status: 'none'}) => {
  vi.mocked(getCurrentDataExportStatusDal).mockResolvedValue(status)
  const page = await BureauDataExportPage({
    params: Promise.resolve({locale: 'fr'}),
  })
  render((await resolveTree(page)) as ReactElement)
}

const statusCard = () => screen.getByRole('region', {name: 'Votre export'})

const base = {
  generationId: GEN,
  requestedAt: new Date('2026-12-09T13:32:00.000Z'),
  requestedByName: 'Claire Martin',
  readyAt: null,
  failedAt: null,
  expiresAt: null,
  byteSize: null,
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(canExportCurrentAssociationDataDal).mockResolvedValue(true)
})

describe('/bureau/export — refus (planche F)', () => {
  it('rend le refus de s59 sans aucune donnée de l’export', async () => {
    vi.mocked(canExportCurrentAssociationDataDal).mockResolvedValue(false)

    await renderPage()

    expect(
      screen.getByRole('heading', {
        name: 'Cette page ne vous est pas accessible',
      })
    ).toBeInTheDocument()
    expect(getCurrentDataExportStatusDal).not.toHaveBeenCalled()
    expect(screen.queryByText('Votre export')).not.toBeInTheDocument()
    expect(
      screen.queryByText('Ce que contient l’archive')
    ).not.toBeInTheDocument()
  })
})

describe('/bureau/export — en-tête et contenu de l’archive', () => {
  it('porte le fil d’Ariane, le titre et la carte statique du contenu', async () => {
    await renderPage()

    expect(screen.getByText('Association')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', {level: 1, name: 'Export des données'})
    ).toBeInTheDocument()
    const contents = screen.getByRole('region', {
      name: 'Ce que contient l’archive',
    })
    for (const family of [
      'Propriétaires',
      'Contenus du site',
      'Documents',
      'Campagnes',
      'Messages reçus',
      'Configuration',
    ]) {
      expect(within(contents).getByText(family)).toBeInTheDocument()
    }
    expect(
      within(contents).getByText(/comme la voirie ou les petites annonces/)
    ).toBeInTheDocument()
  })
})

describe('/bureau/export — carte « Votre export »', () => {
  it('A · vide : « Aucun export pour l’instant. » et « Lancer un export »', async () => {
    await renderPage({status: 'none'})

    const card = statusCard()
    expect(
      within(card).getByText('Aucun export pour l’instant.')
    ).toBeInTheDocument()
    expect(
      within(card).getByText(/nous vous enverrons un email/)
    ).toBeInTheDocument()
    expect(
      within(card).getByRole('button', {name: 'Lancer un export'})
    ).toBeEnabled()
  })

  it('B · en préparation : badge, demandeur, date, bouton désactivé et sa phrase', async () => {
    await renderPage({...base, status: 'running'})

    const card = statusCard()
    expect(within(card).getByText('En préparation')).toBeInTheDocument()
    expect(within(card).getByText('Demandé le')).toBeInTheDocument()
    expect(within(card).getByText('09/12/2026 à 14:32')).toBeInTheDocument()
    expect(within(card).getByText('Claire Martin')).toBeInTheDocument()
    expect(
      within(card).getByText(/Le site reste disponible pendant ce temps/)
    ).toBeInTheDocument()
    expect(
      within(card).getByRole('button', {name: 'Lancer un export'})
    ).toBeDisabled()
    expect(
      within(card).getByText('Un export est déjà en préparation.')
    ).toBeInTheDocument()
    expect(within(card).queryByRole('progressbar')).not.toBeInTheDocument()
  })

  it('C · prête : dates, taille en Mo, échéance, fichier, téléchargement et remplacement', async () => {
    await renderPage({
      ...base,
      status: 'ready',
      readyAt: new Date('2026-12-09T13:51:00.000Z'),
      expiresAt: new Date('2026-12-16T13:51:00.000Z'),
      byteSize: 248_000_000,
    })

    const card = statusCard()
    expect(within(card).getByText('Prête')).toBeInTheDocument()
    expect(within(card).getByText('09/12/2026 à 14:51')).toBeInTheDocument()
    expect(within(card).getByText('248 Mo')).toBeInTheDocument()
    expect(within(card).getByText('Disponible jusqu’au')).toBeInTheDocument()
    expect(within(card).getByText('16/12/2026 à 14:51')).toBeInTheDocument()
    expect(
      within(card).getByText('export-donnees-2026-12-09.zip')
    ).toBeInTheDocument()
    expect(
      within(card).getByRole('link', {name: /Télécharger l’archive/})
    ).toHaveAttribute('href', `/api/data-export/${GEN}`)
    expect(
      within(card).getByRole('button', {name: 'Lancer un nouvel export'})
    ).toBeEnabled()
    expect(
      within(card).getByText('L’archive actuelle sera supprimée au lancement.')
    ).toBeInTheDocument()
  })

  it('C · une archive de plus d’un Go s’écrit en Go', async () => {
    await renderPage({
      ...base,
      status: 'ready',
      readyAt: new Date('2026-12-09T13:51:00.000Z'),
      expiresAt: new Date('2026-12-16T13:51:00.000Z'),
      byteSize: 1_500_000_000,
    })

    expect(within(statusCard()).getByText('1,5 Go')).toBeInTheDocument()
  })

  it('D · en échec : badge, date d’échec, alerte et « Relancer un export »', async () => {
    await renderPage({
      ...base,
      status: 'failed',
      failedAt: new Date('2026-12-09T13:40:00.000Z'),
    })

    const card = statusCard()
    expect(within(card).getByText('En échec')).toBeInTheDocument()
    expect(within(card).getByText('Échec le')).toBeInTheDocument()
    expect(within(card).getByText('09/12/2026 à 14:40')).toBeInTheDocument()
    expect(within(card).getByRole('alert')).toHaveTextContent(
      'L’export n’a pas pu être préparé.'
    )
    expect(
      within(card).getByRole('button', {name: 'Relancer un export'})
    ).toBeEnabled()
  })

  it('expirée : badge, phrase datée, « Lancer un export », aucun lien', async () => {
    await renderPage({
      ...base,
      status: 'expired',
      readyAt: new Date('2026-12-09T13:51:00.000Z'),
      expiresAt: new Date('2026-12-16T13:51:00.000Z'),
      byteSize: 1000,
    })

    const card = statusCard()
    expect(within(card).getByText('Expirée')).toBeInTheDocument()
    expect(
      within(card).getByText('L’archive du 09/12/2026 a été supprimée.')
    ).toBeInTheDocument()
    expect(within(card).queryByRole('link')).not.toBeInTheDocument()
    expect(
      within(card).getByRole('button', {name: 'Lancer un export'})
    ).toBeEnabled()
  })

  it('B · au lancement : l’alerte « Export demandé. » en tête', async () => {
    vi.mocked(requestDataExportAction).mockResolvedValue({status: 'requested'})
    await renderPage({status: 'none'})

    fireEvent.click(screen.getByRole('button', {name: 'Lancer un export'}))

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Export demandé.')
    )
    expect(requestDataExportAction).toHaveBeenCalledTimes(1)
  })

  it('lancement refusé : l’alerte d’échec, la carte inchangée', async () => {
    vi.mocked(requestDataExportAction).mockResolvedValue({
      status: 'error',
      message:
        'L’export n’a pas pu être lancé. Aucun export n’a été demandé. Réessayez dans un instant.',
    })
    await renderPage({status: 'none'})

    fireEvent.click(screen.getByRole('button', {name: 'Lancer un export'}))

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'L’export n’a pas pu être lancé.'
      )
    )
    expect(screen.getByText('Aucun export pour l’instant.')).toBeInTheDocument()
  })
})

describe('E · ouverture de la page — squelette de la carte d’état', () => {
  it('est occupé, titré, sans aucun bouton', () => {
    render(<DataExportStatusSkeleton />)

    const card = screen.getByRole('region', {
      name: 'Chargement de l’état de l’export',
    })
    expect(card).toHaveAttribute('aria-busy', 'true')
    expect(within(card).getByText('Votre export')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
