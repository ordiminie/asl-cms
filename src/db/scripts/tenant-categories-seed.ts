import messages from '../../../messages/fr.json'
import type {CategoryDomain} from '../../services/types/domain/association-category-types'

/**
 * Categories des tenants de test (s10, ADR 028) : de signalement, et les
 * sujets des questions des membres du premier tenant (s23), l'un avec son
 * adresse, l'autre sans (routage exclusif, critere 2).
 *
 * Valeurs fictives, propres a chaque association de test, jamais celles d'un
 * client : les categories d'une vraie association sont saisies par son bureau.
 * L'adresse du responsable forage est portee **par la categorie « Fuite
 * d'eau »** (ADR 028, consequences), plus par un reglage. Marketing Pro a sa
 * propre categorie, pour prouver l'isolation entre deux tenants.
 *
 * Les categories des documents partages (s31, ADR 069) : « Statuts »,
 * « Proces-verbaux », « Ordres du jour » sont des valeurs de seed du premier
 * tenant (ADR 010), jamais des constantes ; Marketing Pro a la sienne.
 *
 * Les categories des documents nominatifs (s32, ADR 073 §9) : « Facture » et
 * « Convocation », valeurs de seed de chaque tenant de test (ADR 010).
 *
 * Les categories des petites annonces (s35a, ADR 081) : celles de TechCorp sont
 * les categories de depart du module, lues dans `messages/fr.json` (la meme
 * source que l'activation) ; Marketing Pro, module inactif, a la sienne pour
 * prouver l'isolation.
 *
 * Les statuts de la voirie (s34, ADR 082) : ceux de TechCorp sont les statuts
 * de depart du module, lus dans `messages/fr.json` ; Marketing Pro, module
 * inactif, a le sien pour prouver l'isolation.
 */
export type TestTenantCategory = {
  organizationSlug: string
  domain: CategoryDomain
  name: string
  routingEmail: string | null
}

export const TEST_TENANT_CATEGORIES: readonly TestTenantCategory[] = [
  {
    organizationSlug: 'techcorp-solutions',
    domain: 'report',
    name: "Fuite d'eau",
    routingEmail: 'forage@techcorp-solutions.test',
  },
  {
    organizationSlug: 'techcorp-solutions',
    domain: 'report',
    name: 'Voirie et chemins',
    routingEmail: null,
  },
  {
    organizationSlug: 'techcorp-solutions',
    domain: 'report',
    name: 'Éclairage',
    routingEmail: null,
  },
  {
    organizationSlug: 'techcorp-solutions',
    domain: 'report',
    name: 'Nuisance',
    routingEmail: null,
  },
  {
    organizationSlug: 'marketing-pro',
    domain: 'report',
    name: 'Portail et clôtures',
    routingEmail: null,
  },
  {
    organizationSlug: 'techcorp-solutions',
    domain: 'question',
    name: 'Factures et cotisation',
    routingEmail: 'tresorerie@techcorp-solutions.test',
  },
  {
    organizationSlug: 'techcorp-solutions',
    domain: 'question',
    name: 'Voirie et portails',
    routingEmail: null,
  },
  {
    organizationSlug: 'techcorp-solutions',
    domain: 'document',
    name: 'Statuts',
    routingEmail: null,
  },
  {
    organizationSlug: 'techcorp-solutions',
    domain: 'document',
    name: 'Procès-verbaux',
    routingEmail: null,
  },
  {
    organizationSlug: 'techcorp-solutions',
    domain: 'document',
    name: 'Ordres du jour',
    routingEmail: null,
  },
  {
    organizationSlug: 'marketing-pro',
    domain: 'document',
    name: 'Comptes rendus',
    routingEmail: null,
  },
  ...['techcorp-solutions', 'marketing-pro'].flatMap((organizationSlug) =>
    ['Facture', 'Convocation'].map((name): TestTenantCategory => ({
      organizationSlug,
      domain: 'member_document',
      name,
      routingEmail: null,
    }))
  ),
  ...messages.ClassifiedAdStartingCategories.names.map(
    (name): TestTenantCategory => ({
      organizationSlug: 'techcorp-solutions',
      domain: 'classified_ad',
      name,
      routingEmail: null,
    })
  ),
  {
    organizationSlug: 'marketing-pro',
    domain: 'classified_ad',
    name: 'Covoiturage',
    routingEmail: null,
  },
  ...messages.VoirieStartingStatuses.names.map((name): TestTenantCategory => ({
    organizationSlug: 'techcorp-solutions',
    domain: 'voirie_status',
    name,
    routingEmail: null,
  })),
  {
    organizationSlug: 'marketing-pro',
    domain: 'voirie_status',
    name: "Fermé pour l'hiver",
    routingEmail: null,
  },
]

/**
 * Chemins et portails des tenants de test (s34, ADR 082, D3). Noms
 * **inventes**, jamais ceux d'un client : la voirie d'une vraie association est
 * saisie par son bureau. Identifiants fixes : le seed est rejouable. Le statut
 * est designe par son nom, resolu parmi les statuts actifs de l'association.
 */
export type TestVoirieItem = {
  id: string
  organizationSlug: string
  kind: 'path' | 'gate'
  name: string
  statusName: string
  message: string | null
  rank: number
}

export const TEST_VOIRIE_ITEMS: readonly TestVoirieItem[] = [
  {
    id: 'a3400000-0000-4000-8000-000000000001',
    organizationSlug: 'techcorp-solutions',
    kind: 'path',
    name: 'Allée des Mésanges',
    statusName: 'Bon état',
    message: null,
    rank: 0,
  },
  {
    id: 'a3400000-0000-4000-8000-000000000002',
    organizationSlug: 'techcorp-solutions',
    kind: 'path',
    name: 'Chemin du Moulin-Bas',
    statusName: 'Travaux en cours',
    message: 'Rénovation prévue le 12 janvier 2027.\nAccès riverains maintenu.',
    rank: 1,
  },
  {
    id: 'a3400000-0000-4000-8000-000000000003',
    organizationSlug: 'techcorp-solutions',
    kind: 'path',
    name: 'Impasse des Fougères',
    statusName: 'À réparer',
    message: 'Nids-de-poule signalés à l’entrée.',
    rank: 2,
  },
  {
    id: 'a3400000-0000-4000-8000-000000000004',
    organizationSlug: 'techcorp-solutions',
    kind: 'gate',
    name: 'Portail de l’aire de jeux',
    statusName: 'À remplacer',
    message: 'Portail à remplacer.',
    rank: 0,
  },
  {
    id: 'a3400000-0000-4000-8000-000000000005',
    organizationSlug: 'marketing-pro',
    kind: 'path',
    name: 'Sentier des Agences',
    statusName: "Fermé pour l'hiver",
    message: null,
    rank: 0,
  },
]
