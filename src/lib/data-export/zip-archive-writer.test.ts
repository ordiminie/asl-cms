import {mkdtemp, readdir, readFile, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {Readable} from 'node:stream'

import {unzipSync} from 'fflate'
import {afterEach, beforeEach, describe, expect, it} from 'vitest'

import {openZipArchiveWriter} from './zip-archive-writer'

/**
 * Adaptateur ZIP de l'export (s38, ADR 085 §1, §4) : `yazl` derrière des
 * fonctions, écriture en `.part` puis renommage. Relu par `fflate`, en
 * dépendance de développement seulement.
 */

let dir: string

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'zip-archive-test-'))
})

afterEach(async () => {
  await rm(dir, {recursive: true, force: true})
})

/** Les entrées de l'archive et leur méthode (0 : stockée, 8 : compressée). */
const readZip = async (file: string) => {
  const methods: Record<string, number> = {}
  const entries = unzipSync(new Uint8Array(await readFile(file)), {
    filter: (entry) => {
      methods[entry.name] = entry.compression
      return true
    },
  })
  const texts = Object.fromEntries(
    Object.entries(entries).map(([name, bytes]) => [
      name,
      Buffer.from(bytes).toString('utf8'),
    ])
  )
  return {texts, methods}
}

describe('openZipArchiveWriter — archive écrite en flux', () => {
  it('écrit chaque entrée depuis son flux, puis renomme la partie en archive finale', async () => {
    const target = path.join(dir, 'org', 'gen.zip')
    const writer = await openZipArchiveWriter(target)

    await writer.addEntry('README.txt', () => Readable.from(['lisez-moi']))
    await writer.addEntry('tables/news.csv', () =>
      Readable.from(['id;title\r\n', '1;Titre\r\n'.repeat(50)])
    )
    await writer.addEntry('fichiers/doc.pdf', async () =>
      Readable.from([Buffer.from('%PDF-1.7 contenu')])
    )
    const byteSize = await writer.close()

    expect(await readdir(path.dirname(target))).toEqual(['gen.zip'])
    expect(byteSize).toBe((await readFile(target)).length)

    const {texts, methods} = await readZip(target)
    expect(Object.keys(texts).sort()).toEqual([
      'README.txt',
      'fichiers/doc.pdf',
      'tables/news.csv',
    ])
    expect(texts['README.txt']).toBe('lisez-moi')
    expect(texts['tables/news.csv']).toContain('1;Titre')
    expect(texts['fichiers/doc.pdf']).toBe('%PDF-1.7 contenu')
    expect(methods['fichiers/doc.pdf']).toBe(0)
    expect(methods['tables/news.csv']).toBe(8)
  })

  it('ne laisse ni partie ni archive quand une source échoue', async () => {
    const target = path.join(dir, 'org', 'gen.zip')
    const writer = await openZipArchiveWriter(target)

    await writer.addEntry('README.txt', () => Readable.from(['ok']))
    const failing = new Readable({
      read() {
        this.destroy(new Error('lecture impossible'))
      },
    })
    await expect(
      writer.addEntry('tables/news.csv', () => failing)
    ).rejects.toThrow('lecture impossible')
    await writer.abort()

    expect(await readdir(path.dirname(target))).toEqual([])
  })

  it('ne laisse rien quand l’ouverture d’une source échoue', async () => {
    const target = path.join(dir, 'gen.zip')
    const writer = await openZipArchiveWriter(target)

    await expect(
      writer.addEntry('x.csv', async () => {
        throw new Error('ouverture impossible')
      })
    ).rejects.toThrow('ouverture impossible')
    await writer.abort()

    expect(await readdir(dir)).toEqual([])
  })
})
