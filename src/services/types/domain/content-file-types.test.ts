import {describe, expect, it} from 'vitest'

import {
  buildContentFileKey,
  CONTENT_FILE_SCOPES,
  ContentFileScopeConst,
  getContentFileFormatFromKey,
  isContentFileKeyAllowed,
  validateContentFile,
} from './content-file-types'
import {
  buildPageBlockFileKey,
  isPageBlockFileKeyAllowed,
} from './page-block-types'
import {
  buildSharedDocumentFileKey,
  SHARED_DOCUMENT_KEY_PREFIX,
} from './shared-document-types'

const ORG_ID = '11111111-1111-4111-8111-111111111111'
const OTHER_ORG_ID = '22222222-2222-4222-8222-222222222222'
const NEWS_ID = '33333333-3333-4333-8333-333333333333'
const PAGE_ID = '44444444-4444-4444-8444-444444444444'
const BLOCK_ID = '55555555-5555-4555-8555-555555555555'

const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
])

describe('registre des portées de fichiers de contenu (ADR 023)', () => {
  it("déclare les pages, les actualités, les fiches du bureau, les analyses d'eau et la voirie", () => {
    expect(CONTENT_FILE_SCOPES).toEqual([
      'pages',
      'news',
      'board',
      'water-analysis',
      'voirie',
    ])
  })
})

describe('portée de la voirie (s34, ADR 082)', () => {
  it.each(['png', 'jpeg', 'webp'] as const)(
    "construit la clé %s du plan sous le préfixe de l'association, acceptée",
    (format) => {
      const key = buildContentFileKey(
        ORG_ID,
        ContentFileScopeConst.VOIRIE,
        ORG_ID,
        'plan',
        format
      )

      expect(key).toMatch(
        new RegExp(
          `^${ORG_ID}/voirie/${ORG_ID}/plan-[0-9a-f-]{36}\\.${format}$`
        )
      )
      expect(isContentFileKeyAllowed(ORG_ID, key)).toBe(true)
    }
  )

  it("refuse la clé du plan d'une autre association", () => {
    const key = buildContentFileKey(
      OTHER_ORG_ID,
      ContentFileScopeConst.VOIRIE,
      OTHER_ORG_ID,
      'plan',
      'png'
    )

    expect(isContentFileKeyAllowed(ORG_ID, key)).toBe(false)
  })
})

describe("portée des analyses d'eau (s09)", () => {
  const ANALYSIS_ID = '66666666-6666-4666-8666-666666666666'

  it.each([
    ['poster', 'png'],
    ['report', 'pdf'],
  ] as const)(
    "construit une clé %s acceptée sous le préfixe de l'association",
    (slot, format) => {
      const key = buildContentFileKey(
        ORG_ID,
        ContentFileScopeConst.WATER_ANALYSIS,
        ANALYSIS_ID,
        slot,
        format
      )

      expect(key).toMatch(
        new RegExp(
          `^${ORG_ID}/water-analysis/${ANALYSIS_ID}/${slot}-[0-9a-f-]{36}\\.${format}$`
        )
      )
      expect(isContentFileKeyAllowed(ORG_ID, key)).toBe(true)
    }
  )

  it("refuse la clé d'une autre association", () => {
    const key = buildContentFileKey(
      ORG_ID,
      ContentFileScopeConst.WATER_ANALYSIS,
      ANALYSIS_ID,
      'report',
      'pdf'
    )

    expect(isContentFileKeyAllowed(OTHER_ORG_ID, key)).toBe(false)
  })

  it('refuse une remontée, un segment vide ou une extension inconnue', () => {
    expect(
      isContentFileKeyAllowed(
        ORG_ID,
        `${ORG_ID}/water-analysis/${ANALYSIS_ID}/../../${OTHER_ORG_ID}/water-analysis/x.pdf`
      )
    ).toBe(false)
    expect(
      isContentFileKeyAllowed(ORG_ID, `${ORG_ID}/water-analysis//report.pdf`)
    ).toBe(false)
    expect(
      isContentFileKeyAllowed(
        ORG_ID,
        `${ORG_ID}/water-analysis/${ANALYSIS_ID}/report-abc.exe`
      )
    ).toBe(false)
  })

  it('laisse les clés de pages et d’actualités acceptées', () => {
    expect(
      isContentFileKeyAllowed(ORG_ID, `${ORG_ID}/pages/${PAGE_ID}/b-abc.pdf`)
    ).toBe(true)
    expect(
      isContentFileKeyAllowed(ORG_ID, `${ORG_ID}/news/${NEWS_ID}/image-abc.png`)
    ).toBe(true)
  })

  it('reste hors du chemin historique des pages', () => {
    const key = `${ORG_ID}/water-analysis/${ANALYSIS_ID}/report-abc.pdf`
    expect(isPageBlockFileKeyAllowed(ORG_ID, key)).toBe(false)
  })
})

