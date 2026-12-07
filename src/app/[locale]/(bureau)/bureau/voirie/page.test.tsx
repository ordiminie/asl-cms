import {ReactElement} from 'react'
import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({push: vi.fn(), refresh: vi.fn()}),
}))
vi.mock('next-intl/server', async () => {
  const actual =
    await vi.importActual<typeof import('next-intl/server')>('next-intl/server')

  return {...actual, setRequestLocale: vi.fn()}
})
vi.mock('@/app/dal/tenant-dal', () => ({requireEnabledModuleDal: vi.fn()}))
vi.mock('@/app/dal/voirie-dal', () => ({
  canManageCurrentVoirieDal: vi.fn(),
  getVoirieForBureauDal: vi.fn(),
}))
vi.mock('./actions', () => ({
  reorderVoirieItemsAction: vi.fn(),
  replaceVoiriePlanAction: vi.fn(),
}))

import {render, screen, within} from '@/__tests__/customRender'
import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import {
  canManageCurrentVoirieDal,
  getVoirieForBureauDal,
} from '@/app/dal/voirie-dal'
import {CONTENT_FILE_MAX_BYTES} from '@/services/types/domain/content-file-types'
import type {
  BureauVoirieDTO,
  BureauVoirieItemDTO,
} from '@/services/types/domain/voirie-types'
import {formatFileWeight} from '@/services/types/domain/water-analysis-types'

import BureauVoiriePage from './page'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'

const item = (
  id: string,
  kind: 'path' | 'gate',
  rank: number,
  name: string,
  overrides: Partial<BureauVoirieItemDTO> = {}
): BureauVoirieItemDTO => ({
  id,
  kind,
  rank,
  name,
  statusId: 's1',
  statusName: 'Bon état',
  message: null,
  ...overrides,
})

const fullVoirie = (): BureauVoirieDTO => ({
  plan: {
    url: '/api/files/org/voirie/org/plan-a.png',
    format: 'png',
    byteSize: 1_887_437,
    uploadedAt: new Date('2026-12-02T10:00:00Z'),
  },
  paths: [
    item('p1', 'path', 0, 'Allée des Mésanges'),
    item('p2', 'path', 1, 'Chemin du Moulin-Bas', {
      statusName: 'Travaux en cours',
      message: 'Reprise de l enrobé.',
    }),
    item('p3', 'path', 2, 'Impasse des Fougères', {statusName: 'À réparer'}),
  ],
  gates: [item('g1', 'gate', 0, 'Portail de l aire de jeux')],
})

const renderPage = async (
  searchParams: Record<string, string> = {}
): Promise<void> => {
  const element = (await BureauVoiriePage({
    params: Promise.resolve({locale: 'fr'}),
    searchParams: Promise.resolve(searchParams),
  })) as ReactElement<{children: ReactElement}>
  const section = element.props.children
  const type = section.type as (props: unknown) => Promise<ReactElement>

  render(await type(section.props))
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireEnabledModuleDal).mockResolvedValue({
    id: TENANT_ID,
    name: 'Rives Vertes',
  } as never)
  vi.mocked(canManageCurrentVoirieDal).mockResolvedValue(true)
  vi.mocked(getVoirieForBureauDal).mockResolvedValue(fullVoirie())
})

