import type {InvoiceStatusClass} from './member-invoice-types'

/**
 * Types de domaine de l'espace membre (s12d, ecran C). Ecrits sans importer
 * le modele Drizzle (`rule-architecture`).
 *
 * Ce que voit un proprietaire de **sa** fiche : aucun identifiant de fiche,
 * et jamais l'acquereur d'une parcelle vendue (donnee d'un autre membre).
 */

/** Une parcelle actuelle : periode ouverte, date ISO `YYYY-MM-DD`. */
export type MyCurrentParcelDTO = {
  number: string
  startsOn: string
  /** Le compteur d'eau de la parcelle (s53), `null` s'il n'est pas renseigne. */
  meterNumber: string | null
}

/**
 * Une ancienne parcelle : `endsOn` est le jour de la vente, premier jour de
 * l'acquereur ; le dernier jour du proprietaire est la veille.
 */
export type MyFormerParcelDTO = {
  number: string
  startsOn: string
  endsOn: string
}

/**
 * Un terrain = une fiche reliee au compte (s53, ADR 054) : ses parcelles
 * actuelles et anciennes. Aucun identifiant de fiche.
 */
export type MyLandDTO = {
  /** Le nom de la fiche, tel qu'il s'ecrit sur un courrier. */
  name: string
  current: MyCurrentParcelDTO[]
  former: MyFormerParcelDTO[]
}

/**
 * « Mes terrains » (s53) : le nom du compte et les fiches qui lui sont
 * reliees, dans l'ordre de l'ADR 054 §7.
 */
export type MyLandsDTO = {
  accountName: string
  lands: MyLandDTO[]
}

/**
 * Telephone et domicile, tels que le membre les corrige (s16). Ni terrain ni
 * nom d'entreprise (s55) : propres a chaque fiche, le membre ne les corrige
 * pas.
 */
export type MyPostalContactDTO = {
  phone: string | null
  homeAddressLine: string | null
  homeAddressComplement: string | null
  homePostalCode: string | null
  homeCity: string | null
}

/**
 * Un jeu de coordonnees partage par une partie des terrains (s53, 2b), titre
 * par leurs parcelles et les noms des fiches.
 */
export type MyContactGroupDTO = MyPostalContactDTO & {
  parcelNumbers: string[]
  /** Les noms des fiches du groupe qui ne sont pas celui du compte. */
  names: string[]
}

/**
 * Les coordonnees de la personne (s16, s53) : celles du premier terrain, ni
 * identifiant, ni nom, ni compte. L'email est affiche, jamais modifiable par
 * le membre (ADR 040). Elles valent pour `landCount` terrains ; `divergent`
 * quand les fiches n'ont pas toutes les memes, avec un groupe par jeu.
 */
/** « Mes coordonnees » : sans email, les adresses ont leur carte (s54). */
export type MyContactDTO = MyPostalContactDTO & {
  landCount: number
  divergent: boolean
  groups: MyContactGroupDTO[]
}

/** Coordonnees saisies par le membre : jamais d'email (ADR 040). */
export type UpdateMyContactInput = {
  organizationId: string
  phone?: string | null
  homeAddressLine?: string | null
  homeAddressComplement?: string | null
  homePostalCode?: string | null
  homeCity?: string | null
}

export type UpdateMyContactResult =
  {status: 'saved'; contact: MyContactDTO} | {status: 'not_found'}

/** Classe d'un statut de facture (s19, ADR 059 §4). */
export type MyInvoiceStatusClass = InvoiceStatusClass

/**
 * Le reglement d'une facture impayee (s21, ADR 063 §3) : un lien sortant
 * `https` du fournisseur, ou le virement. Jamais un moyen de paiement.
 */
export type MyInvoicePayment = {kind: 'link'; url: string} | {kind: 'transfer'}

/**
 * Une facture telle que le membre la voit (s19, s20) : aucun identifiant de
 * fiche. `status` est le statut **tel que fourni** par la source ;
 * `statusLabel` le mot que lit le membre (reglage du tenant, repli sur le
 * statut) ; `statusClass` ne sert qu'a la variante du badge.
 */
