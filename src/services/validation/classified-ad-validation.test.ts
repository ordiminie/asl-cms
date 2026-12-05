import {describe, expect, it} from 'vitest'

import {
  CLASSIFIED_AD_BODY_MAX_LENGTH,
  CLASSIFIED_AD_REJECTION_REASON_MAX_LENGTH,
  CLASSIFIED_AD_TITLE_MAX_LENGTH,
} from '../types/domain/classified-ad-types'
import {MEMBER_PROFILE_PHONE_MAX_LENGTH} from '../types/domain/member-profile-types'
import {
  CLASSIFIED_AD_CONTACT_PATH,
  deleteMyClassifiedAdServiceSchema,
  editAndAcceptClassifiedAdServiceSchema,
  rejectClassifiedAdServiceSchema,
  resubmitMyClassifiedAdServiceSchema,
  submitMyClassifiedAdServiceSchema,
} from './classified-ad-validation'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const CATEGORY_ID = '44444444-4444-4444-8444-444444444444'
const AD_ID = '22222222-2222-4222-8222-222222222222'

const submit = (input: Record<string, unknown>) =>
  submitMyClassifiedAdServiceSchema.safeParse({
    organizationId: ORG_ID,
    categoryId: CATEGORY_ID,
    title: 'Tondeuse à prêter',
    body: 'Disponible le week-end.',
    contactPhone: '06 12 34 56 78',
    contactEmail: '',
    ...input,
  })

const issuePaths = (result: ReturnType<typeof submit>) =>
  result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'))

describe('submitMyClassifiedAdServiceSchema (s35a, D4)', () => {
  it('accepte une annonce avec une seule coordonnée, et écrit l autre absente (null)', () => {
    const result = submit({})

    expect(result.success).toBe(true)
    expect(result.data).toEqual({
      organizationId: ORG_ID,
      categoryId: CATEGORY_ID,
      title: 'Tondeuse à prêter',
      body: 'Disponible le week-end.',
      contactPhone: '06 12 34 56 78',
      contactEmail: null,
    })
  })

  it('refuse une annonce sans aucune coordonnée, erreur portée par le groupe', () => {
    const result = submit({contactPhone: '', contactEmail: undefined})

    expect(result.success).toBe(false)
    expect(issuePaths(result)).toEqual([CLASSIFIED_AD_CONTACT_PATH])
  })

  it('tient des espaces seuls pour une coordonnée absente', () => {
    const result = submit({contactPhone: '   ', contactEmail: '  '})

    expect(result.success).toBe(false)
    expect(issuePaths(result)).toEqual([CLASSIFIED_AD_CONTACT_PATH])
  })

  it('refuse un téléphone à lettres, ou trop long (règle de la fiche)', () => {
    expect(issuePaths(submit({contactPhone: '06 ab 34'}))).toContain(
      'contactPhone'
    )
    expect(
      issuePaths(
        submit({contactPhone: '0'.repeat(MEMBER_PROFILE_PHONE_MAX_LENGTH + 1)})
      )
    ).toContain('contactPhone')
  })

  it('refuse un email invalide', () => {
    expect(
      issuePaths(submit({contactPhone: '', contactEmail: 'lucie@'}))
    ).toContain('contactEmail')
  })

  it('refuse un titre ou un texte vide, fait d espaces, ou trop long', () => {
    expect(issuePaths(submit({title: '   '}))).toContain('title')
    expect(issuePaths(submit({body: '  \n '}))).toContain('body')
    expect(
      issuePaths(
        submit({title: 'a'.repeat(CLASSIFIED_AD_TITLE_MAX_LENGTH + 1)})
      )
    ).toContain('title')
    expect(
      issuePaths(submit({body: 'a'.repeat(CLASSIFIED_AD_BODY_MAX_LENGTH + 1)}))
    ).toContain('body')
  })

  it('exige une catégorie', () => {
    expect(issuePaths(submit({categoryId: ''}))).toContain('categoryId')
  })

  it('retire un champ memberId glissé dans l entrée (ADR 049)', () => {
    const result = submit({memberId: '99999999-9999-4999-8999-999999999999'})

    expect(result.success).toBe(true)
    expect(result.data).not.toHaveProperty('memberId')
  })
})

