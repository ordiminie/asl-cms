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
    getTranslations: async (namespace: string) =>
      Object.assign((key: string) => lookup(namespace, key), {
        rich: (key: string) =>
          lookup(namespace, key).replaceAll(/<\/?strong>/g, ''),
      }),
  }
})
vi.mock('@/app/dal/tenant-dal', () => ({requireCurrentTenantDal: vi.fn()}))
vi.mock('@/app/dal/action-permission-dal', () => ({
  canManageCurrentPermissionsDal: vi.fn(),
  getPermissionMatrixDal: vi.fn(),
}))
vi.mock('./actions', () => ({savePermissionMatrixAction: vi.fn()}))

import {render, screen} from '@/__tests__/customRender'
import {
  canManageCurrentPermissionsDal,
  getPermissionMatrixDal,
} from '@/app/dal/action-permission-dal'
import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {buildPermissionMatrix} from '@/services/rules/action-permission-rules'
import {ACTION_MATRIX} from '@/services/types/domain/action-matrix-types'
import {ACTION_REGISTRY} from '@/services/types/domain/action-registry-types'

import BureauPermissionsPage from './page'

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const TENANT_ID = '11111111-1111-4111-8111-111111111111'

/**
 * Les sections asynchrones de la page (derriere `<Suspense>`) sont resolues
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

const renderPage = async () => {
  const page = await BureauPermissionsPage({
    params: Promise.resolve({locale: 'fr'}),
  })
  render((await resolveTree(page)) as ReactElement)
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireCurrentTenantDal).mockResolvedValue({id: TENANT_ID} as never)
  vi.mocked(getPermissionMatrixDal).mockResolvedValue({
    groups: buildPermissionMatrix(ACTION_REGISTRY, ACTION_MATRIX, [], []),
    viewerRole: 'owner',
  })
})

describe('/bureau/droits (s37b)', () => {
  it('la presidente voit la matrice de son association', async () => {
    vi.mocked(canManageCurrentPermissionsDal).mockResolvedValue(true)

    await renderPage()

    expect(
      screen.getByRole('heading', {level: 1, name: 'Droits par rôle'})
    ).toBeInTheDocument()
    expect(getPermissionMatrixDal).toHaveBeenCalledWith(TENANT_ID)
    expect(screen.getAllByRole('rowheader')).toHaveLength(25)
    expect(
      screen.getByRole('button', {name: 'Enregistrer les droits'})
    ).toBeDisabled()
  })

  it('H : sans le droit, le refus sans aucune donnee de matrice', async () => {
    vi.mocked(canManageCurrentPermissionsDal).mockResolvedValue(false)

    await renderPage()

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Cette page ne vous est pas accessible',
      })
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        /Le réglage des droits par rôle ne vous est pas ouvert. Pour qu’un droit vous soit ouvert, adressez-vous à la présidence de l’association./
      )
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', {name: 'Revenir aux pages'})
    ).toHaveAttribute('href', '/bureau/pages')
    expect(getPermissionMatrixDal).not.toHaveBeenCalled()
    expect(screen.queryByRole('table')).toBeNull()
  })
})
