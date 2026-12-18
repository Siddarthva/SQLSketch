import { describe, expect, it } from 'vitest'
import {
  type CardinalityEdgeData,
  type EntityNodeData,
  projectSchemaToFlow,
} from '@/core/canvasProjection'
import { buildEcommerceTemplate, buildHospitalTemplate } from '@/core/templates/starterTemplates'

describe('canvasProjection', () => {
  it('projects table cards, virtual FK rows, AUTO JUNCTION cards for M:N, and focus mode dimming', () => {
    const ecom = buildEcommerceTemplate()
    const projected = projectSchemaToFlow(ecom, {
      focusEntityId: 'ent-customer',
    })

    // No Chen attribute or relationship diamond nodes exist anymore
    expect(projected.nodes.some((n) => n.type === 'attribute' || n.type === 'relationship')).toBe(
      false,
    )

    const derivedPreviews = projected.nodes.filter(
      (n) => n.type === 'entity' && (n.data as EntityNodeData).isDerivedTablePreview,
    )
    expect(derivedPreviews).toHaveLength(1)
    expect((derivedPreviews[0].data as EntityNodeData).entity.name).toBe('order_item')

    // purchase_order gets auto virtual FK column customer_id
    const orderNode = projected.nodes.find((n) => n.id === 'ent-purchase-order')
    const orderData = orderNode?.data as EntityNodeData
    expect(
      orderData.rows.some((r) => r.isVirtualFk && r.isForeignKey && r.name === 'customer_id'),
    ).toBe(true)

    // Focus mode keeps customer & adjacent purchase_order lit while dimming product
    const customerNode = projected.nodes.find((n) => n.id === 'ent-customer')
    const productNode = projected.nodes.find((n) => n.id === 'ent-product')
    expect((customerNode?.data as EntityNodeData | undefined)?.isDimmed).toBe(false)
    expect(orderData.isDimmed).toBe(false)
    expect((productNode?.data as EntityNodeData | undefined)?.isDimmed).toBe(true)

    // Edge data carries collision-free labelOffset and directional names
    const edgeData = projected.edges[0].data as CardinalityEdgeData
    expect(edgeData.sourceEntityName).toBeDefined()
    expect(edgeData.targetEntityName).toBeDefined()
    expect(Number.isFinite(edgeData.labelOffset.x)).toBe(true)
    expect(Number.isFinite(edgeData.labelOffset.y)).toBe(true)
  })

  it('projects weak entity badges cleanly', () => {
    const hospital = buildHospitalTemplate()
    const projected = projectSchemaToFlow(hospital)
    const weakCards = projected.nodes.filter(
      (n) => n.type === 'entity' && (n.data as EntityNodeData).entity.isWeak,
    )
    expect(weakCards.length).toBeGreaterThanOrEqual(1)
  })
})