describe('resubmitMyClassifiedAdServiceSchema (D2)', () => {
  it('exige l identifiant de l annonce et les mêmes règles', () => {
    const ok = resubmitMyClassifiedAdServiceSchema.safeParse({
      organizationId: ORG_ID,
      adId: AD_ID,
      categoryId: CATEGORY_ID,
      title: 'Titre',
      body: 'Texte',
      contactEmail: 'lucie@example.org',
    })
    const noContact = resubmitMyClassifiedAdServiceSchema.safeParse({
      organizationId: ORG_ID,
      adId: AD_ID,
      categoryId: CATEGORY_ID,
      title: 'Titre',
      body: 'Texte',
    })

    expect(ok.success).toBe(true)
    expect(ok.data?.contactPhone).toBeNull()
    expect(noContact.success).toBe(false)
  })
})

describe('deleteMyClassifiedAdServiceSchema', () => {
  it('exige deux identifiants valides', () => {
    expect(
      deleteMyClassifiedAdServiceSchema.safeParse({
        organizationId: ORG_ID,
        adId: AD_ID,
      }).success
    ).toBe(true)
    expect(
      deleteMyClassifiedAdServiceSchema.safeParse({
        organizationId: ORG_ID,
        adId: '../x',
      }).success
    ).toBe(false)
  })
})

describe('rejectClassifiedAdServiceSchema (s35b, motif obligatoire)', () => {
  const reject = (reason: unknown) =>
    rejectClassifiedAdServiceSchema.safeParse({
      organizationId: ORG_ID,
      adId: AD_ID,
      reason,
    })

  it('accepte un motif, sans les espaces autour', () => {
    const result = reject('  Merci de préciser le lieu.  ')

    expect(result.success).toBe(true)
    expect(result.data?.reason).toBe('Merci de préciser le lieu.')
  })

  it.each(['', '   ', undefined])('refuse un motif vide (%j)', (reason) => {
    expect(reject(reason).success).toBe(false)
  })

  it('plafonne le motif à 500 caractères (choix 3)', () => {
    expect(
      reject('a'.repeat(CLASSIFIED_AD_REJECTION_REASON_MAX_LENGTH)).success
    ).toBe(true)
    expect(
      reject('a'.repeat(CLASSIFIED_AD_REJECTION_REASON_MAX_LENGTH + 1)).success
    ).toBe(false)
  })

  it('refuse un identifiant d annonce invalide', () => {
    expect(
      rejectClassifiedAdServiceSchema.safeParse({
        organizationId: ORG_ID,
        adId: '../x',
        reason: 'Motif',
      }).success
    ).toBe(false)
  })
})

describe('editAndAcceptClassifiedAdServiceSchema (s35b, mêmes règles que le membre)', () => {
  const edit = (input: Record<string, unknown>) =>
    editAndAcceptClassifiedAdServiceSchema.safeParse({
      organizationId: ORG_ID,
      adId: AD_ID,
      categoryId: CATEGORY_ID,
      title: 'Titre du bureau',
      body: 'Texte du bureau',
      contactPhone: '',
      contactEmail: 'lucie@example.org',
      ...input,
    })

  it('accepte une annonce valide, coordonnée vide rendue absente', () => {
    const result = edit({})

    expect(result.success).toBe(true)
    expect(result.data?.contactPhone).toBeNull()
  })

  it('refuse une annonce sans coordonnée, sur le groupe', () => {
    const result = edit({contactEmail: ' '})

    expect(result.success).toBe(false)
    expect(result.error?.issues.map((issue) => issue.path.join('.'))).toContain(
      CLASSIFIED_AD_CONTACT_PATH
    )
  })

  it('refuse un titre trop long', () => {
    expect(
      edit({title: 'a'.repeat(CLASSIFIED_AD_TITLE_MAX_LENGTH + 1)}).success
    ).toBe(false)
  })
})
