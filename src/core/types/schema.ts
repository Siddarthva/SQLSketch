export const SCHEMA_VERSION = 2 as const

export type Dialect = 'postgresql' | 'mysql' | 'sqlite'

export type ThemeMode = 'dark' | 'light'

export type Cardinality = '1:1' | '1:N' | 'N:1' | 'M:N'

export type EntityType = 'strong' | 'weak'

export type RelationshipType = 'strong' | 'weak'

export type Participation = 'partial' | 'total'

export type AttributeKind = 'simple' | 'composite' | 'multivalued' | 'derived'

export type ReferentialAction = 'CASCADE' | 'SET NULL' | 'RESTRICT' | 'NO ACTION' | 'SET DEFAULT'

export const SQL_DATA_TYPE_PRESETS = [
  'INT',
  'BIGINT',
  'SMALLINT',
  'DECIMAL(10,2)',
  'NUMERIC(10,2)',
  'FLOAT',
  'DOUBLE',
  'VARCHAR(120)',
  'VARCHAR(255)',
  'CHAR(8)',
  'TEXT',
  'BOOLEAN',
  'DATE',
  'TIME',
  'DATETIME',
  'TIMESTAMPTZ',
  'UUID',
  'JSONB',
  'BLOB',
] as const

export interface Position {
  x: number
  y: number
}

export interface IndexDef {
  id: string
  name: string
  columnIds: string[]
  isUnique: boolean
  method?: 'BTREE' | 'HASH'
}

export interface CandidateKeyDef {
  id: string
  name: string
  columnIds: string[]
}

export interface AttributeDef {
  id: string
  entityId: string
  kind: AttributeKind
  isSingleValued: boolean
  compositeParentId?: string
  /** Legacy alias kept synchronized with compositeParentId */
  parentAttributeId?: string
  name: string
  dataType: string
  isPrimaryKey: boolean
  isPartialKey: boolean
  isCandidateKey: boolean
  isForeignKey: boolean
  isForeignKeyDerived?: boolean
  isUnique: boolean
  isNullable: boolean
  isAutoIncrement: boolean
  isMultiValued: boolean
  isDerived: boolean
  defaultValue?: string
  checkConstraint?: string
  allowedValues?: string[]
  derivedExpression?: string
  comment?: string
  order: number
}

export interface EntityDef {
  id: string
  name: string
  entityType: EntityType
  /** Kept synchronized with entityType === 'weak' */
  isWeak: boolean
  ownerEntityIds?: string[]
  groupId?: string
  description?: string
  comment?: string
  position: Position
  secondaryIndexes: IndexDef[]
  compositeCandidateKeys: CandidateKeyDef[]
  semanticNotes?: string[]
}

export interface RelationshipEndpoint {
  entityId: string
  cardinalitySide: '1' | 'N' | 'M'
  isOptional: boolean
  roleLabel?: string
}

export interface RelationshipDef {
  id: string
  name: string
  relationshipType: RelationshipType
  sourceEntityId: string
  targetEntityId: string
  isRecursive?: boolean
  cardinality: Cardinality
  cardinalityConfirmed?: boolean
  fkColumnName?: string
  sourceParticipation: Participation
  targetParticipation: Participation
  sourceRoleLabel?: string
  targetRoleLabel?: string
  source: RelationshipEndpoint
  target: RelationshipEndpoint
  onDelete: ReferentialAction
  onUpdate: ReferentialAction
  junctionTableName?: string
  attributes: AttributeDef[]
  semanticNotes?: string[]
  position: Position
  comment?: string
}

export interface GroupDef {
  id: string
  name: string
  color: string
  position: Position
  width: number
  height: number
}

export interface NoteDef {
  id: string
  content: string
  position: Position
  width?: number
  height?: number
}

export type SchemaChangeKind =
  | 'entity-add'
  | 'entity-update'
  | 'entity-delete'
  | 'attribute-add'
  | 'attribute-update'
  | 'attribute-delete'
  | 'attribute-move'
  | 'relationship-add'
  | 'relationship-update'
  | 'relationship-delete'
  | 'key-update'
  | 'index-update'

export interface SchemaChangeEvent {
  id: string
  timestamp: string
  kind: SchemaChangeKind
  targetId: string
  summary: string
}

export interface SchemaSnapshot {
  schemaVersion: typeof SCHEMA_VERSION
  id: string
  name: string
  dialect: Dialect
  entities: EntityDef[]
  attributes: AttributeDef[]
  relationships: RelationshipDef[]
  groups: GroupDef[]
  notes: NoteDef[]
  capturedAt: string
}

