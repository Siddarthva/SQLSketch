import type { AttributeDef, EntityDef, GroupDef, Position } from '@/core/types/schema'

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface AlignmentGuide {
  orientation: 'vertical' | 'horizontal'
  position: number
  start: number
  end: number
}

export interface AlignmentSnapResult {
  position: Position
  guides: AlignmentGuide[]
}

export interface GroupReconcileResult {
  entityPosition: Position
  groupId?: string
  updatedGroup?: {
    id: string
    position: Position
    width: number
    height: number
  }
}

export const GROUP_SIDE_PADDING = 36
export const GROUP_TOP_PADDING = 56
export const GROUP_BOTTOM_PADDING = 36
export const GROUP_BORDER_SNAP_THRESHOLD = 20
export const ALIGNMENT_SNAP_THRESHOLD = 6
export const GROUP_MIN_WIDTH = 240
export const GROUP_MIN_HEIGHT = 160

export interface EnclosedBounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export interface GroupMinimumBounds {
  minWidth: number
  minHeight: number
  enclosedRect?: EnclosedBounds
}

export function estimateEntityBox(entity: EntityDef, rowCount: number): Rect {
  return {
    x: entity.position.x,
    y: entity.position.y,
    width: 264,
    height: 76 + Math.max(rowCount, 1) * 28,
  }
}

export function getGroupRect(group: GroupDef): Rect {
  return {
    x: group.position.x,
    y: group.position.y,
    width: Math.max(group.width, GROUP_MIN_WIDTH),
    height: Math.max(group.height, GROUP_MIN_HEIGHT),
  }
}

export function computeGroupMinimumBounds(
  groupId: string,
  entities: EntityDef[],
  attributes: AttributeDef[],
): GroupMinimumBounds {
  const attrCounts = new Map<string, number>()
  for (const attr of attributes) {
    attrCounts.set(attr.entityId, (attrCounts.get(attr.entityId) ?? 0) + 1)
  }

  const members = entities.filter((e) => e.groupId === groupId)
  if (members.length === 0) {
    return {
      minWidth: GROUP_MIN_WIDTH,
      minHeight: GROUP_MIN_HEIGHT,
    }
  }

  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY

  for (const ent of members) {
    const box = estimateEntityBox(ent, attrCounts.get(ent.id) ?? 0)
    minX = Math.min(minX, box.x - GROUP_SIDE_PADDING)
    minY = Math.min(minY, box.y - GROUP_TOP_PADDING)
    maxX = Math.max(maxX, box.x + box.width + GROUP_SIDE_PADDING)
    maxY = Math.max(maxY, box.y + box.height + GROUP_BOTTOM_PADDING)
  }

  return {
    minWidth: Math.max(GROUP_MIN_WIDTH, Math.round(maxX - minX)),
    minHeight: Math.max(GROUP_MIN_HEIGHT, Math.round(maxY - minY)),
    enclosedRect: {
      minX: Math.round(minX),
      minY: Math.round(minY),
      maxX: Math.round(maxX),
      maxY: Math.round(maxY),
    },
  }
}

export function clampGroupResizeRect(nextRect: Rect, enclosedRect?: EnclosedBounds): Rect {
  const rawWidth = Math.max(GROUP_MIN_WIDTH, Math.round(nextRect.width))
  const rawHeight = Math.max(GROUP_MIN_HEIGHT, Math.round(nextRect.height))
  if (!enclosedRect) {
    return {
      x: Math.round(nextRect.x),
      y: Math.round(nextRect.y),
      width: rawWidth,
      height: rawHeight,
    }
  }

  const left = Math.min(Math.round(nextRect.x), enclosedRect.minX)
  const top = Math.min(Math.round(nextRect.y), enclosedRect.minY)
  const right = Math.max(Math.round(nextRect.x) + rawWidth, enclosedRect.maxX)
  const bottom = Math.max(Math.round(nextRect.y) + rawHeight, enclosedRect.maxY)

  return {
    x: left,
    y: top,
    width: Math.max(GROUP_MIN_WIDTH, right - left),
    height: Math.max(GROUP_MIN_HEIGHT, bottom - top),
  }
}

function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
}

function isRectCenterInside(inner: Rect, outer: Rect): boolean {
  const cx = inner.x + inner.width / 2
  const cy = inner.y + inner.height / 2
  return (
    cx >= outer.x && cx <= outer.x + outer.width && cy >= outer.y && cy <= outer.y + outer.height
  )
}

