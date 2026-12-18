import { describe, expect, it } from 'vitest'
import { diffSchemaToMigration } from '@/core/schemaDiff'
import { compileSchemaToSql } from '@/core/sqlCompiler'
import {
  buildBlogTemplate,
  buildEcommerceTemplate,
  buildUniversityTemplate,
} from '@/core/templates/starterTemplates'
import { createSnapshotFromGraph } from '@/core/types/schema'

describe('sqlCompiler & schemaDiff', () => {
  it('compiles weak entities, M:N junctions, multivalued 1NF tables, custom FK names, and explainMap', () => {
    const univ = buildUniversityTemplate()
    const compiled = compileSchemaToSql(univ, { dialect: 'postgresql' })
    const sql = compiled.fullCreationSql

    expect(sql.indexOf('CREATE TABLE course')).toBeLessThan(
      sql.indexOf('CREATE TABLE course_section'),
    )
    expect(sql).toContain('CONSTRAINT pk_course_section PRIMARY KEY')
    expect(compiled.explainMap.length).toBeGreaterThan(5)
    expect(compiled.explainMap.some((entry) => entry.entityId === 'ent-univ-course')).toBe(true)

    const blog = buildBlogTemplate()
    const blogSql = compileSchemaToSql(blog, { dialect: 'postgresql' })
    expect(blogSql.fullCreationSql).toContain('CREATE TABLE post_tag')
  })

  it('flattens composite attributes and handles derived attribute modes across dialects', () => {
    const ecom = buildEcommerceTemplate()
    const prefixed = compileSchemaToSql(ecom, {
      dialect: 'mysql',
      compositePrefixStyle: 'prefixed',
    })
    expect(prefixed.fullCreationSql).toContain('address_street VARCHAR(160) NOT NULL')
    expect(prefixed.fullCreationSql).toContain('address_city VARCHAR(100) NOT NULL')
    expect(prefixed.fullCreationSql).toContain('AUTO_INCREMENT')

    const flat = compileSchemaToSql(ecom, {
      dialect: 'sqlite',
      compositePrefixStyle: 'flat',
    })
    expect(flat.fullCreationSql).toContain('PRAGMA foreign_keys = ON;')
    expect(flat.fullCreationSql).toContain('street VARCHAR(160) NOT NULL')
    expect(flat.fullCreationSql).toContain('PRIMARY KEY AUTOINCREMENT')

    // Honors custom fkColumnName override
    ecom.relationships[0].fkColumnName = 'buyer_account_id'
    const customFk = compileSchemaToSql(ecom, { dialect: 'postgresql' })
    expect(customFk.fullCreationSql).toContain('buyer_account_id BIGINT NOT NULL')
  })

  it('emits standalone ALTER TABLE constraints, per-table DDL/DML, and relational notation', () => {
    const ecom = buildEcommerceTemplate()
    const pg = compileSchemaToSql(ecom, {
      dialect: 'postgresql',
      includeConstraintLabExamples: true,
    })

    expect(pg.constraintsAlterSql).toContain(
      'ALTER TABLE customer ADD CONSTRAINT pk_customer PRIMARY KEY',
    )
    expect(pg.constraintsAlterSql).toContain(
      'ALTER TABLE customer ADD CONSTRAINT uq_customer_email UNIQUE',
    )
    expect(pg.constraintsAlterSql).toContain(
      'ALTER TABLE purchase_order\n  ADD CONSTRAINT fk_purchase_order_',
    )

    const ordersArtifact = pg.perTable.find((t) => t.tableName === 'purchase_order')
    expect(ordersArtifact).toBeDefined()
    expect(ordersArtifact?.alterSnippetsSql).toContain('ALTER TABLE purchase_order ADD COLUMN')
    expect(ordersArtifact?.dmlSql).toContain('INSERT INTO purchase_order')
    expect(ordersArtifact?.dmlSql).toContain('UPDATE purchase_order')
    expect(ordersArtifact?.dmlSql).toContain('DELETE FROM purchase_order')
    expect(ordersArtifact?.dmlSql).toContain('JOIN customer ON')
    expect(ordersArtifact?.dmlSql).toContain('[Entity Integrity Violation]')

    expect(pg.relationalNotationText).toContain('CUSTOMER(id [PK]')

    const sqlite = compileSchemaToSql(ecom, { dialect: 'sqlite' })
    expect(sqlite.constraintsAlterSql).toContain(
      'SQLite does not support ALTER TABLE ... ADD CONSTRAINT',
    )
  })

  it('detects live ALTER TABLE schema diffs and flags destructive changes', () => {
    const baseGraph = buildEcommerceTemplate()
    const baseline = createSnapshotFromGraph(baseGraph)

    const modified = buildEcommerceTemplate()
    modified.entities = modified.entities.filter((e) => e.id !== 'ent-category')
    modified.relationships = modified.relationships.filter(
      (r) => r.targetEntityId !== 'ent-category' && r.sourceEntityId !== 'ent-category',
    )
    const emailAttr = modified.attributes.find((a) => a.id === 'attr-cust-email')
    if (emailAttr) emailAttr.dataType = 'VARCHAR(50)'
    modified.attributes.push({
      id: 'attr-new-req',
      entityId: 'ent-customer',
      kind: 'simple',
      isSingleValued: true,
      name: 'tax_id',
      dataType: 'VARCHAR(40)',
      isPrimaryKey: false,
      isPartialKey: false,
      isCandidateKey: false,
      isForeignKey: false,
      isUnique: false,
      isNullable: false,
      isAutoIncrement: false,
      isMultiValued: false,
      isDerived: false,
      order: 99,
    })

    const diff = diffSchemaToMigration(baseline, modified, 'postgresql')
    expect(diff.hasChanges).toBe(true)
    expect(diff.destructiveCount).toBeGreaterThanOrEqual(3)
    expect(diff.migrationSql).toContain('DROP TABLE IF EXISTS category;')
    expect(diff.migrationSql).toContain('ALTER TABLE customer ALTER COLUMN email TYPE VARCHAR(50);')
    expect(diff.migrationSql).toContain(
      'ALTER TABLE customer ADD COLUMN tax_id VARCHAR(40) NOT NULL;',
    )
  })
})
