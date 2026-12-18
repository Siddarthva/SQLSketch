import {
  buildCompiledTableModels,
  type CompiledTableModel,
  mapTypeForDialect,
  quoteIdent,
} from '@/core/sqlCompiler'
import {
  type Dialect,
  SCHEMA_VERSION,
  type SchemaGraph,
  type SchemaSnapshot,
} from '@/core/types/schema'

export type DiffSeverity = 'safe' | 'destructive'

export type DiffKind =
  | 'table-added'
  | 'table-dropped'
  | 'column-added'
  | 'column-dropped'
  | 'column-type-changed'
  | 'column-nullability-changed'
  | 'fk-added'
  | 'fk-dropped'
  | 'index-added'
  | 'index-dropped'

export interface SchemaDiffItem {
  id: string
  severity: DiffSeverity
  kind: DiffKind
  tableName: string
  summary: string
  warningReason?: string
}

export interface SchemaDiffResult {
  hasChanges: boolean
  safeCount: number
  destructiveCount: number
  items: SchemaDiffItem[]
  migrationSql: string
}

function snapshotToGraph(snapshot: SchemaSnapshot): SchemaGraph {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: snapshot.id,
    name: snapshot.name,
    dialect: snapshot.dialect,
    entities: snapshot.entities,
    attributes: snapshot.attributes,
    relationships: snapshot.relationships,
    groups: snapshot.groups,
    notes: snapshot.notes,
    updatedAt: snapshot.capturedAt,
  }
}