export type MyInvoiceDTO = {
  issuedOn: string
  /** Objet compose par le site (modele du tenant, annee de la facture). */
  subject: string
  /**
   * Le terrain facture : la parcelle saisie (`site`), ou les parcelles de la
   * fiche a la date d'emission (`pennylane`, ADR 062 §4).
   */
  parcelNumbers: string[]
  meterNumber: string | null
  /** Le nom de la fiche facturee quand il n'est pas celui du compte. */
  holderName: string | null
  amountCents: number
  dueOn: string
  status: string
  statusLabel: string
  statusClass: MyInvoiceStatusClass
  /** La source fournit un PDF (critere 7) ; sinon « PDF non disponible ». */
  hasPdf: boolean
  /**
   * Reference opaque passee a l'action qui relit le PDF au clic ; nulle sans
   * PDF. Jamais une adresse : celle de Pennylane expire (ADR 062 §6).
   */
  pdfRef: string | null
  /**
   * Le reglement (s21) : nul pour une facture qui n'est pas impayee. Le lien
   * est deja garde (`https`) : la presentation ne relit rien d'autre.
   */
  payment: MyInvoicePayment | null
}

/** « Mes factures » (s19) : une seule liste pour tous les terrains du compte. */
export type MyInvoicesDTO = {
  landCount: number
  invoices: MyInvoiceDTO[]
  /** Les factures viennent de Pennylane (s20) : colonne PDF et mise a jour. */
  syncedFromPennylane: boolean
  /** Derniere synchronisation reussie (ISO) ; nulle sans elle. */
  syncedAt: string | null
  /** La derniere tentative a echoue : les donnees sont celles de `syncedAt`. */
  lastSyncFailed: boolean
  /** Sous Pennylane, aucune fiche du compte ne porte d'identifiant client (1e). */
  unlinked: boolean
}

/** Ce que rend la relecture du PDF d'une facture au clic (s20, ADR 062 §6). */
export type MyInvoicePdfResult =
  | {status: 'ready'; url: string}
  | {status: 'not_found'}
  | {status: 'unavailable'}

/** Ce que rend l'action « PDF » a l'ecran : l'adresse, ou un echec (1f). */
export type MyInvoicePdfActionResult =
  {status: 'ready'; url: string} | {status: 'unavailable'}

export type MyInvoicePdfAction = (
  pdfRef: string
) => Promise<MyInvoicePdfActionResult>

/**
 * Un releve tel que le membre le voit (s18, ADR 079). `consumption` est la
 * difference avec le releve **precedent visible** du meme compteur, `since`
 * sa date ; nuls pour le premier releve visible et pour un index en recul
 * (`regression`), jamais un chiffre negatif.
 */
export type MyWaterReadingDTO = {
  readOn: string
  indexValue: number
  isEstimated: boolean
  consumption: number | null
  since: string | null
  regression: boolean
}

/** Les releves d'un compteur sur une annee, decroissants. */
export type MyWaterReadingYearDTO = {
  year: number
  readings: MyWaterReadingDTO[]
}

/**
 * Un terrain de « Ma consommation d'eau » (s18) : un compteur d'une fiche,
 * les parcelles qui le portent, le nom de la fiche quand il n'est pas celui
 * du compte, la date de vente d'une parcelle vendue. `meterNumber` nul pour
 * une parcelle sans compteur. Aucun identifiant.
 */
export type MyMeterHistoryDTO = {
  meterNumber: string | null
  parcelNumbers: string[]
  holderName: string | null
  soldOn: string | null
  years: MyWaterReadingYearDTO[]
}

/**
 * « Ma consommation d'eau » (s18) : une section par compteur, sans total ;
 * `unavailable` quand la lecture a echoue (1f).
 */
export type MyWaterConsumptionDTO =
  | {
      status: 'ready'
      landCount: number
      hasAnyReading: boolean
      meters: MyMeterHistoryDTO[]
    }
  | {status: 'unavailable'}
