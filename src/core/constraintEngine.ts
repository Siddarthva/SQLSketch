import type { AttributeDef, EntityDef, RelationshipDef, SchemaGraph } from '@/core/types/schema'

export type ConstraintFamily =
  'domain' | 'key' | 'entity-integrity' | 'referential-integrity' | 'semantic'

export type ConstraintSeverity = 'error' | 'warning' | 'hint'

export interface ConstraintDiagnostic {
  id: string
  family: ConstraintFamily
  category: string
  severity: ConstraintSeverity
  code: string
  message: string
  suggestion: string
  entityId?: string
  attributeId?: string
  relationshipId?: string
}

export interface ConstraintSummary {
  errorCount: number
  warningCount: number
  hintCount: number
  diagnostics: ConstraintDiagnostic[]
}

const RESERVED_SQL_KEYWORDS = new Set([
  'user',
  'order',
  'group',
  'select',
  'table',
  'index',
  'key',
  'check',
  'default',
  'values',
  'where',
  'from',
  'join',
  'create',
  'drop',
  'alter',
  'primary',
  'foreign',
  'references',
  'constraint',
  'null',
  'true',
  'false',
])

const VALID_TYPE_REGEX =
  /^(INT|INTEGER|BIGINT|SMALLINT|TINYINT|SERIAL|BIGSERIAL|FLOAT|DOUBLE|REAL|BOOLEAN|BOOL|DATE|TIME|DATETIME|TIMESTAMP|TIMESTAMPTZ|UUID|JSON|JSONB|TEXT|BLOB|BYTEA|DECIMAL\(\d+,\s*\d+\)|NUMERIC\(\d+,\s*\d+\)|VARCHAR\(\d+\)|CHAR\(\d+\))$/i

function normalizeBaseTypeFamily(dataType: string): string {
  const upper = dataType.trim().toUpperCase()
  if (/^(INT|INTEGER|SERIAL)$/.test(upper)) return 'int'
  if (/^(BIGINT|BIGSERIAL)$/.test(upper)) return 'bigint'
  if (/^(SMALLINT|TINYINT)$/.test(upper)) return 'smallint'
  if (/^(DECIMAL|NUMERIC)/.test(upper)) return 'decimal'
  if (/^(FLOAT|DOUBLE|REAL)/.test(upper)) return 'float'
  if (/^(VARCHAR|CHAR|TEXT)/.test(upper)) return 'text'
  if (/^(BOOLEAN|BOOL)$/.test(upper)) return 'boolean'
  if (/^(DATE|TIME|DATETIME|TIMESTAMP|TIMESTAMPTZ)$/.test(upper)) return 'datetime'
  if (upper === 'UUID') return 'uuid'
  if (upper === 'JSON' || upper === 'JSONB') return 'json'
  if (upper === 'BLOB' || upper === 'BYTEA') return 'blob'
  return upper.toLowerCase()
}

function isDomainTypeCompatible(sourceType: string, targetType: string): boolean {
  const a = normalizeBaseTypeFamily(sourceType)
  const b = normalizeBaseTypeFamily(targetType)
  if (a === b) return true
  if ((a === 'int' || a === 'bigint') && (b === 'int' || b === 'bigint')) return true
  return false
}

function hasBalancedParens(expr: string): boolean {
  let depth = 0
  for (const ch of expr) {
    if (ch === '(') depth += 1
    if (ch === ')') {
      depth -= 1
      if (depth < 0) return false
    }
  }
  return depth === 0
}

