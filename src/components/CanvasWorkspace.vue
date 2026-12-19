<script setup lang="ts">
import { Layers, Map as MapIcon, Maximize2, Minus, Plus, Sparkles, X } from '@lucide/vue'
import {
  Background,
  ConnectionMode,
  type Edge,
  type EdgeTypesObject,
  type InternalNode,
  MiniMap,
  type Node,
  type NodeTypesObject,
  SelectionMode,
  setupVueFlow,
  useConnection,
  useVueFlowStore,
  VueFlow,
} from '@xyflow/vue'
import { computed, markRaw, nextTick, ref, watch } from 'vue'
import CanvasContextMenu from '@/components/canvas/CanvasContextMenu.vue'
import CardinalityEdge from '@/components/canvas/CardinalityEdge.vue'
import EntityNode from '@/components/canvas/EntityNode.vue'
import GroupNode from '@/components/canvas/GroupNode.vue'
import NoteNode from '@/components/canvas/NoteNode.vue'
import type { PaletteElementKind } from '@/components/studio/AddTab.vue'
import EdgeQuickPopover from '@/components/studio/EdgeQuickPopover.vue'
import { projectSchemaToFlow } from '@/core/canvasProjection'
import {
  type AlignmentGuide,
  computeAlignmentGuides,
  estimateEntityBox,
  type Rect,
} from '@/core/groupGeometry'
import type { Position } from '@/core/types/schema'
import { useSchemaStore } from '@/stores/schemaStore'

const store = useSchemaStore()

const canvasRootRef = ref<HTMLElement | null>(null)
const nodes = ref<Node[]>([])
const edges = ref<Edge[]>([])
const dismissBlankHint = ref(false)
const alignmentGuides = ref<AlignmentGuide[]>([])
const linkCursorScreen = ref<{ x: number; y: number } | null>(null)
const panInitialized = ref(false)

const dropConnectPopover = ref<{
  open: boolean
  sourceEntityId: string
  screenX: number
  screenY: number
  flowPosition: Position
}>({
  open: false,
  sourceEntityId: '',
  screenX: 0,
  screenY: 0,
  flowPosition: { x: 0, y: 0 },
})

const contextMenuState = ref<{
  open: boolean
  screenPosition: { x: number; y: number }
  flowPosition: Position
}>({
  open: false,
  screenPosition: { x: 0, y: 0 },
  flowPosition: { x: 0, y: 0 },
})

const nodeTypes = {
  entity: markRaw(EntityNode),
  'group-swimlane': markRaw(GroupNode),
  'sticky-note': markRaw(NoteNode),
} as unknown as NodeTypesObject

const edgeTypes = {
  cardinality: markRaw(CardinalityEdge),
} as unknown as EdgeTypesObject

const {
  fitView,
  zoomIn,
  zoomOut,
  zoomTo,
  screenToFlowPosition,
  onNodeDrag,
  onNodeDragStop,
  onConnect,
  onConnectEnd,
  onSelectionChange,
  onPaneClick,
  onPaneContextMenu,
  onNodeClick,
  onEdgeClick,
  onMoveEnd,
} = setupVueFlow()

const flowStore = useVueFlowStore()
const activeConnection = useConnection()

defineExpose({
  fitView: () => fitView({ padding: 0.16 }),
})

function syncProjection() {
  const projected = projectSchemaToFlow(store.activeProject, {
    selectedNodeIds: new Set(store.selectedNodeIds),
    selectedEdgeIds: new Set(store.selectedEdgeIds),
    focusEntityId: store.focusEntityId,
    showConstraintBadges: store.showConstraintBadges,
    highlightedEntityId: store.highlightedEntityId,
    highlightedColumnId: store.highlightedColumnId,
    highlightedRelationshipId: store.highlightedRelationshipId,
    diagnostics: store.constraintSummary.diagnostics,
  })
  nodes.value = projected.nodes
  edges.value = projected.edges
}

watch(
  () => [
    store.activeProject,
    store.activeProject.updatedAt,
    store.focusEntityId,
    store.showConstraintBadges,
    store.highlightedEntityId,
    store.highlightedColumnId,
    store.highlightedRelationshipId,
    store.selectedNodeIds,
    store.selectedEdgeIds,
  ],
  () => {
    if (store.resizingGroupId) return
    syncProjection()
  },
  { immediate: true, deep: true },
)

watch(
  () => store.activeProject.id,
  () => {
    dismissBlankHint.value = false
    panInitialized.value = false
    closeAllPopovers()
    void nextTick().then(() => fitView({ padding: 0.16 }))
  },
)

