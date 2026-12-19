<script setup lang="ts">
import {
  AlertCircle,
  AlertTriangle,
  Copy,
  GripVertical,
  Link2,
  Pencil,
  Plus,
  SlidersHorizontal,
  Table2,
  Trash2,
} from '@lucide/vue'
import { Handle, Position } from '@xyflow/vue'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import type { EntityNodeData, ProjectedAttributeRow } from '@/core/canvasProjection'
import { COMPACT_SQL_TYPES, type TypePickerPreset } from '@/core/columnShorthand'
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
const shorthandDraft = ref('')
const shorthandInputRef = ref<HTMLInputElement | null>(null)

// Inline column editing
const editingAttrId = ref<string | null>(null)
const attrNameDraft = ref('')
const attrNameInputRef = ref<HTMLInputElement[] | null>(null)
const typePickerAttrId = ref<string | null>(null)
const typeSearch = ref('')
const typeParam = ref('')
const typeSearchInputRef = ref<HTMLInputElement | null>(null)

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

const showMiniToolbar = computed(
  () =>
    Boolean(props.selected) &&
    !props.data.isDerivedTablePreview &&
    store.selectedNodeIds.length === 1 &&
    !isEditingName.value &&
    store.canvasInteractionMode !== 'link',
)

const filteredTypes = computed(() => {
  const q = typeSearch.value.trim().toLowerCase()
  if (!q) return COMPACT_SQL_TYPES
  return COMPACT_SQL_TYPES.filter(
    (t) => t.label.toLowerCase().includes(q) || t.baseType.toLowerCase().includes(q),
  )
})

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

