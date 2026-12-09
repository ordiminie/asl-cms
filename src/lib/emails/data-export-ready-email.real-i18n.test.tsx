// @vitest-environment jsdom
import {render} from 'react-email'
import {describe, expect, it} from 'vitest'

import DataExportReadyMail from './data-export-ready-email'

const EXPORT_URL = 'https://rives-vertes.test/bureau/export'

const renderMail = async () => {
  const html = await render(
    await DataExportReadyMail({
      locale: 'fr',
      association: {name: 'Rives Vertes', hue: 195},
      exportUrl: EXPORT_URL,
      expiresAt: new Date('2026-12-16T07:04:00.000Z'),
    })
  )
  return {html, doc: new DOMParser().parseFromString(html, 'text/html')}
}

describe('DataExportReadyMail — archive d’export prête (s38, ADR 086 §5)', () => {
  it('parle la locale reçue et annonce l’archive prête', async () => {
    const {doc} = await renderMail()

    expect(doc.documentElement.getAttribute('lang')).toBe('fr')
    expect(doc.querySelector('h1')?.textContent).toBe(
      'L’export des données est prêt'
    )
    expect(doc.body.textContent).toContain('Rives Vertes')
  })

  it('dit jusqu’à quand l’archive reste disponible, jour de Paris', async () => {
    const {doc} = await renderMail()

    expect(doc.body.textContent).toContain('16 décembre 2026')
  })

  it('mène vers l’écran d’export, jamais vers le fichier', async () => {
    const {doc, html} = await renderMail()
    const hrefs = [...doc.querySelectorAll('a')].map((a) => a.href)

    expect(hrefs).toContain(EXPORT_URL)
    expect(html).not.toContain('/api/data-export')
    expect(doc.body.textContent).toContain('connexion')
  })
})
