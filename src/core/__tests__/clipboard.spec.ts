import { describe, expect, it } from 'vitest'
import { copySelectedSubgraph, pasteSubgraph } from '@/core/clipboard'
import { buildEcommerceTemplate } from '@/core/templates/starterTemplates'

describe('clipboard copy & paste', () => {
  it('copies selected tables plus internal relationships only and pastes with +40px offset & unique names', () => {
    const ecom = buildEcommerceTemplate()
    const payload = copySelectedSubgraph(ecom, ['ent-customer', 'ent-purchase-order'])
    expect(payload).not.toBeNull()
    expect(payload?.entities).toHaveLength(2)
    // Only the customer <-> purchase_order relationship is internal to the 2 selected tables
    expect(payload?.relationships).toHaveLength(1)

    if (!payload) return
    const pasted = pasteSubgraph(payload, ecom, 40)
    expect(pasted.entities).toHaveLength(2)
    expect(pasted.entities.map((e) => e.name)).toEqual(['customer_copy', 'purchase_order_copy'])
    expect(pasted.relationships).toHaveLength(1)
    expect(pasted.relationships[0].sourceEntityId).toBe(pasted.newEntityIds[0])
    expect(pasted.relationships[0].targetEntityId).toBe(pasted.newEntityIds[1])
  })
})
