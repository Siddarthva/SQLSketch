<script setup lang="ts">
import {
  ArrowLeftRight,
  Check,
  ClipboardPaste,
  Copy,
  FolderPlus,
  KeyRound,
  LayoutGrid,
  Link2,
  Maximize2,
  Pencil,
  Plus,
  SlidersHorizontal,
  StickyNote,
  Table2,
  Trash2,
} from '@lucide/vue'
import { computed } from 'vue'
import type { Position } from '@/core/types/schema'
import { useSchemaStore } from '@/stores/schemaStore'

const props = defineProps<{
  open: boolean
  screenPosition: { x: number; y: number }
  flowPosition: Position
  canPaste: boolean
  targetKind?: 'canvas' | 'table' | 'column' | 'edge'
  entityId?: string
  attributeId?: string
  relationshipId?: string
}>()

const emit = defineEmits<{
  close: []
  addStrongTable: [position: Position]
  addWeakTable: [position: Position]
  addGroup: [position: Position]
  addNote: [position: Position]
  paste: []
  autoLayout: []
  fitView: []
}>()

const store = useSchemaStore()

const kind = computed(() => props.targetKind ?? 'canvas')
const targetAttr = computed(() =>
  props.attributeId
    ? (store.activeProject.attributes.find((a) => a.id === props.attributeId) ?? null)
    : null,
)
const clampedStyle = computed(() => ({
  left: `${Math.min(props.screenPosition.x, typeof window !== 'undefined' ? window.innerWidth - 230 : props.screenPosition.x)}px`,
  top: `${Math.min(props.screenPosition.y, typeof window !== 'undefined' ? window.innerHeight - 280 : props.screenPosition.y)}px`,
  backgroundColor: 'var(--bg-surface)',
  borderColor: 'var(--border-strong)',
  color: 'var(--text-primary)',
  boxShadow: 'var(--shadow-elevated)',
}))

function close() {
  emit('close')
}
</script>