watch(
  () => store.layoutNonce,
  () => {
    void nextTick().then(() => fitView({ padding: 0.16 }))
  },
)

watch(
  () => activeConnection.value.inProgress,
  (inProgress) => {
    if (!inProgress) {
      store.connectionHoverEntityId = null
    }
  },
)

function closeAllPopovers() {
  contextMenuState.value.open = false
  dropConnectPopover.value.open = false
  store.closeEdgePopover()
  store.closeContextMenu()
}

function getOtherEntityRects(excludeId: string): Rect[] {
  const attrsByEnt = new Map<string, number>()
  for (const attr of store.activeProject.attributes) {
    attrsByEnt.set(attr.entityId, (attrsByEnt.get(attr.entityId) ?? 0) + 1)
  }
  return store.activeProject.entities
    .filter((e) => e.id !== excludeId)
    .map((e) => estimateEntityBox(e, attrsByEnt.get(e.id) ?? 0))
}

function findEntityIdAtPoint(
  clientX: number,
  clientY: number,
  excludeEntityId?: string,
): string | null {
  if (typeof document === 'undefined') return null
  const stack = document.elementsFromPoint(clientX, clientY)
  for (const el of stack) {
    const card = (el as HTMLElement).closest?.(
      '[data-testid^="entity-node-"]',
    ) as HTMLElement | null
    if (!card) continue
    const tid = card.getAttribute('data-testid')
    const entityId = tid?.replace(/^entity-node-/, '') ?? ''
    if (!entityId || entityId.startsWith('derived_') || entityId === excludeEntityId) continue
    if (store.activeProject.entities.some((e) => e.id === entityId)) {
      return entityId
    }
  }
  return null
}

function handleCanvasPointerMove(event: PointerEvent) {
  const root = canvasRootRef.value
  if (root && store.canvasInteractionMode === 'link' && store.pendingLinkSourceId) {
    const rect = root.getBoundingClientRect()
    linkCursorScreen.value = {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    }
    store.connectionHoverEntityId = findEntityIdAtPoint(
      event.clientX,
      event.clientY,
      store.pendingLinkSourceId,
    )
    return
  }

  if (activeConnection.value.inProgress && activeConnection.value.fromNode) {
    store.connectionHoverEntityId = findEntityIdAtPoint(
      event.clientX,
      event.clientY,
      activeConnection.value.fromNode.id,
    )
  }
}

onMoveEnd(() => {
  if (!panInitialized.value) {
    panInitialized.value = true
    return
  }
  store.dismissShortcutHint()
})

onNodeDrag(({ node }) => {
  if (node.type !== 'entity' || node.id.startsWith('derived_')) {
    alignmentGuides.value = []
    return
  }
  const ent = store.activeProject.entities.find((e) => e.id === node.id)
  if (!ent) return
  const count = store.activeProject.attributes.filter((a) => a.entityId === ent.id).length
  const draggedRect = estimateEntityBox({ ...ent, position: node.position }, count)
  const { position, guides } = computeAlignmentGuides(draggedRect, getOtherEntityRects(ent.id))
  alignmentGuides.value = guides
  if (guides.length > 0) {
    node.position = position
  }
})

onNodeDragStop(({ nodes: dragged }) => {
  alignmentGuides.value = []
  const updates: Record<string, Position> = {}
  const movedEntities: Array<{ id: string; pos: Position }> = []
  for (const n of dragged) {
    if (!n.id.startsWith('derived_')) {
      updates[n.id] = { x: n.position.x, y: n.position.y }
      if (n.type === 'entity') {
        movedEntities.push({ id: n.id, pos: { x: n.position.x, y: n.position.y } })
      }
    }
  }
  store.updateNodePositions(updates)
  for (const me of movedEntities) {
    store.reconcileEntityDrag(me.id, me.pos)
  }
})

let justEndedConnectionAt = 0

onConnect((connection) => {
  if (!connection.source || !connection.target) return
  const srcIsEnt = store.activeProject.entities.some((e) => e.id === connection.source)
  const tgtIsEnt = store.activeProject.entities.some((e) => e.id === connection.target)
  if (srcIsEnt && tgtIsEnt) {
    const rel = store.addRelationship({
      sourceEntityId: connection.source,
      targetEntityId: connection.target,
      cardinalityConfirmed: false,
      openInspector: false,
    })
    store.dismissShortcutHint()
    if (rel) {
      store.openEdgePopover(rel.id)
    }
  }
})

