<script setup lang="ts">
import {
  NodeResizeControl,
  ResizeControlVariant,
  type ResizeDragEvent,
  type ResizeParamsWithDirection,
  type ShouldResize,
} from '@xyflow/vue'
import { computed } from 'vue'
import type { GroupNodeData } from '@/core/canvasProjection'
import { computeGroupMinimumBounds } from '@/core/groupGeometry'
import { useSchemaStore } from '@/stores/schemaStore'

const props = defineProps<{
  id: string
  data: GroupNodeData
  selected?: boolean
}>()

const store = useSchemaStore()

const EDGE_POSITIONS = ['top', 'right', 'bottom', 'left'] as const
const HANDLE_POSITIONS = [
  'top-left',
  'top',
  'top-right',
  'right',
  'bottom-right',
  'bottom',
  'bottom-left',
  'left',
] as const

const minBounds = computed(() =>
  computeGroupMinimumBounds(
    props.id,
    store.activeProject.entities,
    store.activeProject.attributes,
  ),
)

const shouldAllowResize: ShouldResize = (_event, params) => {
  if (params.width < minBounds.value.minWidth || params.height < minBounds.value.minHeight) {
    return false
  }
  const enc = minBounds.value.enclosedRect
  if (!enc) return true
  return (
    params.x <= enc.minX + 1 &&
    params.y <= enc.minY + 1 &&
    params.x + params.width >= enc.maxX - 1 &&
    params.y + params.height >= enc.maxY - 1
  )
}

function handleResizeStart() {
  store.beginGroupResize(props.id)
}

function handleResizeEnd(payload: { event: ResizeDragEvent; params: ResizeParamsWithDirection }) {
  const { params } = payload
  store.commitGroupResize(props.id, {
    x: params.x,
    y: params.y,
    width: params.width,
    height: params.height,
  })
}
</script>

<template>
  <div
    class="forge-group-node relative h-full w-full rounded-2xl border border-dashed px-8 pt-3 pb-4 transition-opacity duration-150"
    :class="[
      selected ? 'is-selected' : '',
      data.isDimmed ? 'opacity-25' : 'opacity-100',
    ]"
    :style="{
      borderColor: selected ? 'var(--accent-blue)' : 'var(--border-strong)',
      backgroundColor: 'var(--bg-group)',
    }"
    :data-testid="`group-node-${id}`"
  >
    <!-- 4 Edge Resize Lines (wide invisible hit targets via CSS) -->
    <NodeResizeControl
      v-for="edgePos in EDGE_POSITIONS"
      :key="`line-${edgePos}`"
      :node-id="id"
      :position="edgePos"
      :variant="ResizeControlVariant.Line"
      :min-width="minBounds.minWidth"
      :min-height="minBounds.minHeight"
      :should-resize="shouldAllowResize"
      color="var(--accent-blue)"
      class="forge-group-resize-line nopan"
      @resize-start="handleResizeStart"
      @resize-end="handleResizeEnd"
    />

    <!-- 8-Point Resize Handles (4 Corners + 4 Edge Midpoints) -->
    <NodeResizeControl
      v-for="handlePos in HANDLE_POSITIONS"
      :key="`handle-${handlePos}`"
      :node-id="id"
      :position="handlePos"
      :variant="ResizeControlVariant.Handle"
      :min-width="minBounds.minWidth"
      :min-height="minBounds.minHeight"
      :should-resize="shouldAllowResize"
      class="forge-group-resize-handle nopan"
      :data-testid="`group-resize-handle-${handlePos}`"
      @resize-start="handleResizeStart"
      @resize-end="handleResizeEnd"
    />

    <div class="flex flex-wrap items-center justify-between gap-2">
      <div
        class="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold"
        style="
          background-color: var(--bg-surface);
          border-color: var(--border-hairline);
          color: var(--text-primary);
        "
      >
        <span
          class="h-2.5 w-2.5 rounded-full"
          :style="{ backgroundColor: data.group.color || 'var(--accent-blue)' }"
          aria-hidden="true"
        />
        <span>{{ data.group.name }}</span>
      </div>

      <span
        class="rounded-full border px-2 py-0.5 font-mono text-[9.5px]"
        style="
          background-color: var(--bg-surface);
          border-color: var(--border-hairline);
          color: var(--text-secondary);
        "
        data-testid="group-section-badge"
      >
        Layout &amp; SQL section only
      </span>
    </div>
  </div>
</template>
