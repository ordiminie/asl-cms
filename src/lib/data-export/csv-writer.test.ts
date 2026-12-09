import {describe, expect, it} from 'vitest'

import {readCsv} from '@/lib/import/csv-reader'

import {
  createCsvStream,
  CSV_BOM,
  CSV_SEPARATOR,
  csvHeaderLine,
  csvRowLine,
  serializeCsvValue,
} from './csv-writer'

/**
 * Écrivain CSV de l'export (s38, ADR 084 §7) : UTF-8 avec BOM, `;`, CRLF,
 * guillemets doublés, neutralisation des formules. Relu par le lecteur de
 * l'ADR 047 : ce que l'export écrit, l'import sait le relire.
 */

const collect = async (stream: NodeJS.ReadableStream): Promise<string> => {
  const chunks: Buffer[] = []
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string))
  }
  return Buffer.concat(chunks).toString('utf8')
}

async function* batches<T>(...pages: T[][]): AsyncGenerator<T[]> {
  for (const page of pages) yield page
}

const tricky: unknown[] = [
  'a;b',
  'il a dit "oui"',
  'ligne\r\nsuivante',
  'fin\nde ligne',
  '',
  null,
  undefined,
  new Date('2026-12-09T07:30:00.000Z'),
  {cle: 'valeur', n: 1},
  ['x', 'y'],
  '12.50',
  true,
  false,
  42,
]

describe('serializeCsvValue — une valeur, une cellule (ADR 084 §7)', () => {
  it('écrit vide pour une valeur absente', () => {
    expect(serializeCsvValue(null)).toBe('')
    expect(serializeCsvValue(undefined)).toBe('')
    expect(serializeCsvValue('')).toBe('')
  })

  it('écrit les dates en ISO 8601 UTC, les booléens en true/false', () => {
    expect(serializeCsvValue(new Date('2026-12-09T07:30:00.123Z'))).toBe(
      '2026-12-09T07:30:00.123000Z'
    )
    expect(serializeCsvValue(true)).toBe('true')
    expect(serializeCsvValue(false)).toBe('false')
  })

  it('écrit une date déjà normalisée par la base telle quelle, au même format qu’un Date', () => {
    expect(serializeCsvValue('2026-12-09T09:40:44.286151Z')).toBe(
      '2026-12-09T09:40:44.286151Z'
    )
    expect(serializeCsvValue('2026-12-09T09:40:44.286151')).toBe(
      '2026-12-09T09:40:44.286151'
    )
    expect(serializeCsvValue('2026-12-09')).toBe('2026-12-09')
    expect(serializeCsvValue(new Date('2026-12-09T09:40:44.286Z'))).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/
    )
  })

  it('écrit jsonb et tableaux en JSON compact, les nombres tels quels', () => {
    expect(serializeCsvValue({cle: 'valeur', n: 1})).toBe(
      '{"cle":"valeur","n":1}'
    )
    expect(serializeCsvValue(['x', 'y'])).toBe('["x","y"]')
    expect(serializeCsvValue(42)).toBe('42')
    expect(serializeCsvValue('12.50')).toBe('12.50')
  })

  it('neutralise une cellule qui commencerait une formule', () => {
    expect(serializeCsvValue('=1+1')).toBe("'=1+1")
    expect(serializeCsvValue('@x')).toBe("'@x")
    expect(serializeCsvValue('-2+3+cmd|x')).toBe("'-2+3+cmd|x")
    expect(serializeCsvValue('+SUM(A1)')).toBe("'+SUM(A1)")
    expect(serializeCsvValue('\tcache')).toBe("'\tcache")
    expect(serializeCsvValue('\rcache')).toBe("'\rcache")
  })

  it('laisse intacts un téléphone, un nombre signé et du texte ordinaire', () => {
    expect(serializeCsvValue('+33 6 12 34 56 78')).toBe('+33 6 12 34 56 78')
    expect(serializeCsvValue('-12,5')).toBe('-12,5')
    expect(serializeCsvValue('Chemin des pins')).toBe('Chemin des pins')
  })
})

describe('csvHeaderLine / csvRowLine — une ligne par enregistrement', () => {
  it('sépare par point-virgule et termine par CRLF', () => {
    expect(CSV_SEPARATOR).toBe(';')
    expect(csvHeaderLine(['id', 'title'])).toBe('id;title\r\n')
    expect(csvRowLine(['1', 'Titre'])).toBe('1;Titre\r\n')
  })

  it('met entre guillemets, doublés, un champ à ; " CR ou LF', () => {
    expect(csvRowLine(['a;b', 'il a dit "oui"', 'x\ny'])).toBe(
      '"a;b";"il a dit ""oui""";"x\ny"\r\n'
    )
  })
})

describe('createCsvStream — un fichier entier, tiré page par page', () => {
  it('porte le BOM une seule fois, en tête', async () => {
    const text = await collect(
      createCsvStream(['a', 'b'], batches([['1', '2']], [['3', '4']]))
    )

    expect(text.startsWith(CSV_BOM)).toBe(true)
    expect(text.split(CSV_BOM)).toHaveLength(2)
    expect(text).toBe(`${CSV_BOM}a;b\r\n1;2\r\n3;4\r\n`)
  })

  it('réduit une table vide à son en-tête', async () => {
    expect(await collect(createCsvStream(['a', 'b'], batches()))).toBe(
      `${CSV_BOM}a;b\r\n`
    )
  })

  it('garde le nombre de colonnes de l’en-tête sur chaque ligne, relu par le lecteur de l’ADR 047', async () => {
    const headers = tricky.map((_, index) => `col_${index}`)
    const rows = [
      tricky,
      [...tricky].reverse(),
      tricky.map((_, index) => (index === 0 ? 'seule' : null)),
    ]
    const text = await collect(createCsvStream(headers, batches(rows)))

    const result = readCsv(new TextEncoder().encode(text))
    if (!result.ok) throw new Error(result.reason)

    expect(result.table.encoding).toBe('utf-8')
    expect(result.table.headers).toEqual(headers)
    expect(result.table.records).toHaveLength(3)
    for (const record of result.table.records) {
      expect(record.wellFormed).toBe(true)
      expect(record.values).toHaveLength(headers.length)
    }
    expect(result.table.records[0].values.slice(0, 4)).toEqual([
      'a;b',
      'il a dit "oui"',
      'ligne\r\nsuivante',
      'fin\nde ligne',
    ])
  })
})
