import { describe, expect, it } from 'vitest'
import { buildEcommerceTemplate } from '@/core/templates/starterTemplates'
import { buildDiagramSvg } from '@/utils/diagramExport'

describe('diagramExport', () => {
  it('generates clean standalone vector SVG in dark and light monochrome neon themes', () => {
    const ecom = buildEcommerceTemplate()
    const darkSvg = buildDiagramSvg(ecom, 'dark')
    const lightSvg = buildDiagramSvg(ecom, 'light')

    expect(darkSvg).toContain('<svg ')
    expect(darkSvg).toContain('#000000')
    expect(darkSvg).toContain('customer')
    expect(darkSvg).toContain('order_item')

    expect(lightSvg).toContain('<svg ')
    expect(lightSvg).toContain('#FAFAFC')
    expect(lightSvg).toContain('customer')
  })
})
