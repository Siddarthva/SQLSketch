export function toSnakeSlug(raw: string): string {
  return (
    raw
      .trim()
      .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .toLowerCase() || 'item'
  )
}

const PRESERVED_TRAILING_S = new Set([
  'status',
  'address',
  'alias',
  'bus',
  'campus',
  'class',
  'focus',
  'gas',
  'glass',
  'news',
  'pass',
  'plus',
  'process',
  'progress',
  'series',
  'species',
  'success',
])

export function singularizeWord(word: string): string {
  const lower = word.toLowerCase()
  if (!lower || lower.length <= 2) return lower
  if (PRESERVED_TRAILING_S.has(lower)) return lower
  if (lower.endsWith('ss') || lower.endsWith('us') || lower.endsWith('is')) {
    return lower
  }
  if (lower.endsWith('ies') && lower.length > 4) {
    return `${lower.slice(0, -3)}y`
  }
  if (
    (lower.endsWith('ches') ||
      lower.endsWith('shes') ||
      lower.endsWith('xes') ||
      lower.endsWith('zes')) &&
    lower.length > 4
  ) {
    return lower.slice(0, -2)
  }
  if (lower.endsWith('s')) {
    return lower.slice(0, -1)
  }
  return lower
}

export function singularizeSlug(raw: string): string {
  const slug = toSnakeSlug(raw)
  const parts = slug.split('_').filter(Boolean)
  if (parts.length === 0) return 'item'
  const lastIdx = parts.length - 1
  parts[lastIdx] = singularizeWord(parts[lastIdx])
  return parts.join('_')
}

export function buildSingularFkName(parentTableName: string, pkColumnName = 'id'): string {
  const singularParent = singularizeSlug(parentTableName)
  const pkSlug = toSnakeSlug(pkColumnName || 'id')
  const rawParentSlug = toSnakeSlug(parentTableName)
  if (
    pkSlug === singularParent ||
    pkSlug.startsWith(`${singularParent}_`) ||
    pkSlug === rawParentSlug ||
    pkSlug.startsWith(`${rawParentSlug}_`)
  ) {
    return pkSlug
  }
  return `${singularParent}_${pkSlug}`
}
