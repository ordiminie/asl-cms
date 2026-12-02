// @vitest-environment jsdom
import {readFileSync} from 'node:fs'
import path from 'node:path'

import {render} from 'react-email'
import {describe, expect, it} from 'vitest'

import {EMAIL_DARK_CLASSES} from './theme'
import WaterReadingsReportMail from './water-readings-report-email'

const IMPORT_URL = 'https://rives-vertes.test/bureau/proprietaires/releves-eau'

const renderMail = async () => {
  const html = await render(
    await WaterReadingsReportMail({
      locale: 'fr',
      association: {name: 'Rives Vertes', hue: 195},
      fileName: 'releves-eau-2027.csv',
      importedAt: new Date('2027-02-12T09:14:00Z'),
      importUrl: IMPORT_URL,
      summary: {
        linesRead: 3,
        linesImported: 2,
        linesRejected: 1,
        readingsRecorded: 4,
        readingsAlreadyPresent: 0,
        parcelMismatches: 0,
        unownedReadings: 0,
        period: {from: '2026-01-10', to: '2026-07-10'},
        rejections: [
          {line: 4, meterNumber: '99XX000004', reason: 'unknown_meter'},
        ],
      },
    })
  )
  return {html, doc: new DOMParser().parseFromString(html, 'text/html')}
}

describe('WaterReadingsReportMail — notification au bureau (s17, écran 3)', () => {
  it('donne l’heure de Paris de l’import et le pied du bureau, sans désinscription', async () => {
    const {doc} = await renderMail()
    const text = doc.body.textContent ?? ''

    expect(doc.documentElement.getAttribute('lang')).toBe('fr')
    expect(text).toContain('le 12/02/2027 à 10:14')
    expect(text).toContain(
      'vous êtes membre du Bureau ou de la Présidence de l’association'
    )
    expect(text.toLowerCase()).not.toContain('désinscri')
  })

  it('pose chaque texte recoloré en sombre sur un fond qui passe aussi en sombre', async () => {
    const {doc} = await renderMail()
    const c = EMAIL_DARK_CLASSES
    const darkText = [
      ...doc.querySelectorAll(`.${c.text}, .${c.textMuted}, .${c.link}`),
    ]

    const nearestPaintedBackground = (element: Element): Element | null => {
      let current: Element | null = element
      while (current) {
        const style = (current as HTMLElement).style
        if (style?.backgroundColor || current.classList.contains(c.background))
          return current
        current = current.parentElement
      }
      return null
    }

    expect(darkText.length).toBeGreaterThan(0)
    const misplaced = darkText.filter(
      (element) =>
        !nearestPaintedBackground(element)?.classList.contains(c.background)
    )
    expect(misplaced).toEqual([])
  })

  it('n’écrit aucune couleur dans le gabarit : toutes viennent de theme.ts', () => {
    const source = readFileSync(
      path.resolve(import.meta.dirname, 'water-readings-report-email.tsx'),
      'utf8'
    )

    expect(source).not.toMatch(/#[0-9A-Fa-f]{3,8}\b/)
    expect(source).not.toMatch(/oklch|rgb\(/)
  })
})
