import {createTranslator} from 'next-intl'
import {describe, expect, it} from 'vitest'

import messages from '../../../messages/fr.json'
import {CSV_BOM} from './csv-writer'
import {buildReadme, type ReadmeTranslator} from './readme-builder'

/**
 * README de l'archive (s38, ADR 084 §8), avec les vrais textes de
 * `messages/fr.json` : ce que le test lit est ce que lit la présidente.
 */
const t = (
  createTranslator as unknown as (options: {
    locale: string
    messages: typeof messages
    namespace: string
  }) => ReadmeTranslator
)({locale: 'fr', messages, namespace: 'DataExport.readme'})

const input = () => ({
  t,
  associationName: 'Rives Vertes',
  startedAt: new Date('2026-12-09T07:00:00.000Z'),
  finishedAt: new Date('2026-12-09T07:04:30.000Z'),
  files: [
    {
      path: 'tables/news.csv',
      description: 'Actualités publiées ou en brouillon.',
      columns: [
        {name: 'id', type: 'uuid', notNull: true},
        {name: 'title', type: 'text', notNull: false},
      ],
    },
    {
      path: 'contenus-structures.json',
      description: 'Contenus structurés.',
    },
  ],
  excludedTables: [{table: 'scheduled_job', reason: 'File technique.'}],
  excludedColumns: [
    {
      table: 'campaign_recipient',
      column: 'unsubscribe_token',
      reason: 'Secret du lien.',
    },
  ],
  undeclaredSensitiveColumns: [{table: 'future_table', column: 'reset_token'}],
  missingFiles: ['fichiers/member-documents/p1/d1-x.pdf'],
})

describe('buildReadme — README.txt (ADR 084 §8)', () => {
  it('commence par le BOM, une seule fois, et finit ses lignes en CRLF', () => {
    const text = buildReadme(input())

    expect(text.startsWith(CSV_BOM)).toBe(true)
    expect(text.split(CSV_BOM)).toHaveLength(2)
    expect(text.replaceAll('\r\n', '')).not.toMatch(/\n/)
  })

  it('documente le séparateur point-virgule et l’encodage', () => {
    const text = buildReadme(input())

    expect(text).toContain('Rives Vertes')
    expect(text).toContain('point-virgule (;)')
    expect(text).toContain('UTF-8')
  })

  it('documente le format exact des dates et heures écrites dans les CSV', () => {
    const text = buildReadme(input())

    expect(text).toContain('AAAA-MM-JJTHH:MM:SS.ffffffZ')
    expect(text).toContain('AAAA-MM-JJTHH:MM:SS.ffffff')
    expect(text).toContain('AAAA-MM-JJ')
  })

  it('liste chaque fichier et chaque colonne, avec son type et son caractère obligatoire', () => {
    const text = buildReadme(input())

    expect(text).toContain('tables/news.csv')
    expect(text).toContain('Actualités publiées ou en brouillon.')
    expect(text).toContain('id (uuid, obligatoire)')
    expect(text).toContain('title (text, facultatif)')
    expect(text).toContain('contenus-structures.json')
  })

  it('liste les exclusions avec leurs motifs', () => {
    const text = buildReadme(input())

    expect(text).toContain('scheduled_job : File technique.')
    expect(text).toContain(
      'campaign_recipient.unsubscribe_token : Secret du lien.'
    )
    expect(text).toContain('future_table.reset_token')
  })

  it('dit que les modèles de documents n’ont pas de fichier d’origine', () => {
    expect(buildReadme(input())).toContain(
      messages.DataExport.readme.documentTemplatesNoFile
    )
  })

  it('liste les fichiers introuvables, ou dit qu’il n’y en a aucun', () => {
    expect(buildReadme(input())).toContain(
      'fichiers/member-documents/p1/d1-x.pdf'
    )
    expect(buildReadme({...input(), missingFiles: []})).toContain(
      messages.DataExport.readme.noMissingFiles
    )
  })

  it('dit que l’archive n’est pas un instantané, avec ses dates de début et de fin', () => {
    const text = buildReadme(input())

    expect(text).toContain('2026-12-09T07:00:00.000Z')
    expect(text).toContain('2026-12-09T07:04:30.000Z')
  })
})

describe('buildReadme — notes facultatives de la copie de membre (s40, choix 11)', () => {
  it('sans notes : le README de s38 est inchangé', () => {
    const text = buildReadme(input())

    expect(text).toContain(messages.DataExport.readme.intro)
    expect(text).toContain(messages.DataExport.readme.documentTemplatesNoFile)
    expect(
      buildReadme({...input(), introNotes: [], originalFilesNotes: undefined})
    ).toBe(text)
  })

  it('rend les notes d’introduction après l’introduction, et remplace la note des fichiers d’origine', () => {
    const text = buildReadme({
      ...input(),
      introNotes: ['Fiches couvertes : Fiche Un.', 'Fil du bureau exclu.'],
      originalFilesNotes: ['Les PDF des factures se lisent dans Mes factures.'],
    })

    const intro = text.indexOf(messages.DataExport.readme.intro)
    const note = text.indexOf('Fiches couvertes : Fiche Un.')
    expect(intro).toBeGreaterThanOrEqual(0)
    expect(note).toBeGreaterThan(intro)
    expect(text).toContain('Fil du bureau exclu.')
    expect(text).toContain('Les PDF des factures se lisent dans Mes factures.')
    expect(text).not.toContain(
      messages.DataExport.readme.documentTemplatesNoFile
    )
  })
})
