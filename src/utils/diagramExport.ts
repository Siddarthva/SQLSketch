import {
  type CardinalityEdgeData,
  type EntityNodeData,
  type NoteNodeData,
  projectSchemaToFlow,
} from '@/core/canvasProjection'
import type { SchemaGraph, ThemeMode } from '@/core/types/schema'

function escapeXml(raw: string): string {
  return String(raw ?? '').replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&':
        return '&amp;'
      case '<':
        return '&lt;'
      case '>':
        return '&gt;'
      case '"':
        return '&quot;'
      default:
        return '&#39;'
    }
  })
}

export function buildDiagramSvg(graph: SchemaGraph, theme: ThemeMode): string {
  const { nodes, edges } = projectSchemaToFlow(graph)
  const isDark = theme === 'dark'
  const palette = {
    bg: isDark ? '#000000' : '#FAFAFC',
    surface: isDark ? '#030306' : '#FFFFFF',
    elevated: isDark ? '#09090F' : '#F1F1F6',
    border: isDark ? '#171722' : '#E2E2EC',
    text: isDark ? '#F5F5FA' : '#111118',
    muted: isDark ? '#A4A4BA' : '#4E4E60',
    blue: isDark ? '#38BDF8' : '#1D4ED8',
    purple: isDark ? '#A855F7' : '#6D28D9',
  }

  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY

  const boxOfNode = (n: (typeof nodes)[number]) => {
    if (n.type === 'group-swimlane') {
      const w = Number.parseFloat(String(n.style?.width ?? '440')) || 440
      const h = Number.parseFloat(String(n.style?.height ?? '300')) || 300
      return { x: n.position.x, y: n.position.y, w, h }
    }
    if (n.type === 'entity') {
      const d = n.data as EntityNodeData
      const h = 64 + Math.max(d.rows.length, 1) * 26
      return { x: n.position.x, y: n.position.y, w: 264, h }
    }
    return { x: n.position.x, y: n.position.y, w: 232, h: 108 }
  }

  for (const n of nodes) {
    const b = boxOfNode(n)
    minX = Math.min(minX, b.x)
    minY = Math.min(minY, b.y)
    maxX = Math.max(maxX, b.x + b.w)
    maxY = Math.max(maxY, b.y + b.h)
  }

  if (!Number.isFinite(minX)) {
    minX = 0
    minY = 0
    maxX = 800
    maxY = 500
  }

  const pad = 48
  const vbX = Math.round(minX - pad)
  const vbY = Math.round(minY - pad)
  const vbW = Math.max(420, Math.round(maxX - minX + pad * 2))
  const vbH = Math.max(300, Math.round(maxY - minY + pad * 2))

  const centerOf = new Map<string, { x: number; y: number }>()
  for (const n of nodes) {
    const b = boxOfNode(n)
    centerOf.set(n.id, { x: b.x + b.w / 2, y: b.y + b.h / 2 })
  }

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vbX} ${vbY} ${vbW} ${vbH}" width="${vbW}" height="${vbH}">`,
    `<title>${escapeXml(graph.name)}</title>`,
    `<rect x="${vbX}" y="${vbY}" width="${vbW}" height="${vbH}" fill="${palette.bg}" />`,
  ]

  // Groups first
  for (const n of nodes) {
    if (n.type !== 'group-swimlane') continue
    const b = boxOfNode(n)
    const label = String((n.data as { group: { name: string } }).group.name)
    parts.push(
      `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="12" fill="${palette.elevated}" fill-opacity="0.35" stroke="${palette.border}" stroke-dasharray="6 4" stroke-width="1.5" />`,
      `<text x="${b.x + 14}" y="${b.y + 22}" font-family="sans-serif" font-size="11" font-weight="700" fill="${palette.muted}">${escapeXml(label.toUpperCase())}</text>`,
    )
  }

  // Edges
  for (const edge of edges) {
    const d = edge.data as CardinalityEdgeData | undefined
    const p1 = centerOf.get(edge.source)
    const p2 = centerOf.get(edge.target)
    if (!d || !p1 || !p2) continue
    const stroke =
      d.isWeakRelationship || d.relationship.cardinality === 'M:N' ? palette.purple : palette.blue
    parts.push(
      `<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="${stroke}" stroke-width="${d.isTotalParticipation ? 2.4 : 1.6}" />`,
    )
    const mx = (p1.x + p2.x) / 2 + d.labelOffset.x
    const my = (p1.y + p2.y) / 2 + d.labelOffset.y
    const pillW = Math.max(96, d.cardinalityLabel.length * 7.2 + 24)
    parts.push(
      `<rect x="${mx - pillW / 2}" y="${my - 11}" width="${pillW}" height="22" rx="11" fill="${palette.bg}" stroke="${stroke}" stroke-width="1.4" />`,
      `<text x="${mx}" y="${my + 4}" text-anchor="middle" font-family="monospace" font-size="10.5" font-weight="700" fill="${palette.text}">${escapeXml(d.cardinalityLabel)}</text>`,
    )
  }

  // Entity Table Cards + Notes
  for (const n of nodes) {
    const b = boxOfNode(n)
    if (n.type === 'entity') {
      const d = n.data as EntityNodeData
      const stroke = d.entity.isWeak || d.isDerivedTablePreview ? palette.purple : palette.blue
      const dash = d.isDerivedTablePreview ? ' stroke-dasharray="5 3"' : ''
      parts.push(
        `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="10" fill="${palette.surface}" stroke="${stroke}" stroke-width="1.6"${dash} />`,
        `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="34" rx="10" fill="${palette.elevated}" />`,
        `<text x="${b.x + 12}" y="${b.y + 21}" font-family="monospace" font-size="12" font-weight="700" fill="${palette.text}">${escapeXml(d.entity.name)}</text>`,
      )
      d.rows.forEach((row, idx) => {
        const ry = b.y + 52 + idx * 24
        const badges: string[] = []
        if (row.isPrimaryKey) badges.push('PK')
        else if (row.isPartialKey) badges.push('PK*')
        if (row.isForeignKey) badges.push('FK')
        const badgeText = badges.length ? `[${badges.join('/')}] ` : ''
        const labelColor = row.isForeignKey
          ? palette.purple
          : row.isPrimaryKey
            ? palette.blue
            : palette.text
        parts.push(
          `<text x="${b.x + 12}" y="${ry}" font-family="monospace" font-size="11" fill="${labelColor}">${escapeXml(badgeText + row.name)}</text>`,
          `<text x="${b.x + b.w - 12}" y="${ry}" text-anchor="end" font-family="monospace" font-size="10" fill="${palette.muted}">${escapeXml(row.dataType)}</text>`,
        )
      })
    } else if (n.type === 'sticky-note') {
      const d = n.data as NoteNodeData
      parts.push(
        `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="8" fill="${palette.elevated}" stroke="${palette.border}" stroke-width="1.5" />`,
        `<text x="${b.x + 12}" y="${b.y + 24}" font-family="sans-serif" font-size="11" fill="${palette.text}">${escapeXml(d.note.content.slice(0, 64))}</text>`,
      )
    }
  }

  parts.push('</svg>')
  return parts.join('\n')
}

export function exportDiagramSvg(graph: SchemaGraph, theme: ThemeMode): void {
  const svgText = buildDiagramSvg(graph, theme)
  const slug = graph.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'schema'
  const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${slug}.svg`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 500)
}

export function exportDiagramPng(graph: SchemaGraph, theme: ThemeMode): void {
  const svgText = buildDiagramSvg(graph, theme)
  const slug = graph.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'schema'
  const svgUrl = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }))
  const img = new Image()
  img.onload = () => {
    const scale = 2
    const canvas = document.createElement('canvas')
    canvas.width = img.width * scale
    canvas.height = img.height * scale
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.scale(scale, scale)
      ctx.drawImage(img, 0, 0)
      canvas.toBlob((blob) => {
        if (!blob) return
        const pngUrl = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = pngUrl
        link.download = `${slug}.png`
        link.click()
        window.setTimeout(() => URL.revokeObjectURL(pngUrl), 500)
      }, 'image/png')
    }
    URL.revokeObjectURL(svgUrl)
  }
  img.src = svgUrl
}
