import fs from 'node:fs'
import path from 'node:path'

import {describe, expect, it} from 'vitest'

/**
 * Garde du module `voirie` (ADR 010, ADR 082, ADR 083) : tout `page.tsx` et
 * tout `actions.ts` des routes du module — la page publique comme le bureau —
 * appelle `requireEnabledModuleDal('voirie')`. `canPerformAction` ignore le
 * module, et la page publique n'a aucun droit a verifier : l'oubli de cette
 * garde laisserait le module atteignable une fois desactive.
 */

const LOCALE_DIR = path.resolve(import.meta.dirname)
const MODULE_ROUTE_DIRS = [
  path.join(LOCALE_DIR, '(public)/voirie'),
  path.join(LOCALE_DIR, '(bureau)/bureau/voirie'),
]
const GUARDED_FILES = new Set(['page.tsx', 'actions.ts'])

/** L'appel exact de la garde, la cle du module en litteral. */
export const callsVoirieModuleGuard = (source: string): boolean =>
  /requireEnabledModuleDal\(\s*'voirie'\s*\)/.test(source)

const filesUnder = (dir: string): string[] =>
  fs.readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return filesUnder(full)
    return GUARDED_FILES.has(entry.name) ? [full] : []
  })

const guardedFiles = (): string[] => MODULE_ROUTE_DIRS.flatMap(filesUnder)

/** Le corps de `generateMetadata`, jusqu'a la fonction suivante. */
const generateMetadataBody = (source: string): string => {
  const start = source.indexOf('export async function generateMetadata')
  if (start === -1) return ''
  const end = source.indexOf('export default', start)
  return source.slice(start, end === -1 ? undefined : end)
}

describe('callsVoirieModuleGuard — la règle elle-même', () => {
  it('reconnaît l’appel de la garde du module voirie', () => {
    expect(
      callsVoirieModuleGuard("  await requireEnabledModuleDal('voirie')\n")
    ).toBe(true)
  })

  it('échoue quand l’appel est retiré, ou vise un autre module', () => {
    expect(
      callsVoirieModuleGuard("import {requireEnabledModuleDal} from 'x'")
    ).toBe(false)
    expect(
      callsVoirieModuleGuard("await requireEnabledModuleDal('annonces')")
    ).toBe(false)
    expect(callsVoirieModuleGuard('await requireCurrentTenantDal()')).toBe(
      false
    )
  })
})

describe('routes du module voirie — garde présente partout', () => {
  it('couvre la page publique, les pages et les actions du bureau', () => {
    const relative = guardedFiles().map((file) =>
      path.relative(LOCALE_DIR, file)
    )

    expect(relative).toEqual(
      expect.arrayContaining([
        path.join('(public)/voirie/page.tsx'),
        path.join('(bureau)/bureau/voirie/page.tsx'),
        path.join('(bureau)/bureau/voirie/actions.ts'),
        path.join('(bureau)/bureau/voirie/nouveau/page.tsx'),
        path.join('(bureau)/bureau/voirie/[id]/page.tsx'),
        path.join('(bureau)/bureau/voirie/statuts/page.tsx'),
        path.join('(bureau)/bureau/voirie/statuts/actions.ts'),
      ])
    )
  })

  it("chaque page.tsx et chaque actions.ts appelle requireEnabledModuleDal('voirie')", () => {
    const missing = guardedFiles()
      .filter((file) => !callsVoirieModuleGuard(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(LOCALE_DIR, file))

    expect(missing).toEqual([])
  })

  it('generateMetadata de la page publique est gardée aussi (choix 13)', () => {
    const source = fs.readFileSync(
      path.join(LOCALE_DIR, '(public)/voirie/page.tsx'),
      'utf8'
    )

    expect(callsVoirieModuleGuard(generateMetadataBody(source))).toBe(true)
  })
})
