import {open, rm} from 'node:fs/promises'
import path from 'node:path'
import type {Readable} from 'node:stream'

import {env} from '@/env'

/**
 * Lieu des archives d'export (s38, ADR 085 §3) : `DATA_EXPORT_ROOT`, hors de
 * `LOCAL_STORAGE_ROOT` et des sauvegardes. Le chemin est **déduit**, jamais
 * stocké : `{racine}/{organisation}/{génération}.zip`, les deux segments
 * validés comme UUID et confinés sous la racine.
 */

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const assertUuid = (value: string, label: string): void => {
  if (!UUID_PATTERN.test(value)) {
    throw new Error(`Identifiant d'export invalide (${label})`)
  }
}

/** Le chemin de l'archive d'une génération. */
export const dataExportArchivePathOf = (
  organizationId: string,
  generationId: string,
  root: string = env.DATA_EXPORT_ROOT
): string => {
  assertUuid(organizationId, 'organisation')
  assertUuid(generationId, 'génération')
  const base = path.resolve(root)
  const target = path.resolve(base, organizationId, `${generationId}.zip`)
  if (!target.startsWith(`${base}${path.sep}`)) {
    throw new Error("Chemin d'archive hors de la racine des exports")
  }
  return target
}

export type DataExportArchive = {stream: Readable; byteSize: number}

const isMissing = (error: unknown) =>
  (error as NodeJS.ErrnoException)?.code === 'ENOENT'

/** Ouvre l'archive en flux, avec sa taille ; `null` si elle est absente. */
export const openDataExportArchive = async (
  organizationId: string,
  generationId: string,
  root: string = env.DATA_EXPORT_ROOT
): Promise<DataExportArchive | null> => {
  const target = dataExportArchivePathOf(organizationId, generationId, root)
  try {
    const handle = await open(target, 'r')
    const {size} = await handle.stat()
    return {stream: handle.createReadStream(), byteSize: size}
  } catch (error) {
    if (isMissing(error)) return null
    throw error
  }
}

/** Efface l'archive et sa partie éventuelle ; sans effet si absentes. */
export const deleteDataExportArchive = async (
  organizationId: string,
  generationId: string,
  root: string = env.DATA_EXPORT_ROOT
): Promise<void> => {
  const target = dataExportArchivePathOf(organizationId, generationId, root)
  await rm(target, {force: true})
  await rm(`${target}.part`, {force: true})
}

const MEMBER_COPIES_DIRECTORY = 'member-copies'

/**
 * Le chemin de l'archive d'une copie de membre (s40, choix 8) :
 * `{racine}/{organisation}/member-copies/{copie}.zip`, sous-répertoire
 * dédié, séparé structurellement des archives d'association. Mêmes gardes
 * UUID et même confinement.
 */
export const memberDataCopyArchivePathOf = (
  organizationId: string,
  copyId: string,
  root: string = env.DATA_EXPORT_ROOT
): string => {
  assertUuid(organizationId, 'organisation')
  assertUuid(copyId, 'copie')
  const base = path.resolve(root, organizationId, MEMBER_COPIES_DIRECTORY)
  const target = path.resolve(base, `${copyId}.zip`)
  if (!target.startsWith(`${base}${path.sep}`)) {
    throw new Error("Chemin d'archive hors de la racine des copies")
  }
  return target
}

/** Ouvre la copie en flux, avec sa taille ; `null` si elle est absente. */
export const openMemberDataCopyArchive = async (
  organizationId: string,
  copyId: string,
  root: string = env.DATA_EXPORT_ROOT
): Promise<DataExportArchive | null> => {
  const target = memberDataCopyArchivePathOf(organizationId, copyId, root)
  try {
    const handle = await open(target, 'r')
    const {size} = await handle.stat()
    return {stream: handle.createReadStream(), byteSize: size}
  } catch (error) {
    if (isMissing(error)) return null
    throw error
  }
}

/** Efface la copie et sa partie éventuelle ; sans effet si absentes. */
export const deleteMemberDataCopyArchive = async (
  organizationId: string,
  copyId: string,
  root: string = env.DATA_EXPORT_ROOT
): Promise<void> => {
  const target = memberDataCopyArchivePathOf(organizationId, copyId, root)
  await rm(target, {force: true})
  await rm(`${target}.part`, {force: true})
}
