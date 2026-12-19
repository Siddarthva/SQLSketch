import { describe, expect, it } from 'vitest'
import {
  clampGroupResizeRect,
  computeAlignmentGuides,
  computeGroupMinimumBounds,
  GROUP_MIN_HEIGHT,
  GROUP_MIN_WIDTH,
  reconcileGroupBoundsAndSnap,
} from '@/core/groupGeometry'
import type { AttributeDef, EntityDef, GroupDef } from '@/core/types/schema'

describe('groupGeometry', () => {
  it('snaps entities near group border inside with padding and auto-expands group bounds', () => {
    const group: GroupDef = {
      id: 'g1',
      name: 'Billing',
      color: '#38BDF8',
      position: { x: 100, y: 100 },
      width: 320,
      height: 240,
    }

    // Entity overlaps near top-left border inside group -> snaps to >= 128 x, >= 144 y and expands right/bottom
    const res = reconcileGroupBoundsAndSnap(
      { x: 105, y: 108, width: 264, height: 180 },
      undefined,
      [group],
      new Map([['g1', []]]),
    )

    expect(res.groupId).toBe('g1')
    expect(res.entityPosition.x).toBeGreaterThanOrEqual(128)
    expect(res.entityPosition.y).toBeGreaterThanOrEqual(144)
    expect(res.updatedGroup).toBeDefined()
    expect(res.updatedGroup?.width).toBeGreaterThanOrEqual(320)
  })

  it('pushes a straddling entity outside when center is outside threshold', () => {
    const group: GroupDef = {
      id: 'g1',
      name: 'Billing',
      color: '#38BDF8',
      position: { x: 200, y: 200 },
      width: 400,
      height: 300,
    }
    const res = reconcileGroupBoundsAndSnap(
      { x: 588, y: 250, width: 264, height: 180 },
      undefined,
      [group],
      new Map([['g1', []]]),
    )
    expect(res.groupId).toBeUndefined()
    expect(res.entityPosition.x).toBeGreaterThanOrEqual(620)
  })

  it('computes magnetic alignment guides within 6px tolerance', () => {
    const { position, guides } = computeAlignmentGuides(
      { x: 104, y: 202, width: 264, height: 160 },
      [{ x: 100, y: 200, width: 264, height: 160 }],
    )
    expect(position).toEqual({ x: 100, y: 200 })
    expect(guides.length).toBeGreaterThanOrEqual(2)
  })

  it('enforces 240x160 minimum bounds and clamps manual resizing around enclosed entities', () => {
    const emptyBounds = computeGroupMinimumBounds('g-empty', [], [])
    expect(emptyBounds.minWidth).toBe(GROUP_MIN_WIDTH)
    expect(emptyBounds.minHeight).toBe(GROUP_MIN_HEIGHT)
    expect(clampGroupResizeRect({ x: 10, y: 20, width: 120, height: 80 })).toEqual({
      x: 10,
      y: 20,
      width: 240,
      height: 160,
    })

    const ent: EntityDef = {
      id: 'e1',
      name: 'customer',
      entityType: 'strong',
      isWeak: false,
      groupId: 'g1',
      position: { x: 100, y: 120 },
      secondaryIndexes: [],
      compositeCandidateKeys: [],
    }
    const attr: AttributeDef = {
      id: 'a1',
      entityId: 'e1',
      kind: 'simple',
      isSingleValued: true,
      name: 'id',
      dataType: 'BIGINT',
      isPrimaryKey: true,
      isPartialKey: false,
      isCandidateKey: false,
      isForeignKey: false,
      isUnique: true,
      isNullable: false,
      isAutoIncrement: true,
      isMultiValued: false,
      isDerived: false,
      order: 0,
    }
    const bounds = computeGroupMinimumBounds('g1', [ent], [attr])
    expect(bounds.enclosedRect).toBeDefined()

    // Dragging right edge inward past member card clamps cleanly
    const rightClamped = clampGroupResizeRect(
      { x: 50, y: 40, width: 200, height: 200 },
      bounds.enclosedRect,
    )
    expect(rightClamped.x + rightClamped.width).toBeGreaterThanOrEqual(
      bounds.enclosedRect?.maxX ?? 0,
    )
    expect(rightClamped.y + rightClamped.height).toBeGreaterThanOrEqual(
      bounds.enclosedRect?.maxY ?? 0,
    )

    // Dragging left edge rightward past member card keeps right edge anchored and stops at minX
    const leftClamped = clampGroupResizeRect(
      { x: 200, y: 160, width: 300, height: 300 },
      bounds.enclosedRect,
    )
    expect(leftClamped.x).toBeLessThanOrEqual(bounds.enclosedRect?.minX ?? 0)
    expect(leftClamped.y).toBeLessThanOrEqual(bounds.enclosedRect?.minY ?? 0)
    expect(leftClamped.x + leftClamped.width).toBe(500)
  })
})
