import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/navigation', () => ({
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
}))
vi.mock('next-intl/server', async () => {
  const messages = (await import('../../../../../messages/fr.json')).default

  const translator =
    (namespace: string) =>
    (key: string, values?: Record<string, string | number>) => {
      const message = [
        ...namespace.split('.'),
        ...key.split('.'),
      ].reduce<unknown>(
        (node, part) => (node as Record<string, unknown>)?.[part],
        messages
      )

      return Object.entries(values ?? {}).reduce<string>(
        (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
        message as string
      )
    }

  return {
    getTranslations: vi.fn(async (options: string | {namespace: string}) =>
      translator(typeof options === 'string' ? options : options.namespace)
    ),
    setRequestLocale: vi.fn(),
  }
})
vi.mock('@/app/dal/tenant-dal', () => ({
  requireEnabledModuleDal: vi.fn(),
}))
vi.mock('@/app/dal/voirie-dal', () => ({
  getPublicVoirieDal: vi.fn(),
}))
vi.mock('@/lib/seo/public-metadata', () => ({
  publicPageMetadata: vi.fn(async () => ({title: 'Voirie'})),
}))

import {render, screen, within} from '@/__tests__/customRender'
import {requireEnabledModuleDal} from '@/app/dal/tenant-dal'
import {getPublicVoirieDal} from '@/app/dal/voirie-dal'
import {publicPageMetadata} from '@/lib/seo/public-metadata'
import {PublicVoirieDTO} from '@/services/types/domain/voirie-types'

import PublicVoiriePage, {generateMetadata} from './page'

const PLAN = {
  url: '/api/files/org-1/voirie/org-1/plan-abc.png',
  format: 'png' as const,
  byteSize: 1_887_437,
}

const fullVoirie = (): PublicVoirieDTO => ({
  plan: PLAN,
  paths: [
    {
      id: 'p1',
      name: 'Allée des Mésanges',
      statusName: 'Bon état',
      message: null,
    },
    {
      id: 'p2',
      name: 'Chemin du Moulin-Bas',
      statusName: 'Travaux en cours',
      message: 'Reprise de l enrobé.\nCirculation alternée.',
    },
  ],
  gates: [
    {
      id: 'g1',
      name: 'Portail de l aire de jeux',
      statusName: 'À remplacer',
      message: 'Portail à remplacer.',
    },
  ],
})

const renderPage = async () =>
  render(await PublicVoiriePage({params: Promise.resolve({locale: 'fr'})}))

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireEnabledModuleDal).mockResolvedValue({
    id: 'org-1',
    name: 'Rives Vertes',
    slug: 'rives-vertes',
    domain: 'localhost',
    enabledModules: ['voirie'],
    logoKey: null,
    faviconKey: null,
  })
  vi.mocked(getPublicVoirieDal).mockResolvedValue(fullVoirie())
})