function validateAttributeDomain(
  entity: EntityDef,
  attr: AttributeDef,
  diagnostics: ConstraintDiagnostic[],
) {
  const cleanType = attr.dataType.trim()
  if (!VALID_TYPE_REGEX.test(cleanType)) {
    diagnostics.push({
      id: `dom-type-${attr.id}`,
      family: 'domain',
      category: 'Domain Constraints',
      severity: 'error',
      code: 'DOMAIN_INVALID_TYPE',
      message: `${entity.name}.${attr.name}: invalid or unsupported SQL data type "${attr.dataType}".`,
      suggestion:
        'Choose a valid SQL domain type such as INT, BIGINT, DECIMAL(10,2), or VARCHAR(120).',
      entityId: entity.id,
      attributeId: attr.id,
    })
  } else {
    const decMatch = cleanType.match(/^(?:DECIMAL|NUMERIC)\((\d+),\s*(\d+)\)$/i)
    if (decMatch) {
      const precision = Number(decMatch[1])
      const scale = Number(decMatch[2])
      if (scale > precision || precision <= 0) {
        diagnostics.push({
          id: `dom-dec-${attr.id}`,
          family: 'domain',
          category: 'Domain Constraints',
          severity: 'error',
          code: 'DOMAIN_INVALID_PRECISION',
          message: `${entity.name}.${attr.name}: scale (${scale}) cannot exceed precision (${precision}) in ${cleanType}.`,
          suggestion: 'Set precision >= scale (for example DECIMAL(10,2)).',
          entityId: entity.id,
          attributeId: attr.id,
        })
      }
    }
  }

  if (attr.kind === 'composite') {
    diagnostics.push({
      id: `dom-comp-${attr.id}`,
      family: 'domain',
      category: 'Domain Constraints',
      severity: 'hint',
      code: 'DOMAIN_COMPOSITE_1NF',
      message: `${entity.name}.${attr.name} is a Composite attribute.`,
      suggestion: '1NF SQL compilation flattens its nested child attributes into atomic columns.',
      entityId: entity.id,
      attributeId: attr.id,
    })
  }

  if (attr.kind === 'multivalued' || attr.isMultiValued) {
    diagnostics.push({
      id: `dom-mv-${attr.id}`,
      family: 'domain',
      category: 'Domain Constraints',
      severity: 'hint',
      code: 'DOMAIN_MULTIVALUED_1NF',
      message: `${entity.name}.${attr.name} is a Multivalued attribute.`,
      suggestion: `1NF SQL compilation normalizes it into child table "${entity.name}_${attr.name}".`,
      entityId: entity.id,
      attributeId: attr.id,
    })
  }

  if (attr.kind === 'derived' || attr.isDerived) {
    diagnostics.push({
      id: `dom-drv-${attr.id}`,
      family: 'domain',
      category: 'Domain Constraints',
      severity: 'hint',
      code: 'DOMAIN_DERIVED_ATTRIBUTE',
      message: `${entity.name}.${attr.name} is a Derived attribute.`,
      suggestion:
        'Omitted from base storage by default to avoid redundancy, or emitted as a computed column/view.',
      entityId: entity.id,
      attributeId: attr.id,
    })
  }

  if (attr.defaultValue !== undefined && attr.defaultValue.trim() !== '') {
    const def = attr.defaultValue.trim()
    const family = normalizeBaseTypeFamily(cleanType)
    const isNumericLiteral = /^-?\d+(?:\.\d+)?$/.test(def)
    const isBoolLiteral = /^(true|false|0|1)$/i.test(def)
    const isQuoted = /^'.*'$/.test(def)
    const isSqlFunc = /\(\)$|^CURRENT_TIMESTAMP$/i.test(def)

    if (
      (family === 'int' ||
        family === 'bigint' ||
        family === 'smallint' ||
        family === 'decimal' ||
        family === 'float') &&
      !isNumericLiteral &&
      !isSqlFunc
    ) {
      diagnostics.push({
        id: `dom-def-num-${attr.id}`,
        family: 'domain',
        category: 'Domain Constraints',
        severity: 'warning',
        code: 'DOMAIN_DEFAULT_MISMATCH',
        message: `${entity.name}.${attr.name}: default "${def}" does not look numeric for ${cleanType}.`,
        suggestion: 'Use an unquoted numeric literal like 0 or 1.',
        entityId: entity.id,
        attributeId: attr.id,
      })
    } else if (family === 'boolean' && !isBoolLiteral) {
      diagnostics.push({
        id: `dom-def-bool-${attr.id}`,
        family: 'domain',
        category: 'Domain Constraints',
        severity: 'warning',
        code: 'DOMAIN_DEFAULT_MISMATCH',
        message: `${entity.name}.${attr.name}: default "${def}" is invalid for BOOLEAN.`,
        suggestion: 'Use true or false.',
        entityId: entity.id,
        attributeId: attr.id,
      })
    } else if (family === 'text' && !isQuoted && !isSqlFunc) {
      diagnostics.push({
        id: `dom-def-str-${attr.id}`,
        family: 'domain',
        category: 'Domain Constraints',
        severity: 'warning',
        code: 'DOMAIN_DEFAULT_UNQUOTED',
        message: `${entity.name}.${attr.name}: string default "${def}" should be single-quoted.`,
        suggestion: `Wrap text default in single quotes, e.g. '${def}'.`,
        entityId: entity.id,
        attributeId: attr.id,
      })
    }
  }

  if (attr.checkConstraint !== undefined && attr.checkConstraint.trim() !== '') {
    const chk = attr.checkConstraint.trim()
    if (!hasBalancedParens(chk)) {
      diagnostics.push({
        id: `dom-chk-${attr.id}`,
        family: 'domain',
        category: 'Domain Constraints',
        severity: 'warning',
        code: 'DOMAIN_CHECK_SYNTAX',
        message: `${entity.name}.${attr.name}: CHECK constraint "${chk}" has unbalanced parentheses.`,
        suggestion: 'Verify the CHECK expression syntax.',
        entityId: entity.id,
        attributeId: attr.id,
      })
    }
  }

  if (attr.allowedValues?.some((v) => v.trim() === '')) {
    diagnostics.push({
      id: `dom-enum-${attr.id}`,
      family: 'domain',
      category: 'Domain Constraints',
      severity: 'warning',
      code: 'DOMAIN_EMPTY_ENUM',
      message: `${entity.name}.${attr.name}: allowed ENUM values contain an empty entry.`,
      suggestion: 'Remove empty domain enum items.',
      entityId: entity.id,
      attributeId: attr.id,
    })
  }
}