onConnectEnd(({ event, connectionState }) => {
  justEndedConnectionAt = Date.now()
  store.connectionHoverEntityId = null
  if (connectionState.isValid || !connectionState.fromNode) return
  const sourceEntityId = connectionState.fromNode.id
  if (!store.activeProject.entities.some((e) => e.id === sourceEntityId)) return

  const clientX =
    'changedTouches' in event && event.changedTouches.length > 0
      ? event.changedTouches[0].clientX
      : (event as MouseEvent).clientX
  const clientY =
    'changedTouches' in event && event.changedTouches.length > 0
      ? event.changedTouches[0].clientY
      : (event as MouseEvent).clientY

  // Whole-card magnetic drop: dropping anywhere over another table card creates the relationship
  const hoveredTargetId = findEntityIdAtPoint(clientX, clientY, sourceEntityId)
  if (hoveredTargetId) {
    const rel = store.addRelationship({
      sourceEntityId,
      targetEntityId: hoveredTargetId,
      cardinalityConfirmed: false,
      openInspector: false,
    })
    store.dismissShortcutHint()
    if (rel) {
      store.openEdgePopover(rel.id)
    }
    return
  }

  const targetEl = event.target as HTMLElement | null
  if (
    targetEl?.closest('.vue-flow__handle') ||
    targetEl?.closest('[data-testid^="entity-node-"]')
  ) {
    return
  }

  const flowPos = screenToFlowPosition({ x: clientX, y: clientY })
  dropConnectPopover.value = {
    open: true,
    sourceEntityId,
    screenX: Math.min(clientX, window.innerWidth - 240),
    screenY: Math.min(clientY, window.innerHeight - 130),
    flowPosition: { x: Math.round(flowPos.x), y: Math.round(flowPos.y) },
  }
})

function handleCreateConnectedTable() {
  const { sourceEntityId, flowPosition } = dropConnectPopover.value
  dropConnectPopover.value.open = false
  if (!sourceEntityId) return
  const created = store.addEntity({
    entityType: 'strong',
    position: flowPosition,
    autoRename: true,
  })
  store.addRelationship({
    sourceEntityId,
    targetEntityId: created.id,
    cardinalityConfirmed: false,
    openInspector: false,
  })
  store.selectNode(created.id, false)
  store.dismissShortcutHint()
}

function handleCancelDropConnect() {
  dropConnectPopover.value.open = false
}

onNodeClick(({ node }) => {
  contextMenuState.value.open = false
  dropConnectPopover.value.open = false

  if (store.canvasInteractionMode === 'link') {
    if (
      node.id.startsWith('derived_') ||
      !store.activeProject.entities.some((e) => e.id === node.id)
    ) {
      return
    }
    if (!store.pendingLinkSourceId) {
      store.pendingLinkSourceId = node.id
      return
    }
    const sourceId = store.pendingLinkSourceId
    store.pendingLinkSourceId = null
    store.connectionHoverEntityId = null
    linkCursorScreen.value = null
    const rel = store.addRelationship({
      sourceEntityId: sourceId,
      targetEntityId: node.id,
      cardinalityConfirmed: false,
      openInspector: false,
    })
    store.dismissShortcutHint()
    if (rel) {
      store.openEdgePopover(rel.id)
    }
    return
  }

  store.closeEdgePopover()

  if (node.id.startsWith('derived_junction_')) {
    const relId = node.id.replace(/^derived_junction_/, '')
    store.openEdgePopover(relId)
    return
  }
  if (store.activeTool === 'del') {
    store.deleteSelection([node.id], [])
    return
  }
  store.selectNode(node.id, false)
})

onEdgeClick(({ edge }) => {
  contextMenuState.value.open = false
  dropConnectPopover.value.open = false
  if (store.activeTool === 'del') {
    store.deleteSelection([], [edge.id])
    return
  }
  store.openEdgePopover(edge.id)
})

onPaneClick((event) => {
  if (Date.now() - justEndedConnectionAt < 250) return
  closeAllPopovers()
  if (store.pendingLinkSourceId) {
    store.pendingLinkSourceId = null
    store.connectionHoverEntityId = null
    linkCursorScreen.value = null
    return
  }
  const tool = store.activeTool
  if (tool === 'ent' || tool === 'went') {
    const position = screenToFlowPosition({ x: event.clientX, y: event.clientY })
    store.addEntity({ entityType: tool === 'went' ? 'weak' : 'strong', position })
    store.setActiveTool('select')
    return
  }
  if (tool === 'group') {
    const position = screenToFlowPosition({ x: event.clientX, y: event.clientY })
    store.addGroup({ position })
    store.setActiveTool('select')
    return
  }
  if (tool === 'note') {
    const position = screenToFlowPosition({ x: event.clientX, y: event.clientY })
    store.addNote({ position })
    store.setActiveTool('select')
    return
  }
  store.clearSelection()
  store.isRightTaskbarOpen = false
})

function handleCanvasDoubleClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null
  if (
    !target ||
    target.closest('.vue-flow__node') ||
    target.closest('.vue-flow__edge') ||
    target.closest('.vue-flow__minimap') ||
    target.closest('[data-testid="bottom-zoom-capsule"]') ||
    target.closest('[data-testid="blank-canvas-card"]') ||
    target.closest('[data-testid="edge-quick-popover"]')
  ) {
    return
  }
  const position = screenToFlowPosition({ x: event.clientX, y: event.clientY })
  store.addEntity({ entityType: 'strong', position, autoRename: true })
  store.dismissShortcutHint()
}

onPaneContextMenu((event) => {
  event.preventDefault()
  dropConnectPopover.value.open = false
  store.closeEdgePopover()
  const flowPos = screenToFlowPosition({ x: event.clientX, y: event.clientY })
  contextMenuState.value = {
    open: true,
    screenPosition: {
      x: Math.min(event.clientX, window.innerWidth - 230),
      y: Math.min(event.clientY, window.innerHeight - 250),
    },
    flowPosition: { x: Math.round(flowPos.x), y: Math.round(flowPos.y) },
  }
})

onSelectionChange(({ nodes: selNodes, edges: selEdges }) => {
  const nodeIds = selNodes.map((n) => n.id).filter((id) => !id.startsWith('derived_'))
  const edgeIds = selEdges.map((e) => e.id)
  if (nodeIds.length > 0 || edgeIds.length > 0) {
    store.setCanvasSelection(nodeIds, edgeIds)
  }
})

function handleCanvasDragOver(event: DragEvent) {
  if (!event.dataTransfer?.types.includes('application/x-sqlsketch-shape')) return
  event.preventDefault()
  event.dataTransfer.dropEffect = 'copy'
}

function handleCanvasDrop(event: DragEvent) {
  const kind = event.dataTransfer?.getData('application/x-sqlsketch-shape') as
    | PaletteElementKind
    | ''
  if (!kind) return
  event.preventDefault()
  const position = screenToFlowPosition({ x: event.clientX, y: event.clientY })

  const targetEntId =
    store.selectedNodeIds.find((id) => store.activeProject.entities.some((e) => e.id === id)) ??
    store.activeProject.entities[0]?.id

  switch (kind) {
    case 'strong-entity':
      store.addEntity({ entityType: 'strong', position })
      break
    case 'weak-entity':
      store.addEntity({ entityType: 'weak', position })
      break
    case 'group':
      store.addGroup({ position })
      break
    case 'note':
      store.addNote({ position })
      break
    case 'attr-pk':
      store.addAttribute(targetEntId ?? store.addEntity({ position }).id, {
        kind: 'simple',
        name: 'pk_col',
        dataType: 'BIGINT',
        isPrimaryKey: true,
        isNullable: false,
      })
      break
    case 'attr-simple':
      store.addAttribute(targetEntId ?? store.addEntity({ position }).id, {
        kind: 'simple',
        name: 'column_name',
      })
      break
    case 'attr-unique':
      store.addAttribute(targetEntId ?? store.addEntity({ position }).id, {
        kind: 'simple',
        name: 'unique_code',
        isCandidateKey: true,
        isUnique: true,
        isNullable: false,
      })
      break
    case 'attr-multivalued':
      store.addAttribute(targetEntId ?? store.addEntity({ position }).id, {
        kind: 'multivalued',
        isMultiValued: true,
        name: 'multi_value',
      })
      break
    case 'attr-derived':
      store.addAttribute(targetEntId ?? store.addEntity({ position }).id, {
        kind: 'derived',
        isDerived: true,
        name: 'computed_value',
        dataType: 'INT',
      })
      break
    default:
      break
  }
}

const ariaLabelConfig = {
  'handle.ariaLabel': undefined as unknown as string,
}

const gridDotColor = computed(() => (store.theme === 'dark' ? '#111118' : 'rgba(78, 78, 96, 0.22)'))

const zoomPercent = computed(() => Math.round((flowStore.transform[2] ?? 1) * 100))

