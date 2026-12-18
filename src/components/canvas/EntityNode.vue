<script setup lang="ts">
import { AlertCircle, AlertTriangle, Link2, Plus, Table2 } from '@lucide/vue'
import { Handle, Position } from '@xyflow/vue'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import type { EntityNodeData, ProjectedAttributeRow } from '@/core/canvasProjection'
import { useSchemaStore } from '@/stores/schemaStore'

const props = defineProps<{
  id: string
  data: EntityNodeData
  selected?: boolean
}>()

const store = useSchemaStore()

const isEditingName = ref(false)
const nameDraft = ref('')
const nameInputRef = ref<HTMLInputElement | null>(null)
const isDragOverMove = ref(false)
const dragOverRowId = ref<string | null>(null)

const badgeSummaryTitle = computed(() => {
  if (props.data.diagnostics.length === 0) return ''
  return props.data.diagnostics
    .slice(0, 3)
    .map((d) => `• ${d.message}`)
    .join('\n')
})

const validationCount = computed(() => props.data.errorCount + props.data.warningCount)
const isConnectionTarget = computed(() => store.connectionHoverEntityId === props.data.entity.id)
const isPendingLinkSource = computed(() => store.pendingLinkSourceId === props.data.entity.id)

function focusRenameInput(attempt = 0) {
  void nextTick().then(() => {
    const el = nameInputRef.value
    if (!el || !isEditingName.value) return
    const style = typeof window !== 'undefined' ? window.getComputedStyle(el) : null
    if (style && (style.visibility === 'hidden' || el.offsetParent === null) && attempt < 15) {
      window.setTimeout(() => focusRenameInput(attempt + 1), 30)
      return
    }
    el.focus()
    el.select()
    if (typeof document !== 'undefined' && document.activeElement !== el && attempt < 15) {
      window.setTimeout(() => focusRenameInput(attempt + 1), 30)
    }
  })
}

function handleNodeRootDragStart(event: DragEvent) {
  const target = event.target as HTMLElement | null
  if (!target?.closest('[data-attr-row="true"]')) {
    event.preventDefault()
  }
}

function startRename() {
  if (props.data.isDerivedTablePreview) return
  nameDraft.value = props.data.entity.name
  isEditingName.value = true
  focusRenameInput()
}

onMounted(() => {
  if (store.newlyCreatedEntityId === props.data.entity.id && !props.data.isDerivedTablePreview) {
    startRename()
  }
})

watch(
  () => store.newlyCreatedEntityId,
  (createdId) => {
    if (createdId && createdId === props.data.entity.id && !props.data.isDerivedTablePreview) {
      startRename()
    }
  },
)

function commitRename() {
  const trimmed = nameDraft.value.trim()
  if (trimmed && trimmed !== props.data.entity.name) {
    store.updateEntity(props.data.entity.id, { name: trimmed })
  }
  isEditingName.value = false
  if (store.newlyCreatedEntityId === props.data.entity.id) {
    store.clearNewlyCreatedEntity()
  }
}

function cancelRename() {
  isEditingName.value = false
  if (store.newlyCreatedEntityId === props.data.entity.id) {
    store.clearNewlyCreatedEntity()
  }
}

function handleBodyDoubleClick() {
  if (props.data.isDerivedTablePreview) return
  store.selectNode(props.data.entity.id, true)
}

function handleAddColumn() {
  if (props.data.isDerivedTablePreview) return
  store.addAttribute(props.data.entity.id)
}

function handleRowClick(row: ProjectedAttributeRow) {
  if (store.canvasInteractionMode === 'link') return
  if (props.data.isDerivedTablePreview) {
    const matchRel = props.data.entity.id.replace(/^derived_junction_/, '')
    if (matchRel) {
      store.openEdgePopover(matchRel)
    }
    return
  }
  if (row.isVirtualFk && row.fkRelationshipId) {
    store.openEdgePopover(row.fkRelationshipId)
    return
  }
  store.selectAttribute(row.id, true)
}

function handleOpenValidation(event: MouseEvent) {
  event.stopPropagation()
  store.openValidationForEntity(props.data.entity.id)
}

