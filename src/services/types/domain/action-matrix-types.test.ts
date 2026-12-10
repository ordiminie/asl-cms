import {describe, expect, it} from 'vitest'

import messages from '../../../../messages/fr.json'
import {
  ACTION_GROUPS,
  ACTION_MATRIX,
  actionLabelKeyOf,
} from './action-matrix-types'
import {ACTION_REGISTRY, ActionIdConst} from './action-registry-types'

type MessageTree = {[key: string]: string | MessageTree}

const messageAt = (tree: MessageTree, path: string): unknown =>
  path
    .split('.')
    .reduce<unknown>(
      (node, segment) =>
        node && typeof node === 'object'
          ? (node as MessageTree)[segment]
          : undefined,
      tree
    )

const permissionsMessages = (messages as unknown as MessageTree)
  .BureauPermissionsPage as MessageTree

describe('ACTION_MATRIX — metadonnees de la matrice (s37a, ADR 080)', () => {
  it('chaque action du registre a son entree dans la matrice', () => {
    for (const action of ACTION_REGISTRY) {
      expect(
        ACTION_MATRIX[action.id as keyof typeof ACTION_MATRIX],
        action.id
      ).toBeDefined()
    }
  })

  it('chaque action du registre a son libelle dans messages/fr.json', () => {
    for (const action of ACTION_REGISTRY) {
      const label = messageAt(permissionsMessages, actionLabelKeyOf(action.id))
      expect(typeof label, action.id).toBe('string')
      expect((label as string).length, action.id).toBeGreaterThan(0)
    }
  })

  it('chaque groupe a son titre dans messages/fr.json', () => {
    for (const group of ACTION_GROUPS) {
      expect(
        typeof messageAt(permissionsMessages, `groups.${group}.title`),
        group
      ).toBe('string')
    }
  })

  it('chaque action du registre est accordee a la presidence par defaut', () => {
    for (const action of ACTION_REGISTRY) {
      expect(action.defaultRoles, action.id).toContain('owner')
    }
  })

  it('chaque dependance ecrite designe une action du registre', () => {
    const ids = ACTION_REGISTRY.map((action) => action.id)
    for (const entry of Object.values(ACTION_MATRIX)) {
      for (const required of entry.requires ?? []) {
        expect(ids).toContain(required)
      }
    }
  })

  it('le libelle se deduit de l identifiant, points remplaces par des soulignes', () => {
    expect(actionLabelKeyOf('member.invoice.manage')).toBe(
      'actions.member_invoice_manage.label'
    )
  })
})

describe('association.permissions.manage — regler la matrice (s37a)', () => {
  it('est declaree, reservee a la presidence par defaut', () => {
    expect(ActionIdConst.ASSOCIATION_PERMISSIONS_MANAGE).toBe(
      'association.permissions.manage'
    )
    expect(
      ACTION_REGISTRY.find(
        (action) => action.id === ActionIdConst.ASSOCIATION_PERMISSIONS_MANAGE
      )
    ).toEqual({
      id: 'association.permissions.manage',
      defaultRoles: ['owner'],
    })
    expect(
      ACTION_MATRIX[ActionIdConst.ASSOCIATION_PERMISSIONS_MANAGE].group
    ).toBe('association')
  })

  it("seule la consultation des documents partages releve de l'espace membre", () => {
    const memberSpace = Object.entries(ACTION_MATRIX)
      .filter(([, entry]) => entry.group === 'memberSpace')
      .map(([id]) => id)
    expect(memberSpace).toEqual([ActionIdConst.SHARED_DOCUMENT_READ])
  })

  it('porte les dependances ecrites du plan (decision 7)', () => {
    expect(ACTION_MATRIX[ActionIdConst.INVOICE_MANAGE].requires).toEqual([
      ActionIdConst.MEMBER_PROFILE_MANAGE,
    ])
    expect(ACTION_MATRIX[ActionIdConst.MEMBER_CONTACT_IMPORT].requires).toEqual(
      [ActionIdConst.MEMBER_PROFILE_MANAGE]
    )
    expect(
      ACTION_MATRIX[ActionIdConst.DOCUMENT_TEMPLATE_MANAGE].requires
    ).toEqual([
      ActionIdConst.MEMBER_DOCUMENT_MANAGE,
      ActionIdConst.MEMBER_PROFILE_MANAGE,
    ])
    expect(
      ACTION_MATRIX[ActionIdConst.MEMBER_DOCUMENT_MANAGE].requires
    ).toEqual([ActionIdConst.MEMBER_PROFILE_MANAGE])
  })
})

describe('annonce.manage — rattachée au module annonces (s35a, ADR 081)', () => {
  it('relève du groupe des membres et du module annonces', () => {
    expect(ACTION_MATRIX[ActionIdConst.CLASSIFIED_AD_MANAGE]).toEqual({
      group: 'members',
      module: 'annonces',
    })
  })
})

describe('voirie.manage — rattachée au module voirie (s34, ADR 082)', () => {
  it('relève du groupe du site et du module voirie, après les analyses d eau', () => {
    expect(ACTION_MATRIX[ActionIdConst.VOIRIE_MANAGE]).toEqual({
      group: 'site',
      module: 'voirie',
    })
    const order = Object.keys(ACTION_MATRIX)
    expect(order.indexOf(ActionIdConst.VOIRIE_MANAGE)).toBe(
      order.indexOf(ActionIdConst.WATER_ANALYSIS_MANAGE) + 1
    )
  })
})

describe('association.data.export — exporter les données (s38)', () => {
  it('relève du groupe « L’association », juste après les droits par rôle', () => {
    expect(ACTION_MATRIX[ActionIdConst.DATA_EXPORT]).toEqual({
      group: 'association',
    })
    const order = Object.keys(ACTION_MATRIX)
    expect(order.indexOf(ActionIdConst.DATA_EXPORT)).toBe(
      order.indexOf(ActionIdConst.ASSOCIATION_PERMISSIONS_MANAGE) + 1
    )
  })

  it('porte son libellé', () => {
    expect(
      messageAt(
        permissionsMessages,
        actionLabelKeyOf(ActionIdConst.DATA_EXPORT)
      )
    ).toBe('Exporter les données de l’association')
  })
})

describe('member.data.copy — produire la copie des données d’un membre (s40, D5)', () => {
  it('relève du groupe des membres et exige la gestion des fiches et du fil s24', () => {
    expect(ACTION_MATRIX[ActionIdConst.MEMBER_DATA_COPY]).toEqual({
      group: 'members',
      requires: [
        ActionIdConst.MEMBER_PROFILE_MANAGE,
        ActionIdConst.MEMBER_NOTE_MANAGE,
      ],
    })
  })

  it('porte son libellé', () => {
    expect(
      messageAt(
        permissionsMessages,
        actionLabelKeyOf(ActionIdConst.MEMBER_DATA_COPY)
      )
    ).toBe('Produire la copie des données d’un membre')
  })
})