const allNodesFitInViewport = computed(() => {
  if (nodes.value.length <= 1) return true
  const { width, height } = flowStore.dimensions
  const [tx, ty, zoom] = flowStore.transform
  if (!width || !height || !zoom) return false
  const vx0 = -tx / zoom
  const vy0 = -ty / zoom
  const vx1 = (width - tx) / zoom
  const vy1 = (height - ty) / zoom

  for (const n of nodes.value) {
    const w = n.type === 'group-swimlane' ? Number.parseFloat(String(n.style?.width ?? 420)) : 264
    const h = n.type === 'group-swimlane' ? Number.parseFloat(String(n.style?.height ?? 280)) : 190
    if (
      n.position.x < vx0 ||
      n.position.y < vy0 ||
      n.position.x + w > vx1 ||
      n.position.y + h > vy1
    ) {
      return false
    }
  }
  return true
})

const isBlankCanvas = computed(
  () =>
    store.activeProject.entities.length === 0 &&
    store.activeProject.notes.length === 0 &&
    store.activeProject.groups.length === 0,
)

const showMinimap = computed(() => {
  if (isBlankCanvas.value || nodes.value.length === 0) return false
  return store.alwaysShowMinimap || !allNodesFitInViewport.value
})

function miniMapNodeColor(node: InternalNode): string {
  if (node.type === 'group-swimlane') {
    return store.theme === 'dark' ? 'rgba(166, 166, 186, 0.14)' : 'rgba(78, 78, 96, 0.12)'
  }
  const data = node.data as
    | { entity?: { isWeak?: boolean }; isDerivedTablePreview?: boolean }
    | undefined
  if (data?.entity?.isWeak || data?.isDerivedTablePreview) {
    return store.theme === 'dark' ? '#A855F7' : '#6D28D9'
  }
  return store.theme === 'dark' ? '#38BDF8' : '#1D4ED8'
}

function miniMapNodeStrokeColor(node: InternalNode): string {
  if (node.selected) {
    return store.theme === 'dark' ? '#F5F5FA' : '#111118'
  }
  return store.theme === 'dark' ? '#171722' : '#E2E2EC'
}

const alignmentOverlayLines = computed(() => {
  const [tx, ty, zoom] = flowStore.transform
  return alignmentGuides.value.map((g, idx) => {
    if (g.orientation === 'vertical') {
      const left = g.position * zoom + tx
      const top = g.start * zoom + ty
      const height = Math.max(0, (g.end - g.start) * zoom)
      return {
        key: `v-${idx}`,
        style: { left: `${left}px`, top: `${top}px`, width: '1px', height: `${height}px` },
      }
    }
    const left = g.start * zoom + tx
    const top = g.position * zoom + ty
    const width = Math.max(0, (g.end - g.start) * zoom)
    return {
      key: `h-${idx}`,
      style: { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: '1px' },
    }
  })
})

const linkWireCoords = computed(() => {
  if (
    store.canvasInteractionMode !== 'link' ||
    !store.pendingLinkSourceId ||
    !linkCursorScreen.value
  ) {
    return null
  }
  const srcEnt = store.activeProject.entities.find((e) => e.id === store.pendingLinkSourceId)
  if (!srcEnt) return null
  const [tx, ty, zoom] = flowStore.transform
  const sx = (srcEnt.position.x + 132) * zoom + tx
  const sy = (srcEnt.position.y + 42) * zoom + ty
  return {
    x1: Math.round(sx),
    y1: Math.round(sy),
    x2: Math.round(linkCursorScreen.value.x),
    y2: Math.round(linkCursorScreen.value.y),
  }
})

const activeEdgePopover = computed(() => {
  const relId = store.activeEdgePopoverId
  if (!relId) return null
  const rel = store.activeProject.relationships.find((r) => r.id === relId)
  if (!rel) return null

  const pillEl =
    typeof document !== 'undefined'
      ? document.querySelector<HTMLElement>(`[data-edge-pill-id="${rel.id}"]`)
      : null
  if (pillEl) {
    const r = pillEl.getBoundingClientRect()
    return {
      relationship: rel,
      position: {
        x: Math.min(Math.max(12, r.left + r.width / 2 - 128), window.innerWidth - 320),
        y: Math.min(Math.max(56, r.bottom + 8), window.innerHeight - 250),
      },
    }
  }

  const src = store.activeProject.entities.find((e) => e.id === rel.sourceEntityId)
  const tgt = store.activeProject.entities.find((e) => e.id === rel.targetEntityId)
  const [tx, ty, zoom] = flowStore.transform
  const rootRect = canvasRootRef.value?.getBoundingClientRect()
  const mx = (((src?.position.x ?? 200) + (tgt?.position.x ?? 400)) / 2 + 132) * zoom + tx
  const my = (((src?.position.y ?? 200) + (tgt?.position.y ?? 200)) / 2 + 60) * zoom + ty
  return {
    relationship: rel,
    position: {
      x: Math.min(Math.max(12, (rootRect?.left ?? 0) + mx - 128), window.innerWidth - 320),
      y: Math.min(Math.max(56, (rootRect?.top ?? 0) + my + 12), window.innerHeight - 250),
    },
  }
})
</script>

