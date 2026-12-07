import type {VoirieItemKind} from '../types/domain/voirie-types'

/**
 * Regles pures de la voirie (s34, ADR 082) : les deux sections de la page et
 * le controle d'un ordre recu. Sans acces base ni session.
 */

type KindedItem = {id: string; kind: VoirieItemKind}

/**
 * Range les elements en deux listes, chemins puis portails, chacune dans
 * l'ordre recu (celui du bureau, lu par rang).
 */
export const groupVoirieItemsByKind = <T extends KindedItem>(
  items: readonly T[]
): {paths: T[]; gates: T[]} => ({
  paths: items.filter((item) => item.kind === 'path'),
  gates: items.filter((item) => item.kind === 'gate'),
})

/**
 * Un ordre recu n'est ecrit que s'il est **exactement** l'ensemble des
 * elements de ce type de l'association : ni oubli, ni element de l'autre liste,
 * ni element etranger, ni doublon.
 */
export const isExactOrderOfKind = (
  items: readonly KindedItem[],
  kind: VoirieItemKind,
  orderedIds: readonly string[]
): boolean => {
  const expected = new Set(
    items.filter((item) => item.kind === kind).map((item) => item.id)
  )
  const received = new Set(orderedIds)
  return (
    received.size === orderedIds.length &&
    received.size === expected.size &&
    orderedIds.every((id) => expected.has(id))
  )
}
