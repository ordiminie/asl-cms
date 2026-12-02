import 'server-only'

import {
  getOrganizationBoardEmailsDao,
  getOrganizationByIdDao,
} from '@/db/repositories/organization-repository'
import {
  listOwnershipPeriodsByParcelsDao,
  listParcelsWithMeterDao,
} from '@/db/repositories/parcel-ownership-repository'
import {
  insertWaterReadingsTxnDao,
  listWaterReadingsByMetersDao,
} from '@/db/repositories/water-reading-repository'
import {withTenant} from '@/db/tenant-scope'
import {associationOriginOf} from '@/lib/better-auth/association-origin'
import {pngLogoUrlOf} from '@/lib/emails/logo-url'
import {PRODUCT_LOCALE} from '@/lib/helper/locale-helper'
import {readCsv} from '@/lib/import/csv-reader'
import {mapWaterReadings} from '@/lib/import/water-readings-mapper'
import {logger} from '@/lib/logger'

import {getAssociationSettingsService} from './association-settings-service'
import {canImportWaterReadings} from './authorization/water-reading-import-authorization'
import {sendWaterReadingsReportEmailService} from './email-service'
import {AuthorizationError} from './errors/authorization-error'
import {ValidationParsedZodError} from './errors/validation-error'
import {
  buildWaterReadingReport,
  decideWaterReadingLines,
} from './rules/water-reading-import-rules'
import {getAccentHue} from './types/domain/association-settings-types'
import {
  ImportFileRefusalConst,
  MEMBER_IMPORT_MAX_LINES,
} from './types/domain/member-import-types'
import {
  AcceptedWaterReadingLine,
  ImportWaterReadingsInput,
  ImportWaterReadingsResult,
  WATER_READINGS_IMPORT_PATH,
  WaterReadingDecision,
  WaterReadingImportContext,
  WaterReadingImportReportDTO,
  WaterReadingLineOutcome,
  WaterReadingPlan,
  WaterReadingReportEmailOutcome,
} from './types/domain/water-reading-import-types'
import {
  importWaterReadingsServiceSchema,
  waterReadingOrganizationIdSchema,
} from './validation/water-reading-import-validation'

/**
 * Import du fichier des releves de compteurs d'eau (s17, ADR 079).
 *
 * Garde en tete (`water.reading.import`, tout le bureau), avant toute lecture
 * du fichier. Le fichier entier est refuse avant toute ecriture s'il est
 * illisible. Puis une lecture du contexte en une transaction, une decision
 * pure par ligne, et une transaction de tenant **par ligne** (ADR 047) : une
 * ligne en echec n'arrete pas les suivantes. Le rapport part par email au
 * Bureau et a la Presidence **hors** des transactions : son echec ne defait
 * pas l'import. Le journal ne recoit que des comptages.
 */

const IMPORT_DENIED =
  'Seuls les rôles choisis par l’association peuvent importer les relevés d’eau'

/** L'utilisateur peut-il importer les releves pour cette association ? */
export const canImportWaterReadingsService = async (
  organizationId: string
): Promise<boolean> => {
  const parsed = waterReadingOrganizationIdSchema.safeParse(organizationId)
  if (!parsed.success) return false

  return canImportWaterReadings(parsed.data)
}

type PlanOutcome =
  | {ok: true; plan: WaterReadingPlan}
  | {ok: false; result: ImportWaterReadingsResult}

/** Lit et mappe le fichier ; refuse le fichier entier avant toute ecriture. */
const planWaterReadingImport = (content: Uint8Array): PlanOutcome => {
  const read = readCsv(content)
  if (!read.ok) {
    return {ok: false, result: {status: 'file_refused', reason: read.reason}}
  }
  if (read.table.records.length > MEMBER_IMPORT_MAX_LINES) {
    return {
      ok: false,
      result: {
        status: 'file_refused',
        reason: ImportFileRefusalConst.TOO_MANY_LINES,
        maxLines: MEMBER_IMPORT_MAX_LINES,
      },
    }
  }
  const mapped = mapWaterReadings(read.table)
  if (!mapped.ok) {
    return {
      ok: false,
      result: {
        status: 'file_refused',
        reason: ImportFileRefusalConst.MISSING_COLUMNS,
        missingColumns: mapped.missingColumns,
      },
    }
  }
  return {ok: true, plan: mapped.plan}
}

const meterKeyOf = (meterNumber: string): string =>
  meterNumber.trim().toUpperCase()

/** Parcelles, releves et periodes utiles au fichier, en une transaction. */
const readContext = (
  organizationId: string,
  plan: WaterReadingPlan
): Promise<WaterReadingImportContext> =>
  withTenant(organizationId, async () => {
    const meters = [...new Set(plan.lines.map((line) => line.meterNumber))]
    const wanted = new Set(meters)
    const parcels = (await listParcelsWithMeterDao()).filter((parcel) =>
      wanted.has(meterKeyOf(parcel.meterNumber))
    )
    const [storedReadings, periods] = await Promise.all([
      listWaterReadingsByMetersDao(meters),
      listOwnershipPeriodsByParcelsDao(parcels.map((parcel) => parcel.id)),
    ])
    return {parcels, storedReadings, periods}
  })

