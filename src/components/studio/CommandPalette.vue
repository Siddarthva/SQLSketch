<script setup lang="ts">
import { Command, Search } from '@lucide/vue'
import { computed, nextTick, onMounted, ref } from 'vue'
import { useSchemaStore } from '@/stores/schemaStore'

const emit = defineEmits<{
  fitView: []
}>()

const store = useSchemaStore()
const query = ref('')
const activeIndex = ref(0)
const inputRef = ref<HTMLInputElement | null>(null)

interface PaletteAction {
  id: string
  label: string
  category: string
  run: () => void
}

const allActions = computed<PaletteAction[]>(() => {
  const list: PaletteAction[] = [
    {
      id: 'cmd-layout-lr',
      label: 'Auto-Layout: Left to Right (LR)',
      category: 'Layout',
      run: () => void store.runAutoLayout('LR').then(() => emit('fitView')),
    },
    {
      id: 'cmd-layout-tb',
      label: 'Auto-Layout: Top to Bottom (TB)',
      category: 'Layout',
      run: () => void store.runAutoLayout('TB').then(() => emit('fitView')),
    },
    {
      id: 'cmd-snap',
      label: `${store.snapToGrid ? 'Disable' : 'Enable'} Grid Snap (16px)`,
      category: 'Canvas',
      run: () => store.toggleSnapToGrid(),
    },
    {
      id: 'cmd-guide',
      label: 'Open Editor Guide',
      category: 'Help',
      run: () => store.openTaskbarTab('guide'),
    },
    {
      id: 'cmd-focus',
      label: `${store.focusMode ? 'Disable' : 'Enable'} Focus Mode`,
      category: 'View',
      run: () => store.toggleFocusMode(),
    },
    {
      id: 'cmd-theme',
      label: `Switch to ${store.theme === 'dark' ? 'Blueprint Light' : 'Obsidian Dark'} Theme`,
      category: 'Theme',
      run: () => store.toggleTheme(),
    },
    {
      id: 'cmd-sql',
      label: 'Open SQL Studio Drawer',
      category: 'SQL',
      run: () => {
        store.isSqlStudioOpen = true
      },
    },
    {
      id: 'cmd-templates',
      label: 'Open Templates & Blank Canvas Gallery',
      category: 'Schema',
      run: () => {
        store.isTemplateGalleryOpen = true
      },
    },
    {
      id: 'cmd-add-entity',
      label: 'Add Strong Entity',
      category: 'Create',
      run: () => store.addEntity({ entityType: 'strong' }),
    },
    {
      id: 'cmd-add-weak',
      label: 'Add Weak Entity',
      category: 'Create',
      run: () => store.addEntity({ entityType: 'weak' }),
    },
  ]

  for (const ent of store.activeProject.entities) {
    list.push({
      id: `jump-ent-${ent.id}`,
      label: `Jump to Entity: ${ent.name}`,
      category: 'Entities',
      run: () => {
        store.selectNode(ent.id, true)
        store.flashHighlightEntity(ent.id)
      },
    })
  }

  for (const rel of store.activeProject.relationships) {
    list.push({
      id: `jump-rel-${rel.id}`,
      label: `Inspect Relationship: ${rel.name} (${rel.cardinality})`,
      category: 'Relationships',
      run: () => {
        store.selectEdge(rel.id, true)
      },
    })
  }

  return list
})

const filteredActions = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return allActions.value
  return allActions.value.filter(
    (a) => a.label.toLowerCase().includes(q) || a.category.toLowerCase().includes(q),
  )
})

function execute(action: PaletteAction | undefined) {
  if (!action) return
  store.isCommandPaletteOpen = false
  action.run()
}

function handleKeyDown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    activeIndex.value = Math.min(
      activeIndex.value + 1,
      Math.max(filteredActions.value.length - 1, 0),
    )
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    activeIndex.value = Math.max(activeIndex.value - 1, 0)
  } else if (event.key === 'Enter') {
    event.preventDefault()
    execute(filteredActions.value[activeIndex.value])
  } else if (event.key === 'Escape') {
    store.isCommandPaletteOpen = false
  }
}

onMounted(() => {
  void nextTick().then(() => inputRef.value?.focus())
})
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-start justify-center bg-black/55 pt-20 p-4 backdrop-blur-xs"
    role="presentation"
    @click.self="store.isCommandPaletteOpen = false"
  >
    <div
      class="w-full max-w-lg overflow-hidden rounded-2xl border"
      style="
        background-color: var(--bg-surface);
        border-color: var(--border-hairline);
        color: var(--text-primary);
        box-shadow: var(--shadow-elevated);
      "
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      @keydown="handleKeyDown"
    >
      <div class="flex items-center gap-2.5 border-b px-4 py-3" style="border-color: var(--border-hairline)">
        <Search class="h-4 w-4" style="color: var(--accent-blue)" aria-hidden="true" />
        <input
          ref="inputRef"
          v-model="query"
          type="text"
          placeholder="Search entities, commands, layout, SQL..."
          aria-label="Search commands"
          class="flex-1 bg-transparent text-sm focus:outline-none"
          @input="activeIndex = 0"
        />
        <span class="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px]" style="border-color: var(--border-hairline); color: var(--text-secondary)">
          <Command class="h-2.5 w-2.5" aria-hidden="true" />K
        </span>
      </div>

      <div class="max-h-72 overflow-y-auto p-2 space-y-1" data-lenis-prevent>
        <button
          v-for="(item, idx) in filteredActions"
          :key="item.id"
          type="button"
          class="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs"
          :style="
            idx === activeIndex
              ? { backgroundColor: 'var(--bg-hover)', color: 'var(--text-primary)' }
              : { color: 'var(--text-primary)' }
          "
          @click="execute(item)"
          @mouseenter="activeIndex = idx"
        >
          <span class="font-medium">{{ item.label }}</span>
          <span class="font-mono text-[10px]" style="color: var(--text-secondary)">
            {{ item.category }}
          </span>
        </button>

        <div
          v-if="filteredActions.length === 0"
          class="p-4 text-center text-xs"
          style="color: var(--text-secondary)"
        >
          No matching commands or entities.
        </div>
      </div>
    </div>
  </div>
</template>
