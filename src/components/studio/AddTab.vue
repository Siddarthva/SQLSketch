<script setup lang="ts">
import {
  Calculator,
  FolderPlus,
  KeyRound,
  Layers,
  MousePointer2,
  Plus,
  StickyNote,
  Table2,
  Trash2,
} from '@lucide/vue'
import { useSchemaStore } from '@/stores/schemaStore'

export type PaletteElementKind =
  | 'strong-entity'
  | 'weak-entity'
  | 'group'
  | 'note'
  | 'attr-pk'
  | 'attr-simple'
  | 'attr-unique'
  | 'attr-multivalued'
  | 'attr-derived'

const store = useSchemaStore()

function startDrag(event: DragEvent, kind: PaletteElementKind) {
  if (!event.dataTransfer) return
  event.dataTransfer.effectAllowed = 'copy'
  event.dataTransfer.setData('application/x-sqlsketch-shape', kind)
}

function selectedOrFirstEntityId(): string | undefined {
  return (
    store.selectedNodeIds.find((id) => store.activeProject.entities.some((e) => e.id === id)) ??
    store.activeProject.entities[0]?.id
  )
}

function quickAddTable(isWeak: boolean) {
  store.addEntity({ entityType: isWeak ? 'weak' : 'strong' })
}

function quickAddColumn(kind: 'pk' | 'simple' | 'unique' | 'multivalued' | 'derived') {
  const entId = selectedOrFirstEntityId() ?? store.addEntity({ entityType: 'strong' }).id
  switch (kind) {
    case 'pk':
      store.addAttribute(entId, {
        kind: 'simple',
        name: 'pk_col',
        dataType: 'BIGINT',
        isPrimaryKey: true,
        isNullable: false,
      })
      break
    case 'simple':
      store.addAttribute(entId, {
        kind: 'simple',
        name: 'column_name',
      })
      break
    case 'unique':
      store.addAttribute(entId, {
        kind: 'simple',
        name: 'unique_code',
        isCandidateKey: true,
        isUnique: true,
        isNullable: false,
      })
      break
    case 'multivalued':
      store.addAttribute(entId, {
        kind: 'multivalued',
        isMultiValued: true,
        name: 'multi_value',
      })
      break
    case 'derived':
      store.addAttribute(entId, {
        kind: 'derived',
        isDerived: true,
        name: 'computed_value',
        dataType: 'INT',
      })
      break
  }
}
</script>

