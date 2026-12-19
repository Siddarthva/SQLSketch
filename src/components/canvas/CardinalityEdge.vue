<script setup lang="ts">
import { AlertCircle, AlertTriangle } from '@lucide/vue'
import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, Position } from '@xyflow/vue'
import { computed, ref } from 'vue'
import type { CardinalityEdgeData, CrowFootMarker } from '@/core/canvasProjection'
import { useSchemaStore } from '@/stores/schemaStore'

const props = defineProps<{
  id: string
  sourceX: number
  sourceY: number
  targetX: number
  targetY: number
  sourcePosition: Position
  targetPosition: Position
  data?: CardinalityEdgeData
  selected?: boolean
}>()

const store = useSchemaStore()
const isHovered = ref(false)

const pathResult = computed(() =>
  getSmoothStepPath({
    sourceX: props.sourceX,
    sourceY: props.sourceY,
    sourcePosition: props.sourcePosition,
    targetX: props.targetX,
    targetY: props.targetY,
    targetPosition: props.targetPosition,
    borderRadius: 12,
  }),
)

const strokeColor = computed(() => {
  if ((props.data?.errorCount ?? 0) > 0) return 'var(--accent-error)'
  return props.data?.accentColor ?? 'var(--accent-blue)'
})

const pillPos = computed(() => ({
  x: pathResult.value[1] + (props.data?.labelOffset.x ?? 0),
  y: pathResult.value[2] + (props.data?.labelOffset.y ?? 0),
}))

function markerAngle(pos: Position): number {
  switch (pos) {
    case Position.Left:
      return 180
    case Position.Right:
      return 0
    case Position.Top:
      return 270
    case Position.Bottom:
      return 90
  }
}

function isMany(marker: CrowFootMarker): boolean {
  return marker === 'many-mandatory' || marker === 'many-optional'
}

function isOptional(marker: CrowFootMarker): boolean {
  return marker === 'one-optional' || marker === 'many-optional'
}

function handlePillClick(event: MouseEvent) {
  event.stopPropagation()
  store.openEdgePopover(props.id)
}

function handleEdgeValidationClick(event: MouseEvent) {
  event.stopPropagation()
  store.selectEdge(props.id, false)
  store.openValidationForEntity(props.data?.relationship.sourceEntityId ?? null)
}
</script>

<template>
  <g
    :class="data?.isDimmed ? 'opacity-20' : 'opacity-100'"
    @mouseenter="isHovered = true"
    @mouseleave="isHovered = false"
  >
    <BaseEdge
      :id="id"
      :path="pathResult[0]"
      :style="{
        stroke: strokeColor,
        strokeWidth: selected || isHovered || data?.isHighlighted ? 2.8 : 1.8,
        filter:
          selected || isHovered || data?.isHighlighted
            ? `drop-shadow(0 0 6px ${strokeColor})`
            : undefined,
      }"
    />

    <!-- Crow's Foot SVG Markers at card boundary -->
    <template v-if="data">
      <g
        :transform="`translate(${sourceX}, ${sourceY}) rotate(${markerAngle(sourcePosition)})`"
        fill="none"
        :stroke="strokeColor"
        stroke-width="2"
        stroke-linecap="round"
      >
        <template v-if="isMany(data.sourceCrowFoot)">
          <line x1="0" y1="-6" x2="10" y2="0" />
          <line x1="0" y1="6" x2="10" y2="0" />
          <line x1="0" y1="0" x2="10" y2="0" />
        </template>
        <line v-else x1="7" y1="-6" x2="7" y2="6" />
        <circle
          v-if="isOptional(data.sourceCrowFoot)"
          cx="14"
          cy="0"
          r="3.2"
          fill="var(--bg-canvas)"
        />
        <line v-else x1="12" y1="-6" x2="12" y2="6" />
      </g>

      <g
        :transform="`translate(${targetX}, ${targetY}) rotate(${markerAngle(targetPosition)})`"
        fill="none"
        :stroke="strokeColor"
        stroke-width="2"
        stroke-linecap="round"
      >
        <template v-if="isMany(data.targetCrowFoot)">
          <line x1="0" y1="-6" x2="10" y2="0" />
          <line x1="0" y1="6" x2="10" y2="0" />
          <line x1="0" y1="0" x2="10" y2="0" />
        </template>
        <line v-else x1="7" y1="-6" x2="7" y2="6" />
        <circle
          v-if="isOptional(data.targetCrowFoot)"
          cx="14"
          cy="0"
          r="3.2"
          fill="var(--bg-canvas)"
        />
        <line v-else x1="12" y1="-6" x2="12" y2="6" />
      </g>
    </template>

    <EdgeLabelRenderer>
      <!-- Single Clean Opaque Pill (no duplicate stacked hover tooltip) -->
      <div
        v-if="data"
        class="nodrag nopan pointer-events-auto absolute flex -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold"
        :data-edge-pill-id="id"
        :style="{
          left: `${pillPos.x}px`,
          top: `${pillPos.y}px`,
          zIndex: selected || isHovered ? 40 : 15,
          backgroundColor: 'var(--bg-canvas)',
          borderColor: selected || isHovered ? strokeColor : 'var(--border-hairline)',
          color: 'var(--text-primary)',
          boxShadow: 'var(--shadow-elevated)',
        }"
        :title="`${data.sourceEntityName} → ${data.targetEntityName} (${data.relationship.cardinality})`"
        @click="handlePillClick"
        @contextmenu.prevent.stop="
          store.openContextMenu({
            targetKind: 'edge',
            screenX: $event.clientX,
            screenY: $event.clientY,
            flowPosition: pillPos,
            relationshipId: data.relationship.id,
          })
        "
      >
        <span :style="{ color: strokeColor }">{{ data.relationship.cardinality }}</span>
        <span class="text-[10.5px] font-medium" style="color: var(--text-primary)">
          {{ data.relationship.name }}
        </span>
        <span
          v-if="data.roleLabel"
          class="text-[10px] italic"
          style="color: var(--text-secondary)"
        >
          ({{ data.roleLabel }})
        </span>
        <button
          v-if="data.errorCount > 0 || data.warningCount > 0"
          type="button"
          class="-my-0.5 -mr-1 inline-flex h-6 min-w-6 items-center justify-center rounded-full"
          :style="{
            color: data.errorCount > 0 ? 'var(--accent-error)' : 'var(--accent-warning)',
          }"
          :aria-label="`${data.errorCount + data.warningCount} validation issues on relationship ${data.relationship.name}`"
          @click="handleEdgeValidationClick"
        >
          <AlertCircle v-if="data.errorCount > 0" class="h-3 w-3" aria-hidden="true" />
          <AlertTriangle v-else class="h-3 w-3" aria-hidden="true" />
        </button>
      </div>
    </EdgeLabelRenderer>
  </g>
</template>
