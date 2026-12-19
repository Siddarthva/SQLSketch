import { buildSingularFkName, singularizeSlug } from '@/core/naming'
import type {
  AttributeDef,
  Dialect,
  EntityDef,
  ReferentialAction,
  SchemaGraph,
} from '@/core/types/schema'

export interface SqlCompileOptions {
  dialect?: Dialect
  includeDatabaseHeader?: boolean
  includeDropTable?: boolean
  ifNotExists?: boolean
  quotedIdentifiers?: boolean
  autoCreateFkIndexes?: boolean
  inlineConstraints?: boolean
  compositePrefixStyle?: 'prefixed' | 'flat'
  derivedMode?: 'omit' | 'computed' | 'view'
  includeComments?: boolean
  includeConstraintLabExamples?: boolean
}

export interface CompiledColumn {
  id: string
  name: string
  dataType: string
  isPrimaryKey: boolean
  isPartialKey: boolean
  isForeignKey: boolean
  isUnique: boolean
  isCandidateKey: boolean
  isNullable: boolean
  isAutoIncrement: boolean
  defaultValue?: string
  checkConstraint?: string
  allowedValues?: string[]
  derivedExpression?: string
  isDerived?: boolean
  comment?: string
  compositeFrom?: string
}

export interface CompiledForeignKey {
  constraintName: string
  columns: string[]
  refTable: string
  refColumns: string[]
  onDelete: ReferentialAction
  onUpdate: ReferentialAction
  isUnique: boolean
  relationshipId?: string
}

export interface CompiledIndex {
  name: string
  columns: string[]
  isUnique: boolean
  method?: 'BTREE' | 'HASH'
}

export interface CompiledUniqueConstraint {
  name: string
  columns: string[]
}

export interface CompiledTableModel {
  tableName: string
  entityId?: string
  relationshipId?: string
  isWeak: boolean
  isDerived: boolean
  derivedKind?: 'junction' | 'multivalued'
  description?: string
  semanticNotes: string[]
  columns: CompiledColumn[]
  primaryKeyColumns: string[]
  foreignKeys: CompiledForeignKey[]
  uniqueConstraints: CompiledUniqueConstraint[]
  indexes: CompiledIndex[]
  derivedColumns: CompiledColumn[]
}

export interface SqlSourceMapEntry {
  tableName: string
  entityId?: string
  relationshipId?: string
  startLine: number
  endLine: number
}

export interface SqlExplainEntry {
  line: number
  tableName?: string
  entityId?: string
  columnId?: string
  relationshipId?: string
  explanation: string
}

export interface CompiledTableArtifact {
  tableName: string
  entityId?: string
  relationshipId?: string
  isDerived: boolean
  derivedKind?: 'junction' | 'multivalued'
  createSql: string
  dropSql: string
  indexesSql: string
  alterFksSql: string
  alterSnippetsSql: string
  dmlSql: string
}

export interface CompiledSqlBundle {
  dialect: Dialect
  tables: CompiledTableModel[]
  fullCreationSql: string
  constraintsAlterSql: string
  perTable: CompiledTableArtifact[]
  relationalNotationText: string
  markdownDictionary: string
  sourceMap: SqlSourceMapEntry[]
  explainMap: SqlExplainEntry[]
}

function sanitizeIdent(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
  return cleaned || 'unnamed'
}

export function quoteIdent(name: string, dialect: Dialect, quoted: boolean): string {
  const safe = sanitizeIdent(name)
  if (!quoted) return safe
  return dialect === 'mysql' ? `\`${safe}\`` : `"${safe}"`
}

