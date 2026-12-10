/**
 * Le résultat des actions de demande et de relance d'une copie (s40), rendu
 * à la carte : jamais une exception vers l'interface.
 */
export type MemberDataCopyActionResult =
  | {status: 'requested'}
  | {status: 'already_running'; message: string}
  | {status: 'error'; message: string}
