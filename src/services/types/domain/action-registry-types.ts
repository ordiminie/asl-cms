import {OrganizationRole} from './organization-types'

/**
 * Registre des actions soumises a autorisation (ADR 018, s03b).
 *
 * Module de code isomorphe, sans table ni ecran : declarer une action, c'est
 * ajouter une entree ici avec les roles d'association qui l'executent par
 * defaut. La table de surcharge par tenant reste le probleme de s37 — ce
 * registre en restera le defaut le jour ou elle existe.
 *
 * `isActionAllowedForRole` est parametree par le registre (meme patron que
 * `resolveSettings` pour `ASSOCIATION_SETTINGS_REGISTRY`) : un test lui passe
 * un registre ad hoc sans toucher au registre de production.
 */
export type ActionDefinition = {
  id: string
  defaultRoles: readonly OrganizationRole[]
}

export type ActionRegistry = readonly ActionDefinition[]

/**
 * Un `actionId` absent du registre est refuse — defaut ferme, jamais un acces
 * implicite.
 */
export const isActionAllowedForRole = (
  registry: ActionRegistry,
  actionId: string,
  role: OrganizationRole
): boolean => {
  const definition = registry.find((action) => action.id === actionId)
  if (!definition) return false

  return definition.defaultRoles.includes(role)
}

/**
 * Actions declarees par les stories anterieures a s03b (critere 4) : le logo
 * et le favicon de l'association (s01b), ses parametres (s02). Les deux
 * partagent les memes roles par defaut — Bureau et Presidente — donc une
 * seule entree pour l'identite visuelle, sans distinguer logo et favicon.
 */