function computeCascadeDepths(relationships: RelationshipDef[]): Map<string, number> {
  // Edges from parent -> child where onDelete === 'CASCADE'
  const childrenMap = new Map<string, string[]>()
  for (const rel of relationships) {
    if (rel.onDelete !== 'CASCADE') continue
    if (rel.cardinality === '1:N' || rel.cardinality === '1:1') {
      const list = childrenMap.get(rel.sourceEntityId) ?? []
      list.push(rel.targetEntityId)
      childrenMap.set(rel.sourceEntityId, list)
    } else if (rel.cardinality === 'N:1') {
      const list = childrenMap.get(rel.targetEntityId) ?? []
      list.push(rel.sourceEntityId)
      childrenMap.set(rel.targetEntityId, list)
    }
  }

  const depths = new Map<string, number>()

  function dfs(node: string, visiting: Set<string>): number {
    if (visiting.has(node)) return 0
    const cached = depths.get(node)
    if (cached !== undefined) return cached
    visiting.add(node)
    let maxChild = 0
    for (const child of childrenMap.get(node) ?? []) {
      maxChild = Math.max(maxChild, 1 + dfs(child, visiting))
    }
    visiting.delete(node)
    depths.set(node, maxChild)
    return maxChild
  }

  for (const key of childrenMap.keys()) {
    dfs(key, new Set())
  }
  return depths
}

function detectFkCycles(relationships: RelationshipDef[]): string[][] {
  // Directed edge from child (FK holder) -> parent (referenced PK)
  const adj = new Map<string, { to: string; relId: string }[]>()
  for (const rel of relationships) {
    if (rel.cardinality === 'M:N' || rel.isRecursive || rel.sourceEntityId === rel.targetEntityId) {
      continue
    }
    const child = rel.cardinality === 'N:1' ? rel.sourceEntityId : rel.targetEntityId
    const parent = rel.cardinality === 'N:1' ? rel.targetEntityId : rel.sourceEntityId
    const list = adj.get(child) ?? []
    list.push({ to: parent, relId: rel.id })
    adj.set(child, list)
  }

  const cycles: string[][] = []
  const visited = new Set<string>()
  const stack = new Set<string>()
  const path: string[] = []

  function dfs(node: string) {
    visited.add(node)
    stack.add(node)
    path.push(node)

    for (const edge of adj.get(node) ?? []) {
      if (!visited.has(edge.to)) {
        dfs(edge.to)
      } else if (stack.has(edge.to)) {
        const start = path.indexOf(edge.to)
        if (start !== -1) {
          cycles.push([...path.slice(start), edge.to])
        }
      }
    }

    path.pop()
    stack.delete(node)
  }

  for (const node of adj.keys()) {
    if (!visited.has(node)) {
      dfs(node)
    }
  }
  return cycles
}

