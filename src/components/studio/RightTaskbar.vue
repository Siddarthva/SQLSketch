<script setup lang="ts">
import {
  BookOpen,
  Code2,
  FolderTree,
  PanelRightClose,
  PlusSquare,
  ShieldAlert,
  SlidersHorizontal,
} from '@lucide/vue'
import { Motion } from 'motion-v'
import { computed } from 'vue'
import AddTab from '@/components/studio/AddTab.vue'
import EditorGuideTab from '@/components/studio/EditorGuideTab.vue'
import ExplorerTab from '@/components/studio/ExplorerTab.vue'
import InspectorTab from '@/components/studio/InspectorTab.vue'
import ValidationTab from '@/components/studio/ValidationTab.vue'
import { compileSchemaToSql } from '@/core/sqlCompiler'
import { type RightTaskbarTab, useSchemaStore } from '@/stores/schemaStore'

const store = useSchemaStore()

const tabs: { id: RightTaskbarTab; shortLabel: string; label: string; icon: typeof PlusSquare }[] =
  [
    { id: 'add', shortLabel: 'Add', label: 'Add Elements', icon: PlusSquare },
    { id: 'inspector', shortLabel: 'Edit', label: 'Edit Inspector', icon: SlidersHorizontal },
    { id: 'explorer', shortLabel: 'Tree', label: 'Tree — Schema Explorer', icon: FolderTree },
    { id: 'validation', shortLabel: 'Rules', label: 'Rules — Validation', icon: ShieldAlert },
    { id: 'sql', shortLabel: 'SQL', label: 'SQL Preview', icon: Code2 },
    { id: 'guide', shortLabel: '?', label: 'Editor Guide (?)', icon: BookOpen },
  ]

const sqlQuickPreview = computed(() => {
  const compiled = compileSchemaToSql(store.activeProject)
  return compiled.fullCreationSql
})

function selectTab(tab: RightTaskbarTab) {
  if (store.isRightTaskbarOpen && store.rightTaskbarTab === tab) {
    store.isRightTaskbarOpen = false
  } else {
    store.openTaskbarTab(tab)
  }
}
</script>

<template>
  <aside
    class="relative z-30 flex h-full shrink-0 border-l"
    style="
      background-color: var(--bg-surface);
      border-color: var(--border-hairline);
      color: var(--text-primary);
    "
    aria-label="Right modeling rail"
  >
    <!-- Overlay Drawer (280px max, never shrinks canvas) -->
    <Motion
      v-if="store.isRightTaskbarOpen"
      :initial="{ opacity: 0, x: 16 }"
      :animate="{ opacity: 1, x: 0 }"
      :transition="{ duration: 0.15 }"
      class="absolute top-0 right-14 bottom-0 z-30 flex w-[280px] max-w-[280px] flex-col overflow-hidden border-l shadow-xl"
      style="
        background-color: var(--bg-surface);
        border-color: var(--border-hairline);
        box-shadow: var(--shadow-elevated);
      "
      data-testid="right-overlay-drawer"
    >
      <div
        class="flex items-center justify-between border-b px-3 py-2"
        style="border-color: var(--border-hairline)"
      >
        <h2 class="text-xs font-bold uppercase tracking-wider" style="color: var(--text-primary)">
          {{ tabs.find((t) => t.id === store.rightTaskbarTab)?.label }}
        </h2>
        <button
          type="button"
          class="flex h-6 w-6 items-center justify-center rounded border"
          style="background-color: var(--bg-elevated); border-color: var(--border-hairline); color: var(--text-primary)"
          aria-label="Close right drawer"
          @click="store.isRightTaskbarOpen = false"
        >
          <PanelRightClose class="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <div
        class="flex-1 overflow-y-auto p-3 focus:outline-none"
        tabindex="0"
        role="region"
        :aria-label="`${tabs.find((t) => t.id === store.rightTaskbarTab)?.label ?? 'Taskbar'} content`"
        data-lenis-prevent
      >
        <AddTab v-if="store.rightTaskbarTab === 'add'" />
        <InspectorTab v-else-if="store.rightTaskbarTab === 'inspector'" />
        <ExplorerTab v-else-if="store.rightTaskbarTab === 'explorer'" />
        <ValidationTab v-else-if="store.rightTaskbarTab === 'validation'" />
        <EditorGuideTab v-else-if="store.rightTaskbarTab === 'guide'" />
        <div v-else class="space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-semibold">
              {{ store.activeProject.dialect.toUpperCase() }} DDL
            </span>
            <button
              type="button"
              class="rounded-lg px-2 py-1 text-[11px] font-semibold"
              style="background-color: var(--accent-primary); color: var(--accent-primary-fg)"
              data-testid="expand-sql-studio"
              @click="store.isSqlStudioOpen = true"
            >
              Open Full SQL
            </button>
          </div>
          <div
            v-if="store.activeProject.entities.length === 0"
            class="rounded-xl border border-dashed p-4 text-center text-xs"
            style="
              background-color: var(--bg-elevated);
              border-color: var(--border-hairline);
              color: var(--text-secondary);
            "
            data-testid="right-sql-empty"
          >
            Add a table to generate SQL
          </div>
          <pre
            v-else
            class="max-h-[68vh] overflow-auto rounded-xl border p-2.5 font-mono text-[10.5px] leading-relaxed"
            style="
              background-color: var(--bg-elevated);
              border-color: var(--border-hairline);
              color: var(--text-primary);
            "
            data-lenis-prevent
          >{{ sqlQuickPreview }}</pre>
        </div>
      </div>
    </Motion>

    <!-- Slim Far-Right Rail with Micro-Labels -->
    <nav
      class="flex w-14 flex-col items-center gap-1.5 py-2.5"
      style="background-color: var(--bg-surface)"
      aria-label="Taskbar tabs"
    >
      <div v-for="tab in tabs" :key="tab.id" class="relative">
        <button
          type="button"
          class="flex h-11 w-11 flex-col items-center justify-center gap-0.5 rounded-lg border"
          :style="
            store.isRightTaskbarOpen && store.rightTaskbarTab === tab.id
              ? {
                  backgroundColor: 'var(--accent-primary)',
                  borderColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary-fg)',
                }
              : {
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }
          "
          :title="tab.label"
          :aria-label="
            tab.id === 'validation' &&
            (store.constraintSummary.errorCount > 0 || store.constraintSummary.warningCount > 0)
              ? `${tab.label} (${store.constraintSummary.errorCount + store.constraintSummary.warningCount} issues)`
              : tab.label
          "
          :aria-pressed="store.isRightTaskbarOpen && store.rightTaskbarTab === tab.id"
          :data-testid="`taskbar-tab-${tab.id}`"
          @click="selectTab(tab.id)"
        >
          <component :is="tab.icon" class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span class="text-[9px] font-semibold leading-none tracking-tight">
            {{ tab.shortLabel }}
          </span>
        </button>
        <span
          v-if="
            tab.id === 'validation' &&
            (store.constraintSummary.errorCount > 0 || store.constraintSummary.warningCount > 0)
          "
          aria-hidden="true"
          class="pointer-events-none absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold"
          :style="{
            backgroundColor:
              store.constraintSummary.errorCount > 0 ? 'var(--accent-error)' : 'var(--accent-warning)',
            color: '#060609',
          }"
        >
          {{ store.constraintSummary.errorCount + store.constraintSummary.warningCount }}
        </span>
      </div>
    </nav>
  </aside>
</template>