function escapeSqlLiteral(val: string): string {
  return val.replace(/'/g, "''")
}

export function mapTypeForDialect(dataType: string, dialect: Dialect): string {
  const trimmed = dataType.trim()
  const upper = trimmed.toUpperCase()

  if (dialect === 'postgresql') {
    if (upper === 'DATETIME') return 'TIMESTAMP'
    if (upper === 'BLOB') return 'BYTEA'
    if (upper === 'DOUBLE') return 'DOUBLE PRECISION'
    return trimmed
  }
  if (dialect === 'mysql') {
    if (upper === 'TIMESTAMPTZ') return 'DATETIME'
    if (upper === 'UUID') return 'CHAR(36)'
    if (upper === 'JSONB') return 'JSON'
    if (upper === 'TEXT') return 'TEXT'
    return trimmed
  }
  // sqlite
  if (upper === 'TIMESTAMPTZ' || upper === 'DATETIME') return 'TEXT'
  if (upper === 'UUID') return 'TEXT'
  if (upper === 'JSONB') return 'TEXT'
  if (upper === 'BOOLEAN') return 'INTEGER'
  return trimmed
}

function sampleLiteralForColumn(col: CompiledColumn, dialect: Dialect, rowSeed = 1): string {
  const upper = col.dataType.trim().toUpperCase()
  if (col.allowedValues && col.allowedValues.length > 0) {
    return `'${escapeSqlLiteral(col.allowedValues[0])}'`
  }
  if (/^(INT|INTEGER|BIGINT|SMALLINT|TINYINT|SERIAL|BIGSERIAL)/.test(upper)) {
    return String(rowSeed)
  }
  if (/^(DECIMAL|NUMERIC|FLOAT|DOUBLE|REAL)/.test(upper)) {
    return '19.99'
  }
  if (/^(BOOLEAN|BOOL)/.test(upper)) {
    return dialect === 'sqlite' ? '1' : 'true'
  }
  if (upper === 'UUID') {
    return "'00000000-0000-4000-8000-000000000001'"
  }
  if (upper === 'DATE') {
    return "'2026-12-18'"
  }
  if (upper === 'TIME') {
    return "'12:00:00'"
  }
  if (/^(DATETIME|TIMESTAMP|TIMESTAMPTZ)/.test(upper)) {
    return "'2026-12-18 12:00:00'"
  }
  if (upper === 'JSON' || upper === 'JSONB') {
    return "'{}'"
  }
  return `'sample_${sanitizeIdent(col.name)}'`
}

function flattenEntityAttributes(
  entity: EntityDef,
  entityAttrs: AttributeDef[],
  compositePrefixStyle: 'prefixed' | 'flat',
): {
  stored: CompiledColumn[]
  derived: CompiledColumn[]
  multivalued: AttributeDef[]
  colIdToName: Map<string, string>
} {
  const ordered = [...entityAttrs].sort((a, b) => a.order - b.order)
  const attrById = new Map<string, AttributeDef>()
  for (const a of ordered) attrById.set(a.id, a)

  const childrenByParent = new Map<string, AttributeDef[]>()
  for (const a of ordered) {
    const pid = a.compositeParentId ?? a.parentAttributeId
    if (pid) {
      const list = childrenByParent.get(pid) ?? []
      list.push(a)
      childrenByParent.set(pid, list)
    }
  }

  const stored: CompiledColumn[] = []
  const derived: CompiledColumn[] = []
  const multivalued: AttributeDef[] = []
  const colIdToName = new Map<string, string>()

  function emitLeaf(attr: AttributeDef, prefixParts: string[]) {
    if (attr.kind === 'multivalued' || attr.isMultiValued) {
      multivalued.push(attr)
      return
    }
    const children = childrenByParent.get(attr.id) ?? []
    if (attr.kind === 'composite' || children.length > 0) {
      const nextPrefix =
        compositePrefixStyle === 'prefixed'
          ? [...prefixParts, sanitizeIdent(attr.name)]
          : prefixParts
      for (const child of children) {
        emitLeaf(child, nextPrefix)
      }
      return
    }

    const colName =
      prefixParts.length > 0
        ? `${prefixParts.join('_')}_${sanitizeIdent(attr.name)}`
        : sanitizeIdent(attr.name)

    const compiled: CompiledColumn = {
      id: attr.id,
      name: colName,
      dataType: attr.dataType,
      isPrimaryKey: attr.isPrimaryKey,
      isPartialKey: attr.isPartialKey,
      isForeignKey: attr.isForeignKey,
      isUnique: attr.isUnique,
      isCandidateKey: attr.isCandidateKey,
      isNullable: attr.isPrimaryKey ? false : attr.isNullable,
      isAutoIncrement: attr.isAutoIncrement,
      defaultValue: attr.defaultValue,
      checkConstraint: attr.checkConstraint,
      allowedValues: attr.allowedValues,
      derivedExpression: attr.derivedExpression,
      isDerived: attr.kind === 'derived' || attr.isDerived,
      comment: attr.comment,
      compositeFrom: prefixParts.length > 0 ? prefixParts.join('.') : undefined,
    }

    if (compiled.isDerived) {
      derived.push(compiled)
    } else {
      stored.push(compiled)
      colIdToName.set(attr.id, colName)
    }
  }

  for (const attr of ordered) {
    if (!(attr.compositeParentId ?? attr.parentAttributeId)) {
      emitLeaf(attr, [])
    }
  }

  // Fallback if entity has a partial key marked directly or no PK yet
  if (entity.entityType === 'weak') {
    for (const col of stored) {
      if (col.isPartialKey) {
        col.isNullable = false
      }
    }
  }

  return { stored, derived, multivalued, colIdToName }
}

export function buildCompiledTableModels(
  graph: SchemaGraph,
  options: SqlCompileOptions = {},
): CompiledTableModel[] {
  const compositePrefixStyle = options.compositePrefixStyle ?? 'prefixed'
  const autoCreateFkIndexes = options.autoCreateFkIndexes ?? true

  const attrsByEntity = new Map<string, AttributeDef[]>()
  for (const ent of graph.entities) attrsByEntity.set(ent.id, [])
  for (const attr of graph.attributes) {
    const list = attrsByEntity.get(attr.entityId)
    if (list) list.push(attr)
  }

  const tableMap = new Map<string, CompiledTableModel>()
  const entityToTableName = new Map<string, string>()
  const entityIdToColMap = new Map<string, Map<string, string>>()

  // 1. Base Entity Tables
  for (const ent of graph.entities) {
    const tableName = sanitizeIdent(ent.name)
    entityToTableName.set(ent.id, tableName)

    const { stored, derived, colIdToName } = flattenEntityAttributes(
      ent,
      attrsByEntity.get(ent.id) ?? [],
      compositePrefixStyle,
    )
    entityIdToColMap.set(ent.id, colIdToName)

    const pkCols = stored.filter((c) => c.isPrimaryKey).map((c) => c.name)
    if (ent.entityType === 'weak') {
      for (const c of stored) {
        if (c.isPartialKey && !pkCols.includes(c.name)) {
          pkCols.push(c.name)
        }
      }
    }

    const uniqueConstraints: CompiledUniqueConstraint[] = []
    for (const col of stored) {
      if ((col.isCandidateKey || col.isUnique) && !col.isPrimaryKey) {
        uniqueConstraints.push({
          name: `uq_${tableName}_${col.name}`,
          columns: [col.name],
        })
      }
    }
    for (const ck of ent.compositeCandidateKeys ?? []) {
      const cols = ck.columnIds
        .map((id) => colIdToName.get(id))
        .filter((x): x is string => Boolean(x))
      if (cols.length > 0) {
        uniqueConstraints.push({
          name: sanitizeIdent(ck.name || `uq_${tableName}_${cols.join('_')}`),
          columns: cols,
        })
      }
    }

    const indexes: CompiledIndex[] = []
    for (const idx of ent.secondaryIndexes ?? []) {
      const cols = idx.columnIds
        .map((id) => colIdToName.get(id))
        .filter((x): x is string => Boolean(x))
      if (cols.length > 0) {
        indexes.push({
          name: sanitizeIdent(idx.name || `idx_${tableName}_${cols.join('_')}`),
          columns: cols,
          isUnique: idx.isUnique,
          method: idx.method,
        })
      }
    }

    tableMap.set(tableName, {
      tableName,
      entityId: ent.id,
      isWeak: ent.entityType === 'weak',
      isDerived: false,
      description: ent.description ?? ent.comment,
      semanticNotes: [...(ent.semanticNotes ?? [])],
      columns: stored,
      primaryKeyColumns: pkCols,
      foreignKeys: [],
      uniqueConstraints,
      indexes,
      derivedColumns: derived,
    })
  }

  // Helper to get PK column defs of a table
  function getPkDefs(tableName: string): CompiledColumn[] {
    const tbl = tableMap.get(tableName)
    if (!tbl) return []
    const pkCols = tbl.primaryKeyColumns
      .map((name) => tbl.columns.find((c) => c.name === name))
      .filter((c): c is CompiledColumn => Boolean(c))
    if (pkCols.length > 0) return pkCols
    return tbl.columns.slice(0, 1)
  }

  // 2. Relationships -> Foreign Keys & M:N Junction Tables
  const junctionTables: CompiledTableModel[] = []
  const fkCounter = new Map<string, number>()

  for (const rel of graph.relationships) {
    const srcTableName = entityToTableName.get(rel.sourceEntityId)
    const tgtTableName = entityToTableName.get(rel.targetEntityId)
    if (!srcTableName || !tgtTableName) continue

    const srcTable = tableMap.get(srcTableName)
    const tgtTable = tableMap.get(tgtTableName)
    if (!srcTable || !tgtTable) continue

    if (rel.cardinality === 'M:N') {
      const junctionName = sanitizeIdent(
        rel.junctionTableName?.trim() ||
          `${singularizeSlug(srcTableName)}_${singularizeSlug(tgtTableName)}`,
      )
      const srcPks = getPkDefs(srcTableName)
      const tgtPks = getPkDefs(tgtTableName)
      const cols: CompiledColumn[] = []
      const pkCols: string[] = []
      const fks: CompiledForeignKey[] = []

      const srcFkCols: string[] = []
      for (const pk of srcPks) {
        const colName =
          srcTableName === tgtTableName
            ? sanitizeIdent(`${rel.sourceRoleLabel || 'source'}_${pk.name}`)
            : sanitizeIdent(buildSingularFkName(srcTableName, pk.name))
        srcFkCols.push(colName)
        pkCols.push(colName)
        cols.push({
          id: `${rel.id}_src_${pk.name}`,
          name: colName,
          dataType: pk.dataType,
          isPrimaryKey: true,
          isPartialKey: false,
          isForeignKey: true,
          isUnique: false,
          isCandidateKey: false,
          isNullable: false,
          isAutoIncrement: false,
        })
      }

      const tgtFkCols: string[] = []
      for (const pk of tgtPks) {
        let colName =
          srcTableName === tgtTableName
            ? sanitizeIdent(`${rel.targetRoleLabel || 'target'}_${pk.name}`)
            : sanitizeIdent(buildSingularFkName(tgtTableName, pk.name))
        if (srcFkCols.includes(colName)) {
          colName = `${colName}_2`
        }
        tgtFkCols.push(colName)
        pkCols.push(colName)
        cols.push({
          id: `${rel.id}_tgt_${pk.name}`,
          name: colName,
          dataType: pk.dataType,
          isPrimaryKey: true,
          isPartialKey: false,
          isForeignKey: true,
          isUnique: false,
          isCandidateKey: false,
          isNullable: false,
          isAutoIncrement: false,
        })
      }

      for (const rattr of rel.attributes) {
        cols.push({
          id: rattr.id,
          name: sanitizeIdent(rattr.name),
          dataType: rattr.dataType,
          isPrimaryKey: false,
          isPartialKey: false,
          isForeignKey: false,
          isUnique: rattr.isUnique,
          isCandidateKey: rattr.isCandidateKey,
          isNullable: rattr.isNullable,
          isAutoIncrement: rattr.isAutoIncrement,
          defaultValue: rattr.defaultValue,
          checkConstraint: rattr.checkConstraint,
          comment: rattr.comment,
        })
      }

      fks.push({
        constraintName: `fk_${junctionName}_${srcTableName}`,
        columns: srcFkCols,
        refTable: srcTableName,
        refColumns: srcPks.map((p) => p.name),
        onDelete: rel.onDelete,
        onUpdate: rel.onUpdate,
        isUnique: false,
        relationshipId: rel.id,
      })
      fks.push({
        constraintName: `fk_${junctionName}_${tgtTableName}`,
        columns: tgtFkCols,
        refTable: tgtTableName,
        refColumns: tgtPks.map((p) => p.name),
        onDelete: rel.onDelete,
        onUpdate: rel.onUpdate,
        isUnique: false,
        relationshipId: rel.id,
      })

      const indexes: CompiledIndex[] = autoCreateFkIndexes
        ? [
            {
              name: `idx_${junctionName}_${tgtFkCols.join('_')}`,
              columns: tgtFkCols,
              isUnique: false,
            },
          ]
        : []

      junctionTables.push({
        tableName: junctionName,
        relationshipId: rel.id,
        isWeak: false,
        isDerived: true,
        derivedKind: 'junction',
        description: rel.comment || `M:N junction for "${rel.name}"`,
        semanticNotes: [...(rel.semanticNotes ?? [])],
        columns: cols,
        primaryKeyColumns: pkCols,
        foreignKeys: fks,
        uniqueConstraints: [],
        indexes,
        derivedColumns: [],
      })
      continue
    }

    // 1:1, 1:N, N:1
    const childIsSource = rel.cardinality === 'N:1'
    const parentTable = childIsSource ? tgtTable : srcTable
    const childTable = childIsSource ? srcTable : tgtTable
    const childParticipation = childIsSource ? rel.sourceParticipation : rel.targetParticipation
    const childRole = childIsSource ? rel.sourceRoleLabel : rel.targetRoleLabel
    const parentPks = getPkDefs(parentTable.tableName)
    const isIdentifying =
      rel.relationshipType === 'weak' || (childTable.isWeak && rel.relationshipType !== 'strong')

    const fkCols: string[] = []
    const customFkCol = rel.fkColumnName?.trim() ? sanitizeIdent(rel.fkColumnName) : ''
    for (const pk of parentPks) {
      const candidateNames = [
        parentPks.length === 1 && customFkCol ? customFkCol : '',
        childRole ? sanitizeIdent(`${childRole}_${pk.name}`) : '',
        sanitizeIdent(buildSingularFkName(parentTable.tableName, pk.name)),
        sanitizeIdent(`${parentTable.tableName}_${pk.name}`),
        sanitizeIdent(`${parentTable.tableName}_id`),
      ].filter(Boolean)

      let existing = childTable.columns.find((c) =>
        candidateNames.some((cand) => c.name.toLowerCase() === cand.toLowerCase()),
      )

      if (!existing) {
        let colName = candidateNames[0] || `${parentTable.tableName}_${pk.name}`
        if (childTable.columns.some((c) => c.name.toLowerCase() === colName.toLowerCase())) {
          colName = `${colName}_${sanitizeIdent(rel.name)}`
        }
        existing = {
          id: `${rel.id}_fk_${pk.name}`,
          name: colName,
          dataType: pk.dataType,
          isPrimaryKey: isIdentifying,
          isPartialKey: false,
          isForeignKey: true,
          isUnique: rel.cardinality === '1:1',
          isCandidateKey: false,
          isNullable: isIdentifying ? false : childParticipation === 'partial',
          isAutoIncrement: false,
        }
        childTable.columns.push(existing)
      } else {
        existing.isForeignKey = true
        if (isIdentifying) {
          existing.isPrimaryKey = true
          existing.isNullable = false
        }
        if (rel.cardinality === '1:1') {
          existing.isUnique = true
        }
      }

      if (isIdentifying && !childTable.primaryKeyColumns.includes(existing.name)) {
        // Put owner identifying FK before partial key in composite PK
        childTable.primaryKeyColumns.unshift(existing.name)
      }

      fkCols.push(existing.name)
    }

    const fkCountKey = `${childTable.tableName}__${parentTable.tableName}`
    const n = (fkCounter.get(fkCountKey) ?? 0) + 1
    fkCounter.set(fkCountKey, n)
    const constraintName =
      n === 1
        ? `fk_${childTable.tableName}_${fkCols.join('_')}`
        : `fk_${childTable.tableName}_${fkCols.join('_')}_${n}`

    childTable.foreignKeys.push({
      constraintName,
      columns: fkCols,
      refTable: parentTable.tableName,
      refColumns: parentPks.map((p) => p.name),
      onDelete: rel.onDelete,
      onUpdate: rel.onUpdate,
      isUnique: rel.cardinality === '1:1',
      relationshipId: rel.id,
    })

    if (rel.cardinality === '1:1') {
      const hasUq = childTable.uniqueConstraints.some(
        (u) => u.columns.length === fkCols.length && u.columns.every((c, i) => c === fkCols[i]),
      )
      if (!hasUq) {
        childTable.uniqueConstraints.push({
          name: `uq_${childTable.tableName}_${fkCols.join('_')}`,
          columns: fkCols,
        })
      }
    } else if (autoCreateFkIndexes) {
      const hasIdx = childTable.indexes.some(
        (idx) =>
          idx.columns.length === fkCols.length && idx.columns.every((c, i) => c === fkCols[i]),
      )
      if (!hasIdx) {
        childTable.indexes.push({
          name: `idx_${childTable.tableName}_${fkCols.join('_')}`,
          columns: fkCols,
          isUnique: false,
        })
      }
    }

    for (const rattr of rel.attributes) {
      const colName = sanitizeIdent(rattr.name)
      if (!childTable.columns.some((c) => c.name.toLowerCase() === colName.toLowerCase())) {
        childTable.columns.push({
          id: rattr.id,
          name: colName,
          dataType: rattr.dataType,
          isPrimaryKey: false,
          isPartialKey: false,
          isForeignKey: false,
          isUnique: rattr.isUnique,
          isCandidateKey: rattr.isCandidateKey,
          isNullable: rattr.isNullable,
          isAutoIncrement: rattr.isAutoIncrement,
          defaultValue: rattr.defaultValue,
          checkConstraint: rattr.checkConstraint,
          comment: rattr.comment,
        })
      }
    }

    if (rel.semanticNotes && rel.semanticNotes.length > 0) {
      childTable.semanticNotes.push(...rel.semanticNotes)
    }
  }

  // 3. Multivalued Attribute Child Tables (1NF)
  const mvTables: CompiledTableModel[] = []
  for (const ent of graph.entities) {
    const parentTableName = entityToTableName.get(ent.id)
    if (!parentTableName) continue
    const parentPks = getPkDefs(parentTableName)
    const entAttrs = attrsByEntity.get(ent.id) ?? []

    for (const mv of entAttrs) {
      if (mv.kind !== 'multivalued' && !mv.isMultiValued) continue
      const childTableName = sanitizeIdent(`${parentTableName}_${mv.name}`)
      const cols: CompiledColumn[] = []
      const pkCols: string[] = []
      const fkCols: string[] = []

      for (const pk of parentPks) {
        const colName = sanitizeIdent(`${parentTableName}_${pk.name}`)
        fkCols.push(colName)
        pkCols.push(colName)
        cols.push({
          id: `${mv.id}_fk_${pk.name}`,
          name: colName,
          dataType: pk.dataType,
          isPrimaryKey: true,
          isPartialKey: false,
          isForeignKey: true,
          isUnique: false,
          isCandidateKey: false,
          isNullable: false,
          isAutoIncrement: false,
        })
      }

      const valColName = sanitizeIdent(mv.name)
      pkCols.push(valColName)
      cols.push({
        id: mv.id,
        name: valColName,
        dataType: mv.dataType,
        isPrimaryKey: true,
        isPartialKey: false,
        isForeignKey: false,
        isUnique: false,
        isCandidateKey: false,
        isNullable: false,
        isAutoIncrement: false,
        checkConstraint: mv.checkConstraint,
        allowedValues: mv.allowedValues,
        comment: mv.comment,
      })

      mvTables.push({
        tableName: childTableName,
        entityId: ent.id,
        isWeak: true,
        isDerived: true,
        derivedKind: 'multivalued',
        description: `1NF multivalued attribute table for ${parentTableName}.${mv.name}`,
        semanticNotes: [],
        columns: cols,
        primaryKeyColumns: pkCols,
        foreignKeys: [
          {
            constraintName: `fk_${childTableName}_${parentTableName}`,
            columns: fkCols,
            refTable: parentTableName,
            refColumns: parentPks.map((p) => p.name),
            onDelete: 'CASCADE',
            onUpdate: 'CASCADE',
            isUnique: false,
          },
        ],
        uniqueConstraints: [],
        indexes: [],
        derivedColumns: [],
      })
    }
  }

  const allTables = [...tableMap.values(), ...junctionTables, ...mvTables]
  return topologicalSortTables(allTables).sorted
}

function topologicalSortTables(tables: CompiledTableModel[]): {
  sorted: CompiledTableModel[]
  deferredFks: Map<string, CompiledForeignKey[]>
} {
  const byName = new Map<string, CompiledTableModel>()
  for (const t of tables) byName.set(t.tableName, t)

  const inDegree = new Map<string, number>()
  const dependents = new Map<string, string[]>()

  for (const t of tables) {
    inDegree.set(t.tableName, 0)
    dependents.set(t.tableName, [])
  }

  for (const t of tables) {
    const parents = new Set<string>()
    for (const fk of t.foreignKeys) {
      if (fk.refTable !== t.tableName && byName.has(fk.refTable)) {
        parents.add(fk.refTable)
      }
    }
    inDegree.set(t.tableName, parents.size)
    for (const p of parents) {
      dependents.get(p)?.push(t.tableName)
    }
  }

  const queue: string[] = []
  for (const [name, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(name)
  }

  const sorted: CompiledTableModel[] = []
  const placed = new Set<string>()

  while (queue.length > 0) {
    const name = queue.shift()
    if (!name) continue
    const tbl = byName.get(name)
    if (!tbl) continue
    sorted.push(tbl)
    placed.add(name)

    for (const dep of dependents.get(name) ?? []) {
      const nextDeg = (inDegree.get(dep) ?? 1) - 1
      inDegree.set(dep, nextDeg)
      if (nextDeg === 0) {
        queue.push(dep)
      }
    }
  }

  // Remaining tables participate in a cycle; emit them deterministically and defer cyclic FKs
  const deferredFks = new Map<string, CompiledForeignKey[]>()
  for (const t of tables) {
    if (!placed.has(t.tableName)) {
      sorted.push(t)
      const cyclic = t.foreignKeys.filter(
        (fk) => fk.refTable !== t.tableName && !placed.has(fk.refTable),
      )
      if (cyclic.length > 0) {
        deferredFks.set(t.tableName, cyclic)
      }
      placed.add(t.tableName)
    }
  }

  return { sorted, deferredFks }
}

function renderColumnDefinition(
  col: CompiledColumn,
  dialect: Dialect,
  quoted: boolean,
  includeComments: boolean,
): string {
  const qCol = quoteIdent(col.name, dialect, quoted)
  let typeStr = mapTypeForDialect(col.dataType, dialect)

  if (col.isAutoIncrement) {
    if (dialect === 'postgresql') {
      typeStr = col.dataType.toUpperCase().includes('BIG') ? 'BIGSERIAL' : 'SERIAL'
    } else if (dialect === 'sqlite' && col.isPrimaryKey) {
      typeStr = 'INTEGER'
    }
  }

  const parts = [qCol, typeStr]

  if (col.isAutoIncrement && dialect === 'mysql') {
    parts.push('AUTO_INCREMENT')
  }

  if (!col.isNullable) {
    parts.push('NOT NULL')
  }

  if (col.defaultValue !== undefined && col.defaultValue.trim() !== '') {
    parts.push(`DEFAULT ${col.defaultValue.trim()}`)
  }

  const checkParts: string[] = []
  if (col.checkConstraint && col.checkConstraint.trim() !== '') {
    checkParts.push(col.checkConstraint.trim())
  }
  if (col.allowedValues && col.allowedValues.length > 0) {
    const vals = col.allowedValues.map((v) => `'${escapeSqlLiteral(v)}'`).join(', ')
    checkParts.push(`${qCol} IN (${vals})`)
  }
  if (checkParts.length > 0) {
    parts.push(`CHECK (${checkParts.join(' AND ')})`)
  }

  if (includeComments && dialect === 'mysql' && col.comment) {
    parts.push(`COMMENT '${escapeSqlLiteral(col.comment)}'`)
  }

  if (includeComments && col.compositeFrom) {
    parts.push(`/* composite: ${col.compositeFrom} */`)
  }

  return parts.join(' ')
}

function renderCreateTableSql(
  table: CompiledTableModel,
  dialect: Dialect,
  options: {
    ifNotExists: boolean
    quoted: boolean
    inlineFks: boolean
    deferredFkNames: Set<string>
    derivedMode: 'omit' | 'computed' | 'view'
    includeComments: boolean
  },
): string {
  const q = (id: string) => quoteIdent(id, dialect, options.quoted)
  const lines: string[] = []

  if (options.includeComments && table.semanticNotes.length > 0) {
    for (const note of table.semanticNotes) {
      lines.push(`-- SEMANTIC CONSTRAINT: ${note}`)
    }
  }

  if (
    options.includeComments &&
    table.derivedColumns.length > 0 &&
    options.derivedMode === 'omit'
  ) {
    lines.push(
      `-- Derived attribute(s) omitted from storage: ${table.derivedColumns.map((d) => d.name).join(', ')}`,
    )
  }

  const ifNot = options.ifNotExists ? 'IF NOT EXISTS ' : ''
  lines.push(`CREATE TABLE ${ifNot}${q(table.tableName)} (`)

  const bodyLines: string[] = []
  for (const col of table.columns) {
    bodyLines.push(
      `  ${renderColumnDefinition(col, dialect, options.quoted, options.includeComments)}`,
    )
  }

  if (options.derivedMode === 'computed') {
    for (const dcol of table.derivedColumns) {
      const expr = dcol.derivedExpression?.trim() || '0'
      const mapped = mapTypeForDialect(dcol.dataType, dialect)
      bodyLines.push(`  ${q(dcol.name)} ${mapped} GENERATED ALWAYS AS (${expr}) STORED`)
    }
  }

  if (table.primaryKeyColumns.length > 0) {
    // SQLite AUTOINCREMENT requires inline column PRIMARY KEY AUTOINCREMENT when single INTEGER PK
    const singleAutoPk =
      dialect === 'sqlite' &&
      table.primaryKeyColumns.length === 1 &&
      table.columns.find((c) => c.name === table.primaryKeyColumns[0])?.isAutoIncrement

    if (singleAutoPk) {
      const idx = bodyLines.findIndex((l) => l.trim().startsWith(q(table.primaryKeyColumns[0])))
      if (idx !== -1) {
        bodyLines[idx] = `${bodyLines[idx]} PRIMARY KEY AUTOINCREMENT`
      }
    } else {
      bodyLines.push(
        `  CONSTRAINT ${q(`pk_${table.tableName}`)} PRIMARY KEY (${table.primaryKeyColumns.map(q).join(', ')})`,
      )
    }
  }

  for (const uq of table.uniqueConstraints) {
    bodyLines.push(`  CONSTRAINT ${q(uq.name)} UNIQUE (${uq.columns.map(q).join(', ')})`)
  }

  if (options.inlineFks) {
    for (const fk of table.foreignKeys) {
      if (options.deferredFkNames.has(fk.constraintName) && dialect !== 'sqlite') {
        continue
      }
      bodyLines.push(
        `  CONSTRAINT ${q(fk.constraintName)} FOREIGN KEY (${fk.columns.map(q).join(', ')}) REFERENCES ${q(fk.refTable)} (${fk.refColumns.map(q).join(', ')}) ON DELETE ${fk.onDelete} ON UPDATE ${fk.onUpdate}`,
      )
    }
  }

  lines.push(bodyLines.join(',\n'))
  const tableSuffix =
    options.includeComments && dialect === 'mysql' && table.description
      ? ` COMMENT='${escapeSqlLiteral(table.description)}'`
      : ''
  lines.push(`)${tableSuffix};`)

  if (options.includeComments && dialect === 'postgresql' && table.description) {
    lines.push(
      `COMMENT ON TABLE ${q(table.tableName)} IS '${escapeSqlLiteral(table.description)}';`,
    )
  }

  if (options.derivedMode === 'view' && table.derivedColumns.length > 0) {
    const viewName = q(`v_${table.tableName}_enriched`)
    const selectCols = [
      ...table.columns.map((c) => q(c.name)),
      ...table.derivedColumns.map(
        (d) => `${d.derivedExpression?.trim() || 'NULL'} AS ${q(d.name)}`,
      ),
    ]
    lines.push(`CREATE VIEW ${viewName} AS`)
    lines.push(`SELECT ${selectCols.join(', ')}`)
    lines.push(`FROM ${q(table.tableName)};`)
  }

  return lines.join('\n')
}

function renderIndexesSql(table: CompiledTableModel, dialect: Dialect, quoted: boolean): string {
  const q = (id: string) => quoteIdent(id, dialect, quoted)
  return table.indexes
    .map((idx) => {
      const uniq = idx.isUnique ? 'UNIQUE ' : ''
      const method = dialect === 'postgresql' && idx.method ? ` USING ${idx.method}` : ''
      return `CREATE ${uniq}INDEX ${q(idx.name)} ON ${q(table.tableName)}${method} (${idx.columns.map(q).join(', ')});`
    })
    .join('\n')
}

function renderAlterFksSql(
  table: CompiledTableModel,
  dialect: Dialect,
  quoted: boolean,
  filterNames?: Set<string>,
): string {
  const q = (id: string) => quoteIdent(id, dialect, quoted)
  const list = filterNames
    ? table.foreignKeys.filter((fk) => filterNames.has(fk.constraintName))
    : table.foreignKeys
  if (list.length === 0) return ''

  if (dialect === 'sqlite') {
    return [
      `-- SQLite does not support ALTER TABLE ... ADD CONSTRAINT FOREIGN KEY on existing tables.`,
      `-- Include foreign keys inside CREATE TABLE (${table.tableName}) or recreate the table:`,
      ...list.map(
        (fk) =>
          `-- FOREIGN KEY (${fk.columns.join(', ')}) REFERENCES ${fk.refTable} (${fk.refColumns.join(', ')}) ON DELETE ${fk.onDelete} ON UPDATE ${fk.onUpdate}`,
      ),
    ].join('\n')
  }

  return list
    .map(
      (fk) =>
        `ALTER TABLE ${q(table.tableName)}\n  ADD CONSTRAINT ${q(fk.constraintName)} FOREIGN KEY (${fk.columns.map(q).join(', ')})\n  REFERENCES ${q(fk.refTable)} (${fk.refColumns.map(q).join(', ')})\n  ON DELETE ${fk.onDelete} ON UPDATE ${fk.onUpdate};`,
    )
    .join('\n\n')
}

function renderAlterSnippets(table: CompiledTableModel, dialect: Dialect, quoted: boolean): string {
  const q = (id: string) => quoteIdent(id, dialect, quoted)
  const t = q(table.tableName)
  const firstCol = table.columns.find((c) => !c.isPrimaryKey) ?? table.columns[0]
  const colName = q(firstCol?.name ?? 'notes')
  const colType = mapTypeForDialect(firstCol?.dataType ?? 'VARCHAR(120)', dialect)

  const lines: string[] = [
    `-- Individual Table ALTER Snippets for ${table.tableName} (${dialect})`,
    `ALTER TABLE ${t} ADD COLUMN ${q('new_column')} ${mapTypeForDialect('VARCHAR(120)', dialect)};`,
    `ALTER TABLE ${t} RENAME COLUMN ${colName} TO ${q('renamed_column')};`,
  ]

  if (dialect === 'postgresql') {
    lines.push(`ALTER TABLE ${t} ALTER COLUMN ${colName} TYPE ${colType};`)
    lines.push(`ALTER TABLE ${t} ALTER COLUMN ${colName} SET NOT NULL;`)
    lines.push(
      `ALTER TABLE ${t} ADD CONSTRAINT ${q(`uq_${table.tableName}_col`)} UNIQUE (${colName});`,
    )
    lines.push(`ALTER TABLE ${t} DROP CONSTRAINT ${q(`uq_${table.tableName}_col`)};`)
    lines.push(
      `ALTER TABLE ${t} ADD CONSTRAINT ${q(`chk_${table.tableName}_rule`)} CHECK (${colName} IS NOT NULL);`,
    )
  } else if (dialect === 'mysql') {
    lines.push(`ALTER TABLE ${t} MODIFY COLUMN ${colName} ${colType} NOT NULL;`)
    lines.push(
      `ALTER TABLE ${t} ADD CONSTRAINT ${q(`uq_${table.tableName}_col`)} UNIQUE (${colName});`,
    )
    lines.push(`ALTER TABLE ${t} DROP INDEX ${q(`uq_${table.tableName}_col`)};`)
    lines.push(
      `ALTER TABLE ${t} ADD CONSTRAINT ${q(`chk_${table.tableName}_rule`)} CHECK (${colName} IS NOT NULL);`,
    )
  } else {
    lines.push(`-- SQLite supports ADD COLUMN, DROP COLUMN (3.35+), and RENAME COLUMN:`)
    lines.push(`ALTER TABLE ${t} DROP COLUMN ${q('new_column')};`)
  }

  lines.push(`CREATE INDEX ${q(`idx_${table.tableName}_lookup`)} ON ${t} (${colName});`)
  lines.push(
    `DROP INDEX ${dialect === 'mysql' ? `${q(`idx_${table.tableName}_lookup`)} ON ${t}` : q(`idx_${table.tableName}_lookup`)};`,
  )

  for (const fk of table.foreignKeys) {
    if (dialect === 'mysql') {
      lines.push(`ALTER TABLE ${t} DROP FOREIGN KEY ${q(fk.constraintName)};`)
    } else if (dialect === 'postgresql') {
      lines.push(`ALTER TABLE ${t} DROP CONSTRAINT ${q(fk.constraintName)};`)
    }
  }
  for (const uq of table.uniqueConstraints) {
    if (dialect === 'mysql') {
      lines.push(`ALTER TABLE ${t} DROP INDEX ${q(uq.name)};`)
    } else if (dialect === 'postgresql') {
      lines.push(`ALTER TABLE ${t} DROP CONSTRAINT ${q(uq.name)};`)
    }
  }

  return lines.join('\n')
}

function renderDmlSql(
  table: CompiledTableModel,
  allTables: CompiledTableModel[],
  dialect: Dialect,
  quoted: boolean,
  includeConstraintLab: boolean,
): string {
  const q = (id: string) => quoteIdent(id, dialect, quoted)
  const t = q(table.tableName)
  const insertCols = table.columns.filter((c) => !c.isAutoIncrement)
  const activeCols = insertCols.length > 0 ? insertCols : table.columns

  const colList = activeCols.map((c) => q(c.name)).join(', ')
  const valList = activeCols.map((c) => sampleLiteralForColumn(c, dialect, 1)).join(', ')

  const pkCols =
    table.primaryKeyColumns.length > 0
      ? table.primaryKeyColumns
      : table.columns.slice(0, 1).map((c) => c.name)
  const whereClause = pkCols
    .map((pkName) => {
      const col = table.columns.find((c) => c.name === pkName)
      return `${q(pkName)} = ${col ? sampleLiteralForColumn(col, dialect, 1) : '1'}`
    })
    .join(' AND ')

  const nonPkCols = table.columns.filter((c) => !pkCols.includes(c.name))
  const setList = (nonPkCols.length > 0 ? nonPkCols : table.columns.slice(0, 1))
    .map((c) => `${q(c.name)} = ${sampleLiteralForColumn(c, dialect, 2)}`)
    .join(', ')

  // Compute shortest-path 1-hop JOIN query from FKs
  const joins: string[] = []
  const usedAliases = new Set<string>([table.tableName])
  for (const fk of table.foreignKeys) {
    if (!allTables.some((x) => x.tableName === fk.refTable) || usedAliases.has(fk.refTable))
      continue
    usedAliases.add(fk.refTable)
    const onPairs = fk.columns
      .map((c, idx) => `${t}.${q(c)} = ${q(fk.refTable)}.${q(fk.refColumns[idx] ?? 'id')}`)
      .join(' AND ')
    joins.push(`JOIN ${q(fk.refTable)} ON ${onPairs}`)
  }

  const lines: string[] = [
    `-- Sample DML Queries for ${table.tableName}`,
    `INSERT INTO ${t} (${colList})`,
    `VALUES (${valList});`,
    '',
    `UPDATE ${t}`,
    `SET ${setList}`,
    `WHERE ${whereClause};`,
    '',
    `DELETE FROM ${t}`,
    `WHERE ${whereClause};`,
    '',
    `SELECT ${t}.*`,
    `FROM ${t}`,
    ...(joins.length > 0 ? joins : []),
    `WHERE ${t}.${whereClause};`,
  ]

  if (includeConstraintLab) {
    lines.push('')
    lines.push(`-- Constraint Lab Examples for ${table.tableName}:`)
    if (pkCols.length > 0) {
      lines.push(
        `-- [Entity Integrity Violation] NULL primary key fails:`,
        `-- INSERT INTO ${t} (${q(pkCols[0])}) VALUES (NULL);`,
      )
    }
    if (table.foreignKeys.length > 0) {
      const fk = table.foreignKeys[0]
      lines.push(
        `-- [Referential Integrity Violation] Orphaned FK (e.g. non-existent parent) fails:`,
        `-- UPDATE ${t} SET ${q(fk.columns[0])} = 999999 WHERE ${whereClause};`,
      )
    }
    if (table.uniqueConstraints.length > 0) {
      const uq = table.uniqueConstraints[0]
      lines.push(
        `-- [Key Constraint Violation] Duplicate UNIQUE value in (${uq.columns.join(', ')}) fails:`,
        `-- INSERT INTO ${t} (${colList}) VALUES (${valList});`,
      )
    }
  }

  return lines.join('\n')
}

export function compileSchemaToSql(
  graph: SchemaGraph,
  options: SqlCompileOptions = {},
): CompiledSqlBundle {
  const dialect: Dialect = options.dialect ?? graph.dialect
  const quoted = options.quotedIdentifiers ?? false
  const ifNotExists = options.ifNotExists ?? false
  const includeDropTable = options.includeDropTable ?? false
  const includeDatabaseHeader = options.includeDatabaseHeader ?? false
  const inlineConstraints = options.inlineConstraints ?? true
  const derivedMode = options.derivedMode ?? 'omit'
  const includeComments = options.includeComments ?? true
  const includeConstraintLab = options.includeConstraintLabExamples ?? false

  const rawTables = buildCompiledTableModels(graph, options)
  const { sorted: tables, deferredFks } = topologicalSortTables(rawTables)

  const q = (id: string) => quoteIdent(id, dialect, quoted)
  const fullParts: string[] = []
  const sourceMap: SqlSourceMapEntry[] = []

  if (includeComments) {
    fullParts.push(`-- SQLSketch Generated Schema: ${graph.name}`)
    fullParts.push(`-- Dialect: ${dialect.toUpperCase()}`)
    fullParts.push('')
  }

  if (dialect === 'sqlite') {
    fullParts.push('PRAGMA foreign_keys = ON;')
    fullParts.push('')
  }

  if (includeDatabaseHeader) {
    const dbName = sanitizeIdent(graph.name.toLowerCase())
    if (dialect === 'postgresql') {
      fullParts.push(`CREATE DATABASE ${q(dbName)};`)
      fullParts.push(`\\c ${dbName};`)
    } else if (dialect === 'mysql') {
      fullParts.push(`CREATE DATABASE IF NOT EXISTS ${q(dbName)};`)
      fullParts.push(`USE ${q(dbName)};`)
    } else {
      fullParts.push(`-- SQLite database file: ${dbName}.db`)
    }
    fullParts.push('')
  }

  if (includeDropTable) {
    for (const tbl of [...tables].reverse()) {
      fullParts.push(`DROP TABLE IF EXISTS ${q(tbl.tableName)};`)
    }
    fullParts.push('')
  }

  const perTable: CompiledTableArtifact[] = []
  let currentLine = fullParts.join('\n').split('\n').length + (fullParts.length > 0 ? 1 : 0)

  for (const tbl of tables) {
    const deferredSet = new Set((deferredFks.get(tbl.tableName) ?? []).map((f) => f.constraintName))
    const createSql = renderCreateTableSql(tbl, dialect, {
      ifNotExists,
      quoted,
      inlineFks: inlineConstraints,
      deferredFkNames: deferredSet,
      derivedMode,
      includeComments,
    })
    const indexesSql = renderIndexesSql(tbl, dialect, quoted)
    const alterFksSql = renderAlterFksSql(tbl, dialect, quoted)
    const dropSql = `DROP TABLE IF EXISTS ${q(tbl.tableName)};`
    const alterSnippetsSql = renderAlterSnippets(tbl, dialect, quoted)
    const dmlSql = renderDmlSql(tbl, tables, dialect, quoted, includeConstraintLab)

    perTable.push({
      tableName: tbl.tableName,
      entityId: tbl.entityId,
      relationshipId: tbl.relationshipId,
      isDerived: tbl.isDerived,
      derivedKind: tbl.derivedKind,
      createSql,
      dropSql,
      indexesSql,
      alterFksSql,
      alterSnippetsSql,
      dmlSql,
    })

    const blockParts = [createSql]
    if (indexesSql) blockParts.push(indexesSql)
    const blockText = blockParts.join('\n')
    const lineCount = blockText.split('\n').length
    sourceMap.push({
      tableName: tbl.tableName,
      entityId: tbl.entityId,
      relationshipId: tbl.relationshipId,
      startLine: currentLine,
      endLine: currentLine + lineCount - 1,
    })
    fullParts.push(blockText)
    fullParts.push('')
    currentLine += lineCount + 1
  }

  // Deferred or non-inline ALTER TABLE FK statements
  const postFkBlocks: string[] = []
  for (const tbl of tables) {
    if (!inlineConstraints) {
      const fks = renderAlterFksSql(tbl, dialect, quoted)
      if (fks) postFkBlocks.push(fks)
    } else if (deferredFks.has(tbl.tableName)) {
      const deferredSet = new Set(deferredFks.get(tbl.tableName)?.map((f) => f.constraintName))
      const fks = renderAlterFksSql(tbl, dialect, quoted, deferredSet)
      if (fks) postFkBlocks.push(fks)
    }
  }
  if (postFkBlocks.length > 0) {
    fullParts.push('-- Foreign Key Constraints')
    fullParts.push(postFkBlocks.join('\n\n'))
    fullParts.push('')
  }

  const constraintsAlterSql = buildStandaloneConstraintsAlterSql(tables, dialect, quoted)
  const relationalNotationText = buildRelationalNotation(tables)
  const markdownDictionary = buildMarkdownDictionary(graph, tables, dialect)
  const finalSql = fullParts.join('\n').trim()
  const explainMap = buildSqlExplainMap(finalSql, tables, sourceMap)

  return {
    dialect,
    tables,
    fullCreationSql: finalSql,
    constraintsAlterSql,
    perTable,
    relationalNotationText,
    markdownDictionary,
    sourceMap,
    explainMap,
  }
}

export function buildSqlExplainMap(
  sqlText: string,
  tables: CompiledTableModel[],
  sourceMap: SqlSourceMapEntry[],
): SqlExplainEntry[] {
  const lines = sqlText.split('\n')
  const tableByName = new Map(tables.map((t) => [t.tableName.toLowerCase(), t]))
  const explainMap: SqlExplainEntry[] = []

  const findBlockForLine = (lineNo: number): CompiledTableModel | undefined => {
    const sm = sourceMap.find((s) => lineNo >= s.startLine && lineNo <= s.endLine)
    return sm ? tableByName.get(sm.tableName.toLowerCase()) : undefined
  }

  let activeBlockTable: CompiledTableModel | undefined

  lines.forEach((rawLine, idx) => {
    const lineNo = idx + 1
    const trimmed = rawLine.trim()
    if (!trimmed) return

    const cleanIdent = (tok: string) => tok.replace(/[`"]/g, '').toLowerCase()
    const createTblMatch = /^CREATE TABLE\s+(?:IF NOT EXISTS\s+)?([^\s(]+)/i.exec(trimmed)
    if (createTblMatch) {
      const tName = cleanIdent(createTblMatch[1])
      activeBlockTable = tableByName.get(tName) ?? findBlockForLine(lineNo)
      const t = activeBlockTable
      explainMap.push({
        line: lineNo,
        tableName: t?.tableName ?? tName,
        entityId: t?.entityId,
        relationshipId: t?.relationshipId,
        explanation: t?.isDerived
          ? `Creates auto-synthesized ${t.derivedKind === 'junction' ? 'M:N junction' : '1NF multivalued'} table "${tName}" derived from the ER schema.`
          : `Creates relational table "${tName}"${t?.isWeak ? ' (weak entity identified by its owner primary key)' : ''}.`,
      })
      return
    }
    const blockTable = activeBlockTable ?? findBlockForLine(lineNo)

    const dropTblMatch = /^DROP TABLE IF EXISTS\s+([^\s;]+)/i.exec(trimmed)
    if (dropTblMatch) {
      const tName = cleanIdent(dropTblMatch[1])
      const t = tableByName.get(tName)
      explainMap.push({
        line: lineNo,
        tableName: t?.tableName ?? tName,
        entityId: t?.entityId,
        relationshipId: t?.relationshipId,
        explanation: `Safely drops "${tName}" in reverse dependency order before recreation so child foreign keys never block cleanup.`,
      })
      return
    }

    const createIdxMatch =
      /^CREATE\s+(UNIQUE\s+)?INDEX\s+(?:IF NOT EXISTS\s+)?([^\s]+)\s+ON\s+([^\s(]+)\s*\(([^)]+)\)/i.exec(
        trimmed,
      )
    if (createIdxMatch) {
      const isUq = Boolean(createIdxMatch[1])
      const idxName = cleanIdent(createIdxMatch[2])
      const tName = cleanIdent(createIdxMatch[3])
      const cols = createIdxMatch[4].replace(/[`"]/g, '').trim()
      const t = tableByName.get(tName) ?? blockTable
      explainMap.push({
        line: lineNo,
        tableName: t?.tableName ?? tName,
        entityId: t?.entityId,
        relationshipId: t?.relationshipId,
        explanation: `Creates ${isUq ? 'unique ' : ''}index "${idxName}" on ${tName}(${cols}) to speed up joins and lookups.`,
      })
      return
    }

    const alterFkMatch =
      /^ALTER TABLE\s+([^\s]+)\s+ADD CONSTRAINT\s+([^\s]+)\s+FOREIGN KEY\s*\(([^)]+)\)\s+REFERENCES\s+([^\s(]+)\s*\(([^)]+)\)(.*)/i.exec(
        trimmed,
      )
    if (alterFkMatch) {
      const tName = cleanIdent(alterFkMatch[1])
      const fkName = cleanIdent(alterFkMatch[2])
      const cols = alterFkMatch[3].replace(/[`"]/g, '').trim()
      const refTbl = cleanIdent(alterFkMatch[4])
      const refCols = alterFkMatch[5].replace(/[`"]/g, '').trim()
      const actions = alterFkMatch[6].replace(/;$/, '').trim()
      const t = tableByName.get(tName)
      const fkObj = t?.foreignKeys.find((f) => f.constraintName.toLowerCase() === fkName)
      explainMap.push({
        line: lineNo,
        tableName: t?.tableName ?? tName,
        entityId: t?.entityId,
        relationshipId: fkObj?.relationshipId ?? t?.relationshipId,
        explanation: `Adds Foreign Key "${fkName}" linking ${tName}.${cols} → ${refTbl}.${refCols}${actions ? ` (${actions})` : ''}.`,
      })
      return
    }

    if (trimmed.startsWith('--')) {
      explainMap.push({
        line: lineNo,
        tableName: blockTable?.tableName,
        entityId: blockTable?.entityId,
        relationshipId: blockTable?.relationshipId,
        explanation: `SQL comment documenting ${blockTable ? `table "${blockTable.tableName}"` : 'schema section'}: ${trimmed.replace(/^--\s*/, '')}`,
      })
      return
    }

    if (/^CONSTRAINT\s+[^\s]+\s+FOREIGN KEY/i.test(trimmed) || /^FOREIGN KEY\s*\(/i.test(trimmed)) {
      const fkMatch =
        /(?:CONSTRAINT\s+([^\s]+)\s+)?FOREIGN KEY\s*\(([^)]+)\)\s+REFERENCES\s+([^\s(]+)\s*\(([^)]+)\)(.*)/i.exec(
          trimmed,
        )
      if (fkMatch) {
        const fkName = fkMatch[1] ? cleanIdent(fkMatch[1]) : 'foreign_key'
        const cols = fkMatch[2].replace(/[`"]/g, '').trim()
        const refTbl = cleanIdent(fkMatch[3])
        const refCols = fkMatch[4].replace(/[`"]/g, '').trim()
        const actions = fkMatch[5].replace(/,$/, '').trim()
        const fkObj = blockTable?.foreignKeys.find((f) => f.constraintName.toLowerCase() === fkName)
        explainMap.push({
          line: lineNo,
          tableName: blockTable?.tableName,
          entityId: blockTable?.entityId,
          relationshipId: fkObj?.relationshipId ?? blockTable?.relationshipId,
          explanation: `Enforces Foreign Key "${fkName}" linking ${blockTable?.tableName ?? 'table'}.${cols} → ${refTbl}.${refCols}${actions ? ` (${actions})` : ''}.`,
        })
        return
      }
    }

    if (/^(?:CONSTRAINT\s+[^\s]+\s+)?PRIMARY KEY\s*\(/i.test(trimmed)) {
      explainMap.push({
        line: lineNo,
        tableName: blockTable?.tableName,
        entityId: blockTable?.entityId,
        relationshipId: blockTable?.relationshipId,
        explanation: `Declares the Primary Key for "${blockTable?.tableName ?? 'table'}", guaranteeing every row is uniquely identified and non-null.`,
      })
      return
    }

    if (/^(?:CONSTRAINT\s+[^\s]+\s+)?UNIQUE\s*\(/i.test(trimmed)) {
      explainMap.push({
        line: lineNo,
        tableName: blockTable?.tableName,
        entityId: blockTable?.entityId,
        relationshipId: blockTable?.relationshipId,
        explanation: `Enforces a Secondary / Alternate Unique Key on "${blockTable?.tableName ?? 'table'}" so duplicate combinations are rejected.`,
      })
      return
    }

    if (blockTable) {
      const firstToken = cleanIdent(trimmed.split(/\s+/)[0] ?? '')
      const col = blockTable.columns.find((c) => c.name.toLowerCase() === firstToken)
      if (col) {
        const flags: string[] = []
        if (col.isPrimaryKey) flags.push('Primary Key')
        else if (col.isPartialKey) flags.push('Weak Discriminator')
        if (col.isForeignKey) flags.push('Foreign Key')
        if (col.isCandidateKey || col.isUnique) flags.push('Unique')
        flags.push(col.isNullable ? 'Nullable' : 'NOT NULL')
        if (col.isAutoIncrement) flags.push('Auto-Increment')
        if (col.defaultValue) flags.push(`Default=${col.defaultValue}`)
        if (col.checkConstraint) flags.push(`Check(${col.checkConstraint})`)
        explainMap.push({
          line: lineNo,
          tableName: blockTable.tableName,
          entityId: blockTable.entityId,
          columnId: col.id,
          relationshipId: blockTable.relationshipId,
          explanation: `Column "${blockTable.tableName}.${col.name}" (${col.dataType}) — ${flags.join(', ')}.`,
        })
        return
      }
    }

    if (trimmed === ');' && blockTable) {
      explainMap.push({
        line: lineNo,
        tableName: blockTable.tableName,
        entityId: blockTable.entityId,
        relationshipId: blockTable.relationshipId,
        explanation: `Closes definition of table "${blockTable.tableName}".`,
      })
      activeBlockTable = undefined
    }
  })

  return explainMap
}

function buildStandaloneConstraintsAlterSql(
  tables: CompiledTableModel[],
  dialect: Dialect,
  quoted: boolean,
): string {
  const q = (id: string) => quoteIdent(id, dialect, quoted)

  if (dialect === 'sqlite') {
    const lines: string[] = [
      '-- SQLite Notice: SQLite does not support ALTER TABLE ... ADD CONSTRAINT for PK, UNIQUE, CHECK, or FOREIGN KEY.',
      '-- Define these constraints inline inside CREATE TABLE (see Full Database Creation tab) or rebuild the table.',
      '',
      '-- Supported standalone Secondary Indexes:',
    ]
    for (const tbl of tables) {
      const idxSql = renderIndexesSql(tbl, dialect, quoted)
      if (idxSql) lines.push(idxSql)
    }
    return lines.join('\n').trim()
  }

  const pkLines: string[] = []
  const uqLines: string[] = []
  const idxLines: string[] = []
  const domainLines: string[] = []
  const fkLines: string[] = []

  for (const tbl of tables) {
    const t = q(tbl.tableName)
    if (tbl.primaryKeyColumns.length > 0) {
      pkLines.push(
        `ALTER TABLE ${t} ADD CONSTRAINT ${q(`pk_${tbl.tableName}`)} PRIMARY KEY (${tbl.primaryKeyColumns.map(q).join(', ')});`,
      )
    }
    for (const uq of tbl.uniqueConstraints) {
      uqLines.push(
        `ALTER TABLE ${t} ADD CONSTRAINT ${q(uq.name)} UNIQUE (${uq.columns.map(q).join(', ')});`,
      )
    }
    const idx = renderIndexesSql(tbl, dialect, quoted)
    if (idx) idxLines.push(idx)

    for (const col of tbl.columns) {
      if (col.checkConstraint?.trim()) {
        domainLines.push(
          `ALTER TABLE ${t} ADD CONSTRAINT ${q(`chk_${tbl.tableName}_${col.name}`)} CHECK (${col.checkConstraint.trim()});`,
        )
      }
      if (col.allowedValues && col.allowedValues.length > 0) {
        const vals = col.allowedValues.map((v) => `'${escapeSqlLiteral(v)}'`).join(', ')
        domainLines.push(
          `ALTER TABLE ${t} ADD CONSTRAINT ${q(`chk_${tbl.tableName}_${col.name}_enum`)} CHECK (${q(col.name)} IN (${vals}));`,
        )
      }
    }

    const fks = renderAlterFksSql(tbl, dialect, quoted)
    if (fks) fkLines.push(fks)
  }

  const sections: string[] = []
  if (pkLines.length > 0) sections.push(`-- 1. Primary Key Constraints\n${pkLines.join('\n')}`)
  if (uqLines.length > 0) {
    sections.push(`-- 2. Alternate / Secondary Unique Key Constraints\n${uqLines.join('\n')}`)
  }
  if (idxLines.length > 0) sections.push(`-- 3. Secondary Indexes\n${idxLines.join('\n')}`)
  if (domainLines.length > 0) {
    sections.push(`-- 4. Domain & CHECK Constraints\n${domainLines.join('\n')}`)
  }
  if (fkLines.length > 0) {
    sections.push(`-- 5. Referential Integrity (Foreign Key) Constraints\n${fkLines.join('\n\n')}`)
  }
  return sections.join('\n\n')
}

function buildRelationalNotation(tables: CompiledTableModel[]): string {
  return tables
    .map((tbl) => {
      const fkLookup = new Map<string, string>()
      for (const fk of tbl.foreignKeys) {
        fk.columns.forEach((col, i) => {
          fkLookup.set(col, `${fk.refTable}.${fk.refColumns[i] ?? 'id'}`)
        })
      }
      const cols = tbl.columns.map((c) => {
        const tags: string[] = []
        if (c.isPrimaryKey) tags.push('PK')
        else if (c.isPartialKey) tags.push('PK*')
        if (fkLookup.has(c.name)) tags.push(`FK -> ${fkLookup.get(c.name)}`)
        if ((c.isCandidateKey || c.isUnique) && !c.isPrimaryKey) tags.push('AK/UQ')
        return tags.length > 0 ? `${c.name} [${tags.join(', ')}]` : c.name
      })
      return `${tbl.tableName.toUpperCase()}(${cols.join(', ')})`
    })
    .join('\n')
}

function buildMarkdownDictionary(
  graph: SchemaGraph,
  tables: CompiledTableModel[],
  dialect: Dialect,
): string {
  const lines: string[] = [
    `# ${graph.name} — Data Dictionary`,
    '',
    `- **Schema Version:** ${graph.schemaVersion}`,
    `- **Target Dialect:** ${dialect.toUpperCase()}`,
    `- **Tables:** ${tables.length}`,
    '',
  ]

  for (const tbl of tables) {
    lines.push(`## \`${tbl.tableName}\`${tbl.isDerived ? ` *(${tbl.derivedKind})*` : ''}`)
    if (tbl.description) {
      lines.push('', tbl.description)
    }
    lines.push('')
    lines.push('| Column | Type | Keys | Nullable | Default / Check |')
    lines.push('| :--- | :--- | :--- | :--- | :--- |')
    for (const c of tbl.columns) {
      const keys: string[] = []
      if (c.isPrimaryKey) keys.push('PK')
      if (c.isPartialKey) keys.push('PK*')
      if (c.isForeignKey) keys.push('FK')
      if (c.isCandidateKey) keys.push('AK')
      else if (c.isUnique && !c.isPrimaryKey) keys.push('UQ')
      const extra = [
        c.defaultValue ? `DEFAULT ${c.defaultValue}` : '',
        c.checkConstraint ? `CHECK (${c.checkConstraint})` : '',
      ]
        .filter(Boolean)
        .join('; ')
      lines.push(
        `| \`${c.name}\` | \`${mapTypeForDialect(c.dataType, dialect)}\` | ${keys.join(', ') || '—'} | ${c.isNullable ? 'YES' : 'NO'} | ${extra || '—'} |`,
      )
    }
    if (tbl.foreignKeys.length > 0) {
      lines.push('', '**Foreign Keys:**')
      for (const fk of tbl.foreignKeys) {
        lines.push(
          `- \`${fk.constraintName}\`: \`(${fk.columns.join(', ')})\` → \`${fk.refTable}(${fk.refColumns.join(', ')})\` (ON DELETE ${fk.onDelete}, ON UPDATE ${fk.onUpdate})`,
        )
      }
    }
    if (tbl.semanticNotes.length > 0) {
      lines.push('', '**Semantic Constraints:**')
      for (const note of tbl.semanticNotes) {
        lines.push(`- ${note}`)
      }
    }
    lines.push('')
  }

  return lines.join('\n')
}