<template>
  <div
    v-if="open"
    class="fixed z-40 min-w-[215px] rounded-xl border p-1.5 shadow-lg"
    role="menu"
    :aria-label="`${kind} context menu`"
    data-testid="canvas-context-menu"
    :style="clampedStyle"
    @click.stop
  >
    <!-- Table Menu -->
    <template v-if="kind === 'table' && entityId">
      <button
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
        @click="store.addAttribute(entityId); close()"
      >
        <Plus class="h-3.5 w-3.5" style="color: var(--accent-blue)" aria-hidden="true" />
        <span>Add Column</span>
      </button>
      <button
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
        @click="store.requestRenameEntity(entityId); close()"
      >
        <Pencil class="h-3.5 w-3.5" aria-hidden="true" />
        <span>Rename Table</span>
      </button>
      <button
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
        @click="store.setCanvasInteractionMode('link'); store.pendingLinkSourceId = entityId; close()"
      >
        <Link2 class="h-3.5 w-3.5" style="color: var(--accent-purple)" aria-hidden="true" />
        <span>Link to…</span>
      </button>
      <button
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
        @click="store.duplicateEntity(entityId, false); close()"
      >
        <Copy class="h-3.5 w-3.5" aria-hidden="true" />
        <span>Duplicate Table</span>
      </button>
      <button
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
        @click="store.selectNode(entityId, true); close()"
      >
        <SlidersHorizontal class="h-3.5 w-3.5" aria-hidden="true" />
        <span>More Details (Inspector)</span>
      </button>
      <div class="my-1 border-t" style="border-color: var(--border-hairline)" />
      <button
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
        style="color: var(--accent-error)"
        @click="store.deleteSelection([entityId], []); close()"
      >
        <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
        <span>Delete Table</span>
      </button>
    </template>

    <!-- Column Menu -->
    <template v-else-if="kind === 'column' && attributeId && targetAttr">
      <button
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
        @click="
          store.updateAttribute(attributeId, {
            isPrimaryKey: !targetAttr.isPrimaryKey,
            ...(targetAttr.isPrimaryKey ? {} : { isNullable: false }),
          });
          close()
        "
      >
        <KeyRound class="h-3.5 w-3.5" style="color: var(--accent-blue)" aria-hidden="true" />
        <span>{{ targetAttr.isPrimaryKey ? 'Unset Primary Key' : 'Set as Primary Key' }}</span>
      </button>
      <button
        type="button"
        role="menuitem"
        :disabled="targetAttr.isPrimaryKey"
        class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)] disabled:opacity-40"
        @click="store.updateAttribute(attributeId, { isNullable: !targetAttr.isNullable }); close()"
      >
        <Check class="h-3.5 w-3.5" aria-hidden="true" />
        <span>{{ targetAttr.isNullable ? 'Set NOT NULL' : 'Allow NULL' }}</span>
      </button>
      <button
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
        @click="store.updateAttribute(attributeId, { isUnique: !targetAttr.isUnique }); close()"
      >
        <Check class="h-3.5 w-3.5" style="color: var(--accent-purple)" aria-hidden="true" />
        <span>{{ targetAttr.isUnique ? 'Remove UNIQUE' : 'Mark UNIQUE' }}</span>
      </button>
      <button
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
        @click="store.duplicateAttribute(attributeId); close()"
      >
        <Copy class="h-3.5 w-3.5" aria-hidden="true" />
        <span>Duplicate Column</span>
      </button>
      <button
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
        @click="store.selectAttribute(attributeId, true); close()"
      >
        <SlidersHorizontal class="h-3.5 w-3.5" aria-hidden="true" />
        <span>Edit in Inspector</span>
      </button>
      <div class="my-1 border-t" style="border-color: var(--border-hairline)" />
      <button
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
        style="color: var(--accent-error)"
        @click="store.deleteSelection([attributeId], []); close()"
      >
        <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
        <span>Delete Column</span>
      </button>
    </template>

    <!-- Edge / Relationship Menu -->
    <template v-else-if="kind === 'edge' && relationshipId">
      <button
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
        @click="store.confirmRelationshipCardinality(relationshipId); close()"
      >
        <Check class="h-3.5 w-3.5" style="color: var(--accent-blue)" aria-hidden="true" />
        <span>Confirm Cardinality</span>
      </button>
      <button
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
        @click="store.flipRelationshipDirection(relationshipId); close()"
      >
        <ArrowLeftRight class="h-3.5 w-3.5" style="color: var(--accent-purple)" aria-hidden="true" />
        <span>Flip Direction</span>
      </button>
      <button
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
        @click="store.selectEdge(relationshipId, true); close()"
      >
        <SlidersHorizontal class="h-3.5 w-3.5" aria-hidden="true" />
        <span>Open Inspector</span>
      </button>
      <div class="my-1 border-t" style="border-color: var(--border-hairline)" />
      <button
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
        style="color: var(--accent-error)"
        @click="store.deleteSelection([], [relationshipId]); close()"
      >
        <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
        <span>Delete Relationship</span>
      </button>
    </template>

    <!-- Canvas Background Menu -->
    <template v-else>
      <button
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
        @click="emit('addStrongTable', flowPosition); close()"
      >
        <Table2 class="h-3.5 w-3.5" style="color: var(--accent-blue)" aria-hidden="true" />
        <span>New Strong Table</span>
      </button>
      <button
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
        @click="emit('addWeakTable', flowPosition); close()"
      >
        <Table2 class="h-3.5 w-3.5" style="color: var(--accent-purple)" aria-hidden="true" />
        <span>New Weak Table</span>
      </button>
      <button
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
        @click="emit('addGroup', flowPosition); close()"
      >
        <FolderPlus class="h-3.5 w-3.5" style="color: var(--text-secondary)" aria-hidden="true" />
        <span>New Domain Group</span>
      </button>
      <button
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
        @click="emit('addNote', flowPosition); close()"
      >
        <StickyNote class="h-3.5 w-3.5" style="color: var(--text-secondary)" aria-hidden="true" />
        <span>New Note</span>
      </button>
      <div class="my-1 border-t" style="border-color: var(--border-hairline)" />
      <button
        type="button"
        role="menuitem"
        :disabled="!canPaste"
        class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)] disabled:opacity-40"
        @click="emit('paste'); close()"
      >
        <ClipboardPaste class="h-3.5 w-3.5" aria-hidden="true" />
        <span>Paste Selection</span>
      </button>
      <button
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
        @click="emit('autoLayout'); close()"
      >
        <LayoutGrid class="h-3.5 w-3.5" aria-hidden="true" />
        <span>Auto-Layout</span>
      </button>
      <button
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
        @click="emit('fitView'); close()"
      >
        <Maximize2 class="h-3.5 w-3.5" aria-hidden="true" />
        <span>Fit View</span>
      </button>
    </template>
  </div>
</template>