export function reconcileGroupBoundsAndSnap(
  entityRect: Rect,
  currentGroupId: string | undefined,
  groups: GroupDef[],
  entitiesInGroupMap: Map<string, Rect[]>,
): GroupReconcileResult {
  let targetGroup: GroupDef | undefined
  if (currentGroupId) {
    const existing = groups.find((g) => g.id === currentGroupId)
    if (existing) {
      const box = getGroupRect(existing)
      if (rectsOverlap(entityRect, box)) {
        targetGroup = existing
      }
    }
  }

  if (!targetGroup) {
    targetGroup = groups.find((g) => isRectCenterInside(entityRect, getGroupRect(g)))
  }

  if (!targetGroup) {
    // Check if near any group's outer edge — push completely outside so it never straddles
    for (const g of groups) {
      const box = getGroupRect(g)
      const expanded: Rect = {
        x: box.x - GROUP_BORDER_SNAP_THRESHOLD,
        y: box.y - GROUP_BORDER_SNAP_THRESHOLD,
        width: box.width + GROUP_BORDER_SNAP_THRESHOLD * 2,
        height: box.height + GROUP_BORDER_SNAP_THRESHOLD * 2,
      }
      if (rectsOverlap(entityRect, box) && rectsOverlap(entityRect, expanded)) {
        const dxLeft = Math.abs(entityRect.x + entityRect.width - box.x)
        const dxRight = Math.abs(entityRect.x - (box.x + box.width))
        const dyTop = Math.abs(entityRect.y + entityRect.height - box.y)
        const dyBottom = Math.abs(entityRect.y - (box.y + box.height))
        const minD = Math.min(dxLeft, dxRight, dyTop, dyBottom)
        let x = entityRect.x
        let y = entityRect.y
        if (minD === dxLeft) x = box.x - entityRect.width - GROUP_BORDER_SNAP_THRESHOLD
        else if (minD === dxRight) x = box.x + box.width + GROUP_BORDER_SNAP_THRESHOLD
        else if (minD === dyTop) y = box.y - entityRect.height - GROUP_BORDER_SNAP_THRESHOLD
        else y = box.y + box.height + GROUP_BORDER_SNAP_THRESHOLD
        return {
          entityPosition: { x: Math.round(x), y: Math.round(y) },
          groupId: undefined,
        }
      }
    }

    return {
      entityPosition: { x: Math.round(entityRect.x), y: Math.round(entityRect.y) },
      groupId: undefined,
    }
  }

  const gBox = getGroupRect(targetGroup)
  const paddedMinX = gBox.x + GROUP_SIDE_PADDING
  const paddedMinY = gBox.y + GROUP_TOP_PADDING
  const paddedMaxX = gBox.x + gBox.width - GROUP_SIDE_PADDING
  const paddedMaxY = gBox.y + gBox.height - GROUP_BOTTOM_PADDING

  let nextX = entityRect.x
  let nextY = entityRect.y

  // Snap entity near inner border cleanly inside with generous padding
  if (Math.abs(nextX - gBox.x) <= GROUP_BORDER_SNAP_THRESHOLD || nextX < paddedMinX) {
    nextX = Math.max(nextX, gBox.x + GROUP_SIDE_PADDING)
  }
  if (Math.abs(nextY - gBox.y) <= GROUP_BORDER_SNAP_THRESHOLD || nextY < paddedMinY) {
    nextY = Math.max(nextY, gBox.y + GROUP_TOP_PADDING)
  }

  const nextRect: Rect = {
    x: Math.round(nextX),
    y: Math.round(nextY),
    width: entityRect.width,
    height: entityRect.height,
  }

  // Expand group bounds cleanly to enclose all member entities + dragged entity
  const memberRects = [...(entitiesInGroupMap.get(targetGroup.id) ?? []), nextRect]
  let minX = gBox.x
  let minY = gBox.y
  let maxX = gBox.x + gBox.width
  let maxY = gBox.y + gBox.height

  for (const r of memberRects) {
    if (r.x - GROUP_SIDE_PADDING < minX) minX = r.x - GROUP_SIDE_PADDING
    if (r.y - GROUP_TOP_PADDING < minY) minY = r.y - GROUP_TOP_PADDING
    if (r.x + r.width + GROUP_SIDE_PADDING > maxX) maxX = r.x + r.width + GROUP_SIDE_PADDING
    if (r.y + r.height + GROUP_BOTTOM_PADDING > maxY) maxY = r.y + r.height + GROUP_BOTTOM_PADDING
  }

  // Avoid unused var warning by evaluating paddedMaxX/Y meaningfully if right/bottom edge straddles within threshold
  if (nextRect.x + nextRect.width > paddedMaxX) {
    maxX = Math.max(maxX, nextRect.x + nextRect.width + GROUP_SIDE_PADDING)
  }
  if (nextRect.y + nextRect.height > paddedMaxY) {
    maxY = Math.max(maxY, nextRect.y + nextRect.height + GROUP_BOTTOM_PADDING)
  }

  return {
    entityPosition: { x: nextRect.x, y: nextRect.y },
    groupId: targetGroup.id,
    updatedGroup: {
      id: targetGroup.id,
      position: { x: Math.round(minX), y: Math.round(minY) },
      width: Math.round(Math.max(280, maxX - minX)),
      height: Math.round(Math.max(200, maxY - minY)),
    },
  }
}

