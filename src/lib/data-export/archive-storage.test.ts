import {mkdir, mkdtemp, readdir, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {afterEach, beforeEach, describe, expect, it} from 'vitest'

import {env} from '@/env'

import {
  dataExportArchivePathOf,
  deleteDataExportArchive,
  openDataExportArchive,
} from './archive-storage'

/**
 * Lieu de l'archive d'export (s38, ADR 085 §3) : chemin **déduit** sous
 * `DATA_EXPORT_ROOT`, jamais stocké, identifiants validés comme UUID.
 */

const ORG = '11111111-1111-4111-8111-111111111111'
const GEN = '22222222-2222-4222-8222-222222222222'

let root: string

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'export-root-test-'))
})

afterEach(async () => {
  await rm(root, {recursive: true, force: true})
})

const streamText = async (stream: NodeJS.ReadableStream) => {
  const chunks: Buffer[] = []
  for await (const chunk of stream) chunks.push(Buffer.from(chunk as Buffer))
  return Buffer.concat(chunks).toString('utf8')
}

describe('dataExportArchivePathOf — {racine}/{organisation}/{génération}.zip', () => {
  it('déduit le chemin sous la racine', () => {
    expect(dataExportArchivePathOf(ORG, GEN, root)).toBe(
      path.join(root, ORG, `${GEN}.zip`)
    )
  })

  it.each([
    ['../x', GEN],
    [ORG, '..'],
    [ORG, `${GEN}/../../etc`],
    ['pas-un-uuid', GEN],
    [ORG, 'pas-un-uuid'],
    ['', GEN],
  ])('refuse un identifiant qui n’est pas un UUID (%s, %s)', (org, gen) => {
    expect(() => dataExportArchivePathOf(org, gen, root)).toThrow()
  })

  it('lit la racine dans DATA_EXPORT_ROOT par défaut', () => {
    expect(dataExportArchivePathOf(ORG, GEN)).toBe(
      path.join(path.resolve(env.DATA_EXPORT_ROOT), ORG, `${GEN}.zip`)
    )
  })
})

describe('openDataExportArchive — lecture en flux avec la taille', () => {
  it('ouvre l’archive et rend sa taille', async () => {
    await mkdir(path.join(root, ORG), {recursive: true})
    await writeFile(path.join(root, ORG, `${GEN}.zip`), 'PK-archive')

    const archive = await openDataExportArchive(ORG, GEN, root)

    if (!archive) throw new Error('archive attendue')
    expect(archive.byteSize).toBe('PK-archive'.length)
    expect(await streamText(archive.stream)).toBe('PK-archive')
  })

  it('rend null pour une archive absente', async () => {
    await expect(openDataExportArchive(ORG, GEN, root)).resolves.toBeNull()
  })
})

describe('deleteDataExportArchive — effacement idempotent', () => {
  it('efface l’archive et sa partie, puis ne fait rien la seconde fois', async () => {
    await mkdir(path.join(root, ORG), {recursive: true})
    await writeFile(path.join(root, ORG, `${GEN}.zip`), 'a')
    await writeFile(path.join(root, ORG, `${GEN}.zip.part`), 'b')

    await deleteDataExportArchive(ORG, GEN, root)
    await deleteDataExportArchive(ORG, GEN, root)

    expect(await readdir(path.join(root, ORG))).toEqual([])
  })
})