describe('/voirie — page publique (s34, écran B)', () => {
  it('B1 : titre, phrase, plan, chemins puis portails dans l ordre du bureau', async () => {
    await renderPage()

    expect(
      screen.getByRole('heading', {level: 1, name: 'Voirie'})
    ).toBeInTheDocument()
    expect(
      screen
        .getAllByRole('heading', {level: 2})
        .map((heading) => heading.textContent)
    ).toEqual(['Plan des voiries', 'Chemins', 'Portails'])

    const paths = screen.getByRole('region', {name: 'Chemins'})
    expect(
      within(paths)
        .getAllByRole('listitem')
        .map((item) => item.querySelector('h3')?.textContent)
    ).toEqual(['Allée des Mésanges', 'Chemin du Moulin-Bas'])
    expect(within(paths).getByText('Travaux en cours')).toBeInTheDocument()
    const gates = screen.getByRole('region', {name: 'Portails'})
    expect(within(gates).getByText('Portail à remplacer.')).toBeInTheDocument()
    expect(getPublicVoirieDal).toHaveBeenCalledWith('org-1')
  })

  it('montre le plan avec un alt déduit du nom de l association, chargé paresseusement', async () => {
    await renderPage()

    const image = screen.getByRole('img', {
      name: 'Plan des voiries de Rives Vertes',
    })
    expect(image).toHaveAttribute('src', PLAN.url)
    expect(image).toHaveAttribute('loading', 'lazy')
  })

  it('A1 : lien « Ouvrir le plan en taille réelle » vers le fichier, format et poids écrits', async () => {
    await renderPage()

    const link = screen.getByRole('link', {
      name: /Ouvrir le plan en taille réelle/,
    })
    expect(link).toHaveAttribute('href', PLAN.url)
    expect(link).not.toHaveAttribute('target')
    expect(link).toHaveTextContent('(PNG, 1,8 Mo)')
  })

  it('conserve les retours à la ligne d un message', async () => {
    await renderPage()

    const message = screen.getByText(/Reprise de l enrobé/)
    expect(message.textContent).toBe(
      'Reprise de l enrobé.\nCirculation alternée.'
    )
    expect(message).toHaveClass('whitespace-pre-line')
  })

  it('un élément sans message s arrête au badge', async () => {
    await renderPage()

    const item = screen
      .getByRole('heading', {level: 3, name: 'Allée des Mésanges'})
      .closest('li') as HTMLElement
    expect(within(item).getByText('Bon état')).toBeInTheDocument()
    expect(item.querySelector('p')).toBeNull()
  })

  it('n offre ni action, ni date, ni bouton', async () => {
    await renderPage()

    expect(screen.queryAllByRole('button')).toEqual([])
    expect(screen.getAllByRole('link')).toHaveLength(1)
    expect(document.body.textContent).not.toMatch(/\d{2}\/\d{2}\/\d{4}/)
  })

  it('B2 : sans plan, la section du plan n est pas rendue', async () => {
    vi.mocked(getPublicVoirieDal).mockResolvedValue({
      ...fullVoirie(),
      plan: null,
    })

    await renderPage()

    expect(screen.queryByText('Plan des voiries')).not.toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('B2 : sans portail, la section des portails n est pas rendue', async () => {
    vi.mocked(getPublicVoirieDal).mockResolvedValue({
      ...fullVoirie(),
      gates: [],
    })

    await renderPage()

    expect(screen.queryByText('Portails')).not.toBeInTheDocument()
    expect(screen.getByRole('region', {name: 'Chemins'})).toBeInTheDocument()
  })

  it('B2 : rien de publié, une phrase sans action', async () => {
    vi.mocked(getPublicVoirieDal).mockResolvedValue({
      plan: null,
      paths: [],
      gates: [],
    })

    await renderPage()

    expect(
      screen.getByText(
        "L'état des chemins et des portails n'est pas encore publié."
      )
    ).toBeInTheDocument()
    expect(screen.getAllByRole('heading')).toHaveLength(1)
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })
})

describe('/voirie — module désactivé (critère 4, choix 13)', () => {
  beforeEach(() => {
    vi.mocked(requireEnabledModuleDal).mockRejectedValue(
      new Error('NEXT_NOT_FOUND')
    )
  })

  it('la page est introuvable avant toute lecture', async () => {
    await expect(renderPage()).rejects.toThrow('NEXT_NOT_FOUND')

    expect(requireEnabledModuleDal).toHaveBeenCalledWith('voirie')
    expect(getPublicVoirieDal).not.toHaveBeenCalled()
  })

  it('generateMetadata ne produit aucun titre « Voirie »', async () => {
    await expect(
      generateMetadata({params: Promise.resolve({locale: 'fr'})})
    ).rejects.toThrow('NEXT_NOT_FOUND')

    expect(requireEnabledModuleDal).toHaveBeenCalledWith('voirie')
    expect(publicPageMetadata).not.toHaveBeenCalled()
  })
})

describe('/voirie — métadonnées, module actif', () => {
  it('passe par les SEO des pages fixes, au chemin /voirie', async () => {
    const metadata = await generateMetadata({
      params: Promise.resolve({locale: 'fr'}),
    })

    expect(requireEnabledModuleDal).toHaveBeenCalledWith('voirie')
    expect(publicPageMetadata).toHaveBeenCalledWith(expect.any(Function), {
      fallback: {title: 'Voirie'},
    })
    expect(metadata).toEqual({title: 'Voirie'})
  })
})
