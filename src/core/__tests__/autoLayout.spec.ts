import { describe, expect, it } from 'vitest'
import { computeAutoLayout } from '@/core/autoLayout'
import { buildEcommerceTemplate } from '@/core/templates/starterTemplates'

describe('autoLayout', () => {
  it('lazy-loads @dagrejs/dagre and computes finite coordinates for LR and TB directions', async () => {
    const ecom = buildEcommerceTemplate()

    for (const dir of ['LR', 'TB'] as const) {
      const result = await computeAutoLayout(ecom, dir)
      for (const ent of ecom.entities) {
        const pos = result.entityPositions[ent.id]
        expect(pos).toBeDefined()
        expect(Number.isFinite(pos.x)).toBe(true)
        expect(Number.isFinite(pos.y)).toBe(true)
      }
    }
  })
})
