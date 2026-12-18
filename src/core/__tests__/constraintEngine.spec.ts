import { describe, expect, it } from 'vitest'
import { validateSchemaConstraints } from '@/core/constraintEngine'
import { buildEcommerceTemplate } from '@/core/templates/starterTemplates'
import { normalizeAttribute, normalizeEntity, normalizeRelationship } from '@/core/types/schema'

describe('constraintEngine', () => {
  it('validates Domain, Key, Entity Integrity, and Referential Integrity violations accurately', () => {
    const graph = buildEcommerceTemplate()

    // 1. Domain error: invalid precision DECIMAL(2,5)
    graph.attributes.push(
      normalizeAttribute({
        id: 'bad-dec',
        entityId: 'ent-customer',
        name: 'discount_rate',
        dataType: 'DECIMAL(2,5)',
        isNullable: false,
      }),
    )

    // 2. Entity Integrity error: nullable PK
    const custPk = graph.attributes.find((a) => a.entityId === 'ent-customer' && a.isPrimaryKey)
    if (custPk) custPk.isNullable = true

    // 3. Key error: duplicate table & missing PK on new table
    graph.entities.push(
      normalizeEntity({
        id: 'ent-dup',
        name: 'customer',
        position: { x: 500, y: 400 },
      }),
    )

    // 4. Referential Integrity errors: FK type mismatch + ON DELETE SET NULL on mandatory FK + unconfirmed cardinality + M:N missing junction
    graph.attributes.push(
      normalizeAttribute({
        id: 'bad-fk-type',
        entityId: 'ent-purchase-order',
        name: 'customer_id',
        dataType: 'VARCHAR(20)',
        isForeignKey: true,
        isNullable: false,
      }),
    )
    const rel = graph.relationships[0]
    rel.onDelete = 'SET NULL'
    rel.targetParticipation = 'total'
    rel.cardinalityConfirmed = false

    graph.relationships.push(
      normalizeRelationship({
        id: 'rel-no-junc',
        name: 'tags',
        sourceEntityId: 'ent-product',
        targetEntityId: 'ent-category',
        cardinality: 'M:N',
        junctionTableName: '',
        position: { x: 0, y: 0 },
      }),
    )

    const summary = validateSchemaConstraints(graph)
    const codes = new Set(summary.diagnostics.map((d) => d.code))

    expect(codes.has('DOMAIN_INVALID_PRECISION')).toBe(true)
    expect(codes.has('ENTITY_PK_NULLABLE')).toBe(true)
    expect(codes.has('KEY_DUPLICATE_TABLE')).toBe(true)
    expect(codes.has('KEY_MISSING_PK')).toBe(true)
    expect(codes.has('REF_FK_TYPE_MISMATCH')).toBe(true)
    expect(codes.has('REF_SET_NULL_ON_MANDATORY')).toBe(true)
    expect(codes.has('REF_UNCONFIRMED_CARDINALITY')).toBe(true)
    expect(codes.has('REF_NM_MISSING_JUNCTION')).toBe(true)
    expect(summary.errorCount).toBeGreaterThanOrEqual(4)
  })

  it('detects cascade chains deeper than 2 levels and circular FK dependencies', () => {
    const graph = buildEcommerceTemplate()
    const c = normalizeEntity({ id: 'ent-c', name: 'team', position: { x: 0, y: 0 } })
    const d = normalizeEntity({ id: 'ent-d', name: 'task', position: { x: 0, y: 0 } })
    graph.entities.push(c, d)
    graph.relationships = [
      normalizeRelationship({
        id: 'r1',
        name: 'r1',
        sourceEntityId: 'ent-customer',
        targetEntityId: 'ent-purchase-order',
        cardinality: '1:N',
        onDelete: 'CASCADE',
        position: { x: 0, y: 0 },
      }),
      normalizeRelationship({
        id: 'r2',
        name: 'r2',
        sourceEntityId: 'ent-purchase-order',
        targetEntityId: 'ent-c',
        cardinality: '1:N',
        onDelete: 'CASCADE',
        position: { x: 0, y: 0 },
      }),
      normalizeRelationship({
        id: 'r3',
        name: 'r3',
        sourceEntityId: 'ent-c',
        targetEntityId: 'ent-d',
        cardinality: '1:N',
        onDelete: 'CASCADE',
        position: { x: 0, y: 0 },
      }),
      normalizeRelationship({
        id: 'r4',
        name: 'r4',
        sourceEntityId: 'ent-d',
        targetEntityId: 'ent-customer',
        cardinality: '1:N',
        onDelete: 'RESTRICT',
        position: { x: 0, y: 0 },
      }),
    ]

    const summary = validateSchemaConstraints(graph)
    const codes = new Set(summary.diagnostics.map((d) => d.code))
    expect(codes.has('REF_CASCADE_DEPTH')).toBe(true)
    expect(codes.has('REF_CIRCULAR_FK')).toBe(true)
  })

  it('flags empty composite attributes, non-atomic PKs, partial keys on strong entities, and weak relationship mismatches', () => {
    const graph = buildEcommerceTemplate()
    graph.attributes.push(
      normalizeAttribute({
        id: 'empty-comp',
        entityId: 'ent-customer',
        kind: 'composite',
        name: 'empty_addr',
      }),
      normalizeAttribute({
        id: 'non-atomic-pk',
        entityId: 'ent-customer',
        kind: 'multivalued',
        isMultiValued: true,
        isPrimaryKey: true,
        isNullable: false,
        name: 'bad_pk',
      }),
      normalizeAttribute({
        id: 'part-on-strong',
        entityId: 'ent-product',
        isPartialKey: true,
        isNullable: false,
        name: 'bad_part',
      }),
    )
    graph.relationships[0].relationshipType = 'weak'

    const codes = new Set(validateSchemaConstraints(graph).diagnostics.map((d) => d.code))
    expect(codes.has('DOMAIN_COMPOSITE_EMPTY')).toBe(true)
    expect(codes.has('ENTITY_PK_NON_ATOMIC')).toBe(true)
    expect(codes.has('KEY_PARTIAL_ON_STRONG')).toBe(true)
    expect(codes.has('REF_WEAK_REL_MISMATCH')).toBe(true)
  })
})