export interface SchemaGraph {
  schemaVersion: typeof SCHEMA_VERSION
  id: string
  name: string
  dialect: Dialect
  entities: EntityDef[]
  attributes: AttributeDef[]
  relationships: RelationshipDef[]
  groups: GroupDef[]
  notes: NoteDef[]
  baselineSnapshot?: SchemaSnapshot
  changeLog?: SchemaChangeEvent[]
  updatedAt: string
}

export interface WorkspaceState {
  schemaVersion: typeof SCHEMA_VERSION
  activeProjectId: string
  theme: ThemeMode
  showConstraintBadges?: boolean
  snapToGrid?: boolean
  alwaysShowMinimap?: boolean
  projects: SchemaGraph[]
}

export function normalizeCardinality(value: string | undefined): Cardinality {
  if (value === 'N:M' || value === 'M:N') return 'M:N'
  if (value === '1:1' || value === '1:N' || value === 'N:1') return value
  return '1:N'
}

export function normalizeAttribute(
  raw: Partial<AttributeDef> & Pick<AttributeDef, 'id' | 'entityId' | 'name'>,
  fallbackOrder = 0,
): AttributeDef {
  const kind: AttributeKind =
    raw.kind ?? (raw.isMultiValued ? 'multivalued' : raw.isDerived ? 'derived' : 'simple')
  const isPrimaryKey = Boolean(raw.isPrimaryKey)
  const isMultiValued = kind === 'multivalued' || Boolean(raw.isMultiValued)
  const isDerived = kind === 'derived' || Boolean(raw.isDerived)
  const compositeParentId = raw.compositeParentId ?? raw.parentAttributeId

  return {
    id: raw.id,
    entityId: raw.entityId,
    kind,
    isSingleValued: !isMultiValued,
    compositeParentId,
    parentAttributeId: compositeParentId,
    name: raw.name,
    dataType: raw.dataType || 'VARCHAR(120)',
    isPrimaryKey,
    isPartialKey: Boolean(raw.isPartialKey),
    isCandidateKey: Boolean(raw.isCandidateKey),
    isForeignKey: Boolean(raw.isForeignKey),
    isForeignKeyDerived: Boolean(raw.isForeignKeyDerived),
    isUnique: isPrimaryKey || Boolean(raw.isCandidateKey) || Boolean(raw.isUnique),
    isNullable: isPrimaryKey ? false : (raw.isNullable ?? true),
    isAutoIncrement: Boolean(raw.isAutoIncrement),
    isMultiValued,
    isDerived,
    defaultValue: raw.defaultValue,
    checkConstraint: raw.checkConstraint,
    allowedValues: raw.allowedValues ? [...raw.allowedValues] : undefined,
    derivedExpression: raw.derivedExpression,
    comment: raw.comment,
    order: raw.order ?? fallbackOrder,
  }
}

export function normalizeEntity(
  raw: Partial<EntityDef> & Pick<EntityDef, 'id' | 'name' | 'position'>,
): EntityDef {
  const entityType: EntityType = raw.entityType ?? (raw.isWeak ? 'weak' : 'strong')
  return {
    id: raw.id,
    name: raw.name,
    entityType,
    isWeak: entityType === 'weak',
    ownerEntityIds: raw.ownerEntityIds ? [...raw.ownerEntityIds] : undefined,
    groupId: raw.groupId,
    description: raw.description ?? raw.comment,
    comment: raw.comment ?? raw.description,
    position: { ...raw.position },
    secondaryIndexes: (raw.secondaryIndexes ?? []).map((idx) => ({
      ...idx,
      columnIds: [...idx.columnIds],
    })),
    compositeCandidateKeys: (raw.compositeCandidateKeys ?? []).map((ck) => ({
      ...ck,
      columnIds: [...ck.columnIds],
    })),
    semanticNotes: raw.semanticNotes ? [...raw.semanticNotes] : [],
  }
}