export function validateSchemaConstraints(graph: SchemaGraph): ConstraintSummary {
  const diagnostics: ConstraintDiagnostic[] = []
  const entityMap = new Map<string, EntityDef>()
  const attrsByEntity = new Map<string, AttributeDef[]>()

  for (const ent of graph.entities) {
    entityMap.set(ent.id, ent)
    attrsByEntity.set(ent.id, [])
  }
  for (const attr of graph.attributes) {
    const list = attrsByEntity.get(attr.entityId)
    if (list) list.push(attr)
  }

  // 1. Duplicate Table Names
  const tableNameCounts = new Map<string, EntityDef[]>()
  for (const ent of graph.entities) {
    const key = ent.name.trim().toLowerCase()
    const list = tableNameCounts.get(key) ?? []
    list.push(ent)
    tableNameCounts.set(key, list)
  }
  for (const [name, list] of tableNameCounts.entries()) {
    if (!name) {
      for (const ent of list) {
        diagnostics.push({
          id: `key-empty-tbl-${ent.id}`,
          family: 'key',
          category: 'Key / Uniqueness Constraints',
          severity: 'error',
          code: 'KEY_EMPTY_TABLE_NAME',
          message: `Entity "${ent.id}" has an empty table name.`,
          suggestion: 'Provide a non-empty SQL identifier for the table.',
          entityId: ent.id,
        })
      }
      continue
    }
    if (list.length > 1) {
      for (const ent of list) {
        diagnostics.push({
          id: `key-dup-tbl-${ent.id}`,
          family: 'key',
          category: 'Key / Uniqueness Constraints',
          severity: 'error',
          code: 'KEY_DUPLICATE_TABLE',
          message: `Duplicate table name "${ent.name}" collides in generated DDL.`,
          suggestion: 'Give every entity a unique table name.',
          entityId: ent.id,
        })
      }
    }
  }

  // 2. Per-Entity Rules (Domain, Key, Entity Integrity, Weak Entities, Semantic)
  const indexNames = new Map<string, string>()
  const ckNames = new Map<string, string>()

  for (const ent of graph.entities) {
    const entAttrs = attrsByEntity.get(ent.id) ?? []

    if (RESERVED_SQL_KEYWORDS.has(ent.name.trim().toLowerCase())) {
      diagnostics.push({
        id: `key-res-tbl-${ent.id}`,
        family: 'key',
        category: 'Key / Uniqueness Constraints',
        severity: 'warning',
        code: 'KEY_RESERVED_WORD',
        message: `Table name "${ent.name}" is a reserved SQL keyword.`,
        suggestion: 'Rename or enable quoted identifiers in SQL Studio.',
        entityId: ent.id,
      })
    }

    // Duplicate columns within entity
    const colCounts = new Map<string, AttributeDef[]>()
    for (const attr of entAttrs) {
      const key = attr.name.trim().toLowerCase()
      const list = colCounts.get(key) ?? []
      list.push(attr)
      colCounts.set(key, list)
    }
    for (const [colName, list] of colCounts.entries()) {
      if (!colName) {
        for (const attr of list) {
          diagnostics.push({
            id: `key-empty-col-${attr.id}`,
            family: 'key',
            category: 'Key / Uniqueness Constraints',
            severity: 'error',
            code: 'KEY_EMPTY_COLUMN_NAME',
            message: `${ent.name} contains an attribute with an empty name.`,
            suggestion: 'Provide a valid column name.',
            entityId: ent.id,
            attributeId: attr.id,
          })
        }
      } else if (list.length > 1) {
        for (const attr of list) {
          diagnostics.push({
            id: `key-dup-col-${attr.id}`,
            family: 'key',
            category: 'Key / Uniqueness Constraints',
            severity: 'error',
            code: 'KEY_DUPLICATE_COLUMN',
            message: `${ent.name}.${attr.name}: duplicate column name inside table "${ent.name}".`,
            suggestion: 'Rename one of the duplicate columns.',
            entityId: ent.id,
            attributeId: attr.id,
          })
        }
      }
    }

    const pkCols = entAttrs.filter((a) => a.isPrimaryKey)
    const partialCols = entAttrs.filter((a) => a.isPartialKey)
    const singleCandidateKeys = entAttrs.filter(
      (a) => !a.isPrimaryKey && a.isCandidateKey && a.isUnique && !a.isNullable,
    )

    if (ent.entityType === 'strong' && pkCols.length === 0) {
      diagnostics.push({
        id: `key-no-pk-${ent.id}`,
        family: 'key',
        category: 'Key / Uniqueness Constraints',
        severity: 'warning',
        code: 'KEY_MISSING_PK',
        message: `Strong entity "${ent.name}" has no Primary Key.`,
        suggestion: 'Mark an attribute (such as id) as Primary Key to enforce Entity Integrity.',
        entityId: ent.id,
      })
    }

    if (ent.entityType === 'weak') {
      const weakRels = graph.relationships.filter(
        (r) =>
          r.relationshipType === 'weak' &&
          (r.targetEntityId === ent.id || r.sourceEntityId === ent.id),
      )
      if (partialCols.length === 0 && pkCols.length === 0) {
        diagnostics.push({
          id: `ref-weak-part-${ent.id}`,
          family: 'referential-integrity',
          category: 'Referential Integrity Constraints',
          severity: 'warning',
          code: 'REF_WEAK_NO_PARTIAL_KEY',
          message: `Weak entity "${ent.name}" has no Partial Key (discriminator).`,
          suggestion: 'Mark a discriminator attribute (e.g. item_num) as Partial Key.',
          entityId: ent.id,
        })
      }
      if (weakRels.length === 0) {
        diagnostics.push({
          id: `ref-weak-rel-${ent.id}`,
          family: 'referential-integrity',
          category: 'Referential Integrity Constraints',
          severity: 'warning',
          code: 'REF_WEAK_NO_OWNER_REL',
          message: `Weak entity "${ent.name}" is not linked via a Weak (Identifying) relationship.`,
          suggestion: 'Connect its owner Strong entity with a Weak / Identifying relationship.',
          entityId: ent.id,
        })
      } else if (weakRels.length > 1) {
        diagnostics.push({
          id: `ref-weak-multi-${ent.id}`,
          family: 'referential-integrity',
          category: 'Referential Integrity Constraints',
          severity: 'warning',
          code: 'REF_WEAK_MULTI_OWNER',
          message: `Weak entity "${ent.name}" has ${weakRels.length} weak identifying relationships; typically one owner identifies a weak entity.`,
          suggestion:
            'Keep one Weak (Identifying) relationship and mark secondary links as Strong.',
          entityId: ent.id,
        })
      }
    }

    if (pkCols.length >= 2 && singleCandidateKeys.length > 0) {
      diagnostics.push({
        id: `key-nonmin-pk-${ent.id}`,
        family: 'key',
        category: 'Key / Uniqueness Constraints',
        severity: 'hint',
        code: 'KEY_NON_MINIMAL_PK',
        message: `${ent.name} uses a composite Primary Key (${pkCols.map((c) => c.name).join(', ')}) even though "${singleCandidateKeys[0].name}" is a minimal Candidate Key.`,
        suggestion: `Consider promoting "${singleCandidateKeys[0].name}" to Primary Key for leaner foreign keys.`,
        entityId: ent.id,
      })
    }

    for (const attr of entAttrs) {
      validateAttributeDomain(ent, attr, diagnostics)

      if (attr.kind === 'composite') {
        const hasChildren = entAttrs.some(
          (c) => (c.compositeParentId ?? c.parentAttributeId) === attr.id,
        )
        if (!hasChildren) {
          diagnostics.push({
            id: `dom-comp-empty-${attr.id}`,
            family: 'domain',
            category: 'Domain Constraints',
            severity: 'warning',
            code: 'DOMAIN_COMPOSITE_EMPTY',
            message: `${ent.name}.${attr.name}: composite attribute has no nested sub-attributes.`,
            suggestion: 'Add at least two sub-attributes (e.g. street, city) in the Inspector.',
            entityId: ent.id,
            attributeId: attr.id,
          })
        }
      }

      if (attr.isPrimaryKey && (attr.kind === 'multivalued' || attr.kind === 'derived')) {
        diagnostics.push({
          id: `ei-pk-atomic-${attr.id}`,
          family: 'entity-integrity',
          category: 'Entity Integrity Constraints',
          severity: 'error',
          code: 'ENTITY_PK_NON_ATOMIC',
          message: `${ent.name}.${attr.name}: a ${attr.kind} attribute cannot serve as a Primary Key.`,
          suggestion: 'Use a simple atomic attribute for the Primary Key.',
          entityId: ent.id,
          attributeId: attr.id,
        })
      }

      if (attr.isPartialKey && ent.entityType === 'strong') {
        diagnostics.push({
          id: `key-part-strong-${attr.id}`,
          family: 'key',
          category: 'Key / Uniqueness Constraints',
          severity: 'warning',
          code: 'KEY_PARTIAL_ON_STRONG',
          message: `${ent.name}.${attr.name}: partial key marked on a Strong entity.`,
          suggestion: 'Promote to Primary Key or mark the entity as Weak.',
          entityId: ent.id,
          attributeId: attr.id,
        })
      }

      if (RESERVED_SQL_KEYWORDS.has(attr.name.trim().toLowerCase())) {
        diagnostics.push({
          id: `key-res-col-${attr.id}`,
          family: 'key',
          category: 'Key / Uniqueness Constraints',
          severity: 'warning',
          code: 'KEY_RESERVED_WORD',
          message: `${ent.name}.${attr.name}: "${attr.name}" is a reserved SQL keyword.`,
          suggestion: 'Consider renaming or keep quoted identifiers enabled.',
          entityId: ent.id,
          attributeId: attr.id,
        })
      }

      // Entity Integrity: PK / Partial Key must NEVER be nullable
      if ((attr.isPrimaryKey || attr.isPartialKey) && attr.isNullable) {
        diagnostics.push({
          id: `ei-pk-null-${attr.id}`,
          family: 'entity-integrity',
          category: 'Entity Integrity Constraints',
          severity: 'error',
          code: 'ENTITY_PK_NULLABLE',
          message: `Violates Entity Integrity: key column ${ent.name}.${attr.name} cannot accept NULL.`,
          suggestion:
            'Disable Nullable (enforce NOT NULL) on every Primary / Partial Key attribute.',
          entityId: ent.id,
          attributeId: attr.id,
        })
      }

      if (attr.isCandidateKey && attr.isNullable) {
        diagnostics.push({
          id: `key-ck-null-${attr.id}`,
          family: 'key',
          category: 'Key / Uniqueness Constraints',
          severity: 'warning',
          code: 'KEY_CANDIDATE_NULLABLE',
          message: `Candidate/Alternate Key ${ent.name}.${attr.name} is nullable.`,
          suggestion: 'Alternate keys should typically enforce UNIQUE NOT NULL.',
          entityId: ent.id,
          attributeId: attr.id,
        })
      }
    }

    // Duplicate index / candidate key names across schema
    for (const idx of ent.secondaryIndexes ?? []) {
      const key = idx.name.trim().toLowerCase()
      if (key && indexNames.has(key)) {
        diagnostics.push({
          id: `key-dup-idx-${idx.id}`,
          family: 'key',
          category: 'Key / Uniqueness Constraints',
          severity: 'warning',
          code: 'KEY_DUPLICATE_INDEX',
          message: `Duplicate index name "${idx.name}" on "${ent.name}".`,
          suggestion: 'Use unique index names such as idx_<table>_<col>.',
          entityId: ent.id,
        })
      } else if (key) {
        indexNames.set(key, ent.id)
      }
    }

    for (const ck of ent.compositeCandidateKeys ?? []) {
      const key = ck.name.trim().toLowerCase()
      if (key && ckNames.has(key)) {
        diagnostics.push({
          id: `key-dup-ck-${ck.id}`,
          family: 'key',
          category: 'Key / Uniqueness Constraints',
          severity: 'warning',
          code: 'KEY_DUPLICATE_CONSTRAINT',
          message: `Duplicate candidate key constraint "${ck.name}" on "${ent.name}".`,
          suggestion: 'Use unique constraint names such as uq_<table>_<cols>.',
          entityId: ent.id,
        })
      } else if (key) {
        ckNames.set(key, ent.id)
      }
    }

    for (const [idx, note] of (ent.semanticNotes ?? []).entries()) {
      if (!note.trim()) continue
      diagnostics.push({
        id: `sem-ent-${ent.id}-${idx}`,
        family: 'semantic',
        category: 'Semantic Constraints',
        severity: 'hint',
        code: 'SEMANTIC_RULE',
        message: `${ent.name}: ${note}`,
        suggestion: 'Emitted as a -- SEMANTIC CONSTRAINT comment in SQL DDL & Data Dictionary.',
        entityId: ent.id,
      })
    }
  }

  // 3. Relationship & Referential Integrity Rules
  const cascadeDepths = computeCascadeDepths(graph.relationships)
  for (const [entId, depth] of cascadeDepths.entries()) {
    if (depth > 2) {
      const ent = entityMap.get(entId)
      diagnostics.push({
        id: `ref-cascade-depth-${entId}`,
        family: 'referential-integrity',
        category: 'Referential Integrity Constraints',
        severity: 'warning',
        code: 'REF_CASCADE_DEPTH',
        message: `ON DELETE CASCADE chain starting at "${ent?.name ?? entId}" reaches depth ${depth} (> 2 levels).`,
        suggestion:
          'Consider RESTRICT or NO ACTION on deeper tiers to prevent accidental mass deletes.',
        entityId: entId,
      })
    }
  }

  const cycles = detectFkCycles(graph.relationships)
  if (cycles.length > 0) {
    const cycleNames = cycles[0].map((id) => entityMap.get(id)?.name ?? id).join(' → ')
    diagnostics.push({
      id: `ref-cycle-${cycles[0][0]}`,
      family: 'referential-integrity',
      category: 'Referential Integrity Constraints',
      severity: 'warning',
      code: 'REF_CIRCULAR_FK',
      message: `Circular foreign key cycle detected (${cycleNames}).`,
      suggestion:
        'SQL Compiler resolves cycles safely using deferred ALTER TABLE ADD CONSTRAINT statements.',
      entityId: cycles[0][0],
    })
  }

  for (const rel of graph.relationships) {
    const srcEnt = entityMap.get(rel.sourceEntityId)
    const tgtEnt = entityMap.get(rel.targetEntityId)
    if (!srcEnt || !tgtEnt) continue

    if (rel.cardinalityConfirmed === false) {
      diagnostics.push({
        id: `ref-unconfirmed-${rel.id}`,
        family: 'referential-integrity',
        category: 'Referential Integrity Constraints',
        severity: 'warning',
        code: 'REF_UNCONFIRMED_CARDINALITY',
        message: `Relationship "${rel.name}" (${srcEnt.name} → ${tgtEnt.name}) defaulted to ${rel.cardinality} — confirm cardinality.`,
        suggestion: 'Inspect the relationship and confirm 1:1, 1:N, N:1, or M:N cardinality.',
        entityId: srcEnt.id,
        relationshipId: rel.id,
      })
    }

    if (rel.cardinality === 'M:N' && !rel.junctionTableName?.trim()) {
      diagnostics.push({
        id: `ref-nm-junction-${rel.id}`,
        family: 'referential-integrity',
        category: 'Referential Integrity Constraints',
        severity: 'warning',
        code: 'REF_NM_MISSING_JUNCTION',
        message: `M:N relationship "${rel.name}" (${srcEnt.name} → ${tgtEnt.name}) is missing a junction table name.`,
        suggestion: 'Set an explicit junction table name (e.g. order_item) in the Inspector.',
        relationshipId: rel.id,
      })
    }

    const isWeak = rel.relationshipType === 'weak'
    if (isWeak && srcEnt.isWeak === tgtEnt.isWeak) {
      diagnostics.push({
        id: `ref-weak-mismatch-${rel.id}`,
        family: 'referential-integrity',
        category: 'Referential Integrity Constraints',
        severity: 'error',
        code: 'REF_WEAK_REL_MISMATCH',
        message: `Identifying (Weak) relationship "${rel.name}" must connect one Strong entity and one Weak entity.`,
        suggestion: 'Mark one endpoint as Weak Entity or switch the relationship to Strong.',
        relationshipId: rel.id,
      })
    }
    const childSide = rel.cardinality === 'N:1' ? 'source' : 'target'
    const parentEnt = childSide === 'source' ? tgtEnt : srcEnt
    const childEnt = childSide === 'source' ? srcEnt : tgtEnt
    const childParticipation =
      childSide === 'source' ? rel.sourceParticipation : rel.targetParticipation

    if (rel.cardinality !== 'M:N') {
      if (rel.onDelete === 'SET NULL' && (childParticipation === 'total' || isWeak)) {
        diagnostics.push({
          id: `ref-setnull-${rel.id}`,
          family: 'referential-integrity',
          category: 'Referential Integrity Constraints',
          severity: 'error',
          code: 'REF_SET_NULL_ON_MANDATORY',
          message: `Relationship "${rel.name}" (${parentEnt.name} → ${childEnt.name}) uses ON DELETE SET NULL on a mandatory / NOT NULL FK.`,
          suggestion:
            'Switch ON DELETE to CASCADE or RESTRICT, or mark participation as Partial (nullable).',
          entityId: childEnt.id,
          relationshipId: rel.id,
        })
      }

      if (isWeak && (rel.onDelete === 'SET NULL' || rel.onUpdate === 'SET NULL')) {
        diagnostics.push({
          id: `ei-weak-setnull-${rel.id}`,
          family: 'entity-integrity',
          category: 'Entity Integrity Constraints',
          severity: 'warning',
          code: 'ENTITY_SET_NULL_ON_PK',
          message: `Identifying relationship "${rel.name}" should not use SET NULL because the owner PK forms part of "${childEnt.name}"'s Primary Key.`,
          suggestion: 'Use ON DELETE CASCADE and ON UPDATE CASCADE on identifying relationships.',
          entityId: childEnt.id,
          relationshipId: rel.id,
        })
      }

      // Check explicit FK column domain type compatibility + 1:1 UNIQUE + FK Index
      const parentPk = (attrsByEntity.get(parentEnt.id) ?? []).find((a) => a.isPrimaryKey)
      const childAttrs = attrsByEntity.get(childEnt.id) ?? []
      const expectedFkNames = new Set([
        `${parentEnt.name}_${parentPk?.name ?? 'id'}`.toLowerCase(),
        `${parentEnt.name}_id`.toLowerCase(),
      ])
      const explicitFk = childAttrs.find(
        (a) =>
          expectedFkNames.has(a.name.toLowerCase()) ||
          (a.isForeignKey && a.name.toLowerCase().includes(parentEnt.name.toLowerCase())),
      )

      if (
        explicitFk &&
        parentPk &&
        !isDomainTypeCompatible(explicitFk.dataType, parentPk.dataType)
      ) {
        diagnostics.push({
          id: `ref-type-${rel.id}`,
          family: 'referential-integrity',
          category: 'Referential Integrity Constraints',
          severity: 'error',
          code: 'REF_FK_TYPE_MISMATCH',
          message: `Referential Integrity error: ${childEnt.name}.${explicitFk.name} (${explicitFk.dataType}) does not match ${parentEnt.name}.${parentPk.name} (${parentPk.dataType}).`,
          suggestion: `Change ${childEnt.name}.${explicitFk.name} to ${parentPk.dataType}.`,
          entityId: childEnt.id,
          attributeId: explicitFk.id,
          relationshipId: rel.id,
        })
      }

      if (
        rel.cardinality === '1:1' &&
        explicitFk &&
        !explicitFk.isUnique &&
        !explicitFk.isPrimaryKey
      ) {
        diagnostics.push({
          id: `ref-1to1-uq-${rel.id}`,
          family: 'referential-integrity',
          category: 'Referential Integrity Constraints',
          severity: 'warning',
          code: 'REF_1_TO_1_NO_UNIQUE',
          message: `1:1 relationship "${rel.name}" FK column ${childEnt.name}.${explicitFk.name} is missing UNIQUE.`,
          suggestion:
            'Mark the FK column UNIQUE (handled automatically when synthesized by SQL Compiler).',
          entityId: childEnt.id,
          attributeId: explicitFk.id,
          relationshipId: rel.id,
        })
      }

      if (explicitFk && !explicitFk.isPrimaryKey && !explicitFk.isUnique) {
        const hasIndex = (childEnt.secondaryIndexes ?? []).some((idx) =>
          idx.columnIds.includes(explicitFk.id),
        )
        if (!hasIndex) {
          diagnostics.push({
            id: `ref-fk-idx-${rel.id}`,
            family: 'referential-integrity',
            category: 'Referential Integrity Constraints',
            severity: 'warning',
            code: 'REF_MISSING_FK_INDEX',
            message: `Foreign key ${childEnt.name}.${explicitFk.name} has no explicit secondary index.`,
            suggestion:
              'Add a secondary index or keep "Auto-create FK indexes" enabled in SQL Studio.',
            entityId: childEnt.id,
            attributeId: explicitFk.id,
            relationshipId: rel.id,
          })
        }
      }
    }

    for (const [idx, note] of (rel.semanticNotes ?? []).entries()) {
      if (!note.trim()) continue
      diagnostics.push({
        id: `sem-rel-${rel.id}-${idx}`,
        family: 'semantic',
        category: 'Semantic Constraints',
        severity: 'hint',
        code: 'SEMANTIC_RULE',
        message: `${rel.name}: ${note}`,
        suggestion: 'Emitted as a -- SEMANTIC CONSTRAINT comment in SQL DDL & Data Dictionary.',
        relationshipId: rel.id,
      })
    }
  }

  let errorCount = 0
  let warningCount = 0
  let hintCount = 0
  for (const item of diagnostics) {
    if (item.severity === 'error') errorCount += 1
    else if (item.severity === 'warning') warningCount += 1
    else hintCount += 1
  }

  return { errorCount, warningCount, hintCount, diagnostics }
}