export function computeAlignmentGuides(
  draggedRect: Rect,
  otherRects: Rect[],
  threshold = ALIGNMENT_SNAP_THRESHOLD,
): AlignmentSnapResult {
  let snapX: number | null = null
  let snapY: number | null = null
  let bestDx = threshold + 1
  let bestDy = threshold + 1
  const guides: AlignmentGuide[] = []

  const dCenterX = draggedRect.x + draggedRect.width / 2
  const dRight = draggedRect.x + draggedRect.width
  const dCenterY = draggedRect.y + draggedRect.height / 2
  const dBottom = draggedRect.y + draggedRect.height

  for (const other of otherRects) {
    const oCenterX = other.x + other.width / 2
    const oRight = other.x + other.width
    const oCenterY = other.y + other.height / 2
    const oBottom = other.y + other.height

    const xPairs = [
      { delta: other.x - draggedRect.x, guideX: other.x },
      { delta: oCenterX - dCenterX, guideX: oCenterX },
      { delta: oRight - dRight, guideX: oRight },
    ]
    for (const pair of xPairs) {
      const absD = Math.abs(pair.delta)
      if (absD <= threshold && absD < bestDx) {
        bestDx = absD
        snapX = draggedRect.x + pair.delta
      }
    }

    const yPairs = [
      { delta: other.y - draggedRect.y, guideY: other.y },
      { delta: oCenterY - dCenterY, guideY: oCenterY },
      { delta: oBottom - dBottom, guideY: oBottom },
    ]
    for (const pair of yPairs) {
      const absD = Math.abs(pair.delta)
      if (absD <= threshold && absD < bestDy) {
        bestDy = absD
        snapY = draggedRect.y + pair.delta
      }
    }
  }

  const finalX = Math.round(snapX ?? draggedRect.x)
  const finalY = Math.round(snapY ?? draggedRect.y)
  const snapped: Rect = { ...draggedRect, x: finalX, y: finalY }
  const sCenterX = snapped.x + snapped.width / 2
  const sRight = snapped.x + snapped.width
  const sCenterY = snapped.y + snapped.height / 2
  const sBottom = snapped.y + snapped.height

  for (const other of otherRects) {
    const oCenterX = other.x + other.width / 2
    const oRight = other.x + other.width
    const oCenterY = other.y + other.height / 2
    const oBottom = other.y + other.height

    if (snapped.x === other.x || sCenterX === oCenterX || sRight === oRight) {
      const gx = snapped.x === other.x ? other.x : sCenterX === oCenterX ? oCenterX : oRight
      guides.push({
        orientation: 'vertical',
        position: gx,
        start: Math.min(snapped.y, other.y) - 24,
        end: Math.max(sBottom, oBottom) + 24,
      })
    }
    if (snapped.y === other.y || sCenterY === oCenterY || sBottom === oBottom) {
      const gy = snapped.y === other.y ? other.y : sCenterY === oCenterY ? oCenterY : oBottom
      guides.push({
        orientation: 'horizontal',
        position: gy,
        start: Math.min(snapped.x, other.x) - 24,
        end: Math.max(sRight, oRight) + 24,
      })
    }
  }

  return {
    position: { x: finalX, y: finalY },
    guides,
  }
}
