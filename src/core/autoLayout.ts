import { estimateEntityBox, getGroupRect, reconcileGroupBoundsAndSnap } from '@/core/groupGeometry'
import type { Position, SchemaGraph } from '@/core/types/schema'

export type LayoutDirection = 'TB' | 'LR'

export interface LayoutResult {
  entityPositions: Record<string, Position>
  relationshipPositions: Record<string, Position>
  attributePositions: Record<string, Position>
  groupUpdates: Record<string, { position: Position; width: number; height: number }>
}

export async function computeAutoLayout(
  graph: SchemaGraph,
  direction: LayoutDirection = 'LR',
): Promise<LayoutResult> {
  const dagre = await import('@dagrejs/dagre')
  const g = new dagre.Graph({ multigraph: true })
  const rankdir = direction === 'TB' ? 'TB' : 'LR'

  g.setGraph({
    rankdir,
    nodesep: 112,
    ranksep: 168,
    marginx: 80,
    marginy: 96,
  })
  g.setDefaultEdgeLabel(() => ({}))

  const attrsByEntity = new Map<string, number>()
  for (const attr of graph.attributes) {
    attrsByEntity.set(attr.entityId, (attrsByEntity.get(attr.entityId) ?? 0) + 1)
  }

  for (const ent of graph.entities) {
    const colCount = attrsByEntity.get(ent.id) ?? 0
    const width = 264
    const height = 84 + Math.max(colCount, 1) * 28
    g.setNode(ent.id, { width, height })
  }

  for (const rel of graph.relationships) {
    if (rel.sourceEntityId !== rel.targetEntityId) {
      g.setEdge(rel.sourceEntityId, rel.targetEntityId, {}, rel.id)
    }
  }

  dagre.layout(g)

  const entityPositions: Record<string, Position> = {}
  const relationshipPositions: Record<string, Position> = {}
  const attributePositions: Record<string, Position> = {}
  const groupUpdates: Record<string, { position: Position; width: number; height: number }> = {}

  for (const ent of graph.entities) {
    const node = g.node(ent.id)
    if (node) {
      entityPositions[ent.id] = {
        x: Math.round(node.x - node.width / 2),
        y: Math.round(node.y - node.height / 2),
      }
    }
  }

  for (const rel of graph.relationships) {
    const src = entityPositions[rel.sourceEntityId]
    const tgt = entityPositions[rel.targetEntityId]
    if (src && tgt) {
      relationshipPositions[rel.id] = {
        x: Math.round((src.x + tgt.x) / 2),
        y: Math.round((src.y + tgt.y) / 2),
      }
    }
  }

  // Recompute group bounds so contained cards stay padded below group headers
  for (const grp of graph.groups) {
    const members = graph.entities.filter((e) => e.groupId === grp.id)
    if (members.length === 0) continue
    const rects = members.map((m) => {
      const pos = entityPositions[m.id] ?? m.position
      return estimateEntityBox({ ...m, position: pos }, attrsByEntity.get(m.id) ?? 0)
    })
    const base = getGroupRect(grp)
    const minX = Math.min(...rects.map((r) => r.x)) - 36
    const minY = Math.min(...rects.map((r) => r.y)) - 56
    const maxX = Math.max(...rects.map((r) => r.x + r.width)) + 36
    const maxY = Math.max(...rects.map((r) => r.y + r.height)) + 36
    groupUpdates[grp.id] = {
      position: { x: Math.round(minX), y: Math.round(minY) },
      width: Math.round(Math.max(base.width, maxX - minX)),
      height: Math.round(Math.max(base.height, maxY - minY)),
    }
  }

  // Avoid unused import warnings if only reconcileGroupBoundsAndSnap needed externally
  void reconcileGroupBoundsAndSnap

  return { entityPositions, relationshipPositions, attributePositions, groupUpdates }
}
