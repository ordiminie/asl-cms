import {readdirSync, readFileSync} from 'node:fs'
import path from 'node:path'

import {describe, expect, it} from 'vitest'

/**
 * Garde contre la rechute (s59) : sans namespace, `BureauAccessDenied` rend le
 * refus de role du layout (« reservee au bureau »). Une page du back-office
 * gardee par une action du registre doit donc toujours lui passer son texte.
 */

const BUREAU_PAGES_DIR = path.join(import.meta.dirname, 'bureau')

function listBureauPages(): string[] {
  return readdirSync(BUREAU_PAGES_DIR, {recursive: true, encoding: 'utf8'})
    .filter((entry) => path.basename(entry) === 'page.tsx')
    .map((entry) => path.join(BUREAU_PAGES_DIR, entry))
}

function listDeniedElements(source: string): string[] {
  return [...source.matchAll(/<BureauAccessDenied\b[^>]*\/>/g)].map(
    (match) => match[0]
  )
}

describe('pages du back-office — refus d’une action du registre (s59)', () => {
  const pages = listBureauPages()
  const rendered = pages.flatMap((page) =>
    listDeniedElements(readFileSync(page, 'utf8')).map((element) => ({
      page: path.relative(BUREAU_PAGES_DIR, page),
      element,
    }))
  )

  it('parcourt bien les refus rendus par les pages', () => {
    expect(rendered.length).toBeGreaterThanOrEqual(52)
  })

  it('passe un namespace à chaque BureauAccessDenied rendu par une page', () => {
    const withoutNamespace = rendered
      .filter(({element}) => !/\bnamespace=/.test(element))
      .map(({page}) => page)

    expect(withoutNamespace).toEqual([])
  })
})
