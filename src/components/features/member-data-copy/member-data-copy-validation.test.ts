import {createTranslator} from 'next-intl'
import {describe, expect, it} from 'vitest'

import messages from '../../../../messages/fr.json'
import {
  createMemberDataCopyDeliveryFormSchema,
  createMemberDataCopyRequestFormSchema,
} from './member-data-copy-validation'

const t = createTranslator({
  locale: 'fr',
  messages,
  namespace: 'MemberDataCopyPanel',
}) as unknown as (key: string) => string

const TODAY = '2026-12-10'

const messageOf = (result: {
  success: boolean
  error?: {issues: {path: PropertyKey[]; message: string}[]}
}) => result.error?.issues.map((issue) => [issue.path[0], issue.message])

describe('createMemberDataCopyRequestFormSchema — la demande du bureau (B1, B2)', () => {
  const schema = createMemberDataCopyRequestFormSchema(t, TODAY)

  it('accepte une date de réception passée ou du jour, et un canal', () => {
    expect(
      schema.safeParse({receivedOn: '10/12/2026', channel: 'mail'}).success
    ).toBe(true)
    expect(
      schema.safeParse({receivedOn: '01/12/2026', channel: 'in_person'}).success
    ).toBe(true)
  })

  it('refuse une date dans le futur, avec un message traduit', () => {
    expect(
      messageOf(schema.safeParse({receivedOn: '11/12/2026', channel: 'mail'}))
    ).toEqual([['receivedOn', 'La date ne peut pas être après aujourd’hui.']])
  })

  it('refuse une date invalide et un canal absent', () => {
    expect(
      messageOf(schema.safeParse({receivedOn: '31/02/2026', channel: ''}))
    ).toEqual([
      ['receivedOn', 'Saisissez une date au format jj/mm/aaaa.'],
      ['channel', 'Choisissez comment la demande a été reçue.'],
    ])
  })
})

describe('createMemberDataCopyDeliveryFormSchema — la remise (B5)', () => {
  const schema = createMemberDataCopyDeliveryFormSchema(t, TODAY, '2026-12-08')

  it('accepte une remise entre la réception et aujourd’hui', () => {
    expect(
      schema.safeParse({deliveredOn: '08/12/2026', mode: 'mail'}).success
    ).toBe(true)
  })

  it('refuse une remise avant la réception, ou dans le futur', () => {
    expect(
      messageOf(schema.safeParse({deliveredOn: '07/12/2026', mode: 'mail'}))
    ).toEqual([
      [
        'deliveredOn',
        'La remise ne peut pas être avant la réception de la demande.',
      ],
    ])
    expect(
      messageOf(schema.safeParse({deliveredOn: '11/12/2026', mode: 'mail'}))
    ).toEqual([['deliveredOn', 'La date ne peut pas être après aujourd’hui.']])
  })

  it('refuse un mode absent', () => {
    expect(
      messageOf(schema.safeParse({deliveredOn: '09/12/2026', mode: ''}))
    ).toEqual([['mode', 'Choisissez comment la copie a été remise.']])
  })
})
