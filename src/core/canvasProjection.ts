import type { Edge, Node } from '@xyflow/vue'
import { type ConstraintDiagnostic, validateSchemaConstraints } from '@/core/constraintEngine'
import { buildSingularFkName, singularizeSlug, toSnakeSlug } from '@/core/naming'
import type {
  AttributeDef,
  Cardinality,
  EntityDef,
  GroupDef,
  NoteDef,
  Position,
  RelationshipDef,
  SchemaGraph,
} from '@/core/types/schema'

export type CrowFootMarker = 'one-mandatory' | 'one-optional' | 'many-mandatory' | 'many-optional'

export interface ProjectionOptions {
  selectedNodeIds?: ReadonlySet<string>
  selectedEdgeIds?: ReadonlySet<string>
  focusEntityId?: string | null
  showConstraintBadges?: boolean
  highlightedEntityId?: string | null
  highlightedColumnId?: string | null
  highlightedRelationshipId?: string | null
  diagnostics?: ConstraintDiagnostic[]
}

export interface ProjectedAttributeRow {
  id: string
  name: string
  dataType: string
  isPrimaryKey: boolean
  isPartialKey: boolean
  isForeignKey: boolean
  isVirtualFk: boolean
  fkRelationshipId?: string
  fkTargetLabel?: string
  isCandidateKey: boolean
  isUnique: boolean
  isIndexed: boolean
  isNullable: boolean
  isAutoIncrement: boolean
  kind: AttributeDef['kind']
  defaultValue?: string
  checkConstraint?: string
  comment?: string
}

export type EntityNodeData = {
  kind: 'entity'
  entity: EntityDef
  attributes: AttributeDef[]
  rows: ProjectedAttributeRow[]
  isDimmed: boolean
  isFocused: boolean
  isHighlighted: boolean
  highlightedColumnId?: string | null
  isDerivedTablePreview?: boolean
  derivedSourceLabel?: string
  errorCount: number
  warningCount: number
  diagnostics: ConstraintDiagnostic[]
}

export type GroupNodeData = {
  kind: 'group'
  group: GroupDef
  isDimmed: boolean
}

export type NoteNodeData = {
  kind: 'note'
  note: NoteDef
  isDimmed: boolean
}

export type CardinalityEdgeData = {
  kind: 'cardinality'
  relationship: RelationshipDef
  sourceEntityName: string
  targetEntityName: string
  cardinalityLabel: string
  roleLabel?: string
  accentColor: string
  sourceCrowFoot: CrowFootMarker
  targetCrowFoot: CrowFootMarker
  isTotalParticipation: boolean
  isWeakRelationship: boolean
  isHighlighted: boolean
  isDimmed: boolean
  labelOffset: Position
  errorCount: number
  warningCount: number
  diagnostics: ConstraintDiagnostic[]
}

export function getCardinalityAccent(cardinality: Cardinality, isWeak = false): string {
  if (isWeak) return 'var(--accent-weak)'
  if (cardinality === '1:1') return 'var(--accent-1-1)'
  if (cardinality === 'M:N') return 'var(--accent-n-m)'
  return 'var(--accent-1-n)'
}

export function getCrowFootMarker(side: '1' | 'N' | 'M', isOptional: boolean): CrowFootMarker {
  if (side === '1') {
    return isOptional ? 'one-optional' : 'one-mandatory'
  }
  return isOptional ? 'many-optional' : 'many-mandatory'
}

export function crowFootGlyph(marker: CrowFootMarker): string {
  switch (marker) {
    case 'one-mandatory':
      return '||'
    case 'one-optional':
      return 'o|'
    case 'many-mandatory':
      return '|<'
    case 'many-optional':
      return 'o<'
  }
}

function getAdjacentEntityIds(graph: SchemaGraph, entityId: string): Set<string> {
  const adjacent = new Set<string>([entityId])
  for (const rel of graph.relationships) {
    if (rel.sourceEntityId === entityId) adjacent.add(rel.targetEntityId)
    if (rel.targetEntityId === entityId) adjacent.add(rel.sourceEntityId)
  }
  return adjacent
}

function computeDerivedFkColumnName(
  parentEnt: EntityDef,
  parentPk: AttributeDef | undefined,
  rel: RelationshipDef,
  childSide: 'source' | 'target',
): string {
  if (rel.fkColumnName?.trim()) {
    return rel.fkColumnName.trim()
  }
  const pkName = parentPk?.name ? toSnakeSlug(parentPk.name) : 'id'
  const baseCol = buildSingularFkName(parentEnt.name, pkName)
  if (rel.isRecursive || rel.sourceEntityId === rel.targetEntityId) {
    const role = childSide === 'source' ? rel.targetRoleLabel : rel.sourceRoleLabel
    const prefix = role?.trim() ? toSnakeSlug(role) : 'parent'
    return `${prefix}_${baseCol}`
  }
  return baseCol
}

