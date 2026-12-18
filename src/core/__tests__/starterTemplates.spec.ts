import { describe, expect, it } from 'vitest'
import { validateSchemaConstraints } from '@/core/constraintEngine'
import { compileSchemaToSql } from '@/core/sqlCompiler'
import { STARTER_TEMPLATES } from '@/core/templates/starterTemplates'
import { SCHEMA_VERSION } from '@/core/types/schema'

describe('starterTemplates', () => {
  it('includes Blank Canvas first plus 5 curated singular-named templates', () => {
    expect(STARTER_TEMPLATES).toHaveLength(6)
    expect(STARTER_TEMPLATES[0].id).toBe('blank-canvas')
    const blank = STARTER_TEMPLATES[0].build()
    expect(blank.entities).toHaveLength(0)
    expect(blank.relationships).toHaveLength(0)
    expect(validateSchemaConstraints(blank).errorCount).toBe(0)
  })

  it('validates every template with 0 constraint errors and compiles across PostgreSQL, MySQL, and SQLite', () => {
    for (const meta of STARTER_TEMPLATES) {
      const graph = meta.build()
      expect(graph.schemaVersion).toBe(SCHEMA_VERSION)

      const entityIds = new Set(graph.entities.map((e) => e.id))
      for (const attr of graph.attributes) {
        expect(entityIds.has(attr.entityId)).toBe(true)
      }
      for (const rel of graph.relationships) {
        expect(entityIds.has(rel.sourceEntityId)).toBe(true)
        expect(entityIds.has(rel.targetEntityId)).toBe(true)
      }

      const validation = validateSchemaConstraints(graph)
      expect(validation.errorCount, `Constraint errors in ${meta.id}`).toBe(0)

      if (meta.id !== 'blank-canvas') {
        for (const dialect of ['postgresql', 'mysql', 'sqlite'] as const) {
          const compiled = compileSchemaToSql(graph, { dialect })
          expect(compiled.fullCreationSql.length).toBeGreaterThan(0)
        }
      }
    }
  })
})