function isNarrowingTypeChange(prevType: string, nextType: string): boolean {
  const prevLen = prevType.match(/\((\d+)/)?.[1]
  const nextLen = nextType.match(/\((\d+)/)?.[1]
  if (prevLen && nextLen && Number(nextLen) < Number(prevLen)) return true
  const p = prevType.trim().toUpperCase()
  const n = nextType.trim().toUpperCase()
  if (p.startsWith('BIGINT') && (n.startsWith('INT') || n.startsWith('SMALLINT'))) return true
  if (p === 'TEXT' && n.startsWith('VARCHAR')) return true
  return false
}

export function diffSchemaToMigration(
  baseline: SchemaSnapshot | undefined,
  current: SchemaGraph,
  dialect: Dialect = current.dialect,
  quoted = false,
): SchemaDiffResult {
  if (!baseline) {
    return {
      hasChanges: false,
      safeCount: 0,
      destructiveCount: 0,
      items: [],
      migrationSql: '-- No baseline snapshot captured yet.',
    }
  }

  const q = (id: string) => quoteIdent(id, dialect, quoted)
  const prevTables = buildCompiledTableModels(snapshotToGraph(baseline), { dialect })
  const nextTables = buildCompiledTableModels(current, { dialect })

  const prevMap = new Map<string, CompiledTableModel>(prevTables.map((t) => [t.tableName, t]))
  const nextMap = new Map<string, CompiledTableModel>(nextTables.map((t) => [t.tableName, t]))

  const items: SchemaDiffItem[] = []
  const sqlStatements: string[] = []

  // Dropped tables
  for (const prev of prevTables) {
    if (!nextMap.has(prev.tableName)) {
      items.push({
        id: `drop-tbl-${prev.tableName}`,
        severity: 'destructive',
        kind: 'table-dropped',
        tableName: prev.tableName,
        summary: `Drop table "${prev.tableName}"`,
        warningReason: 'Dropping a table permanently deletes all stored rows.',
      })
      sqlStatements.push(`DROP TABLE IF EXISTS ${q(prev.tableName)};`)
    }
  }

  // Added tables
  for (const next of nextTables) {
    if (!prevMap.has(next.tableName)) {
      items.push({
        id: `add-tbl-${next.tableName}`,
        severity: 'safe',
        kind: 'table-added',
        tableName: next.tableName,
        summary: `Create new table "${next.tableName}"`,
      })
      const colLines = next.columns.map(
        (c) =>
          `  ${q(c.name)} ${mapTypeForDialect(c.dataType, dialect)}${c.isNullable ? '' : ' NOT NULL'}${c.defaultValue ? ` DEFAULT ${c.defaultValue}` : ''}`,
      )
      if (next.primaryKeyColumns.length > 0) {
        colLines.push(
          `  CONSTRAINT ${q(`pk_${next.tableName}`)} PRIMARY KEY (${next.primaryKeyColumns.map(q).join(', ')})`,
        )
      }
      sqlStatements.push(`CREATE TABLE ${q(next.tableName)} (\n${colLines.join(',\n')}\n);`)
      continue
    }

    // Modified existing tables
    const prev = prevMap.get(next.tableName)
    if (!prev) continue
    const prevCols = new Map(prev.columns.map((c) => [c.name, c]))
    const nextCols = new Map(next.columns.map((c) => [c.name, c]))

    // Dropped columns
    for (const pCol of prev.columns) {
      if (!nextCols.has(pCol.name)) {
        items.push({
          id: `drop-col-${next.tableName}-${pCol.name}`,
          severity: 'destructive',
          kind: 'column-dropped',
          tableName: next.tableName,
          summary: `Drop column ${next.tableName}.${pCol.name}`,
          warningReason: 'Dropping a column permanently discards its data.',
        })
        sqlStatements.push(`ALTER TABLE ${q(next.tableName)} DROP COLUMN ${q(pCol.name)};`)
      }
    }

    // Added or modified columns
    for (const nCol of next.columns) {
      const pCol = prevCols.get(nCol.name)
      const mappedType = mapTypeForDialect(nCol.dataType, dialect)

      if (!pCol) {
        const missingDefaultOnNotNull = !nCol.isNullable && !nCol.defaultValue
        items.push({
          id: `add-col-${next.tableName}-${nCol.name}`,
          severity: missingDefaultOnNotNull ? 'destructive' : 'safe',
          kind: 'column-added',
          tableName: next.tableName,
          summary: `Add column ${next.tableName}.${nCol.name} (${mappedType})`,
          warningReason: missingDefaultOnNotNull
            ? 'Adding NOT NULL without a DEFAULT fails on non-empty tables.'
            : undefined,
        })
        const defPart = nCol.defaultValue ? ` DEFAULT ${nCol.defaultValue}` : ''
        const nullPart = nCol.isNullable ? '' : ' NOT NULL'
        sqlStatements.push(
          `ALTER TABLE ${q(next.tableName)} ADD COLUMN ${q(nCol.name)} ${mappedType}${nullPart}${defPart};`,
        )
        continue
      }

      if (pCol.dataType.trim().toUpperCase() !== nCol.dataType.trim().toUpperCase()) {
        const narrowing = isNarrowingTypeChange(pCol.dataType, nCol.dataType)
        items.push({
          id: `type-col-${next.tableName}-${nCol.name}`,
          severity: narrowing ? 'destructive' : 'safe',
          kind: 'column-type-changed',
          tableName: next.tableName,
          summary: `Change ${next.tableName}.${nCol.name} type ${pCol.dataType} → ${nCol.dataType}`,
          warningReason: narrowing
            ? 'Narrowing column type can truncate or reject existing rows.'
            : undefined,
        })
        if (dialect === 'postgresql') {
          sqlStatements.push(
            `ALTER TABLE ${q(next.tableName)} ALTER COLUMN ${q(nCol.name)} TYPE ${mappedType};`,
          )
        } else if (dialect === 'mysql') {
          sqlStatements.push(
            `ALTER TABLE ${q(next.tableName)} MODIFY COLUMN ${q(nCol.name)} ${mappedType}${nCol.isNullable ? '' : ' NOT NULL'};`,
          )
        } else {
          sqlStatements.push(
            `-- SQLite requires table rebuild to alter column type for ${next.tableName}.${nCol.name} (${mappedType}).`,
          )
        }
      }

      if (pCol.isNullable !== nCol.isNullable) {
        const tightened = pCol.isNullable && !nCol.isNullable
        items.push({
          id: `null-col-${next.tableName}-${nCol.name}`,
          severity: tightened ? 'destructive' : 'safe',
          kind: 'column-nullability-changed',
          tableName: next.tableName,
          summary: `${next.tableName}.${nCol.name} nullability: ${pCol.isNullable ? 'NULL' : 'NOT NULL'} → ${nCol.isNullable ? 'NULL' : 'NOT NULL'}`,
          warningReason: tightened
            ? 'Enforcing NOT NULL fails if existing rows contain NULL.'
            : undefined,
        })
        if (dialect === 'postgresql') {
          sqlStatements.push(
            `ALTER TABLE ${q(next.tableName)} ALTER COLUMN ${q(nCol.name)} ${nCol.isNullable ? 'DROP NOT NULL' : 'SET NOT NULL'};`,
          )
        } else if (dialect === 'mysql') {
          sqlStatements.push(
            `ALTER TABLE ${q(next.tableName)} MODIFY COLUMN ${q(nCol.name)} ${mappedType}${nCol.isNullable ? ' NULL' : ' NOT NULL'};`,
          )
        } else {
          sqlStatements.push(
            `-- SQLite requires table rebuild to change NOT NULL constraint on ${next.tableName}.${nCol.name}.`,
          )
        }
      }
    }

    // FK diffs
    const prevFkNames = new Set(prev.foreignKeys.map((f) => f.constraintName))
    const nextFkNames = new Set(next.foreignKeys.map((f) => f.constraintName))

    for (const fk of prev.foreignKeys) {
      if (!nextFkNames.has(fk.constraintName)) {
        items.push({
          id: `drop-fk-${next.tableName}-${fk.constraintName}`,
          severity: 'safe',
          kind: 'fk-dropped',
          tableName: next.tableName,
          summary: `Drop FK ${fk.constraintName} on ${next.tableName}`,
        })
        if (dialect === 'postgresql') {
          sqlStatements.push(
            `ALTER TABLE ${q(next.tableName)} DROP CONSTRAINT IF EXISTS ${q(fk.constraintName)};`,
          )
        } else if (dialect === 'mysql') {
          sqlStatements.push(
            `ALTER TABLE ${q(next.tableName)} DROP FOREIGN KEY ${q(fk.constraintName)};`,
          )
        } else {
          sqlStatements.push(`-- SQLite requires table rebuild to drop FK ${fk.constraintName}.`)
        }
      }
    }

    for (const fk of next.foreignKeys) {
      if (!prevFkNames.has(fk.constraintName)) {
        items.push({
          id: `add-fk-${next.tableName}-${fk.constraintName}`,
          severity: 'safe',
          kind: 'fk-added',
          tableName: next.tableName,
          summary: `Add FK ${fk.constraintName} (${next.tableName} → ${fk.refTable})`,
        })
        if (dialect === 'sqlite') {
          sqlStatements.push(
            `-- SQLite requires table rebuild to add FK ${fk.constraintName} (${fk.columns.join(', ')} -> ${fk.refTable}).`,
          )
        } else {
          sqlStatements.push(
            `ALTER TABLE ${q(next.tableName)} ADD CONSTRAINT ${q(fk.constraintName)} FOREIGN KEY (${fk.columns.map(q).join(', ')}) REFERENCES ${q(fk.refTable)} (${fk.refColumns.map(q).join(', ')}) ON DELETE ${fk.onDelete} ON UPDATE ${fk.onUpdate};`,
          )
        }
      }
    }

    // Index diffs
    const prevIdx = new Set(prev.indexes.map((i) => i.name))
    const nextIdx = new Set(next.indexes.map((i) => i.name))

    for (const idx of prev.indexes) {
      if (!nextIdx.has(idx.name)) {
        items.push({
          id: `drop-idx-${next.tableName}-${idx.name}`,
          severity: 'safe',
          kind: 'index-dropped',
          tableName: next.tableName,
          summary: `Drop index ${idx.name}`,
        })
        sqlStatements.push(
          dialect === 'mysql'
            ? `DROP INDEX ${q(idx.name)} ON ${q(next.tableName)};`
            : `DROP INDEX IF EXISTS ${q(idx.name)};`,
        )
      }
    }

    for (const idx of next.indexes) {
      if (!prevIdx.has(idx.name)) {
        items.push({
          id: `add-idx-${next.tableName}-${idx.name}`,
          severity: 'safe',
          kind: 'index-added',
          tableName: next.tableName,
          summary: `Create index ${idx.name} on ${next.tableName}(${idx.columns.join(', ')})`,
        })
        sqlStatements.push(
          `CREATE ${idx.isUnique ? 'UNIQUE ' : ''}INDEX ${q(idx.name)} ON ${q(next.tableName)} (${idx.columns.map(q).join(', ')});`,
        )
      }
    }
  }

  const destructiveCount = items.filter((i) => i.severity === 'destructive').length
  const safeCount = items.length - destructiveCount
  const header =
    items.length === 0
      ? '-- Schema matches baseline snapshot (0 changes detected).'
      : `-- Migration generated from baseline (${baseline.capturedAt})\n-- Changes: ${items.length} (${destructiveCount} destructive warning(s))`

  return {
    hasChanges: items.length > 0,
    safeCount,
    destructiveCount,
    items,
    migrationSql: [header, ...sqlStatements].join('\n\n'),
  }
}
