import type {ContentFileFormat} from './content-file-types'

/**
 * Types de domaine de la voirie (s34, ADR 082). Ecrits **sans importer le
 * modele Drizzle** (`rule-architecture`) : la presentation ne connait que
 * ceux-ci.
 */

export const VoirieItemKindConst = {
  PATH: 'path',
  GATE: 'gate',
} as const

/** Ordre des sections publiques : chemins, puis portails. */
export const VOIRIE_ITEM_KINDS = [
  VoirieItemKindConst.PATH,
  VoirieItemKindConst.GATE,
] as const

export type VoirieItemKind = (typeof VOIRIE_ITEM_KINDS)[number]

/** Longueur maximale du nom d'un chemin ou d'un portail, apres `trim`. */
export const VOIRIE_ITEM_NAME_MAX_LENGTH = 80

/** Longueur maximale du message facultatif, apres `trim` (retours conserves). */
export const VOIRIE_ITEM_MESSAGE_MAX_LENGTH = 500

/** Emplacement du plan dans sa cle de stockage (ADR 082 §3). */
export const VOIRIE_PLAN_SLOT = 'plan'

/** Un element tel que la page publique l'affiche : ni date, ni rang, ni id de statut. */
export type PublicVoirieItemDTO = {
  id: string
  name: string
  statusName: string
  /** `null` sans message : l'element s'arrete au badge. */
  message: string | null
}

/** Le plan tel que la page publique le montre. */
export type PublicVoiriePlanDTO = {
  url: string
  format: ContentFileFormat
  byteSize: number
}

/** La page publique : le plan s'il existe, puis chemins et portails. */
export type PublicVoirieDTO = {
  plan: PublicVoiriePlanDTO | null
  paths: PublicVoirieItemDTO[]
  gates: PublicVoirieItemDTO[]
}

/** Un element vu par le bureau : son statut et son rang dans sa liste. */
export type BureauVoirieItemDTO = PublicVoirieItemDTO & {
  kind: VoirieItemKind
  statusId: string
  rank: number
}

/** Le plan vu par le bureau : la date de depot en plus. */
export type BureauVoiriePlanDTO = PublicVoiriePlanDTO & {uploadedAt: Date}

/** L'ecran du bureau, dans l'ordre de la page publique. */
export type BureauVoirieDTO = {
  plan: BureauVoiriePlanDTO | null
  paths: BureauVoirieItemDTO[]
  gates: BureauVoirieItemDTO[]
}

/** Ce que le bureau saisit pour creer un chemin ou un portail. */
export type CreateVoirieItemInput = {
  organizationId: string
  kind: VoirieItemKind
  name: string
  statusId: string
  /** Facultatif (arbitrage A3) : vide ou fait d'espaces, il est absent. */
  message?: string | null
}

/** Ce que le bureau saisit pour modifier un element. */
export type UpdateVoirieItemInput = CreateVoirieItemInput & {itemId: string}

/** Un element designe par le bureau. */
export type VoirieItemReferenceInput = {
  organizationId: string
  itemId: string
}

/** L'ordre d'**une** liste, tel que le bureau l'a pose. */
export type ReorderVoirieItemsInput = {
  organizationId: string
  kind: VoirieItemKind
  orderedIds: string[]
}

/**
 * Remplacement du plan. Un refus n'ecrit **rien** : ni fichier, ni ligne ; le
 * poids recu est rendu pour que l'ecran l'ecrive.
 */
export type ReplaceVoiriePlanResult =
  | {status: 'replaced'; plan: BureauVoiriePlanDTO}
  | {status: 'rejected'; reason: 'format'}
  | {status: 'rejected'; reason: 'size'; byteSize: number; maxBytes: number}

/** Un statut propose au formulaire. */
export type VoirieStatusOptionDTO = {
  id: string
  name: string
}