function handleAttrDragStart(event: DragEvent, row: ProjectedAttributeRow) {
  if (props.data.isDerivedTablePreview || row.isVirtualFk || !event.dataTransfer) return
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData(
    'application/x-forgeer-attr',
    JSON.stringify({ attrId: row.id, entityId: props.data.entity.id }),
  )
}

function parseDragPayload(event: DragEvent): { attrId: string; entityId: string } | null {
  const raw = event.dataTransfer?.getData('application/x-forgeer-attr')
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<{ attrId: string; entityId: string }>
    if (parsed.attrId && parsed.entityId) {
      return { attrId: parsed.attrId, entityId: parsed.entityId }
    }
  } catch {
    return { attrId: raw, entityId: '' }
  }
  return null
}

function handleCardDragOver(event: DragEvent) {
  if (props.data.isDerivedTablePreview) return
  if (!event.dataTransfer?.types.includes('application/x-forgeer-attr')) return
  event.preventDefault()
  event.dataTransfer.dropEffect = 'move'
  isDragOverMove.value = true
}

function handleCardDragLeave() {
  isDragOverMove.value = false
  dragOverRowId.value = null
}

function handleCardDrop(event: DragEvent) {
  isDragOverMove.value = false
  dragOverRowId.value = null
  if (props.data.isDerivedTablePreview) return
  const payload = parseDragPayload(event)
  if (payload && payload.entityId !== props.data.entity.id) {
    event.preventDefault()
    store.moveAttributeToEntity(payload.attrId, props.data.entity.id)
  }
}

function handleRowDragOver(event: DragEvent, row: ProjectedAttributeRow) {
  if (props.data.isDerivedTablePreview || row.isVirtualFk) return
  if (!event.dataTransfer?.types.includes('application/x-forgeer-attr')) return
  event.preventDefault()
  event.dataTransfer.dropEffect = 'move'
  dragOverRowId.value = row.id
}

function handleRowDrop(event: DragEvent, targetRow: ProjectedAttributeRow) {
  isDragOverMove.value = false
  dragOverRowId.value = null
  if (props.data.isDerivedTablePreview || targetRow.isVirtualFk) return
  const payload = parseDragPayload(event)
  if (!payload) return
  event.preventDefault()
  event.stopPropagation()

  if (payload.entityId === props.data.entity.id) {
    const targetIdx = props.data.attributes.findIndex((a) => a.id === targetRow.id)
    if (targetIdx >= 0 && payload.attrId !== targetRow.id) {
      store.reorderAttributeToIndex(props.data.entity.id, payload.attrId, targetIdx)
    }
  } else {
    store.moveAttributeToEntity(payload.attrId, props.data.entity.id)
  }
}
</script>

