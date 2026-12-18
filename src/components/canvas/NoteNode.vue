<script setup lang="ts">
import { StickyNote } from '@lucide/vue'
import { nextTick, ref } from 'vue'
import type { NoteNodeData } from '@/core/canvasProjection'
import { useSchemaStore } from '@/stores/schemaStore'

const props = defineProps<{
  id: string
  data: NoteNodeData
  selected?: boolean
}>()

const store = useSchemaStore()
const isEditing = ref(false)
const draft = ref('')
const textareaRef = ref<HTMLTextAreaElement | null>(null)

function startEdit() {
  draft.value = props.data.note.content
  isEditing.value = true
  void nextTick().then(() => {
    textareaRef.value?.focus()
  })
}

function commitEdit() {
  const trimmed = draft.value.trim()
  if (trimmed && trimmed !== props.data.note.content) {
    store.updateNote(props.data.note.id, { content: trimmed })
  }
  isEditing.value = false
}
</script>

<template>
  <div
    class="min-w-52 max-w-72 rounded-xl border p-3 transition-opacity duration-150"
    :class="data.isDimmed ? 'opacity-25' : 'opacity-100'"
    :style="{
      backgroundColor: 'var(--bg-elevated)',
      borderColor: selected ? 'var(--accent-n-m)' : 'var(--border-hairline)',
      color: 'var(--text-primary)',
      boxShadow: selected ? '0 0 0 2px var(--accent-n-m)' : 'var(--shadow-elevated)',
    }"
    @dblclick.stop="startEdit"
  >
    <div class="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold" style="color: var(--accent-n-m)">
      <StickyNote class="h-3.5 w-3.5" aria-hidden="true" />
      <span>Architecture Note</span>
    </div>

    <textarea
      v-if="isEditing"
      ref="textareaRef"
      v-model="draft"
      rows="3"
      aria-label="Note content"
      class="nodrag nopan w-full rounded border p-1.5 text-xs leading-relaxed"
      style="
        background-color: var(--bg-surface);
        border-color: var(--accent-n-m);
        color: var(--text-primary);
      "
      @blur="commitEdit"
      @keydown.escape.stop="isEditing = false"
    />
    <p v-else class="text-xs leading-relaxed whitespace-pre-wrap" style="color: var(--text-secondary)">
      {{ data.note.content }}
    </p>
  </div>
</template>