interface BoxRect {
  x: number
  y: number
  w: number
  h: number
}

function boxContainsPoint(box: BoxRect, x: number, y: number, pad = 26): boolean {
  return (
    x >= box.x - pad && x <= box.x + box.w + pad && y >= box.y - pad && y <= box.y + box.h + pad
  )
}

function computeCollisionFreeLabelOffset(
  srcBox: BoxRect,
  tgtBox: BoxRect,
  allBoxes: BoxRect[],
  usedPillCenters: Position[],
  edgeIndexAmongPair: number,
): Position {
  const x1 = srcBox.x + srcBox.w / 2
  const y1 = srcBox.y + srcBox.h / 2
  const x2 = tgtBox.x + tgtBox.w / 2
  const y2 = tgtBox.y + tgtBox.h / 2
  const mx = (x1 + x2) / 2
  const my = (y1 + y2) / 2

  if (srcBox === tgtBox || (Math.abs(x2 - x1) < 8 && Math.abs(y2 - y1) < 8)) {
    return { x: Math.round(srcBox.w / 2 + 54), y: -56 }
  }

  const dx = x2 - x1
  const dy = y2 - y1
  const len = Math.hypot(dx, dy) || 1
  const nx = -dy / len
  const ny = dx / len

  const candidates: Position[] = [
    { x: 0, y: edgeIndexAmongPair * 28 },
    {
      x: Math.round(nx * (34 + edgeIndexAmongPair * 26)),
      y: Math.round(ny * (34 + edgeIndexAmongPair * 26)),
    },
    {
      x: Math.round(-nx * (34 + edgeIndexAmongPair * 26)),
      y: Math.round(-ny * (34 + edgeIndexAmongPair * 26)),
    },
    { x: Math.round(nx * 68), y: Math.round(ny * 68) },
    { x: Math.round(-nx * 68), y: Math.round(-ny * 68) },
    { x: 0, y: -48 },
    { x: 0, y: 48 },
  ]

  for (const cand of candidates) {
    const px = mx + cand.x
    const py = my + cand.y
    const hitsBox = allBoxes.some((b) => boxContainsPoint(b, px, py, 24))
    const hitsPill = usedPillCenters.some((p) => Math.hypot(p.x - px, p.y - py) < 34)
    if (!hitsBox && !hitsPill) {
      usedPillCenters.push({ x: px, y: py })
      return cand
    }
  }

  const fallback = candidates[1] ?? { x: 0, y: -32 }
  usedPillCenters.push({ x: mx + fallback.x, y: my + fallback.y })
  return fallback
}