export const ActionIdConst = {
  ASSOCIATION_IDENTITY_UPDATE: 'association.identity.update',
  ASSOCIATION_SETTINGS_UPDATE: 'association.settings.update',
  /**
   * Gerer une page du site (s04) : creer, modifier, publier, depublier. Une
   * seule entree pour les quatre verbes, comme `ASSOCIATION_IDENTITY_UPDATE`
   * couvre logo et favicon — rien dans les criteres de s04 ne distingue les
   * roles entre ces verbes.
   */
  PAGE_MANAGE: 'page.manage',
  /**
   * Gerer la navigation du site (s04b, ADR 021) : composer le menu — ajouter,
   * retirer, reordonner, basculer la visibilite d'une entree — et modifier le
   * pied de page. Une seule entree pour les deux : rien dans les criteres de
   * s04b ne distingue les roles entre le menu et le pied de page.
   */
  SITE_NAVIGATION_MANAGE: 'site.navigation.manage',
  /**
   * Gerer les actualites (s05, ADR 023) : creer, modifier, publier, depublier,
   * deposer l'image. Une seule entree pour tous les verbes, sur le precedent de
   * `PAGE_MANAGE`.
   */
  NEWS_MANAGE: 'news.manage',
  /**
   * Gerer les fiches du bureau (s06) : creer, modifier, reordonner, supprimer.
   * Une seule entree pour les quatre verbes, sur le precedent de `PAGE_MANAGE`.
   * A ne pas confondre avec le role d'organisation `board` : cette action dit
   * **qui** peut editer les fiches, pas ce qu'une fiche represente.
   */
  BOARD_MEMBER_MANAGE: 'board.member.manage',
  /**
   * Gerer le bandeau d'alerte (s07) : l'afficher, modifier son message, le
   * retirer. Une seule entree pour les trois verbes : le critere 4 dit
   * « n'importe quel membre du bureau, sans restriction supplementaire ».
   */
  SITE_ALERT_MANAGE: 'site.alert.manage',
  /**
   * Consulter les messages recus depuis la page Contact (s08, ADR 025) et
   * basculer leur temoin lu / non lu. Le nom dit ce qu'il accorde : le bureau
   * ne cree, ne modifie ni ne supprime aucun message.
   */
  CONTACT_MESSAGE_READ: 'contact.message.read',
  /**
   * Gerer les analyses d'eau (s09, ADR 026) : publier, corriger, supprimer.
   * Une seule entree pour les trois verbes, sur le precedent de `PAGE_MANAGE`
   * et `NEWS_MANAGE` : aucun critere ne distingue les roles entre eux.
   */
  WATER_ANALYSIS_MANAGE: 'water.analysis.manage',
  /**
   * Gerer les signalements (s10, ADR 028) : consulter la file et le detail,
   * faire avancer le statut, administrer les categories du domaine `report`.
   * Une seule entree pour tous les verbes, sur le precedent de `PAGE_MANAGE` :
   * aucun critere ne distingue les roles entre eux.
   */
  REPORT_MANAGE: 'report.manage',
  /**
   * Gerer les fiches des proprietaires et leurs parcelles (s12, ADR 029) :
   * creer une fiche, modifier ses coordonnees, rattacher une parcelle,
   * enregistrer une vente, lire le proprietaire d'une parcelle a une date.
   * Une seule entree pour tous les verbes, sur le precedent de `PAGE_MANAGE` :
   * aucun critere ne distingue les roles entre eux. A ne pas confondre avec
   * la table `member` de Better Auth : il s'agit de la fiche metier
   * `member_profile`.
   */
  MEMBER_PROFILE_MANAGE: 'member.profile.manage',
  /**
   * Designer la page d'accueil du site (s44, ADR 032) : choisir la page
   * publiee servie sur `/`, ou revenir a l'accueil automatique. Une entree a
   * part de `PAGE_MANAGE` : s37 rend les droits ajustables par action, et
   * choisir l'accueil ne doit pas rester lie a ecrire des pages.
   */
  HOME_PAGE_MANAGE: 'site.home.manage',
  /**
   * Attribuer et retirer les roles d'association Bureau et President(e) (s14,
   * ADR 039). Une entree a part de `MEMBER_PROFILE_MANAGE` : s37 la reglera
   * seule, et elle definira ce jour-la « un compte capable d'attribuer les
   * roles ».
   */
  MEMBER_ROLE_ASSIGN: 'member.role.assign',
  /**
   * Tenir les notes internes et les echanges d'un membre (s24, ADR 050) :
   * lire le fil, ajouter, modifier, supprimer. Une entree a part de
   * `MEMBER_PROFILE_MANAGE` : une note est plus sensible qu'une coordonnee, et
   * s37 pourra la regler seule. Un membre simple n'y a aucun acces.
   */
  MEMBER_NOTE_MANAGE: 'member.note.manage',
  /**
   * Composer, envoyer et consulter les campagnes email (s25, ADR 051). Un
   * membre simple n'y a aucun acces.
   */
  CAMPAIGN_MANAGE: 'campaign.manage',
  /**
   * Gerer les questions des membres (s23) : consulter les questions recues et
   * administrer les sujets du domaine `question`. Une seule entree, sur le
   * precedent de `REPORT_MANAGE`. Un membre simple n'y a aucun acces.
   */
  QUESTION_MANAGE: 'question.manage',
  /**
   * Saisir et corriger les factures des membres (s19, ADR 059), et lire celles
   * d'une fiche dans le back-office. Une entree a part de
   * `MEMBER_PROFILE_MANAGE` : s37 pourra la regler seule. Un membre simple n'y
   * a aucun acces ; il lit les siennes dans son espace.
   */
  INVOICE_MANAGE: 'member.invoice.manage',
  /**
   * Composer les groupes de destinataires des campagnes (s27, ADR 060 §6) :
   * creer, renommer, supprimer un groupe, y ajouter ou en retirer des fiches.
   * Une entree a part de `CAMPAIGN_MANAGE`, sur le precedent de
   * `INVOICE_MANAGE` : s37 pourra la regler seule. Choisir un groupe comme
   * cible reste sous `CAMPAIGN_MANAGE`. Un membre simple n'y a aucun acces.
   */
  CAMPAIGN_GROUP_MANAGE: 'campaign.group.manage',
  /**
   * Gerer les documents partages (s31, ADR 069) : deposer, retirer, et
   * administrer les categories du domaine `document`. Une seule entree pour
   * tous les verbes, sur le precedent de `REPORT_MANAGE`.
   */
  SHARED_DOCUMENT_MANAGE: 'shared.document.manage',
  /**
   * Consulter et telecharger les documents partages de son association (s31,
   * ADR 069) : tout membre authentifie, quel que soit son role.
   */
  SHARED_DOCUMENT_READ: 'shared.document.read',
  /**
   * Gerer les documents nominatifs (s32, ADR 073 §6) : deposer, retirer,
   * lister tous ceux de l'association et administrer les categories du
   * domaine `member_document`. La lecture d'un membre ne passe par aucune
   * action : elle suit la **possession** de la fiche, comme les factures.
   */
  MEMBER_DOCUMENT_MANAGE: 'member.document.manage',
  /**
   * Gerer les modeles de documents (s36, ADR 074 §6) : les ecrire, les
   * modifier, les supprimer, telecharger un document genere et lire la cible
   * d'un lot. Tout depot reste sous `MEMBER_DOCUMENT_MANAGE`, verifie en plus.
   */
  DOCUMENT_TEMPLATE_MANAGE: 'document.template.manage',
  /**
   * Mettre a jour les coordonnees des fiches depuis le fichier clients de
   * Pennylane de l'annee (s56, ADR 077). **Premiere action reservee a la
   * presidence seule** : le Bureau corrige une fiche a la main, il ne depose
   * pas le fichier. Les services appeles rejouent en plus
   * `MEMBER_PROFILE_MANAGE`.
   */
  MEMBER_CONTACT_IMPORT: 'member.contact.import',
  /**
   * Importer le fichier des releves de compteurs d'eau (s17, ADR 079) : tout
   * le bureau, pas seulement la presidence.
   */
  WATER_READING_IMPORT: 'water.reading.import',
  /**
   * Regler les droits par role de l'association (s37a, ADR 080) : reservee a
   * la presidence par defaut, ouvrable au Bureau, jamais retirable a la
   * presidence. Consommee par l'ecran de la matrice (s37b).
   */
  ASSOCIATION_PERMISSIONS_MANAGE: 'association.permissions.manage',
  /**
   * Gerer les petites annonces (s35a, ADR 081) : moderer, supprimer et
   * administrer les categories du domaine `classified_ad`. Rattachee au module
   * `annonces`. Lire et soumettre ne passent par aucune action : ils suivent
   * la possession d'une fiche accessible.
   */
  CLASSIFIED_AD_MANAGE: 'annonce.manage',
  /**
   * Gerer la voirie (s34, ADR 082) : chemins et portails, leur ordre, le plan
   * des voiries et les statuts du domaine `voirie_status`. Rattachee au module
   * `voirie`. La page publique ne passe par aucune action.
   */
  VOIRIE_MANAGE: 'voirie.manage',
  /**
   * Exporter les données de l'association (s38, ADR 086 §2) : reservee a la
   * presidence par defaut, ouvrable au Bureau par la matrice ; le SuperAdmin
   * passe toujours.
   */
  DATA_EXPORT: 'association.data.export',
  /**
   * Produire la copie complete des donnees d'un membre (s40, D5, ADR 089) :
   * pour une demande recue par courrier ou en personne, fil s24 compris.
   * Cote membre, aucune action : un droit RGPD ne se desactive pas.
   */
  MEMBER_DATA_COPY: 'member.data.copy',
} as const