export function normalizeRelationship(
  raw: Partial<RelationshipDef> & Pick<RelationshipDef, 'id' | 'name' | 'position'>,
): RelationshipDef {
  const cardinality = normalizeCardinality(raw.cardinality)
  const sourceEntityId = raw.sourceEntityId ?? raw.source?.entityId ?? ''
  const targetEntityId = raw.targetEntityId ?? raw.target?.entityId ?? ''
  const sourceParticipation: Participation =
    raw.sourceParticipation ?? (raw.source?.isOptional === false ? 'total' : 'partial')
  const targetParticipation: Participation =
    raw.targetParticipation ?? (raw.target?.isOptional === false ? 'total' : 'partial')

  const defaultSourceSide: '1' | 'N' | 'M' =
    cardinality === '1:1' || cardinality === '1:N' ? '1' : 'N'
  const defaultTargetSide: '1' | 'N' | 'M' =
    cardinality === '1:1' || cardinality === 'N:1' ? '1' : cardinality === 'M:N' ? 'M' : 'N'

  const relationshipType: RelationshipType = raw.relationshipType ?? 'strong'
  const isRecursive =
    raw.isRecursive ?? (Boolean(sourceEntityId) && sourceEntityId === targetEntityId)

  const normalizedAttrs: AttributeDef[] = (raw.attributes ?? []).map((attr, idx) =>
    normalizeAttribute(
      {
        ...attr,
        entityId: attr.entityId || raw.id,
      },
      idx,
    ),
  )

  return {
    id: raw.id,
    name: raw.name,
    relationshipType,
    sourceEntityId,
    targetEntityId,
    isRecursive,
    cardinality,
    cardinalityConfirmed: raw.cardinalityConfirmed ?? true,
    fkColumnName: raw.fkColumnName,
    sourceParticipation,
    targetParticipation,
    sourceRoleLabel: raw.sourceRoleLabel ?? raw.source?.roleLabel,
    targetRoleLabel: raw.targetRoleLabel ?? raw.target?.roleLabel,
    source: {
      entityId: sourceEntityId,
      cardinalitySide: raw.source?.cardinalitySide ?? defaultSourceSide,
      isOptional: sourceParticipation === 'partial',
      roleLabel: raw.sourceRoleLabel ?? raw.source?.roleLabel,
    },
    target: {
      entityId: targetEntityId,
      cardinalitySide: raw.target?.cardinalitySide ?? defaultTargetSide,
      isOptional: targetParticipation === 'partial',
      roleLabel: raw.targetRoleLabel ?? raw.target?.roleLabel,
    },
    onDelete: raw.onDelete ?? 'RESTRICT',
    onUpdate: raw.onUpdate ?? 'CASCADE',
    junctionTableName: raw.junctionTableName,
    attributes: normalizedAttrs,
    semanticNotes: raw.semanticNotes ? [...raw.semanticNotes] : [],
    position: { ...raw.position },
    comment: raw.comment,
  }
}

export function createSnapshotFromGraph(graph: SchemaGraph): SchemaSnapshot {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: graph.id,
    name: graph.name,
    dialect: graph.dialect,
    entities: graph.entities.map((e) => normalizeEntity(e)),
    attributes: graph.attributes.map((a, idx) => normalizeAttribute(a, idx)),
    relationships: graph.relationships.map((r) => normalizeRelationship(r)),
    groups: graph.groups.map((g) => ({ ...g, position: { ...g.position } })),
    notes: graph.notes.map((n) => ({ ...n, position: { ...n.position } })),
    capturedAt: new Date().toISOString(),
  }
}

export function normalizeSchemaGraph(raw: SchemaGraph): SchemaGraph {
  const entities = (raw.entities ?? []).map((e) => normalizeEntity(e))
  const entityIds = new Set(entities.map((e) => e.id))
  // Prune orphaned attributes and dangling relationships whose endpoints do not exist
  const attributes = (raw.attributes ?? [])
    .filter((a) => entityIds.has(a.entityId))
    .map((a, idx) => normalizeAttribute(a, idx))
  const relationships = (raw.relationships ?? [])
    .map((r) => normalizeRelationship(r))
    .filter((r) => entityIds.has(r.sourceEntityId) && entityIds.has(r.targetEntityId))

  const normalized: SchemaGraph = {
    schemaVersion: SCHEMA_VERSION,
    id: raw.id,
    name: raw.name,
    dialect: raw.dialect ?? 'postgresql',
    entities,
    attributes,
    relationships,
    groups: (raw.groups ?? []).map((g) => ({ ...g, position: { ...g.position } })),
    notes: (raw.notes ?? []).map((n) => ({ ...n, position: { ...n.position } })),
    baselineSnapshot: raw.baselineSnapshot,
    changeLog: raw.changeLog ? [...raw.changeLog] : [],
    updatedAt: raw.updatedAt || new Date().toISOString(),
  }
  if (!normalized.baselineSnapshot) {
    normalized.baselineSnapshot = createSnapshotFromGraph(normalized)
  }
  return normalized
}

export function getEntityAttributes(graph: SchemaGraph, entityId: string): AttributeDef[] {
  return graph.attributes.filter((a) => a.entityId === entityId).sort((a, b) => a.order - b.order)
}