watch(
  () => store.renameRequestEntityId,
  (reqId) => {
    if (reqId && reqId === props.data.entity.id && !props.data.isDerivedTablePreview) {
      startRename()
      store.clearRenameRequest()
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

function handleAddColumn() {
  if (props.data.isDerivedTablePreview) return
  store.addAttribute(props.data.entity.id)
}

function focusShorthandInput() {
  void nextTick().then(() => {
    shorthandInputRef.value?.focus()
  })
}

function handleShorthandSubmit() {
  if (props.data.isDerivedTablePreview) return
  const raw = shorthandDraft.value.trim()
  if (!raw) return
  store.addColumnFromShorthand(props.data.entity.id, raw)
  shorthandDraft.value = ''
  focusShorthandInput()
}

function startLinkFromEntity() {
  store.setCanvasInteractionMode('link')
  store.pendingLinkSourceId = props.data.entity.id
}

function handleDuplicateEntity() {
  if (props.data.isDerivedTablePreview) return
  store.duplicateEntity(props.data.entity.id, false)
}

function handleDeleteEntity() {
  if (props.data.isDerivedTablePreview) return
  store.deleteSelection([props.data.entity.id], [])
}

function handleOpenInspector() {
  store.selectNode(props.data.entity.id, true)
}

function handleHeaderContextMenu(event: MouseEvent) {
  if (props.data.isDerivedTablePreview) return
  event.preventDefault()
  event.stopPropagation()
  store.openContextMenu({
    targetKind: 'table',
    screenX: event.clientX,
    screenY: event.clientY,
    flowPosition: { x: props.data.entity.position.x, y: props.data.entity.position.y },
    entityId: props.data.entity.id,
  })
}

function handleRowContextMenu(event: MouseEvent, row: ProjectedAttributeRow) {
  if (props.data.isDerivedTablePreview || row.isVirtualFk) return
  event.preventDefault()
  event.stopPropagation()
  store.openContextMenu({
    targetKind: 'column',
    screenX: event.clientX,
    screenY: event.clientY,
    flowPosition: { x: props.data.entity.position.x, y: props.data.entity.position.y },
    entityId: props.data.entity.id,
    attributeId: row.id,
  })
}

function startInlineAttrRename(row: ProjectedAttributeRow) {
  if (props.data.isDerivedTablePreview || row.isVirtualFk) return
  typePickerAttrId.value = null
  editingAttrId.value = row.id
  attrNameDraft.value = row.name
  void nextTick().then(() => {
    const first = Array.isArray(attrNameInputRef.value)
      ? attrNameInputRef.value[0]
      : attrNameInputRef.value
    first?.focus()
    first?.select()
  })
}

function commitAttrRename(row: ProjectedAttributeRow, openTypeAfter = false) {
  const trimmed = attrNameDraft.value.trim()
  if (trimmed && trimmed !== row.name) {
    store.updateAttribute(row.id, { name: trimmed })
  }
  editingAttrId.value = null
  if (openTypeAfter) {
    openTypePicker(row)
  }
}

function cancelAttrRename() {
  editingAttrId.value = null
}

function openTypePicker(row: ProjectedAttributeRow) {
  if (props.data.isDerivedTablePreview || row.isVirtualFk) return
  editingAttrId.value = null
  if (typePickerAttrId.value === row.id) {
    typePickerAttrId.value = null
    return
  }
  typePickerAttrId.value = row.id
  typeSearch.value = ''
  const match = row.dataType.match(/\(([^)]+)\)/)
  typeParam.value = match ? match[1] : ''
  void nextTick().then(() => {
    typeSearchInputRef.value?.focus()
  })
}

function applyTypePreset(row: ProjectedAttributeRow, preset: TypePickerPreset) {
  let finalType = preset.defaultType
  if (preset.hasParam && typeParam.value.trim()) {
    const cleaned = typeParam.value.trim().replace(/\s+/g, '')
    finalType = `${preset.baseType}(${cleaned})`
  }
  store.updateAttribute(row.id, { dataType: finalType })
  typePickerAttrId.value = null
}

function handleTypePickerTab(rowIdx: number) {
  typePickerAttrId.value = null
  const realRows = props.data.rows.filter((r) => !r.isVirtualFk)
  const next = realRows[rowIdx + 1]
  if (next) {
    startInlineAttrRename(next)
  } else {
    focusShorthandInput()
  }
}

function handleToggleFlag(row: ProjectedAttributeRow, flag: 'pk' | 'nn' | 'uq' | 'idx') {
  if (props.data.isDerivedTablePreview || row.isVirtualFk) return
  if (flag === 'pk') {
    const nextPk = !row.isPrimaryKey
    store.updateAttribute(row.id, {
      isPrimaryKey: nextPk,
      ...(nextPk ? { isNullable: false } : {}),
    })
  } else if (flag === 'nn') {
    if (row.isPrimaryKey) return
    store.updateAttribute(row.id, { isNullable: !row.isNullable })
  } else if (flag === 'uq') {
    store.updateAttribute(row.id, { isUnique: !row.isUnique })
  } else {
    store.toggleAttributeIndex(props.data.entity.id, row.id)
  }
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
  store.selectAttribute(row.id, false)
}

function handleOpenValidation(event: MouseEvent) {
  event.stopPropagation()
  store.openValidationForEntity(props.data.entity.id)
}

function handleAttrDragStart(event: DragEvent, row: ProjectedAttributeRow) {
  if (props.data.isDerivedTablePreview || row.isVirtualFk || !event.dataTransfer) return
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData(
    'application/x-sqlsketch-attr',
    JSON.stringify({ attrId: row.id, entityId: props.data.entity.id }),
  )
}

function parseDragPayload(event: DragEvent): { attrId: string; entityId: string } | null {
  const raw = event.dataTransfer?.getData('application/x-sqlsketch-attr')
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
  if (!event.dataTransfer?.types.includes('application/x-sqlsketch-attr')) return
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
  if (!event.dataTransfer?.types.includes('application/x-sqlsketch-attr')) return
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
    <!-- Floating Mini-Toolbar Above Single Selected Table -->
    <div
      v-if="showMiniToolbar"
      class="nodrag nopan absolute -top-10 left-0 z-30 inline-flex items-center gap-0.5 whitespace-nowrap rounded-lg border p-0.5 shadow-lg"
      style="
        background-color: var(--bg-surface);
        border-color: var(--border-strong);
        color: var(--text-primary);
        box-shadow: var(--shadow-elevated);
      "
      role="toolbar"
      :aria-label="`Quick actions for ${data.entity.name}`"
      data-testid="entity-mini-toolbar"
    >
      <button
        type="button"
        class="inline-flex h-6 items-center gap-1 rounded px-2 text-[10.5px] font-medium hover:bg-[var(--bg-hover)]"
        title="Add column"
        @click.stop="focusShorthandInput"
      >
        <Plus class="h-3 w-3" style="color: var(--accent-blue)" aria-hidden="true" />
        <span>Add column</span>
      </button>
      <button
        type="button"
        class="inline-flex h-6 items-center gap-1 rounded px-2 text-[10.5px] font-medium hover:bg-[var(--bg-hover)]"
        title="Link to another table (C)"
        @click.stop="startLinkFromEntity"
      >
        <Link2 class="h-3 w-3" style="color: var(--accent-purple)" aria-hidden="true" />
        <span>Link</span>
      </button>
      <button
        type="button"
        class="flex h-6 w-6 items-center justify-center rounded hover:bg-[var(--bg-hover)]"
        title="Duplicate table (Ctrl/Cmd+D)"
        :aria-label="`Duplicate ${data.entity.name}`"
        @click.stop="handleDuplicateEntity"
      >
        <Copy class="h-3 w-3" aria-hidden="true" />
      </button>
      <button
        type="button"
        class="flex h-6 w-6 items-center justify-center rounded hover:bg-[var(--bg-hover)]"
        style="color: var(--accent-error)"
        title="Delete table (Delete)"
        :aria-label="`Delete ${data.entity.name}`"
        @click.stop="handleDeleteEntity"
      >
        <Trash2 class="h-3 w-3" aria-hidden="true" />
      </button>
      <div class="mx-0.5 h-3.5 w-px" style="background-color: var(--border-hairline)" />
      <button
        type="button"
        class="inline-flex h-6 items-center gap-1 rounded px-1.5 text-[10.5px] font-medium hover:bg-[var(--bg-hover)]"
        style="color: var(--text-secondary)"
        title="Open full Inspector details"
        data-testid="mini-toolbar-more-details"
        @click.stop="handleOpenInspector"
      >
        <SlidersHorizontal class="h-3 w-3" aria-hidden="true" />
        <span>More</span>
      </button>
    </div>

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
      class="w-[264px] rounded-xl border"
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
        class="flex items-center justify-between gap-1.5 rounded-t-xl border-b px-3 py-2"
        style="
          background-color: var(--bg-elevated);
          border-color: var(--border-hairline);
        "
        @dblclick.stop="startRename"
        @contextmenu="handleHeaderContextMenu"
      >
        <div class="flex min-w-0 flex-1 items-center gap-1.5">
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

        <div class="flex items-center gap-0.5">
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
          <template v-if="!data.isDerivedTablePreview">
            <button
              type="button"
              class="nodrag nopan flex h-5 w-5 shrink-0 items-center justify-center rounded opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 hover:bg-[var(--bg-hover)]"
              style="color: var(--text-secondary)"
              title="Rename table"
              :aria-label="`Rename ${data.entity.name}`"
              @click.stop="startRename"
            >
              <Pencil class="h-2.5 w-2.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              class="nodrag nopan flex h-5 w-5 shrink-0 items-center justify-center rounded opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 hover:bg-[var(--bg-hover)]"
              style="color: var(--text-secondary)"
              title="Duplicate table"
              :aria-label="`Duplicate header ${data.entity.name}`"
              @click.stop="handleDuplicateEntity"
            >
              <Copy class="h-2.5 w-2.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              class="nodrag nopan flex h-5 w-5 shrink-0 items-center justify-center rounded opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 hover:bg-[var(--bg-hover)]"
              style="color: var(--accent-error)"
              title="Delete table"
              :aria-label="`Delete header ${data.entity.name}`"
              @click.stop="handleDeleteEntity"
            >
              <Trash2 class="h-2.5 w-2.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              class="nodrag nopan flex h-6 w-6 shrink-0 items-center justify-center rounded border opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 hover:opacity-100"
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
          </template>
        </div>
      </div>

      <!-- Column Rows (direct inline name/type/flag editing) -->
      <div class="divide-y" style="border-color: var(--border-hairline)">
        <div
          v-for="(row, rowIdx) in data.rows"
          :key="row.id"
          data-attr-row="true"
          :draggable="!data.isDerivedTablePreview && !row.isVirtualFk && editingAttrId !== row.id"
          class="group/row nodrag relative flex min-h-7 w-full items-center justify-between gap-1.5 px-2 py-0.5 text-left text-xs hover:bg-[var(--bg-hover)]"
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
          @contextmenu="handleRowContextMenu($event, row)"
          @dragstart="handleAttrDragStart($event, row)"
          @dragover="handleRowDragOver($event, row)"
          @drop="handleRowDrop($event, row)"
        >
          <span class="flex min-w-0 flex-1 items-center gap-1">
            <GripVertical
              v-if="!data.isDerivedTablePreview && !row.isVirtualFk"
              class="h-3 w-3 shrink-0 cursor-grab opacity-0 transition-opacity group-hover/row:opacity-70 group-focus-within/row:opacity-70"
              style="color: var(--text-muted)"
              aria-hidden="true"
            />
            <button
              v-if="row.isPrimaryKey"
              type="button"
              class="nodrag nopan inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded border px-1 font-mono text-[9.5px] font-bold"
              style="
                background-color: var(--bg-elevated);
                border-color: var(--accent-blue);
                color: var(--accent-blue);
              "
              title="Toggle Primary Key"
              :aria-label="`PK — Toggle Primary Key for ${row.name}`"
              @click.stop="handleToggleFlag(row, 'pk')"
            >
              PK
            </button>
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

            <!-- Inline Column Name Editor -->
            <input
              v-if="editingAttrId === row.id"
              ref="attrNameInputRef"
              v-model="attrNameDraft"
              type="text"
              class="nodrag nopan w-full min-w-12 rounded border px-1 py-0.5 font-mono text-[11px] focus:outline-none"
              style="
                background-color: var(--bg-canvas);
                border-color: var(--accent-blue);
                color: var(--text-primary);
              "
              :aria-label="`Column name for ${row.name}`"
              @blur="commitAttrRename(row, false)"
              @keydown.enter.prevent="commitAttrRename(row, false)"
              @keydown.tab.prevent="commitAttrRename(row, true)"
              @keydown.escape.prevent="cancelAttrRename"
            />
            <button
              v-else
              type="button"
              class="nodrag nopan inline-flex min-h-6 min-w-6 items-center truncate text-left font-mono font-medium"
              :class="{
                'underline decoration-solid': row.isPrimaryKey,
                'underline decoration-dashed': row.isPartialKey,
              }"
              :style="{
                color: row.isVirtualFk ? 'var(--accent-purple)' : 'var(--text-primary)',
              }"
              :title="row.isVirtualFk ? undefined : 'Click to rename column'"
              @click.stop="row.isVirtualFk ? handleRowClick(row) : startInlineAttrRename(row)"
            >
              {{ row.name }}
            </button>
          </span>

          <!-- Flag Toggle Chips + Type Picker Trigger + Row Actions -->
          <span class="flex shrink-0 items-center gap-1">
            <template v-if="!data.isDerivedTablePreview && !row.isVirtualFk">
              <button
                type="button"
                class="nodrag nopan inline-flex h-6 min-w-6 items-center justify-center rounded border px-1 font-mono text-[8.5px] font-semibold transition-opacity"
                :class="
                  !row.isNullable
                    ? 'opacity-100'
                    : 'opacity-0 group-hover/row:opacity-80 group-focus-within/row:opacity-80 focus:opacity-100'
                "
                :style="{
                  borderColor: !row.isNullable ? 'var(--accent-blue)' : 'var(--border-hairline)',
                  color: !row.isNullable ? 'var(--accent-blue)' : 'var(--text-muted)',
                }"
                title="Toggle NOT NULL"
                :aria-label="`NN — Toggle NOT NULL for ${row.name}`"
                @click.stop="handleToggleFlag(row, 'nn')"
              >
                NN
              </button>
              <button
                type="button"
                class="nodrag nopan inline-flex h-6 min-w-6 items-center justify-center rounded border px-1 font-mono text-[8.5px] font-semibold transition-opacity"
                :class="
                  row.isUnique
                    ? 'opacity-100'
                    : 'opacity-0 group-hover/row:opacity-80 group-focus-within/row:opacity-80 focus:opacity-100'
                "
                :style="{
                  borderColor: row.isUnique ? 'var(--accent-purple)' : 'var(--border-hairline)',
                  color: row.isUnique ? 'var(--accent-purple)' : 'var(--text-muted)',
                }"
                title="Toggle UNIQUE"
                :aria-label="`UQ — Toggle UNIQUE for ${row.name}`"
                @click.stop="handleToggleFlag(row, 'uq')"
              >
                UQ
              </button>
              <button
                v-if="row.isIndexed"
                type="button"
                class="nodrag nopan inline-flex h-6 min-w-6 items-center justify-center rounded border px-1 font-mono text-[8.5px] font-semibold"
                style="border-color: var(--accent-blue); color: var(--accent-blue)"
                title="Toggle INDEX"
                :aria-label="`IDX — Toggle INDEX for ${row.name}`"
                @click.stop="handleToggleFlag(row, 'idx')"
              >
                IDX
              </button>
            </template>

            <button
              type="button"
              class="nodrag nopan shrink-0 rounded px-1 py-0.5 font-mono text-[10px] hover:bg-[var(--bg-elevated)]"
              style="color: var(--text-secondary)"
              :title="row.isVirtualFk ? undefined : 'Click to pick SQL type'"
              :aria-label="`SQL type ${row.dataType} for ${row.name}`"
              @click.stop="row.isVirtualFk ? handleRowClick(row) : openTypePicker(row)"
            >
              {{ row.kind === 'multivalued' ? `${row.dataType}[]` : row.dataType }}
            </button>

            <template v-if="!data.isDerivedTablePreview && !row.isVirtualFk">
              <button
                type="button"
                class="nodrag nopan flex h-4 w-4 items-center justify-center rounded opacity-0 transition-opacity group-hover/row:opacity-100 group-focus-within/row:opacity-100 focus:opacity-100 hover:bg-[var(--bg-elevated)]"
                style="color: var(--text-secondary)"
                title="Duplicate column"
                :aria-label="`Duplicate column ${row.name}`"
                @click.stop="store.duplicateAttribute(row.id)"
              >
                <Copy class="h-2.5 w-2.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                class="nodrag nopan flex h-4 w-4 items-center justify-center rounded opacity-0 transition-opacity group-hover/row:opacity-100 group-focus-within/row:opacity-100 focus:opacity-100 hover:bg-[var(--bg-elevated)]"
                style="color: var(--accent-error)"
                title="Delete column"
                :aria-label="`Delete column ${row.name}`"
                @click.stop="store.deleteSelection([row.id], [])"
              >
                <Trash2 class="h-2.5 w-2.5" aria-hidden="true" />
              </button>
            </template>
          </span>

          <!-- Compact Searchable Inline Type Picker Popover -->
          <div
            v-if="typePickerAttrId === row.id"
            class="nodrag nopan absolute top-full right-0 z-50 mt-1 w-52 rounded-xl border p-2 shadow-xl"
            style="
              background-color: var(--bg-surface);
              border-color: var(--border-strong);
              box-shadow: var(--shadow-elevated);
            "
            data-testid="inline-type-picker"
            @click.stop
          >
            <input
              ref="typeSearchInputRef"
              v-model="typeSearch"
              type="text"
              placeholder="Search SQL type…"
              aria-label="Search SQL type"
              class="w-full rounded border px-2 py-1 font-mono text-[10.5px] focus:outline-none"
              style="
                background-color: var(--bg-elevated);
                border-color: var(--accent-blue);
                color: var(--text-primary);
              "
              @keydown.escape.prevent="typePickerAttrId = null"
              @keydown.tab.prevent="handleTypePickerTab(rowIdx)"
              @keydown.enter.prevent="
                filteredTypes[0] ? applyTypePreset(row, filteredTypes[0]) : undefined
              "
            />
            <input
              v-model="typeParam"
              type="text"
              placeholder="Length/precision (e.g. 255 or 10,2)"
              aria-label="Length or precision"
              class="mt-1.5 w-full rounded border px-2 py-1 font-mono text-[10px] focus:outline-none"
              style="
                background-color: var(--bg-canvas);
                border-color: var(--border-hairline);
                color: var(--text-primary);
              "
              @keydown.escape.prevent="typePickerAttrId = null"
            />
            <div class="mt-1.5 max-h-40 space-y-0.5 overflow-y-auto">
              <button
                v-for="preset in filteredTypes"
                :key="preset.label"
                type="button"
                class="flex w-full items-center justify-between rounded px-2 py-1 font-mono text-[10.5px] hover:bg-[var(--bg-hover)]"
                style="color: var(--text-primary)"
                @click="applyTypePreset(row, preset)"
              >
                <span>{{ preset.label }}</span>
                <span class="text-[9.5px]" style="color: var(--text-muted)">
                  {{ preset.defaultType }}
                </span>
              </button>
            </div>
          </div>
        </div>

        <div
          v-if="data.rows.length === 0"
          class="px-3 py-2 text-center text-[11px]"
          style="color: var(--text-secondary)"
        >
          No columns yet
        </div>
      </div>

      <!-- Fast Column Entry Shorthand Row -->
      <form
        v-if="!data.isDerivedTablePreview"
        class="rounded-b-xl border-t px-2 py-1.5"
        style="border-color: var(--border-hairline); background-color: var(--bg-canvas)"
        @submit.prevent="handleShorthandSubmit"
      >
        <input
          ref="shorthandInputRef"
          v-model="shorthandDraft"
          type="text"
          class="nodrag nopan w-full rounded border border-transparent bg-transparent px-1.5 py-0.5 font-mono text-[10.5px] focus:border-[var(--accent-blue)] focus:outline-none"
          style="color: var(--text-primary)"
          placeholder="+ Add column (e.g. email varchar(255) uq nn)"
          :aria-label="`Quick add column to ${data.entity.name}`"
          :data-testid="`shorthand-input-${data.entity.id}`"
          @keydown.escape.prevent="shorthandDraft = ''"
        />
      </form>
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