/** Identifiant d'une action declaree au registre de production. */
export type ActionId = (typeof ActionIdConst)[keyof typeof ActionIdConst]

export const ACTION_REGISTRY: ActionRegistry = [
  {
    id: ActionIdConst.ASSOCIATION_IDENTITY_UPDATE,
    defaultRoles: ['owner', 'board'],
  },
  {
    id: ActionIdConst.ASSOCIATION_SETTINGS_UPDATE,
    defaultRoles: ['owner', 'board'],
  },
  {
    id: ActionIdConst.PAGE_MANAGE,
    defaultRoles: ['owner', 'board'],
  },
  {
    id: ActionIdConst.SITE_NAVIGATION_MANAGE,
    defaultRoles: ['owner', 'board'],
  },
  {
    id: ActionIdConst.NEWS_MANAGE,
    defaultRoles: ['owner', 'board'],
  },
  {
    id: ActionIdConst.BOARD_MEMBER_MANAGE,
    defaultRoles: ['owner', 'board'],
  },
  {
    id: ActionIdConst.SITE_ALERT_MANAGE,
    defaultRoles: ['owner', 'board'],
  },
  {
    id: ActionIdConst.CONTACT_MESSAGE_READ,
    defaultRoles: ['owner', 'board'],
  },
  {
    id: ActionIdConst.WATER_ANALYSIS_MANAGE,
    defaultRoles: ['owner', 'board'],
  },
  {
    id: ActionIdConst.REPORT_MANAGE,
    defaultRoles: ['owner', 'board'],
  },
  {
    id: ActionIdConst.MEMBER_PROFILE_MANAGE,
    defaultRoles: ['owner', 'board'],
  },
  {
    id: ActionIdConst.HOME_PAGE_MANAGE,
    defaultRoles: ['owner', 'board'],
  },
  {
    id: ActionIdConst.MEMBER_ROLE_ASSIGN,
    defaultRoles: ['owner', 'board'],
  },
  {
    id: ActionIdConst.MEMBER_NOTE_MANAGE,
    defaultRoles: ['owner', 'board'],
  },
  {
    id: ActionIdConst.CAMPAIGN_MANAGE,
    defaultRoles: ['owner', 'board'],
  },
  {
    id: ActionIdConst.QUESTION_MANAGE,
    defaultRoles: ['owner', 'board'],
  },
  {
    id: ActionIdConst.INVOICE_MANAGE,
    defaultRoles: ['owner', 'board'],
  },
  {
    id: ActionIdConst.CAMPAIGN_GROUP_MANAGE,
    defaultRoles: ['owner', 'board'],
  },
  {
    id: ActionIdConst.SHARED_DOCUMENT_MANAGE,
    defaultRoles: ['owner', 'board'],
  },
  {
    id: ActionIdConst.SHARED_DOCUMENT_READ,
    defaultRoles: ['owner', 'board', 'member'],
  },
  {
    id: ActionIdConst.MEMBER_DOCUMENT_MANAGE,
    defaultRoles: ['owner', 'board'],
  },
  {
    id: ActionIdConst.DOCUMENT_TEMPLATE_MANAGE,
    defaultRoles: ['owner', 'board'],
  },
  {
    id: ActionIdConst.MEMBER_CONTACT_IMPORT,
    defaultRoles: ['owner'],
  },
  {
    id: ActionIdConst.WATER_READING_IMPORT,
    defaultRoles: ['owner', 'board'],
  },
  {
    id: ActionIdConst.ASSOCIATION_PERMISSIONS_MANAGE,
    defaultRoles: ['owner'],
  },
  {
    id: ActionIdConst.CLASSIFIED_AD_MANAGE,
    defaultRoles: ['owner', 'board'],
  },
  {
    id: ActionIdConst.VOIRIE_MANAGE,
    defaultRoles: ['owner', 'board'],
  },
  {
    id: ActionIdConst.DATA_EXPORT,
    defaultRoles: ['owner'],
  },
  {
    id: ActionIdConst.MEMBER_DATA_COPY,
    defaultRoles: ['owner', 'board'],
  },
]