<template>
  <div class="space-y-4">
    <!-- Pointer Tools -->
    <div>
      <h3 class="mb-2 text-[11px] font-bold uppercase tracking-wider" style="color: var(--text-secondary)">
        Canvas Pointer Mode
      </h3>
      <div class="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          class="flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium"
          :style="
            store.activeTool === 'select'
              ? { backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--accent-blue)', color: 'var(--accent-blue)' }
              : { backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }
          "
          @click="store.setActiveTool('select')"
        >
          <MousePointer2 class="h-3.5 w-3.5" aria-hidden="true" />
          <span>Select / Wire</span>
        </button>
        <button
          type="button"
          class="flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium"
          :style="
            store.activeTool === 'del'
              ? { backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--accent-error)', color: 'var(--accent-error)' }
              : { backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }
          "
          @click="store.setActiveTool('del')"
        >
          <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
          <span>Eraser</span>
        </button>
      </div>
    </div>

    <!-- Entities & Annotations (Click or Drag onto Canvas) -->
    <div>
      <h3 class="mb-2 text-[11px] font-bold uppercase tracking-wider" style="color: var(--text-secondary)">
        Tables &amp; Containers
      </h3>
      <p class="mb-2 text-[11px]" style="color: var(--text-secondary)">
        Click to add immediately or drag onto canvas.
      </p>
      <div class="grid grid-cols-2 gap-2">
        <button
          type="button"
          draggable="true"
          class="flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left hover:opacity-95"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
          data-testid="palette-strong-table"
          @dragstart="startDrag($event, 'strong-entity')"
          @click="quickAddTable(false)"
        >
          <div class="flex items-center gap-1.5 text-xs font-bold" style="color: var(--accent-blue)">
            <Table2 class="h-4 w-4" aria-hidden="true" />
            <span>Strong Table</span>
          </div>
          <span class="text-[10px]" style="color: var(--text-secondary)">With auto BIGINT PK</span>
        </button>

        <button
          type="button"
          draggable="true"
          class="flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left hover:opacity-95"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
          data-testid="palette-weak-table"
          @dragstart="startDrag($event, 'weak-entity')"
          @click="quickAddTable(true)"
        >
          <div class="flex items-center gap-1.5 text-xs font-bold" style="color: var(--accent-purple)">
            <Table2 class="h-4 w-4" aria-hidden="true" />
            <span>Weak Table</span>
          </div>
          <span class="text-[10px]" style="color: var(--text-secondary)">Owner + Partial PK</span>
        </button>

        <button
          type="button"
          draggable="true"
          class="flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left hover:opacity-95"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
          data-testid="palette-domain-group"
          @dragstart="startDrag($event, 'group')"
          @click="store.addGroup()"
        >
          <div class="flex items-center gap-1.5 text-xs font-bold" style="color: var(--text-primary)">
            <FolderPlus class="h-4 w-4" style="color: var(--accent-blue)" aria-hidden="true" />
            <span>Domain Group</span>
          </div>
          <span class="text-[10px]" style="color: var(--text-secondary)">Layout &amp; SQL section</span>
        </button>

        <button
          type="button"
          draggable="true"
          class="flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left hover:opacity-95"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
          data-testid="palette-note"
          @dragstart="startDrag($event, 'note')"
          @click="store.addNote()"
        >
          <div class="flex items-center gap-1.5 text-xs font-bold" style="color: var(--text-primary)">
            <StickyNote class="h-4 w-4" style="color: var(--accent-purple)" aria-hidden="true" />
            <span>Sticky Note</span>
          </div>
          <span class="text-[10px]" style="color: var(--text-secondary)">Schema annotation</span>
        </button>
      </div>
    </div>

    <!-- Quick Column Chips for Selected Table -->
    <div>
      <h3 class="mb-2 text-[11px] font-bold uppercase tracking-wider" style="color: var(--text-secondary)">
        Quick Column &amp; Key Chips
      </h3>
      <div class="flex flex-col gap-1.5">
        <button
          type="button"
          draggable="true"
          class="flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-medium hover:opacity-95"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
          @dragstart="startDrag($event, 'attr-simple')"
          @click="quickAddColumn('simple')"
        >
          <span class="flex items-center gap-2">
            <Plus class="h-3.5 w-3.5" style="color: var(--accent-blue)" aria-hidden="true" />
            <span>Simple Column</span>
          </span>
          <span class="font-mono text-[10px]" style="color: var(--text-secondary)">VARCHAR</span>
        </button>

        <button
          type="button"
          draggable="true"
          class="flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-medium hover:opacity-95"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
          @dragstart="startDrag($event, 'attr-pk')"
          @click="quickAddColumn('pk')"
        >
          <span class="flex items-center gap-2">
            <KeyRound class="h-3.5 w-3.5" style="color: var(--accent-blue)" aria-hidden="true" />
            <span>Primary Key Column</span>
          </span>
          <span class="font-mono text-[10px]" style="color: var(--accent-blue)">PK</span>
        </button>

        <button
          type="button"
          draggable="true"
          class="flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-medium hover:opacity-95"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
          @dragstart="startDrag($event, 'attr-unique')"
          @click="quickAddColumn('unique')"
        >
          <span class="flex items-center gap-2">
            <KeyRound class="h-3.5 w-3.5" style="color: var(--accent-purple)" aria-hidden="true" />
            <span>Candidate / Unique Key</span>
          </span>
          <span class="font-mono text-[10px]" style="color: var(--accent-purple)">AK / UQ</span>
        </button>

        <button
          type="button"
          draggable="true"
          class="flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-medium hover:opacity-95"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
          @dragstart="startDrag($event, 'attr-multivalued')"
          @click="quickAddColumn('multivalued')"
        >
          <span class="flex items-center gap-2">
            <Layers class="h-3.5 w-3.5" style="color: var(--accent-purple)" aria-hidden="true" />
            <span>Multivalued (Auto 1NF Table)</span>
          </span>
          <span class="font-mono text-[10px]" style="color: var(--text-secondary)">1NF</span>
        </button>

        <button
          type="button"
          draggable="true"
          class="flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-medium hover:opacity-95"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
          @dragstart="startDrag($event, 'attr-derived')"
          @click="quickAddColumn('derived')"
        >
          <span class="flex items-center gap-2">
            <Calculator class="h-3.5 w-3.5" style="color: var(--text-secondary)" aria-hidden="true" />
            <span>Derived / Computed Column</span>
          </span>
          <span class="font-mono text-[10px]" style="color: var(--text-secondary)">CALC</span>
        </button>
      </div>
    </div>

    <!-- Handle Connection Tip -->
    <div
      class="rounded-xl border p-3 text-[11px] leading-relaxed"
      style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-secondary)"
    >
      <p class="font-semibold" style="color: var(--text-primary)">Connecting Relationships</p>
      <p class="mt-1">
        Drag any table handle dot to another table to wire a relationship (auto-creates synced
        <code class="font-mono">FK</code> column or <code class="font-mono">M:N</code> junction card),
        or drop onto empty canvas to spawn and connect a new table immediately.
      </p>
    </div>
  </div>
</template>
