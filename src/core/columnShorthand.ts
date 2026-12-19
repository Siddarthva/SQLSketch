export interface ParsedColumnShorthand {
  name: string
  dataType: string
  isPrimaryKey: boolean
  isUnique: boolean
  isNullable: boolean
  isAutoIncrement: boolean
  isIndexed: boolean
}

export interface TypePickerPreset {
  label: string
  baseType: string
  defaultType: string
  hasParam: boolean
  paramPlaceholder?: string
}

export const COMPACT_SQL_TYPES: TypePickerPreset[] = [
  { label: 'BIGINT', baseType: 'BIGINT', defaultType: 'BIGINT', hasParam: false },
  { label: 'INTEGER', baseType: 'INTEGER', defaultType: 'INTEGER', hasParam: false },
  {
    label: 'VARCHAR(n)',
    baseType: 'VARCHAR',
    defaultType: 'VARCHAR(255)',
    hasParam: true,
    paramPlaceholder: '255',
  },
  {
    label: 'DECIMAL(p,s)',
    baseType: 'DECIMAL',
    defaultType: 'DECIMAL(10,2)',
    hasParam: true,
    paramPlaceholder: '10,2',
  },
  { label: 'BOOLEAN', baseType: 'BOOLEAN', defaultType: 'BOOLEAN', hasParam: false },
  { label: 'DATE', baseType: 'DATE', defaultType: 'DATE', hasParam: false },
  { label: 'TIMESTAMP', baseType: 'TIMESTAMP', defaultType: 'TIMESTAMP', hasParam: false },
  { label: 'UUID', baseType: 'UUID', defaultType: 'UUID', hasParam: false },
  { label: 'JSONB', baseType: 'JSONB', defaultType: 'JSONB', hasParam: false },
  { label: 'TEXT', baseType: 'TEXT', defaultType: 'TEXT', hasParam: false },
]

const TYPE_MAP: Record<string, string> = {
  bigint: 'BIGINT',
  int: 'INT',
  integer: 'INTEGER',
  smallint: 'SMALLINT',
  serial: 'BIGINT',
  bigserial: 'BIGINT',
  float: 'FLOAT',
  double: 'DOUBLE',
  bool: 'BOOLEAN',
  boolean: 'BOOLEAN',
  date: 'DATE',
  time: 'TIME',
  datetime: 'DATETIME',
  timestamp: 'TIMESTAMP',
  timestamptz: 'TIMESTAMPTZ',
  uuid: 'UUID',
  json: 'JSONB',
  jsonb: 'JSONB',
  text: 'TEXT',
  blob: 'BLOB',
  varchar: 'VARCHAR(255)',
  char: 'CHAR(8)',
  decimal: 'DECIMAL(10,2)',
  numeric: 'NUMERIC(10,2)',
}

const PARAM_TYPE_REGEX = /^(varchar|char|decimal|numeric)\((\d+(?:\s*,\s*\d+)?)\)$/i

function sanitizeName(raw: string): string {
  return (
    raw
      .trim()
      .replace(/\s+/g, '_')
      .replace(/[^a-zA-Z0-9_]/g, '') || 'new_column'
  )
}

export function parseColumnShorthand(raw: string): ParsedColumnShorthand | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  // Normalize spaces inside parens and multi-word flags before tokenizing
  const normalized = trimmed
    .replace(/\(\s*([^)]+?)\s*\)/g, (_m, inner: string) => `(${inner.replace(/\s+/g, '')})`)
    .replace(/\bnot\s+null\b/gi, '__NN__')
    .replace(/\bprimary\s+key\b/gi, '__PK__')
    .replace(/\bauto\s+increment\b/gi, '__AI__')

  const tokens = normalized.split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return null

  const firstName = tokens[0]
  const rest = tokens.slice(1)

  if (rest.length === 0) {
    return {
      name: sanitizeName(firstName),
      dataType: 'VARCHAR(120)',
      isPrimaryKey: false,
      isUnique: false,
      isNullable: true,
      isAutoIncrement: false,
      isIndexed: false,
    }
  }

  let dataType = 'VARCHAR(120)'
  let isPrimaryKey = false
  let isUnique = false
  let isNullable = true
  let isAutoIncrement = false
  let isIndexed = false
  let hasUnknown = false

  for (const tok of rest) {
    const lower = tok.toLowerCase()
    const paramMatch = tok.match(PARAM_TYPE_REGEX)
    if (paramMatch) {
      const base = paramMatch[1].toUpperCase()
      const params = paramMatch[2].replace(/\s+/g, '')
      dataType = `${base}(${params})`
      continue
    }
    if (lower in TYPE_MAP) {
      dataType = TYPE_MAP[lower]
      if (lower === 'serial' || lower === 'bigserial') {
        isAutoIncrement = true
        isNullable = false
      }
      continue
    }
    if (lower === 'pk' || lower === 'primary' || lower === 'primary_key' || tok === '__PK__') {
      isPrimaryKey = true
      isNullable = false
      continue
    }
    if (lower === 'nn' || lower === 'notnull' || lower === 'not_null' || tok === '__NN__') {
      isNullable = false
      continue
    }
    if (lower === 'null' || lower === 'nullable') {
      if (!isPrimaryKey) isNullable = true
      continue
    }
    if (lower === 'uq' || lower === 'uniq' || lower === 'unique') {
      isUnique = true
      continue
    }
    if (
      lower === 'ai' ||
      lower === 'autoincrement' ||
      lower === 'auto_increment' ||
      tok === '__AI__'
    ) {
      isAutoIncrement = true
      continue
    }
    if (lower === 'idx' || lower === 'index' || lower === 'indexed') {
      isIndexed = true
      continue
    }
    hasUnknown = true
    break
  }

  // Unknown tokens fall back cleanly to the full input as column name only
  if (hasUnknown) {
    return {
      name: sanitizeName(trimmed),
      dataType: 'VARCHAR(120)',
      isPrimaryKey: false,
      isUnique: false,
      isNullable: true,
      isAutoIncrement: false,
      isIndexed: false,
    }
  }

  return {
    name: sanitizeName(firstName),
    dataType,
    isPrimaryKey,
    isUnique,
    isNullable: isPrimaryKey ? false : isNullable,
    isAutoIncrement,
    isIndexed,
  }
}
