import fs from 'node:fs'
import path from 'node:path'

import {describe, expect, it} from 'vitest'

/**
 * Garde du module `annonces` (ADR 010, ADR 081) : tout `page.tsx` et tout
 * `actions.ts` des routes du module appelle `requireEnabledModuleDal` avant
 * le reste. `canPerformAction` ignore le module : l'oubli de cette garde
 * laisserait le module atteignable une fois désactivé. Les fichiers de s35b
 * y tombent d'eux-mêmes.
 */

const LOCALE_DIR = path.resolve(import.meta.dirname)
const MODULE_ROUTE_DIRS = [
  path.join(LOCALE_DIR, '(app)/dashboard/annonces'),
  path.join(LOCALE_DIR, '(bureau)/bureau/annonces'),
]
const GUARDED_FILES = new Set(['page.tsx', 'actions.ts'])

/** L'appel exact de la garde, la clé du module en littéral. */
export const callsModuleGuard = (source: string): boolean =>
  /requireEnabledModuleDal\(\s*'annonces'\s*\)/.test(source)

const filesUnder = (dir: string): string[] =>
  fs.readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return filesUnder(full)
    return GUARDED_FILES.has(entry.name) ? [full] : []
  })

const guardedFiles = (): string[] => MODULE_ROUTE_DIRS.flatMap(filesUnder)

describe('callsModuleGuard — la règle elle-même', () => {
  it('reconnaît l’appel de la garde du module annonces', () => {
    expect(
      callsModuleGuard("  await requireEnabledModuleDal('annonces')\n")
    ).toBe(true)
  })

  it('échoue quand l’appel est retiré, ou vise un autre module', () => {
    expect(callsModuleGuard("import {requireEnabledModuleDal} from 'x'")).toBe(
      false
    )
    expect(callsModuleGuard("await requireEnabledModuleDal('vote')")).toBe(
      false
    )
    expect(callsModuleGuard('await requireCurrentTenantDal()')).toBe(false)
  })
})

describe('routes du module annonces — garde présente partout', () => {
  it('couvre les pages et les actions de l’espace membre et du bureau', () => {
    const relative = guardedFiles().map((file) =>
      path.relative(LOCALE_DIR, file)
    )

    expect(relative).toEqual(
      expect.arrayContaining([
        path.join('(app)/dashboard/annonces/page.tsx'),
        path.join('(app)/dashboard/annonces/actions.ts'),
        path.join('(app)/dashboard/annonces/nouvelle/page.tsx'),
        path.join('(app)/dashboard/annonces/[id]/corriger/page.tsx'),
        path.join('(bureau)/bureau/annonces/categories/page.tsx'),
        path.join('(bureau)/bureau/annonces/categories/actions.ts'),
      ])
    )
  })

  it("chaque page.tsx et chaque actions.ts appelle requireEnabledModuleDal('annonces')", () => {
    const missing = guardedFiles()
      .filter((file) => !callsModuleGuard(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(LOCALE_DIR, file))

    expect(missing).toEqual([])
  })
})
