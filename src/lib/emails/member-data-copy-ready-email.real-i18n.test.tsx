// @vitest-environment jsdom
import {render} from 'react-email'
import {describe, expect, it} from 'vitest'

import MemberDataCopyReadyMail from './member-data-copy-ready-email'

const MEMBER_URL = 'https://rives-vertes.test/dashboard'
const BUREAU_URL =
  'https://rives-vertes.test/bureau/proprietaires/99999999-9999-4999-8999-999999999999'

const renderMail = async (audience: 'member' | 'bureau') => {
  const html = await render(
    await MemberDataCopyReadyMail({
      locale: 'fr',
      audience,
      association: {name: 'Rives Vertes', hue: 195},
      screenUrl: audience === 'member' ? MEMBER_URL : BUREAU_URL,
      expiresAt: new Date('2026-12-17T07:04:00.000Z'),
      receivedOn: '2026-12-08',
      channel: audience === 'member' ? 'online' : 'in_person',
      memberName: audience === 'member' ? null : 'Jean Morel',
    })
  )
  return {html, doc: new DOMParser().parseFromString(html, 'text/html')}
}

describe('MemberDataCopyReadyMail — copie des données prête (s40, D7)', () => {
  it('membre : titre, échéance au jour de Paris, rappel du fil s24', async () => {
    const {doc} = await renderMail('member')

    expect(doc.documentElement.getAttribute('lang')).toBe('fr')
    expect(doc.querySelector('h1')?.textContent).toBe(
      'Votre copie de données est prête'
    )
    expect(doc.body.textContent).toContain('17 décembre 2026')
    expect(doc.body.textContent).toContain('notes et échanges')
  })

  it('membre : bouton en table et URL en clair vers l’espace, jamais vers le fichier', async () => {
    const {doc, html} = await renderMail('member')
    const links = [...doc.querySelectorAll('a')]

    expect(links.filter((a) => a.href === MEMBER_URL).length).toBe(2)
    expect(links.some((a) => a.textContent === 'Ouvrir mon espace')).toBe(true)
    expect(html).not.toContain('/api/member-data-copy')
  })

  it('bureau : le membre, le canal de la demande et le rappel de la remise, lien vers la fiche', async () => {
    const {doc} = await renderMail('bureau')

    expect(doc.body.textContent).toContain('Jean Morel')
    expect(doc.body.textContent).toContain('08/12/2026')
    expect(doc.body.textContent).toContain('en personne')
    expect(doc.body.textContent).toContain('remise')
    expect(
      [...doc.querySelectorAll('a')].some(
        (a) => a.textContent === 'Ouvrir la fiche' && a.href === BUREAU_URL
      )
    ).toBe(true)
  })
})
