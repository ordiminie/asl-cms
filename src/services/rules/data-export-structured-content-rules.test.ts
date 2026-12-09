import {describe, expect, it} from 'vitest'

import {ActionIdConst} from '../types/domain/action-registry-types'
import {
  ASSOCIATION_SETTINGS_REGISTRY,
  CONTACT_EMAIL_SETTING_KEY,
  resolveSettings,
} from '../types/domain/association-settings-types'
import {
  SITE_ALERT_ACTIVE_SETTING_KEY,
  SITE_ALERT_MESSAGE_SETTING_KEY,
} from '../types/domain/site-alert-types'
import {SITE_FOOTER_SETTING_KEY} from '../types/domain/site-navigation-types'
import {buildStructuredContent} from './data-export-structured-content-rules'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const PAGE_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const PAGE_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

const input = () => ({
  identity: {
    name: 'Rives Vertes',
    slug: 'rives-vertes',
    domain: 'rives-vertes.example',
    description: null,
    enabledModules: ['voirie'],
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    logoPath: 'fichiers/identity/logo-1.png',
    faviconPath: null,
  },
  pages: [
    {id: PAGE_B, organization_id: ORG_ID, slug: 'zeta', title: 'Zêta'},
    {id: PAGE_A, organization_id: ORG_ID, slug: 'accueil', title: 'Accueil'},
  ],
  contentBlocks: [
    {id: 'b3', page_id: PAGE_A, type: 'text', rank: 3, data: {text: 'c'}},
    {id: 'b1', page_id: PAGE_A, type: 'text', rank: 1, data: {text: 'a'}},
    {id: 'b2', page_id: PAGE_B, type: 'image', rank: 1, data: {fileKey: 'k'}},
    {id: 'b0', page_id: PAGE_A, type: 'text', rank: 2, data: {text: 'b'}},
  ],
  menuItems: [
    {id: 'm2', rank: 2, label: 'Deux'},
    {id: 'm1', rank: 1, label: 'Un'},
  ],
  settingRows: [
    {key: SITE_FOOTER_SETTING_KEY, value: 'Pied de page'},
    {key: SITE_ALERT_MESSAGE_SETTING_KEY, value: 'Coupure d’eau'},
    {key: SITE_ALERT_ACTIVE_SETTING_KEY, value: 'true'},
  ],
  resolvedSettings: resolveSettings(ASSOCIATION_SETTINGS_REGISTRY, [
    {key: CONTACT_EMAIL_SETTING_KEY, value: 'contact@example.com'},
  ]),
  actionOverrides: [
    {
      actionId: ActionIdConst.ASSOCIATION_SETTINGS_UPDATE,
      role: 'board' as const,
      allowed: false,
    },
  ],
})

describe('buildStructuredContent — contenus-structures.json (ADR 084 §6)', () => {
  it('se sérialise en JSON valide', () => {
    const json = JSON.stringify(buildStructuredContent(input()))

    expect(() => JSON.parse(json)).not.toThrow()
  })

  it('porte l’identité sans colonne de la plateforme', () => {
    const content = buildStructuredContent(input())

    expect(content.association).toEqual({
      name: 'Rives Vertes',
      slug: 'rives-vertes',
      domain: 'rives-vertes.example',
      description: null,
      enabledModules: ['voirie'],
      createdAt: '2026-01-01T00:00:00.000Z',
      logo: 'fichiers/identity/logo-1.png',
      favicon: null,
    })
  })

  it('range chaque page avec ses blocs, dans l’ordre des rangs', () => {
    const content = buildStructuredContent(input())

    expect(content.pages.map((page) => page.slug)).toEqual(['accueil', 'zeta'])
    expect(content.pages[0].blocks.map((block) => block.id)).toEqual([
      'b1',
      'b0',
      'b3',
    ])
    expect(content.pages[1].blocks.map((block) => block.id)).toEqual(['b2'])
  })

  it('ordonne le menu par rang', () => {
    expect(buildStructuredContent(input()).menu.map((item) => item.id)).toEqual(
      ['m1', 'm2']
    )
  })

  it('porte le pied de page et le bandeau d’alerte', () => {
    const content = buildStructuredContent(input())

    expect(content.footer).toBe('Pied de page')
    expect(content.siteAlert).toEqual({message: 'Coupure d’eau', active: true})
  })

  it('rend un pied de page et un bandeau absents comme vides', () => {
    const content = buildStructuredContent({...input(), settingRows: []})

    expect(content.footer).toBeNull()
    expect(content.siteAlert).toEqual({message: null, active: false})
  })

  it('porte les paramètres résolus, défauts compris', () => {
    const content = buildStructuredContent(input())

    expect(content.settings[CONTACT_EMAIL_SETTING_KEY]).toBe(
      'contact@example.com'
    )
    expect(content.settings['export.archive_retention_days']).toBe(7)
  })

  it('porte les droits effectifs : présidence toujours, surcharge du bureau appliquée', () => {
    const content = buildStructuredContent(input())
    const settings =
      content.permissions[ActionIdConst.ASSOCIATION_SETTINGS_UPDATE]

    expect(settings).toEqual({member: false, board: false, owner: true})
    for (const rights of Object.values(content.permissions)) {
      expect(rights.owner).toBe(true)
    }
    expect(
      content.permissions[ActionIdConst.ASSOCIATION_IDENTITY_UPDATE].board
    ).toBe(true)
  })
})
