<script setup lang="ts">
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from '@lucide/vue'
import { computed, ref } from 'vue'
import type { ConstraintDiagnostic, ConstraintFamily } from '@/core/constraintEngine'
import { useSchemaStore } from '@/stores/schemaStore'

const store = useSchemaStore()
const familyFilter = ref<ConstraintFamily | 'all'>('all')

const filteredEntityName = computed(() => {
  if (!store.validationFilterEntityId) return null
  return (
    store.activeProject.entities.find((e) => e.id === store.validationFilterEntityId)?.name ?? null
  )
})

const filtered = computed(() => {
  let all = store.constraintSummary.diagnostics
  if (store.validationFilterEntityId) {
    const eid = store.validationFilterEntityId
    all = all.filter((d) => d.entityId === eid)
  }
  if (familyFilter.value !== 'all') {
    all = all.filter((d) => d.family === familyFilter.value)
  }
  return all
})

function focusDiagnostic(item: ConstraintDiagnostic) {
  if (item.attributeId) {
    store.selectAttribute(item.attributeId, true)
    if (item.entityId)
      store.flashHighlightTarget({ entityId: item.entityId, columnId: item.attributeId })
  } else if (item.entityId) {
    store.selectNode(item.entityId, true)
    store.flashHighlightEntity(item.entityId)
  } else if (item.relationshipId) {
    store.selectEdge(item.relationshipId, true)
    store.flashHighlightTarget({ relationshipId: item.relationshipId })
  }
}

const filters: { id: ConstraintFamily | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'domain', label: 'Domain' },
  { id: 'key', label: 'Keys' },
  { id: 'entity-integrity', label: 'Entity Integrity' },
  { id: 'referential-integrity', label: 'Referential' },
  { id: 'semantic', label: 'Semantic' },
]
</script>

<template>
  <div class="space-y-3">
    <!-- Scoped Entity Filter Chip (when opened from on-card badge) -->
    <div
      v-if="filteredEntityName"
      class="flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs"
      style="background-color: var(--bg-elevated); border-color: var(--accent-blue)"
    >
      <span>
        Filtered to <strong class="font-mono">{{ filteredEntityName }}</strong>
      </span>
      <button
        type="button"
        class="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium"
        style="color: var(--accent-blue)"
        @click="store.validationFilterEntityId = null"
      >
        <X class="h-3 w-3" aria-hidden="true" />
        <span>Show all</span>
      </button>
    </div>

    <div class="flex flex-wrap gap-1">
      <button
        v-for="f in filters"
        :key="f.id"
        type="button"
        class="rounded-md border px-2 py-1 text-[11px] font-medium"
        :style="
          familyFilter === f.id
            ? { backgroundColor: 'var(--accent-primary)', borderColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)' }
            : { backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }
        "
        @click="familyFilter = f.id"
      >
        {{ f.label }}
      </button>
    </div>

    <div
      v-if="filtered.length === 0"
      class="flex items-center gap-2 rounded-xl border p-3 text-xs"
      style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--accent-blue)"
    >
      <CheckCircle2 class="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>No validation issues in this filter.</span>
    </div>

    <div class="space-y-2">
      <button
        v-for="item in filtered"
        :key="item.id"
        type="button"
        class="w-full rounded-xl border p-2.5 text-left transition-opacity hover:opacity-95"
        style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
        @click="focusDiagnostic(item)"
      >
        <div class="flex items-start gap-2">
          <XCircle
            v-if="item.severity === 'error'"
            class="mt-0.5 h-4 w-4 shrink-0"
            style="color: var(--accent-error)"
            aria-hidden="true"
          />
          <AlertTriangle
            v-else-if="item.severity === 'warning'"
            class="mt-0.5 h-4 w-4 shrink-0"
            style="color: var(--accent-warning)"
            aria-hidden="true"
          />
          <Info
            v-else
            class="mt-0.5 h-4 w-4 shrink-0"
            style="color: var(--accent-blue)"
            aria-hidden="true"
          />
          <div class="min-w-0 flex-1">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[10px] font-bold uppercase tracking-wider" style="color: var(--text-secondary)">
                {{ item.category }}
              </span>
              <span class="font-mono text-[10px]" style="color: var(--text-secondary)">
                {{ item.code }}
              </span>
            </div>
            <p class="mt-0.5 text-xs font-medium leading-snug">{{ item.message }}</p>
            <p class="mt-1 text-[11px] leading-snug" style="color: var(--text-secondary)">
              {{ item.suggestion }}
            </p>
          </div>
        </div>
      </button>
    </div>
  </div>
</template>