<template>
  <div
    class="forge-entity-group group relative select-none transition-opacity duration-150"
    :class="[
      data.isDimmed ? 'opacity-25' : 'opacity-100',
      selected || data.isFocused || isConnectionTarget || isPendingLinkSource ? 'is-selected' : '',
    ]"
    draggable="false"
    :data-testid="`entity-node-${data.entity.id}`"
    @dragstart="handleNodeRootDragStart"
  >
    <!-- On-card Validation Marker Badge -->
    <button
      v-if="validationCount > 0"
      type="button"
      class="nodrag nopan absolute -right-2 -top-2 z-20 inline-flex h-6 min-w-6 items-center justify-center gap-1 rounded-full border px-1.5 font-mono text-[10px] font-bold shadow-sm"
      :style="{
        backgroundColor: 'var(--bg-surface)',
        borderColor: data.errorCount > 0 ? 'var(--accent-error)' : 'var(--accent-warning)',
        color: data.errorCount > 0 ? 'var(--accent-error)' : 'var(--accent-warning)',
      }"
      :title="badgeSummaryTitle"
      :aria-label="`${validationCount} schema validation issues on ${data.entity.name}`"
      :data-testid="`entity-validation-badge-${data.entity.id}`"
      @click="handleOpenValidation"
    >
      <AlertCircle v-if="data.errorCount > 0" class="h-3 w-3 shrink-0" aria-hidden="true" />
      <AlertTriangle v-else class="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{{ validationCount }}</span>
    </button>

    <div
      class="w-[264px] overflow-hidden rounded-xl border"
      :class="data.isDerivedTablePreview ? 'border-dashed' : ''"
      :style="{
        backgroundColor: 'var(--bg-surface)',
        borderColor:
          isDragOverMove || isConnectionTarget
            ? 'var(--accent-purple)'
            : data.isHighlighted
              ? 'var(--accent-purple)'
              : isPendingLinkSource || selected || data.isFocused
                ? 'var(--accent-blue)'
                : data.entity.isWeak || data.isDerivedTablePreview
                  ? 'var(--accent-purple)'
                  : 'var(--border-hairline)',
        boxShadow:
          isConnectionTarget || data.isHighlighted
            ? '0 0 0 2px var(--accent-purple), 0 0 20px color-mix(in srgb, var(--accent-purple) 38%, transparent)'
            : isPendingLinkSource || selected || data.isFocused
              ? '0 0 0 1.5px var(--accent-blue), var(--shadow-elevated)'
              : 'var(--shadow-card)',
      }"
      @dragover="handleCardDragOver"
      @dragleave="handleCardDragLeave"
      @drop="handleCardDrop"
    >
      <!-- Table Header -->
      <div
        class="flex items-center justify-between gap-2 border-b px-3 py-2"
        style="
          background-color: var(--bg-elevated);
          border-color: var(--border-hairline);
        "
        @dblclick.stop="startRename"
      >
        <div class="flex min-w-0 flex-1 items-center gap-2">
          <Table2
            class="h-3.5 w-3.5 shrink-0"
            :style="{
              color:
                data.entity.isWeak || data.isDerivedTablePreview
                  ? 'var(--accent-purple)'
                  : 'var(--accent-blue)',
            }"
            aria-hidden="true"
          />
          <input
            v-if="isEditingName"
            ref="nameInputRef"
            v-model="nameDraft"
            type="text"
            aria-label="Entity table name"
            class="nodrag nopan w-full rounded border px-1.5 py-0.5 font-mono text-xs font-bold focus:outline-none"
            style="
              background-color: var(--bg-surface);
              border-color: var(--accent-blue);
              color: var(--text-primary);
            "
            @blur="commitRename"
            @keydown.enter.prevent="commitRename"
            @keydown.escape.prevent="cancelRename"
          />
          <div v-else class="min-w-0 flex-1">
            <span
              class="block truncate font-mono text-xs font-bold"
              style="color: var(--text-primary)"
              :title="`${data.entity.name} (double-click to rename)`"
            >
              {{ data.entity.name }}
            </span>
          </div>
        </div>

        <div class="flex items-center gap-1">
          <span
            v-if="data.isDerivedTablePreview"
            class="rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold"
            style="
              background-color: var(--bg-surface);
              border-color: var(--accent-purple);
              color: var(--accent-purple);
            "
            :title="data.derivedSourceLabel"
          >
            AUTO JUNCTION
          </span>
          <span
            v-else-if="data.entity.isWeak"
            class="rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold"
            style="
              background-color: var(--bg-surface);
              border-color: var(--accent-purple);
              color: var(--accent-purple);
            "
          >
            WEAK
          </span>
          <button
            v-if="!data.isDerivedTablePreview"
            type="button"
            class="nodrag nopan flex h-6 w-6 shrink-0 items-center justify-center rounded border opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 hover:opacity-100"
            style="
              background-color: var(--bg-surface);
              border-color: var(--border-hairline);
              color: var(--text-primary);
            "
            title="Add column"
            :aria-label="`Add column to ${data.entity.name}`"
            @click.stop="handleAddColumn"
          >
            <Plus class="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      </div>