export function projectSchemaToFlow(
  graph: SchemaGraph,
  options: ProjectionOptions = {},
): { nodes: Node[]; edges: Edge[] } {
  const selectedNodes = options.selectedNodeIds ?? new Set<string>()
  const selectedEdges = options.selectedEdgeIds ?? new Set<string>()
  const adjacentSet = options.focusEntityId
    ? getAdjacentEntityIds(graph, options.focusEntityId)
    : null

  const diagnostics = options.diagnostics ?? validateSchemaConstraints(graph).diagnostics
  const diagnosticsByEntity = new Map<string, ConstraintDiagnostic[]>()
  const diagnosticsByRel = new Map<string, ConstraintDiagnostic[]>()

  for (const d of diagnostics) {
    if (d.entityId) {
      const list = diagnosticsByEntity.get(d.entityId) ?? []
      list.push(d)
      diagnosticsByEntity.set(d.entityId, list)
    }
    if (d.relationshipId) {
      const list = diagnosticsByRel.get(d.relationshipId) ?? []
      list.push(d)
      diagnosticsByRel.set(d.relationshipId, list)
    }
  }

  const nodes: Node[] = []
  const edges: Edge[] = []

  const entityMap = new Map(graph.entities.map((e) => [e.id, e]))
  const attrsByEntity = new Map<string, AttributeDef[]>()
  for (const attr of graph.attributes) {
    const list = attrsByEntity.get(attr.entityId) ?? []
    list.push(attr)
    attrsByEntity.set(attr.entityId, list)
  }

  // Build virtual FK rows derived directly from 1:1 / 1:N / N:1 relationships
  const virtualFksByEntity = new Map<string, ProjectedAttributeRow[]>()
  for (const rel of graph.relationships) {
    if (rel.cardinality === 'M:N') continue
    const src = entityMap.get(rel.sourceEntityId)
    const tgt = entityMap.get(rel.targetEntityId)
    if (!src || !tgt) continue

    const childSide: 'source' | 'target' = rel.cardinality === 'N:1' ? 'source' : 'target'
    const parentEnt = childSide === 'source' ? tgt : src
    const childEnt = childSide === 'source' ? src : tgt
    const childParticipation =
      childSide === 'source' ? rel.sourceParticipation : rel.targetParticipation

    const parentAttrs = attrsByEntity.get(parentEnt.id) ?? []
    const parentPks = parentAttrs.filter((a) => a.isPrimaryKey || a.isPartialKey)
    const primaryPk = parentPks[0]

    const fkName = computeDerivedFkColumnName(parentEnt, primaryPk, rel, childSide)
    const childExisting = attrsByEntity.get(childEnt.id) ?? []
    const alreadyExplicit = childExisting.find((a) => a.name.toLowerCase() === fkName.toLowerCase())
    if (alreadyExplicit) continue

    const existingVirtual = virtualFksByEntity.get(childEnt.id) ?? []
    if (existingVirtual.some((v) => v.name.toLowerCase() === fkName.toLowerCase())) continue

    const isIdentifying = rel.relationshipType === 'weak' && childEnt.isWeak
    const isNullable = isIdentifying ? false : childParticipation !== 'total'
    const dataType = (primaryPk?.dataType ?? 'BIGINT')
      .replace(/^SERIAL$/i, 'INT')
      .replace(/^BIGSERIAL$/i, 'BIGINT')

    existingVirtual.push({
      id: `vfk_${rel.id}_${fkName}`,
      name: fkName,
      dataType,
      isPrimaryKey: isIdentifying,
      isPartialKey: false,
      isForeignKey: true,
      isVirtualFk: true,
      fkRelationshipId: rel.id,
      fkTargetLabel: `${parentEnt.name}.${primaryPk?.name ?? 'id'}`,
      isCandidateKey: false,
      isUnique: rel.cardinality === '1:1',
      isIndexed: true,
      isNullable,
      isAutoIncrement: false,
      kind: 'simple',
    })
    virtualFksByEntity.set(childEnt.id, existingVirtual)
  }

  // 1. Groups (render behind tables)
  for (const grp of graph.groups) {
    nodes.push({
      id: grp.id,
      type: 'group-swimlane',
      position: { ...grp.position },
      selected: selectedNodes.has(grp.id),
      draggable: true,
      selectable: true,
      style: {
        width: `${grp.width}px`,
        height: `${grp.height}px`,
        zIndex: selectedNodes.has(grp.id) ? 5 : -10,
      },
      data: {
        kind: 'group',
        group: grp,
        isDimmed: Boolean(adjacentSet),
      } satisfies GroupNodeData,
    })
  }

  // 2. Notes
  for (const note of graph.notes) {
    nodes.push({
      id: note.id,
      type: 'sticky-note',
      position: { ...note.position },
      selected: selectedNodes.has(note.id),
      style: {
        width: `${note.width ?? 232}px`,
        minHeight: `${note.height ?? 108}px`,
        zIndex: 5,
      },
      data: {
        kind: 'note',
        note,
        isDimmed: Boolean(adjacentSet),
      } satisfies NoteNodeData,
    })
  }

  const entityBoxes = new Map<string, BoxRect>()

  // 3. Entity Table Cards
  for (const ent of graph.entities) {
    const entAttrs = (attrsByEntity.get(ent.id) ?? []).slice().sort((a, b) => a.order - b.order)
    const indexedIds = new Set((ent.secondaryIndexes ?? []).flatMap((idx) => idx.columnIds))
    const ckColIds = new Set((ent.compositeCandidateKeys ?? []).flatMap((ck) => ck.columnIds))

    const rows: ProjectedAttributeRow[] = entAttrs.map((a) => ({
      id: a.id,
      name: a.name,
      dataType: a.dataType,
      isPrimaryKey: a.isPrimaryKey,
      isPartialKey: a.isPartialKey,
      isForeignKey: a.isForeignKey,
      isVirtualFk: false,
      isCandidateKey: a.isCandidateKey || ckColIds.has(a.id),
      isUnique: a.isUnique,
      isIndexed: indexedIds.has(a.id),
      isNullable: a.isNullable,
      isAutoIncrement: a.isAutoIncrement,
      kind: a.kind,
      defaultValue: a.defaultValue,
      checkConstraint: a.checkConstraint,
      comment: a.comment,
    }))

    const virtualFks = virtualFksByEntity.get(ent.id) ?? []
    for (const vfk of virtualFks) {
      rows.push(vfk)
    }

    const entDiags = diagnosticsByEntity.get(ent.id) ?? []
    const errorCount = entDiags.filter((d) => d.severity === 'error').length
    const warningCount = entDiags.filter((d) => d.severity === 'warning').length

    const isDimmed = Boolean(adjacentSet && !adjacentSet.has(ent.id))
    const box: BoxRect = {
      x: ent.position.x,
      y: ent.position.y,
      w: 264,
      h: 74 + Math.max(rows.length, 1) * 28,
    }
    entityBoxes.set(ent.id, box)

    nodes.push({
      id: ent.id,
      type: 'entity',
      position: { ...ent.position },
      selected: selectedNodes.has(ent.id),
      style: { zIndex: 10 },
      data: {
        kind: 'entity',
        entity: ent,
        attributes: entAttrs,
        rows,
        isDimmed,
        isFocused: options.focusEntityId === ent.id,
        isHighlighted: options.highlightedEntityId === ent.id,
        highlightedColumnId: options.highlightedColumnId ?? null,
        errorCount,
        warningCount,
        diagnostics: entDiags,
      } satisfies EntityNodeData,
    })
  }

  // 4. Derived M:N Junction Table Preview Cards
  for (const rel of graph.relationships) {
    if (rel.cardinality !== 'M:N') continue
    const src = entityMap.get(rel.sourceEntityId)
    const tgt = entityMap.get(rel.targetEntityId)
    if (!src || !tgt) continue

    const junctionName =
      rel.junctionTableName?.trim() || `${singularizeSlug(src.name)}_${singularizeSlug(tgt.name)}`
    const srcPk = (attrsByEntity.get(src.id) ?? []).find((a) => a.isPrimaryKey)
    const tgtPk = (attrsByEntity.get(tgt.id) ?? []).find((a) => a.isPrimaryKey)

    const synthId = `derived_junction_${rel.id}`
    const synthAttrs: AttributeDef[] = [
      {
        id: `${synthId}_src_fk`,
        entityId: synthId,
        kind: 'simple',
        isSingleValued: true,
        name: buildSingularFkName(src.name, srcPk?.name ?? 'id'),
        dataType: (srcPk?.dataType ?? 'BIGINT')
          .replace(/^BIGSERIAL$/i, 'BIGINT')
          .replace(/^SERIAL$/i, 'INT'),
        isPrimaryKey: true,
        isPartialKey: false,
        isCandidateKey: false,
        isForeignKey: true,
        isForeignKeyDerived: true,
        isUnique: false,
        isNullable: false,
        isAutoIncrement: false,
        isMultiValued: false,
        isDerived: false,
        order: 0,
      },
      {
        id: `${synthId}_tgt_fk`,
        entityId: synthId,
        kind: 'simple',
        isSingleValued: true,
        name:
          src.id === tgt.id
            ? `related_${buildSingularFkName(tgt.name, tgtPk?.name ?? 'id')}`
            : buildSingularFkName(tgt.name, tgtPk?.name ?? 'id'),
        dataType: (tgtPk?.dataType ?? 'BIGINT')
          .replace(/^BIGSERIAL$/i, 'BIGINT')
          .replace(/^SERIAL$/i, 'INT'),
        isPrimaryKey: true,
        isPartialKey: false,
        isCandidateKey: false,
        isForeignKey: true,
        isForeignKeyDerived: true,
        isUnique: false,
        isNullable: false,
        isAutoIncrement: false,
        isMultiValued: false,
        isDerived: false,
        order: 1,
      },
      ...rel.attributes.map((ra, idx) => ({
        ...ra,
        entityId: synthId,
        order: 2 + idx,
      })),
    ]

    const rows: ProjectedAttributeRow[] = synthAttrs.map((a) => ({
      id: a.id,
      name: a.name,
      dataType: a.dataType,
      isPrimaryKey: a.isPrimaryKey,
      isPartialKey: false,
      isForeignKey: a.isForeignKey,
      isVirtualFk: a.isForeignKey,
      isCandidateKey: false,
      isUnique: a.isUnique,
      isIndexed: false,
      isNullable: a.isNullable,
      isAutoIncrement: false,
      kind: a.kind,
    }))

    const sameRow = Math.abs(src.position.y - tgt.position.y) < 120
    const jPos: Position = {
      x: Math.round((src.position.x + tgt.position.x) / 2),
      y: sameRow
        ? Math.round(Math.max(src.position.y, tgt.position.y) + 275)
        : Math.round((src.position.y + tgt.position.y) / 2 + 165),
    }

    const synthEntity: EntityDef = {
      id: synthId,
      name: junctionName,
      entityType: 'strong',
      isWeak: false,
      position: jPos,
      secondaryIndexes: [],
      compositeCandidateKeys: [],
    }

    const box: BoxRect = {
      x: jPos.x,
      y: jPos.y,
      w: 256,
      h: 74 + Math.max(rows.length, 1) * 26,
    }
    entityBoxes.set(synthId, box)

    const isDimmed = Boolean(adjacentSet && !adjacentSet.has(src.id) && !adjacentSet.has(tgt.id))

    nodes.push({
      id: synthId,
      type: 'entity',
      position: jPos,
      selectable: true,
      draggable: false,
      style: { zIndex: 8 },
      data: {
        kind: 'entity',
        entity: synthEntity,
        attributes: synthAttrs,
        rows,
        isDimmed,
        isFocused: false,
        isHighlighted:
          options.highlightedRelationshipId === rel.id || options.highlightedEntityId === synthId,
        isDerivedTablePreview: true,
        derivedSourceLabel: `AUTO JUNCTION (${rel.name})`,
        errorCount: 0,
        warningCount: 0,
        diagnostics: [],
      } satisfies EntityNodeData,
    })
  }

  // 5. Relationship Connectors with collision-free pill offsets
  const allBoxes = Array.from(entityBoxes.values())
  const usedPillCenters: Position[] = []
  const pairCounts = new Map<string, number>()

  for (const rel of graph.relationships) {
    const srcEnt = entityMap.get(rel.sourceEntityId)
    const tgtEnt = entityMap.get(rel.targetEntityId)
    const srcBox = entityBoxes.get(rel.sourceEntityId)
    const tgtBox = entityBoxes.get(rel.targetEntityId)
    if (!srcEnt || !tgtEnt || !srcBox || !tgtBox) continue

    const isDimmed = Boolean(
      adjacentSet && !adjacentSet.has(rel.sourceEntityId) && !adjacentSet.has(rel.targetEntityId),
    )
    const isWeak = rel.relationshipType === 'weak'
    const accentColor = getCardinalityAccent(rel.cardinality, isWeak)
    const srcCard = rel.cardinality === 'N:1' || rel.cardinality === 'M:N' ? 'N' : '1'
    const tgtCard = rel.cardinality === '1:N' || rel.cardinality === 'M:N' ? 'N' : '1'

    const pairKey = [rel.sourceEntityId, rel.targetEntityId].sort().join('::')
    const pairIdx = pairCounts.get(pairKey) ?? 0
    pairCounts.set(pairKey, pairIdx + 1)

    const labelOffset = computeCollisionFreeLabelOffset(
      srcBox,
      tgtBox,
      allBoxes,
      usedPillCenters,
      pairIdx,
    )

    const relDiags = diagnosticsByRel.get(rel.id) ?? []
    const errorCount = relDiags.filter((d) => d.severity === 'error').length
    const warningCount = relDiags.filter((d) => d.severity === 'warning').length

    const roleHint =
      rel.sourceRoleLabel || rel.targetRoleLabel
        ? [rel.sourceRoleLabel, rel.targetRoleLabel].filter(Boolean).join(' / ')
        : undefined

    edges.push({
      id: rel.id,
      type: 'cardinality',
      source: rel.sourceEntityId,
      target: rel.targetEntityId,
      sourceHandle: 'right',
      targetHandle: rel.sourceEntityId === rel.targetEntityId ? 'bottom' : 'left',
      selected: selectedEdges.has(rel.id),
      data: {
        kind: 'cardinality',
        relationship: rel,
        sourceEntityName: srcEnt.name,
        targetEntityName: tgtEnt.name,
        cardinalityLabel: `${rel.cardinality} · ${rel.name}`,
        roleLabel: roleHint,
        accentColor,
        sourceCrowFoot: getCrowFootMarker(srcCard, rel.sourceParticipation === 'partial'),
        targetCrowFoot: getCrowFootMarker(tgtCard, rel.targetParticipation === 'partial'),
        isTotalParticipation:
          rel.sourceParticipation === 'total' || rel.targetParticipation === 'total',
        isWeakRelationship: isWeak,
        isHighlighted: options.highlightedRelationshipId === rel.id,
        isDimmed,
        labelOffset,
        errorCount,
        warningCount,
        diagnostics: relDiags,
      } satisfies CardinalityEdgeData,
    })
  }

  return { nodes, edges }
}
