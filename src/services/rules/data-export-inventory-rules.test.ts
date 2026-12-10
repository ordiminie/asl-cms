import {describe, expect, it} from 'vitest'

import type {ExportCatalogTable} from '../types/domain/data-export-types'
import {
  EXPORT_EXCLUDED_COLUMNS,
  EXPORT_EXCLUDED_TABLES,
  EXPORT_EXPLICIT_SOURCES,
  exportFileNameOf,
  findUncoveredScopedTables,
  formatUncoveredTablesReport,
  planExportTables,
  SENSITIVE_COLUMN_PATTERN,
} from './data-export-inventory-rules'

const column = (name: string, type = 'text', notNull = false) => ({
  name,
  type,
  notNull,
})

const table = (
  name: string,
  columns: string[],
  primaryKey: string[] = ['id']
): ExportCatalogTable => ({
  table: name,
  columns: columns.map((c) => column(c)),
  primaryKey,
})

describe('exportFileNameOf — nom de fichier déduit, sans base (ADR 084 §2)', () => {
  it('range chaque table sous tables/<table>.csv', () => {
    expect(exportFileNameOf('member_profile')).toBe('tables/member_profile.csv')
    expect(exportFileNameOf('voirie_item')).toBe('tables/voirie_item.csv')
  })
})

describe('registres d’exclusion (ADR 084 §3-4)', () => {
  it('portent tous un motif non vide', () => {
    for (const entry of [
      ...EXPORT_EXCLUDED_TABLES,
      ...EXPORT_EXCLUDED_COLUMNS,
    ]) {
      expect(entry.reason.trim(), JSON.stringify(entry)).not.toBe('')
    }
  })

  it('excluent les tables techniques et l’état de l’export, et elles seules', () => {
    expect(EXPORT_EXCLUDED_TABLES.map((entry) => entry.table).sort()).toEqual(
      [
        'billing_sync_state',
        'data_export',
        'deferred_email',
        'email_send_budget',
        'invoice_status_alert',
        'rate_limit_event',
        'scheduled_job',
      ].sort()
    )
  })

  it('excluent les deux colonnes secrètes', () => {
    expect(
      EXPORT_EXCLUDED_COLUMNS.map(({table: t, column: c}) => `${t}.${c}`)
    ).toEqual([
      'campaign_recipient.unsubscribe_token',
      'member_profile_email.confirmation_token_hash',
    ])
  })

  it('reconnaît un nom de colonne évoquant un secret', () => {
    for (const name of [
      'unsubscribe_token',
      'confirmation_token_hash',
      'client_secret',
      'password',
    ]) {
      expect(SENSITIVE_COLUMN_PATTERN.test(name), name).toBe(true)
    }
    for (const name of ['title', 'organization_id', 'status']) {
      expect(SENSITIVE_COLUMN_PATTERN.test(name), name).toBe(false)
    }
  })
})

describe('planExportTables — l’inventaire d’exécution devient un plan (ADR 084)', () => {
  it('garde chaque table du catalogue, avec son fichier et toutes ses colonnes', () => {
    const plan = planExportTables([
      table('news', ['id', 'organization_id', 'title']),
      table('voirie_item', ['id', 'organization_id', 'label']),
    ])

    expect(plan.tables.map((t) => [t.table, t.fileName])).toEqual([
      ['news', 'tables/news.csv'],
      ['voirie_item', 'tables/voirie_item.csv'],
    ])
    expect(plan.tables[0].columns.map((c) => c.name)).toEqual([
      'id',
      'organization_id',
      'title',
    ])
    expect(plan.tables[0].primaryKey).toEqual(['id'])
  })

  it('garde content_block, scopée par jointure sans organization_id', () => {
    const plan = planExportTables([
      table('content_block', ['id', 'page_id', 'type', 'data']),
    ])

    expect(plan.tables.map((t) => t.table)).toEqual(['content_block'])
  })

  it('retire une table exclue et la liste avec son motif', () => {
    const plan = planExportTables([
      table('news', ['id']),
      table('scheduled_job', ['id', 'idempotency_key']),
    ])

    expect(plan.tables.map((t) => t.table)).toEqual(['news'])
    expect(plan.excludedTables).toEqual([
      {table: 'scheduled_job', reason: expect.any(String)},
    ])
  })

  it('retire une colonne exclue et la liste avec son motif', () => {
    const plan = planExportTables([
      table('campaign_recipient', ['id', 'email', 'unsubscribe_token']),
    ])

    expect(plan.tables[0].columns.map((c) => c.name)).toEqual(['id', 'email'])
    expect(plan.excludedColumns).toEqual([
      {
        table: 'campaign_recipient',
        column: 'unsubscribe_token',
        reason: expect.any(String),
      },
    ])
    expect(plan.undeclaredSensitiveColumns).toEqual([])
  })

  it('retire par défaut une colonne au nom sensible non déclarée, et la signale', () => {
    const plan = planExportTables([
      table('future_table', ['id', 'reset_token', 'label']),
    ])

    expect(plan.tables[0].columns.map((c) => c.name)).toEqual(['id', 'label'])
    expect(plan.undeclaredSensitiveColumns).toEqual([
      {table: 'future_table', column: 'reset_token'},
    ])
  })

  it('échoue en nommant une table exportée sans clé primaire', () => {
    expect(() =>
      planExportTables([table('orphan_table', ['label'], [])])
    ).toThrow('orphan_table')
  })

  it('ne réclame pas de clé primaire à une table exclue', () => {
    expect(() =>
      planExportTables([table('rate_limit_event', ['key'], [])])
    ).not.toThrow()
  })

  it('refuse un registre dont un motif est vide', () => {
    expect(() =>
      planExportTables([table('news', ['id'])], {
        excludedTables: [{table: 'news', reason: '  '}],
        excludedColumns: [],
      })
    ).toThrow('news')
    expect(() =>
      planExportTables([table('news', ['id', 'secret_code'])], {
        excludedTables: [],
        excludedColumns: [{table: 'news', column: 'secret_code', reason: ''}],
      })
    ).toThrow('news.secret_code')
  })
})

