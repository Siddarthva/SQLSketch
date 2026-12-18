<script setup lang="ts">
import { ClipboardPaste, FolderPlus, LayoutGrid, Maximize2, StickyNote, Table2 } from '@lucide/vue'
import type { Position } from '@/core/types/schema'

defineProps<{
  open: boolean
  screenPosition: { x: number; y: number }
  flowPosition: Position
  canPaste: boolean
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
</script>

<template>
  <div
    v-if="open"
    class="fixed z-40 min-w-[210px] rounded-xl border p-1.5 shadow-lg"
    role="menu"
    aria-label="Canvas context menu"
    data-testid="canvas-context-menu"
    :style="{
      left: `${screenPosition.x}px`,
      top: `${screenPosition.y}px`,
      backgroundColor: 'var(--bg-surface)',
      borderColor: 'var(--border-strong)',
      color: 'var(--text-primary)',
      boxShadow: 'var(--shadow-elevated)',
    }"
    @click.stop
  >
    <button
      type="button"
      role="menuitem"
      class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
      @click="emit('addStrongTable', flowPosition); emit('close')"
    >
      <Table2 class="h-3.5 w-3.5" style="color: var(--accent-blue)" aria-hidden="true" />
      <span>New Strong Table</span>
    </button>

    <button
      type="button"
      role="menuitem"
      class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
      @click="emit('addWeakTable', flowPosition); emit('close')"
    >
      <Table2 class="h-3.5 w-3.5" style="color: var(--accent-purple)" aria-hidden="true" />
      <span>New Weak Table</span>
    </button>

    <button
      type="button"
      role="menuitem"
      class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
      @click="emit('addGroup', flowPosition); emit('close')"
    >
      <FolderPlus class="h-3.5 w-3.5" style="color: var(--text-secondary)" aria-hidden="true" />
      <span>New Domain Group</span>
    </button>

    <button
      type="button"
      role="menuitem"
      class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
      @click="emit('addNote', flowPosition); emit('close')"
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
      @click="emit('paste'); emit('close')"
    >
      <ClipboardPaste class="h-3.5 w-3.5" aria-hidden="true" />
      <span>Paste Selection</span>
    </button>

    <button
      type="button"
      role="menuitem"
      class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
      @click="emit('autoLayout'); emit('close')"
    >
      <LayoutGrid class="h-3.5 w-3.5" aria-hidden="true" />
      <span>Auto-Layout</span>
    </button>

    <button
      type="button"
      role="menuitem"
      class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)]"
      @click="emit('fitView'); emit('close')"
    >
      <Maximize2 class="h-3.5 w-3.5" aria-hidden="true" />
      <span>Fit View</span>
    </button>
  </div>
</template>
