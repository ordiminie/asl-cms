import {createWriteStream} from 'node:fs'
import {mkdir, rename, rm, stat} from 'node:fs/promises'
import path from 'node:path'
import type {Readable} from 'node:stream'
import {finished} from 'node:stream/promises'

import {ZipFile} from 'yazl'

/**
 * Adaptateur fonctionnel de l'archive ZIP de l'export (s38, ADR 085 §1, §4) :
 * `yazl` derrière des fonctions. Écriture en flux dans `{cible}.part`, une
 * entrée à la fois, chaque source tirée à la demande ; fermeture = renommage
 * en archive finale ; échec = partie effacée. ZIP64 automatique. Réutilisé
 * par s40.
 */

/** Ouvre la source d'une entrée au moment où l'archive est prête à la lire. */
export type ZipEntrySource = () => Readable | Promise<Readable>

export type ZipArchiveWriter = {
  /** Ajoute une entrée ; se résout quand sa source est entièrement lue. */
  addEntry: (entryPath: string, open: ZipEntrySource) => Promise<void>
  /** Termine l'archive, la renomme et rend sa taille en octets. */
  close: () => Promise<number>
  /** Abandonne : la partie écrite est effacée, aucune archive ne reste. */
  abort: () => Promise<void>
}

/** Déjà compressés : stockés tels quels, moins de CPU sur 2 vCPU. */
const STORED_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.ico',
  '.zip',
])

const shouldCompress = (entryPath: string): boolean =>
  !STORED_EXTENSIONS.has(path.extname(entryPath).toLowerCase())

const toError = (error: unknown): Error =>
  error instanceof Error ? error : new Error(String(error))

/** Ouvre l'écriture d'une archive vers `targetPath` (via `.part`). */
export const openZipArchiveWriter = async (
  targetPath: string
): Promise<ZipArchiveWriter> => {
  const partPath = `${targetPath}.part`
  await mkdir(path.dirname(targetPath), {recursive: true})

  const zip = new ZipFile()
  const output = createWriteStream(partPath)
  let failure: Error | null = null
  zip.on('error', (error: unknown) => {
    failure = toError(error)
  })
  output.on('error', (error) => {
    failure = toError(error)
  })
  zip.outputStream.pipe(output)

  const addEntry = (entryPath: string, open: ZipEntrySource): Promise<void> =>
    new Promise((resolve, reject) => {
      if (failure) {
        reject(failure)
        return
      }
      zip.addReadStreamLazy(
        entryPath,
        {compress: shouldCompress(entryPath)},
        (callback) => {
          const provide = async (): Promise<void> => {
            try {
              const stream = await open()
              stream.once('end', () => resolve())
              stream.once('error', (error) => reject(toError(error)))
              callback(null, stream)
            } catch (error) {
              reject(toError(error))
              callback(toError(error), undefined as unknown as Readable)
            }
          }
          void provide()
        }
      )
    })

  const close = async (): Promise<number> => {
    if (failure) throw failure
    zip.end()
    await finished(output)
    if (failure) throw failure
    await rename(partPath, targetPath)
    return (await stat(targetPath)).size
  }

  const abort = async (): Promise<void> => {
    zip.outputStream.unpipe(output)
    if (!output.closed) {
      const closed = new Promise((resolve) => output.once('close', resolve))
      output.destroy()
      await closed
    }
    await rm(partPath, {force: true})
  }

  return {addEntry, close, abort}
}
