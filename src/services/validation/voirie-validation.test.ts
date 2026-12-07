import {describe, expect, it} from 'vitest'

import {
  VOIRIE_ITEM_MESSAGE_MAX_LENGTH,
  VOIRIE_ITEM_NAME_MAX_LENGTH,
} from '../types/domain/voirie-types'
import {
  createVoirieItemServiceSchema,
  reorderVoirieItemsServiceSchema,
  updateVoirieItemServiceSchema,
  voirieItemReferenceServiceSchema,
} from './voirie-validation'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const ITEM_ID = '22222222-2222-4222-8222-222222222222'
const OTHER_ID = '33333333-3333-4333-8333-333333333333'
const STATUS_ID = '44444444-4444-4444-8444-444444444444'

const create = (input: Record<string, unknown>) =>
  createVoirieItemServiceSchema.safeParse({
    organizationId: ORG_ID,
    kind: 'path',
    name: 'Allée des Mésanges',
    statusId: STATUS_ID,
    message: 'Rénovation prévue.',
    ...input,
  })

const issuePaths = (result: {
  success: boolean
  error?: {issues: {path: PropertyKey[]}[]}
}) =>
  result.success
    ? []
    : (result.error?.issues ?? []).map((issue) => issue.path.join('.'))

describe('createVoirieItemServiceSchema (s34)', () => {
  it('accepte un élément complet, nom et message nettoyés', () => {
    const result = create({
      name: '  Allée des Mésanges ',
      message: ' Ligne 1\nLigne 2 ',
    })

    expect(result.success).toBe(true)
    expect(result.data).toEqual({
      organizationId: ORG_ID,
      kind: 'path',
      name: 'Allée des Mésanges',
      statusId: STATUS_ID,
      message: 'Ligne 1\nLigne 2',
    })
  })

  it.each([[undefined], [null], [''], ['   \n ']])(
    'A3 — message facultatif : %j est écrit absent (null)',
    (message) => {
      const result = create({message})

      expect(result.success).toBe(true)
      expect(result.data?.message).toBeNull()
    }
  )

  it('refuse un nom vide ou fait d espaces', () => {
    expect(issuePaths(create({name: '   '}))).toEqual(['name'])
  })

  it('accepte un nom de 80 caractères, refuse 81', () => {
    expect(
      create({name: 'a'.repeat(VOIRIE_ITEM_NAME_MAX_LENGTH)}).success
    ).toBe(true)
    expect(
      issuePaths(create({name: 'a'.repeat(VOIRIE_ITEM_NAME_MAX_LENGTH + 1)}))
    ).toEqual(['name'])
  })

  it('accepte un message de 500 caractères, refuse 501', () => {
    expect(
      create({message: 'm'.repeat(VOIRIE_ITEM_MESSAGE_MAX_LENGTH)}).success
    ).toBe(true)
    expect(
      issuePaths(
        create({message: 'm'.repeat(VOIRIE_ITEM_MESSAGE_MAX_LENGTH + 1)})
      )
    ).toEqual(['message'])
  })

  it('refuse un type inconnu', () => {
    expect(issuePaths(create({kind: 'bridge'}))).toEqual(['kind'])
  })

  it('refuse un statut qui n est pas un identifiant', () => {
    expect(issuePaths(create({statusId: 'Bon état'}))).toEqual(['statusId'])
  })

  it('ignore un champ glissé, sans le transmettre', () => {
    const result = create({rank: 0, organization_id: OTHER_ID, extra: 'x'})

    expect(result.success).toBe(true)
    expect(result.data).not.toHaveProperty('rank')
    expect(result.data).not.toHaveProperty('organization_id')
    expect(result.data).not.toHaveProperty('extra')
  })
})

describe('updateVoirieItemServiceSchema (s34)', () => {
  it('exige l identifiant de l élément', () => {
    const base = {
      organizationId: ORG_ID,
      kind: 'gate',
      name: 'Portail du lavoir',
      statusId: STATUS_ID,
    }

    expect(updateVoirieItemServiceSchema.safeParse(base).success).toBe(false)
    expect(
      updateVoirieItemServiceSchema.safeParse({...base, itemId: ITEM_ID})
        .success
    ).toBe(true)
  })
})

describe('voirieItemReferenceServiceSchema (s34)', () => {
  it('exige deux identifiants', () => {
    expect(
      voirieItemReferenceServiceSchema.safeParse({
        organizationId: ORG_ID,
        itemId: 'x',
      }).success
    ).toBe(false)
  })
})

describe('reorderVoirieItemsServiceSchema (s34)', () => {
  const reorder = (input: Record<string, unknown>) =>
    reorderVoirieItemsServiceSchema.safeParse({
      organizationId: ORG_ID,
      kind: 'path',
      orderedIds: [ITEM_ID, OTHER_ID],
      ...input,
    })

  it('accepte un ordre d identifiants distincts pour un type', () => {
    expect(reorder({}).success).toBe(true)
  })

  it('refuse un type inconnu, un identifiant invalide, un doublon ou un ordre vide', () => {
    expect(reorder({kind: 'all'}).success).toBe(false)
    expect(reorder({orderedIds: [ITEM_ID, 'x']}).success).toBe(false)
    expect(reorder({orderedIds: [ITEM_ID, ITEM_ID]}).success).toBe(false)
    expect(reorder({orderedIds: []}).success).toBe(false)
  })
})