/** Ecrit les releves manquants d'une ligne, dans sa propre transaction. */
const writeLine = async (
  organizationId: string,
  line: AcceptedWaterReadingLine
): Promise<WaterReadingLineOutcome> => {
  if (line.toWrite.length === 0) {
    return {line: line.line, status: 'written', recorded: 0}
  }
  try {
    const recorded = await withTenant(organizationId, () =>
      insertWaterReadingsTxnDao(
        line.toWrite.map((reading) => ({
          organizationId,
          parcelId: line.parcelId,
          meterNumber: line.meterNumber,
          readOn: reading.readOn,
          indexValue: reading.indexValue,
          isEstimated: reading.isEstimated,
        }))
      )
    )
    return {line: line.line, status: 'written', recorded}
  } catch {
    return {line: line.line, status: 'failed'}
  }
}

const writeLines = async (
  organizationId: string,
  decision: WaterReadingDecision
): Promise<WaterReadingLineOutcome[]> => {
  const outcomes: WaterReadingLineOutcome[] = []
  for (const line of decision.accepted) {
    outcomes.push(await writeLine(organizationId, line))
  }
  return outcomes
}

/** L'issue de l'envoi : un report l'emporte, date la plus tardive. */
const emailOutcomeOf = (
  results: Awaited<ReturnType<typeof sendWaterReadingsReportEmailService>>,
  recipients: number
): WaterReadingReportEmailOutcome => {
  const until = results
    .flatMap((result) => (result.status === 'deferred' ? [result.until] : []))
    .sort()
    .at(-1)
  return until
    ? {status: 'deferred', until, recipients}
    : {status: 'sent', recipients}
}

/**
 * Envoie le rapport au Bureau et a la Presidence, hors des transactions. Un
 * echec est rendu, jamais leve : l'import est fait.
 */
const sendReport = async (
  organizationId: string,
  fileName: string,
  importedAt: Date,
  report: WaterReadingImportReportDTO
): Promise<WaterReadingReportEmailOutcome> => {
  try {
    const recipients = await getOrganizationBoardEmailsDao(organizationId)
    if (recipients.length === 0) return {status: 'no_recipient'}
    const [organization, settings] = await Promise.all([
      getOrganizationByIdDao(organizationId),
      getAssociationSettingsService(organizationId),
    ])
    const origin = associationOriginOf(organization?.domain)
    if (!organization || !origin) return {status: 'failed'}
    const logoUrl = pngLogoUrlOf(organization.identityLogoKey, origin)
    const results = await sendWaterReadingsReportEmailService({
      organizationId,
      recipients,
      locale: PRODUCT_LOCALE,
      association: {
        name: organization.name,
        hue: getAccentHue(settings),
        ...(logoUrl ? {logoUrl} : {}),
      },
      fileName,
      importedAt,
      report,
      importUrl: `${origin}${WATER_READINGS_IMPORT_PATH}`,
    })
    return emailOutcomeOf(results, recipients.length)
  } catch {
    logger.error('[WATER-READING-IMPORT-SERVICE] Rapport non envoyé')
    return {status: 'failed'}
  }
}

/**
 * Importe les releves du fichier pour l'association du domaine (criteres 1
 * a 5). Relancer le meme fichier ne cree aucun doublon : la cle
 * `(compteur, date)` reconnait un releve deja enregistre.
 */
export const importWaterReadingsService = async (
  input: ImportWaterReadingsInput
): Promise<ImportWaterReadingsResult> => {
  const parsed = importWaterReadingsServiceSchema.safeParse(input)
  if (!parsed.success) {
    throw new ValidationParsedZodError(parsed.error)
  }
  const {organizationId, content, fileName} = parsed.data
  if (!(await canImportWaterReadings(organizationId))) {
    throw new AuthorizationError(IMPORT_DENIED)
  }

  const planned = planWaterReadingImport(content)
  if (!planned.ok) return planned.result

  const importedAt = new Date()
  const context = await readContext(organizationId, planned.plan)
  const decision = decideWaterReadingLines(planned.plan.lines, context)
  const outcomes = await writeLines(organizationId, decision)
  const report = buildWaterReadingReport(planned.plan, decision, outcomes)
  const email = await sendReport(organizationId, fileName, importedAt, report)

  logger.info('[WATER-READING-IMPORT-SERVICE] Import terminé', {
    linesRead: report.linesRead,
    linesImported: report.linesImported,
    linesRejected: report.linesRejected,
    readingsRecorded: report.readingsRecorded,
    readingsAlreadyPresent: report.readingsAlreadyPresent,
    email: email.status,
  })
  return {status: 'imported', report, email}
}
