import type { AttributeDef, EntityDef, RelationshipDef, SchemaGraph } from '@/core/types/schema'

export interface SchemaClipboardPayload {
  entities: EntityDef[]
  attributes: AttributeDef[]
  relationships: RelationshipDef[]
}

export interface PasteResult {
  entities: EntityDef[]
  attributes: AttributeDef[]
  relationships: RelationshipDef[]
  newEntityIds: string[]
}

function makeUniqueName(base: string, existing: Set<string>): string {
  const clean = base.replace(/_copy(?:_\d+)?$/i, '')
  let candidate = `${clean}_copy`
  let idx = 2
  while (existing.has(candidate.toLowerCase())) {
    candidate = `${clean}_copy_${idx}`
    idx += 1
  }
  existing.add(candidate.toLowerCase())
  return candidate
}

export function copySelectedSubgraph(
  graph: SchemaGraph,
  selectedEntityIds: string[],
): SchemaClipboardPayload | null {
  const idSet = new Set(selectedEntityIds)
  if (idSet.size === 0) return null

  const entities = graph.entities
    .filter((e) => idSet.has(e.id))
    .map((e) => JSON.parse(JSON.stringify(e)) as EntityDef)
  const attributes = graph.attributes
    .filter((a) => idSet.has(a.entityId))
    .map((a) => JSON.parse(JSON.stringify(a)) as AttributeDef)
  const relationships = graph.relationships
    .filter((r) => idSet.has(r.sourceEntityId) && idSet.has(r.targetEntityId))
    .map((r) => JSON.parse(JSON.stringify(r)) as RelationshipDef)

  return { entities, attributes, relationships }
}

export function pasteSubgraph(
  payload: SchemaClipboardPayload,
  existingGraph: SchemaGraph,
  offset = 40,
  idFactory: (prefix: string) => string = (prefix) =>
    `${prefix}_${crypto.randomUUID().slice(0, 8)}`,
): PasteResult {
  const existingNames = new Set(existingGraph.entities.map((e) => e.name.toLowerCase()))
  const entityIdMap = new Map<string, string>()
  const attrIdMap = new Map<string, string>()

  const entities: EntityDef[] = payload.entities.map((src) => {
    const newId = idFactory('ent')
    entityIdMap.set(src.id, newId)
    return {
      ...JSON.parse(JSON.stringify(src)),
      id: newId,
      name: makeUniqueName(src.name, existingNames),
      position: {
        x: Math.round(src.position.x + offset),
        y: Math.round(src.position.y + offset),
      },
    }
  })

  // First pass: map all attribute IDs
  for (const attr of payload.attributes) {
    attrIdMap.set(attr.id, idFactory('attr'))
  }

  const attributes: AttributeDef[] = payload.attributes
    .filter((a) => entityIdMap.has(a.entityId))
    .map((src) => {
      const mappedId = attrIdMap.get(src.id) ?? idFactory('attr')
      const parentId = src.compositeParentId ?? src.parentAttributeId
      const mappedParentId = parentId ? attrIdMap.get(parentId) : undefined
      return {
        ...JSON.parse(JSON.stringify(src)),
        id: mappedId,
        entityId: entityIdMap.get(src.entityId) ?? src.entityId,
        compositeParentId: mappedParentId,
        parentAttributeId: mappedParentId,
      }
    })

  // Remap secondaryIndexes / compositeCandidateKeys column IDs on cloned entities
  for (const ent of entities) {
    ent.secondaryIndexes = ent.secondaryIndexes.map((idx) => ({
      ...idx,
      id: idFactory('idx'),
      columnIds: idx.columnIds.map((cid) => attrIdMap.get(cid) ?? cid),
    }))
    ent.compositeCandidateKeys = ent.compositeCandidateKeys.map((ck) => ({
      ...ck,
      id: idFactory('ck'),
      columnIds: ck.columnIds.map((cid) => attrIdMap.get(cid) ?? cid),
    }))
  }

  const relationships: RelationshipDef[] = payload.relationships
    .filter((r) => entityIdMap.has(r.sourceEntityId) && entityIdMap.has(r.targetEntityId))
    .map((src) => {
      const newRelId = idFactory('rel')
      const newSrc = entityIdMap.get(src.sourceEntityId) ?? src.sourceEntityId
      const newTgt = entityIdMap.get(src.targetEntityId) ?? src.targetEntityId
      return {
        ...JSON.parse(JSON.stringify(src)),
        id: newRelId,
        sourceEntityId: newSrc,
        targetEntityId: newTgt,
        source: newSrc,
        target: newTgt,
        position: {
          x: Math.round(src.position.x + offset),
          y: Math.round(src.position.y + offset),
        },
        attributes: src.attributes.map((ra) => ({
          ...JSON.parse(JSON.stringify(ra)),
          id: idFactory('rattr'),
          entityId: newRelId,
        })),
      }
    })

  return {
    entities,
    attributes,
    relationships,
    newEntityIds: entities.map((e) => e.id),
  }
}
