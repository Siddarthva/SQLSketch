import { describe, expect, it } from 'vitest'
import { computeAlignmentGuides, reconcileGroupBoundsAndSnap } from '@/core/groupGeometry'
import type { GroupDef } from '@/core/types/schema'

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
})
