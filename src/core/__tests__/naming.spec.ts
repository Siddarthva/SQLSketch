import { describe, expect, it } from 'vitest'
import { buildSingularFkName, singularizeSlug } from '@/core/naming'

describe('singular FK naming helper', () => {
  it('singularizes standard plural table names cleanly into FK column names', () => {
    expect(buildSingularFkName('customers', 'id')).toBe('customer_id')
    expect(buildSingularFkName('orders', 'id')).toBe('order_id')
    expect(buildSingularFkName('products', 'id')).toBe('product_id')
    expect(buildSingularFkName('categories', 'id')).toBe('category_id')
    expect(buildSingularFkName('order_items', 'id')).toBe('order_item_id')
  })

  it('preserves trailing -s words like status and address', () => {
    expect(singularizeSlug('order_status')).toBe('order_status')
    expect(singularizeSlug('shipping_address')).toBe('shipping_address')
    expect(buildSingularFkName('order_status', 'code')).toBe('order_status_code')
  })
})
