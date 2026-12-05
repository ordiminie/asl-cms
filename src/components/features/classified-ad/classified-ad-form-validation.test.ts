import {describe, expect, it} from 'vitest'

import {
  CLASSIFIED_AD_BODY_MAX_LENGTH,
  CLASSIFIED_AD_TITLE_MAX_LENGTH,
} from '@/services/types/domain/classified-ad-types'

import {createClassifiedAdFormSchema} from './classified-ad-form-validation'

const CATEGORY_ID = '44444444-4444-4444-8444-444444444444'
const t = (key: string) => key
const schema = createClassifiedAdFormSchema(t, [CATEGORY_ID])

const values = (overrides: Record<string, string> = {}) => ({
  categoryId: CATEGORY_ID,
  title: 'Tondeuse à prêter',
  body: 'Disponible le week-end.',
  contactPhone: '',
  contactEmail: 'lucie@exemple.fr',
  ...overrides,
})

const errorsOf = (input: Record<string, string>) => {
  const result = schema.safeParse(input)
  return result.success
    ? []
    : result.error.issues.map((issue) => [issue.path.join('.'), issue.message])
}

describe('createClassifiedAdFormSchema — client et serveur (s35a, D4)', () => {
  it('accepte une annonce avec une seule coordonnée', () => {
    expect(errorsOf(values())).toEqual([])
  })

  it('rend en même temps les erreurs de champ et celle du groupe de coordonnées', () => {
    expect(
      errorsOf(values({title: '  ', contactPhone: '', contactEmail: ' '}))
    ).toEqual([
      ['title', 'validation.titleRequired'],
      ['contact', 'validation.contactRequired'],
    ])
  })

  it('refuse une catégorie que l’association ne propose pas', () => {
    expect(errorsOf(values({categoryId: 'autre'}))).toEqual([
      ['categoryId', 'validation.categoryRequired'],
    ])
  })

  it('refuse un téléphone à lettres et un email incomplet', () => {
    expect(
      errorsOf(values({contactPhone: '06 ab', contactEmail: 'lucie@'}))
    ).toEqual([
      ['contactPhone', 'validation.phoneInvalid'],
      ['contactEmail', 'validation.emailInvalid'],
    ])
  })

  it('plafonne le titre et le texte', () => {
    expect(
      errorsOf(
        values({
          title: 'a'.repeat(CLASSIFIED_AD_TITLE_MAX_LENGTH + 1),
          body: 'a'.repeat(CLASSIFIED_AD_BODY_MAX_LENGTH + 1),
        })
      )
    ).toEqual([
      ['title', 'validation.titleMax'],
      ['body', 'validation.bodyMax'],
    ])
  })
})
