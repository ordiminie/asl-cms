import 'server-only'

import {cache} from 'react'

import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {logger} from '@/lib/logger'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {
  getMyIncidentReportsService,
  getMyReportIdentityService,
} from '@/services/facades/incident-report-service-facade'
import {
  getMyContactService,
  getMyInvoicesService,
  getMyLandsService,
  getMyWaterConsumptionService,
  isPlainMemberOfService,
} from '@/services/facades/member-space-service-facade'
import {getMyEmailsService} from '@/services/facades/my-email-service-facade'
import {
  MyIncidentReportDTO,
  MyReportIdentityDTO,
} from '@/services/types/domain/incident-report-types'
import type {MyEmailsDTO} from '@/services/types/domain/member-email-types'
import {
  MyContactDTO,
  MyInvoicesDTO,
  MyLandsDTO,
  MyWaterConsumptionDTO,
} from '@/services/types/domain/member-space-types'

/**
 * Espace membre (s12d). **Aucun `'use cache'`** : donnees par utilisateur,
 * streamees derriere un `<Suspense>`, jamais tirees du cache prive du
 * navigateur (ADR 038). `cache()` dedoublonne dans la requete.
 */

/** « Mes terrains » du compte connecte, sur l'association du domaine (s53). */
export const getMyLandsDal = cache(
  async (): Promise<MyLandsDTO | undefined> => {
    const tenant = await requireCurrentTenantDal()
    return getMyLandsService(tenant.id)
  }
)

/** Le compte connecte est-il un simple membre de l'association du domaine ? */
export const isPlainMemberOfCurrentAssociationDal = cache(
  async (): Promise<boolean> => {
    const tenant = await requireCurrentTenantDal()
    return isPlainMemberOfService(tenant.id)
  }
)

/** « Mes coordonnees » du compte connecte, sur l'association du domaine (s16). */
export const getMyContactDal = cache(
  async (): Promise<MyContactDTO | undefined> => {
    const tenant = await requireCurrentTenantDal()
    return getMyContactService(tenant.id)
  }
)

/**
 * « Mes signalements » du compte connecte, sur l'association du domaine
 * (s22). Sans cache : le statut change par le bureau se voit a la lecture
 * suivante (critere 4).
 */
export const getMyIncidentReportsDal = cache(
  async (): Promise<MyIncidentReportDTO[] | undefined> => {
    const tenant = await requireCurrentTenantDal()
    return getMyIncidentReportsService(tenant.id)
  }
)

/** Ce que le bureau recevra du declarant connecte (s22). */
export const getMyReportIdentityDal = cache(
  async (): Promise<MyReportIdentityDTO | undefined> => {
    const tenant = await requireCurrentTenantDal()
    return getMyReportIdentityService(tenant.id)
  }
)

/**
 * « Mes adresses email » du compte connecte, sur l'association du domaine
 * (s54). Sans cache : une adresse confirmee se voit a la lecture suivante.
 */
export const getMyEmailsDal = cache(
  async (): Promise<MyEmailsDTO | undefined> => {
    const tenant = await requireCurrentTenantDal()
    return getMyEmailsService(tenant.id)
  }
)

/**
 * « Mes factures » du compte connecte, sur l'association du domaine (s19).
 * Sans cache : une facture saisie par le bureau se voit a la lecture suivante.
 */
export const getMyInvoicesDal = cache(
  async (): Promise<MyInvoicesDTO | undefined> => {
    const tenant = await requireCurrentTenantDal()
    return getMyInvoicesService(tenant.id)
  }
)

/**
 * « Ma consommation d'eau » du compte connecte, sur l'association du domaine
 * (s18). Sans cache : un import du bureau se voit a la lecture suivante. Une
 * erreur inattendue rend « indisponible » (1f) pour que la carte echoue
 * seule ; elle est journalisee par sa classe, sans donnee. Un refus
 * d'autorisation repart tel quel.
 */
export const getMyWaterConsumptionDal = cache(
  async (): Promise<MyWaterConsumptionDTO | undefined> => {
    const tenant = await requireCurrentTenantDal()
    try {
      return await getMyWaterConsumptionService(tenant.id)
    } catch (error) {
      if (error instanceof AuthorizationError) throw error
      logger.error('[MEMBER-SPACE] Lecture des releves impossible', {
        error: error instanceof Error ? error.name : 'unknown',
      })
      return {status: 'unavailable'}
    }
  }
)
