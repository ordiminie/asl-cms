/**
 * Refus métier de la copie des données d'un membre (s40). Une erreur dédiée
 * plutôt qu'une `NotFoundError` : l'action la traduit en un message explicite.
 */

/** La fiche d'une copie du bureau a été supprimée : la copie ne se relance pas. */
export class MemberDataCopySubjectDeletedError extends Error {
  constructor() {
    super('La fiche de cette copie a été supprimée')
    this.name = 'MemberDataCopySubjectDeletedError'
  }
}