describe('/bureau/voirie — écran C (s34)', () => {
  it('C1 : titre, barre d outils, carte du plan puis deux listes ordonnables', async () => {
    await renderPage()

    expect(
      screen.getByRole('heading', {level: 1, name: 'Voirie'})
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', {name: 'Gérer les statuts'})
    ).toHaveAttribute('href', '/bureau/voirie/statuts')
    expect(
      screen.getByRole('link', {name: 'Ajouter un chemin ou un portail'})
    ).toHaveAttribute('href', '/bureau/voirie/nouveau')
    expect(
      screen
        .getAllByRole('heading', {level: 2})
        .map((heading) => heading.textContent)
    ).toEqual(['Plan des voiries', 'Chemins (3)', 'Portails (1)'])
    expect(getVoirieForBureauDal).toHaveBeenCalledWith(TENANT_ID)
  })

  it('montre le plan déposé : date, format et poids, alt déduit', async () => {
    await renderPage()

    expect(
      screen.getByText('Déposé le 02/12/2026 · PNG · 1,8 Mo')
    ).toBeInTheDocument()
    expect(
      screen.getByRole('img', {name: 'Plan des voiries de Rives Vertes'})
    ).toHaveAttribute('src', '/api/files/org/voirie/org/plan-a.png')
    expect(
      screen.getByRole('button', {name: /Remplacer le plan|Choisir un fichier/})
    ).toBeInTheDocument()
  })

  it('écrit la consigne du plan avec la limite réellement appliquée', async () => {
    await renderPage()

    const limit = formatFileWeight(CONTENT_FILE_MAX_BYTES.image)
    expect(limit).toBe('5 Mo')
    expect(
      screen.getByText(`PNG, JPEG ou WebP, ${limit} au plus.`, {exact: false})
    ).toBeInTheDocument()
  })

  it('chaque liste a ses lignes, rang écrit, badge, et « Modifier »', async () => {
    await renderPage()

    const paths = screen.getByRole('region', {name: 'Chemins (3)'})
    expect(within(paths).getByText('Chemin du Moulin-Bas')).toBeInTheDocument()
    expect(within(paths).getByText('Travaux en cours')).toBeInTheDocument()
    expect(within(paths).getByText('2 sur 3')).toBeInTheDocument()
    expect(
      within(paths)
        .getAllByRole('link', {name: /Modifier/})
        .map((link) => link.getAttribute('href'))
    ).toEqual(['/bureau/voirie/p1', '/bureau/voirie/p2', '/bureau/voirie/p3'])

    const gates = screen.getByRole('region', {name: 'Portails (1)'})
    expect(
      within(gates).queryByText('Chemin du Moulin-Bas')
    ).not.toBeInTheDocument()
  })

  it('C2 : vide, chaque carte dit ce qui manque', async () => {
    vi.mocked(getVoirieForBureauDal).mockResolvedValue({
      plan: null,
      paths: [],
      gates: [],
    })

    await renderPage()

    expect(
      screen.getByText(
        "Aucun plan déposé. La page publique n'en montre pas tant que vous n'en avez pas déposé un."
      )
    ).toBeInTheDocument()
    expect(screen.getByText("Aucun chemin pour l'instant.")).toBeInTheDocument()
    expect(
      screen.getByText("Aucun portail pour l'instant.")
    ).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('retour du formulaire : alerte de succès avec statut et position', async () => {
    await renderPage({enregistre: 'p3'})

    const alert = screen
      .getAllByRole('status')
      .find((element) => element.textContent?.includes('enregistré'))
    expect(alert).toBeDefined()
    expect(alert).toHaveTextContent('« Impasse des Fougères » enregistré')
    expect(alert).toHaveTextContent('statut « À réparer »')
    expect(alert).toHaveTextContent('en position 3 sur 3 des chemins')
  })

  it('un élément introuvable au retour : alerte destructive', async () => {
    await renderPage({statut: 'introuvable'})

    expect(
      screen.getByText("Ce chemin ou ce portail n'existe plus.")
    ).toBeInTheDocument()
  })

  it('refus s59 : sans le droit, écran de refus, aucune lecture', async () => {
    vi.mocked(canManageCurrentVoirieDal).mockResolvedValue(false)

    await renderPage()

    expect(getVoirieForBureauDal).not.toHaveBeenCalled()
    expect(
      screen.queryByRole('heading', {level: 1, name: 'Voirie'})
    ).not.toBeInTheDocument()
  })

  it('module inactif : introuvable avant toute lecture', async () => {
    vi.mocked(requireEnabledModuleDal).mockRejectedValue(
      new Error('NEXT_NOT_FOUND')
    )

    await expect(renderPage()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(requireEnabledModuleDal).toHaveBeenCalledWith('voirie')
    expect(canManageCurrentVoirieDal).not.toHaveBeenCalled()
    expect(getVoirieForBureauDal).not.toHaveBeenCalled()
  })
})
