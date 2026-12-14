import fs from 'node:fs'
import path from 'node:path'

import {describe, expect, it} from 'vitest'

/**
 * Garde-fou des lecteurs de l'imitateur (s41, ADR 090, decision 3) : pendant
 * une session a la place d'un compte, le SuperAdmin a exactement les droits du
 * compte vu. Chaque fichier qui lit `impersonator` ou `impersonatedBy` est
 * classe ici avec son motif : aucun ne doit donner un droit. Un lecteur
 * nouveau (ou disparu) fait echouer ce test en nommant son fichier : c'est un
 * point d'arret de revue.
 */

type ReaderKind = 'schema' | 'attribution' | 'refusal' | 'display' | 'opening'

const IMPERSONATION_READERS: Record<
  string,
  {kind: ReaderKind; reason: string}
> = {
  'src/db/models/auth-model.ts': {
    kind: 'schema',
    reason: 'colonne `impersonated_by` de la session (Better Auth)',
  },
  'src/services/types/domain/impersonation-types.ts': {
    kind: 'schema',
    reason: 'type `Impersonator` et `effectiveAuthor`',
  },
  'src/services/authentication/auth-service.ts': {
    kind: 'attribution',
    reason:
      '`getActingContext` expose l’imitateur pour l’attribution ; `getAuthUser` ouvre la session sur le compte vu',
  },
  'src/services/campaign-service.ts': {
    kind: 'attribution',
    reason: 'auteur effectif d’une campagne',
  },
  'src/services/incident-report-service.ts': {
    kind: 'attribution',
    reason: 'auteur effectif d’un changement de statut',
  },
  'src/services/member-invitation-campaign-service.ts': {
    kind: 'attribution',
    reason: 'auteur effectif d’une campagne d’invitation',
  },
  'src/services/member-note-service.ts': {
    kind: 'attribution',
    reason: 'auteur effectif d’une note',
  },
  'src/services/member-profile-support.ts': {
    kind: 'attribution',
    reason: 'auteur effectif d’une écriture sur une fiche',
  },
  'src/services/member-role-service.ts': {
    kind: 'attribution',
    reason: 'auteur effectif d’un changement de rôle',
  },
  'src/services/organization-service.ts': {
    kind: 'attribution',
    reason: 'auteur effectif d’un changement de rôle par l’organisation',
  },
  'src/services/association-settings-service.ts': {
    kind: 'refusal',
    reason:
      'réglages réservés fermés pendant la session ; auteur effectif de `updated_by` (ADR 090)',
  },
  'src/services/home-page-service.ts': {
    kind: 'attribution',
    reason: 'auteur effectif de `updated_by` de la page d’accueil (ADR 090)',
  },
  'src/services/site-alert-service.ts': {
    kind: 'attribution',
    reason: 'auteur effectif de `updated_by` du bandeau (ADR 090)',
  },
  'src/services/site-navigation-service.ts': {
    kind: 'attribution',
    reason: 'auteur effectif de `updated_by` du pied de page (ADR 090)',
  },
  'src/services/data-export-service.ts': {
    kind: 'attribution',
    reason: 'auteur effectif de `requested_by_user_id` de l’export (ADR 090)',
  },
  'src/services/member-data-copy-service.ts': {
    kind: 'attribution',
    reason:
      'auteur effectif de la demande et de la remise du bureau ; livraison en ligne non écrite pendant la session (ADR 090)',
  },
  'src/services/action-permission-service.ts': {
    kind: 'attribution',
    reason:
      'auteur effectif de `updated_by` de la matrice des droits (ADR 090)',
  },
  'src/lib/better-auth/impersonation-guard.ts': {
    kind: 'refusal',
    reason: 'écritures sensibles du compte vu refusées',
  },
  'src/components/features/user/action.ts': {
    kind: 'refusal',
    reason: 'action du compte vu refusée pendant la session',
  },
  'src/app/dal/impersonation-dal.ts': {
    kind: 'display',
    reason: 'barre de la session à la place',
  },
  'src/lib/better-auth/association-session-guard.ts': {
    kind: 'opening',
    reason: 'ouverture de la session imitée sur l’association du domaine',
  },
  'src/services/impersonation-service.ts': {
    kind: 'opening',
    reason: 'ouverture et sortie de la session à la place, trace',
  },
}

const ROOT = path.resolve(import.meta.dirname, '../../..')
const READER_PATTERN = /\bimpersonator\b|\bimpersonatedBy\b/

const isTestFile = (file: string) => /\.test\.tsx?$/.test(file)

const sourceFilesUnder = (directory: string): string[] =>
  fs.readdirSync(directory, {withFileTypes: true}).flatMap((entry) => {
    const full = path.join(directory, entry.name)
    if (entry.isDirectory()) return sourceFilesUnder(full)
    return /\.tsx?$/.test(entry.name) && !isTestFile(entry.name) ? [full] : []
  })

let readers: string[] | undefined

/** Lus une fois pour le fichier : `src/` compte plus de mille sources. */
const readersInSources = (): string[] => {
  readers ??= sourceFilesUnder(path.join(ROOT, 'src'))
    .filter((file) => READER_PATTERN.test(fs.readFileSync(file, 'utf8')))
    .map((file) => path.relative(ROOT, file).split(path.sep).join('/'))
    .sort()
  return readers
}

const SCAN_TIMEOUT_MS = 30_000

describe(
  'lecteurs de l’imitateur — registre contre sources (s41, ADR 090)',
  {timeout: SCAN_TIMEOUT_MS},
  () => {
    it('tout fichier qui lit l’imitateur est classé', () => {
      const unclassified = readersInSources().filter(
        (file) => !(file in IMPERSONATION_READERS)
      )

      expect(
        unclassified,
        `Lecteur(s) de impersonator/impersonatedBy non classé(s) : ${unclassified.join(', ')}. ` +
          'Classer dans IMPERSONATION_READERS : aucun ne doit donner un droit pendant la session (ADR 090).'
      ).toEqual([])
    })

    it('tout fichier classé lit encore l’imitateur', () => {
      const current = new Set(readersInSources())
      const stale = Object.keys(IMPERSONATION_READERS).filter(
        (file) => !current.has(file)
      )

      expect(
        stale,
        `Entrée(s) périmée(s) dans IMPERSONATION_READERS : ${stale.join(', ')}`
      ).toEqual([])
    })

    it('tout motif est écrit', () => {
      for (const [file, {reason}] of Object.entries(IMPERSONATION_READERS)) {
        expect(reason.trim(), file).not.toBe('')
      }
    })
  }
)