describe('findUncoveredScopedTables — complétude de l’export (s39, ADR 087)', () => {
  const noCoverage = {
    exportedTables: [],
    excludedTables: [],
    explicitSources: [],
  }

  it('tient pour couverte une table exportée par le plan', () => {
    expect(
      findUncoveredScopedTables({
        ...noCoverage,
        scopedTables: ['news'],
        exportedTables: ['news'],
      })
    ).toEqual([])
  })

  it('tient pour couverte une table exclue avec son motif', () => {
    expect(
      findUncoveredScopedTables({
        ...noCoverage,
        scopedTables: ['scheduled_job'],
        excludedTables: [{table: 'scheduled_job', reason: 'Technique.'}],
      })
    ).toEqual([])
  })

  it('tient pour couverte une table exportée par une source explicite', () => {
    expect(
      findUncoveredScopedTables({
        ...noCoverage,
        scopedTables: ['member'],
        explicitSources: [
          {
            table: 'member',
            fileName: 'comptes/comptes.csv',
            reason: 'Plan identité.',
          },
        ],
      })
    ).toEqual([])
  })

  it('renvoie une table scopée ni exportée ni exclue', () => {
    expect(
      findUncoveredScopedTables({
        ...noCoverage,
        scopedTables: ['news', 'controle_s39'],
        exportedTables: ['news'],
      })
    ).toEqual(['controle_s39'])
  })

  it('renvoie les fautives triées et dédoublonnées', () => {
    expect(
      findUncoveredScopedTables({
        ...noCoverage,
        scopedTables: ['zeta', 'alpha', 'zeta', 'news'],
        exportedTables: ['news'],
      })
    ).toEqual(['alpha', 'zeta'])
  })

  it('refuse une exclusion sans motif, en nommant la table', () => {
    expect(() =>
      findUncoveredScopedTables({
        ...noCoverage,
        scopedTables: ['scheduled_job'],
        excludedTables: [{table: 'scheduled_job', reason: ' '}],
      })
    ).toThrow('scheduled_job')
  })

  it('refuse une source explicite sans motif ou sans fichier, en nommant la table', () => {
    expect(() =>
      findUncoveredScopedTables({
        ...noCoverage,
        scopedTables: ['member'],
        explicitSources: [
          {table: 'member', fileName: 'comptes/comptes.csv', reason: ''},
        ],
      })
    ).toThrow('member')
    expect(() =>
      findUncoveredScopedTables({
        ...noCoverage,
        scopedTables: ['invitation'],
        explicitSources: [
          {table: 'invitation', fileName: '  ', reason: 'Plan identité.'},
        ],
      })
    ).toThrow('invitation')
  })
})

describe('EXPORT_EXPLICIT_SOURCES — le plan identité exporté sous comptes/ (s39, ADR 087)', () => {
  it('rattache member et invitation à leurs fichiers, et elles seules', () => {
    expect(
      EXPORT_EXPLICIT_SOURCES.map(({table: t, fileName}) => [t, fileName])
    ).toEqual([
      ['member', 'comptes/comptes.csv'],
      ['invitation', 'comptes/invitations.csv'],
    ])
  })

  it('porte un motif non vide pour chaque source', () => {
    for (const entry of EXPORT_EXPLICIT_SOURCES) {
      expect(entry.reason.trim(), entry.table).not.toBe('')
    }
  })
})

describe('formatUncoveredTablesReport — un rapport qui nomme la story (s39, ADR 087)', () => {
  const classification =
    '| `voirie_item` | Chemins et portails de la voirie (s34, ADR 082 §1). |'

  it('nomme chaque table, son fichier de modèle et sa ligne de classement', () => {
    const report = formatUncoveredTablesReport(['voirie_item'], (table) =>
      table === 'voirie_item'
        ? {
            modelFile: 'src/db/models/voirie-item-model.ts',
            classificationLine: classification,
          }
        : {}
    )

    expect(report).toContain(
      `voirie_item — src/db/models/voirie-item-model.ts — ${classification}`
    )
  })

  it('dit quoi faire : exporter, déclarer une source explicite ou exclure avec motif', () => {
    const report = formatUncoveredTablesReport(['voirie_item'], () => ({}))

    expect(report).toContain('RLS forcée')
    expect(report).toContain('EXPORT_EXPLICIT_SOURCES')
    expect(report).toContain('EXPORT_EXCLUDED_TABLES')
  })

  it('dit qu’une table est absente du classement au lieu de planter', () => {
    const report = formatUncoveredTablesReport(['controle_s39'], () => ({}))

    expect(report).toContain('controle_s39 — fichier de modèle introuvable')
    expect(report).toContain('absente du classement de docs/architecture.md')
  })
})