describe('buildContentFileKey', () => {
  it("construit une clé d'actualité sous le préfixe de l'association", () => {
    const key = buildContentFileKey(
      ORG_ID,
      ContentFileScopeConst.NEWS,
      NEWS_ID,
      'image',
      'webp'
    )

    expect(key).toMatch(
      new RegExp(`^${ORG_ID}/news/${NEWS_ID}/image-[0-9a-f-]{36}\\.webp$`)
    )
    expect(isContentFileKeyAllowed(ORG_ID, key)).toBe(true)
  })

  it('refuse un identifiant qui ne serait pas un UUID', () => {
    expect(() =>
      buildContentFileKey(
        '../x',
        ContentFileScopeConst.NEWS,
        NEWS_ID,
        'image',
        'png'
      )
    ).toThrow()
    expect(() =>
      buildContentFileKey(
        ORG_ID,
        ContentFileScopeConst.NEWS,
        'a/b',
        'image',
        'png'
      )
    ).toThrow()
    expect(() =>
      buildContentFileKey(
        ORG_ID,
        ContentFileScopeConst.NEWS,
        NEWS_ID,
        '../x',
        'png'
      )
    ).toThrow()
  })

  it('la clé de page reste celle de s04, octet pour octet', () => {
    const key = buildPageBlockFileKey(ORG_ID, PAGE_ID, BLOCK_ID, 'png')

    expect(key).toMatch(
      new RegExp(`^${ORG_ID}/pages/${PAGE_ID}/${BLOCK_ID}-[0-9a-f-]{36}\\.png$`)
    )
    expect(isContentFileKeyAllowed(ORG_ID, key)).toBe(true)
    expect(isPageBlockFileKeyAllowed(ORG_ID, key)).toBe(true)
  })
})

describe('isContentFileKeyAllowed', () => {
  const newsKey = `${ORG_ID}/news/${NEWS_ID}/image-abc.png`

  it('accepte une clé de portée enregistrée', () => {
    expect(isContentFileKeyAllowed(ORG_ID, newsKey)).toBe(true)
    expect(
      isContentFileKeyAllowed(ORG_ID, `${ORG_ID}/pages/${PAGE_ID}/b-abc.pdf`)
    ).toBe(true)
  })

  it("refuse une clé d'une autre association", () => {
    expect(isContentFileKeyAllowed(OTHER_ORG_ID, newsKey)).toBe(false)
  })

  it('refuse une portée inconnue', () => {
    expect(
      isContentFileKeyAllowed(ORG_ID, `${ORG_ID}/identity/logo-abc.png`)
    ).toBe(false)
    expect(
      isContentFileKeyAllowed(ORG_ID, `${ORG_ID}/secret/${NEWS_ID}/a.png`)
    ).toBe(false)
  })

  it('refuse une remontée de chemin', () => {
    expect(
      isContentFileKeyAllowed(
        ORG_ID,
        `${ORG_ID}/news/${NEWS_ID}/../../${OTHER_ORG_ID}/news/x.png`
      )
    ).toBe(false)
  })

  it('refuse un segment vide', () => {
    expect(isContentFileKeyAllowed(ORG_ID, `${ORG_ID}/news//image.png`)).toBe(
      false
    )
  })

  it('refuse une extension inconnue', () => {
    expect(
      isContentFileKeyAllowed(ORG_ID, `${ORG_ID}/news/${NEWS_ID}/image-abc.svg`)
    ).toBe(false)
  })

  it('restreint à une portée quand on la précise', () => {
    expect(isPageBlockFileKeyAllowed(ORG_ID, newsKey)).toBe(false)
    expect(
      isContentFileKeyAllowed(ORG_ID, newsKey, [ContentFileScopeConst.PAGES])
    ).toBe(false)
  })
})

describe('format et signature', () => {
  it("relit le format depuis l'extension", () => {
    expect(getContentFileFormatFromKey('a/b/c.jpeg')).toBe('jpeg')
    expect(getContentFileFormatFromKey('a/b/c.exe')).toBeUndefined()
  })

  it('réemploie la validation par signature binaire de s04', () => {
    expect(validateContentFile('image', PNG_BYTES)).toEqual({
      valid: true,
      format: 'png',
    })
    expect(validateContentFile('document', PNG_BYTES)).toEqual({
      valid: false,
      reason: 'format',
    })
  })
})

describe('garde — les documents partagés restent hors des portées publiques (s31, ADR 069)', () => {
  const DOCUMENT_ID = '77777777-7777-4777-8777-777777777777'

  it("la portée des documents partagés n'est pas une portée de contenu", () => {
    expect(CONTENT_FILE_SCOPES as readonly string[]).not.toContain(
      SHARED_DOCUMENT_KEY_PREFIX
    )
  })

  it('la route publique refuse la clé d un document partagé', () => {
    const key = buildSharedDocumentFileKey(ORG_ID, DOCUMENT_ID)

    expect(isContentFileKeyAllowed(ORG_ID, key)).toBe(false)
  })
})