<template>
  <div
    ref="canvasRootRef"
    data-testid="canvas-root"
    class="relative h-full w-full"
    :class="[
      store.canvasInteractionMode === 'link' ? 'forge-link-active cursor-crosshair' : '',
      store.canvasInteractionMode === 'move' ? 'cursor-grab active:cursor-grabbing' : '',
    ]"
    style="background-color: var(--bg-canvas)"
    data-lenis-prevent
    @pointermove="handleCanvasPointerMove"
    @dblclick="handleCanvasDoubleClick"
    @dragover="handleCanvasDragOver"
    @drop="handleCanvasDrop"
  >
    <VueFlow
      v-model:nodes="nodes"
      v-model:edges="edges"
      :node-types="nodeTypes"
      :edge-types="edgeTypes"
      :aria-label-config="ariaLabelConfig"
      :connection-mode="ConnectionMode.Loose"
      :snap-to-grid="store.snapToGrid"
      :snap-grid="[16, 16]"
      :min-zoom="0.2"
      :max-zoom="2.0"
      :zoom-on-scroll="true"
      :zoom-on-double-click="false"
      :selection-on-drag="store.canvasInteractionMode === 'select'"
      :selection-mode="SelectionMode.Partial"
      selection-key-code="Shift"
      :pan-on-drag="store.canvasInteractionMode === 'move' ? true : [1]"
      pan-activation-key-code="Space"
      :fit-view-on-init="true"
      class="h-full w-full"
    >
      <Background :pattern-color="gridDotColor" :gap="16" :size="1.4" />
      <MiniMap
        v-if="showMinimap"
        pannable
        zoomable
        :node-color="miniMapNodeColor"
        :node-stroke-color="miniMapNodeStrokeColor"
        :node-border-radius="4"
        :mask-color="store.theme === 'dark' ? 'rgba(0, 0, 0, 0.72)' : 'rgba(250, 250, 252, 0.65)'"
        style="width: 176px; height: 112px"
        data-testid="canvas-minimap"
      />
    </VueFlow>

    <!-- One-Click Link Mode Cursor Preview Wire -->
    <svg
      v-if="linkWireCoords"
      class="pointer-events-none absolute inset-0 z-25 h-full w-full"
      aria-hidden="true"
    >
      <line
        :x1="linkWireCoords.x1"
        :y1="linkWireCoords.y1"
        :x2="linkWireCoords.x2"
        :y2="linkWireCoords.y2"
        stroke="var(--accent-purple)"
        stroke-width="2.5"
        stroke-dasharray="6 4"
      />
    </svg>

    <!-- Magnetic Alignment Guides Overlay -->
    <div class="pointer-events-none absolute inset-0 z-30 overflow-hidden" aria-hidden="true">
      <div
        v-for="guide in alignmentOverlayLines"
        :key="guide.key"
        class="absolute"
        :style="{
          ...guide.style,
          backgroundColor: 'var(--accent-blue)',
          boxShadow: '0 0 8px var(--accent-blue)',
        }"
      />
    </div>

    <!-- Minimal Bottom-Left Zoom / Fit / Map Capsule -->
    <div
      class="absolute bottom-3 left-3 z-20 inline-flex items-center gap-0.5 rounded-full border px-1.5 py-1"
      style="
        background-color: var(--bg-canvas);
        border-color: var(--border-hairline);
        box-shadow: var(--shadow-card);
      "
      data-testid="bottom-zoom-capsule"
    >
      <button
        type="button"
        class="flex h-6 w-6 items-center justify-center rounded-full hover:bg-[var(--bg-hover)]"
        aria-label="Zoom out"
        @click="zoomOut({ duration: 120 })"
      >
        <Minus class="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <button
        type="button"
        class="h-6 min-w-10 rounded-full px-1.5 font-mono text-[11px] font-semibold hover:bg-[var(--bg-hover)]"
        :aria-label="`${zoomPercent}% zoom — Reset to 100%`"
        @click="zoomTo(1, { duration: 120 })"
      >
        {{ zoomPercent }}%
      </button>
      <button
        type="button"
        class="flex h-6 w-6 items-center justify-center rounded-full hover:bg-[var(--bg-hover)]"
        aria-label="Zoom in"
        @click="zoomIn({ duration: 120 })"
      >
        <Plus class="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      <div class="mx-0.5 h-3.5 w-px" style="background-color: var(--border-hairline)" aria-hidden="true" />

      <button
        type="button"
        class="inline-flex h-6 items-center gap-1 rounded-full px-2 text-[11px] font-medium hover:bg-[var(--bg-hover)]"
        aria-label="Fit schema to view"
        @click="fitView({ padding: 0.16, duration: 150 })"
      >
        <Maximize2 class="h-3 w-3" aria-hidden="true" />
        <span>Fit</span>
      </button>

      <div class="mx-0.5 h-3.5 w-px" style="background-color: var(--border-hairline)" aria-hidden="true" />

      <button
        type="button"
        class="inline-flex h-6 items-center gap-1 rounded-full px-2 text-[11px] font-medium hover:bg-[var(--bg-hover)]"
        :style="{
          color: store.alwaysShowMinimap ? 'var(--accent-purple)' : 'var(--text-secondary)',
        }"
        aria-label="Map — Toggle minimap visibility"
        :aria-pressed="store.alwaysShowMinimap"
        @click="store.toggleAlwaysShowMinimap()"
      >
        <MapIcon class="h-3 w-3" aria-hidden="true" />
        <span>Map</span>
      </button>
    </div>

    <!-- Compact Floating Edge Popover -->
    <EdgeQuickPopover
      v-if="activeEdgePopover"
      :relationship="activeEdgePopover.relationship"
      :position="activeEdgePopover.position"
    />

    <!-- Drop-Connection-on-Empty-Canvas Popover -->
    <div
      v-if="dropConnectPopover.open"
      class="fixed z-40 w-56 rounded-xl border p-2 shadow-lg"
      data-testid="drop-connect-popover"
      :style="{
        left: `${dropConnectPopover.screenX}px`,
        top: `${dropConnectPopover.screenY}px`,
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--accent-blue)',
        color: 'var(--text-primary)',
        boxShadow: 'var(--shadow-elevated)',
      }"
    >
      <p class="px-1.5 pb-1.5 text-[11px] font-medium" style="color: var(--text-secondary)">
        Drop target empty:
      </p>
      <div class="flex flex-col gap-1">
        <button
          type="button"
          class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold"
          style="background-color: var(--accent-primary); color: var(--accent-primary-fg)"
          @click="handleCreateConnectedTable"
        >
          <Plus class="h-3.5 w-3.5" aria-hidden="true" />
          <span>Create Connected Table</span>
        </button>
        <button
          type="button"
          class="flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs"
          style="border-color: var(--border-hairline); color: var(--text-secondary)"
          @click="handleCancelDropConnect"
        >
          <X class="h-3.5 w-3.5" aria-hidden="true" />
          <span>Cancel</span>
        </button>
      </div>
    </div>

    <!-- Right-Click Scoped Context Menu (canvas / table / column / edge) -->
    <CanvasContextMenu
      :open="contextMenuState.open || Boolean(store.contextMenuRequest)"
      :screen-position="
        store.contextMenuRequest
          ? { x: store.contextMenuRequest.screenX, y: store.contextMenuRequest.screenY }
          : contextMenuState.screenPosition
      "
      :flow-position="store.contextMenuRequest?.flowPosition ?? contextMenuState.flowPosition"
      :can-paste="Boolean(store.clipboardPayload)"
      :target-kind="store.contextMenuRequest?.targetKind ?? 'canvas'"
      :entity-id="store.contextMenuRequest?.entityId"
      :attribute-id="store.contextMenuRequest?.attributeId"
      :relationship-id="store.contextMenuRequest?.relationshipId"
      @close="contextMenuState.open = false; store.closeContextMenu()"
      @add-strong-table="(pos) => store.addEntity({ entityType: 'strong', position: pos })"
      @add-weak-table="(pos) => store.addEntity({ entityType: 'weak', position: pos })"
      @add-group="(pos) => store.addGroup({ position: pos })"
      @add-note="(pos) => store.addNote({ position: pos })"
      @paste="() => store.pasteClipboard()"
      @auto-layout="() => store.runAutoLayout(store.layoutDirection)"
      @fit-view="() => fitView({ padding: 0.16 })"
    />

    <!-- Plain-Language Undo Toast (live region) -->
    <div
      v-if="store.undoToast"
      class="fixed bottom-14 left-1/2 z-40 inline-flex -translate-x-1/2 items-center gap-3 rounded-full border px-4 py-2 text-xs font-medium shadow-lg"
      role="status"
      aria-live="polite"
      data-testid="undo-toast"
      style="
        background-color: var(--bg-surface);
        border-color: var(--border-strong);
        color: var(--text-primary);
        box-shadow: var(--shadow-elevated);
      "
    >
      <span>{{ store.undoToast.message }}</span>
      <button
        v-if="store.undoToast.canUndo"
        type="button"
        class="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
        style="background-color: var(--accent-primary); color: var(--accent-primary-fg)"
        data-testid="undo-toast-btn"
        @click="store.undo(); store.dismissUndoToast()"
      >
        Undo
      </button>
      <button
        type="button"
        class="flex h-5 w-5 items-center justify-center rounded-full hover:bg-[var(--bg-hover)]"
        aria-label="Dismiss notification"
        @click="store.dismissUndoToast()"
      >
        <X class="h-3 w-3" aria-hidden="true" />
      </button>
    </div>

    <!-- Blank Canvas Dismissible Onboarding Card -->
    <div
      v-if="isBlankCanvas && !dismissBlankHint"
      class="pointer-events-none absolute top-1/2 left-1/2 z-10 w-80 -translate-x-1/2 -translate-y-1/2 rounded-2xl border p-4"
      data-testid="blank-canvas-card"
      style="
        background-color: var(--bg-surface);
        border-color: var(--border-hairline);
        color: var(--text-primary);
        box-shadow: var(--shadow-elevated);
      "
    >
      <div class="flex items-start justify-between gap-2">
        <div class="flex items-center gap-2 text-xs font-bold" style="color: var(--accent-blue)">
          
          <span>Start from a blank canvas</span>
        </div>
        <button
          type="button"
          class="pointer-events-auto flex h-6 w-6 items-center justify-center rounded"
          aria-label="Dismiss blank canvas hint"
          @click="dismissBlankHint = true"
        >
          <X class="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
      <p class="mt-2 text-xs leading-relaxed" style="color: var(--text-secondary)">
        Double-click anywhere or click below to create your first table.
      </p>
      <div class="mt-3 flex flex-col gap-2">
        <button
          type="button"
          class="pointer-events-auto flex w-full items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
          style="background-color: var(--cta-bg); color: var(--cta-fg)"
          data-testid="blank-new-table-btn"
          @click="store.addEntity({ entityType: 'strong', autoRename: true })"
        >
          <span>+ New Table</span>
        </button>
        <button
          type="button"
          class="pointer-events-auto flex w-full items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
          data-testid="blank-browse-templates-btn"
          @click="store.isTemplateGalleryOpen = true"
        >
          <Layers class="h-3.5 w-3.5" aria-hidden="true" />
          <span>Browse Templates</span>
        </button>
        <button
          type="button"
          class="pointer-events-auto flex w-full items-center justify-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--bg-hover)]"
          style="color: var(--accent-purple)"
          data-testid="blank-open-tutorial-btn"
          @click="store.openTutorial()"
        >
          <Sparkles class="h-3 w-3" aria-hidden="true" />
          <span>Open Interactive Tutorial</span>
        </button>
      </div>
    </div>

    <!-- Link Mode Active Banner or Dismissible First-Run Shortcut Chip -->
    <div
      v-if="store.canvasInteractionMode === 'link'"
      class="absolute bottom-3 left-1/2 z-20 inline-flex -translate-x-1/2 items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium"
      style="
        background-color: var(--bg-surface);
        border-color: var(--accent-purple);
        color: var(--text-primary);
      "
      data-testid="link-mode-hint"
    >
      <span>
        {{
          store.pendingLinkSourceId
            ? 'Click the Target Table to connect (Esc to cancel)'
            : 'Click a Source Table to start linking (Esc to cancel)'
        }}
      </span>
    </div>
    <div
      v-else-if="!store.shortcutHintDismissed"
      class="absolute bottom-3 left-1/2 z-20 hidden -translate-x-1/2 items-center gap-2 rounded-full border px-3 py-1 text-[11px] lg:inline-flex"
      style="
        background-color: color-mix(in srgb, var(--bg-surface) 90%, transparent);
        border-color: var(--border-hairline);
        color: var(--text-secondary);
      "
      data-testid="shortcut-hint-chip"
    >
      <span>Scroll to zoom · Drag canvas to pan · C to link · Double-click to add table</span>
      <button
        type="button"
        class="flex h-6 w-6 items-center justify-center rounded-full hover:bg-[var(--bg-hover)]"
        aria-label="Dismiss navigation hint"
        @click="store.dismissShortcutHint()"
      >
        <X class="h-3 w-3" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>
