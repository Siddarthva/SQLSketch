<script setup lang="ts">
import { ArrowLeftRight, SlidersHorizontal, Trash2, X } from '@lucide/vue'
import { computed } from 'vue'
import type { Cardinality, RelationshipDef } from '@/core/types/schema'
import { useSchemaStore } from '@/stores/schemaStore'

const props = defineProps<{
  relationship: RelationshipDef
  position: { x: number; y: number }
}>()

const store = useSchemaStore()

const sourceName = computed(
  () =>
    store.activeProject.entities.find((e) => e.id === props.relationship.sourceEntityId)?.name ??
    'source',
)
const targetName = computed(
  () =>
    store.activeProject.entities.find((e) => e.id === props.relationship.targetEntityId)?.name ??
    'target',
)

const quickVerbs = ['places', 'contains', 'has', 'belongs to']

function setCardinality(card: Cardinality) {
  store.confirmRelationshipCardinality(props.relationship.id, card)
}

function setVerb(verb: string) {
  store.updateRelationship(props.relationship.id, { name: verb })
}

function handleVerbInput(event: Event) {
  const val = (event.target as HTMLInputElement).value.trim()
  if (val) {
    store.updateRelationship(props.relationship.id, { name: val })
  }
}

function openFullInspector() {
  store.selectEdge(props.relationship.id, true)
  store.closeEdgePopover()
}

function deleteRel() {
  const id = props.relationship.id
  store.closeEdgePopover()
  store.deleteSelection([], [id])
}
</script>

<template>
  <div
    class="fixed z-40 w-64 rounded-xl border p-2.5 shadow-xl"
    data-testid="edge-quick-popover"
    role="dialog"
    aria-label="Edit relationship"
    :style="{
      left: `${position.x}px`,
      top: `${position.y}px`,
      backgroundColor: 'var(--bg-surface)',
      borderColor: 'var(--accent-blue)',
      color: 'var(--text-primary)',
      boxShadow: 'var(--shadow-elevated)',
    }"
    @click.stop
    @pointerdown.stop
  >
    <!-- Header -->
    <div class="flex items-center justify-between gap-2 pb-2">
      <span
        class="truncate font-mono text-xs font-bold"
        data-testid="edge-popover-header"
        :title="`${sourceName} → ${targetName}`"
      >
        {{ sourceName }} → {{ targetName }}
      </span>
      <button
        type="button"
        class="flex h-6 w-6 shrink-0 items-center justify-center rounded border"
        style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
        aria-label="Close relationship popover"
        @click="store.closeEdgePopover()"
      >
        <X class="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>

    <!-- Cardinality Segmented Control -->
    <div class="grid grid-cols-3 gap-1">
      <button
        v-for="card in (['1:1', '1:N', 'M:N'] as const)"
        :key="card"
        type="button"
        class="h-7 rounded-md border font-mono text-xs font-bold"
        :style="
          relationship.cardinality === card
            ? {
                backgroundColor: card === 'M:N' ? 'var(--cta-bg)' : 'var(--accent-primary)',
                borderColor: card === 'M:N' ? 'var(--cta-bg)' : 'var(--accent-primary)',
                color: card === 'M:N' ? 'var(--cta-fg)' : 'var(--accent-primary-fg)',
              }
            : {
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-secondary)',
              }
        "
        @click="setCardinality(card)"
      >
        {{ card }}
      </button>
    </div>

    <!-- Verb Input + 4 Quick Active Verbs -->
    <div class="mt-2 space-y-1.5">
      <input
        :value="relationship.name"
        type="text"
        aria-label="Relationship verb"
        class="h-7 w-full rounded-lg border px-2 font-mono text-xs focus:outline-none"
        style="
          background-color: var(--bg-elevated);
          border-color: var(--border-hairline);
          color: var(--text-primary);
        "
        @change="handleVerbInput"
      />
      <div class="flex flex-wrap gap-1">
        <button
          v-for="verb in quickVerbs"
          :key="verb"
          type="button"
          class="h-6 rounded-full border px-2 font-mono text-[10px]"
          :style="
            relationship.name === verb
              ? {
                  backgroundColor: 'var(--bg-hover)',
                  borderColor: 'var(--accent-blue)',
                  color: 'var(--accent-blue)',
                }
              : {
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-secondary)',
                }
          "
          @click="setVerb(verb)"
        >
          {{ verb }}
        </button>
      </div>
    </div>

    <!-- Compact Actions: Flip, More, Delete -->
    <div
      class="mt-2.5 flex items-center justify-between gap-1 border-t pt-2"
      style="border-color: var(--border-hairline)"
    >
      <button
        type="button"
        class="inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium hover:bg-[var(--bg-hover)]"
        style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
        title="Flip relationship direction"
        @click="store.flipRelationshipDirection(relationship.id)"
      >
        <ArrowLeftRight class="h-3.5 w-3.5" aria-hidden="true" />
        <span>Flip</span>
      </button>

      <button
        type="button"
        class="inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium hover:bg-[var(--bg-hover)]"
        style="background-color: var(--bg-elevated); border-color: var(--border-hairline)"
        title="Open full Inspector for ON DELETE, optionality, and FK name"
        data-testid="edge-popover-more-btn"
        @click="openFullInspector"
      >
        <SlidersHorizontal class="h-3.5 w-3.5" aria-hidden="true" />
        <span>More</span>
      </button>

      <button
        type="button"
        class="flex h-7 w-7 items-center justify-center rounded-md border hover:bg-[var(--danger-bg)]"
        style="
          background-color: var(--bg-elevated);
          border-color: var(--border-hairline);
          color: var(--accent-error);
        "
        aria-label="Delete relationship"
        @click="deleteRel"
      >
        <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>