function handleAddColumn() {
  if (props.data.isDerivedTablePreview) return
  store.addAttribute(props.data.entity.id)
}

      <!-- Column Rows (slim scannable visual hierarchy) -->
      <div class="divide-y" style="border-color: var(--border-hairline)" @dblclick.stop="handleBodyDoubleClick">
        <div
          v-for="row in data.rows"
          :key="row.id"
          data-attr-row="true"
          :draggable="!data.isDerivedTablePreview && !row.isVirtualFk"
          class="nodrag flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
          :style="{
            backgroundColor:
              data.highlightedColumnId === row.id
                ? 'color-mix(in srgb, var(--accent-purple) 18%, var(--bg-surface))'
                : store.selectedAttributeId === row.id
                  ? 'var(--bg-hover)'
                  : 'transparent',
            borderColor: 'var(--border-hairline)',
            boxShadow:
              dragOverRowId === row.id
                ? 'inset 0 2px 0 var(--accent-blue)'
                : undefined,
          }"
          :title="row.fkTargetLabel ? `Foreign Key → ${row.fkTargetLabel}` : undefined"
          @click.stop="handleRowClick(row)"
          @dragstart="handleAttrDragStart($event, row)"
          @dragover="handleRowDragOver($event, row)"
          @drop="handleRowDrop($event, row)"
        >
          <span class="flex min-w-0 items-center gap-1.5">
            <span
              v-if="row.isPrimaryKey"
              class="shrink-0 rounded border px-1 font-mono text-[9.5px] font-bold"
              style="
                background-color: var(--bg-elevated);
                border-color: var(--accent-blue);
                color: var(--accent-blue);
              "
            >
              PK
            </span>
            <span
              v-else-if="row.isPartialKey"
              class="shrink-0 rounded border px-1 font-mono text-[9.5px] font-bold"
              style="
                background-color: var(--bg-elevated);
                border-color: var(--accent-purple);
                color: var(--accent-purple);
              "
            >
              PK*
            </span>
            <span
              v-if="row.isForeignKey"
              class="inline-flex shrink-0 items-center gap-0.5 rounded border px-1 font-mono text-[9.5px] font-bold"
              style="
                background-color: var(--bg-elevated);
                border-color: var(--accent-purple);
                color: var(--accent-purple);
              "
            >
              <Link2 class="h-2.5 w-2.5" aria-hidden="true" />
              FK
            </span>

            <span
              class="truncate font-mono font-medium"
              :class="{
                'underline decoration-solid': row.isPrimaryKey,
                'underline decoration-dashed': row.isPartialKey,
              }"
              :style="{
                color: row.isVirtualFk ? 'var(--accent-purple)' : 'var(--text-primary)',
              }"
            >
              {{ row.name }}
            </span>
          </span>

          <span class="shrink-0 font-mono text-[10.5px]" style="color: var(--text-secondary)">
            {{ row.kind === 'multivalued' ? `${row.dataType}[]` : row.dataType }}
          </span>
        </div>

        <div
          v-if="data.rows.length === 0"
          class="px-3 py-2 text-center text-[11px]"
          style="color: var(--text-secondary)"
        >
          No columns yet
        </div>
      </div>
    </div>

    <!-- Handles positioned 12px outside card edges with glowing + dots -->
    <Handle id="top" type="target" :position="Position.Top" class="forge-handle" draggable="false" @dragstart.prevent.stop>
      <span class="pointer-events-none text-[9px] font-bold leading-none" style="color: var(--neon-blue-fg)">+</span>
    </Handle>
    <Handle id="left" type="target" :position="Position.Left" class="forge-handle" draggable="false" @dragstart.prevent.stop>
      <span class="pointer-events-none text-[9px] font-bold leading-none" style="color: var(--neon-blue-fg)">+</span>
    </Handle>
    <Handle id="right" type="source" :position="Position.Right" class="forge-handle" draggable="false" @dragstart.prevent.stop>
      <span class="pointer-events-none text-[9px] font-bold leading-none" style="color: var(--neon-blue-fg)">+</span>
    </Handle>
    <Handle id="bottom" type="source" :position="Position.Bottom" class="forge-handle" draggable="false" @dragstart.prevent.stop>
      <span class="pointer-events-none text-[9px] font-bold leading-none" style="color: var(--neon-blue-fg)">+</span>
    </Handle>
  </div>
</template>
